namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>A close-in weapon verb.</summary>
    public abstract class VerbCIWS : Verb_ShootCE
    {
        public VerbProperties_CIWS CiwsProps => verbProps as VerbProperties_CIWS;

        public float CiwsRange => verbProps?.range ?? 0f;
    }

    /// <summary>Close-in weapon verb that shoots down incoming overhead projectiles.</summary>
    public class VerbCIWSProjectile : VerbCIWS
    {
    }

    /// <summary>Close-in weapon verb that shoots down incoming drop pods and shuttles.</summary>
    public class VerbCIWSSkyfaller : VerbCIWS
    {
    }
}
