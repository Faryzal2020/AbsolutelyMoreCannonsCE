using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>A gun's fire mode (automatic, burst, single) and aim mode. The player's gizmo comes in a later phase.</summary>
    public class CompFireModes : ThingComp
    {
        private FireMode currentFireMode = FireMode.AutoFire;
        private AimMode currentAimMode = AimMode.AimedShot;

        public CompProperties_FireModes Props => (CompProperties_FireModes)props;

        public FireMode CurrentFireMode
        {
            get => currentFireMode;
            set => currentFireMode = value;
        }

        public AimMode CurrentAimMode
        {
            get => currentAimMode;
            set => currentAimMode = value;
        }

        public override void PostExposeData()
        {
            base.PostExposeData();
            Scribe_Values.Look(ref currentFireMode, "currentFireMode", FireMode.AutoFire);
            Scribe_Values.Look(ref currentAimMode, "currentAimMode", AimMode.AimedShot);
        }
    }
}
