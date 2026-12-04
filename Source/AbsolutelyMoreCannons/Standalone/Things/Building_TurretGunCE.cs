using System.Text;
using RimWorld;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// The kernel's turret: a vanilla <see cref="Building_TurretGun"/> (targeting, warm-up, burst, cooldown, manning,
    /// power) with the members shared code reads on a turret: the gun and its ammo and fire-mode comps, the non-snapping
    /// traverse extension and rotation, the firing arc. It fires from the gun's magazine: with too few rounds for a shot
    /// its verb is not available, so vanilla's turret starts no burst (see <see cref="Verb_LaunchProjectileCE.Available"/>),
    /// and its inspect string shows the magazine. The traverse speed comes in a later task; until then the top turns as
    /// vanilla's does.
    /// </summary>
    public class Building_TurretGunCE : Building_TurretGun
    {
        /// <summary>The turret's gun (vanilla's <c>gun</c>).</summary>
        public Thing Gun => gun;

        /// <summary>The gun's ammo comp, or null when the gun uses no ammunition.</summary>
        public CompAmmoUser CompAmmo => gun?.TryGetComp<CompAmmoUser>();

        /// <summary>The gun's fire-mode comp, or null.</summary>
        public CompFireModes CompFireModes => gun?.TryGetComp<CompFireModes>();

        /// <summary>The turret's firing-arc comp, or null when its arc is unrestricted.</summary>
        public CompFireArc CompFireArc => GetComp<CompFireArc>();

        /// <summary>The turret's manning comp, or null when it needs no gunner.</summary>
        public CompMannable MannableComp => mannableComp;

        /// <summary>The turret's traverse-speed extension, or null when its top turns without a speed limit.</summary>
        public NonSnapTurretExtension NonSnapExtension => def.GetModExtension<NonSnapTurretExtension>();

        /// <summary>True when the turret's def gives its top a traverse speed.</summary>
        public bool NonSnap => NonSnapExtension != null;

        /// <summary>Rotation of the top in degrees (vanilla's <see cref="TurretTop.CurRotation"/>).</summary>
        public float NonSnapTurretRot
        {
            get => top?.CurRotation ?? 0f;
            set
            {
                if (top != null)
                {
                    top.CurRotation = value;
                }
            }
        }

        /// <summary>Signed degrees the top still has to turn to face the current target; 0 without a target.</summary>
        public float DeltaAngle
        {
            get
            {
                LocalTargetInfo target = CurrentTarget;
                if (!target.IsValid || top == null)
                {
                    return 0f;
                }

                float wanted = (target.CenterVector3 - DrawPos).AngleFlat();
                return Mathf.DeltaAngle(top.CurRotation, wanted);
            }
        }

        /// <summary>True for a mortar, or when the gun's projectile flies over obstacles.</summary>
        public bool IsMortarOrProjectileFliesOverhead =>
            def.building.IsMortar || (AttackVerb != null && AttackVerb.ProjectileFliesOverhead());

        /// <summary>The turret's top (vanilla's protected <c>top</c>), readable by shared code.</summary>
        public new TurretTop top => base.top;

        /// <summary>Ticks of warm-up left before the next burst (vanilla's protected field), readable and writable.</summary>
        public new int burstWarmupTicksLeft
        {
            get => base.burstWarmupTicksLeft;
            set => base.burstWarmupTicksLeft = value;
        }

        // The kernel declares its own Tick, BeginBurst, BurstComplete and DrawAt so that patches shared code applies to
        // "the backend turret's" methods land on kernel turrets only, as they land on CE's turrets only in the CE build,
        // instead of on vanilla's methods, which every vanilla turret runs. Each calls vanilla's at the point where vanilla
        // does that thing.

        protected override void Tick()
        {
            base.Tick();
        }

        protected override void BeginBurst()
        {
            base.BeginBurst();
        }

        protected override void BurstComplete()
        {
            base.BurstComplete();
        }

        protected override void DrawAt(Vector3 drawLoc, bool flip = false)
        {
            base.DrawAt(drawLoc, flip);
        }

        /// <summary>Vanilla's inspect string, then the magazine and, when it cannot fire a shot, that it has no ammo.</summary>
        public override string GetInspectString()
        {
            string text = base.GetInspectString();
            CompAmmoUser ammo = CompAmmo;
            if (ammo == null || !ammo.UseAmmo)
            {
                return text;
            }

            var builder = new StringBuilder(text);
            if (builder.Length > 0)
            {
                builder.AppendLine();
            }

            string ammoLabel = ammo.CurrentAmmo?.LabelCap.ToString() ?? "-";
            builder.Append("AMC_Standalone_Magazine".Translate(ammo.CurMagCount, ammo.MagSize, ammoLabel));
            bool canFire = AttackVerb is Verb_LaunchProjectileCE verb ? verb.HasAmmoForShot : ammo.HasAmmo;
            if (!canFire)
            {
                builder.AppendLine();
                builder.Append("AMC_Standalone_NoAmmo".Translate());
            }

            return builder.ToString();
        }
    }
}
