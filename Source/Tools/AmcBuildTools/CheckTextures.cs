using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml;

namespace AmcBuildTools
{
    /// <summary>
    /// check-textures: no texture AMC uses in Standalone mode may come from Combat Extended.
    /// - XML: every texture or icon path element (texPath, uiIconPath, iconPath, the graphic data inside fullGraphic,
    ///   halfFullGraphic and emptyGraphic, gizmoIcon, holdFireIcon, the damage corner paths) in Common/Defs and
    ///   Standalone/Defs, and the same elements in the replacement values of Standalone/Patches, must be
    ///   - a texture under Common/Textures: a file, a folder (stack-count and random graphics), or the variants of a
    ///     multi graphic (`_north`/`_east`/`_south`/`_west`) or a lettered set (`_a`, `_b`, ...); or
    ///   - a path a base-game def uses (the same elements, scanned in the game's Core Defs folder), or one of the few
    ///     base-game textures only the game's code loads (BaseGameCodePaths); or
    ///   - for an element inside a def that Standalone/Patches/ProjectileTextures.xml patches, the exact path that patch
    ///     replaces in that def (CE's projectile art, Standalone only; keyed on defName and path from the xpath).
    ///   Paths are compared case-exactly (the game's file lookup is case-sensitive on case-sensitive file systems). A
    ///   path that differs from an existing texture only in case fails, unless it is listed in the optional allow-list
    ///   DevTools/check-textures.known-case.txt (known mismatches in files this work must not edit; see docs/TODO.md).
    ///   That file does not exist today: none is needed, as no path differs only in case; the check runs without it.
    /// - C#: the code the Standalone payload compiles (Source/AbsolutelyMoreCannons/Shared and Standalone) is scanned for
    ///   ContentFinder&lt;Texture2D&gt;.Get(...) and MaterialPool.MatFrom(...) calls. The path argument is resolved when
    ///   it is a string literal, an interpolated string (each hole matches anything; at least one texture must match), a
    ///   `Backend.IsCE ? "ce" : "standalone"` choice (the Standalone value is checked), the name of a `const string`
    ///   declared in those files, `x ? a : b` of two of those (both checked) or `x ?? a` (a checked). A resolved path
    ///   must be an AMC or base-game texture (never a ProjectileTextures.xml path); one that is not fails, unless the call
    ///   passes false for "report failure" (then the call tolerates a missing texture and the path is listed as
    ///   tolerated). Arguments that cannot be resolved statically are listed, not failed.
    /// - Fails when it finds no XML path or no C# path to check (a scan that sees nothing proves nothing).
    /// Known limits (not tightened): the texture rules are loose: a folder satisfies a path when it is any ancestor of a
    /// texture file, and one single-letter suffix file (`_a`) or any one direction variant satisfies a path, so an
    /// incomplete set passes. The C# scan sees only the forms above: it misses verbatim and raw string literals, names
    /// declared `static readonly` (not `const`), and folder paths passed to ContentFinder.GetAllInFolder (two constants
    /// in Shared/MapComponent_ImpactDecalManager.cs); non-constant arguments are only listed.
    /// Exit 0 when every path is found, 1 on any failure, 2 on bad input.
    /// </summary>
    internal static class CheckTextures
    {
        private static readonly Regex PathElement = new Regex(
            @"^(texPath|uiIconPath|iconPath|gizmoIcon|holdFireIcon|cornerTL|cornerTR|cornerBL|cornerBR)$", RegexOptions.CultureInvariant);

        // Base-game textures that the game's code loads but no base-game def names (checked against the strings of
        // RimWorld 1.7's Assembly-CSharp.dll): the turret hold-fire command and the attack command.
        private static readonly string[] BaseGameCodePaths = { "UI/Commands/HoldFire", "UI/Commands/Attack" };

        private static readonly Regex Variant = new Regex(@"_(north|east|south|west|[a-z])$", RegexOptions.CultureInvariant);

        private sealed class TextureIndex
        {
            public readonly HashSet<string> Files = new HashSet<string>(StringComparer.Ordinal);
            public readonly HashSet<string> Folders = new HashSet<string>(StringComparer.Ordinal);
            public readonly HashSet<string> VariantBases = new HashSet<string>(StringComparer.Ordinal);
            // Every path the three sets accept, by ignore-case key: to name the existing spelling of a case mismatch.
            public readonly Dictionary<string, string> AnyCase = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        }

        internal static int Run(string modRoot, string coreDefsDir)
        {
            string texRoot = Path.Combine(modRoot, "Common", "Textures");
            string commonDefs = Path.Combine(modRoot, "Common", "Defs");
            string standaloneDefs = Path.Combine(modRoot, "Standalone", "Defs");
            string standalonePatches = Path.Combine(modRoot, "Standalone", "Patches");
            string source = Path.Combine(modRoot, "Source", "AbsolutelyMoreCannons");
            foreach (var dir in new[] { texRoot, commonDefs, standaloneDefs, standalonePatches, coreDefsDir,
                         Path.Combine(source, "Shared"), Path.Combine(source, "Standalone") })
            {
                if (!Directory.Exists(dir))
                {
                    Console.Error.WriteLine("check-textures: folder not found: " + dir);
                    return 2;
                }
            }

            var index = IndexTextures(texRoot);
            var baseGame = new HashSet<string>(StringComparer.Ordinal);
            foreach (var (_, _, value, _) in PathsIn(coreDefsDir, patchValuesOnly: false)) baseGame.Add(value);
            int fromDefs = baseGame.Count;
            foreach (var p in BaseGameCodePaths) baseGame.Add(p);
            var replaced = ReplacedPaths(Path.Combine(standalonePatches, "ProjectileTextures.xml"));
            var knownCase = KnownCaseMismatches(Path.Combine(modRoot, "DevTools", "check-textures.known-case.txt"));
            var knownCaseSeen = new HashSet<string>(StringComparer.Ordinal);
            if (fromDefs == 0)
            {
                Console.Error.WriteLine("check-textures: no texture path found in the base game's defs: " + coreDefsDir);
                return 2;
            }

            var failures = new List<string>();
            int xmlChecked = 0, xmlTex = 0, xmlBase = 0, xmlReplaced = 0, xmlKnownCase = 0;
            var xmlSources = PathsIn(commonDefs, false).Concat(PathsIn(standaloneDefs, false)).Concat(PathsIn(standalonePatches, true));
            foreach (var (file, element, value, defName) in xmlSources)
            {
                xmlChecked++;
                if (Exists(index, value)) xmlTex++;
                else if (baseGame.Contains(value)) xmlBase++;
                else if (defName != null && replaced.Contains(defName + "|" + value)) xmlReplaced++;
                else if (CaseOnly(index, value) is string actual)
                {
                    if (knownCase.Contains(value)) { xmlKnownCase++; knownCaseSeen.Add(value); }
                    else failures.Add($"{Rel(modRoot, file)}: <{element}>{value}</{element}>: differs only in case from the texture {actual} (case-sensitive file systems will not find it)");
                }
                else failures.Add($"{Rel(modRoot, file)}: <{element}>{value}</{element}>{(defName != null ? $" in {defName}" : "")}: not under Common/Textures, not used by a base-game def, not replaced in this def by ProjectileTextures.xml");
            }

            var consts = Constants(source);
            var tolerated = new List<string>();
            var unresolved = new List<string>();
            int csChecked = 0;
            foreach (var call in TextureCalls(source))
            {
                string where = $"{Rel(modRoot, call.File)}:{call.Line}";
                var paths = Resolve(call.PathArg, consts);
                if (paths == null)
                {
                    unresolved.Add($"{where}: {call.PathArg}");
                    continue;
                }
                foreach (var (path, pattern) in paths)
                {
                    csChecked++;
                    bool found = pattern ? MatchesPattern(index, path) : Exists(index, path) || baseGame.Contains(path);
                    if (found) continue;
                    if (!pattern && CaseOnly(index, path) is string actual)
                    {
                        if (knownCase.Contains(path)) { knownCaseSeen.Add(path); continue; }
                        failures.Add($"{where}: \"{path}\": differs only in case from the texture {actual} (case-sensitive file systems will not find it)");
                        continue;
                    }
                    string shown = pattern ? path + " (pattern)" : path;
                    if (!call.ReportFailure) tolerated.Add($"{where}: \"{shown}\"");
                    else failures.Add($"{where}: \"{shown}\": not under Common/Textures and not used by the base game; the call reports a missing texture (a path only Combat Extended provides?)");
                }
            }

            Console.WriteLine($"check-textures: {xmlChecked} XML path(s) ({xmlTex} AMC textures, {xmlBase} base-game, {xmlReplaced} replaced in Standalone mode, {xmlKnownCase} known case mismatches); {csChecked} C# path(s) resolved");
            if (xmlChecked == 0) failures.Add("no texture path found in AMC's XML (Common/Defs, Standalone/Defs, Standalone/Patches): the scan saw nothing");
            if (csChecked == 0) failures.Add("no constant texture path found in AMC's Standalone code (Shared/, Standalone/): the scan saw nothing");
            foreach (var k in knownCase) if (!knownCaseSeen.Contains(k)) Console.WriteLine("  known case mismatch no longer seen (remove it from the list): " + k);
            foreach (var t in tolerated) Console.WriteLine("  tolerated (the call passes false for report failure): " + t);
            foreach (var u in unresolved) Console.WriteLine("  not checked (path not a constant): " + u);
            foreach (var f in failures) Console.WriteLine("MISSING TEXTURE: " + f);
            if (failures.Count > 0)
            {
                Console.WriteLine($"check-textures: {failures.Count} failure(s)");
                return 1;
            }
            Console.WriteLine("check-textures: OK");
            return 0;
        }

        private static string Rel(string root, string path) =>
            Path.GetRelativePath(root, path).Replace('\\', '/');

        private static TextureIndex IndexTextures(string texRoot)
        {
            var index = new TextureIndex();
            foreach (var file in Directory.EnumerateFiles(texRoot, "*", SearchOption.AllDirectories))
            {
                string rel = Path.GetRelativePath(texRoot, file).Replace('\\', '/');
                int dot = rel.LastIndexOf('.');
                if (dot > rel.LastIndexOf('/')) rel = rel.Substring(0, dot);
                index.Files.Add(rel);
                index.AnyCase.TryAdd(rel, rel);
                var m = Variant.Match(rel);
                if (m.Success) { index.VariantBases.Add(rel.Substring(0, m.Index)); index.AnyCase.TryAdd(rel.Substring(0, m.Index), rel.Substring(0, m.Index)); }
                for (int slash = rel.LastIndexOf('/'); slash > 0; slash = rel.LastIndexOf('/', slash - 1))
                {
                    index.Folders.Add(rel.Substring(0, slash));
                    index.AnyCase.TryAdd(rel.Substring(0, slash), rel.Substring(0, slash));
                }
            }
            return index;
        }

        private static bool Exists(TextureIndex index, string path)
        {
            path = path.Trim().TrimEnd('/');
            return index.Files.Contains(path) || index.Folders.Contains(path) || index.VariantBases.Contains(path);
        }

        // An interpolated path ("UI/Buttons/AMC_maxRPM_*"): at least one texture file matches.
        private static bool MatchesPattern(TextureIndex index, string pattern)
        {
            var re = new Regex("^" + string.Join(".*", pattern.Split('*').Select(Regex.Escape)) + "$", RegexOptions.CultureInvariant);
            return index.Files.Any(f => re.IsMatch(f));
        }

        // (file, element, value) of every path element in the XML files under dir. patchValuesOnly: only elements inside
        // an Operation's <value> (a patch file's xpath and other text are not texture paths).
        // defName: the defName of the def the element is in (a child of the document's root element), or null.
        private static IEnumerable<(string file, string element, string value, string defName)> PathsIn(string dir, bool patchValuesOnly)
        {
            foreach (var file in Directory.EnumerateFiles(dir, "*.xml", SearchOption.AllDirectories).OrderBy(f => f, StringComparer.Ordinal))
            {
                var doc = new XmlDocument();
                doc.Load(file);
                foreach (XmlElement el in doc.GetElementsByTagName("*"))
                {
                    if (!PathElement.IsMatch(el.Name)) continue;
                    if (el.ChildNodes.Cast<XmlNode>().Any(n => n.NodeType == XmlNodeType.Element)) continue;
                    if (patchValuesOnly && !Ancestors(el).Any(a => a.Name == "value")) continue;
                    string value = el.InnerText.Trim();
                    if (value.Length == 0) continue;
                    yield return (file, el.Name, value, DefNameOf(el));
                }
            }
        }

        private static string DefNameOf(XmlElement el)
        {
            XmlNode def = el;
            while (def.ParentNode is XmlElement parent && parent != el.OwnerDocument.DocumentElement) def = parent;
            if (!(def is XmlElement d) || d == el) return null;
            var name = d.SelectSingleNode("defName");
            return name?.InnerText.Trim();
        }

        // The existing spelling of a path that differs from a texture only in case, or null.
        private static string CaseOnly(TextureIndex index, string path)
        {
            path = path.Trim().TrimEnd('/');
            return index.AnyCase.TryGetValue(path, out var actual) && actual != path ? actual : null;
        }

        // Paths (as written) whose case differs from the texture and that are known and parked; one per line, '#' comments.
        private static HashSet<string> KnownCaseMismatches(string file)
        {
            var set = new HashSet<string>(StringComparer.Ordinal);
            if (!File.Exists(file)) return set;
            foreach (var line in File.ReadAllLines(file))
            {
                var t = line.Trim();
                if (t.Length > 0 && !t.StartsWith("#", StringComparison.Ordinal)) set.Add(t);
            }
            return set;
        }

        private static IEnumerable<XmlNode> Ancestors(XmlNode node)
        {
            for (var p = node.ParentNode; p != null; p = p.ParentNode) yield return p;
        }

        // What ProjectileTextures.xml replaces, as "defName|old path": each xpath names its defs (defName="...") and the
        // old path (text()="...").
        private static HashSet<string> ReplacedPaths(string file)
        {
            var set = new HashSet<string>(StringComparer.Ordinal);
            if (!File.Exists(file)) return set;
            var doc = new XmlDocument();
            doc.Load(file);
            foreach (XmlElement x in doc.GetElementsByTagName("xpath"))
            {
                var defs = Regex.Matches(x.InnerText, @"defName\s*=\s*""([^""]+)""").Select(m => m.Groups[1].Value).ToList();
                foreach (Match m in Regex.Matches(x.InnerText, @"text\(\)\s*=\s*""([^""]+)"""))
                    foreach (var d in defs) set.Add(d + "|" + m.Groups[1].Value);
            }
            return set;
        }

        private sealed class Call
        {
            public string File;
            public int Line;
            public string PathArg;
            public bool ReportFailure;
        }

        private static IEnumerable<string> SourceFiles(string source) =>
            new[] { "Shared", "Standalone" }
                .SelectMany(d => Directory.EnumerateFiles(Path.Combine(source, d), "*.cs", SearchOption.AllDirectories))
                .OrderBy(f => f, StringComparer.Ordinal);

        // `const string Name = "value";` in the scanned files; a name declared twice with different values is left out.
        private static Dictionary<string, string> Constants(string source)
        {
            var map = new Dictionary<string, string>(StringComparer.Ordinal);
            var ambiguous = new HashSet<string>(StringComparer.Ordinal);
            foreach (var file in SourceFiles(source))
            {
                foreach (Match m in Regex.Matches(StripComments(File.ReadAllText(file)), @"\bconst\s+string\s+(\w+)\s*=\s*""([^""\\]*)""\s*;"))
                {
                    string name = m.Groups[1].Value, value = m.Groups[2].Value;
                    if (map.TryGetValue(name, out var old) && old != value) ambiguous.Add(name);
                    map[name] = value;
                }
            }
            foreach (var a in ambiguous) map.Remove(a);
            return map;
        }

        private static readonly Regex CallStart = new Regex(@"ContentFinder\s*<\s*Texture2D\s*>\s*\.\s*Get\s*\(|MaterialPool\s*\.\s*MatFrom\s*\(", RegexOptions.CultureInvariant);

        private static IEnumerable<Call> TextureCalls(string source)
        {
            foreach (var file in SourceFiles(source))
            {
                string text = StripComments(File.ReadAllText(file));
                foreach (Match m in CallStart.Matches(text))
                {
                    var args = Arguments(text, m.Index + m.Length);
                    if (args.Count == 0) continue;
                    bool isMatFrom = m.Value.Contains("MatFrom");
                    bool report = true; // ContentFinder.Get's reportFailure defaults to true; MatFrom always reports
                    if (!isMatFrom && args.Count >= 2)
                    {
                        string second = Regex.Replace(args[1], @"^\s*reportFailure\s*:\s*", "").Trim();
                        report = second != "false";
                    }
                    int line = 1 + text.Take(m.Index).Count(c => c == '\n');
                    yield return new Call { File = file, Line = line, PathArg = args[0].Trim(), ReportFailure = report };
                }
            }
        }

        // The top-level arguments of a call whose '(' ends just before `start`.
        private static List<string> Arguments(string text, int start)
        {
            var args = new List<string>();
            var cur = new StringBuilder();
            int depth = 0;
            for (int i = start; i < text.Length; i++)
            {
                char c = text[i];
                if (c == '"' || (c == '$' && i + 1 < text.Length && text[i + 1] == '"'))
                {
                    int end = SkipString(text, i);
                    cur.Append(text, i, end - i);
                    i = end - 1;
                    continue;
                }
                if (c == '(' || c == '[' || c == '{') depth++;
                else if (c == ')' || c == ']' || c == '}')
                {
                    if (depth == 0)
                    {
                        args.Add(cur.ToString());
                        return args;
                    }
                    depth--;
                }
                else if (c == ',' && depth == 0)
                {
                    args.Add(cur.ToString());
                    cur.Clear();
                    continue;
                }
                cur.Append(c);
            }
            return new List<string>();
        }

        // Index just past the string literal (regular or interpolated, not verbatim) starting at i.
        private static int SkipString(string text, int i)
        {
            if (text[i] == '$') i++;
            for (i++; i < text.Length; i++)
            {
                if (text[i] == '\\') { i++; continue; }
                if (text[i] == '"') return i + 1;
            }
            return text.Length;
        }

        // Comments removed, string literals kept (so "http://..." in a string is not taken for a comment).
        private static string StripComments(string text)
        {
            var sb = new StringBuilder(text.Length);
            for (int i = 0; i < text.Length; i++)
            {
                char c = text[i];
                if (c == '"' || (c == '$' && i + 1 < text.Length && text[i + 1] == '"'))
                {
                    int end = SkipString(text, i);
                    sb.Append(text, i, end - i);
                    i = end - 1;
                }
                else if (c == '\'' && i + 2 < text.Length)
                {
                    int end = text.IndexOf('\'', i + (text[i + 1] == '\\' ? 3 : 2));
                    if (end < 0) end = text.Length - 1;
                    sb.Append(text, i, end - i + 1);
                    i = end;
                }
                else if (c == '/' && i + 1 < text.Length && text[i + 1] == '/')
                {
                    while (i < text.Length && text[i] != '\n') i++;
                    if (i < text.Length) sb.Append('\n');
                }
                else if (c == '/' && i + 1 < text.Length && text[i + 1] == '*')
                {
                    int end = text.IndexOf("*/", i + 2, StringComparison.Ordinal);
                    if (end < 0) end = text.Length - 2;
                    foreach (char k in text.Substring(i, end + 2 - i)) if (k == '\n') sb.Append('\n'); // keep line numbers
                    i = end + 1;
                }
                else sb.Append(c);
            }
            return sb.ToString();
        }

        private static readonly Regex Literal = new Regex(@"^""([^""\\]*)""$");
        private static readonly Regex Interpolated = new Regex(@"^\$""([^""\\]*)""$");
        private static readonly Regex BackendChoice = new Regex(@"^\(?\s*Backend\s*\.\s*IsCE\s*\?\s*""([^""\\]*)""\s*:\s*""([^""\\]*)""\s*\)?$");
        private static readonly Regex Name = new Regex(@"^(?:[A-Za-z_]\w*\s*\.\s*)*([A-Za-z_]\w*)$");

        private static readonly Regex Ternary = new Regex(@"^\(?\s*([^?]+?)\s*\?\s*([^:?]+?)\s*:\s*([^:?]+?)\s*\)?$");
        private static readonly Regex Coalesce = new Regex(@"^(.+?)\s*\?\?\s*(.+)$");

        // The paths the Standalone payload can pass, each with pattern = true for an interpolated string (its holes
        // replaced by '*'); null when a part is not a constant. `Backend.IsCE ? ce : standalone` yields the Standalone
        // value; `a ? b : c` yields b and c; `a ?? b` yields b (and a when it is a constant).
        private static List<(string path, bool pattern)> Resolve(string arg, Dictionary<string, string> consts)
        {
            arg = Regex.Replace(arg, @"^\s*path\s*:\s*", "").Trim();
            var one = ResolveOne(arg, consts);
            if (one != null) return new List<(string, bool)> { one.Value };
            Match m;
            if ((m = BackendChoice.Match(arg)).Success) return new List<(string, bool)> { (m.Groups[2].Value, false) };
            if ((m = Ternary.Match(arg)).Success)
            {
                var b = ResolveOne(m.Groups[2].Value, consts);
                var c = ResolveOne(m.Groups[3].Value, consts);
                return b != null && c != null ? new List<(string, bool)> { b.Value, c.Value } : null;
            }
            if ((m = Coalesce.Match(arg)).Success)
            {
                var b = ResolveOne(m.Groups[2].Value.Trim(), consts);
                if (b == null) return null;
                var a = ResolveOne(m.Groups[1].Value.Trim(), consts);
                return a != null ? new List<(string, bool)> { a.Value, b.Value } : new List<(string, bool)> { b.Value };
            }
            return null;
        }

        private static (string, bool)? ResolveOne(string arg, Dictionary<string, string> consts)
        {
            arg = arg.Trim();
            Match m;
            if ((m = Literal.Match(arg)).Success) return (m.Groups[1].Value, false);
            if ((m = Interpolated.Match(arg)).Success) return (Regex.Replace(m.Groups[1].Value, @"\{[^}]*\}", "*"), true);
            if ((m = Name.Match(arg)).Success && consts.TryGetValue(m.Groups[1].Value, out var value)) return (value, false);
            return null;
        }
    }
}
