# Known Issues and Mode Differences

This document lists known issues, upstream Combat Extended (CE) behaviours, and intentional or deferred differences between **CE mode** (with Combat Extended active) and **Standalone mode** (without Combat Extended).

---

## CE Mode Known Issues & Caveats

These affect players running AMC with Combat Extended. They either originate in CE itself or were intentionally left alone.

- **Mid-flight 155 mm shells lost on save/load (O4 / TODO 110).** Saving while an indirect 155 mm shell is in the air and loading that save can destroy the shell on its first tick after load under CE. (Cause not yet established between CE's saved flight state and test launch state; low priority. In Standalone mode, shells continue flying after a load.)
- **CE suppression error on HEAT fragment kills (O5 / TODO 35).** Upstream CE bug (`SuppressionUtility.InterceptorZonesFor` `NullReferenceException`): when an AMC HEAT shell (`Bullet_106mmM40_HEAT` or `Bullet_105mmL7A3_HEAT`) kills its hit target with its own synchronous fragments during impact, CE still tries to apply suppression to that dead/despawned pawn, logging one error and skipping remaining suppression/danger notices for that impact. Damage and fragments still apply normally.
- **CE aims pawn fire above low open-top shields (O8 / TODO 133).** CE aims a pawn's shot at the exposed portion of a target above its partial cover. For low-shielded open-top turrets (such as the 20 mm Flak 38, shield height `0.85`), accurate close-range shooters (e.g., a sniper at 12 cells) aim above the shield and hit the gunner directly on virtually every on-target shot.
- **Spread slider scope with CE (O14).** Moving AMC's spread reduction slider above `0` in Mod Settings also scales the spread of non-AMC CE turrets (matching how AMC's sway and recoil sliders already work under CE). Default is off (`0`).
- **CE "already has short hash" errors on play-data reload (TODO 12).** Upstream CE issue: using RimWorld's in-process play-data reload (e.g., changing language) logs short-hash duplicate errors from CE itself.
- **CE mid-burst retarget off a downed forced target (TODO 93).** Under CE, CE's native 3-cell `Retarget()` can occasionally move one shot off a downed forced target during a burst.

Need to separate between things that are from CE (can't be fixed), is fine, or can be 'fixed'.

---

## Standalone Mode Caveats & Differences from CE

These reflect vanilla RimWorld rules or deferred minor details in AMC's Standalone kernel (without Combat Extended).

- **Lower per-hit damage to unarmoured pawns & fragments against power armour (O6 / TODO 115).** Vanilla RimWorld caps a single hit's damage at the struck body part's health (no overflow into parent parts) and uses vanilla's three-outcome armour roll (deflected / halved / full) instead of CE's proportional armour reduction. As a result, high-damage AP rounds deal less total damage per hit to unarmoured pawns (`0.62–0.85×` CE's), and small fragments that CE's power armour stops completely can sometimes slip through or deal half damage. **Potential Solution:** Create our own damage model that is not trying to mimic CE as performance baseline, but balancing against different kind of enemies; humans (armored and not, and shielded), animals, mechanoids, insectoids, etc, while being compatible with modded armors such as mecha suit and vehicles (mod testing will be separate, note in to do list.)
- **Vanilla linear blast falloff on small shells (O7 / TODO 120).** AMC explosions in Standalone mode use vanilla's linear distance falloff (100% at centre down to 20% at the edge) rather than CE's plateau curve (100% out to 1.5 cells, 50% at 2.5 cells). Large shells are very close to CE; small-radius shells (such as 76 mm HE, radius 2.5, or 127 mm APHE filler, radius 1) deal less damage to walls 1–2 cells from the centre.
- **Open-top gun shield protection vs. pawn fire (O8 / TODO 133).** Without CE, incoming shots roll uniformly across the seated gunner's vertical box rather than aiming above cover. From inside the front shield arc, the Flak 38's shield stops roughly 75% of arriving shots, making open-top gunners notably better protected against frontal rifle/sniper fire than in CE mode. *(Note: outside the shield arc, hull cover is now symmetric from all sides after the O9 / TODO 132 fix.)*
- **Burning ammo stacks cook off ~2.6× slower and rarely end in whole-stack blasts (O10 / TODO 136).**
  - *Fire rate cause:* CE globally patches `RimWorld.Fire.DoFireDamage` (`Harmony_Fire_DoFireDamage`) and fire growth/ticking, causing CE fires to deal more damage per hit to burning items than vanilla `Fire`. Because `AmmoThing` queues cook-off rounds in proportion to `damage / hitPoints`, stacks set on fire cook off slower in Standalone mode (`~19` flashes per stack over 25 s vs `~48` in CE), whereas blast-damaged stacks match closely.
  - *Whole-stack blasts:* With CE, fragments thrown by detonating shells in a stack often strike nearby standing stacks, triggering whole-stack explosions; in Standalone mode, standing stacks cook off round-by-round unless directly destroyed by heavy damage.
- **Target selection when Prioritize Closest is off (O11 / TODO 96).** When Prioritize Closest is turned off, Standalone turrets use vanilla's target finder, which ignores which way the barrel is currently pointing, whereas CE's native finder prefers targets it is already facing. **User note:** This is completely fine.
- **Direct-fire forced ground cell hits colonists on that cell (O16 / TODO 145a).** Ordering a direct-fire turret to attack a ground cell will strike any living pawn standing on that cell (about half the shots hit them), including your own colonists. Vanilla friendly-fire reduction and "prevent friendly fire" protect pawns along the flight line, not on the ordered target cell itself. **User note:** Expected behavior
- **Phase 6 cross-map shelling differences (`docs/parity/phase6-shelling.md`):**
  - *Counter-battery projectiles:* Standalone counter-battery salvos from Industrial/Spacer/Ultra/Archotech/Mechanoid factions launch vanilla Core mortar shells (`Bullet_Shell_HighExplosive`, `Bullet_Shell_Incendiary`, `Bullet_Shell_AntigrainWarhead`) instead of CE's 81 mm / 105 mm shells or thermobaric bolts.
  - *C# order validation:* `Building_TurretGunCE.TryOrderAttackWorldTile` rejects own-tile, wrong-layer, out-of-range, roofed, and non-shelling-ammo orders directly in C# as well as in the world-targeter UI (CE checks those in its UI targeter).
  - *Unloaded destruction & remembered map damage:* Destroying an unloaded `Settlement` places vanilla's `DestroyedSettlement` marker on the tile in Standalone (CE removes the settlement cleanly with no marker), and generating a map for a partially shelled settlement replays remembered explosions once in `PostMapGenerate` and clears `recentShells` so reopening never double-applies damage.
- **Phase 7 simplified CIWS & loader behaviour (`2026-12-08`):**
  - *Simplified CIWS interception (`20mmM61Vulcan`, `30mmMGAU8Avenger`):* Without CE, CIWS turrets intercept hostile overhead projectiles (using `CIWSRules.ProjectileInterceptChance`) and incoming hostile skyfallers/drop pods (tracked HP via `CIWSSkyfallerHealth`, default `120` HP for drop pods / `300` HP for shuttles) rather than simulating full CE air ballistic trajectories, and fall back automatically to ground `Verb_ShootCE` targets when no enabled air threat is in range.
  - *Automatic Standalone mode & dev bridge gating:* Absent CE now selects Standalone mode automatically (no `-AmcStandalone` switch needed), and `DevAgentBridge` (`127.0.0.1:8765`) only starts when RimWorld is launched with `-AmcDevBridge`.
- **Minor deferred combat/UI differences (O13 & review leftovers):**
  - *Smokepop belts & broadshields (TODO 108):* Kernel projectiles do not call `Notify_BulletImpactNearby`, so smokepop belts and broadshields do not trigger on kernel impacts, and stagger has no effecter.
  - *Saved mid-aim recoil (TODO 66):* Recoil accumulated since the last aim is not saved across save/load (first aimed burst after a load aims ~2–3 ticks faster on light guns like the Flak 38).
  - *Pawn target width (TODO 113):* Kernel flight treats a pawn target as roughly twice as wide as CE does.
  - *Plant damage factor (TODO 116):* CE's `0.25` factor for `Bullet` damage against plants is not carried over (buildings keep `0.25`).
  - *Secondary damage vs. interceptor shields (TODO 118):* Rounds stopped by a vanilla `CompProjectileInterceptor` shield bubble do not apply `secondaryDamage` entries to the shield.
  - *Gun armour-penetration multiplier (TODO 119):* `RangedWeapon_ArmorPenetrationMultiplier` on turret guns is not read by kernel penetration.
  - *Altitude-fuse shells over thick roofs (TODO 126):* An indirect shell with an altitude fuse bursts at `burstAltitude` above a thick roof before the thick-roof destruction rule runs.
  - *Guided round edge cases (TODO 129):* Minor steering/save-load edge differences from CE's VLS/guided worker.
  - *Thin-roof collapse exception guard (TODO 145b):* On an indirect shell landing, vanilla's thin-roof collapse runs just outside the projectile's `try/finally` completion guard.
  - *Orphaned round battle-log grammar error (TODO 146):* If a round's turret/gunner is destroyed while the round is in flight, the game is saved and loaded, and the round then hits a pawn, vanilla logs one `Grammar unresolvable` error because the launcher reference loaded as null.

---

## Both Modes

- **Full-health ammo stacks destroyed in one hit vanish without detonating (O15).** Both CE and Standalone modes use CE's formula `0.75 - (hitPoints / maxHitPoints)^2` (integer division before the hit lands): `0.75` for any already-damaged stack, and `0` for an undamaged full-health stack. A full-health stack obliterated in a single huge blast disappears without a secondary explosion in both modes. **User note:** Expected behavior.
- **Forced ground cell holds a burst under Continuous Firing (TODO 94).** Under the owner's rule that a forced target wins over Continuous Firing, a forced ground-cell order keeps the burst locked on that cell rather than chaining to nearby enemies. **User note:** Expected behavior.

---

## Recently Resolved (2026-12-08, `vanilla-wip`)

For reference, these items from Phase 5 open questions were fixed:
- **O1 (TODO 99):** Traverse state in `TurretTrackingUtility` now tracks `Current.Game` and `WeakReference<Building_TurretGunCE>` identity in both modes (no inherited heading across saves/sessions or reused thing IDs).
- **O2a (TODO 106):** CE Spray Discipline no longer writes the verb's old target back into the turret when Continuous Firing is off or a forced target is active.
- **O2b (TODO 122):** Clearing a forced ground-cell order now drops the cell in `CompTurretPrioritizeClosest` in both modes so turrets stop shelling it.
- **O3 (TODO 43):** `Bomb` / explosive damage is now checked before `Blunt` in `CompProperties_TurretAmmoCookOff.GetCookOffChance` in both modes, fixing the 400× lower Bomb cook-off chance in CE mode.
- **O9 (TODO 132):** Open-top turret hull cover in Standalone mode is now symmetric from all outside-arc directions (`GunShield.HullHeight`, skipping asymmetric corner-cell cover).
- **O12 (TODO 124):** Standalone indirect turrets now refuse forced orders onto cells under thick roofs (`AMC_Standalone_CannotTargetThickRoof`), matching CE's refusal to fire there.
- **O13 (TODO 134):** Colonists in Standalone mode no longer haul or reload from `AmmoThing` stacks that are actively cooking off (`AmmoCookingHaulPatch`, `ReloadUtility.FindAmmo`).
