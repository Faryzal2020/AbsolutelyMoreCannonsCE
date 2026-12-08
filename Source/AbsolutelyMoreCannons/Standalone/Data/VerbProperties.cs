using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>Verb data for AMC's turret guns: &lt;li Class="CombatExtended.VerbPropertiesCE"&gt; in &lt;verbs&gt;.</summary>
    public class VerbPropertiesCE : VerbProperties
    {
        public RecoilPattern recoilPattern = RecoilPattern.None;
        public float recoilAmount;
        public bool ignorePartialLoSBlocker;

        /// <summary>Rounds taken from the magazine per shot (Combat Extended's default 1).</summary>
        public int ammoConsumedPerShotCount = 1;

        // Indirect (mortar) fire.
        public float indirectFirePenalty;
        public float circularError;
    }

    /// <summary>A close-in weapon verb: shoots down incoming threats and can be told to hold fire.</summary>
    public abstract class VerbProperties_CIWS : VerbPropertiesCE
    {
        public string holdFireIcon = "UI/Commands/HoldFire";
        public string holdFireLabel;
        public string holdFireDesc;
    }

    /// <summary>Close-in weapon verb that targets incoming projectiles.</summary>
    public class VerbProperties_CIWSProjectile : VerbProperties_CIWS
    {
    }

    /// <summary>Close-in weapon verb that targets incoming drop pods and shuttles.</summary>
    public class VerbProperties_CIWSSkyfaller : VerbProperties_CIWS
    {
    }
}
