using AbsolutelyMoreCannons.Standalone.Combat;
using HarmonyLib;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The open-top gun shield without Combat Extended (phase 5 Task 17). With CE the shield is CE's collision callbacks
    /// (<see cref="OpenTopShield"/>, through CE's BlockerRegistry, which the kernel's stand-in never calls); here a shot
    /// that strikes a pawn seated in an open-top AMC turret with a shield (<c>HasShield</c>) meets the shield first:
    /// <list type="bullet">
    /// <item>a vanilla bullet (<see cref="GunShieldBulletPatch"/>, a prefix on vanilla's <c>Bullet.Impact</c>, before
    /// the impact is reported, logged or dealt);</item>
    /// <item>a kernel projectile, flat shot or fragment (<c>ProjectileCE</c>'s flight step, where its flight ends on a
    /// thing).</item>
    /// </list>
    /// <see cref="GunShield.Resolve"/> decides with the shot's direction against the top's facing, a roll for the height
    /// on the gunner, and the round's penetration in mm (<see cref="Penetration.VanillaToSharpMm"/>) against the plate's
    /// <c>shieldArmor</c> (CE mm). A stopped shot strikes the turret instead (its impact, its damage); a pierced one strikes
    /// the turret and the gunner takes the same hit with the plate's mm taken off its penetration, on the body band of the
    /// height. Explosions keep being judged from the seat cell with <c>explosiveProtection</c> (shared code, both modes).
    /// Nothing changes for any other pawn: the gunner of a turret without a shield, a pawn standing near one, a gunner of
    /// a closed turret, or the turret's own gunner and the turret firing. In dev mode it logs the same
    /// "[AMC OpenTop] shield stop" / "shield pen" lines as the CE path, so the scenario scripts read both modes alike.
    /// </summary>
    public static class GunShieldGlue
    {
        /// <summary>The index of a kernel flight's shield roll in its cell (<see cref="FlightRules.Hash01"/>): no flight rule uses it.</summary>
        public const int KernelRollIndex = 7717;

        private static readonly AccessTools.StructFieldRef<DamageInfo, float> DamageInfoPenetration =
            AccessTools.StructFieldRefAccess<DamageInfo, float>("armorPenetrationInt");

        /// <summary>
        /// True when <paramref name="hit"/> is a living pawn seated in an open-top AMC turret with a shield
        /// (<c>HasShield</c>), and the shot is not his own nor his turret's (<paramref name="launcher"/>). Nothing else
        /// is ever handed to <see cref="Resolve"/>, and nothing is rolled before this holds.
        /// </summary>
        public static bool Shielded(Thing hit, Thing launcher, out Pawn gunner, out Building turret, out CompEnclosedTurret comp)
        {
            gunner = hit as Pawn;
            turret = null;
            comp = null;
            if (gunner == null || gunner.Dead || !gunner.Spawned
                || !OpenTopSeatUtility.TryGetSeated(gunner, out turret, out comp)
                || turret == null || !turret.Spawned || !comp.Props.HasShield
                || launcher == gunner || launcher == turret)
            {
                return false;
            }

            return true;
        }

        /// <summary>
        /// The thing a shot at a <see cref="Shielded"/> <paramref name="gunner"/> strikes after his shield: the turret when
        /// the shield is in the way, else the gunner. <paramref name="dir"/> is the shot's direction of travel (x, z),
        /// <paramref name="roll"/> in [0, 1) picks the height on him, <paramref name="dinfo"/> is the hit the round deals.
        /// When the round goes through the plate, <paramref name="throughGunner"/> and <paramref name="through"/> are the
        /// gunner and the hit he takes (<see cref="ApplyThrough"/>); else null.
        /// </summary>
        public static Thing Resolve(Pawn gunner, Building turret, CompEnclosedTurret comp, Vector3 dir, float roll, bool explosive, DamageInfo dinfo,
            string projName, out Pawn throughGunner, out DamageInfo through)
        {
            throughGunner = null;
            through = dinfo;
            Thing hit = gunner;
            CompProperties_EnclosedTurret props = comp.Props;
            FloatRange box = OpenTopSeatUtility.GunnerVerticalRange(gunner, turret);
            bool sharp = dinfo.Def?.armorCategory == DamageArmorCategoryDefOf.Sharp;
            float mm = Penetration.VanillaToSharpMm(dinfo.ArmorPenetrationInt);
            ShieldShot shot = GunShield.Resolve(dir.x, dir.z, OpenTopSeatUtility.TopAngle(turret), props.shieldArc, props.shieldHeight,
                props.hidePawnGraphics, box.min, box.max, roll, explosive, sharp, mm, props.shieldArmor);
            switch (shot.outcome)
            {
                case ShieldOutcome.NotCovered:
                    return hit;
                case ShieldOutcome.Pierced:
                    through.SetBodyRegion(new CollisionVertical(gunner).GetCollisionBodyHeight(shot.height), BodyPartDepth.Outside);
                    DamageInfoPenetration(ref through) = Penetration.SharpToVanilla(shot.remainingMm);
                    throughGunner = gunner;
                    OpenTopShield.DevLog($"shield pen {projName} gunner={gunner.thingIDNumber} pen={mm:F1} armor={props.shieldArmor:F1} rem={shot.remainingMm:F1}");
                    return turret;
                default:
                    if (explosive)
                    {
                        OpenTopShield.DevLog($"shield stop {projName} gunner={gunner.thingIDNumber} (explosive; blast resolves from the seat cell)");
                        return turret;
                    }

                    Map map = turret.Map;
                    Vector3 seat = OpenTopSeatUtility.SeatWorldPos(turret, comp);
                    seat.y = shot.height;
                    if (map != null)
                    {
                        FleckMaker.ThrowMicroSparks(seat, map);
                        FleckMaker.ThrowMicroSparks(seat, map);
                        FleckMaker.ThrowSmoke(seat, map, 0.4f);
                    }

                    OpenTopShield.DevLog($"shield stop {projName} gunner={gunner.thingIDNumber} pen={mm:F1} armor={props.shieldArmor:F1}");
                    return turret;
            }
        }

        /// <summary>The hit a pierced shield lets through to its gunner (nothing when <paramref name="gunner"/> is null, dead or gone).</summary>
        public static void ApplyThrough(Pawn gunner, DamageInfo through)
        {
            if (gunner != null && !gunner.Dead && gunner.Spawned)
            {
                gunner.TakeDamage(through);
            }
        }

        /// <summary>A kernel projectile's flight ended on <paramref name="hit"/>: the shield's turn (see <see cref="Resolve"/>).</summary>
        public static Thing ResolveKernel(ProjectileCE p, Thing hit, Vector3 dir, float roll, out Pawn throughGunner, out DamageInfo through)
        {
            throughGunner = null;
            through = default;
            if (!Shielded(hit, p.launcher, out Pawn gunner, out Building turret, out CompEnclosedTurret comp))
            {
                return hit;
            }

            return Resolve(gunner, turret, comp, dir, roll, OpenTopShield.IsExplosive(p), p.DamageInfo, p.def?.defName ?? "?", out throughGunner, out through);
        }
    }

    /// <summary>
    /// Standalone payload only (applied by the shared <c>PatchAll</c>): a vanilla bullet that strikes a seated open-top
    /// gunner meets his gun shield first (<see cref="GunShieldGlue"/>). The prefix runs before vanilla's
    /// <c>Bullet.Impact</c> reports, logs or deals the hit, so a stopped bullet is in every way a hit on the turret. A
    /// pierced one also deals the gunner its hit with the plate's mm taken off (before the turret's: the order changes
    /// nothing). Fail-safe: <see cref="Prepare"/> skips the class with one warning if the method is gone.
    /// </summary>
    [HarmonyPatch(typeof(Bullet), "Impact")]
    public static class GunShieldBulletPatch
    {
        public static bool Prepare()
        {
            if (AccessTools.DeclaredMethod(typeof(Bullet), "Impact") != null) return true;
            Log.Warning("[AMC] Standalone: Bullet.Impact not found; the open-top gun shield does not stop vanilla bullets.");
            return false;
        }

        public static void Prefix(Bullet __instance, ref Thing hitThing, QualityCategory ___equipmentQuality)
        {
            if (__instance == null || !GunShieldGlue.Shielded(hitThing, __instance.Launcher, out Pawn seated, out Building turret, out CompEnclosedTurret comp))
            {
                return;
            }

            Thing launcher = __instance.Launcher;
            bool instigatorGuilty = !(launcher is Pawn pawn) || !pawn.Drafted;
            float angle = __instance.ExactRotation.eulerAngles.y;
            var dinfo = new DamageInfo(__instance.DamageDef, __instance.DamageAmount, __instance.ArmorPenetration, angle, launcher, null,
                __instance.EquipmentDef, DamageInfo.SourceCategory.ThingOrUnknown, __instance.intendedTarget.Thing, instigatorGuilty);
            dinfo.SetWeaponQuality(___equipmentQuality);
            Vector3 dir = __instance.ExactRotation * Vector3.forward;
            Thing struck = GunShieldGlue.Resolve(seated, turret, comp, dir, Rand.Value, false, dinfo, __instance.def?.defName ?? "?", out Pawn gunner, out DamageInfo through);
            if (struck != hitThing)
            {
                hitThing = struck;
                GunShieldGlue.ApplyThrough(gunner, through);
            }
        }
    }
}
