using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>Geometry helpers shared code uses for collision checks.</summary>
    public static class CE_Utility
    {
        /// <summary>Standing height of a pawn of body size 1, in cells (a wall is 2).</summary>
        private const float StandingHeightAtBodySize1 = 1.5f;

        /// <summary>Share of standing height a downed pawn keeps.</summary>
        private const float DownedHeightShare = 0.3f;

        /// <summary>
        /// A pawn's collision width and height in cells (x = width, y = height): both grow with the square root of body
        /// size; a downed pawn is low.
        /// </summary>
        public static Vector2 GetCollisionBodyFactors(Pawn pawn)
        {
            if (pawn == null)
            {
                return Vector2.zero;
            }

            float scale = Mathf.Sqrt(Mathf.Max(pawn.BodySize, 0.01f));
            float width = Mathf.Clamp(scale * 0.5f, 0.1f, 1f);
            float height = StandingHeightAtBodySize1 * scale;
            if (pawn.Downed)
            {
                height *= DownedHeightShare;
            }

            return new Vector2(width, height);
        }

        /// <summary>The box a thing occupies: its footprint (a pawn's body width) and its collision height.</summary>
        public static Bounds GetBoundsFor(Thing thing)
        {
            if (thing == null)
            {
                return new Bounds();
            }

            var vertical = new CollisionVertical(thing);
            float height = Mathf.Max(vertical.Max - vertical.Min, 0.01f);
            Vector3 centre = thing.DrawPos;
            centre.y = vertical.Min + height / 2f;

            Vector3 size;
            if (thing is Pawn pawn)
            {
                float width = GetCollisionBodyFactors(pawn).x;
                size = new Vector3(width, height, width);
            }
            else
            {
                IntVec2 footprint = thing.RotatedSize;
                size = new Vector3(footprint.x, height, footprint.z);
            }

            return new Bounds(centre, size);
        }
    }
}
