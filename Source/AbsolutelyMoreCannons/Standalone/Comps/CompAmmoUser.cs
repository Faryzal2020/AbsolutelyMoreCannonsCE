using System.Linq;
using RimWorld;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// A gun's ammunition: which ammo set it takes, which ammo is loaded and which is selected for the next reload, how
    /// many rounds the magazine holds and which projectile the loaded ammo fires. The magazine is empty when the gun is
    /// made; <see cref="LoadAmmo"/> fills it from an ammo stack (<see cref="ResetAmmoCount"/> without one),
    /// <see cref="TryUnload"/> drops its rounds as a stack, and the gun's verb takes rounds out with
    /// <see cref="TryReduceAmmoCount"/>. Who brings the ammo (colonists, autoloaders) comes in later tasks.
    /// </summary>
    public class CompAmmoUser : ThingComp
    {
        /// <summary>
        /// The turret that holds this gun, set by the turret whenever it makes or loads the gun; null for a comp that is
        /// not on a turret's gun (an autoloader's own comp).
        /// </summary>
        public Building_TurretGunCE turret;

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

        /// <summary>True when the gun has a magazine and it holds no round.</summary>
        public bool EmptyMagazine => HasMagazine && curMagCount == 0;

        /// <summary>
        /// True when the magazine is full and, for a gun that takes ammo, the loaded ammo is the selected one (a magazine
        /// full of another type still wants a reload).
        /// </summary>
        public bool FullMagazine => HasMagazine && curMagCount >= MagSize && (!UseAmmo || SelectedAmmo == CurrentAmmo);

        /// <summary>
        /// Rounds a reload of the selected ammo needs: the empty room when the selected ammo is loaded, else the whole
        /// magazine (loading another type unloads the old rounds first). 0 for a gun without a magazine.
        /// </summary>
        public int MissingToFullMagazine =>
            HasMagazine ? Magazine.MissingToFull(MagSize, curMagCount, !UseAmmo || SelectedAmmo == CurrentAmmo) : 0;

        /// <summary>Seconds a reload takes (the props' <c>reloadTime</c>, at least 0.01).</summary>
        public float ReloadTime => Props.reloadTime < MinReloadTime ? MinReloadTime : Props.reloadTime;

        private const float MinReloadTime = 0.01f;

        /// <summary>True when the gun can fire now as far as ammunition goes.</summary>
        public bool HasAmmo => !UseAmmo || curMagCount > 0;

        /// <summary>The ammo loaded now (the first ammo of the set until another is chosen).</summary>
        public AmmoDef CurrentAmmo
        {
            get => currentAmmoInt ?? FirstAmmoOfSet;
            set => currentAmmoInt = value;
        }

        /// <summary>
        /// The ammo to load at the next reload (the loaded ammo until another is chosen). Setting it records the choice
        /// only: the magazine keeps what it holds until the next reload.
        /// </summary>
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

        /// <summary>
        /// The thing whose cell the magazine's rounds drop at: the turret holding the gun, else the spawned thing that
        /// holds the comp's parent (or the parent itself).
        /// </summary>
        private Thing Holder => (Thing)turret ?? parent?.SpawnedParentOrMe;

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
        /// Loads rounds from the ammo stack <paramref name="ammo"/> into the magazine: as many as fit, after unloading the
        /// magazine (<see cref="TryUnload"/>) when the stack is another type than the loaded one. The stack shrinks by
        /// the rounds taken, or is destroyed when all of it is taken, and its ammo becomes the loaded ammo. A load never
        /// destroys rounds: <paramref name="emptyMag"/> unloads the magazine first as a type change does (the rounds are
        /// dropped near the holder, not discarded), so the stack fills an empty magazine.
        /// Returns false, and changes nothing, when <paramref name="ammo"/> is not an ammo of <see cref="CurAmmoSet"/>
        /// (or is destroyed), or when the load would take no round (an empty stack, a full magazine of the same type).
        /// Returns false too, leaving the stack and the loaded ammo as they were, when old rounds have to be unloaded
        /// and not all of them can be dropped (no spawned holder, no room near it): the rounds that found no place stay
        /// in the magazine. Without a stack: a gun that takes no ammo gets a full magazine; one that takes ammo returns
        /// false.
        /// </summary>
        public bool LoadAmmo(Thing ammo = null, bool emptyMag = false)
        {
            if (ammo == null)
            {
                if (UseAmmo)
                {
                    return false;
                }

                curMagCount = MagSize;
                return true;
            }

            if (ammo.Destroyed || !(ammo.def is AmmoDef ammoDef) || !IsInSet(ammoDef))
            {
                return false;
            }

            LoadResult result = Magazine.Load(MagSize, curMagCount, ammo.stackCount, ammoDef == CurrentAmmo && !emptyMag);
            if (result.TakenFromStack == 0)
            {
                return false;
            }

            if (result.Unloaded > 0)
            {
                // The old rounds go to the ground first; any that find no place keep the magazine as it is.
                TryUnload(out _, forbid: Holder != null && Holder.Faction != Faction.OfPlayer);
                if (curMagCount > 0)
                {
                    return false;
                }
            }

            curMagCount = result.NewCount;
            currentAmmoInt = ammoDef;
            if (result.TakenFromStack >= ammo.stackCount)
            {
                ammo.Destroy();
            }
            else if (result.TakenFromStack > 0)
            {
                ammo.stackCount -= result.TakenFromStack;
            }

            return true;
        }

        /// <summary>
        /// Drops the rounds in the magazine as one stack of <see cref="CurrentAmmo"/> near the holder's cell (the turret
        /// holding the gun, else the spawned thing holding the comp) and empties the magazine. <paramref name="forbid"/>
        /// forbids the dropped stack. Returns false, and changes nothing, when the magazine is empty, the gun takes no
        /// ammo, or the holder is not spawned. The game places more rounds than the ammo's stack limit as several
        /// stacks; <paramref name="droppedStack"/> is the last stack placed (it may have merged into a stack already
        /// there), or null. Returns false too when there is no room near the holder for every round: the rounds that
        /// found no place stay in the magazine.
        /// </summary>
        public bool TryUnload(out Thing droppedStack, bool forbid = false)
        {
            droppedStack = null;
            Thing holder = Holder;
            AmmoDef loaded = CurrentAmmo;
            if (curMagCount <= 0 || !UseAmmo || loaded == null || holder == null || !holder.Spawned)
            {
                return false;
            }

            Thing stack = ThingMaker.MakeThing(loaded);
            stack.stackCount = curMagCount;
            bool placed = GenThing.TryDropAndSetForbidden(stack, holder.Position, holder.Map, ThingPlaceMode.Near, out droppedStack, forbid);
            // Out of room part way, the game has placed some full stacks; the rest stays in the magazine.
            curMagCount = placed ? 0 : stack.stackCount;
            return placed;
        }

        private bool IsInSet(AmmoDef ammoDef) => CurAmmoSet?.ammoTypes?.Any(link => link?.ammo == ammoDef) == true;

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
