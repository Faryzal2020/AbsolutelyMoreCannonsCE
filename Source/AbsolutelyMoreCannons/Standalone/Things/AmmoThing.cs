using System.Collections.Generic;
using System.Text;
using AbsolutelyMoreCannons.Standalone.Combat;
using HarmonyLib;
using RimWorld;
using Verse;
using Verse.AI;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A stack of ammunition (the thing class of AMC's ammo defs). Its inspect string names a gun that fires it.
    /// <para>
    /// Without Combat Extended it burns as with CE (phase 5 Task 19; R-CE 12, CE's default settings), when its def has a
    /// <c>cookOffProjectile</c> or a <c>detonateProjectile</c> and no vanilla <see cref="CompExplosive"/> (the 406 mm
    /// nuclear item keeps vanilla's comp): a hit of external violence (fire, bullets, blasts) that leaves the stack
    /// standing queues rounds (<see cref="AmmoBurnRules.RoundsQueuedByHit"/>); every tick one queued round goes off with
    /// chance queued / stack limit (<see cref="AmmoBurnRules.RoundGoesOff"/>): a cook-off round's flash and sound, or a
    /// detonation of one round (<see cref="AmmoBurning"/>); each costs the stack one item and the last destroys it. A hit
    /// that destroys the stack detonates all of it. The queue is saved: a stack cooking off when the game is saved goes
    /// on after the load, with the rounds it had left.
    /// </para>
    /// </summary>
    public class AmmoThing : ThingWithComps
    {
        // Rounds queued to go off (saved).
        private int cookOffQueued;

        /// <summary>Rounds queued to go off. Read by test tools.</summary>
        public int CookOffQueued => cookOffQueued;

        /// <summary>True while rounds are queued to go off.</summary>
        public bool IsCookingOff => cookOffQueued > 0 && CanBurn;

        private AmmoDef AmmoDef => def as AmmoDef;

        // Ammo that cooks off or detonates, and is not left to a vanilla explosive comp.
        private bool CanBurn => AmmoDef is AmmoDef a && (a.cookOffProjectile != null || a.detonateProjectile != null) && GetComp<CompExplosive>() == null;

        public override void PreApplyDamage(ref DamageInfo dinfo, out bool absorbed)
        {
            base.PreApplyDamage(ref dinfo, out absorbed);
            if (absorbed || !Spawned || !CanBurn || dinfo.Def == null || !dinfo.Def.ExternalViolenceFor(this))
            {
                return;
            }

            // Combat Extended's fire deals more damage per hit than vanilla's; apply that to AMC's own stacks so they cook
            // off at CE's rate (TODO 136). This scales both the queued rounds and the stack's hit-point loss.
            if (dinfo.Def == DamageDefOf.Flame)
            {
                float multiplier = CombatTuning.Current.ammoFireDamageMultiplier;
                if (multiplier != 1f)
                {
                    dinfo.SetAmount(AmmoBurnRules.FireDamage(dinfo.Amount, multiplier));
                }
            }

            if (HitPoints - dinfo.Amount > 0f)
            {
                var range = AmmoBurnRules.QueueFactorRange(def.smallVolume);
                cookOffQueued += AmmoBurnRules.RoundsQueuedByHit(def.stackLimit, dinfo.Amount, HitPoints, Rand.Range(range.min, range.max));
            }
            else
            {
                // The hit destroys the stack: all of it goes up at once (ammo that only cooks off: nothing).
                AmmoBurning.TryDetonate(this, AmmoDef, stackCount);
            }
        }

        protected override void TickInterval(int delta)
        {
            base.TickInterval(delta);
            for (int i = 0; i < delta && cookOffQueued > 0 && Spawned; i++)
            {
                if (!CanBurn)
                {
                    cookOffQueued = 0;
                    return;
                }

                if (!AmmoBurnRules.RoundGoesOff(cookOffQueued, def.stackLimit, Rand.Value))
                {
                    continue;
                }

                // The round is spent before it goes off, so an exception in its effect (a detonation's explosion, another
                // mod's hook) cannot set the same round off again on the next tick. It leaves the stack the way the game
                // takes items off one (SplitOff: the map mesh and the mergeables list are told), and is gone; the last
                // round goes off from the stack itself, which is destroyed after it.
                AmmoDef ammo = AmmoDef;
                int stack = stackCount;
                AmmoBurnRules.SpendRound(ref stack, ref cookOffQueued);
                bool last = stack <= 0;
                if (!last)
                {
                    SplitOff(stackCount - stack).Destroy();
                }

                try
                {
                    if (ammo.cookOffProjectile != null)
                    {
                        AmmoBurning.CookOffRound(this, ammo);
                    }
                    else
                    {
                        AmmoBurning.TryDetonate(this, ammo, 1);
                    }
                }
                finally
                {
                    if (last && !Destroyed)
                    {
                        Destroy(DestroyMode.KillFinalize);
                    }
                }

                if (last)
                {
                    return;
                }
            }
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Values.Look(ref cookOffQueued, "cookOffQueued");
        }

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

    /// <summary>
    /// Standalone payload only (applied by the shared <c>PatchAll</c>; O13 / TODO 134): colonists never haul an ammo
    /// stack that is actively cooking off, even when the stack itself is not on fire.
    /// </summary>
    [HarmonyPatch(typeof(HaulAIUtility), nameof(HaulAIUtility.PawnCanAutomaticallyHaulFast))]
    public static class AmmoCookingHaulPatch
    {
        public static bool Prepare() => PatchGuard.Check(nameof(AmmoCookingHaulPatch), "colonists can haul an ammo stack that is cooking off", () =>
            PatchGuard.One(typeof(HaulAIUtility), nameof(HaulAIUtility.PawnCanAutomaticallyHaulFast), out var m)
            ?? PatchGuard.Returns(m, typeof(bool))
            ?? PatchGuard.Param(m, "t", typeof(Thing)));

        public static void Postfix(Thing t, ref bool __result)
        {
            if (__result && t is AmmoThing ammo && ammo.IsCookingOff)
            {
                __result = false;
            }
        }
    }
}
