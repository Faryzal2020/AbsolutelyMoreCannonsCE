using System.Collections.Generic;
using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using UnityEngine;
using Verse;
using Verse.Sound;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// What an ammo stack does when a round of it goes off or the stack is blown apart without Combat Extended (phase 5
    /// Task 19; R-CE 12, as a Combat Extended player sees it with CE's default settings). <see cref="AmmoThing"/> decides
    /// when; this does it:
    /// <list type="bullet">
    /// <item><see cref="CookOffRound"/>: a round of ammo with a <c>cookOffProjectile</c> is a flash
    /// (<see cref="FleckDefOf.ShotFlash"/> at <c>cookOffFlashScale</c>), the <c>cookOffSound</c> at the stack and the
    /// <c>cookOffTailSound</c>; no projectile is launched (CE's "realistic cook-off", on by default), so
    /// <c>cookOffSpeed</c>, the speed CE gives such a projectile when that setting is off, is not read.</item>
    /// <item><see cref="TryDetonate"/>: ammo with a <c>detonateProjectile</c>, with
    /// <see cref="AmmoBurnRules.DetonationChance"/>: that projectile's own explosion (<see cref="ProjectileCE.ExplodeDef"/>,
    /// the rule a shell's impact uses), then its explosive filler's (<see cref="CompExplosiveCE.Explode"/>), each scaled in
    /// radius, damage and penetration by <see cref="AmmoBurnRules.DetonationScale"/> of the rounds that go up, then its
    /// fragments (<see cref="CompFragments"/>, unscaled): the impact order of a shell (Task 13), so they are AMC's
    /// explosions. The stack is the instigator and takes none
    /// of its own blast. All in the tick of the detonation (the fragments too: a save cannot throw them twice).</item>
    /// </list>
    /// </summary>
    public static class AmmoBurning
    {
        /// <summary>One cook-off round of <paramref name="stack"/>: its flash and sounds.</summary>
        public static void CookOffRound(Thing stack, AmmoDef def)
        {
            Map map = stack.Map;
            if (map == null)
            {
                return;
            }

            if (def.cookOffFlashScale > 0.01f)
            {
                FleckMaker.Static(stack.Position, map, FleckDefOf.ShotFlash, def.cookOffFlashScale);
            }

            def.cookOffSound?.PlayOneShot(new TargetInfo(stack.Position, map));
            def.cookOffTailSound?.PlayOneShotOnCamera(map);
        }

        /// <summary>
        /// Detonates <paramref name="rounds"/> rounds of <paramref name="stack"/> (one queued round, or the whole stack
        /// when it is destroyed) if <see cref="AmmoBurnRules.DetonationChance"/> of its hit points allows. False when the
        /// ammo has no <c>detonateProjectile</c> (nothing to do); true otherwise, whether or not it went up.
        /// </summary>
        public static bool TryDetonate(Thing stack, AmmoDef def, int rounds)
        {
            ThingDef projectile = def?.detonateProjectile;
            Map map = stack.Map;
            if (projectile?.projectile == null || map == null)
            {
                return false;
            }

            if (!Rand.Chance(AmmoBurnRules.DetonationChance(stack.HitPoints, stack.MaxHitPoints)))
            {
                return true;
            }

            float scale = AmmoBurnRules.DetonationScale(rounds);
            IntVec3 cell = stack.Position;
            var ignored = new List<Thing> { stack };
            ProjectileProperties props = projectile.projectile;
            if (props.explosionRadius > 0f && props.damageDef != null)
            {
                int baseDamage = props.GetDamageAmount(1f, null);
                ProjectileCE.ExplodeDef(projectile, cell, map, stack, Mathf.RoundToInt(Penetration.ScaleDamage(baseDamage)),
                    Penetration.ExplosionToVanilla(baseDamage), null, def, null, null, ignored, scale);
            }

            if (projectile.comps != null)
            {
                for (int i = 0; i < projectile.comps.Count; i++)
                {
                    if (projectile.comps[i] is CompProperties_ExplosiveCE filler)
                    {
                        // The filler's own Explode, on a comp made for this one blast (the stack as its parent), scaled.
                        var comp = new CompExplosiveCE { parent = stack as ThingWithComps };
                        comp.Initialize(filler);
                        comp.Explode(stack, cell, map, null, null, def, null, ignored, scale);
                    }
                }

                for (int i = 0; i < projectile.comps.Count; i++)
                {
                    if (projectile.comps[i] is CompProperties_Fragments fragments)
                    {
                        // The comp's own Throw, on a comp made for this one throw; the stack is its parent (the fragments'
                        // weapon) and their instigator.
                        var comp = new CompFragments { parent = stack as ThingWithComps };
                        comp.Initialize(fragments);
                        comp.Throw(cell.ToVector3Shifted(), map, stack);
                    }
                }
            }

            return true;
        }
    }
}
