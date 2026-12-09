using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// The placeholder for any button or icon AMC's code cannot find: Common/Textures/UI/missing.png. A missing icon is
    /// drawn as this placeholder, never as another button's icon, so a missing texture is obvious in game. Use
    /// <c>ContentFinder&lt;Texture2D&gt;.Get(path, ...) ?? AMCTextures.Missing</c> (the path stays a literal argument of
    /// the call for check-textures), or <see cref="OrMissing"/> for a texture that may be null or the game's bad texture.
    /// </summary>
    [StaticConstructorOnStartup]
    public static class AMCTextures
    {
        public const string MissingPath = "UI/missing";

        public static readonly Texture2D Missing = ContentFinder<Texture2D>.Get(MissingPath) ?? BaseContent.BadTex;

        /// <summary><paramref name="tex"/>, or <see cref="Missing"/> when it is null or the game's bad texture.</summary>
        public static Texture2D OrMissing(this Texture2D tex) =>
            tex != null && tex != BaseContent.BadTex ? tex : Missing;
    }
}
