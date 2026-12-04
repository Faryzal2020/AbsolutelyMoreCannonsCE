using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>A turret's firing arc. The kernel does not limit the arc yet, so every target is within it.</summary>
    public class CompFireArc : ThingComp
    {
        public CompProperties_FireArc Props => (CompProperties_FireArc)props;

        /// <summary>True when the turret may fire at <paramref name="tgt"/> as far as its arc goes.</summary>
        public bool WithinFireArc(LocalTargetInfo tgt)
        {
            return true;
        }
    }
}
