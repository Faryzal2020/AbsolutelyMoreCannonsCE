using System.Collections.Generic;
using System.Linq;
using System.Text;
using RimWorld;
using UnityEngine;
using Verse;
using Verse.AI;
using Verse.Sound;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// An autoloader building: it stocks rounds of one ammo set (<see cref="CompAmmoListUser"/>; colonists doing Hauling
    /// bring the selected ammo, <see cref="WorkGiver_ReloadAutoLoader"/>) and feeds them, without a colonist, to a kernel
    /// turret of its own faction that touches its footprint (diagonals included).
    /// <para>
    /// A feeding cycle starts when a turret asks (<see cref="Building_TurretGunCE"/> does every 300 ticks while nobody mans
    /// it and it aims at nothing, when it runs out, and when it orders a reload) or the player presses "feed turrets"
    /// (<see cref="StartReload"/> says what is accepted). The cycle lasts the turret's reload time divided by the
    /// autoloader's <c>ReloadSpeed</c> stat; the turret is reloading (and does not fire) all that time. While powered it
    /// counts down, plays the extension's loading sound and shows a fill bar; without power it pauses and the turret waits
    /// (as with Combat Extended), until the player presses the turret's "reset reload" (<see cref="AmmoGizmos"/>), which
    /// abandons the cycle (<see cref="AbandonReload"/>): the turret is released with its rounds and no cycle starts again
    /// before the power is back.
    /// At the end it moves as many rounds as the turret misses (or as it holds), after the turret's rounds of another type
    /// are dropped, and looks for the next empty turret. The cycle is abandoned, and the turret released, when the turret
    /// is gone, forbidden or changes hands, the autoloader empties, or the autoloader leaves the map; on leaving the map
    /// (except when replaced) its contents drop as a stack.
    /// </para>
    /// </summary>
    public class Building_AutoloaderCE : Building
    {
        /// <summary>When on, turrets of the same ammo set loaded with or set to another type are switched to this type.</summary>
        public bool shouldReplaceAmmo;

        /// <summary>
        /// True while a colonist is stocking the autoloader (<see cref="JobDriver_ReloadAutoLoader"/>'s work): it feeds no
        /// turret then. Combat Extended's field of that name means the same.
        /// </summary>
        public bool isReloading;

        /// <summary>The turret being fed while a feeding cycle is under way, else null.</summary>
        public Building_Turret TargetTurret;

        /// <summary>Ticks of the feeding cycle left (counting down while powered).</summary>
        public int ticksToComplete;

        // The cycle's length, for the fill bar.
        private int ticksToCompleteInitial;

        // The graphic level the map mesh was last printed with (-1: not yet), and the graphics by level.
        [Unsaved] private int printedLevel = -1;
        [Unsaved] private readonly Graphic[] levelGraphics = new Graphic[3];
        [Unsaved] private Sustainer sustainer;

        private const float FullGraphicFraction = 0.75f;

        // How often a stocking flag that no colonist is behind any more is looked for.
        private const int StockingCheckIntervalTicks = 300;

        /// <summary>The autoloader's ammo store.</summary>
        public CompAmmoUser CompAmmoUser => AmmoStore;

        /// <summary>The autoloader's ammo store, with its ammo sets.</summary>
        public CompAmmoListUser AmmoStore => GetComp<CompAmmoListUser>();

        /// <summary>The def's graphics and sounds, or null.</summary>
        public ModExtension_AutoLoaderGraphics Extension => def.GetModExtension<ModExtension_AutoLoaderGraphics>();

        /// <summary>True when spawned and powered (or needing no power).</summary>
        public bool Powered
        {
            get
            {
                CompPowerTrader power = GetComp<CompPowerTrader>();
                return Spawned && (power == null || power.PowerOn);
            }
        }

        /// <summary>True while a feeding cycle is under way.</summary>
        public bool Feeding => TargetTurret != null;

        /// <summary>True when the store holds no round.</summary>
        public bool Empty => (CompAmmoUser?.CurMagCount ?? 0) <= 0;

        private Building_TurretGunCE Target => TargetTurret as Building_TurretGunCE;

        /// <summary>The kernel turrets that touch the autoloader's footprint, diagonals included.</summary>
        public IEnumerable<Building_TurretGunCE> TurretsToReload => Adjacent(this).OfType<Building_TurretGunCE>();

        /// <summary>The autoloaders that touch <paramref name="thing"/>'s footprint, diagonals included.</summary>
        public static IEnumerable<Building_AutoloaderCE> AdjacentTo(Thing thing) => Adjacent(thing).OfType<Building_AutoloaderCE>();

        // Things on the cells around the thing's footprint, each once.
        private static IEnumerable<Thing> Adjacent(Thing thing)
        {
            Map map = thing?.Map;
            if (map == null)
            {
                yield break;
            }

            var seen = new HashSet<Thing>();
            foreach (IntVec3 cell in GenAdj.CellsAdjacent8Way(thing))
            {
                if (!cell.InBounds(map))
                {
                    continue;
                }

                List<Thing> things = cell.GetThingList(map);
                for (int i = 0; i < things.Count; i++)
                {
                    if (things[i] != thing && seen.Add(things[i]))
                    {
                        yield return things[i];
                    }
                }
            }
        }

        /// <summary>
        /// Starts feeding <paramref name="turret"/> when it accepts: the turret is spawned on this map, of this faction, not
        /// forbidden to it and not reloading; this autoloader is idle (not feeding, nobody stocking it), holds rounds and is
        /// powered; the turret's ammo set
        /// holds the autoloader's type; either the turret has that type selected and loaded, or replace is on (the turret
        /// then switches to it); and the cycle would move at least one round. A turret whose magazine is full of the
        /// autoloader's type while another type is selected is not fed; with replace on its selection becomes the
        /// autoloader's type. Returns whether the cycle started.
        /// </summary>
        public bool StartReload(Building_TurretGunCE turret)
        {
            if (!CanStartReload(turret))
            {
                return false;
            }

            TargetTurret = turret;
            turret.isReloading = true;
            float speed = Mathf.Max(this.GetStatValue(ReloadUtility.ReloadSpeed), 0.001f);
            ticksToComplete = Mathf.Max(1, Mathf.CeilToInt(turret.CompAmmo.ReloadTime.SecondsToTicks() / speed));
            ticksToCompleteInitial = ticksToComplete;
            return true;
        }

        private bool CanStartReload(Building_TurretGunCE turret)
        {
            if (Feeding || isReloading || !Powered || Empty || turret == null || turret.isReloading)
            {
                return false;
            }

            if (!TurretValid(turret))
            {
                return false;
            }

            CompAmmoUser gun = turret.CompAmmo;
            AmmoDef ammo = CompAmmoUser.CurrentAmmo;
            // Full of the autoloader's type with another selected: nothing to move; replace makes the selection match.
            if (shouldReplaceAmmo && gun != null && InSet(gun, ammo) && gun.CurrentAmmo == ammo && gun.CurMagCount >= gun.MagSize
                && gun.SelectedAmmo != ammo)
            {
                gun.SelectedAmmo = ammo;
            }

            return Accepts(gun, ammo);
        }

        private static bool InSet(CompAmmoUser gun, AmmoDef ammo) =>
            ammo != null && gun.CurAmmoSet?.ammoTypes?.Any(link => link?.ammo == ammo) == true;

        // The turret is still one this autoloader may feed: spawned on its map, of its faction, not forbidden to it.
        private bool TurretValid(Building_TurretGunCE turret) =>
            turret != null && turret.Spawned && turret.Map == Map && turret.Faction == Faction && !turret.IsForbidden(Faction);

        // Whether the gun takes rounds of `ammo` from this autoloader now: the ammo is in its set, the gun has it selected
        // and loaded or replace is on, and a feed would move at least one round.
        private bool Accepts(CompAmmoUser gun, AmmoDef ammo)
        {
            if (gun == null || !gun.UseAmmo || !gun.HasMagazine || !InSet(gun, ammo))
            {
                return false;
            }

            if (!shouldReplaceAmmo && (gun.SelectedAmmo != ammo || gun.CurrentAmmo != ammo))
            {
                return false;
            }

            return RoundsToMove(gun, ammo) > 0;
        }

        // Rounds a feed moves: what the magazine misses of `ammo` (all of it when another type is loaded), at most what the
        // autoloader holds.
        private int RoundsToMove(CompAmmoUser gun, AmmoDef ammo)
        {
            int missing = gun.CurrentAmmo == ammo ? gun.MagSize - gun.CurMagCount : gun.MagSize;
            return Mathf.Min(CompAmmoUser?.CurMagCount ?? 0, missing);
        }

        /// <summary>
        /// The player's "feed turrets": starts a cycle on the first adjacent turret that accepts. Returns null when one
        /// started, else the reason shown to the player.
        /// </summary>
        public string TryReloadTurrets()
        {
            if (Feeding || isReloading)
            {
                return "AMC_Standalone_AutoloaderBusy".Translate();
            }

            if (!Powered)
            {
                return "AMC_Standalone_AutoloaderUnpowered".Translate();
            }

            return TurretsToReload.Any(StartReload) ? null : "AMC_Standalone_AutoloaderNoTurret".Translate().ToString();
        }

        // After a cycle: feeds the next adjacent turret whose magazine is empty and that aims at nothing.
        private void TryActiveReload()
        {
            if (Feeding || isReloading || Empty || !Powered)
            {
                return;
            }

            foreach (Building_TurretGunCE turret in TurretsToReload)
            {
                if (turret.CompAmmo?.CurMagCount == 0 && !turret.CurrentTarget.IsValid && StartReload(turret))
                {
                    return;
                }
            }
        }

        protected override void Tick()
        {
            base.Tick();
            if (!Spawned)
            {
                return;
            }

            RefreshGraphicLevel();
            if (isReloading && this.IsHashIntervalTick(StockingCheckIntervalTicks) && !IsBeingStocked())
            {
                // A flag no colonist is behind any more (the stocking job clears it however it ends) would keep the
                // autoloader from feeding for good.
                isReloading = false;
            }

            if (!Feeding)
            {
                return;
            }

            Building_TurretGunCE turret = Target;
            if (!TurretValid(turret) || Empty)
            {
                AbandonReload();
                return;
            }

            if (!Powered)
            {
                EndSustainer();
                return;
            }

            MaintainSustainer();
            ticksToComplete--;
            if (ticksToComplete > 0)
            {
                return;
            }

            FinishReload(turret);
            TryActiveReload();
        }

        // The end of a cycle: the rounds move into the turret (its rounds of another type dropped first), then the
        // turret is released.
        private void FinishReload(Building_TurretGunCE turret)
        {
            CompAmmoUser store = CompAmmoUser;
            CompAmmoUser gun = turret.CompAmmo;
            AmmoDef ammo = store?.CurrentAmmo;
            if (gun != null && Accepts(gun, ammo))
            {
                int count = RoundsToMove(gun, ammo);
                if (count > 0)
                {
                    Thing rounds = ThingMaker.MakeThing(ammo);
                    rounds.stackCount = count;
                    if (gun.LoadAmmo(rounds))
                    {
                        store.CurMagCount -= rounds.Destroyed ? count : count - rounds.stackCount;
                        gun.SelectedAmmo = ammo;
                        SoundDef sound = Extension?.reloadCompleteSound ?? gun.parent.def.soundInteract;
                        sound?.PlayOneShot(new TargetInfo(Position, Map));
                    }

                    if (!rounds.Destroyed)
                    {
                        rounds.Destroy();
                    }
                }
            }

            ReleaseTurret();
        }

        /// <summary>
        /// Ends a cycle without loading anything (the turret stops reloading; no round moves). Also the turret's "reset
        /// reload" while the cycle waits for power.
        /// </summary>
        public void AbandonReload()
        {
            ReleaseTurret();
        }

        private void ReleaseTurret()
        {
            Building_TurretGunCE turret = Target;
            if (turret != null)
            {
                turret.isReloading = false;
            }

            TargetTurret = null;
            ticksToComplete = 0;
            ticksToCompleteInitial = 0;
            EndSustainer();
        }

        // True when a pawn holding a reservation on the autoloader is on the stocking job aimed at it.
        private bool IsBeingStocked()
        {
            foreach (ReservationManager.Reservation reservation in Map.reservationManager.ReservationsReadOnly)
            {
                Pawn pawn = reservation.Claimant;
                if (reservation.Target.Thing == this && pawn?.CurJob?.def?.driverClass == typeof(JobDriver_ReloadAutoLoader)
                    && pawn.CurJob.targetA.Thing == this)
                {
                    return true;
                }
            }

            return false;
        }

        private void MaintainSustainer()
        {
            SoundDef sound = Extension?.reloadingSustainer;
            if (sound == null)
            {
                return;
            }

            if (sustainer == null || sustainer.Ended)
            {
                sustainer = sound.TrySpawnSustainer(SoundInfo.InMap(this, MaintenanceType.PerTick));
            }

            sustainer?.Maintain();
        }

        private void EndSustainer()
        {
            if (sustainer != null && !sustainer.Ended)
            {
                sustainer.End();
            }

            sustainer = null;
        }

        public override void SpawnSetup(Map map, bool respawningAfterLoad)
        {
            base.SpawnSetup(map, respawningAfterLoad);
            ReloadablesRegistry.Register(this, map);
            printedLevel = GraphicLevel;
        }

        public override void DeSpawn(DestroyMode mode = DestroyMode.Vanish)
        {
            Map prevMap = Map;
            AbandonReload();
            // Still spawned here, so the rounds drop next to the autoloader.
            if (mode != DestroyMode.WillReplace)
            {
                Thing dropped = null;
                CompAmmoUser?.TryUnload(out dropped, forbid: Faction != Faction.OfPlayer);
                if (mode == DestroyMode.KillFinalize && dropped != null && !dropped.Destroyed)
                {
                    // Destroyed (not deconstructed): the stack it drops is hit as it falls out, 0-100 Bullet damage, as
                    // with Combat Extended (phase 3 research, autoloader 12); it may start cooking off or go up
                    // (AmmoThing; phase 5 Task 19, docs/TODO.md 29).
                    dropped.TakeDamage(new DamageInfo(DamageDefOf.Bullet, Rand.Range(0f, 100f)));
                }
            }

            base.DeSpawn(mode);
            ReloadablesRegistry.Unregister(this, prevMap);
        }

        public override void ExposeData()
        {
            base.ExposeData();
            Scribe_Values.Look(ref shouldReplaceAmmo, "shouldReplaceAmmo");
            Scribe_Values.Look(ref isReloading, "isReloading");
            Scribe_References.Look(ref TargetTurret, "targetTurret");
            Scribe_Values.Look(ref ticksToComplete, "ticksToComplete");
            Scribe_Values.Look(ref ticksToCompleteInitial, "ticksToCompleteInitial");
        }

        // 0 empty, 1 part full, 2 above 75 % full.
        private int GraphicLevel
        {
            get
            {
                CompAmmoUser store = CompAmmoUser;
                int count = store?.CurMagCount ?? 0;
                if (count <= 0)
                {
                    return 0;
                }

                return count > FullGraphicFraction * store.MagSize ? 2 : 1;
            }
        }

        // Prints the map mesh again when the fill level changes graphic.
        private void RefreshGraphicLevel()
        {
            int level = GraphicLevel;
            if (level != printedLevel)
            {
                printedLevel = level;
                DirtyMapMesh(Map);
            }
        }

        /// <summary>The extension's graphic for the fill level (empty, part full, full), else the def's graphic.</summary>
        public override Graphic Graphic
        {
            get
            {
                ModExtension_AutoLoaderGraphics ext = Extension;
                int level = GraphicLevel;
                GraphicData data = ext == null ? null : level == 0 ? ext.emptyGraphic : level == 1 ? ext.halfFullGraphic : ext.fullGraphic;
                if (data == null)
                {
                    return base.Graphic;
                }

                return levelGraphics[level] ??= data.GraphicColoredFor(this);
            }
        }

        public override void Notify_ColorChanged()
        {
            for (int i = 0; i < levelGraphics.Length; i++)
            {
                levelGraphics[i] = null;
            }

            base.Notify_ColorChanged();
        }

        /// <summary>Vanilla's drawing, then the fill bar of a feeding cycle.</summary>
        protected override void DrawAt(Vector3 drawLoc, bool flip = false)
        {
            base.DrawAt(drawLoc, flip);
            if (!Feeding || ticksToCompleteInitial <= 0)
            {
                return;
            }

            GenDraw.DrawFillableBar(new GenDraw.FillableBarRequest
            {
                center = drawLoc + Vector3.up * 0.1f,
                size = AutoloaderBar.Size,
                fillPercent = 1f - (float)ticksToComplete / ticksToCompleteInitial,
                filledMat = AutoloaderBar.Filled,
                unfilledMat = AutoloaderBar.Unfilled,
                margin = AutoloaderBar.Margin,
                rotation = Rot4.North,
            });
        }

        /// <summary>The player's controls (<see cref="AutoloaderGizmos"/>) after vanilla's.</summary>
        public override IEnumerable<Gizmo> GetGizmos()
        {
            foreach (Gizmo gizmo in base.GetGizmos())
            {
                yield return gizmo;
            }

            foreach (Gizmo gizmo in AutoloaderGizmos.For(this))
            {
                yield return gizmo;
            }
        }

        /// <summary>Vanilla's inspect string, then the contents, the time left of a cycle and the replace setting.</summary>
        public override string GetInspectString()
        {
            var builder = new StringBuilder(base.GetInspectString());
            CompAmmoUser store = CompAmmoUser;
            if (store != null)
            {
                AppendLine(builder, "AMC_Standalone_Magazine".Translate(store.CurMagCount, store.MagSize, store.CurrentAmmo?.LabelCap.ToString() ?? "-"));
            }

            if (Feeding)
            {
                AppendLine(builder, "AMC_Standalone_AutoloaderFeeding".Translate(TargetTurret.LabelShortCap, ticksToComplete.TicksToSeconds().ToString("0.0")));
            }

            AppendLine(builder, (shouldReplaceAmmo ? "AMC_Standalone_AutoloaderReplaceOn" : "AMC_Standalone_AutoloaderReplaceOff").Translate());
            return builder.ToString();
        }

        private static void AppendLine(StringBuilder builder, string line)
        {
            if (builder.Length > 0)
            {
                builder.AppendLine();
            }

            builder.Append(line);
        }
    }

    /// <summary>The fill bar of an autoloader's feeding cycle: size and colours.</summary>
    [StaticConstructorOnStartup]
    internal static class AutoloaderBar
    {
        public static readonly Vector2 Size = new Vector2(1f, 0.14f);
        public const float Margin = 0.12f;
        public static readonly Material Filled = SolidColorMaterials.SimpleSolidColorMaterial(new Color(0.9f, 0.85f, 0.2f, 0.65f));
        public static readonly Material Unfilled = SolidColorMaterials.SimpleSolidColorMaterial(new Color(0.3f, 0.3f, 0.3f, 0.65f));
    }
}
