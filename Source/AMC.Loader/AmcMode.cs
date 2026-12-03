namespace AbsolutelyMoreCannons.Loader
{
    /// <summary>The mode the loader chose at startup. Set once by <see cref="AmcLoaderMod"/>.</summary>
    public static class AmcMode
    {
        public static AmcModeKind Current { get; private set; } = AmcModeKind.Refused;
        public static RefusalReason Reason { get; private set; } = RefusalReason.None;
        public static string Summary { get; private set; }
        /// <summary>Full path of the loaded payload DLL; null when no payload was loaded.</summary>
        public static string PayloadPath { get; private set; }

        private static bool set;

        internal static void Set(ModeResult result, string payloadPath)
        {
            if (set) return;
            set = true;
            Current = result.Mode;
            Reason = result.Reason;
            Summary = ModeDecision.Summary(result);
            PayloadPath = result.Mode == AmcModeKind.Refused ? null : payloadPath;
        }
    }
}
