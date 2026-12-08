using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The vertical extent of a thing for deciding what a shot at a given height hits. Heights are in cells, the same
    /// scale as <see cref="WallCollisionHeight"/>.
    /// </summary>
    public struct CollisionVertical
    {
        /// <summary>Height of a wall or other full-height obstacle.</summary>
        public const float WallCollisionHeight = 2f;

        /// <summary>Share of a body's height (from its bottom) where its middle region ends and its top region begins.</summary>
        public const float BodyRegionMiddleHeight = 0.85f;

        /// <summary>Share of a body's height (from its bottom) below which a hit counts as low.</summary>
        private const float LowRegionTop = 0.45f;

        /// <summary>Bottom and top height of the thing.</summary>
        public readonly FloatRange HeightRange;

        /// <summary>Height a shot fired by the thing leaves from.</summary>
        public readonly float shotHeight;

        public CollisionVertical(Thing thing)
        {
            CalculateHeightRange(thing, out HeightRange, out shotHeight);
        }

        public float Min => HeightRange.min;

        public float Max => HeightRange.max;

        /// <summary>Which part of the body a projectile at <paramref name="projectileHeight"/> meets.</summary>
        public BodyPartHeight GetCollisionBodyHeight(float projectileHeight)
        {
            float span = HeightRange.max - HeightRange.min;
            if (span <= 0f)
            {
                return BodyPartHeight.Bottom;
            }

            float share = (projectileHeight - HeightRange.min) / span;
            if (share < LowRegionTop)
            {
                return BodyPartHeight.Bottom;
            }

            return share < BodyRegionMiddleHeight ? BodyPartHeight.Middle : BodyPartHeight.Top;
        }

        /// <summary>
        /// The thing's bottom and top height and the height its shots leave from. A pawn stands from the ground to its
        /// body height; a building rises to its fill share of a wall's height (full height for walls); anything else is
        /// treated like a building of its fill share.
        /// </summary>
        private static void CalculateHeightRange(Thing thing, out FloatRange heightRange, out float shotHeight)
        {
            if (thing == null)
            {
                heightRange = new FloatRange(0f, 0f);
                shotHeight = 0f;
                return;
            }

            float top;
            if (thing is Pawn pawn)
            {
                top = CE_Utility.GetCollisionBodyFactors(pawn).y;
            }
            else if (thing.def.Fillage == FillCategory.Full)
            {
                top = WallCollisionHeight;
            }
            else
            {
                top = thing.def.fillPercent * WallCollisionHeight;
            }

            heightRange = new FloatRange(0f, top);
            shotHeight = top * BodyRegionMiddleHeight;
        }
    }
}
