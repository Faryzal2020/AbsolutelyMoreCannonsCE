using System.Collections.Generic;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Tracks which CIWS verbs on a turret weapon are enabled or disabled, exposes toggle gizmos on the turret,
    /// and persists the toggle state across save/load.
    /// </summary>
    public class CompVerbDisabler : ThingComp
    {
        private const string HoldFireIconPath = "UI/Commands/HoldFire";
        private List<int> disabledVerbIndices = new List<int>();

        /// <summary>True when the verb at <paramref name="verbIndex"/> has been toggled off by the player.</summary>
        public bool IsDisabled(int verbIndex) =>
            verbIndex >= 0 && disabledVerbIndices != null && disabledVerbIndices.Contains(verbIndex);

        /// <summary>True when <paramref name="verb"/> belongs to this weapon and is toggled off.</summary>
        public bool IsDisabled(Verb verb)
        {
            if (verb == null)
            {
                return true;
            }

            List<Verb> verbs = parent?.TryGetComp<CompEquippable>()?.AllVerbs;
            if (verbs == null)
            {
                return false;
            }

            for (int i = 0; i < verbs.Count; i++)
            {
                if (ReferenceEquals(verbs[i], verb))
                {
                    return IsDisabled(i);
                }
            }

            return false;
        }

        /// <summary>Sets whether the verb at <paramref name="verbIndex"/> is disabled.</summary>
        public void SetDisabled(int verbIndex, bool disabled)
        {
            if (verbIndex < 0)
            {
                return;
            }

            if (disabledVerbIndices == null)
            {
                disabledVerbIndices = new List<int>();
            }

            if (disabled)
            {
                if (!disabledVerbIndices.Contains(verbIndex))
                {
                    disabledVerbIndices.Add(verbIndex);
                }
            }
            else
            {
                disabledVerbIndices.Remove(verbIndex);
            }
        }

        /// <summary>Flips the enabled state of the verb at <paramref name="verbIndex"/>.</summary>
        public void Toggle(int verbIndex) => SetDisabled(verbIndex, !IsDisabled(verbIndex));

        /// <summary>Toggle gizmos for each <see cref="VerbCIWS"/> on this gun.</summary>
        public IEnumerable<Gizmo> GetCiwsToggleGizmos()
        {
            List<Verb> verbs = parent?.TryGetComp<CompEquippable>()?.AllVerbs;
            if (verbs == null)
            {
                yield break;
            }

            for (int i = 0; i < verbs.Count; i++)
            {
                if (!(verbs[i] is VerbCIWS ciwsVerb))
                {
                    continue;
                }

                int index = i;
                VerbProperties_CIWS vp = ciwsVerb.CiwsProps;
                yield return new Command_Toggle
                {
                    defaultLabel = ResolveLabel(vp, ciwsVerb),
                    defaultDesc = vp?.holdFireDesc ?? string.Empty,
                    icon = ResolveIcon(vp),
                    isActive = () => !IsDisabled(index),
                    toggleAction = () => Toggle(index),
                };
            }
        }

        public override void PostExposeData()
        {
            base.PostExposeData();
            Scribe_Collections.Look(ref disabledVerbIndices, "amcDisabledCiwsVerbs", LookMode.Value);
            if (disabledVerbIndices == null)
            {
                disabledVerbIndices = new List<int>();
            }
        }

        private static string ResolveLabel(VerbProperties_CIWS vp, VerbCIWS verb)
        {
            string raw = vp?.holdFireLabel;
            if (raw == "HoldProjectilesFire" || (string.IsNullOrEmpty(raw) && verb is VerbCIWSProjectile))
            {
                return "AMC_Standalone_CIWS_Projectiles".Translate();
            }

            if (raw == "HoldSkyfallersFire" || (string.IsNullOrEmpty(raw) && verb is VerbCIWSSkyfaller))
            {
                return "AMC_Standalone_CIWS_Skyfallers".Translate();
            }

            return raw.CanTranslate() ? raw.Translate().ToString() : raw;
        }

        private static Texture2D ResolveIcon(VerbProperties_CIWS vp)
        {
            if (vp != null && !string.IsNullOrEmpty(vp.holdFireIcon))
            {
                Texture2D custom = ContentFinder<Texture2D>.Get(vp.holdFireIcon, reportFailure: false);
                if (custom != null)
                {
                    return custom;
                }
            }

            return ContentFinder<Texture2D>.Get(HoldFireIconPath);
        }
    }
}
