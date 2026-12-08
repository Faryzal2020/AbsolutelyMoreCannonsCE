using System.Collections.Generic;
using UnityEngine;
using Verse;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>A turret top that turns at a limited speed instead of snapping to its target.</summary>
    public class NonSnapTurretExtension : DefModExtension
    {
        // Same defaults as Combat Extended, so defs that omit them read the same.
        public float speed = 1f;
        public float preferedAngleRange = -1f;
        public float angleWeightMultiplier = 1f;
        public float minAngleWeight = 0.1f;
    }

    /// <summary>Where a gun ejects its spent casings.</summary>
    public class GunDrawExtension : DefModExtension
    {
        public Vector2 CasingOffset = Vector2.zero;
        public float CasingAngleOffset;

        // Randomised casing ejection.
        public bool AdvancedCasingVariables;
        public FloatRange CasingAngleOffsetRange = new FloatRange(0f, 0f);
        public FloatRange CasingLifeTimeOverrideRange = new FloatRange(-1f, 1f);
        public FloatRange CasingSpeedOverrideRange = new FloatRange(-1f, 1f);
        public Vector2 CasingOffsetRandomRange = Vector2.zero;
        public float CasingRotationRandomRange;
    }

    /// <summary>Muzzle positions of a gun with several barrels.</summary>
    public class MultiBarrelExtension : DefModExtension
    {
        public List<Vector2> offsets = new List<Vector2>();
    }

    /// <summary>
    /// Graphics and sounds of an autoloader building (<see cref="Building_AutoloaderCE"/>): the graphic drawn when it
    /// holds more than 75 % of its capacity, some rounds, or none (each falling back to the def's own graphic), the sound
    /// played while it feeds a turret, and the sound at the end of a feed (falling back to the turret gun's interact
    /// sound).
    /// </summary>
    public class ModExtension_AutoLoaderGraphics : DefModExtension
    {
        public GraphicData fullGraphic;
        public GraphicData halfFullGraphic;
        public GraphicData emptyGraphic;
        public SoundDef reloadingSustainer;
        public SoundDef reloadCompleteSound;
    }

    /// <summary>Extra thing-def data; AMC's turret guns inherit MenuHidden from their base def.</summary>
    public class ThingDefExtensionCE : DefModExtension
    {
        public bool MenuHidden;
    }
}

namespace AbsolutelyMoreCannons.Standalone.ImpactFX
{
    /// <summary>Flecks shown where a projectile hits or explodes.</summary>
    public class EffectProjectileExtension : DefModExtension
    {
        public bool CreateTerrainEffects = true;
        public FleckDef explosionFleckDef;
        public float explosionFleckSize = 1f;
        public FleckDef ImpactFleckDef;
        public float ImpactFleckSize = 1f;
        public FleckDef ImpactGlowFleckDef;
        public float ImpactGlowFleckSize = 1f;
    }
}
