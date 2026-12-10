namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// The extra-shot spacing of a tick above 3600 RPM (TODO 48): shots 0..n-1 of a tick are spread evenly over the
    /// projectile's flight in that tick. Shot i (the first is 0) sits i x speedPerTick / n ahead of the muzzle.
    /// </summary>
    public static class HighRpmSpacing
    {
        public static float ExtraShotOffset(int shotsInTick, int shotIndex, float speedPerTick)
        {
            if (shotsInTick <= 1 || shotIndex <= 0 || !(speedPerTick > 0f))
            {
                return 0f;
            }

            return shotIndex * speedPerTick / shotsInTick;
        }
    }
}
