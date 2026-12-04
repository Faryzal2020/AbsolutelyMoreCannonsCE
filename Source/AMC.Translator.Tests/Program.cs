using System;
using System.Collections.Generic;
using System.IO;
using System.Xml;
using AbsolutelyMoreCannons.Standalone;

internal static class Program
{
    private const string To = "AbsolutelyMoreCannons.Standalone.";
    private static int failures;

    private static void Check(bool ok, string name, string detail = "")
    {
        if (ok) return;
        failures++;
        Console.WriteLine("FAIL: " + name + " " + detail);
    }

    private static void Eq(string actual, string expected, string name) =>
        Check(actual == expected, name, "expected [" + expected + "] got [" + actual + "]");

    private static void Eq(int actual, int expected, string name) => Eq(actual.ToString(), expected.ToString(), name);

    private static XmlDocument Doc(string xml)
    {
        var d = new XmlDocument();
        d.LoadXml(xml);
        return d;
    }

    private static void Test(string name, Action body)
    {
        Console.WriteLine(name);
        try { body(); }
        catch (Exception e) { failures++; Console.WriteLine("FAIL: " + name + " threw " + e); }
    }

    private static int Main()
    {
        Test("def_element", () =>
        {
            var d = Doc("<Defs><CombatExtended.AmmoSetDef><defName>A</defName></CombatExtended.AmmoSetDef></Defs>");
            Eq(XmlTranslator.Translate(d), 1, "def_element count");
            var e = (XmlElement)d.DocumentElement.FirstChild;
            Eq(e.Name, To + "AmmoSetDef", "def_element name");
            Eq(e["defName"].InnerText, "A", "def_element defName");
        });

        Test("class_attr", () =>
        {
            var d = Doc("<Defs><ThingDef Class=\"CombatExtended.AmmoDef\" ParentName=\"P\"/></Defs>");
            XmlTranslator.Translate(d);
            var e = (XmlElement)d.DocumentElement.FirstChild;
            Eq(e.GetAttribute("Class"), To + "AmmoDef", "class_attr Class");
            Eq(e.GetAttribute("ParentName"), "P", "class_attr ParentName");
        });

        Test("text_nodes", () =>
        {
            var d = Doc("<Defs><thingClass>CombatExtended.ProjectileCE_Explosive</thingClass>"
                + "<verbClass> CombatExtended.Verb_ShootCE </verbClass><compClass>CombatExtended.CompVerbDisabler</compClass></Defs>");
            Eq(XmlTranslator.Translate(d), 3, "text_nodes count");
            Eq(d.DocumentElement["thingClass"].InnerText, To + "ProjectileCE_Explosive", "text_nodes thingClass");
            Eq(d.DocumentElement["verbClass"].InnerText.Trim(), To + "Verb_ShootCE", "text_nodes verbClass");
            Eq(d.DocumentElement["compClass"].InnerText, To + "CompVerbDisabler", "text_nodes compClass");
        });

        Test("impact_fx", () =>
        {
            var d = Doc("<Defs><li Class=\"ProjectileImpactFX.EffectProjectileExtension\"/></Defs>");
            XmlTranslator.Translate(d);
            Eq(((XmlElement)d.DocumentElement.FirstChild).GetAttribute("Class"), To + "ImpactFX.EffectProjectileExtension", "impact_fx");
        });

        Test("amc_classes_untouched", () =>
        {
            var d = Doc("<Defs><li Class=\"AbsolutelyMoreCannons.ProjectilePropertiesCE\"/>"
                + "<thingClass>AbsolutelyMoreCannons.ProjectileCE_Airburst</thingClass></Defs>");
            var before = d.OuterXml;
            Eq(XmlTranslator.Translate(d), 0, "amc_classes_untouched count");
            Eq(d.OuterXml, before, "amc_classes_untouched xml");
        });

        Test("not_a_prefix", () =>
        {
            var d = Doc("<Defs><a>Uses CombatExtended.AmmoDef internally</a><b Name=\"CombatExtended.X\"/>"
                + "<!-- CombatExtended.AmmoDef --><defName>CombatExtendedThing</defName></Defs>");
            var before = d.OuterXml;
            Eq(XmlTranslator.Translate(d), 0, "not_a_prefix count");
            Eq(d.OuterXml, before, "not_a_prefix xml");
        });

        Test("ammo_link_form", () =>
        {
            var d = Doc("<Defs><ammoTypes><Ammo_X>Bullet_X</Ammo_X></ammoTypes></Defs>");
            var before = d.OuterXml;
            Eq(XmlTranslator.Translate(d), 0, "ammo_link_form count");
            Eq(d.OuterXml, before, "ammo_link_form xml");
        });

        Test("idempotent", () =>
        {
            var d = Doc(Vocabulary);
            Check(XmlTranslator.Translate(d) > 0, "idempotent first");
            var once = d.OuterXml;
            Eq(XmlTranslator.Translate(d), 0, "idempotent second count");
            Eq(d.OuterXml, once, "idempotent xml");
        });

        Test("nested_and_order", () =>
        {
            var d = Doc("<Defs><first/><CombatExtended.AmmoSetDef Name=\"n\"><ammoTypes><li Class=\"CombatExtended.AmmoLink\"/>"
                + "<x/></ammoTypes></CombatExtended.AmmoSetDef><last/></Defs>");
            XmlTranslator.Translate(d);
            var kids = d.DocumentElement.ChildNodes;
            Eq(kids.Count, 3, "nested count");
            Eq(kids[0].Name, "first", "order 0");
            Eq(kids[1].Name, To + "AmmoSetDef", "order 1");
            Eq(kids[2].Name, "last", "order 2");
            var set = (XmlElement)kids[1];
            Eq(set.GetAttribute("Name"), "n", "nested attribute moved");
            var li = (XmlElement)set["ammoTypes"].FirstChild;
            Eq(li.GetAttribute("Class"), To + "AmmoLink", "nested li");
            Eq(li.NextSibling.Name, "x", "nested child order");
        });

        Test("translate_name", () =>
        {
            Eq(XmlTranslator.TranslateName("CombatExtended.X"), To + "X", "ce");
            Eq(XmlTranslator.TranslateName("ProjectileImpactFX.X"), To + "ImpactFX.X", "fx");
            var s = "Other.X";
            Check(ReferenceEquals(XmlTranslator.TranslateName(s), s), "same reference");
            Check(XmlTranslator.TranslateName(null) == null, "null");
        });

        Test("foreign_owner_untouched", () =>
        {
            var a = new object();
            var b = new object();
            var da = Doc(Vocabulary);
            var db = Doc(Vocabulary);
            var before = db.OuterXml;
            var errors = new List<string>();
            var r = XmlTranslator.TranslateOwned(new[] { (a, da, "a"), (b, db, "b") }, a, (n, e) => errors.Add(n));
            Eq(r.files, 1, "foreign files");
            Check(r.names > 0, "foreign names");
            Eq(db.OuterXml, before, "foreign other owner untouched");
            Check(da.OuterXml.IndexOf("CombatExtended.", StringComparison.Ordinal) < 0, "foreign own translated");
            Eq(errors.Count, 0, "foreign errors");
        });

        Test("broken_asset_skipped", () =>
        {
            var a = new object();
            var valid = Doc(Vocabulary);
            var errors = new List<string>();
            var r = XmlTranslator.TranslateOwned(new[] { (a, (XmlDocument)null, "x"), (a, valid, "y") }, a, (n, e) => errors.Add(n));
            Eq(r.files, 1, "null skipped files");
            Eq(errors.Count, 0, "null silent");
            Check(valid.OuterXml.IndexOf("CombatExtended.", StringComparison.Ordinal) < 0, "valid translated");

            var bad = Doc(Vocabulary);
            var good = Doc(Vocabulary);
            var good2 = Doc(Vocabulary);
            errors.Clear();
            Exception seen = null;
            var r2 = XmlTranslator.TranslateOwned(
                new[] { (a, good, "g1"), (a, bad, "bad"), (a, good2, "g2") }, a,
                (n, e) => { errors.Add(n); seen = e; },
                d => { if (ReferenceEquals(d, bad)) throw new InvalidOperationException("boom"); return XmlTranslator.Translate(d); });
            Eq(errors.Count, 1, "broken reported once");
            Eq(errors.Count > 0 ? errors[0] : "", "bad", "broken asset name");
            Check(seen is InvalidOperationException, "broken exception passed");
            Eq(r2.files, 2, "broken others counted");
            Check(good.OuterXml.IndexOf("CombatExtended.", StringComparison.Ordinal) < 0, "before broken translated");
            Check(good2.OuterXml.IndexOf("CombatExtended.", StringComparison.Ordinal) < 0, "after broken translated");
            Check(bad.OuterXml.IndexOf("CombatExtended.", StringComparison.Ordinal) >= 0, "broken left alone");

            // a document without a root is harmless
            Eq(XmlTranslator.Translate(new XmlDocument()), 0, "rootless doc");
        });

        Test("real_file", () =>
        {
            var defs = FindDefs();
            Check(defs != null, "real_file Common/Defs found");
            if (defs == null) return;
            foreach (var rel in new[] { "Ammo/57mmOQF.xml", "ThingDefs_Buildings/Autocannons/20mmFlak38.xml" })
            {
                var path = Path.Combine(defs, rel.Replace('/', Path.DirectorySeparatorChar));
                var d = new XmlDocument();
                d.Load(path);
                var raw = File.ReadAllText(path);
                Check(raw.Contains("CombatExtended."), "real_file has CE vocabulary " + rel);
                Check(XmlTranslator.Translate(d) > 0, "real_file rewrites " + rel);
                var copy = (XmlDocument)d.CloneNode(true);
                var comments = copy.SelectNodes("//comment()");
                for (int i = comments.Count - 1; i >= 0; i--) comments[i].ParentNode.RemoveChild(comments[i]);
                Check(!copy.OuterXml.Contains("CombatExtended."), "real_file no CombatExtended. in " + rel);
                Check(!copy.OuterXml.Contains("ProjectileImpactFX."), "real_file no ProjectileImpactFX. in " + rel);
                Eq(XmlTranslator.Translate(d), 0, "real_file idempotent " + rel);
            }
        });

        if (failures > 0)
        {
            Console.WriteLine(failures + " FAILURE(S)");
            return 1;
        }
        Console.WriteLine("ALL PASS");
        return 0;
    }

    private const string Vocabulary =
        "<Defs><CombatExtended.AmmoSetDef><defName>S</defName></CombatExtended.AmmoSetDef>"
        + "<ThingDef Class=\"CombatExtended.AmmoDef\"><thingClass>CombatExtended.ProjectileCE</thingClass>"
        + "<li Class=\"ProjectileImpactFX.EffectProjectileExtension\"/></ThingDef></Defs>";

    private static string FindDefs()
    {
        var dir = new DirectoryInfo(Directory.GetCurrentDirectory());
        for (; dir != null; dir = dir.Parent)
        {
            var p = Path.Combine(dir.FullName, "Common", "Defs");
            if (Directory.Exists(p)) return p;
        }
        return null;
    }
}
