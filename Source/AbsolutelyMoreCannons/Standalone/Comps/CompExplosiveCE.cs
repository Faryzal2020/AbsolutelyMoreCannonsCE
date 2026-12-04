using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>An item that explodes when destroyed (AMC's ammunition). The explosion comes with ammunition cook-off.</summary>
    public class CompExplosiveCE : ThingComp
    {
        public CompProperties_ExplosiveCE Props => (CompProperties_ExplosiveCE)props;
    }
}
