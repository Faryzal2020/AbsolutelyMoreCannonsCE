namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>A close-in weapon verb. Interception is the last phase; until then the turret uses its ordinary verb.</summary>
    public abstract class VerbCIWS : Verb_ShootCE
    {
    }

    /// <summary>Close-in weapon verb that shoots down incoming projectiles.</summary>
    public class VerbCIWSProjectile : VerbCIWS
    {
    }

    /// <summary>Close-in weapon verb that shoots down incoming drop pods and shuttles.</summary>
    public class VerbCIWSSkyfaller : VerbCIWS
    {
    }
}
