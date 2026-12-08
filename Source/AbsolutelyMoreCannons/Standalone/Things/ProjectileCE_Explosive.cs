using AbsolutelyMoreCannons.Standalone.Combat;
using RimWorld;
using UnityEngine;
using Verse;
using Verse.Sound;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A projectile that explodes where it lands (R-CE 4): its explosions (<see cref="ProjectileCE.ExplodeOnImpact"/>:
    /// its own, of the def's <c>explosionRadius</c>, damage def and amount; then its explosive comp's, when it has one;
    /// then its fragments), at the burst cell (<see cref="ProjectileCE.BurstCell"/>: the thing it hit, the wall's own cell
    /// for a wall, or the ground where its flight came down). It deals no hit damage of its own, as with Combat Extended;
    /// with a radius of 0 and no explosive comp (no AMC def since phase 5 Task 13) it damages what it hits as a bullet
    /// does, secondary damage included.
    /// <para>
    /// AMC's airburst shells (<c>ProjectileCE_Airburst</c>, with an <see cref="AirburstExtension"/>; phase 5 Task 14, R-CE
    /// 6) burst in the air without Combat Extended here: after <c>armingTicks</c> of flight the proximity fuse
    /// (<c>Flak</c>) bursts at the first point of the flight within <c>proximityRadius</c> cells (flat distance) of the
    /// intended target (spawned; a pawn alive, not downed and hostile to the launcher) or of a standing hostile pawn other
    /// than the launcher, judged every tick (<see cref="AirburstRules.FirstWithin"/>); the altitude fuse bursts over the
    /// destination when the shell reaches it, <c>burstAltitude</c> cells up, coming down at its arc's angle. A burst plays
    /// the clamour, the shell's explosion sound and the big explosion mote and throws the shell's
    /// <c>CompAirburstFragments</c> in a cone round its flight direction (or its <see cref="CompFragments"/>). An airburst
    /// shell that ends its flight without a burst is a dud (the plan's question 8, as with Combat Extended): no damage, no
    /// explosion.
    /// </para>
    /// </summary>
    public class ProjectileCE_Explosive : ProjectileCE
    {
        /// <summary>
        /// Ticks left before a projectile that has landed with a delayed fuse explodes; 0 when no countdown is running.
        /// The kernel has no delayed fuse (no AMC def sets <c>explosionDelay</c>), so this stays 0.
        /// </summary>
        public int ticksToDetonation;

        private AirburstExtension airburst;
        private bool airburstRead;

        /// <summary>The def's airburst settings, or null for a shell that does not burst in the air.</summary>
        protected AirburstExtension Airburst
        {
            get
            {
                if (!airburstRead)
                {
                    airburst = def?.GetModExtension<AirburstExtension>();
                    airburstRead = true;
                }

                return airburst;
            }
        }

        public override void Impact(Thing hitThing)
        {
            if (Airburst != null)
            {
                // A dud: it ended its flight without a burst.
                base.Impact(hitThing);
                return;
            }

            if (def.projectile.explosionRadius <= 0f && GetComp<CompExplosiveCE>() == null)
            {
                DamageWorker.DamageResult result = DamageHitThing(hitThing);
                ApplySecondaryDamage(hitThing, result);
            }

            ExplodeOnImpact(hitThing);
            base.Impact(hitThing);
        }

        protected override bool ProximityFuseActive => Airburst != null && Airburst.type == AirburstType.Flak;

        protected override float ProximityFuseDistance(float from, float to)
        {
            AirburstExtension ext = Airburst;
            Map map = Map;
            if (ext == null || ext.type != AirburstType.Flak || map == null)
            {
                return -1f;
            }

            float start = Mathf.Max(from, AirburstRules.ArmDistance(ext.armingTicks, speedCellsPerTick));
            if (to < start)
            {
                return -1f;
            }

            Vector3 dir = Direction(headingDeg);
            float radius = ext.proximityRadius;
            float best = -1f;
            void Consider(Thing t)
            {
                // The thing's place on the map, not where it is drawn (a walking pawn's draw position is tweened):
                // nothing in the fuse depends on drawing.
                Vector3 c = t.TrueCenter();
                float d = AirburstRules.FirstWithin(flightOrigin.x, flightOrigin.z, dir.x, dir.z, start, to, c.x, c.z, radius);
                if (d >= 0f && (best < 0f || d < best))
                {
                    best = d;
                }
            }

            // Hostile to the launcher's faction at launch (HostileToLauncher): a turret or gunner destroyed while the shell
            // flies leaves its fuse as it was (the fix wave's M3); no launcher at all: every standing pawn.
            Thing intended = intendedTargetThing;
            Thing shooter = launcher;
            if (intended != null && intended.Spawned && intended.Map == map
                && (!(intended is Pawn ip) || (!ip.Dead && !ip.Downed && HostileToLauncher(ip, true))))
            {
                Consider(intended);
            }

            var pawns = map.mapPawns.AllPawnsSpawned;
            for (int i = 0; i < pawns.Count; i++)
            {
                Pawn p = pawns[i];
                if (p == intended || p == shooter || p.Dead || p.Downed || !HostileToLauncher(p, true))
                {
                    continue;
                }

                Consider(p);
            }

            return best;
        }

        protected override bool BurstsAtDestination(int pendingTicks)
        {
            AirburstExtension ext = Airburst;
            return ext != null && ext.type == AirburstType.Altitude && FlightTicks + pendingTicks >= ext.armingTicks;
        }

        protected override float DestinationBurstHeight => Airburst?.burstAltitude ?? 0f;

        protected override void AirburstHere(float height, float pitchDeg)
        {
            Map map = Map;
            if (map == null)
            {
                Destroy();
                return;
            }

            Vector3 at = FlatPosition;
            IntVec3 cell = at.ToIntVec3();
            if (cell.InBounds(map))
            {
                Position = cell;
            }

            at.y = Mathf.Max(0f, height);
            landed = true;
            // The shell is destroyed after its burst even when the throw fails (an exception in a fragment's launch): a
            // landed shell is never moved again, so it would stay on the map, inert, for good.
            try
            {
                GenClamor.DoClamor(this, 12f, ClamorDefOf.Impact);
                SoundDef sound = def.projectile.soundExplode ?? SoundDef.Named("Explosion_Bomb");
                sound?.PlayOneShot(new TargetInfo(Position, map));
                Vector3 screen = DrawPos;
                ThingDef mote = CE_ThingDefOf.Mote_BigExplode;
                if (mote != null)
                {
                    MoteMaker.MakeStaticMote(screen, map, mote, 1.8f);
                }

                var v = AirburstRules.FlightVector(headingDeg, pitchDeg);
                var cone = GetComp<CompAirburstFragments>();
                if (cone != null)
                {
                    cone.Throw(at, map, launcher, new Vector3(v.x, v.y, v.z), shotRotation, 1f, screen);
                }
                else
                {
                    GetComp<CompFragments>()?.Throw(at, map, launcher, at.y);
                }
            }
            finally
            {
                if (!Destroyed)
                {
                    Destroy();
                }
            }
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Values.Look(ref ticksToDetonation, "ticksToDetonation");
        }
    }
}
