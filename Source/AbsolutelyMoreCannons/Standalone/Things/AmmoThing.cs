using System.Collections.Generic;
using System.Text;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>A stack of ammunition (the thing class of AMC's ammo defs). Its inspect string names a gun that fires it.</summary>
    public class AmmoThing : ThingWithComps
    {
        /// <summary>Vanilla's inspect string, then the first gun that uses the ammo and how many more do.</summary>
        public override string GetInspectString()
        {
            string text = base.GetInspectString();
            List<ThingDef> users = (def as AmmoDef)?.Users;
            if (users == null || users.Count == 0)
            {
                return text;
            }

            string guns = users.Count == 1
                ? users[0].LabelCap.ToString()
                : "AMC_Standalone_AmmoUsedByMore".Translate(users[0].LabelCap, users.Count - 1).ToString();
            var builder = new StringBuilder(text);
            if (builder.Length > 0)
            {
                builder.AppendLine();
            }

            builder.Append("AMC_Standalone_AmmoUsedBy".Translate(guns));
            return builder.ToString();
        }
    }
}
