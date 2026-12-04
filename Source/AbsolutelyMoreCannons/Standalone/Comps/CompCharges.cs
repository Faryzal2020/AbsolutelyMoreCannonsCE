using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>Propellant charges of an artillery piece. Charges come with indirect fire; no charge is chosen yet.</summary>
    public class CompCharges : ThingComp
    {
        public CompProperties_Charges Props => (CompProperties_Charges)props;
    }
}
