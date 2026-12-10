using System;
using AbsolutelyMoreCannons.Standalone.Combat;
using HarmonyLib;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The kernel's armour resolver (TODO 115; the implementation plan's Item 1a). While an AMC hit is being applied
    /// (<see cref="ArmorRules.Active"/>) vanilla's three-outcome armour roll is replaced by CE's proportional rule:
    /// each apparel layer and then the pawn's natural armour spends penetration and scales the damage; a stopped hit
    /// leaves behind-armour blunt trauma instead of doing nothing. Other mods' and vanilla's hits take vanilla's path.
    /// </summary>
    [HarmonyPatch(typeof(ArmorUtility), nameof(ArmorUtility.GetPostArmorDamage))]
    public static class ArmorResolver
    {
        private static StatDef bluntStat;
        private static StatDef incomingDamageStat;

        public static bool Prepare() => PatchGuard.Check(nameof(ArmorResolver), "AMC hits use the kernel armour model", () =>
            PatchGuard.One(typeof(ArmorUtility), nameof(ArmorUtility.GetPostArmorDamage), out var m) ?? PatchGuard.Returns(m, typeof(float))
            ?? PatchGuard.Param(m, "pawn", typeof(Pawn))
            ?? PatchGuard.Param(m, "amount", typeof(float))
            ?? PatchGuard.Param(m, "armorPenetration", typeof(float))
            ?? PatchGuard.Param(m, "part", typeof(BodyPartRecord))
            ?? PatchGuard.Param(m, "damageDef", typeof(DamageDef)));

        public static bool Prefix(Pawn pawn, float amount, float armorPenetration, BodyPartRecord part, ref DamageDef damageDef,
            out bool deflectedByMetalArmor, out bool diminishedByMetalArmor, ref float __result)
        {
            deflectedByMetalArmor = false;
            diminishedByMetalArmor = false;
            if (!ArmorRules.Active || pawn == null || part == null || damageDef == null)
            {
                if (ArmorRules.OverkillHit)
                {
                    __result = amount;
                    return false;
                }

                return true;
            }

            __result = Resolve(pawn, amount, armorPenetration, part, ref damageDef, ref diminishedByMetalArmor);
            return false;
        }

        private static float Resolve(Pawn pawn, float amount, float armorPenetration, BodyPartRecord part, ref DamageDef damageDef,
            ref bool diminished)
        {
            if (!(amount > 0f))
            {
                return 0f;
            }

            // An AMC explosion's damage def is vanilla Bomb (Sharp); CE judges its blast against blunt armour.
            bool explosion = ArmorRules.ExplosionHit;
            bool sharp = !explosion && damageDef.armorCategory != null && damageDef.armorCategory.defName == "Sharp";
            bool blunt = explosion || (damageDef.armorCategory != null && damageDef.armorCategory.defName == "Blunt");
            if (!sharp && !blunt)
            {
                return amount;
            }

            StatDef stat = sharp
                ? damageDef.armorCategory?.armorRatingStat
                : bluntStat ??= DefDatabase<StatDef>.GetNamedSilentFail("ArmorRating_Blunt");
            if (stat == null)
            {
                return amount;
            }

            if (sharp)
            {
                bluntStat ??= DefDatabase<StatDef>.GetNamedSilentFail("ArmorRating_Blunt");
            }

            CombatTuning tuning = CombatTuning.Current;
            float penetration = sharp
                ? Penetration.VanillaToSharpMm(armorPenetration)
                : Penetration.VanillaToBluntMpa(armorPenetration);
            float damage = amount;
            float trauma = 0f;

            // Each covering apparel layer, outermost first, then the pawn's own natural armour. A sharp hit that loses
            // some or all of its penetration also produces CE's blunt hit, judged against that same layer's blunt armour.
            if (pawn.apparel?.WornApparel != null)
            {
                for (int i = 0; i < pawn.apparel.WornApparel.Count; i++)
                {
                    Apparel apparel = pawn.apparel.WornApparel[i];
                    if (apparel?.def?.apparel == null || !apparel.def.apparel.CoversBodyPart(part))
                    {
                        continue;
                    }

                    float layerArmor = ArmorValue(apparel, stat, sharp);
                    float layerBluntArmor = sharp && bluntStat != null ? ArmorValue(apparel, bluntStat, false) : 0f;
                    ApplyLayer(ref damage, ref penetration, layerArmor, layerBluntArmor, sharp,
                        tuning.behindArmorTraumaFactor, ref trauma);
                    if (!(damage > 0f))
                    {
                        break;
                    }
                }
            }

            if (damage > 0f)
            {
                float natural = ArmorValue(pawn, stat, sharp);
                float naturalBlunt = sharp && bluntStat != null ? ArmorValue(pawn, bluntStat, false) : 0f;
                ApplyLayer(ref damage, ref penetration, natural, naturalBlunt, sharp,
                    tuning.behindArmorTraumaFactor, ref trauma);
            }

            if (trauma > 0f && !(damage > 0f))
            {
                // Nothing pierced the last layer: the flesh takes the trauma as a blunt hit.
                damageDef = DamageDefOf.Blunt;
                diminished = true;
            }

            StatDef incoming = incomingDamageStat ??= DefDatabase<StatDef>.GetNamedSilentFail("IncomingDamageFactor");
            float incomingFactor = incoming != null ? pawn.GetStatValue(incoming) : 1f;
            float resolved = Math.Max(0f, (damage + trauma) * tuning.pawnHitDamageScale * incomingFactor);
            ArmorRules.LastResolvedDamage = resolved;
            return resolved;
        }

        /// <summary>
        /// Applies the share of a sharp hit that went past the struck part's health to its parent part (TODO 115 1b).
        /// The follow-up is marked so the resolver does not armour it a second time.
        /// </summary>
        public static void ApplyOverkill(Pawn pawn, DamageInfo hit, DamageWorker.DamageResult result)
        {
            if (pawn == null || hit.Def == null || result == null || hit.Def.armorCategory?.defName != "Sharp")
            {
                return;
            }

            BodyPartRecord part = result.LastHitPart;
            if (part?.parent == null || !(part.def.hitPoints > 0f))
            {
                return;
            }

            float over = Math.Max(0f, ArmorRules.LastResolvedDamage - result.totalDamageDealt);
            over *= CombatTuning.Current.overkillCarryShare;
            if (!(over > 0f))
            {
                return;
            }

            var parentHit = new DamageInfo(hit.Def, over, hit.ArmorPenetrationInt, hit.Angle, hit.Instigator, part.parent,
                hit.Weapon, DamageInfo.SourceCategory.ThingOrUnknown, null, hit.InstigatorGuilty);
            ArmorRules.OverkillHit = true;
            try
            {
                pawn.TakeDamage(parentHit);
            }
            finally
            {
                ArmorRules.OverkillHit = false;
            }
        }

        private static float ArmorValue(Thing thing, StatDef stat, bool sharp)
        {
            float vanilla = thing.GetStatValue(stat);
            return sharp ? Penetration.VanillaToSharpMm(vanilla) : Penetration.VanillaToBluntMpa(vanilla);
        }

        private static void ApplyLayer(ref float damage, ref float penetration, float armor, float bluntArmor, bool sharp,
            float traumaFactor, ref float trauma)
        {
            if (!(armor > 0f) || !(damage > 0f))
            {
                return;
            }

            if (penetration >= armor)
            {
                if (sharp)
                {
                    float blunt = ArmorRules.SharpBlunt(damage, ArmorRules.BluntPenetrationMpa, ArmorRules.BaseDamage,
                        armor, penetration);
                    trauma += ArmorRules.Through(blunt, ArmorRules.BluntPenetrationMpa, bluntArmor);
                }

                damage = ArmorRules.Through(damage, penetration, armor);
                penetration = ArmorRules.PenetrationAfter(penetration, armor);
                return;
            }

            trauma += sharp
                ? ArmorRules.Through(
                    ArmorRules.SharpBlunt(damage, ArmorRules.BluntPenetrationMpa, ArmorRules.BaseDamage, armor, penetration),
                    ArmorRules.BluntPenetrationMpa, bluntArmor)
                : ArmorRules.Trauma(damage, penetration, armor, traumaFactor);
            damage = 0f;
            penetration = 0f;
        }
    }
}
