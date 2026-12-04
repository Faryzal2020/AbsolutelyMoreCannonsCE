namespace AbsolutelyMoreCannons.Standalone.Compatibility
{
    /// <summary>Multiplayer state for shared code. The kernel has no multiplayer support, so it never reports a session.</summary>
    public static class Multiplayer
    {
        public static bool InMultiplayer => false;
    }
}
