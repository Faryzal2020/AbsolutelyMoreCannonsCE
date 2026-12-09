using System.Collections.Generic;
using RimWorld;
using Verse;
using Verse.AI;

namespace AbsolutelyMoreCannons.Standalone
{
    /// <summary>
    /// Hauling work: reload any of the colony's kernel turrets whose magazine is not full (or holds another ammo than the
    /// selected one) with the nearest usable stack of its selected ammo (<see cref="ReloadUtility"/>). Colonists take the
    /// closest such turret.
    /// </summary>
    public class WorkGiver_ReloadTurrets : WorkGiver_Scanner
    {
        public override PathEndMode PathEndMode => PathEndMode.InteractionCell;

        public override bool ShouldSkip(Pawn pawn, bool forced = false)
        {
            return pawn?.Map == null
                || pawn.Faction != Faction.OfPlayer
                || !ReloadablesRegistry.AnyPlayerTurretCandidate(pawn.Map, requireNeedsReloadAndAmmo: !forced);
        }

        public override IEnumerable<Thing> PotentialWorkThingsGlobal(Pawn pawn)
        {
            return ReloadablesRegistry.TurretThingsOnMap(pawn?.Map);
        }

        public override bool HasJobOnThing(Pawn pawn, Thing t, bool forced = false)
        {
            return t is Building_TurretGunCE turret && ReloadUtility.CanReload(pawn, turret, forced);
        }

        public override Job JobOnThing(Pawn pawn, Thing t, bool forced = false)
        {
            return t is Building_TurretGunCE turret ? ReloadUtility.TryMakeReloadJob(pawn, turret, forced) : null;
        }
    }
}
