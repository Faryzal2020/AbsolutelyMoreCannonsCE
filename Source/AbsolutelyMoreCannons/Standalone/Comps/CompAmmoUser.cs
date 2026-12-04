using System.Linq;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A gun's ammunition: which ammo set it takes, which ammo is loaded and which is selected for the next reload, how
    /// many rounds the magazine holds and which projectile the loaded ammo fires. The magazine is empty when the gun is
    /// made; <see cref="ResetAmmoCount"/> fills it and the gun's verb takes rounds out with
    /// <see cref="TryReduceAmmoCount"/>. Reloading by colonists comes in a later phase.
    /// </summary>
    public class CompAmmoUser : ThingComp
    {
        private int curMagCount;
        // Shared code (CompTurretModeSwap) reads the loaded ammo from this field by name when it swaps a turret.
        private AmmoDef currentAmmoInt;
        private AmmoDef selectedAmmo;

        public CompProperties_AmmoUser Props => (CompProperties_AmmoUser)props;

        /// <summary>The ammo set the gun takes.</summary>
        public virtual AmmoSetDef CurAmmoSet => Props.ammoSet;

        /// <summary>True when the gun takes ammunition at all.</summary>
        public bool UseAmmo => CurAmmoSet != null;

        /// <summary>True when the gun holds rounds in a magazine (rather than firing straight from a stack).</summary>
        public bool HasMagazine => Props.magazineSize > 0;

        /// <summary>Rounds a full magazine holds.</summary>
        public int MagSize => Props.magazineSize;

        /// <summary>Rounds in the magazine now.</summary>
        public int CurMagCount
        {
            get => curMagCount;
            set => curMagCount = value < 0 ? 0 : value;
        }

        /// <summary>True when the gun can fire now as far as ammunition goes.</summary>
        public bool HasAmmo => !UseAmmo || curMagCount > 0;

        /// <summary>The ammo loaded now (the first ammo of the set until another is chosen).</summary>
        public AmmoDef CurrentAmmo
        {
            get => currentAmmoInt ?? FirstAmmoOfSet;
            set => currentAmmoInt = value;
        }

        /// <summary>The ammo to load at the next reload (the loaded ammo until another is chosen).</summary>
        public virtual AmmoDef SelectedAmmo
        {
            get => selectedAmmo ?? CurrentAmmo;
            set => selectedAmmo = value;
        }

        /// <summary>
        /// The projectile the loaded ammo fires: the projectile its entry in <see cref="CurAmmoSet"/> names; null when
        /// the gun takes no ammo or the set has no entry for it.
        /// </summary>
        public ThingDef CurAmmoProjectile
        {
            get
            {
                AmmoDef ammo = CurrentAmmo;
                return ammo == null ? null : CurAmmoSet?.ammoTypes?.FirstOrDefault(link => link?.ammo == ammo)?.projectile;
            }
        }

        private AmmoDef FirstAmmoOfSet => CurAmmoSet?.ammoTypes?.FirstOrDefault(link => link?.ammo != null)?.ammo;

        public override void Initialize(CompProperties props)
        {
            base.Initialize(props);
            currentAmmoInt = FirstAmmoOfSet;
        }

        /// <summary>
        /// Fills the magazine. With <paramref name="newAmmo"/> it first loads and selects that ammo; without it the
        /// current ammo stays.
        /// </summary>
        public void ResetAmmoCount(AmmoDef newAmmo = null)
        {
            if (newAmmo != null)
            {
                currentAmmoInt = newAmmo;
                selectedAmmo = newAmmo;
            }

            curMagCount = MagSize;
        }

        /// <summary>
        /// Takes <paramref name="ammoCount"/> rounds out of the magazine. Returns false, and leaves the magazine as it
        /// is, when fewer rounds are left. A gun that takes no ammo always succeeds.
        /// </summary>
        public bool TryReduceAmmoCount(int ammoCount = 1)
        {
            if (!UseAmmo)
            {
                return true;
            }

            if (ammoCount < 0 || curMagCount < ammoCount)
            {
                return false;
            }

            curMagCount -= ammoCount;
            return true;
        }

        public override void PostExposeData()
        {
            base.PostExposeData();
            Scribe_Values.Look(ref curMagCount, "curMagCount");
            Scribe_Defs.Look(ref currentAmmoInt, "currentAmmo");
            Scribe_Defs.Look(ref selectedAmmo, "selectedAmmo");
        }
    }
}
