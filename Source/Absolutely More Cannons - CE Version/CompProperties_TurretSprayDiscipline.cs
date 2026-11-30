using Verse;

namespace AbsolutelyMoreCannons
{
    public class CompProperties_TurretSprayDiscipline : CompProperties
    {
        public bool defaultEnableSprayDiscipline = true;
        public int shotsPerTarget = 4;
        public float cycleConeDegrees = 10f;
        public float ineffectiveTimeSeconds = 1.5f;
        public int ineffectiveMinShots = 15;
        public float minEffectiveHealthDrop = 0.02f;
        public float ineffectiveCooldownSeconds = 15f;
        public bool allowToggle = true;

        public CompProperties_TurretSprayDiscipline()
        {
            compClass = typeof(CompTurretSprayDiscipline);
        }
    }
}
