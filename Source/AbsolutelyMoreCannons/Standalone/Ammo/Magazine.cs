namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>The outcome of loading a stack of rounds into a magazine (<see cref="Magazine.Load"/>).</summary>
    public readonly struct LoadResult
    {
        /// <summary>Rounds in the magazine after loading.</summary>
        public readonly int NewCount;

        /// <summary>Rounds taken out of the stack.</summary>
        public readonly int TakenFromStack;

        /// <summary>Rounds of the old type taken out of the magazine before loading (0 when the type stays).</summary>
        public readonly int Unloaded;

        public LoadResult(int newCount, int takenFromStack, int unloaded)
        {
            NewCount = newCount;
            TakenFromStack = takenFromStack;
            Unloaded = unloaded;
        }
    }

    /// <summary>
    /// The arithmetic of a magazine, without any game types: how many rounds a reload needs and what loading a stack does
    /// to the magazine and the stack. A negative size, count or stack is treated as 0, and a count above the size as the
    /// size.
    /// </summary>
    public static class Magazine
    {
        /// <summary>
        /// Rounds missing to a full magazine of the selected ammo: the empty room when the selected ammo is the loaded one
        /// (<paramref name="selectedIsLoaded"/>), else the whole magazine, since loading another type unloads it first.
        /// </summary>
        public static int MissingToFull(int magSize, int curCount, bool selectedIsLoaded)
        {
            int size = NonNegative(magSize);
            return selectedIsLoaded ? size - Clamp(curCount, size) : size;
        }

        /// <summary>
        /// Loads <paramref name="stackCount"/> rounds. When the stack is another type than the loaded one
        /// (<paramref name="sameType"/> false), the whole old content is unloaded first. Takes as many rounds as fit; the
        /// new count is never above <paramref name="magSize"/> nor below 0. A load that would take no round (an empty
        /// stack, a full magazine of the same type, a magazine of size 0) does nothing: nothing is unloaded and the count
        /// stays (TakenFromStack 0, Unloaded 0).
        /// </summary>
        public static LoadResult Load(int magSize, int curCount, int stackCount, bool sameType)
        {
            int size = NonNegative(magSize);
            int current = Clamp(curCount, size);
            int unloaded = sameType ? 0 : current;
            int taken = System.Math.Min(NonNegative(stackCount), size - (current - unloaded));
            if (taken == 0)
            {
                return new LoadResult(current, 0, 0);
            }

            return new LoadResult(current - unloaded + taken, taken, unloaded);
        }

        private static int NonNegative(int value) => value < 0 ? 0 : value;

        private static int Clamp(int value, int max) => value < 0 ? 0 : value > max ? max : value;
    }
}
