using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Adapter between vanilla <see cref="Projectile"/> and the kernel's projectile surface. The game calls vanilla's
    /// protected <c>Tick()</c> (every tick), <c>TickInterval(int)</c> (the flight: every tick on screen, in steps of
    /// several ticks off screen), <c>Impact(Thing, bool)</c> and the get-only <c>ExactPosition</c>; shared code (written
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

        /// <summary>Vanilla's impact entry point (flight end, interception, shields); forwards to the kernel's impact.</summary>
        protected sealed override void Impact(Thing hitThing, bool blockedByShield = false)
        {
            impactBlockedByShield = blockedByShield;
            KernelImpact(hitThing);
        }

        protected abstract float KernelDamageAmount { get; }

        protected abstract void KernelTick();

        protected abstract void KernelTickInterval(int delta);

        protected abstract void KernelImpact(Thing hitThing);

        /// <summary>Vanilla's damage for this projectile's def and launching equipment.</summary>
        protected int VanillaDamageAmount => base.DamageAmount;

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

        /// <summary>Ends the projectile through vanilla <see cref="Projectile"/>'s impact (clamour, effecter, destroy).</summary>
        protected void VanillaImpact(Thing hitThing)
        {
            base.Impact(hitThing, impactBlockedByShield);
            impactBlockedByShield = false;
        }
    }
}
