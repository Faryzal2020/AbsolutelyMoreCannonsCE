using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Spent casings without Combat Extended (phase 5 Task 18; R-CE 10, as Combat Extended with AMC plays them). After every
    /// shot of a kernel verb whose projectile has <c>dropsCasings</c>, <see cref="Throw"/> throws one fleck of the
    /// projectile's <c>casingMoteDefname</c> from the turret's centre moved by the gun's
    /// <see cref="GunDrawExtension.CasingOffset"/> turned with the aim bearing (the direction to the shot's target,
    /// Combat Extended's <c>AimAngle</c>), sideways from the barrel (90 degrees clockwise, plus
    /// <see cref="GunDrawExtension.CasingAngleOffset"/>, plus or minus 20), only on the map the player
    /// looks at; and with chance <see cref="FilthChance"/> leaves one filth of its <c>casingFilthDefname</c> on a walkable
    /// cell beside the turret. A gun whose extension sets <see cref="GunDrawExtension.AdvancedCasingVariables"/> draws its
    /// angle, speed, flight time, spawn jitter and spin from its own ranges. The fleck's random numbers are drawn on a
    /// pushed random state, so a casing on screen or off it never moves what the game draws next; the filth's chance is
    /// drawn from the game's own stream (the filth is a thing of the game).
    /// </summary>
    public static class Casings
    {
        /// <summary>
        /// The chance a shot leaves a casing filth (Combat Extended's 0.1). A field, not a constant, so a test can force it
        /// for a run (and put it back).
        /// </summary>
        public static float FilthChance = 0.1f;

        private const int MissingFleckKey = 6620501;
        private const int MissingFilthKey = 6620502;

        /// <summary>
        /// The casing of one shot of <paramref name="verb"/>, which launched <paramref name="projectileDef"/> along
        /// <paramref name="casingHeading"/> (degrees clockwise from north: the aim bearing, or the projectile's heading
        /// for a world shot). Nothing when the projectile does not drop casings or the caster is not spawned.
        /// </summary>
        public static void Throw(Verb_LaunchProjectileCE verb, ThingDef projectileDef, float casingHeading)
        {
            if (!(projectileDef?.projectile is ProjectilePropertiesCE props) || !props.dropsCasings)
            {
                return;
            }

            Thing caster = verb.caster;
            Map map = caster?.Map;
            if (map == null)
            {
                return;
            }

            GunDrawExtension ext = verb.EquipmentSource?.def?.GetModExtension<GunDrawExtension>();
            float recoil = (verb.verbProps as VerbPropertiesCE)?.recoilAmount ?? 0f;
            ThrowFleck(props, caster.DrawPos, map, casingHeading, recoil, ext);
            DropFilth(props, caster, map);
        }

        private static void ThrowFleck(ProjectilePropertiesCE props, Vector3 centre, Map map, float casingHeading, float recoil, GunDrawExtension ext)
        {
            if (string.IsNullOrEmpty(props.casingMoteDefname))
            {
                return;
            }

            FleckDef def = DefDatabase<FleckDef>.GetNamedSilentFail(props.casingMoteDefname);
            if (def == null)
            {
                Log.ErrorOnce($"[AMC] No fleck def {props.casingMoteDefname} for a casing; no casing is thrown.", MissingFleckKey ^ props.casingMoteDefname.GetHashCode());
                return;
            }

            if (!centre.ShouldSpawnMotesAt(map))
            {
                return;
            }

            if (recoil <= 0f)
            {
                recoil = 1f;
            }

            Rand.PushState();
            try
            {
                Vector3 at = centre;
                float angle = casingHeading + 90f + Rand.Range(-20f, 20f);
                float rotation = casingHeading + 90f + Rand.Range(-3f, 4f);
                float speed = Rand.Range(1.5f, 2f) * recoil;
                float airTime = Rand.Range(1f, 1.5f) / speed;
                if (airTime > 1.5f)
                {
                    airTime = Rand.Range(1f, 1.5f);
                }

                if (ext != null)
                {
                    Vector2 jitter = ext.CasingOffsetRandomRange;
                    var offset = new Vector3(ext.CasingOffset.x, 0f, ext.CasingOffset.y);
                    if (ext.CasingOffset != Vector2.zero && (jitter.x != 0f || jitter.y != 0f))
                    {
                        offset += new Vector3(Rand.Range(-jitter.x, jitter.x), 0f, Rand.Range(-jitter.y, jitter.y));
                    }

                    at += offset.RotatedBy(casingHeading);
                    angle += ext.CasingAngleOffset;
                    if (ext.AdvancedCasingVariables)
                    {
                        angle += ext.CasingAngleOffsetRange.RandomInRange;
                        if (ext.CasingLifeTimeOverrideRange.min > 0f)
                        {
                            airTime = ext.CasingLifeTimeOverrideRange.RandomInRange;
                        }

                        if (ext.CasingSpeedOverrideRange.min > 0f)
                        {
                            speed = ext.CasingSpeedOverrideRange.RandomInRange;
                        }
                    }

                    rotation += Rand.Range(-ext.CasingRotationRandomRange, ext.CasingRotationRandomRange);
                }

                FleckCreationData data = FleckMaker.GetDataStatic(at, map, def, Rand.Range(0.3f, 0.5f));
                data.spawnPosition = at;
                data.velocityAngle = angle;
                data.velocitySpeed = speed;
                data.airTimeLeft = airTime;
                data.rotation = rotation;
                data.rotationRate = Rand.Range(-150f, 150f) / recoil;
                map.flecks.CreateFleck(data);
            }
            finally
            {
                Rand.PopState();
            }
        }

        private static void DropFilth(ProjectilePropertiesCE props, Thing caster, Map map)
        {
            if (string.IsNullOrEmpty(props.casingFilthDefname) || !Rand.Chance(FilthChance))
            {
                return;
            }

            ThingDef def = DefDatabase<ThingDef>.GetNamedSilentFail(props.casingFilthDefname);
            if (def?.filth == null)
            {
                Log.ErrorOnce($"[AMC] No filth def {props.casingFilthDefname} for a casing; no casing filth is left.", MissingFilthKey ^ props.casingFilthDefname.GetHashCode());
                return;
            }

            // A walkable cell of the ring around the footprint, drawn at random; none, no filth. Not propagated: a cell
            // whose filth is at its thickest takes no more, rather than letting the filth creep further out.
            CellRect ring = caster.OccupiedRect().ExpandedBy(1);
            IntVec3 cell = IntVec3.Invalid;
            int seen = 0;
            foreach (IntVec3 c in ring.EdgeCells)
            {
                if (c.InBounds(map) && c.Walkable(map) && Rand.Range(0, ++seen) == 0)
                {
                    cell = c;
                }
            }

            if (cell.IsValid)
            {
                FilthMaker.TryMakeFilth(cell, map, def, 1, FilthSourceFlags.None, shouldPropagate: false);
            }
        }
    }
}
