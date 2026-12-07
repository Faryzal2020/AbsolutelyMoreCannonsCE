using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Adapter between vanilla <see cref="Projectile"/> and the kernel's projectile surface. The game calls vanilla's
    /// protected <c>Tick()</c> (every tick), <c>TickInterval(int)</c> (the flight: every tick on screen, in steps of
    /// several ticks off screen), <c>Impact(Thing, bool)</c> and reads the get-only <c>ExactPosition</c> and
    /// <c>ExactRotation</c> (drawing, interceptors), which are overridden here from the kernel's own flight; shared code (written
    /// against Combat Extended's projectile) calls and overrides a public <c>Tick()</c> and a one-argument
    /// <c>Impact(Thing hitThing)</c>, and reads damage as a settable float. One class cannot declare both shapes (an
    /// override cannot widen access or change a type, and a second <c>Impact</c> overload on <see cref="ProjectileCE"/>
    /// would make Harmony's declared-method lookup for the shared impact patches ambiguous), so the vanilla overrides live
    /// here and forward to <see cref="ProjectileCE"/>.
    /// </summary>
    public abstract class ProjectileKernelBase : Projectile
    {
        private bool impactBlockedByShield;

        /// <summary>
        /// Vanilla's (integer) damage; follows the kernel's damage, which shared code may set, rounded to the nearest
        /// whole number. Reading it has no side effect (no random draw), so UI and inspection reads change nothing.
        /// </summary>
        public sealed override int DamageAmount => Mathf.RoundToInt(KernelDamageAmount);

        /// <summary>
        /// Where the projectile is, as vanilla reads it (drawing, <c>DrawPos</c>, <see cref="RimWorld.CompProjectileInterceptor"/>,
        /// telemetry): the kernel's own flight position (a flat shot's, or an overhead shell's on its line from the muzzle to
        /// its landing point) with y = the draw altitude.
        /// </summary>
        public sealed override Vector3 ExactPosition => KernelDrawPosition;

        /// <summary>The flight direction as vanilla reads it (drawing, the damage angle): the kernel's heading.</summary>
        public sealed override Quaternion ExactRotation => KernelRotation;

        /// <summary>
        /// How often the game moves the projectile (vanilla: every tick on screen, every 15 off screen); the kernel may
        /// ask for less (<see cref="KernelUpdateRateTicks"/>), so that its flight ends on the tick it reaches its end.
        /// </summary>
        public sealed override int UpdateRateTicks => KernelUpdateRateTicks(base.UpdateRateTicks);

        /// <summary>Vanilla's per-tick entry point (sounds; no movement); forwards to the kernel's public tick.</summary>
        protected sealed override void Tick()
        {
            KernelTick();
        }

        /// <summary>Vanilla's flight entry point (moves the projectile <paramref name="delta"/> ticks); forwards to the kernel.</summary>
        protected sealed override void TickInterval(int delta)
        {
            KernelTickInterval(delta);
        }

        /// <summary>
        /// Vanilla's impact entry point (flight end, interception, shields); forwards to the kernel's impact. Every kernel
        /// impact ends the projectile (the kernel has no delayed fuse): it is destroyed afterwards even when something in
        /// the impact's chain throws (another mod's hook on <c>TakeDamage</c>, a shared impact prefix), so it cannot stay at
        /// its flight's end and impact again on every tick (vanilla destroys first and has no such case).
        /// </summary>
        protected sealed override void Impact(Thing hitThing, bool blockedByShield = false)
        {
            impactBlockedByShield = blockedByShield;
            try
            {
                KernelImpact(hitThing);
            }
            finally
            {
                if (!Destroyed)
                {
                    Destroy();
                }
            }
        }

        protected abstract float KernelDamageAmount { get; }

        protected abstract Vector3 KernelDrawPosition { get; }

        protected abstract Quaternion KernelRotation { get; }

        protected abstract int KernelUpdateRateTicks(int vanillaRate);

        protected abstract void KernelTick();

        protected abstract void KernelTickInterval(int delta);

        protected abstract void KernelImpact(Thing hitThing);

        /// <summary>Vanilla's damage for this projectile's def and launching equipment.</summary>
        protected int VanillaDamageAmount => base.DamageAmount;

        /// <summary>Vanilla <see cref="Projectile"/>'s position (its parametric flight from origin to destination).</summary>
        protected Vector3 VanillaExactPosition => base.ExactPosition;

        /// <summary>Vanilla <see cref="Projectile"/>'s rotation (origin to destination).</summary>
        protected Quaternion VanillaExactRotation => base.ExactRotation;

        /// <summary>True when the projectile was stopped by a shield (the impact being run).</summary>
        protected bool ImpactBlockedByShield => impactBlockedByShield;

        /// <summary>Ends the flight through vanilla's impact entry point (shields: <paramref name="blockedByShield"/>).</summary>
        protected void ImpactThroughVanilla(Thing hitThing, bool blockedByShield)
        {
            Impact(hitThing, blockedByShield);
        }

        /// <summary>Runs vanilla <see cref="Projectile"/>'s per-tick work (sounds).</summary>
        protected void VanillaTick()
        {
            base.Tick();
        }

        /// <summary>Runs vanilla <see cref="Projectile"/>'s flight for <paramref name="delta"/> ticks (may impact).</summary>
        protected void VanillaTickInterval(int delta)
        {
            base.TickInterval(delta);
        }

        /// <summary>
        /// The comps' share of a flight step (<c>ThingWithComps.TickInterval</c>, which vanilla's flight runs first), for a
        /// flight the kernel moves itself.
        /// </summary>
        protected void CompsTickInterval(int delta)
        {
            var comps = AllComps;
            for (int i = 0; i < comps.Count; i++)
            {
                comps[i].CompTickInterval(delta);
            }
        }

        /// <summary>Ends the projectile through vanilla <see cref="Projectile"/>'s impact (clamour, effecter, destroy).</summary>
        protected void VanillaImpact(Thing hitThing)
        {
            base.Impact(hitThing, impactBlockedByShield);
            impactBlockedByShield = false;
        }
    }
}
