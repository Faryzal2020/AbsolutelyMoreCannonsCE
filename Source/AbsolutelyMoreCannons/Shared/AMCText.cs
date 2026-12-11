using System;
using Verse;

namespace AbsolutelyMoreCannons
{
    /// <summary>
    /// Keyed text with placeholders, filled in exactly as written.
    /// <para>
    /// <c>"AMC_Key".Translate(a, b)</c> runs the game's formatter over the finished line: it capitalises the letter after
    /// every <c>:</c>, <c>!</c>, <c>?</c>, line break and <c>". "</c> (also inside the arguments and inside closing rich
    /// text tags such as <c>&lt;/b&gt;</c>), merges runs of spaces into one, and rewrites " a e" to " an e". AMC's
    /// indented inspect lines, column-aligned HUD lines and rich text do not survive that.
    /// </para>
    /// <para>
    /// <see cref="TranslateExact"/> looks the key up the same way (<c>Translate()</c>, so the active language and then
    /// English) and only replaces <c>{0}</c>, <c>{1}</c>, ... with the arguments. Numbers are formatted by the caller
    /// (<c>value.ToString("F1")</c>), so a keyed text holds plain <c>{0}</c> placeholders and nothing else in braces.
    /// Call it at the point of use, never from a static or Def initialiser: languages are not loaded yet there.
    /// </para>
    /// </summary>
    public static class AMCText
    {
        /// <summary>The text of <paramref name="key"/> with <c>{n}</c> replaced by <paramref name="args"/>, nothing else changed.</summary>
        public static string TranslateExact(this string key, params object[] args)
        {
            string text = key.Translate();
            if (text == null || args == null || args.Length == 0)
            {
                return text;
            }
            try
            {
                return string.Format(text, args);
            }
            catch (FormatException ex)
            {
                // A translation with a stray brace or a placeholder the code does not fill: show the text unfilled.
                Log.ErrorOnce($"[AMC] Keyed text '{key}' cannot be filled in: {ex.Message}", key.GetHashCode() ^ 0x414D43);
                return text;
            }
        }
    }
}
