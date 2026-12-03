namespace AbsolutelyMoreCannons.Loader
{
    public static class RefusalMessages
    {
        private const string Prefix = "Absolutely More Cannons was not loaded: ";

        public static string For(RefusalReason reason, string detail)
        {
            switch (reason)
            {
                case RefusalReason.CeLoadedAfter:
                    return Prefix + "Combat Extended is active but loads after it. Move Absolutely More Cannons below Combat Extended in the mod list and restart.";
                case RefusalReason.CeRequiredInThisBuild:
                    return Prefix + "this build requires Combat Extended.";
                case RefusalReason.PayloadMissing:
                    return Prefix + "payload not found at " + detail + ".";
                case RefusalReason.PayloadLoadFailed:
                    return Prefix + "payload failed to load: " + detail;
                default:
                    return Prefix + reason;
            }
        }
    }
}
