using System;
using System.Collections.Generic;
using System.Linq;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A gun's fire mode (automatic, burst, single) and aim mode (aimed, snapshot, suppressing), as with Combat Extended:
    /// the modes the gun offers come from its primary verb and its props (<see cref="FireModeRules"/>), and the player
    /// cycles through them with the turret's commands (<see cref="ModeGizmos"/>). A new comp, or one loaded with a mode
    /// the gun does not offer, starts in the first fire mode offered and the props' <c>aiAimMode</c>; a saved choice that
    /// the gun offers is kept. A mode the gun does not offer is refused: setting it leaves the mode as it was. A change
    /// is seen at once by everything that reads the mode; the verb reads the fire mode when a burst starts, so a change
    /// during a burst applies to the next one.
    /// </summary>
    public class CompFireModes : ThingComp
    {
        private FireMode currentFireMode = FireMode.AutoFire;
        private AimMode currentAimMode = AimMode.AimedShot;

        // True until the modes are first checked against what the gun offers; saved, so a comp saved before that check
        // still resets after loading. A comp saved before this flag existed loads it false: its modes are kept when the
        // gun offers them.
        private bool newComp = true;

        // What the gun offers, worked out from the def on first use (not saved).
        private FireMode[] availableFireModes;
        private AimMode[] availableAimModes;

        public CompProperties_FireModes Props => (CompProperties_FireModes)props;

        /// <summary>The fire modes the gun offers, in the order Auto, Burst, Single.</summary>
        public IReadOnlyList<FireMode> AvailableFireModes
        {
            get
            {
                EnsureModes();
                return availableFireModes;
            }
        }

        /// <summary>The aim modes the gun offers, in the order Aimed, Snapshot, Suppress.</summary>
        public IReadOnlyList<AimMode> AvailableAimModes
        {
            get
            {
                EnsureModes();
                return availableAimModes;
            }
        }

        /// <summary>The current fire mode. Setting one the gun does not offer changes nothing.</summary>
        public FireMode CurrentFireMode
        {
            get
            {
                EnsureModes();
                return currentFireMode;
            }
            set
            {
                if (AvailableFireModes.Contains(value))
                {
                    currentFireMode = value;
                }
            }
        }

        /// <summary>The current aim mode. Setting one the gun does not offer changes nothing.</summary>
        public AimMode CurrentAimMode
        {
            get
            {
                EnsureModes();
                return currentAimMode;
            }
            set
            {
                if (AvailableAimModes.Contains(value))
                {
                    currentAimMode = value;
                }
            }
        }

        /// <summary>Moves to the next fire mode the gun offers (after the last, the first).</summary>
        public void ToggleFireMode()
        {
            EnsureModes();
            currentFireMode = Next(availableFireModes, currentFireMode);
        }

        /// <summary>Moves to the next aim mode the gun offers (after the last, the first).</summary>
        public void ToggleAimMode()
        {
            EnsureModes();
            currentAimMode = Next(availableAimModes, currentAimMode);
        }

        private static T Next<T>(T[] modes, T current)
        {
            return modes.Length == 0 ? current : modes[(Array.IndexOf(modes, current) + 1) % modes.Length];
        }

        // Works out what the gun offers, once, and resets the modes of a new comp or of one holding a mode the gun does
        // not offer.
        private void EnsureModes()
        {
            if (availableFireModes != null)
            {
                return;
            }

            VerbProperties verb = parent?.def?.Verbs?.FirstOrDefault(v => v.isPrimary) ?? parent?.def?.Verbs?.FirstOrDefault();
            CompProperties_FireModes p = Props;
            TurretFireModesExtension gunModes = parent?.def?.GetModExtension<TurretFireModesExtension>();
            // Saves from the old auto/short-burst/one-round set: the short burst is gone, its name now means Burst fire.
            if (currentFireMode == FireMode.BurstFire)
            {
                currentFireMode = FireMode.AutoFire;
            }

            availableFireModes = FireModeRules.AvailableFireModes(verb?.burstShotCount ?? 1, p?.aimedBurstShotCount ?? -1,
                p?.noSingleShot ?? false, gunModes?.allowFullAuto ?? false, gunModes?.allowSingleShot ?? true,
                selectableBurst: gunModes?.allowFullAuto ?? false);
            availableAimModes = FireModeRules.AvailableAimModes(p?.noSnapshot ?? false);
            // One mode the gun does not offer resets both on purpose: Combat Extended does the same (modes-save-load).
            if (newComp || !availableFireModes.Contains(currentFireMode) || !availableAimModes.Contains(currentAimMode))
            {
                newComp = false;
                ResetModes();
            }
        }

        // The first fire mode offered and the props' aiAimMode (or the first aim mode offered when the gun does not offer it).
        private void ResetModes()
        {
            if (availableFireModes.Length > 0)
            {
                currentFireMode = availableFireModes[0];
            }

            AimMode aim = Props?.aiAimMode ?? AimMode.AimedShot;
            currentAimMode = Array.IndexOf(availableAimModes, aim) >= 0 ? aim : availableAimModes[0];
        }

        public override void PostExposeData()
        {
            base.PostExposeData();
            Scribe_Values.Look(ref currentFireMode, "currentFireMode", FireMode.AutoFire);
            Scribe_Values.Look(ref currentAimMode, "currentAimMode", AimMode.AimedShot);
            Scribe_Values.Look(ref newComp, "newComp", false);
            if (Scribe.mode == LoadSaveMode.PostLoadInit)
            {
                // The loaded modes are checked now, not at their first use.
                availableFireModes = null;
                EnsureModes();
            }
        }
    }
}
