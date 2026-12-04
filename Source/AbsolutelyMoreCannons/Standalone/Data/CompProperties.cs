using System.Collections.Generic;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>A gun that uses ammunition from an ammo set and holds a magazine.</summary>
    public class CompProperties_AmmoUser : CompProperties
    {
        public AmmoSetDef ammoSet;
        public int magazineSize;
        /// <summary>Seconds to reload (Combat Extended's default).</summary>
        public float reloadTime = 1f;
        /// <summary>Loads one round per reload instead of a whole stack (Combat Extended's field; no AMC def sets it, and
        /// the kernel does not act on it yet).</summary>
        public bool reloadOneAtATime;

        public CompProperties_AmmoUser()
        {
            compClass = typeof(CompAmmoUser);
        }
    }

    /// <summary>An ammo user that also accepts the ammunition of further ammo sets (the autoloaders).</summary>
    public class CompProperties_AmmoListUser : CompProperties_AmmoUser
    {
        public List<AmmoSetDef> additionalAmmoSets = new List<AmmoSetDef>();

        public CompProperties_AmmoListUser()
        {
            compClass = typeof(CompAmmoListUser);
        }
    }

    /// <summary>Fragments a projectile or ammo item throws when it explodes.</summary>
    public class CompProperties_Fragments : CompProperties
    {
        public List<ThingDefCountClass> fragments = new List<ThingDefCountClass>();
        /// <summary>Vertical launch angle range of the fragments, in degrees (Combat Extended's default).</summary>
        public FloatRange fragAngleRange = new FloatRange(0.5f, 5f);

        public CompProperties_Fragments()
        {
            compClass = typeof(CompFragments);
        }
    }

    /// <summary>Fire modes and aim modes of a gun.</summary>
    public class CompProperties_FireModes : CompProperties
    {
        /// <summary>Shots per aimed burst; -1 means the verb's burst count (Combat Extended's default).</summary>
        public int aimedBurstShotCount = -1;
        public bool aiUseBurstMode;
        public bool noSingleShot;
        public bool noSnapshot;
        public AimMode aiAimMode = AimMode.AimedShot;

        public CompProperties_FireModes()
        {
            compClass = typeof(CompFireModes);
        }
    }

    /// <summary>Propellant charges of an artillery piece: one projectile speed per charge.</summary>
    public class CompProperties_Charges : CompProperties
    {
        public List<int> chargeSpeeds = new List<int>();

        public CompProperties_Charges()
        {
            compClass = typeof(CompCharges);
        }
    }

    /// <summary>An item that explodes when destroyed (AMC uses it on ammunition).</summary>
    public class CompProperties_ExplosiveCE : CompProperties
    {
        public DamageDef explosiveDamageType;
        public float damageAmountBase = -1f;
        public float explosiveRadius = 1.9f;
        public bool applyDamageToExplosionCellsNeighbors;
        public float screenShakeFactor;

        public CompProperties_ExplosiveCE()
        {
            compClass = typeof(CompExplosiveCE);
        }
    }

    /// <summary>Draws a gun's firing arc.</summary>
    public class CompProperties_FireArc : CompProperties
    {
        public FloatRange spanRange = new FloatRange(0f, 360f);
        public float maxSpanDeviation = 360f;
        public float lineLength = 3f;

        public CompProperties_FireArc()
        {
            compClass = typeof(CompFireArc);
        }
    }

    /// <summary>Lets a projectile be shot down by a close-in weapon. Set by the projectile base def, not by AMC's XML.</summary>
    public class CompProperties_CIWSImpactHandler : CompProperties
    {
        public CompProperties_CIWSImpactHandler()
        {
            compClass = typeof(CompCIWSImpactHandler);
        }
    }
}
