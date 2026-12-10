namespace AbsolutelyMoreCannons.Standalone
{
    // Member names are the ones AMC's XML and shared code use; the order puts the default first.

    /// <summary>How carefully a shooter aims.</summary>
    public enum AimMode : byte
    {
        AimedShot,
        SuppressFire,
        Snapshot
    }

    /// <summary>How many shots one trigger pull fires.</summary>
    public enum FireMode : byte
    {
        AutoFire,
        BurstFire,
        SingleFire,
        FullAuto
    }

    /// <summary>How a gun's recoil moves its aim between shots.</summary>
    public enum RecoilPattern : byte
    {
        None,
        Regular,
        Mounted
    }
}
