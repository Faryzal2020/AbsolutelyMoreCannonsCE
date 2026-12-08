using System.Collections.Generic;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A turret whose gun has more than one verb (the CIWS guns). Until CIWS is built it fires with its ordinary verb:
    /// the attack verb is never a close-in weapon verb.
    /// </summary>
    public class Building_Turret_MultiVerbs : Building_TurretGunCE
    {
        /// <summary>Vanilla's primary verb, or the gun's first verb that is not a close-in weapon verb when that is one.</summary>
        public override Verb AttackVerb
        {
            get
            {
                Verb primary = base.AttackVerb;
                if (!(primary is VerbCIWS))
                {
                    return primary;
                }

                List<Verb> verbs = GunCompEq?.AllVerbs;
                if (verbs != null)
                {
                    foreach (Verb verb in verbs)
                    {
                        if (!(verb is VerbCIWS))
                        {
                            return verb;
                        }
                    }
                }

                return primary;
            }
        }
    }
}
