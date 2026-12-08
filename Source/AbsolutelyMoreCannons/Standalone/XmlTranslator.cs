using System;
using System.Collections.Generic;
using System.Xml;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Rewrites the Combat Extended class names that AMC's XML uses to AMC's own classes of the same simple name.
    /// Pure XML work: no game types. Hooking it into the game is done elsewhere.
    /// </summary>
    public static class XmlTranslator
    {
        public const string CeFrom = "CombatExtended.";
        public const string CeTo = "AbsolutelyMoreCannons.Standalone.";
        public const string FxFrom = "ProjectileImpactFX.";
        public const string FxTo = "AbsolutelyMoreCannons.Standalone.ImpactFX.";

        /// <summary>Rewrites a leading CeFrom/FxFrom; otherwise returns <paramref name="s"/> itself.</summary>
        public static string TranslateName(string s)
        {
            if (s == null) return s;
            if (s.StartsWith(CeFrom, StringComparison.Ordinal)) return CeTo + s.Substring(CeFrom.Length);
            if (s.StartsWith(FxFrom, StringComparison.Ordinal)) return FxTo + s.Substring(FxFrom.Length);
            return s;
        }

        /// <summary>Rewrites the document in place and returns how many rewrites it made (idempotent).</summary>
        public static int Translate(XmlDocument doc)
        {
            if (doc == null || doc.DocumentElement == null) return 0;
            int count = 0;

            // Snapshot first: renaming replaces nodes while we walk.
            var elements = new List<XmlElement>();
            var texts = new List<XmlText>();
            Collect(doc.DocumentElement, elements, texts);

            foreach (var t in texts)
            {
                var trimmed = t.Value.Trim();
                if (trimmed.Length == 0 || ContainsWhitespace(trimmed)) continue;
                var translated = TranslateName(trimmed);
                if (ReferenceEquals(translated, trimmed)) continue;
                t.Value = translated;
                count++;
            }

            foreach (var e in elements)
            {
                var cls = e.GetAttributeNode("Class");
                if (cls != null)
                {
                    var translated = TranslateName(cls.Value);
                    if (!ReferenceEquals(translated, cls.Value))
                    {
                        cls.Value = translated;
                        count++;
                    }
                }

                var name = TranslateName(e.Name);
                if (!ReferenceEquals(name, e.Name))
                {
                    Rename(doc, e, name);
                    count++;
                }
            }
            return count;
        }

        /// <summary>
        /// Translates the documents whose owner is <paramref name="own"/> (reference equality). Skips null documents and other
        /// owners. Never throws: a failing document is reported through <paramref name="onError"/> and skipped.
        /// Returns (documents changed, names rewritten).
        /// </summary>
        public static (int files, int names) TranslateOwned<TOwner>(
            IEnumerable<(TOwner owner, XmlDocument doc, string name)> assets, TOwner own, Action<string, Exception> onError)
            where TOwner : class
        {
            return TranslateOwned(assets, own, onError, Translate);
        }

        // The per-document translate step is a parameter so tests can make one document fail.
        internal static (int files, int names) TranslateOwned<TOwner>(
            IEnumerable<(TOwner owner, XmlDocument doc, string name)> assets, TOwner own, Action<string, Exception> onError,
            Func<XmlDocument, int> translate)
            where TOwner : class
        {
            int files = 0, names = 0;
            if (assets == null) return (0, 0);
            foreach (var asset in assets)
            {
                if (asset.doc == null || !ReferenceEquals(asset.owner, own)) continue;
                try
                {
                    int n = translate(asset.doc);
                    if (n > 0)
                    {
                        files++;
                        names += n;
                    }
                }
                catch (Exception e)
                {
                    try { onError?.Invoke(asset.name, e); } catch { /* reporting must not break translation */ }
                }
            }
            return (files, names);
        }

        private static void Collect(XmlElement e, List<XmlElement> elements, List<XmlText> texts)
        {
            elements.Add(e);
            foreach (XmlNode child in e.ChildNodes)
            {
                if (child is XmlElement ce) Collect(ce, elements, texts);
                else if (child is XmlText t) texts.Add(t);
            }
        }

        private static bool ContainsWhitespace(string s)
        {
            foreach (var c in s)
                if (char.IsWhiteSpace(c)) return true;
            return false;
        }

        private static void Rename(XmlDocument doc, XmlElement old, string newName)
        {
            var fresh = doc.CreateElement(newName);
            while (old.Attributes.Count > 0)
            {
                var a = old.Attributes[0];
                old.Attributes.RemoveAt(0);
                fresh.Attributes.Append(a);
            }
            while (old.FirstChild != null) fresh.AppendChild(old.FirstChild);
            old.ParentNode.ReplaceChild(fresh, old);
        }
    }
}
