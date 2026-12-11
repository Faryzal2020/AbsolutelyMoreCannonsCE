#!/usr/bin/env node
// The combat model, measured in-game through RimTestHarness in either mode. CE mode is the reference: its
// numbers are recorded into baseline/combat.ce.json. A case FAILS only for an error or for a mechanic that does not work
// as described; how near a random statistic comes to CE's is a report (the parity run), not a failure (the owner's
// direction of 2026-12-07: "'Fail' is an error or non functioning function").
//
//   node DevTools/test/combat_scenario.mjs --mode=<ce|standalone> --case=<name>[,<name>...|all] [--out=<dir>]
//        [--port=<port>] [--parity | --record-reference]
//
// Command line, retries and output are feature_scenario.mjs's (runCli, runCase): one JSON line per case
// {case, mode, backend, pass, checks, facts, errors, attempts, attemptOutcomes}, --out writes <out>/<mode>.<case>.json,
// exit 0 pass, 1 fail, 2 setup error; without --port the script launches and quits its own game.
//
// Two kinds of check (the one place that sorts them: PARITY_CHECKS and the det()/par() bands of TABLE, near the end):
//   functional  pass/fail in every run: the mechanic happened and as described (a shot left, a shell burst, fragments
//               flew, a turret turned before it fired, a guided round hit what it steered at), an edge case did not
//               throw, a save and its load agree, every shot asked for was measured (allCounted), no new error was
//               logged (noErrors). A number is never a verdict (AGENTS.md): each deterministic number (a tick count,
//               an exact count, a def's value, a blast at a fixed distance) is set beside CE's reference and, outside
//               its band, listed in facts.differsFromCe; only a number CE has above zero that reads zero here fails
//               (somethingWhereCeHasIt: the mechanic did nothing).
//               A functional check on a random sample is set so that a working build cannot cross it by chance at
//               the gate's size (a bound a factor of 2 or more away, "the spread is above 0 and under 10 cells"), and
//               so that the defect it guards does cross it.
//   parity      a statistic of a random sample (a spread, a hit share, a mean damage, a count of pawns hit) against
//               CE's number or a band derived from it, or a fine within-mode statement of the same kind: written into
//               facts.parity (measured, CE's reference, ratio, difference, the band, inside or not); it never enters
//               `pass`. It is compared in a full-sized run only (--parity); a gate-sized run says "small sample, not
//               compared" and keeps the numbers in facts.values.
//
// Run sizes. A gate-sized run (no option: what check.mjs runs) fires every random sample at its gate
// size, about 10-30 shots, shells or trials (sized(full, gate) at each count); deterministic cases keep their size.
// --parity fires the full size (the size the references were recorded at) and compares the parity numbers: it is not
// part of check.mjs; parity_report.mjs runs it in both modes and writes docs/parity/phase5-combat.md. --record-reference
// (CE mode only, full size) measures and writes each case's numbers into baseline/combat.ce.json under its name, with
// the date, the AMC commit and Combat Extended's version; it records only a run whose functional checks all hold
// (facts.notRecorded names what failed). A gate run never records. Without --record-reference a case reads its
// reference: a case with deterministic numbers and no reference fails ("no CE reference, record it first"); a case
// whose numbers are all parity runs its functional checks without one.
// Pending cases: a case whose mechanic is not built yet without CE carries `pendingUntil` (the plan task that builds it)
// in CASES (PENDING). It is not among the cases the script declares for Standalone mode (`modes` lists only ce), so the
// gate does not run it there; `--case=all` without CE names it on stderr as pending; named explicitly it runs (and fails
// while it is pending). A statistic outside its band is never a reason to be pending.
//
// How to add a case:
//   - plainCase(name, measure) for a case with no CE numbers, combatCase(name, measure, bandOf) for one with; register it
//     in TABLE with its modes and area (check.mjs finds it there: --area=<area> or --case=combat:<name>).
//   - measure(h, {mode, name, need}) returns {values, facts, checks, parity}. `checks` are functional: each one states
//     what the mechanic must do and fails when it does not (and only then); it may test a random sample only against a
//     bound a working build cannot reach by chance at the gate size. `parity` holds statistics compared with CE or
//     reported; list each name in PARITY_CHECKS as [<the case's name>, what it compares] (sortChecks refuses an unlisted
//     one, or one listed under another case). Call need(what, wanted, got) for every shot, hit or shell the case asks for.
//   - every number of `values` gets a band in TABLE with its kind: det(band) when chance cannot move it (outside the
//     band it is listed in facts.differsFromCe in every run; it does not fail the case), par(band) when it is a
//     statistic of a random sample (parity only).
//   - a check never compares a tuning number (damage, penetration, spread, a chance, a ratio of two damages) with a
//     fixed value or a band: put the number in facts, and check only that it is there (above zero) or that it relates
//     to another as the rule says (more, less, not the same).
//   - size every random sample with sized(full, gate): the full size is what --parity and --record-reference fire (pick
//     it so the parity number is steady: hundreds of shots for a spread or a share); the gate size is about 10-30 (one or
//     a few bursts, a few shells), enough for the functional checks to see the mechanic. A count that is not a random
//     sample (a deterministic case) is sized(n).
//   - record the CE reference once (--mode=ce --case=<name> --record-reference), then run the case in both modes at gate
//     size; the parity run puts its numbers in the report.
//   - to appear in the parity report (parity_report.mjs, docs/parity/phase5-combat.md) a case must be declared for
//     Standalone (not pending) and carry parity: a par() band on a number of its CE reference, or a PARITY_CHECKS entry
//     naming the case (a plainCase with only a parity check qualifies too). Give it a place in parity_report.mjs's
//     MECHANICS (else it is listed under "Other cases"), and a PLAYER_NOTES line once its parity has been reviewed.
//
// Every shot, hit, shell or launch a case asks for must be measured (combatCase's `need`; fireAndCollect's counts):
// checks.allCounted is false, facts.shortfall names each count that fell short, and the case neither passes nor records.
// A shortfall (a turret that stops firing, a round that never hits) is a failure, not a setup error to retry.
//
// Every case starts from the prepared `flat` range of its mode (standalone_fire.mjs loadRange; build it first with
// `node DevTools/test/ranges.mjs --mode=<mode>`), drafts the range's colonists where they stand, and destroys every
// range colonist it does not use (dropColonists), so a case may run longer than the game's 10000-tick auto-undraft. A
// case that measures several set-ups loads the range again for each. Turrets are the player's, powered, with an FCS
// when they take one, a full magazine refilled while they fire, preserve ammo and spray discipline off; a manned turret
// is manned by the range's Shooting-10 gunner (no trait, no hediff). Every line of fire is checked open (openLine) at
// placement, a setup error naming the cell if not. Hostiles are Drifters of the range's faction (Pirate) held on their
// cell (pawn_hold); a held target that is killed or downed is replaced on its cell.
// A shot is a launch by the turret or its gunner aimed at the case's target (the pawn, or the ordered ground cell);
// Combat Extended's fragments, launched by the same shooter at other cells, are not shots, nor is any fragment
// (isFragmentLaunch: without CE a fragment thrown down from a ground burst is aimed at its own cell, the target's when an
// overhead shell came down in it). Its errors (fireAndCollect):
// along = how far beyond the target (negative: short) the shot ended, along the line from its muzzle (the launch
// position) to the target's centre; cross = its sideways distance from that line where it passes the target (its end
// point's distance from the line, scaled by target distance / distance of the end point along the line, so a shot that
// missed and flew on is judged where it passed the target); crossRaw = the end point's own distance from the line. A
// shot that hit its target pawn takes its cross from its track instead (CE reports such an impact at the target's
// centre: crossOfHitsFromTrack).
// launch_projectile (the harness's; with CE through ProjectileCE.Launch with the projectile's own flat solution, from a
// height to a height) fires single rounds where a case measures a round rather than a gun. Their launcher is a held
// Pirate standing in the range's south-east corner (range().pirate): with CE a round suppresses pawns of another faction
// than its launcher's, and CE's cover search for a suppressed held pawn throws (SuppressionUtility.GetCoverPositionFrom,
// a NullReferenceException on every tick of the round, which stops it; seen 2026-12-06 with a launcher of the player's
// faction and with none), so a launcher of the target's faction keeps suppression out of the measurement.
//
// Cases (CE numbers in baseline/combat.ce.json; the brief's set-up in Task 7 of the phase 5 plan). Counts are the full
// size; the gate's are sized() at each constant. "Band" is the band of a number against CE's; whether it is a
// functional (deterministic) or a parity band is its det()/par() in TABLE. Checks named below are functional unless
// PARITY_CHECKS lists them:
//   ref-dispersion       (area accuracy; the brief's accuracy-dispersion, accuracy-aimed-skill, accuracy-fcs and the
//                        sway half of accuracy-override, Task 10) DISPERSION_SHOTS shots each of:
//                        Turret_20mmFlak38_Base, manned, Snapshot and Aimed Shot (the barrel's default burst of 3), at
//                        the ground cell 40 cells north, by the range's Shooting-10 colonist (flak38Snapshot,
//                        flak38Aimed), its Shooting-5 one (flak38S5*) and its Shooting-0 one (flak38S0*), and Snapshot
//                        by the Shooting-10 one with the sway reduction slider at 90 (flak38SnapshotSway90);
//                        Turret_155mmGCT_Base (its default, Aimed Shot) at the ground cell 100 north;
//                        Turret_U20mmFlak38_Base (unmanned) at a held hostile 40 north with the FCS item AMC_FCS_Basic
//                        (uflak38), AMC_FCS_Advanced and AMC_FCS_Spacer (the turret does not fire without an FCS item,
//                        so the brief's "no FCS" is Basic, the weakest): SD and largest |cross| (and the mean).
//                        Band: SD x0.67-x1.5, largest x0.5-x2 (no absolute margin; parity). Checks, both modes:
//                        spreadSane (every set-up's SD above 0, its largest |cross| under 10 cells); aimedSkillOrder
//                        (the pairs of R-CE 1.4's table a factor of 2 or more apart: Aimed S0 > S5 > S10, Snapshot >
//                        Aimed at S5 and S10; parity aimedSkillOrderFull: every pair of the table); fcsOrder (Spacer at
//                        most 0.75 of Basic's SD; parity fcsOrderFull: Advanced at most 0.75 of Basic's, Spacer at most
//                        0.75 of Advanced's); swayOverride (the slider at 90: at most 0.3 of the SD at 0). The brief's "Aimed at Shooting 10
//                        under 0.1 cells at 40" is not a check: with CE that SD is 0.17 (a Shooting-10 colonist's
//                        aiming accuracy is 0.8 after CE's stat curve, so Aimed Shot leaves a fifth of his sway: 0.36
//                        degrees), and the band against CE's number holds it instead (task 10 report).
//   ref-burst-pattern    (area accuracy; the brief's accuracy-burst-pattern and the recoil half of accuracy-override)
//                        Turret_20mmFlak38_Base, manned, Aimed Shot, at a held hostile 40 cells north, BURSTS (100; the
//                        brief's 30 gave shares that moved by up to 0.17 between two CE runs) bursts of
//                        10 (the barrel's "Burst: n" count 10: the barrel's count decides the burst size in every fire
//                        mode, docs/TODO.md 64, and its default 3 would leave shots 4-8 out): per shot index 1-10 the
//                        share of shots that hit the hostile (impact on it), and the share of shots 2-4 that miss; then
//                        RECOIL_BURSTS (30) bursts with the recoil reduction slider at 90: their shots 2-4 miss share.
//                        Band +-0.15 (shots 1 and 2 +-0.2). Checks, both modes (CE cannot show a shot's height, so the
//                        jolt that lifts shot 2 over the hostile is measured by what both modes show): recoilJolt (shot 1
//                        hits in at least 0.8 of the bursts, shot 2 in at most 0.6), recoilOverride (at 90 shot 2 hits in
//                        at least 0.6); parity recoilOverrideShare (the miss share of shots 2-4 at 90 at most 0.3 of the
//                        share at 0).
//   ref-dark-rain        (area accuracy; the brief's accuracy-dark-rain) ref-dispersion's Flak 38, Aimed Shot, from 10:00
//                        clear, from 22:00 (the date shifted through TickManager.gameStartAbsTick) and from 10:00 in
//                        rain (weather and previous weather set to Rain again every chunk of ticks):
//                        SD of cross for each, and the night/clear and rain/clear ratios; the sky glow is recorded.
//                        Band on the SDs x0.67-x1.5. Checks, both modes: spreadSane, conditionsHeld (the night's sky
//                        glow under half the day's, rain held), nightNotWidened, rainNotWidened (each ratio at most
//                        1.5); parity nightWithin20, rainWithin20 (each ratio in 0.8-1.2: question 1, darkness and
//                        weather do not move an AMC turret's shot sideways).
//   ref-spread-reduction (area accuracy; the brief's accuracy-spread-reduction) Turret_155mmGCT_Base at the ground cell
//                        100 north, the sway and recoil reduction sliders at 100, the spread slider at 0 and then at 90:
//                        SD of cross each, and their ratio. Band on the SDs x0.67-x1.5. Check, both modes:
//                        spread90AtMost03Spread0 (question 2, answered: the spread reduction acts on the shot in both
//                        modes; the CE reference was recorded again on the CE build that does so, Task 10).
//   ref-no-damage-rounds (area explosions) Bullet_20x138mm_AP, Bullet_150mmKC36_APHE and Bullet_203mmSKC34_APHE launched 8
//                        cells at a granite wall (its hit points raised so that nothing is capped) and at a held Drifter,
//                        NO_DAMAGE_HITS hits each, and Bullet_20x139mm_APDS as a control: damage events on the target per
//                        round. Band: whether any damage was dealt must equal the reference. With CE the three dealt none
//                        until Task 13 made their defs BulletCE (question 3; docs/TODO.md 105, closed): the reference was
//                        recorded again then. It carries the plan's Task 13 case explosion-three-rounds as a check, both
//                        modes: explosionThreeRounds (each of the three damages the wall and the pawn).
//   ref-speed            Bullet_20x138mm_AP, Bullet_155mmGCT_HE and Bullet_105mmL7A3_APFSDS launched from height 1.1 at
//                        a ground cell 40 and 100 cells away (3 each): median ticks from launch to impact, and the
//                        speed in cells per tick that gives. Band +-10%.
//   ref-armour           11 rounds of R-CE section 3's table launched 6 cells at a held Drifter's centre (0.65 high),
//                        stripped, and one stripped and dressed in marine (power) armour and helmet, ARMOUR_HITS hits
//                        each, a fresh pawn for every hit: share deflected (a hit that neither killed the pawn nor added
//                        an injury or missing part other than a blunt one: Bruise, Crack, Crush), mean damage dealt to
//                        the pawn per hit (damage events on it). Band: share +-0.15; damage x0.67-x1.5 or within 3.
//                        Area damage; both modes (no longer pending since the gate restructure: its numbers outside the
//                        band without CE, docs/TODO.md 115, are parity). Checks: everyRoundDamages (each round hurts the
//                        unarmoured pawn), and the plan's Task 12 case damage-armour (damageArmourChecks):
//                        damageArmourDefeating (each defeating round deals the marine at least 0.55 of its unarmoured
//                        damage), damageArmourStopped50; parity damageArmourDefeating70 (the brief's 0.7),
//                        damageArmourUnarmoured20 (against ref-armour's own CE numbers).
//   ref-explosion        Bullet_155mmGCT_HE and Bullet_76mmOtomelaraC_HE launched at a ground cell 20 cells away; a first
//                        shell finds the burst point; walls (hit points raised) then stand 1 cell east, 2 west, 3 north
//                        and (3 east, 4 north) of the burst point's cell, EXPLOSION_SHELLS_PER_NUMBER (10) shells each:
//                        mean damage per shell on each wall, Bomb only and all damage. Band x0.67-x1.5, or within 5:
//                        deterministic for Bomb (a blast at a fixed distance), parity for `all` (it adds stray
//                        fragments) and, without CE, for the three numbers in FALLOFF_PENDING (vanilla's falloff,
//                        question 6, docs/TODO.md 120). The 76 mm's far wall (d5) is beyond its blast: its `all` is stray
//                        fragment damage (docs/TODO.md 111), which 3 shells (the gate's size) leave to chance (0-5.7
//                        between CE runs) and 10 make steady (1.8 +- 0.6). It carries the plan's Task 13 case explosion-walls as checks, both modes:
//                        explosionWallsNothingBeyond and explosionWalls30 (explosionWallChecks).
//   ref-fragments        (area fragments) five shells (155 mm GCT HE, 203 mm SKC/34 HE, 88 mm Flak 41 HE, 76 mm HE,
//                        20x139 HE) launched at a ground cell, 5 each (25 of the 20x139 HE: FRAGMENT_SHELL_COUNT):
//                        fragments launched per shell by def, and how far
//                        from the burst they end (median, largest, shares within 1.5 and 3 cells; missing, not 0, when a
//                        shell threw none). Band: counts within 10%, distances x0.5-x2 or within 2 (a flat spray's ends
//                        are random and few for the small shells), shares +-0.15. It carries the plan's Task 14 cases
//                        fragments-counts and fragments-reach, both modes (fragmentChecks): fragmentsCounts (exact, CE's
//                        count), fragmentsFlyOut (every shell throws fragments; a downward spray's farthest under 1
//                        cell, a flat one's beyond 3), parity fragmentsReach. The reference was recorded again in Task 14
//                        (within3 added).
//   ref-airburst         Turret_76mmOtomelaraC_Base, manned, Ammo_76mmOtomelaraC_Airburst: AIRBURST_SHOTS shots at a
//                        held hostile 40 cells north (median distance from the hostile where the shells ended, fragments
//                        launched near those points per shell, counted in total); then 3 Bullet_76mmOtomelaraC_Airburst
//                        launched at an open ground cell 25 cells away, no hostile near, walls a cell east and west of
//                        it: fragments per shell, and dud (no fragment, no damage to either wall). Band: fragments
//                        within 10%, distance x0.67-x1.5 or within 1, dud equal. Area fragments. It carries the plan's
//                        Task 14 case airburst-proximity as a check, both modes: airburstProximity.
//   ref-guided           Turret_76mmOtomelaraC_Base, manned, Ammo_76mmOtomelaraC_Guided, at a hostile walking to and
//                        fro across the line 60 cells north (ordered between cells 5 east and 5 west), GUIDED_SHOTS
//                        (100) shots: share that hit it (impact on it, or damage to it within a tick of the shell's
//                        end). Band +-0.15. Area guided. A round that does not steer leaves along the top's rotation
//                        (frozen in a burst; no AMC shot leads a moving target, in either mode) and misses the walker,
//                        who moves about 0.08 cells a tick over the round's ~21 ticks: 0.04 without CE before Task 16
//                        (the walker 1.8-3.3 cells off the line at each miss), while the same round hit a held hostile
//                        at 60 cells 30 of 30. Only steering hits the walker (CE: 0.92). Without CE it also carries
//                        the plan's Task 16 case guided-walking-target's twin as a check: the same round with its
//                        homingAcceleration set to 0 for the run, fired the same way: unguidedTwinLower (the guided
//                        share at least 0.25 above the twin's: the brief's "at least 5 fewer of 20" at 100 rounds). Both
//                        modes: guidedHitsWalker (the guided share at least 0.5; a round that does not steer 0.04-0.14). Its
//                        own firing loop removes wild animals every WILDLIFE_EVERY ticks, as the shared one.
//   ref-traverse         Turret_20mmFlak38_Base, Turret_155mmGCT_Base, Turret_600mmKarlGerat_indirect_Base, manned: the
//                        turret is first ordered onto a ground cell north and left to fire there and settle (so its
//                        state is the case's own, whatever an earlier turret of the same thing id left: docs/TODO.md
//                        99); then onto a cell east (90 degrees) and, settled again, onto a cell west (180): ticks from
//                        the order until the top is within 1 degree of the new heading (ticksToHeading), from its first
//                        movement until then (ticksTurning), and from the order until the first launch (ticksToFire).
//                        Band +-10% (or 2 ticks). Area traverse (Task 11). It also carries two cases of the plan's
//                        Task 11, as checks: traverseTime (the brief's traverse-time: ticksToFire at 90 and 180 degrees
//                        within 10% or 6 ticks of CE's, whichever is larger) and noShotOffTarget (the brief's
//                        traverse-no-shot-off-target: from the order to the first launch at the new cell no launch
//                        leaves while the top is more than 2 degrees off the bearing to the launch's own target cell,
//                        and at that first launch the top is within 2 degrees of the new cell's bearing).
//                        Settled (docs/TODO.md 122), in both modes: each order is given only when the turret is idle
//                        (turretIdle: no forced or current target, the verb not bursting, no warm-up, no cooldown, the
//                        top still within 1 degree of the last cell), both after the last cell's order is cleared and
//                        60 ticks later; check turretIdle (facts.idleAtOrder). The turret's prioritize closest is off
//                        (with it on, a turret keeps a cleared order's ground cell as its target and fires there again
//                        after every cooldown) and the range's held Pirate is removed (an idle turret takes it).
//                        Every number is compared in both modes and noShotOffTarget is checked for every turret in both:
//                        under the old settle, an order that met a burst made CE's 155 mm GCT turn back and fire a
//                        second burst at its cleared cell (docs/TODO.md 106); since the settle no order meets a burst,
//                        CE's GCT turns once and fires as the kernel does, and the reference was recorded again
//                        (2026-12-07, the owner's word; docs/TODO.md 122).
//   ref-shield           Turret_20mmFlak38_Base, its gunner seated, the top facing north after one burst at a cell 30
//                        north (its own traverse state: docs/TODO.md 99), then no target, its hit points set to 1000000;
//                        a rifle round
//                        (CE: Bullet_556x45mmNATO_FMJ, Combat Extended's round of the vanilla assault rifle; without CE
//                        Bullet_AssaultRifle) launched at the gunner from 12 cells north (front), east (side) and south
//                        (rear) (launch_projectile, the range's Pirate launcher), from height 1.0 at a height drawn in his box's 45-85% band (seeded),
//                        until SHIELD_HITS rounds have hit him or the turret: share that hit the gunner. His wounds are
//                        cleared after each hit, he wears marine armour (rounds do not kill him), and he and any
//                        replacement for a dead one are the same seeded colonist (one body in the seat). Band +-0.15
//                        (parity). Per round also whether the shield met it (its dev-mode "[AMC OpenTop] shield stop" /
//                        "shield pen" line naming the gunner, both modes) and what that round struck and damaged.
//                        Checks, both modes: shieldFront (at most 0.5 of the front rounds reach the gunner; CE 0.27),
//                        rearLessProtected (the rear share above the front's; CE 0.63), and (Task 17, the brief's
//                        shield-vanilla-bullet and shield-turret-takes-it) shieldStopsFront (the shield stopped a front
//                        round), noStopOutsideArc (none from the side or the rear), stoppedRoundsHitTurret (every round
//                        it stopped struck and damaged the turret), rifleNeverPierces.
//                        Without CE also frontOnlyShieldDecides (fix round 1: from the front every turret hit is a
//                        shield stop; exact).
//                        Without CE the rifle round flies with a pawn's aimed on-target shot's hit flags (fix round
//                        2: AIMED_FLAGS): the case measures the shield's roll on a round that arrives, not a pawn's
//                        shot (the verb's cover roll and wild misses: shield-pawn-fire).
//   shield-pawn-fire     (area shield, fix round 2) a drafted pawn's own vanilla weapon at the seated gunner from the
//                        north (inside the arc) and the west (outside), and a forced attack on the turret: see the case.
//                        Task 20, parity only: the vanilla assault rifle from 28 cells north (rifleNorth28).
//   shield-penetration   (area shield, Task 17) ref-shield's set-up, from the front, until the shield has met SHIELD_MET
//                        rounds of each of Bullet_30x184mm_AP (95 mm), Bullet_30x184mm_HE (explosive) and the vanilla
//                        autopistol's round (CE Bullet_45ACP_FMJ, without CE Bullet_Autopistol). Checks, both modes,
//                        exact: apPierces, apHurtsGunner, pistolNeverPierces, heNeverPierces, stoppedRoundsHitTurret.
//                        Fix round 1: lancePiercesLeig (the charge lance's round through the leIG 18's 8 mm plate:
//                        a vanilla bullet that pierces; with CE Bullet_5x35mmCharged).
//   shield-kernel-projectile (area shield, Task 17) ref-shield's set-up, the Flak 38's own Bullet_20x138mm_AP (36 mm; a
//                        kernel projectile without CE) from the front, KERNEL_SHIELD_HITS rounds that hit the gunner or the
//                        turret (and at least 3 the shield met): share that hit the gunner. Band +-0.15 (parity). Checks,
//                        both modes: kernelShieldStops, kernelPierces (exact), stoppedRoundsHitTurret; without CE
//                        frontOnlyShieldDecides.
//   shield-other-pawn-untouched (area shield, Task 17) a colonist held beside the seated Flak 38 and the gunner of a closed
//                        turret (Turret_30mmBMP2_Base), each shot at from 12 cells north: no shield line names either
//                        (bystanderUntouched, closedGunnerUntouched; exact), bystanderHit.
//   ref-indirect         Turret_155mmGCT_indirect_Base, manned, at ground cells 60, 150 and 220 cells away along the
//                        range's diagonal (north-east; a 220-cell line does not fit straight north), INDIRECT_SHOTS
//                        shells each: the launch speed (ShotSpeed: each shell's own shotSpeed, read in flight), ticks of
//                        flight, along and cross SD. Band: speed and ticks +-10%, SDs x0.67-x1.5 or within 0.5. Area
//                        indirect. Since Task 15 the three distances fire at once from three turrets on parallel
//                        diagonals (fireMany). It carries the plan's Task 15 cases indirect-charge and indirect-pattern
//                        as checks against its CE reference (indirectChecks): indirectCharge (speed equal to CE's, ticks
//                        within 10%), parity indirectPattern (along SD x0.67-x1.5 of CE's, cross SD x0.67-x1.5 or under
//                        0.3); and indirectSpreadSane (each distance scatters, no shell 20 cells or more off).
//   ref-casings          Turret_20mmFlak38_Base and Turret_76mmOtomelaraC_Base, 60 shots each, manned, at a ground
//                        cell 30 north: casing flecks (the projectile's casingMoteDefname) per shot, and casing filth
//                        (casingFilthDefname) within 4 cells of the turret per shot (every shot its shooters launched).
//                        Band: flecks within 10% (det: one a shot in both modes), filth +-0.15 (parity). Check:
//                        casingFlecks (both turrets throw flecks). The harness records at most 5000 fleck events a run
//                        (FLECK_CAP) and the OTO 76's HE bursts throw about 200 each: when a run reaches the cap only the
//                        shots before its last recorded fleck are counted (before Task 18 the OTO 76's 0.57 casing flecks
//                        a shot with CE was that cap). Both modes since Task 18.
//
// Casings (Task 18; area casings; ref-casings above carries the brief's ref-casings counts):
//   casings-flecks       (plain, both modes) the Flak 38 fires 8 shots and the OTO 76 mm 3 at a ground cell 30 north:
//                        every launch tick has as many casing flecks of the round's casingMoteDefname as shots
//                        (onePerShot, exact), each within 2 cells of the footprint (nearTurret) and at the gun's
//                        CasingOffset turned with the top, within 0.25 cells (atCasingOffset).
//   casings-filth        (plain, without CE: CE's chance is fixed) the Flak 38, 10 shots with the kernel's
//                        Casings.FilthChance forced to 1 (put back and read back) and, when its round names no casing
//                        filth, one named for the run (put back): casing filth appears (filthAppears),
//                        only on cells beside the footprint (besideTurret), its thickness at least half the shots
//                        (filthWhenForced). The count at the normal chance (0.1) is ref-casings' filthPerShot (parity).
//   casings-none         (plain, both modes) the Flak 38's round with its def's dropsCasings set false for the run (put
//                        back and read back), without CE the filth chance at 1: no casing fleck (noFlecks), no casing
//                        filth (noFilth) in 10 shots.
//
// Ammo stacks that burn (Task 19; area ammo; R-CE 12 as CE plays it by default, the controller's ruling of 2026-12-08:
// a cook-off round is a flash and a sound, no projectile):
//   ammo-detonate        (both modes) 8 stacks of 20 Ammo_76mmOtomelaraC_HE, one after another, hit by a blast and then
//                        destroyed by one (a granite wall 2 cells east): every stack gone (stackGone, exact), the whole
//                        stack goes up in one trial at least (exploded; CE's chance 0.75 a trial), with the round's
//                        damage def (explosionsOfItsRound) and a radius above twice the round's (scaledRadius; the
//                        radius itself det +-2% of CE's: 2.5 x 20^(1/3)); 8 stacks hit by an 80-point blast and left
//                        standing: a queued round goes up at the round's own radius in one trial at least
//                        (queuedRoundExplodes; none in 8 is about 1e-11), the stack shrinks where it does
//                        (queuedRoundsShrinkStack); without CE no bigger blast follows (queuedOnlySingleRounds; with CE
//                        such stacks often end in a whole-stack blast: queued.endedWhole, parity); then a
//                        stack set on fire for 2000 ticks. Parity:
//                        the wall's damage a whole-stack blast, the burning stack's explosions (x0.5-x2 or +-5).
//   ammo-cookoff         (both modes; parity on its numbers) 3 (full 12) stacks of 150 Ammo_30x173mmNATO_HE set on fire
//                        and 3 hit by a 90-point Bomb blast: ShotFlash flecks on two ticks or more and shrinking, for a
//                        fire stack and a blast stack at least (flashesOverTime, shrinks), no launch at all
//                        (noProjectile); without CE a full stack on a shelf is listed for merging once a round has left
//                        it (listedForMerging; a hit after which no round leaves within 600 ticks is repeated on a fresh
//                        stack, at most 6 times). Parity: flashes a stack over 1500 ticks, on fire and after the blast.
//   ammo-autoloader-drop (plain, both modes) AMC_Autoloader_Small with 100 Ammo_20x138mm_AP destroyed, 3 trials: it drops them
//                        (dropsStack), and the stack is hit as it falls out (dropHit, in one trial at least: CE's 0-100
//                        Bullet damage).
//   ammo-safe            (plain, both modes) an undamaged stack for 5000 ticks: unchanged (its hit points less the
//                        game's own Deterioration), nothing near it; without CE nothing queued.
//   ammo-save-load       (plain, without CE) a stack cooking off, saved and loaded: its queue and count as saved, it goes
//                        on, no more rounds lost than were queued.
//
// Penetration and damage (Task 12; area damage):
//   damage-secondary     (both modes; compared with CE) Bullet_20x102mmVulcan_Incendiary and _HE (the Vulcan's),
//                        Bullet_30x173mmNATO_Incendiary and _HE (the GAU-8's) launched 6 cells at a granite wall and at a
//                        held, stripped Drifter (a fresh one each hit), 20 hits each: damage events of the round's
//                        secondary def per hit and the share of hits with one (wall), per hit that left the pawn alive
//                        (pawn). Band +-0.15. Check perHitIsChance (one
//                        per hit, by the entry's chance, +-0.15, on the wall and on the hits that left the pawn alive: no
//                        secondary damage once a pawn is dead, in both modes).
//   damage-cookoff-scale (plain, without CE) the cook-off chance of Turret_U20mmFlak38_Base's comp for 10 hits each of a
//                        vanilla charge rifle round (7 mm) and Bullet_30x184mm_AP (95 mm), read from the harness's
//                        cookoff_chance events: rifleLowPen, ap30AboveLowPen; and bombExplosive (docs/TODO.md 43).
//   damage-armour-rule   (plain, without CE) the kernel's armour rule from vanilla's outcome flags on a marine pawn:
//                        Fragment_Small (0.10) mostly deflected or halved, 20x139 APDS (2.85) never.
//   damage-buildings     (both modes; compared with CE) five rounds at a granite wall, 10 hits each: damage per hit.
//                        Band +-20%.
//
// Explosions (Task 13; area explosions; both modes; read through the harness's explosion events, explosionLog). The plan's
// explosion-walls is ref-explosion's explosionWallChecks, explosion-three-rounds is ref-no-damage-rounds' check:
//   explosion-in-wall    (plain) a wall line of 3 with a held hostile directly behind its middle: the direct 155 mm HE and
//                        the overhead 127 mm HE at the middle wall, both bursting in the wall's own cell (with CE too): the
//                        walls take the blast, the man none (explosionInWall). The brief's "0 damage to the pawn" is
//                        checked as no Bomb damage on him; fragment damage (fragments fly over a wall) is a fact until
//                        Task 14. Both halves test the explosion's `direction` (the shooter's side of a wall's cell): with
//                        it left out the man took the blast in both (Task 13 fix round 1, a throwaway build).
//   explosion-comp-order (plain) the 106 mm HEAT on a wall: its own explosion, then its comp's; the 100 mm APHE on a pawn:
//                        the hit, then one explosion (explosionCompOrder).
//   explosion-overhead-ap (compared with CE, band +-30%) the overhead 127 mm APHE on a block of walls: its hit and its
//                        comp's blast on the middle wall (explosionOverheadAp).
//   explosion-nuclear-shake (plain) the 406 mm nuclear shell's explosion carries screenShakeFactor 8 (explosionNuclearShake).
//   explosion-killed-corpse (plain, without CE) the 100 mm APHE whose hit kills a downed man: no Bomb damage on his corpse from its
//                        comp's blast (killedCorpseNotBlasted; Task 14 fix round 1).
//   explosion-not-ours   (plain, without CE) a vanilla shell made the 76 mm HE's twin and the 76 mm HE on the same wall,
//                        shells in the order vanilla, AMC, AMC, vanilla, as Bomb and as Bullet: all four damage the wall,
//                        vanilla's deals the same before and after AMC's (nothing of AMC's rules leaks to it), AMC's two
//                        deal the same. The ratio of vanilla's to AMC's is a fact, not a check (the tuning sets it).
//   explosion-bullet-blast (compared with CE, band +-30%) the 106 mm HEAT's own Bullet-type blast on a wall: CE's Bullet
//                        building factor 0.25 reaches it (explosionBulletBlast).
// Overhead shells (XML speed 0) are launched at OVERHEAD_SPEED for the case (withShellSpeed): launch_projectile has no
// charge to give them (without CE a speed of 0 would fly the 45-degree arc that reaches, IndirectRules.SpeedToReach).
//
// The inertial traverse (Task 11; area traverse; plain: their own checks, no reference):
//   traverse-mid-burst   (both modes) Turret_155mmGCT_Base, manned, ordered onto a granite wall (hit points raised) 30
//                        cells north; on its burst's first launch the burst's target (the verb's, the turret's current
//                        and forced target) moves to a second wall 30 degrees east of it at the same distance, as a
//                        burst moved to another target does (continuous firing, preserve ammo). Run twice: as the def
//                        is (mid-burst tracking, TurretTrackingExtension) and with the def's enableMidBurstTracking set
//                        false for the run (put back after, read back, and the script stops if it cannot be put back;
//                        TurretTrackingUtility.CanTrackMidBurst is read each time). A third run (verbOnly, tracking)
//                        moves only the verb's target: the top follows the burst's own target, not the turret's.
//                        Tracking and verbOnly: the top never turns more than the traverse speed in a tick, every later
//                        shot's heading (the top's rotation on the launch tick) is nearer the second wall's bearing than
//                        the one before, and the last is within 2 degrees of it. Not tracking: the top does not move
//                        during the burst and every shot leaves on the first shot's heading.
//   aim-after-snapshot   (both modes; compared with CE's reference, band +-3 ticks; docs/TODO.md 66) Turret_20mmFlak38_Base,
//                        manned, Snapshot, ordered onto a ground cell 30 north (A) for 30 bursts; on the last burst's end
//                        its aim mode is set to Aimed Shot and it is ordered onto a cell 1.9 degrees east of A: the aim
//                        of that burst (its burst_begin, where the aiming starts, to its first launch). With CE the
//                        repeated aim's recoil term counts the recoil since the last burst start (every burst start
//                        reckons it and clears it), so 30 Snapshot bursts do not add up.
//   traverse-save-load   (without CE: with CE a loaded turret meets the traverse state its unsaved twin left under the
//                        same thing id, docs/TODO.md 99) Turret_155mmGCT_Base, manned, idle facing north, ordered onto
//                        a cell 30 east; saved 60 ticks into the turn; it turns on and fires (the unsaved twin), then
//                        the save is loaded: the loaded top starts from the saved heading (within 0.5 degree), turns on
//                        without a step larger than the traverse speed, and fires within 10 ticks of its twin.
//   traverse-stale-state (without CE; docs/TODO.md 99) the range loaded twice in one process, each time the same
//                        set-up: Turret_155mmGCT_Base, manned, facing north, ordered onto a cell 30 east, to its first
//                        launch. The second turret gets the first's thing id (else a setup error) while the shared
//                        traverse dictionary still holds the first's state (its heading about 90): the second starts
//                        from its own rotation (0 at the order) and its ticks to the heading and to the first launch
//                        equal the first's (within 2), which are a fresh process's (the first turret's state is
//                        dropped at its spawn too).
//
// Fragments and airburst (Task 14; area fragments; ref-fragments and ref-airburst above carry fragments-counts,
// fragments-reach and airburst-proximity). Without CE every fragment of a burst is created in the burst's tick; with CE
// they come out over rendered frames, waited for with CE only (ceFrames):
//   fragments-hurt       (both modes; compared with CE, band +-3, parity; checks fragmentsThrown, ringHurt) a ring of 12 held pawns 4 cells from a held pawn hit by
//                        Bullet_203mmSKC34_HE (a flat spray; its damage set to 0: no blast), 20 shells: ring pawns
//                        hit by a fragment a shell. First made with the 155 mm HE, whose downward spray never reaches
//                        the ring (0 in both modes), then tried with the 76 mm HE (CE about 2): changed in Task 14's
//                        concerns round.
//   fragments-wall       (plain, both modes) Bullet_155mmGCT_HE and Bullet_76mmOtomelaraC_HE at a line of 9 walls:
//                        fragmentsShooterSide (no fragment ends beyond the wall through it); with CE every fragment hits
//                        the wall it burst on (facts.wallShare 1), and without CE too.
//   fragments-performance (plain, both modes) ten Bullet_152mm2A65_HE landing in one tick: allLandSameTick; without CE
//                        tickUnder250ms (the harness's elapsedMs of that tick) and fragmentsInThatTick.
//   fragments-kill-target (plain, without CE; docs/TODO.md 35) Bullet_106mmM40_HEAT at the cell of a downed held pawn, 6
//                        trials: impactComplete (each shell ends, both explosions and its fragments happen, no error);
//                        Bullet_155mmGCT_HE (blast off) at a 20-hit-point wall, 3 trials: fragmentsDestroyStruckWall.
//   airburst-altitude    (plain, both modes) Bullet_76mmOtomelaraC_indirect_Airburst fired from its turret
//                        (Turret_76mmOtomelaraC_indirect_Base, one burst of 3, 30 cells; since Task 15, which closed
//                        docs/TODO.md 123: before it the case launched the shell at OVERHEAD_SPEED) over 9 held pawns in
//                        a 5-cell disc: everyShellBursts, fragmentsExact (3 x (35 + 20)), discPawnsHit; without CE
//                        burstAtDestination (over its landing point).
//   airburst-save-load   (plain, without CE: docs/TODO.md 110) the same shell saved between arming and burst: it bursts
//                        once after the load, on its twin's tick and place, with the same fragments. Then a spray saved
//                        in the tick of its burst: sprayFlagKept (canTargetSelf false on every fragment before and after),
//                        sprayNoHitOnLauncher (no fragment's impact is on its launcher, standing in the spray's path,
//                        after the load; the fragments' silent damageRadius blasts may still reach him: a fact).
//
// Indirect fire on one map (Task 15; area indirect; ref-indirect above carries indirect-charge and indirect-pattern):
//   indirect-night       (both modes; compared with CE, band +-50% on the ratios) Turret_155mmGCT_indirect_Base, a row of
//                        3 at ground cells 60 north, 20 shells each and condition: the along-track SD at night (22:00,
//                        held in the dark) and in rain over the day's, and at night with a TurretLightPenaltyExtension
//                        (darkPenaltyMultiplier 1) given to the gun for the case. Checks, both modes: each ratio at most
//                        1.5 (nightNotWidened, rainNotWidened, lightExtensionNotWidened); parity: each within 25% of 1
//                        (nightWithin25, rainWithin25, lightExtensionWithin25). The brief asked for the opposite (at night at least 1.5 x the day's): with CE and AMC
//                        neither light nor weather moves an indirect shell (the controller's ruling, measured first by
//                        this case's CE reference; its comment says how).
//   indirect-over-walls  (plain) walls range: shells at a held hostile 7 cells behind the far wall line (clear of the
//                        burst's short second shell, docs/TODO.md 130) hit him; none on a wall or sandbag, none short
//                        of the far wall.
//   indirect-roofs       (plain) walls range: under the thin roof the roof collapses and the shell explodes; under the
//                        thick roof no explosion and no damage; a turret under a roof fires nothing and says so.
//   indirect-min-range   (plain) a hostile inside the minimum range is not engaged; an order there is refused with the
//                        game's message; a hostile beyond it is engaged.
//   indirect-save-load   (plain, without CE: docs/TODO.md 110) a shell saved in flight lands within 1 cell and 2 ticks
//                        of its twin.
//   indirect-range-estimate (plain, both modes) the verbs' own range estimates: drawn at a burst's first shell and kept
//                        for the rest of it, within the gun's distShift; drawn every shell for a turret that tracks
//                        mid-burst (AMC's CanTrackMidBurst: a TurretTrackingExtension or an FCS with trackingAbility).
//   indirect-range-error (both modes; compared with CE, band x0.67-x1.5, parity) where the range error dominates: three
//                        sIG 33 at 150 cells (distShift 31.5), 60 single-shell bursts: along-track SD; checks every miss
//                        within distShift + 10 (sigWithinShift), the SD at least 8 cells (rangeErrorActs: 3.7 with the
//                        error taken out).
//   indirect-all-fifteen (plain) each of the 15 indirect turrets lands one shell at a target 200 cells north (min(0.7 x
//                        its largest charge's range, 200)), within 6 cells beyond the gun's own range error and sway
//                        (the brief's "within 6 cells" is a fact: four guns' own errors exceed it at 200 cells);
//                        without CE also effectiveRangeIsChargeReach (the verb's EffectiveRange = min(range, the largest
//                        charge's 45-degree range): what vanilla's range ring and order check read).
//
// The guided round (Task 16; area guided; ref-guided above carries guided-walking-target):
//   guided-first-tick    (plain, both modes; the plan's question 8) 5 guided rounds launched at a ground cell 20 cells
//                        north and 5 east of a held hostile, then made to aim at him before their first tick: they hit
//                        him only by steering from the first tick (the 1-second delay is 168 cells of flight):
//                        steersFromFirstTick.
//   guided-retarget      (plain, both modes) the OTO 76 mm's guided round at a held hostile 40 north, destroyed 5 ticks
//                        into the flight: with a second hostile 15 east of him the round ends within 2 cells of the
//                        second (retargetsSecond), with none within 3 cells of the first's cell (landsNearLast); 3
//                        trials each, the round harmless.
//   guided-indirect      (plain, both modes) Turret_76mmOtomelaraC_indirect_Base with the guided round at a hostile walking
//                        across the line 150 cells north, 20 shells: at least 14 end within 2 cells of his cell at
//                        that tick (landsOnWalker).
//   guided-ground-cell   (plain, both modes) the guided round ordered onto a ground cell steers at it: the overhead one
//                        at 150 cells and the direct one at 60 end within 1.5 cells of it (overheadOnCell,
//                        directOnCell); without CE the overhead one on the cell's centre (overheadOnCentre) and its
//                        unguided twin off it (overheadTwinOffCentre).
//   guided-overhead-retarget (plain, without CE) an overhead guided round whose target is destroyed before its guidance
//                        comes on lands on a second hostile 12 cells from him (landsOnSecond); it is moved every tick
//                        from launch (everyTick), so where it searches does not depend on the camera.
//   guided-save-load     (plain, without CE: docs/TODO.md 110) two guided rounds saved while steering (one whose target is
//                        destroyed right after the save, a second hostile 10 cells from him): each loaded one ends within
//                        1 cell and 2 ticks of its twin, on the same thing.
//
// The kernel's own flight (Task 9; area flight; both modes unless said; the plain ones assert their own checks, with no
// reference, and record nothing):
//   flight-speed         the turret's own shots at a ground cell 40 and 100 cells beyond the barrel tip (Flak 38 with
//                        Bullet_20x138mm_AP at 40; Turret_155mmGCT_Base, Bullet_155mmGCT_HE; Turret_105mmLeo1A5_Base,
//                        Ammo_105mmL7A3_APFSDS), 3 each: median ticks to fly 40 (100) cells, each shot's taken from the
//                        distance it flew (to the cell plus its along error, which CE's dispersion makes up to tens of
//                        cells) over its ticks from launch to the end, compared with ref-speed's
//                        reference for the same round and distance (refFrom: no reference of its own). Band +-10%.
//                        Without CE also: CombatTuning.Current equals the AMC_CombatTuning def (def_dump), and flipping
//                        the def's tuning to vanilla's unit makes Current follow (Defaults unchanged) and a round launched
//                        40 cells take 25 ticks; put back.
//   flight-wall-at-tip   (plain) walls range, Turret_U20mmFlak38_Base (unmanned) firing at a held hostile 20 cells north;
//                        once its first shot has ended a granite wall goes up in the cell 4 cells beyond the barrel tip's
//                        on that line (the turret's target search sees past no wall on its line, so only a burst under
//                        way meets the muzzle check): the burst ends on the tick its next shot was due, no shot in 600
//                        ticks, the wall not damaged (docs/TODO.md 52); then the wall is removed and the turret fires
//                        again within 600 ticks (a refused shot leaves it able to fire).
//   flight-cover-near-muzzle
//                        walls range: its sandbag line (hit points raised) 3 cells beyond the barrel tip of
//                        Turret_U20mmFlak38_Base (unmanned, 14 cells north of the centre), a held hostile 7 cells beyond
//                        the sandbags; 60 shots: the share stopped by the sandbags. Band +-0.15, parity (docs/TODO.md
//                        78). Check noneStoppedNearMuzzle (no shot stopped: no cover chance within 5 cells of the muzzle).
//   flight-over, flight-short
//                        (plain, without CE) Bullet_20x138mm_AP launched 30 cells at a held hostile, VerticalAtTarget set
//                        to +2 / -2 right after the launch; 5 rounds: each ends on the ground beyond / before the hostile,
//                        at its maxTravel (+-0.5), and the hostile takes no damage.
//   flight-target-gone   (plain) Bullet_155mmGCT_HE launched 60 cells at a held hostile destroyed 5 ticks into the flight;
//                        3 rounds: each ends with an impact on the ground (with CE: on the gone hostile, CE's report).
//   flight-map-edge      (plain) a patch at the middle of the east map edge cleared: Turret_U20mmFlak38_Base (unmanned)
//                        6 cells from the edge's cells fires 20 shots at a held hostile 3 cells from them (every shot ends,
//                        none on the ground beyond the hostile); then 10 rounds that fly over a ground cell 3 cells from the
//                        edge (with CE flat from height 1 to 1; without CE VerticalAtTarget 1) are each removed off the map
//                        without an impact.
//   flight-own-turret    Turret_20mmFlak38_Base (3x3) and Turret_127mmTypeC_Base (9x9: the largest direct-fire
//                        footprint whose minimum range, 7, allows the target; the brief's Karl-Geraet has a minimum range
//                        of 40 and only overhead shells), manned, 100 shots each at a held hostile 10 cells north: no shot
//                        ends on the turret or its gunner, and no damage event on either but from fragments (checks).
//                        The fragments of its own shells (with CE the 127 mm HE's reach the turret, never its gunner):
//                        none on the gunner (check NoOwnFragmentOnGunner, both modes), fragment damage events on the
//                        turret per shot compared with CE (ownFragmentOnTurretPerShot, x0.5-x1.5) and the share of
//                        shots followed by one (ownFragmentShotShare, at most CE's x1.5 or +0.05). Its
//                        long run keeps the field to itself (fireAndCollect: wild animals removed, a held hostile that
//                        left its cell replaced; docs/TODO.md 114).
//   flight-save-load     (plain, without CE: with CE the loaded 155 mm shell is destroyed on its first tick, docs/TODO.md
//                        110) a 155 mm HE shell at a ground cell 100 north and a 20x138 mm round at a held hostile 60
//                        north, the game saved 8 ticks into their flight; each flies to its end, then the save is loaded
//                        and each flies again: the loaded one ends within 2 ticks and 0.5 cells of its unsaved twin, on
//                        the same thing.
//   flight-step-parity   (plain, without CE) the same 50 rounds (flightSeed set) over 5 rows of 7 sandbags, flown with the
//                        camera on the field and, on the range loaded again, away from it: the same end, thing and place
//                        for each, and the same tick for a round that ends on the ground (a hit on the way lands on the
//                        tick the game moves the projectile: a fact); facts.cameraEffective says whether the camera
//                        changed the step (UpdateRateTicks 1 in view, 15 out); if not (a headless game),
//                        FlightRulesTests same_result_in_steps_of_1_and_15 stands for the case.
//
// Exports fireAndCollect, damageLog and the case table (CASES) for later tasks; runCli runs it.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SetupError, client, loadRange, parkColonists, dropColonists, unpark, rangeCell, openLine, openArea, halfSizeOf, newErrors, logCursor, waitPlaying, spawnGunner } from './standalone_fire.mjs';
import { runCli, parseArgs, read, compRoot, listOf } from './feature_scenario.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REFERENCE_FILE = path.join(HERE, 'baseline', 'combat.ce.json');
const CE_ABOUT = path.resolve(HERE, '../../../../../../workshop/content/294100/2890901044/About/About.xml');

let RECORD = false;

// ------------------------------------------------------------------ constants

const FLAK = 'Turret_20mmFlak38_Base';
const UFLAK = 'Turret_U20mmFlak38_Base';
const GCT = 'Turret_155mmGCT_Base';
const GCT_INDIRECT = 'Turret_155mmGCT_indirect_Base';
const KARL = 'Turret_600mmKarlGerat_indirect_Base';
const OTO = 'Turret_76mmOtomelaraC_Base';
const TARGET_KIND = 'Drifter';
const HOLD = 1000000;
// Where a case's turret stands (offset from the range's centre, x east, z north) and its target direction.
const SPOT = { x: -30, z: -60 };
// The run's size (see the header: "Run sizes"). A gate-sized run (no option; what check.mjs runs) fires each random
// sample at its gate size; --parity and --record-reference fire the full size, the size the references were recorded
// at. The size is read from the command line when the module loads, so the counts below are constants of the run (an
// importer, such as check.mjs reading CASES, gets the gate sizes). sized(full, gate): gate defaults to full, for a
// count that is not a random sample (a deterministic case keeps its size).
const FULL = process.argv.slice(2).some((a) => a === '--parity' || a === '--record-reference');
const sized = (full, gate = full) => (FULL ? full : gate);
const DISPERSION_SHOTS = sized(200, 30);
const BURSTS = sized(100, 10);
const NO_DAMAGE_HITS = sized(20);
const ARMOUR_HITS = sized(20);
const AIRBURST_SHOTS = sized(10);
const GUIDED_SHOTS = sized(100, 20);
const SHIELD_HITS = sized(60); // the shield's functional checks need 60 rounds a direction (refShield)
const INDIRECT_SHOTS = sized(60, 10);
const CHUNK = 60;
// Combat Extended throws a shell's fragments over several rendered frames, whatever the ticks: FRAMES harness calls
// (each is answered in a frame of its own, on the main thread) let every fragment of a burst out.
const FRAMES = 30;
async function frames(h, n = FRAMES) { for (let i = 0; i < n; i++) await h.call('status', {}, 10000); }

// Bands: how a number measured is compared with its reference, and of which kind the comparison is (the header's "Two
// kinds of check"). det(): a deterministic number (a tick count, an exact count, a def's value, damage at a fixed
// distance): compared in every run and listed in facts.differsFromCe when outside (never pass/fail). par(): a statistic of a random sample:
// compared only in a full-sized run, written to facts.parity, never pass/fail.
const det = (b) => ({ ...b, kind: 'deterministic' });
const par = (b) => ({ ...b, kind: 'parity' });
const SPREAD = par({ ratio: [0.67, 1.5], abs: 0.05 });
const SHARE = par({ abs: 0.15 });
const TIME = det({ rel: 0.1 });
const EQUAL = det({ equal: true });
const COUNT = det({ rel: 0.1, abs: 0.5 });
// The accuracy cases' bands (phase 5 Task 10): a cross-track SD within x0.67-x1.5 of CE's, its largest |cross| within
// x0.5-x2; no absolute margin, so a small spread (the U-Flak 38's, about 0.04 cells) is held to the same ratio.
const DISPERSION_SD = par({ ratio: [0.67, 1.5] });
const DISPERSION_MAX = par({ ratio: [0.5, 2] });

// ------------------------------------------------------------------ the reference file

function gitCommit() {
  try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: HERE, encoding: 'utf8' }).trim(); } catch { return null; }
}
function ceVersion() {
  try { return /<modVersion>([^<]+)</.exec(fs.readFileSync(CE_ABOUT, 'utf8'))?.[1] ?? null; } catch { return null; }
}
function readReference() {
  try { return JSON.parse(fs.readFileSync(REFERENCE_FILE, 'utf8')); } catch { return { cases: {} }; }
}
function recordReference(name, values) {
  const ref = readReference();
  ref.note = 'CE-mode reference numbers of DevTools/test/combat_scenario.mjs; recorded with --mode=ce --record-reference. amcCommit is the HEAD commit a case was recorded on (the script may have been uncommitted then).';
  ref.cases = ref.cases ?? {};
  ref.cases[name] = { recorded: new Date().toISOString().slice(0, 10), amcCommit: gitCommit(), ceVersion: ceVersion(), values };
  const sorted = Object.fromEntries(Object.keys(ref.cases).sort().map((k) => [k, ref.cases[k]]));
  fs.writeFileSync(REFERENCE_FILE, `${JSON.stringify({ note: ref.note, cases: sorted }, null, 2)}\n`);
}

const round = (x, n = 4) => (Number.isFinite(x) ? Math.round(x * 10 ** n) / 10 ** n : x);
function flatten(o, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(o ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}
function inBand(v, r, b) {
  if (b.none) return true;
  // One-sided: at most the reference times `ratio`, or plus `abs`, whichever is larger (no more than CE's).
  if (b.atMost) return Number.isFinite(v) && Number.isFinite(r) && v <= Math.max(r * b.atMost.ratio, r + b.atMost.abs) + 1e-9;
  if (b.equal) return JSON.stringify(v) === JSON.stringify(r);
  if (!Number.isFinite(v) || !Number.isFinite(r)) return v === r;
  if (b.abs !== undefined && Math.abs(v - r) <= b.abs + 1e-9) return true;
  if (b.ratio) return r !== 0 && v / r >= b.ratio[0] && v / r <= b.ratio[1];
  if (b.rel !== undefined) return Math.abs(v - r) <= Math.abs(r) * b.rel + 1e-9;
  return false;
}
// Compares every number of the reference with the one measured; `bandOf(key)` gives its band (and kind). Each row also
// carries the ratio and the difference (measured against reference), for the parity report.
function compare(values, ref, bandOf) {
  const m = flatten(values);
  const rows = [];
  for (const [k, r] of Object.entries(flatten(ref))) {
    const b = bandOf(k);
    if (b?.kind !== 'deterministic' && b?.kind !== 'parity') throw new SetupError(`the band of ${k} has no kind: give it with det() or par() in the case table`);
    const v = m[k] ?? null;
    const num = Number.isFinite(v) && Number.isFinite(r);
    rows.push({ key: k, kind: b.kind, measured: v, reference: r, ratio: num && r !== 0 ? round(v / r, 3) : null, diff: num ? round(v - r, 4) : null, band: b, ok: inBand(v, r, b) });
  }
  return rows;
}

// ------------------------------------------------------------------ small helpers

const add = (c, dx, dz) => ({ x: c.x + dx, z: c.z + dz });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function stats(xs) {
  const v = xs.filter(Number.isFinite);
  if (!v.length) return { n: 0, mean: null, sd: null, max: null };
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / v.length);
  return { n: v.length, mean: round(mean), sd: round(sd), max: round(Math.max(...v.map(Math.abs))) };
}
const median = (xs) => {
  const v = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
};
const mean = (xs) => { const v = xs.filter(Number.isFinite); return v.length ? round(v.reduce((s, x) => s + x, 0) / v.length) : null; };
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const defOf = (e) => String(e.detail ?? '').split('|')[0];
const speedOf = (e) => Number(/speed=([-\d.]+)/.exec(e.detail ?? '')?.[1]);

/** Every telemetry event of `type` in the open run (paged). */
async function allEvents(h, type, since = 0) {
  const out = [];
  for (;;) {
    const r = await h.call('events', { type, since, limit: 5000 });
    out.push(...r.events);
    if (r.events.length < 5000) return out;
    since = r.events[r.events.length - 1].seq;
  }
}

/** The damage events of the open telemetry run: {seq, tick, victim (id), instigator, amount (dealt), before, ap, def, victimDef, killed, downed}. */
export async function damageLog(h) {
  return (await allEvents(h, 'damage')).map((e) => {
    const [def, ...kv] = String(e.detail ?? '').split('|');
    const f = Object.fromEntries(kv.map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]));
    return { seq: e.seq, tick: e.tick, victim: e.id, instigator: e.other_id, amount: e.f1, ap: e.f2, def, victimDef: f.victim, before: Number(f.before), outcome: f.outcome, downed: f.downed === 'True' || f.downed === 'true', killed: f.killed === 'True' || f.killed === 'true' };
  });
}

async function startTelemetry(h, name) {
  await h.call('telemetry_stop').catch(() => {});
  await h.call('telemetry_start', { runId: `combat_scenario-${name}-${Date.now()}` });
}

// ------------------------------------------------------------------ the range and its things

/** Loads a prepared range (`flat` unless named), drafts its colonists, and returns {m, gunner (the Shooting-10 colonist's id)}. */
async function range(h, mode, name = 'flat') {
  const m = await loadRange(h, name, { mode });
  await parkColonists(h, m);
  const g = (m.gunners ?? []).find((x) => x.shooting === 10);
  if (!g) throw new SetupError('the range has no Shooting-10 gunner');
  const pirate = await spawnHeld(h, rangeCell(m, { x: 95, z: -95 }));
  return { m, gunner: g.id, pirate, others: (m.colonists ?? []).filter((id) => id !== g.id) };
}

async function spawnHeld(h, at, faction = 'Pirate') {
  const p = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction, x: at.x, z: at.z, nearest: false });
  const held = await h.call('pawn_hold', { id: p.id, ticks: HOLD });
  if (!held.held) throw new SetupError(`pawn_hold did not hold ${p.id}`);
  return p.id;
}

async function pawnState(h, id) {
  const t = await h.thing(id).catch(() => null);
  if (!t || t.destroyed || t.spawned === false) return 'gone';
  if (t.pawn?.dead) return 'dead';
  if (t.pawn?.downed) return 'downed';
  return 'up';
}

/**
 * Spawns `def` (player, powered, the FCS item `fcs` (AMC_FCS_Basic) when it takes one) at `at` with a full magazine of `ammo` (or its current ammo),
 * preserve ammo and spray discipline off, the top set to `heading`; manned by `gunner` when it is mannable. The cells of
 * every line in `lines` (target cells) are checked open first. `spawned`: the id of `def` already spawned at `at` (the
 * area is not checked then). Returns {id, def, gunner, cell, half, ammo}.
 */
async function placeTurret(h, s, def, { at, ammo = null, heading = 0, lines = [], aim = null, fireMode = null, burstIndex = null, fcs = 'AMC_FCS_Basic', spawned = null } = {}) {
  const half = await halfSizeOf(h, def);
  if (spawned === null) await openArea(h, at, half);
  for (const t of lines) await openLine(h, at, t, half);
  const t = spawned !== null ? { id: spawned } : await h.call('spawn_thing', { defName: def, x: at.x, z: at.z, faction: 'player', power: true });
  await h.call('turret_fcs', { id: t.id, defName: fcs }).catch(() => {});
  const tq = await h.thing(t.id);
  if (!tq?.turret) throw new SetupError(`${def} did not spawn as a turret`);
  const ammoDef = ammo ?? tq.turret.ammo?.currentAmmo;
  if (!ammoDef) throw new SetupError(`${def} reports no current ammo`);
  await h.call('turret_ammo', { id: t.id, ammoDef });
  for (const [type, p] of [['CompTurretPreserveAmmo', 'preserveAmmo'], ['CompTurretSprayDiscipline', 'sprayDisciplineEnabled']]) {
    if (tq.comps.includes(type)) await h.call('set_member', { root: compRoot(t.id, type), path: p, value: false });
  }
  await h.call('set_member', { root: `thing:${t.id}`, path: 'NonSnapTurretRot', value: heading }).catch(() => {});
  await h.call('set_member', { root: `thing:${t.id}`, path: 'top.CurRotation', value: heading }).catch(() => {});
  let gunner = null;
  if (tq.comps.includes('CompMannable')) {
    await unpark(h, [s.gunner]);
    const r = await h.call('man_turret', { id: t.id, pawnId: s.gunner, timeoutTicks: 4000 });
    if (!r.manned) throw new SetupError(`man_turret did not man ${def}: ${JSON.stringify(r)}`);
    gunner = s.gunner;
  }
  // The barrel's "Burst: n" command decides the burst size in every fire mode where it exists (docs/TODO.md 64).
  if (burstIndex !== null) await h.call('set_member', { root: compRoot(t.id, 'CompTurretBarrel'), path: 'selectedBurstCountIndex', value: burstIndex });
  if (aim || fireMode) await h.call('turret_fire_mode', { id: t.id, ...(fireMode ? { mode: fireMode } : {}), ...(aim ? { aimMode: aim } : {}) });
  return { id: t.id, def, gunner, cell: at, half, ammo: ammoDef };
}

// A range colonist has no food, no bed and no recreation: over a long case (the 155 mm GCT's 200 shots take about
// 92000 ticks) a gunner who gets hungry, tired or breaks leaves his turret and it stops firing (seen 2026-12-06: the
// GCT short of its shots after 200000 ticks in 1 of 4 runs). His food, rest, recreation and mood are kept full.
async function keepGunner(h, id) {
  if (id === null || id === undefined) return;
  for (const need of ['food', 'rest', 'joy', 'mood']) await h.call('set_member', { root: `thing:${id}`, path: `needs.${need}.CurLevel`, value: 1 }).catch(() => {});
}

async function refill(h, turret, low = 10) {
  await keepGunner(h, turret.gunner);
  const mag = (await h.thing(turret.id))?.turret?.ammo?.magCount;
  if (mag !== undefined && mag !== null && mag < low) await h.call('turret_ammo', { id: turret.id, ammoDef: turret.ammo });
}

// The round a turret fires deals no damage while `fn` runs (its def's damageAmountBase and secondary damage amounts set
// to 0, put back afterwards): a case that measures where shots go at a held hostile keeps the same hostile through a
// burst. With CE the Flak 38's Bullet_20x138mm_AP deals none anyway (docs/TODO.md: finding 4 of R-CE, until Task 13);
// without CE it kills the hostile within a few hits, which ends the burst and splits the shot indices (seen 2026-12-07:
// ref-burst-pattern's bursts of 10 ended after 1-5 shots, 545 hostiles for 1000 shots). The same in both modes.
async function harmlessRound(h, turret, fn) {
  const root = `thing:${turret.id}`;
  const base = 'AttackVerb.verbProps.defaultProjectile';
  const proj = await read(h, root, `${base}.defName`);
  const ammoProj = await read(h, root, 'AttackVerb.Projectile.defName').catch(() => proj);
  if (!proj || ammoProj !== proj) throw new SetupError(`harmlessRound: ${turret.def} fires ${ammoProj}, not its default projectile ${proj}`);
  const before = { dmg: await read(h, root, `${base}.projectile.damageAmountBase`), secondary: [] };
  const sec = listOf(await read(h, root, `${base}.projectile.secondaryDamage`, 2).catch(() => null));
  for (let i = 0; i < sec.length; i++) before.secondary.push(await read(h, root, `${base}.projectile.secondaryDamage[${i}].amount`));
  const values = [[`${base}.projectile.damageAmountBase`, before.dmg], ...before.secondary.map((v, i) => [`${base}.projectile.secondaryDamage[${i}].amount`, v])];
  try {
    for (const [p] of values) await h.call('set_member', { root, path: p, value: 0 });
    return await fn();
  } finally {
    await restoreRound(h, turret, proj, values);
  }
}

// Puts harmlessRound's def values back, and reads them back. The def is reached through a turret of the case's def (the
// harness has no root for a def): the case's own, or, when it is gone or the call fails, one spawned for the purpose
// and destroyed again. All cases of a mode share one game in the gate, so a def left harmless would quietly change every
// later case: a value that does not read back as it was throws (not a setup error: the script stops, loudly).
async function restoreRound(h, turret, proj, values) {
  const put = async (root) => {
    for (const [p, v] of values) await h.call('set_member', { root, path: p, value: v });
    const now = [];
    for (const [p] of values) now.push(await read(h, root, p));
    return now;
  };
  let now = null;
  let how = 'the case\'s turret';
  try {
    now = await put(`thing:${turret.id}`);
  } catch (e) {
    how = `a spawned ${turret.def} (the case's turret: ${e.message})`;
    try {
      const t = await h.call('spawn_thing', { defName: turret.def, x: turret.cell.x, z: turret.cell.z, faction: 'player' });
      try { now = await put(`thing:${t.id}`); } finally { await h.call('destroy_thing', { id: t.id }).catch(() => {}); }
    } catch (e2) {
      throw new Error(`harmlessRound: ${proj}'s damage could not be put back through ${how}: ${e2.message}. The def stays harmless in this game: every later case is wrong.`);
    }
  }
  const bad = values.filter(([, v], i) => now[i] !== v);
  if (bad.length) throw new Error(`harmlessRound: ${proj}'s damage reads ${JSON.stringify(now)} after the restore through ${how}, not ${JSON.stringify(values.map(([, v]) => v))}. The def stays harmless in this game: every later case is wrong.`);
}

// A shot's errors against the line from its muzzle `o` to the target's centre `t`, ended at `p`.
function errors(o, t, p) {
  const D = dist(o, t);
  const u = { x: (t.x - o.x) / D, z: (t.z - o.z) / D };
  const a = (p.x - o.x) * u.x + (p.z - o.z) * u.z;
  const crossRaw = (p.x - o.x) * u.z - (p.z - o.z) * u.x;
  const cross = a > 1 ? crossRaw * (D / a) : crossRaw;
  return { along: round(a - D), cross: round(cross), crossRaw: round(crossRaw), distance: round(D) };
}

/**
 * Fires a placed turret (placeTurret) at `target` until `shots` shots have been launched and have ended, and returns
 * per shot {id, tick, burst, index (1-based within its burst), origin {x,z,y}, target {x,z} (the target cell's centre),
 * speed, impact {x,z} or null (ended without an impact: the destroy position, impact null), end {x,z}, hit (thing id or
 * null), hitTarget, cross (a hit on the target: from its track, crossOfHitsFromTrack), crossFrom, crossEnd, crossRaw,
 * along, flightTicks}. `target`: {cell} (a manned turret ordered onto the ground cell) or {cell, pawn: true} (a held
 * hostile on the cell, replaced when it is downed, dead or gone; a manned turret is ordered onto it). `shotGap`: the
 * ticks between shots of a burst (a longer gap starts a new burst). `limit` ticks at most (400000: the 155 mm GCT's 200
 * shots take ~92000 ticks, but twice a CE run's GCT fired at about half that rate; beyond it the turret is stopped and the
 * shortfall counted, with the turret's and gunner's state in `stall`).
 * `onChunk(h, ticked)` runs after every CHUNK ticks. A held target that leaves its cell is replaced like a downed one
 * (offCell), and wild animals are removed every WILDLIFE_EVERY ticks (removeWildlife; docs/TODO.md 114). Returns
 * {shots, ticked, targets (pawn ids), launches, wildlifeRemoved}.
 */
export async function fireAndCollect(h, { turret, target, shots, mode = null, shotGap = 30, limit = 400000, onChunk = null, flightLimit = 1200, name = 'fire', keepTarget = false }) {
  void mode;
  await startTelemetry(h, name);
  const shooters = new Set([turret.id, turret.gunner].filter((x) => x !== null));
  const pawns = [];
  let pawn = null;
  const engage = async () => {
    if (target.pawn) {
      pawn = await spawnHeld(h, target.cell);
      pawns.push(pawn);
      if (turret.gunner !== null) await h.call('turret_order_attack', { id: turret.id, targetId: pawn });
    } else {
      await h.call('turret_order_attack', { id: turret.id, x: target.cell.x, z: target.cell.z });
    }
  };
  await engage();
  const isShot = (e) => shooters.has(e.other_id) && !isFragmentLaunch(e) && (target.pawn ? pawns.includes(e.target_id) : (e.target_id === 0 && e.tx === target.cell.x && e.tz === target.cell.z));
  let ticked = 0;
  let launches = [];
  let since = 0;
  let stopTick = null;
  let stall = null;
  const wildlifeRemoved = [];
  for (;;) {
    await h.tick(CHUNK);
    ticked += CHUNK;
    const fresh = await allEvents(h, 'launch', since);
    if (fresh.length) since = fresh[fresh.length - 1].seq;
    launches.push(...fresh.filter(isShot));
    if (onChunk) await onChunk(h, ticked);
    if (launches.length >= shots && stopTick === null) {
      stopTick = ticked;
      // Stop the turret: the order cleared, the target removed. keepTarget: the turret is removed instead and the target
      // stays until every shot has ended (a shot that needs its target to the end, an airburst's proximity fuse).
      if (turret.gunner !== null) await h.call('turret_order_attack', { id: turret.id, clear: true }).catch(() => {});
      if (keepTarget) {
        await h.call('destroy_thing', { id: turret.id }).catch(() => {});
      } else {
        if (pawn !== null) await h.call('destroy_thing', { id: pawn }).catch(() => {});
        pawn = null;
      }
    }
    if (stopTick !== null) {
      const ends = new Set([...(await allEvents(h, 'impact')), ...(await allEvents(h, 'destroy'))].map((e) => e.id));
      if (launches.slice(0, shots).every((l) => ends.has(l.id)) || ticked - stopTick > flightLimit) {
        if (pawn !== null) await h.call('destroy_thing', { id: pawn }).catch(() => {});
        pawn = null;
        break;
      }
      continue;
    }
    if (ticked > limit) {
      // Short of shots: a failure of the case (counted by needShots), not a setup error to retry away.
      const g = turret.gunner !== null ? await h.thing(turret.gunner).catch(() => null) : null;
      const t = (await h.thing(turret.id).catch(() => null))?.turret ?? null;
      const lastShot = launches.length ? launches[launches.length - 1].tick : null;
      stall = `${turret.def}: ${launches.length} of ${shots} shots in ${ticked} ticks; last shot at tick ${lastShot}; turret ${JSON.stringify(t)}; gunner ${JSON.stringify(g ? { spawned: g.spawned, pos: [g.x, g.z], pawn: g.pawn } : null)}`;
      if (turret.gunner !== null) await h.call('turret_order_attack', { id: turret.id, clear: true }).catch(() => {});
      if (pawn !== null) await h.call('destroy_thing', { id: pawn }).catch(() => {});
      pawn = null;
      stopTick = ticked;
      continue;
    }
    await refill(h, turret);
    if (ticked % WILDLIFE_EVERY === 0) wildlifeRemoved.push(...await removeWildlife(h));
    if (target.pawn && pawn !== null && ((await pawnState(h, pawn)) !== 'up' || await offCell(h, pawn, target.cell))) {
      await h.call('destroy_thing', { id: pawn }).catch(() => {});
      await engage();
    }
  }
  launches = launches.slice(0, shots);
  const impacts = new Map((await allEvents(h, 'impact')).map((e) => [e.id, e]));
  const destroys = new Map((await allEvents(h, 'destroy')).map((e) => [e.id, e]));
  let burst = 0;
  let index = 0;
  let prev = null;
  const out = launches.map((l) => {
    if (prev === null || l.tick - prev > shotGap + 10) { burst++; index = 0; }
    index++;
    prev = l.tick;
    const imp = impacts.get(l.id) ?? null;
    const end = imp ?? destroys.get(l.id) ?? null;
    const o = { x: l.x, z: l.z };
    const t = { x: l.tx + 0.5, z: l.tz + 0.5 };
    const e = end ? errors(o, t, { x: end.x, z: end.z }) : { along: null, cross: null, crossRaw: null, distance: round(dist(o, t)) };
    const hit = imp && imp.other_id >= 0 ? imp.other_id : null;
    return { id: l.id, def: defOf(l), tick: l.tick, burst, index, origin: { x: round(l.x), z: round(l.z), y: round(l.y) }, target: t, speed: speedOf(l), impact: imp ? { x: round(imp.x), z: round(imp.z) } : null, end: end ? { x: round(end.x), z: round(end.z) } : null, hit, hitTarget: hit !== null && pawns.includes(hit), ...e, flightTicks: end ? end.tick - l.tick : null };
  });
  await crossOfHitsFromTrack(h, out);
  return { shots: out, ticked, targets: pawns, launches: launches.length, wanted: shots, ended: out.filter((x) => x.end).length, stall, wildlifeRemoved };
}

// A long firing case keeps the field to itself, in both modes (docs/TODO.md 114). Wild animals walk in from the map's
// edges over time (the ranges are built without them): one hit by a stray round turns on the shooter. Seen with CE
// 2026-12-07 in flight-own-turret: a bison hit by a fragment 70 cells away crossed the map, mauled the 127 mm Type C's
// gunner until he fled and went down, and the turret stopped at 39 of 100 shots. Every WILDLIFE_EVERY ticks each
// spawned pawn of no faction is destroyed (returned as def@x,z; fireAndCollect's result lists them: wildlifeRemoved).
const WILDLIFE_EVERY = 600;
async function removeWildlife(h) {
  const gone = [];
  const pawns = (await h.call('query_things', { class: 'Pawn', limit: 1000 })).things;
  for (const t of pawns) {
    if (t.spawned === false || t.faction) continue;
    await h.call('destroy_thing', { id: t.id }).catch(() => {});
    gone.push(`${t.def}@${t.x},${t.z}`);
  }
  return gone;
}

// A held target off its cell (more than a cell away): it is replaced on its cell, as a downed one is. Seen with CE in
// the same run: a replacement hostile on the 127 mm Type C's target cell, nicked by its own side's blast, left its cell
// and crept to the turret's corner, where the turret fired at it point-blank and hit its own footprint.
async function offCell(h, id, cell) {
  const t = await h.thing(id).catch(() => null);
  return !!t && Number.isFinite(t.x) && (Math.abs(t.x - cell.x) > 1 || Math.abs(t.z - cell.z) > 1);
}

/**
 * A shot that ended on its target pawn: Combat Extended reports such an impact at the target's centre (cross and along
 * 0, whatever the shot's line; seen 2026-12-07 on every hit of ref-dispersion's U-Flak 38), so the end point says
 * nothing about where the shot passed. Its cross is taken instead from its track: the last telemetry sample of its
 * flight (proj_samples) at least 0.5 cells short of the target's centre along the line (and 1 cell out of the muzzle),
 * scaled to the target's distance as `errors` does. A shot with no such sample keeps the end point's cross: the
 * kernel's flight reports a hit where its line meets the target (its flight is sampled at steps of up to 15 ticks, so
 * a fast round may have none). Each shot says which it is (crossFrom: track | end); crossEnd keeps the end point's.
 * The same rule in both modes.
 */
async function crossOfHitsFromTrack(h, out) {
  const hits = out.filter((x) => x.hitTarget && x.end);
  for (const x of out) { x.crossFrom = 'end'; x.crossEnd = x.cross; }
  if (!hits.length) return;
  const rows = (await h.call('telemetry_sql', { sql: `SELECT id, x, z FROM proj_samples WHERE id IN (${hits.map((x) => x.id).join(',')}) ORDER BY id, tick`, limit: 1000000 })).rows;
  const track = new Map();
  for (const r of rows) { if (!track.has(r.id)) track.set(r.id, []); track.get(r.id).push(r); }
  for (const x of hits) {
    const t = { x: x.target.x, z: x.target.z };
    const o = { x: x.origin.x, z: x.origin.z };
    const D = dist(o, t);
    let best = null;
    for (const q of track.get(x.id) ?? []) {
      const e = errors(o, t, { x: q.x, z: q.z });
      const a = e.along + D;
      if (a >= 1 && a <= D - 0.5) best = e;
    }
    if (best) { x.cross = best.cross; x.crossFrom = 'track'; }
  }
}

/**
 * Fires several placed turrets (placeTurret) at once, each ordered onto its own ground cell, until each has launched
 * `shots` shots (a group: {turret, cell, shots}, or {turret, cell, pawn, shots} for a held pawn on `cell`) and every one
 * of them has ended. A turret that has its shots is removed
 * at once (no shot beyond them; its shells fly on, its gunner stays), so a long series fires in fewer ticks than one
 * turret after another. The shared loop's rules as fireAndCollect's: magazines refilled and gunners kept, wild animals
 * removed every WILDLIFE_EVERY ticks, `limit` ticks at most (then the groups short of shots are stopped and counted, with
 * `stall`). Returns one fireAndCollect-shaped result per group ({shots, launches, wanted, ended, stall}; each shot's
 * along / cross / crossRaw against the line from its muzzle to its cell's centre), and `ticked`.
 */
export async function fireMany(h, groups, { name = 'fire-many', shotGap = 300, limit = 120000, flightLimit = 1500, onChunk = null } = {}) {
  await startTelemetry(h, name);
  const st = groups.map((g) => ({ g, shooters: new Set([g.turret.id, g.turret.gunner].filter((x) => x !== null)), launches: [], done: false, stall: null }));
  for (const s of st) {
    // A ground cell is ordered; a held pawn (`pawn`: its id, on `cell`) is ordered onto for a manned turret and left to
    // an unmanned one's own search.
    if (s.g.pawn !== undefined && s.g.pawn !== null) {
      if (s.g.turret.gunner !== null) await h.call('turret_order_attack', { id: s.g.turret.id, targetId: s.g.pawn });
    } else {
      await h.call('turret_order_attack', { id: s.g.turret.id, x: s.g.cell.x, z: s.g.cell.z });
    }
  }
  let since = 0;
  let ticked = 0;
  let stopTick = null;
  for (;;) {
    await h.tick(CHUNK);
    ticked += CHUNK;
    const fresh = await allEvents(h, 'launch', since);
    if (fresh.length) since = fresh[fresh.length - 1].seq;
    for (const s of st) {
      if (s.done) continue;
      const mine = s.g.pawn !== undefined && s.g.pawn !== null ? (e) => e.target_id === s.g.pawn : (e) => e.target_id === 0 && e.tx === s.g.cell.x && e.tz === s.g.cell.z;
      s.launches.push(...fresh.filter((e) => s.shooters.has(e.other_id) && !isFragmentLaunch(e) && mine(e)));
      if (s.launches.length >= s.g.shots) {
        s.done = true;
        await h.call('destroy_thing', { id: s.g.turret.id }).catch(() => {});
      } else if (ticked > limit) {
        s.done = true;
        const tq = (await h.thing(s.g.turret.id).catch(() => null))?.turret ?? null;
        const pq = s.g.pawn !== undefined && s.g.pawn !== null ? await h.thing(s.g.pawn).catch(() => null) : null;
        s.stall = `${s.g.turret.def}: ${s.launches.length} of ${s.g.shots} shots in ${ticked} ticks; turret ${JSON.stringify(tq)}${pq ? `; target ${JSON.stringify({ x: pq.x, z: pq.z, pawn: pq.pawn })}` : ''}`;
        await h.call('destroy_thing', { id: s.g.turret.id }).catch(() => {});
      }
    }
    if (onChunk) await onChunk(h, ticked);
    if (st.some((s) => !s.done)) {
      // Magazines and gunners every 300 ticks (a call per turret per chunk made the long salvos slow).
      if (ticked % (CHUNK * 5) === 0) for (const s of st) if (!s.done) await refill(h, s.g.turret);
      if (ticked % WILDLIFE_EVERY === 0) await removeWildlife(h);
      continue;
    }
    if (stopTick === null) stopTick = ticked;
    const ends = new Set([...(await allEvents(h, 'impact')), ...(await allEvents(h, 'destroy'))].map((e) => e.id));
    if (st.every((s) => s.launches.slice(0, s.g.shots).every((l) => ends.has(l.id))) || ticked - stopTick > flightLimit) break;
  }
  const impacts = new Map((await allEvents(h, 'impact')).map((e) => [e.id, e]));
  const destroys = new Map((await allEvents(h, 'destroy')).map((e) => [e.id, e]));
  const results = st.map((s) => {
    const launches = s.launches.slice(0, s.g.shots);
    let burst = 0;
    let index = 0;
    let prev = null;
    const shots = launches.map((l) => {
      if (prev === null || l.tick - prev > shotGap + 10) { burst++; index = 0; }
      index++;
      prev = l.tick;
      const imp = impacts.get(l.id) ?? null;
      const end = imp ?? destroys.get(l.id) ?? null;
      const o = { x: l.x, z: l.z };
      const t = { x: l.tx + 0.5, z: l.tz + 0.5 };
      const e = end ? errors(o, t, { x: end.x, z: end.z }) : { along: null, cross: null, crossRaw: null, distance: round(dist(o, t)) };
      return { id: l.id, def: defOf(l), tick: l.tick, burst, index, origin: { x: round(l.x), z: round(l.z) }, target: t, speed: speedOf(l), impact: imp ? { x: round(imp.x), z: round(imp.z) } : null, end: end ? { x: round(end.x), z: round(end.z) } : null, hit: imp && imp.other_id >= 0 ? imp.other_id : null, ...e, flightTicks: end ? end.tick - l.tick : null };
    });
    return { shots, launches: launches.length, wanted: s.g.shots, ended: shots.filter((x) => x.end).length, stall: s.stall, ticked };
  });
  return { results, ticked };
}

// A fragment's launch is never a shot: without CE a shell's fragments are launched by its launcher (the gunner) and one
// thrown down from a ground burst is aimed at its own cell, which is the target cell when the shell came down in it (an
// overhead shell does, phase 5 Task 15: ref-indirect counted 1-tick "shots" of 40 and 60 speed until this rule). Every
// fragment def of AMC and of Combat Extended has Fragment in its name.
const isFragmentLaunch = (e) => /Fragment/.test(defOf(e));

/** The counts a fireAndCollect result must reach: every shot asked for launched and ended. */
function needShots(need, label, r) {
  need(`${label}: shots launched`, r.wanted, r.launches, r.stall);
  need(`${label}: shots ended`, r.wanted, r.ended);
}

// ------------------------------------------------------------------ case frame

// Sorts what a case's measure returned into the result: `checks` are functional (each must hold, in every run), `parity`
// are statistics compared with CE or reported (never pass/fail; each name must be listed in PARITY_CHECKS, the one
// table of them, and no name there may come back as a functional check). A name in the wrong place is a setup error,
// so a later case cannot slip a statistic into the gate or a functional check out of it.
function sortChecks(name, checks, parity) {
  const wrong = Object.keys(checks).filter((k) => PARITY_CHECKS[k]);
  if (wrong.length) throw new SetupError(`${name}: ${wrong.join(', ')} returned as functional checks, but PARITY_CHECKS lists them as parity`);
  const unlisted = Object.keys(parity).filter((k) => !PARITY_CHECKS[k] || PARITY_CHECKS[k][0] !== name);
  if (unlisted.length) throw new SetupError(`${name}: parity check ${unlisted.join(', ')} is not listed in PARITY_CHECKS under this case`);
}

// The parity part of a case's result (facts.parity): in a full-sized run (--parity) the reference rows of kind parity,
// each with its band and whether it is inside, and the case's own parity checks; in a gate-sized run only the note that
// nothing was compared (the numbers are still in facts.values), and the case's own parity checks marked small-sample.
function parityFacts(rows, own) {
  const sample = FULL ? 'full' : 'gate';
  const out = { sample };
  if (!FULL) out.note = 'gate-sized run: small sample, not compared (run --parity for the comparison with CE)';
  else if (rows) out.rows = rows.filter((r) => !r.ok).concat(rows.filter((r) => r.ok)).map((r) => ({ ...r, inside: r.ok }));
  if (Object.keys(own).length) out.checks = Object.fromEntries(Object.entries(own).map(([k, v]) => [k, FULL ? v : { value: v, smallSample: true }]));
  return out;
}

/**
 * One case compared with CE's numbers (baseline/combat.ce.json): runs `measure(h, ctx)`, which returns {values, facts,
 * checks, parity}, then records (--record-reference) or compares. `bandOf(key, mode)` gives each number's band and its
 * kind (det(): compared in every run, facts.differsFromCe; par(): facts.parity, compared in a full-sized run only). A case
 * result as feature_scenario.mjs's caseResult: {case, backend, pass, details: {checks, facts, errors}}.
 */
function combatCase(name, measure, bandOf, { refFrom = null } = {}) {
  return async ({ port, mode }) => {
    const h = client(port);
    const backend = (await h.call('status')).backend;
    const ref = readReference().cases?.[refFrom ?? name] ?? null;
    const cursor = await logCursor(h);
    const t0 = Date.now();
    // Every shot, hit or shell a case asks for must be measured (need): a case short of one fails, and is not recorded,
    // whatever its numbers (a round that never hit would otherwise read as "no damage").
    const counts = [];
    const need = (what, wanted, got, note = null) => counts.push({ what, wanted, got, ok: got >= wanted, ...(note ? { note } : {}) });
    const { values, facts = {}, checks: own = {}, parity: ownParity = {} } = await measure(h, { mode, name, need });
    sortChecks(name, own, ownParity);
    const errs = await newErrors(h, cursor);
    const seconds = Math.round((Date.now() - t0) / 1000);
    await h.call('telemetry_stop').catch(() => {});
    const complete = Object.values(flatten(values)).every((v) => v !== null && v !== undefined && !(typeof v === 'number' && !Number.isFinite(v)));
    const shortfall = counts.filter((c) => !c.ok);
    const checks = { measured: complete, allCounted: counts.length > 0 && !shortfall.length, noErrors: errs.length === 0, ...own };
    let rows = null;
    // A reference is recorded only from a run that passes every functional check it can make without one: every number
    // measured, every count reached, no new error, and every check of the case's own (aimedSkillOrder, recoilOverride,
    // ...); a run that fails one records nothing and names it (facts.notRecorded). Parity checks do not stop a record.
    const notRecorded = [...(complete ? [] : ['measured']), ...(checks.allCounted ? [] : ['allCounted']), ...(errs.length ? ['noErrors'] : []),
      ...Object.entries(own).filter(([, v]) => !v).map(([k]) => k)];
    if (RECORD) facts.notRecorded = notRecorded;
    if (RECORD && refFrom) {
      // A case compared with another case's reference records nothing of its own; with --record-reference it is measured.
      checks.recorded = notRecorded.length === 0;
    } else if (RECORD) {
      if (mode !== 'ce') throw new SetupError('--record-reference records CE mode only');
      const ok = notRecorded.length === 0;
      if (ok) recordReference(name, values);
      checks.recorded = ok;
    } else if (ref) {
      // refFrom: only the numbers this case measures are compared with the other case's.
      const refValues = refFrom ? Object.fromEntries(Object.entries(flatten(ref.values)).filter(([k]) => k in flatten(values))) : ref.values;
      rows = compare(values, refValues, (k) => bandOf(k, mode));
      const exact = rows.filter((r) => r.kind === 'deterministic');
      // Numbers are results, not verdicts (AGENTS.md): a number outside its band of CE's is listed in
      // facts.differsFromCe (and in facts.compare, with both values) for a person to read, and does not fail the case.
      // What does fail is a mechanic that did nothing: a number CE's reference has above zero that reads zero, or not
      // at all, here (somethingWhereCeHasIt). A band that allows it (none, atMost, or zero inside the band) passes.
      const outside = exact.filter((r) => !r.ok);
      if (outside.length) facts.differsFromCe = outside.map((r) => r.key);
      const nothing = outside.filter((r) => Number.isFinite(r.reference) && r.reference > 0 && !(Number.isFinite(r.measured) && r.measured > 0));
      if (exact.length) checks.somethingWhereCeHasIt = nothing.length === 0;
      if (nothing.length) facts.nothingWhereCeHasIt = nothing.map((r) => r.key);
    } else if (Object.keys(flatten(values)).some((k) => bandOf(k, mode).kind === 'deterministic')) {
      // No reference recorded: nothing to set the numbers beside. They are still in facts.values.
      facts.note = `no CE reference recorded (--mode=ce --case=${refFrom ?? name} --record-reference): the numbers are not compared`;
    }
    const exactRows = rows ? rows.filter((r) => r.kind === 'deterministic') : null;
    const parityRows = rows ? rows.filter((r) => r.kind === 'parity') : null;
    return {
      case: name, backend, pass: Object.values(checks).every(Boolean),
      details: { checks, facts: { ...(shortfall.length ? { shortfall: shortfall.map((c) => `${c.what}: ${c.got} of ${c.wanted}${c.note ? ` (${c.note})` : ''}`) } : {}), counts, seconds, sample: FULL ? 'full' : 'gate', values, compare: exactRows ? exactRows.filter((r) => !r.ok).concat(exactRows.filter((r) => r.ok)) : null, parity: RECORD ? undefined : parityFacts(parityRows, ownParity), reference: ref ? { recorded: ref.recorded, amcCommit: ref.amcCommit, ceVersion: ref.ceVersion } : null, ...facts }, errors: errs.slice(0, 5) },
    };
  };
}

// ------------------------------------------------------------------ cases

// ref-dispersion
// The range colonist with this Shooting level (10, 5 or 0) mans a manned turret; the others are destroyed.
function gunnerWith(s, shooting) {
  const g = (s.m.gunners ?? []).find((x) => x.shooting === shooting);
  if (!g) throw new SetupError(`the range has no Shooting-${shooting} gunner`);
  return g.id;
}
async function dispersionRun(h, mode, def, { aim = null, fireMode = null, distance, pawn = false, shots = DISPERSION_SHOTS, gap, setup = null, onChunk = null, name, shooting = 10, fcs = 'AMC_FCS_Basic', settings = null }) {
  const go = async () => {
    const s0 = await range(h, mode);
    const s = { ...s0, gunner: gunnerWith(s0, shooting) };
    await dropColonists(h, s.m, [s.gunner]);
    if (setup) await setup(h, s);
    const at = rangeCell(s.m, SPOT);
    const cell = add(at, 0, distance);
    const turret = await placeTurret(h, s, def, { at, lines: [cell], aim, fireMode, fcs });
    const fire = () => fireAndCollect(h, { turret, target: { cell, pawn }, shots, shotGap: gap, name, onChunk });
    const r = pawn ? await harmlessRound(h, turret, fire) : await fire();
    const st = stats(r.shots.map((x) => x.cross));
    return { st, r, turret, s };
  };
  return settings ? withSettings(h, settings, go) : go();
}
// The accuracy model's checks of the plan's Task 10 that ref-dispersion carries (both modes): the brief's
// accuracy-aimed-skill (aimedSkillOrder: the six Flak 38 set-ups ordered as R-CE 1.4's table) and accuracy-fcs
// (fcsOrder: each better FCS item at least 25 % tighter), and the sway half of accuracy-override (swayOverride).
const DISPERSION_RUNS = {
  flak38Snapshot: [FLAK, { aim: 'Snapshot', fireMode: 'AutoFire', distance: 40, gap: 24 }],
  flak38Aimed: [FLAK, { aim: 'AimedShot', fireMode: 'AutoFire', distance: 40, gap: 24 }],
  flak38S5Snapshot: [FLAK, { aim: 'Snapshot', fireMode: 'AutoFire', distance: 40, gap: 24, shooting: 5 }],
  flak38S5Aimed: [FLAK, { aim: 'AimedShot', fireMode: 'AutoFire', distance: 40, gap: 24, shooting: 5 }],
  flak38S0Snapshot: [FLAK, { aim: 'Snapshot', fireMode: 'AutoFire', distance: 40, gap: 24, shooting: 0 }],
  flak38S0Aimed: [FLAK, { aim: 'AimedShot', fireMode: 'AutoFire', distance: 40, gap: 24, shooting: 0 }],
  flak38SnapshotSway90: [FLAK, { aim: 'Snapshot', fireMode: 'AutoFire', distance: 40, gap: 24, settings: { swayReductionPercent: 90 } }],
  gct155Aimed: [GCT, { distance: 100, gap: 300 }],
  uflak38: [UFLAK, { distance: 40, pawn: true, gap: 24 }],
  uflak38Advanced: [UFLAK, { distance: 40, pawn: true, gap: 24, fcs: 'AMC_FCS_Advanced' }],
  uflak38Spacer: [UFLAK, { distance: 40, pawn: true, gap: 24, fcs: 'AMC_FCS_Spacer' }],
};
async function refDispersion(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  for (const [k, [def, o]] of Object.entries(DISPERSION_RUNS)) {
    const t0 = Date.now();
    const { st, r } = await dispersionRun(h, mode, def, { ...o, name: `${name}-${k}` });
    needShots(need, k, r);
    values[k] = { sd: st.sd, max: st.max };
    facts[k] = { mean: st.mean, n: st.n, ticks: r.ticked, seconds: Math.round((Date.now() - t0) / 1000), alongSd: stats(r.shots.map((x) => x.along)).sd, hits: r.shots.filter((x) => x.hitTarget).length, crossFromTrack: r.shots.filter((x) => x.crossFrom === 'track').length };
  }
  const sd = (k) => values[k]?.sd;
  const gt = (a, b) => Number.isFinite(sd(a)) && Number.isFinite(sd(b)) && sd(a) > sd(b);
  const atMost = (a, b, share) => Number.isFinite(sd(a)) && Number.isFinite(sd(b)) && sd(b) > 0 && sd(a) <= share * sd(b);
  // R-CE 1.4's table: Shooting 0 sways more than 5, and 5 more than 10, in each aim mode; Snapshot more than Aimed at
  // each level; and Shooting 0 Aimed (2.52 degrees) more than Shooting 10 Snapshot (1.8). Functional (aimedSkillOrder,
  // every run): the pairs whose SDs differ by a factor of 2 or more with CE (Aimed S0 1.15 > S5 0.41 > S10 0.17;
  // Snapshot over Aimed at S5 1.03/0.41 and S10 0.82/0.17), which a gate-sized sample cannot put the wrong way round by
  // chance and which fail when skill or aim mode stops moving the sway. Parity (aimedSkillOrderFull): every pair of the
  // table, some of which differ by 1.25 only (S5 over S10 Snapshot, S0 Snapshot over Aimed).
  const order = {
    snapshotS0overS5: gt('flak38S0Snapshot', 'flak38S5Snapshot'),
    snapshotS5overS10: gt('flak38S5Snapshot', 'flak38Snapshot'),
    aimedS0overS5: gt('flak38S0Aimed', 'flak38S5Aimed'),
    aimedS5overS10: gt('flak38S5Aimed', 'flak38Aimed'),
    s0SnapshotOverAimed: gt('flak38S0Snapshot', 'flak38S0Aimed'),
    s5SnapshotOverAimed: gt('flak38S5Snapshot', 'flak38S5Aimed'),
    s10SnapshotOverAimed: gt('flak38Snapshot', 'flak38Aimed'),
    s0AimedOverS10Snapshot: gt('flak38S0Aimed', 'flak38Snapshot'),
  };
  const ROBUST_ORDER = ['aimedS0overS5', 'aimedS5overS10', 's5SnapshotOverAimed', 's10SnapshotOverAimed'];
  // FCS items: functional fcsOrder, the Spacer item at most 0.75 of the Basic one's SD (CE 0.23; a gate-sized sample of the
  // U-Flak's 0.03-cell spread gave 0.22-0.37); parity fcsOrderFull, each
  // better item at least 25 % tighter than the one below (Advanced/Basic is 0.6 with CE: too near 0.75 for a small sample).
  const fcs = { advancedAtMost075Basic: atMost('uflak38Advanced', 'uflak38', 0.75), spacerAtMost075Advanced: atMost('uflak38Spacer', 'uflak38Advanced', 0.75) };
  const sway = { sway90AtMost03Sway0: atMost('flak38SnapshotSway90', 'flak38Snapshot', 0.3) };
  // spreadSane (functional): every set-up's shots deviate (SD above 0: a model that stopped deviating fails) and none
  // misses by SPREAD_SANE_MAX cells or more at its distance (CE's largest is 2.1 at 40 cells; a working build is far
  // from it).
  const sane = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Number.isFinite(v.sd) && v.sd > 0 && Number.isFinite(v.max) && v.max < SPREAD_SANE_MAX]));
  facts.aimedSkillOrder = order;
  facts.fcsOrder = fcs;
  facts.spreadSane = sane;
  facts.swayOverride = { ...sway, ratio: sd('flak38Snapshot') ? round(sd('flak38SnapshotSway90') / sd('flak38Snapshot'), 3) : null };
  return {
    values,
    facts,
    checks: {
      spreadSane: Object.values(sane).every(Boolean),
      aimedSkillOrder: ROBUST_ORDER.every((k) => order[k]),
      fcsOrder: atMost('uflak38Spacer', 'uflak38', 0.75),
      swayOverride: sway.sway90AtMost03Sway0,
    },
    parity: { aimedSkillOrderFull: Object.values(order).every(Boolean), fcsOrderFull: Object.values(fcs).every(Boolean) },
  };
}
// The largest miss (|cross| or |along|, cells) a working build's shot stays under at a case's distance: a gross bound,
// not a band around CE (CE's largest cross at 40 cells is 2.1, at 100 cells 0.43).
const SPREAD_SANE_MAX = 10;

// ref-burst-pattern
// One run: Flak 38, Shooting-10 gunner, Aimed Shot, `bursts` bursts of 10 at a held hostile 40 cells north. Returns the
// fireAndCollect result and the hit share per shot index 1-10.
const BURST_SIZE = 10;
async function burstRun(h, mode, need, label, { bursts, name, settings = null }) {
  const go = async () => {
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const at = rangeCell(s.m, SPOT);
    const cell = add(at, 0, 40);
    // The barrel's third count (10): the burst covers shot indices 1-10 (default 3).
    const turret = await placeTurret(h, s, FLAK, { at, lines: [cell], aim: 'AimedShot', fireMode: 'AutoFire', burstIndex: 2 });
    return harmlessRound(h, turret, () => fireAndCollect(h, { turret, target: { cell, pawn: true }, shots: bursts * BURST_SIZE, shotGap: 24, name }));
  };
  const r = settings ? await withSettings(h, settings, go) : await go();
  needShots(need, label, r);
  for (let i = 1; i <= BURST_SIZE; i++) need(`${label}: shots at index ${i}`, bursts, r.shots.filter((x) => x.index === i && x.end).length);
  const byIndex = {};
  for (let i = 1; i <= BURST_SIZE; i++) {
    const xs = r.shots.filter((x) => x.index === i);
    byIndex[`shot${i}`] = xs.length ? round(xs.filter((x) => x.hitTarget).length / xs.length, 3) : null;
  }
  const s24 = r.shots.filter((x) => x.index >= 2 && x.index <= 4);
  const missShare2to4 = s24.length ? round(s24.filter((x) => !x.hitTarget).length / s24.length, 3) : null;
  return { r, byIndex, missShare2to4 };
}
// The recoil half of the brief's accuracy-override: the same bursts with the recoil reduction slider at 90 (RECOIL_BURSTS
// of them). With CE no shot's height can be read, so the recoil's vertical effect is measured by what both modes show:
// the share of shots 2-4 that miss the standing hostile (shot 2's jolt lifts it over him). Check: at 90 at most 0.3 of
// the share at 0 (recoilOverride).
const RECOIL_BURSTS = sized(30, 20);
async function refBurstPattern(h, { mode, name, need }) {
  const base = await burstRun(h, mode, need, 'Flak 38', { bursts: BURSTS, name });
  const r90 = await burstRun(h, mode, need, 'Flak 38, recoil 90', { bursts: RECOIL_BURSTS, name: `${name}-recoil90`, settings: { recoilReductionPercent: 90 } });
  const r = base.r;
  const sizes = {};
  for (const x of r.shots) sizes[x.burst] = Math.max(sizes[x.burst] ?? 0, x.index);
  const recoilOverrideShare = Number.isFinite(base.missShare2to4) && Number.isFinite(r90.missShare2to4) && base.missShare2to4 > 0 && r90.missShare2to4 <= 0.3 * base.missShare2to4;
  // Functional, every run: the mounted recoil's jolt lifts shot 2 over the hostile (recoilJolt: shot 1 hits in at least
  // 0.8 of the bursts, shot 2 in at most 0.6; CE 1.0 and 0.06), and the recoil reduction slider at 90 takes the jolt away
  // (recoilOverride: shot 2 hits in at least 0.6 of the bursts at 90; CE about 0.98). Both fail when the jolt is gone or
  // the slider does nothing, and neither is near its bound by chance at BURSTS bursts. The old miss-share ratio (shots
  // 2-4 at 90 at most 0.3 of the share at 0) is parity (recoilOverrideShare): at a gate-sized sample one stray miss at
  // 90 moves it across.
  const s2 = (x) => x.byIndex.shot2;
  const recoilJolt = Number.isFinite(base.byIndex.shot1) && Number.isFinite(s2(base)) && base.byIndex.shot1 >= 0.8 && s2(base) <= 0.6;
  const recoilOverride = Number.isFinite(s2(r90)) && s2(r90) >= 0.6;
  return {
    values: { hitShare: base.byIndex, missShare2to4: base.missShare2to4, recoil90: { missShare2to4: r90.missShare2to4 } },
    facts: { bursts: Object.keys(sizes).length, burstSizes: [...new Set(Object.values(sizes))], ticks: r.ticked, targets: r.targets.length, alongByIndex: Object.fromEntries([1, 2, 3, 4].map((i) => [`shot${i}`, stats(r.shots.filter((x) => x.index === i).map((x) => x.along)).mean])), recoil90: { hitShare: r90.byIndex, ticks: r90.r.ticked }, recoilOverride: { missShare0: base.missShare2to4, missShare90: r90.missShare2to4, shot1: base.byIndex.shot1, shot2: s2(base), shot2At90: s2(r90) } },
    checks: { recoilJolt, recoilOverride },
    parity: { recoilOverrideShare },
  };
}

// ref-dark-rain: the hour through TickManager.gameStartAbsTick (TicksAbs = ticksGame + gameStartAbsTick; the local
// hour is read through GenLocalDate.HourFloat(thing), so the shift needs no longitude of its own).
async function hourFloat(h, thingId) {
  return Number((await h.call('read_object', { call: 'RimWorld.GenLocalDate.HourFloat', arg: `thing:${thingId}` })).value);
}
async function setHour(h, thingId, hour) {
  const now = await hourFloat(h, thingId);
  if (!Number.isFinite(now)) throw new SetupError('the hour of day could not be read');
  const start = Number(await read(h, 'static:Verse.Find', 'TickManager.gameStartAbsTick'));
  const shift = Math.round(((hour - now + 24) % 24) * 2500);
  await h.call('set_member', { root: 'static:Verse.Find', path: 'TickManager.gameStartAbsTick', value: start + shift });
  return round(await hourFloat(h, thingId), 2);
}
async function glow(h, cell) {
  const sky = Number(await read(h, 'static:Verse.Find', 'CurrentMap.skyManager.CurSkyGlow').catch(() => NaN));
  return round(sky, 3);
}
async function refDarkRain(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  const conditions = {
    clear: async (hh, g) => setHour(hh, g, 10),
    night: async (hh, g) => setHour(hh, g, 22),
    rain: async (hh, g) => {
      const hr = await setHour(hh, g, 10);
      for (const p of ['curWeather', 'lastWeather']) await hh.call('set_member', { root: 'static:Verse.Find', path: `CurrentMap.weatherManager.${p}`, value: 'Rain' });
      return hr;
    },
  };
  // Rain is set again after every chunk of ticks (the game's weather decider ends it otherwise); each condition's
  // 200 shots take about 10700 ticks (4.3 hours), so 10:00 stays day and 22:00 stays night throughout.
  const keepRain = async (hh) => { for (const p of ['curWeather', 'lastWeather']) await hh.call('set_member', { root: 'static:Verse.Find', path: `CurrentMap.weatherManager.${p}`, value: 'Rain' }); };
  for (const [k, prep] of Object.entries(conditions)) {
    let sky = null;
    let weather = null;
    let hour = null;
    const { st, r } = await dispersionRun(h, mode, FLAK, {
      aim: 'AimedShot', fireMode: 'AutoFire', distance: 40, gap: 24, name: `${name}-${k}`, onChunk: k === 'rain' ? keepRain : null,
      setup: async (hh, rs) => { hour = await prep(hh, rs.gunner); await hh.tick(60); sky = await glow(hh); weather = await read(hh, 'static:Verse.Find', 'CurrentMap.weatherManager.curWeather').catch(() => null); },
    });
    needShots(need, k, r);
    values[k] = { sd: st.sd };
    facts[k] = { hour, sky, skyAfter: await glow(h), weather, weatherAfter: await read(h, 'static:Verse.Find', 'CurrentMap.weatherManager.curWeather').catch(() => null), mean: st.mean, max: st.max, n: st.n, ticks: r.ticked };
  }
  facts.nightOverClear = values.clear.sd ? round(values.night.sd / values.clear.sd, 3) : null;
  facts.rainOverClear = values.clear.sd ? round(values.rain.sd / values.clear.sd, 3) : null;
  // The brief's accuracy-dark-rain (question 1: darkness and rain do not move an AMC turret's shot sideways). Functional,
  // every run: each condition's shots deviate and stay under SPREAD_SANE_MAX (spreadSane), the night was dark and the
  // rain held (conditionsHeld: the sky's glow at night under half the day's, the weather Rain after the rain's shots),
  // and neither the night nor the rain widens the shot grossly (nightNotWidened, rainNotWidened: the SD at most 1.5 x
  // the clear day's; CE 0.97 and 0.96, a working build's gate-sized sample stays well under it, and a darkness or rain
  // penalty of the size CE gives other weapons would cross it). Parity: the night and the rain SD within 20 % of the
  // clear day's (nightWithin20, rainWithin20: the brief's statement, too fine for a gate-sized sample).
  const within20 = (x) => Number.isFinite(x) && x >= 0.8 && x <= 1.2;
  const notWider = (x) => Number.isFinite(x) && x <= 1.5;
  const sane = Object.values(facts).filter((f) => f && typeof f === 'object' && 'max' in f).every((f) => Number.isFinite(f.max) && f.max < SPREAD_SANE_MAX)
    && Object.values(values).every((v) => Number.isFinite(v.sd) && v.sd > 0);
  const held = Number.isFinite(facts.night?.sky) && Number.isFinite(facts.clear?.sky) && facts.night.sky < 0.5 * facts.clear.sky && /Rain/.test(String(facts.rain?.weatherAfter ?? ''));
  return {
    values,
    facts,
    checks: { spreadSane: sane, conditionsHeld: held, nightNotWidened: notWider(facts.nightOverClear), rainNotWidened: notWider(facts.rainOverClear) },
    parity: { nightWithin20: within20(facts.nightOverClear), rainWithin20: within20(facts.rainOverClear) },
  };
}

// ref-spread-reduction
const SETTINGS = 'static:AbsolutelyMoreCannons.TurretBarrelAnimationMod';
async function withSettings(h, changes, fn) {
  const before = {};
  for (const k of Object.keys(changes)) before[k] = await read(h, SETTINGS, `settings.${k}`);
  try {
    for (const [k, v] of Object.entries(changes)) await h.call('set_member', { root: SETTINGS, path: `settings.${k}`, value: v });
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(before)) await h.call('set_member', { root: SETTINGS, path: `settings.${k}`, value: v }).catch(() => {});
  }
}
async function refSpreadReduction(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  for (const spread of [0, 90]) {
    const { st, r } = await withSettings(h, { swayReductionPercent: 100, recoilReductionPercent: 100, spreadReductionPercent: spread }, () => dispersionRun(h, mode, GCT, { distance: 100, gap: 300, name: `${name}-${spread}` }));
    needShots(need, `spread ${spread}`, r);
    values[`spread${spread}`] = { sd: st.sd };
    facts[`spread${spread}`] = { mean: st.mean, max: st.max, n: st.n, ticks: r.ticked };
  }
  values.ratio90over0 = values.spread0.sd ? round(values.spread90.sd / values.spread0.sd, 3) : null;
  // The brief's accuracy-spread-reduction (question 2, answered: the spread reduction acts in both modes): the SD with
  // the slider at 90 at most 0.3 of the SD at 0.
  return { values, facts, checks: { spread90AtMost03Spread0: Number.isFinite(values.ratio90over0) && values.ratio90over0 <= 0.3 } };
}

// Single rounds: launch_projectile from `from` at a thing or a cell, ticked until it ends. Returns the launch result
// and the shot's end events {impact, destroy, ticks}.
async function launchOne(h, args, limit = 600) {
  const l = await h.call('launch_projectile', args);
  return flyOne(h, l, limit);
}
// Ticks a launched round ({id}) until its impact or destroy event (at most `limit` ticks); as launchOne returns.
async function flyOne(h, l, limit = 600) {
  let ticked = 0;
  let end = null;
  while (ticked < limit && !end) {
    const r = await h.call('tick_sample', { maxTicks: Math.min(60, limit - ticked), until: { event: 'impact' } });
    ticked += r.ticked;
    const imp = (await h.call('events', { type: 'impact', id: l.id })).events[0];
    const des = (await h.call('events', { type: 'destroy', id: l.id })).events[0];
    end = imp ?? des ?? null;
    if (end) return { l, impact: imp ?? null, destroy: des ?? null, end };
  }
  return { l, impact: null, destroy: null, end: null };
}
async function settle(h, ticks = 30) { await h.tick(ticks); }

// ref-no-damage-rounds
// The three rounds of R-CE finding 4, and a control: a bullet round (BulletCE with CE) that must deal damage in this
// same set-up, so that "no damage" cannot come from the set-up.
const NO_DAMAGE_ROUNDS = ['Bullet_20x138mm_AP', 'Bullet_150mmKC36_APHE', 'Bullet_203mmSKC34_APHE', 'Bullet_20x139mm_APDS'];
async function refNoDamageRounds(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  for (const round_ of NO_DAMAGE_ROUNDS) {
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const c = rangeCell(s.m, SPOT);
    const wallCell = add(c, 0, 8);
    await openLine(h, c, wallCell, 0);
    await startTelemetry(h, `${name}-${round_}`);
    const res = {};
    for (const kind of ['wall', 'pawn']) {
      let target = null;
      const make = async () => {
        if (kind === 'wall') {
          const w = await h.call('spawn_thing', { defName: 'Wall', stuff: 'BlocksGranite', x: wallCell.x, z: wallCell.z, faction: 'player' });
          await h.call('set_member', { root: `thing:${w.id}`, path: 'HitPoints', value: 1000000 });
          return w.id;
        }
        return spawnHeld(h, wallCell);
      };
      target = await make();
      const ids = [target];
      let hits = 0;
      let tries = 0;
      while (hits < NO_DAMAGE_HITS && tries < NO_DAMAGE_HITS * 3) {
        tries++;
        const r = await launchOne(h, { def: round_, x: c.x, z: c.z, launcherId: s.pirate, targetId: target, height: kind === 'wall' ? 1.0 : 0.65, targetHeight: kind === 'wall' ? 1.0 : 0.65 });
        if (r.impact?.other_id === target) hits++;
        await settle(h, 10);
        if ((await pawnState(h, target)) !== 'up') { await h.call('destroy_thing', { id: target }).catch(() => {}); target = await make(); ids.push(target); }
      }
      const dmg = (await damageLog(h)).filter((d) => ids.includes(d.victim));
      for (const id of ids) await h.call('destroy_thing', { id }).catch(() => {});
      need(`${round_} hits on the ${kind}`, NO_DAMAGE_HITS, hits);
      res[kind] = { hits, tries, damageEvents: dmg.length, damageDealt: round(dmg.reduce((t, d) => t + d.amount, 0), 1), byDef: Object.fromEntries([...new Set(dmg.map((d) => d.def))].map((d) => [d, dmg.filter((x) => x.def === d).length])) };
    }
    const key = round_.replace(/^Bullet_/, '');
    values[key] = { wallDamaged: res.wall.damageDealt > 0, pawnDamaged: res.pawn.damageDealt > 0 };
    facts[key] = res;
  }
  // explosion-three-rounds (Task 13, question 3): each of the three rounds deals damage on the wall and on the pawn, in
  // both modes (their defs are BulletCE since Task 13; before, with CE, none of them dealt any).
  const three = NO_DAMAGE_ROUNDS.slice(0, 3).map((r) => values[r.replace(/^Bullet_/, '')]);
  return { values, facts, checks: { explosionThreeRounds: three.every((v) => v?.wallDamaged === true && v?.pawnDamaged === true) } };
}

// ref-speed
const SPEED_ROUNDS = ['Bullet_20x138mm_AP', 'Bullet_155mmGCT_HE', 'Bullet_105mmL7A3_APFSDS'];
async function refSpeed(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const c = rangeCell(s.m, SPOT);
  for (const d of [40, 100]) await openLine(h, c, add(c, 0, d), 0);
  await startTelemetry(h, name);
  for (const r_ of SPEED_ROUNDS) {
    const key = r_.replace(/^Bullet_/, '');
    values[key] = {};
    facts[key] = {};
    for (const d of [40, 100]) {
      const ticks = [];
      const speeds = [];
      for (let i = 0; i < 3; i++) {
        const r = await launchOne(h, { def: r_, x: c.x, z: c.z, launcherId: s.pirate, tx: c.x, tz: c.z + d, height: 1.1, targetHeight: 0 });
        if (r.end) { ticks.push(r.end.tick - (await h.call('events', { type: 'launch', id: r.l.id })).events[0].tick); speeds.push(dist({ x: c.x + 0.5, z: c.z + 0.5 }, r.end) / Math.max(1, ticks[ticks.length - 1])); }
        await settle(h, 20);
      }
      need(`${r_} at ${d} cells: rounds that ended`, 3, ticks.length);
      values[key][`ticks${d}`] = median(ticks);
      facts[key][`d${d}`] = { ticks, cellsPerTick: speeds.map((x) => round(x, 3)) };
    }
  }
  return { values, facts };
}

// ref-armour: R-CE section 3's 11 rounds.
const ARMOUR_ROUNDS = ['Fragment_Small', 'Fragment_Large', 'Airburst_Fragment', 'Airburst_Fragment_Large', 'Bullet_20x102mmVulcan_AP', 'Bullet_20x139mm_APDS', 'Bullet_30x165mm_APDS', 'Bullet_40x365mm_AP', 'Bullet_57mmOQF_APDS', 'Bullet_88mmFLAK41_APHE', 'Bullet_105mmL7A3_APFSDS'];
const MARINE = ['Apparel_PowerArmor', 'Apparel_PowerArmorHelmet'];
const BLUNT_INJURIES = /^(Bruise|Crack|Crush)$/;
// The pawn's injuries (Hediff_Injury, Hediff_MissingPart) by hediff def, or null when they cannot be read (a pawn
// killed by the hit is no longer a spawned thing).
async function injuries(h, id) {
  let v;
  try { v = await read(h, `thing:${id}`, 'health.hediffSet.hediffs', 2); } catch { return null; }
  const counts = {};
  for (const x of listOf(v)) {
    if (!/Hediff_(Injury|MissingPart)$/.test(String(x?.$class ?? ''))) continue;
    const d = String(x?.def ?? '').replace(/^HediffDef:/, '');
    if (d) counts[d] = (counts[d] ?? 0) + 1;
  }
  return counts;
}
async function refArmour(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  const hits = {};
  const available = new Set((await h.call('defs', { type: 'ThingDef', contains: '', limit: 100000 }).catch(() => ({ defs: [] }))).defs?.map((d) => d.defName ?? d) ?? []);
  for (const r_ of ARMOUR_ROUNDS) {
    const key = r_.replace(/^Bullet_/, '');
    values[key] = {};
    facts[key] = {};
    if (available.size && !available.has(r_)) { need(`${r_}: a ThingDef in this mode`, 1, 0); values[key] = { unarmoured: { deflected: null, damage: null }, marine: { deflected: null, damage: null } }; facts[key] = { missing: `no ThingDef ${r_} in this mode` }; continue; }
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const c = rangeCell(s.m, SPOT);
    const cell = add(c, 0, 6);
    await openLine(h, c, cell, 0);
    await startTelemetry(h, `${name}-${key}`);
    for (const target of ['unarmoured', 'marine']) {
      const make = async () => {
        const id = await spawnHeld(h, cell);
        await h.call('pawn_apparel', { id, strip: true, wear: target === 'marine' ? MARINE : [] });
        return id;
      };
      // A fresh pawn for every hit: no wound of an earlier hit, no part an earlier hit took off.
      const per = [];
      let tries = 0;
      while (per.length < ARMOUR_HITS && tries < ARMOUR_HITS * 3) {
        tries++;
        const pawn = await make();
        const before = (await injuries(h, pawn)) ?? {};
        const dmg0 = (await damageLog(h)).length;
        const r = await launchOne(h, { def: r_, x: c.x, z: c.z, launcherId: s.pirate, targetId: pawn, height: 0.65, targetHeight: 0.65 });
        await settle(h, 5);
        const dmg = (await damageLog(h)).slice(dmg0).filter((d) => d.victim === pawn);
        if (r.impact?.other_id === pawn || dmg.length) {
          const after = await injuries(h, pawn);
          const killed = after === null || dmg.some((d) => d.killed);
          const added = after ? Object.entries(after).filter(([d, n]) => n > (before[d] ?? 0)).map(([d]) => d) : [];
          const outcomes = dmg.map((d) => d.outcome);
          per.push({ dealt: dmg.reduce((t, d) => t + d.amount, 0), before: dmg.reduce((t, d) => t + (Number.isFinite(d.before) ? d.before : 0), 0), events: dmg.length, defs: dmg.map((d) => d.def), added, killed, deflected: !killed && added.every((d) => BLUNT_INJURIES.test(d)), outcomes, vanillaDeflectedOrHalved: outcomes.some((o) => o === 'deflected' || o === 'halved') });
        }
        await h.call('destroy_thing', { id: pawn }).catch(() => {});
      }
      need(`${r_} hits on the ${target} pawn`, ARMOUR_HITS, per.length);
      values[key][target] = { deflected: per.length ? round(per.filter((x) => x.deflected).length / per.length, 3) : null, damage: mean(per.map((x) => x.dealt)) };
      facts[key][target] = { hits: per.length, tries, killed: per.filter((x) => x.killed).length, injuries: [...new Set(per.flatMap((x) => x.added))], outcomes: [...new Set(per.flatMap((x) => x.outcomes))], eventsPerHit: mean(per.map((x) => x.events)), beforePerHit: mean(per.map((x) => x.before)), defs: [...new Set(per.flatMap((x) => x.defs))], perHit: per.map((x) => round(x.dealt, 1)) };
      hits[key] = hits[key] ?? {};
      hits[key][target] = per;
    }
  }
  const { damageArmourUnarmoured20, damageArmourDefeating70, ...armourChecks } = damageArmourChecks(values, hits, facts, mode);
  // everyRoundDamages (functional): every round deals the unarmoured pawn damage (a round that hits and hurts no one is
  // a mechanic not working); the marine numbers are the two checks below.
  const everyRoundDamages = Object.values(values).every((v) => Number.isFinite(v?.unarmoured?.damage) && v.unarmoured.damage > 0);
  return { values, facts, checks: { everyRoundDamages, ...armourChecks }, parity: { damageArmourUnarmoured20, damageArmourDefeating70 } };
}

// The brief's damage-armour (phase 5 Task 12), as checks of ref-armour (the same 11 rounds on the same two pawns):
//   damageArmourUnarmoured20 (parity, compared with CE's numbers in baseline/combat.ce.json, ref-armour's own
//     reference): every round's mean damage to the unarmoured pawn within +-20% of CE's;
// and two functional checks, each a statement about this mode's own hits:
//   damageArmourDefeating70: every round R-CE section 3's table shows defeating power armour with at least 70% of its
//     damage (20x139 APDS to 105 mm APFSDS: 85-100% with the blunt part) deals the marine pawn at least 70% of its own
//     unarmoured damage. The 20x102 Vulcan AP is left out: the table gives it 68% (14.7 sharp + 15.0 blunt of 44) and CE
//     measures it on the line (0.78 in the reference, 0.70 in a later run: the check failed CE once, 2026-12-07); its
//     numbers stay in ref-armour's band;
//   damageArmourStopped50: every round the table shows stopped by it (the three fragments it deflects) is deflected or
//     halved in at least half of its hits on the marine pawn. A hit counts when ref-armour reads it deflected (no injury
//     but a blunt one), when vanilla's armour step said deflected or halved (the damage event's outcome, without CE),
//     or, with CE only, when it dealt at most half of the round's mean unarmoured damage (CE's armour has no three-way
//     outcome). damageArmourUnarmoured20 is not applicable (passes) while recording or without a reference.
// facts.damageArmour lists each round's numbers behind them.
// damageArmourDefeating (functional): every defeating round deals the marine at least DEFEATING_FLOOR of its
// unarmoured damage: an armour step that halves or stops these rounds falls under it; a working build's 10-20 hits give
// 0.76-1.0 in both modes. The brief's 0.7 (damageArmourDefeating70) is parity: CE itself reads 0.76 at 10 hits.
const DEFEATING_FLOOR = 0.55;
const DEFEATING_ROUNDS = ['20x139mm_APDS', '30x165mm_APDS', '40x365mm_AP', '57mmOQF_APDS', '88mmFLAK41_APHE', '105mmL7A3_APFSDS'];
const STOPPED_ROUNDS = ['Fragment_Small', 'Fragment_Large', 'Airburst_Fragment'];
function damageArmourChecks(values, hits, facts, mode) {
  // With no reference yet, or while recording one, there is nothing to compare with: damageArmourUnarmoured20 is not
  // applicable then (true, named in facts.damageArmourUnarmoured20), so a CE update can always be recorded.
  const stored = readReference().cases?.['ref-armour']?.values ?? null;
  const ref = stored ?? {};
  const compareRef = stored !== null && !RECORD;
  const rows = {};
  let unarmoured = true;
  let defeating = true;
  let defeatingFloor = true;
  let stopped = true;
  for (const key of Object.keys(values)) {
    const v = values[key];
    const r = ref[key];
    const u = v?.unarmoured?.damage;
    const ru = r?.unarmoured?.damage;
    const ok20 = !compareRef || (Number.isFinite(u) && Number.isFinite(ru) && Math.abs(u - ru) <= 0.2 * ru + 1e-9);
    unarmoured &&= ok20;
    const row = { unarmoured: u, ceUnarmoured: ru ?? null, within20: ok20 };
    if (DEFEATING_ROUNDS.includes(key)) {
      const ratio = Number.isFinite(u) && u > 0 && Number.isFinite(v?.marine?.damage) ? round(v.marine.damage / u, 3) : null;
      const ok = ratio !== null && ratio >= 0.7;
      const gross = ratio !== null && ratio >= DEFEATING_FLOOR;
      defeating &&= ok;
      defeatingFloor &&= gross;
      Object.assign(row, { marineOverUnarmoured: ratio, ceMarineOverUnarmoured: ru ? round(r.marine.damage / ru, 3) : null, atLeast70: ok, atLeastFloor: gross });
    }
    if (STOPPED_ROUNDS.includes(key)) {
      const per = hits[key]?.marine ?? [];
      const half = Number.isFinite(u) ? u / 2 : null;
      // The "at most half the unarmoured mean" reading only with CE, whose armour step reports no outcome; without CE a
      // full hit on a small part can deal less than half the mean, so vanilla's own outcome decides there.
      const byDealt = (x) => mode === 'ce' && half !== null && x.dealt <= half;
      const share = per.length ? round(per.filter((x) => x.deflected || x.vanillaDeflectedOrHalved || byDealt(x)).length / per.length, 3) : null;
      const ok = share !== null && share >= 0.5;
      stopped &&= ok;
      Object.assign(row, { marineDeflectedOrHalved: share, atLeast50: ok });
    }
    rows[key] = row;
  }
  facts.damageArmour = rows;
  if (!compareRef) facts.damageArmourUnarmoured20 = stored === null ? 'not applicable: no ref-armour reference' : 'not applicable: recording';
  return { damageArmourUnarmoured20: unarmoured, damageArmourDefeating70: defeating, damageArmourDefeating: defeatingFloor, damageArmourStopped50: stopped };
}

// damage-secondary (phase 5 Task 12): the four rounds with secondary damage that AMC's Vulcan and GAU-8 fire, launched
// 6 cells at a granite wall (hit points raised) and at a held, stripped Drifter (a fresh one for every hit, as ref-armour),
// SECONDARY_HITS hits each: the secondary def's damage events on the wall per hit (perHit) and the share of hits with at
// least one (share); on the pawn, per hit that left him alive (perLivingHit). The entry's chance is read from the launched
// round's def (1 for all four: none sets it). Band +-0.15. Check, both modes: perHitIsChance (the brief's "one extra
// damage event of the secondary def per hit, by its chance, within +-0.15", on the wall and on the hits that did not kill
// the pawn). Since TODO 115 1c Bomb_Secondary spreads into the struck part's neighbours, a pawn hit is counted as one
// secondary application per living hit (the part events are a fact, partEventsPerLivingHit); Flame_Secondary is still one.
const SECONDARY_ROUNDS = [['Bullet_20x102mmVulcan_Incendiary', 'Flame_Secondary'], ['Bullet_20x102mmVulcan_HE', 'Bomb_Secondary'], ['Bullet_30x173mmNATO_Incendiary', 'Flame_Secondary'], ['Bullet_30x173mmNATO_HE', 'Bomb_Secondary']];
const SECONDARY_HITS = sized(20);
async function damageSecondary(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  let perHitIsChance = true;
  for (const [round_, secDef] of SECONDARY_ROUNDS) {
    const key = round_.replace(/^Bullet_/, '');
    values[key] = {};
    facts[key] = { secondaryDef: secDef };
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const c = rangeCell(s.m, SPOT);
    const cell = add(c, 0, 6);
    await openLine(h, c, cell, 0);
    await startTelemetry(h, `${name}-${key}`);
    let chance = null;
    for (const kind of ['wall', 'pawn']) {
      const make = async () => {
        if (kind === 'wall') {
          const w = await h.call('spawn_thing', { defName: 'Wall', stuff: 'BlocksGranite', x: cell.x, z: cell.z, faction: 'player' });
          await h.call('set_member', { root: `thing:${w.id}`, path: 'HitPoints', value: 1000000 });
          return w.id;
        }
        const id = await spawnHeld(h, cell);
        await h.call('pawn_apparel', { id, strip: true, wear: [] });
        return id;
      };
      let target = kind === 'wall' ? await make() : null;
      const per = [];
      let tries = 0;
      while (per.length < SECONDARY_HITS && tries < SECONDARY_HITS * 3) {
        tries++;
        if (kind === 'pawn') target = await make();
        const dmg0 = (await damageLog(h)).length;
        const height = kind === 'wall' ? 1.0 : 0.65;
        const l = await h.call('launch_projectile', { def: round_, x: c.x, z: c.z, launcherId: s.pirate, targetId: target, height, targetHeight: height });
        if (chance === null) {
          const sec = listOf(await read(h, `thing:${l.id}`, 'def.projectile.secondaryDamage', 2).catch(() => null));
          facts[key].entries = sec.map((e) => ({ def: String(e?.def ?? '').replace(/^DamageDef:/, ''), amount: e?.amount, chance: e?.chance ?? null }));
          chance = Number(sec[0]?.chance ?? 1);
        }
        const r = await flyOne(h, l);
        await settle(h, 5);
        const dmg = (await damageLog(h)).slice(dmg0).filter((d) => d.victim === target);
        if (r.impact?.other_id === target || dmg.length) {
          per.push({ secondary: dmg.filter((d) => d.def === secDef).length, primaryKilled: dmg.some((d) => d.def !== secDef && d.killed), defs: dmg.map((d) => d.def), dealt: round(dmg.reduce((t, d) => t + d.amount, 0), 1) });
        }
        if (kind === 'pawn') await h.call('destroy_thing', { id: target }).catch(() => {});
        else if ((await pawnState(h, target)) === 'gone') target = await make();
      }
      if (kind === 'wall') await h.call('destroy_thing', { id: target }).catch(() => {});
      need(`${round_} hits on the ${kind}`, SECONDARY_HITS, per.length);
      const perHit = per.length ? round(per.reduce((t, x) => t + x.secondary, 0) / per.length, 3) : null;
      // On a pawn the secondary damage follows the hit only while the pawn lives (with CE: none once the hit killed him,
      // Harmony_DamageWorker_AddInjury_ApplyDamageToPart; the kernel the same), so the pawn's numbers are counted over the
      // hits that left him alive (perLivingHit). How often the hit itself kills an unarmoured man is the injury model's
      // (ref-armour's subject), not the secondary damage's: it is a fact here (killedByTheHit, perHit over every hit).
      const alive = per.filter((x) => !x.primaryKilled);
      // Bomb_Secondary now spreads into the struck part's neighbours (TODO 115 1c), so on a pawn the measure is the share
      // of living hits that applied the secondary at all, not the number of part events; Flame_Secondary is still one hit.
      const perLivingHit = alive.length ? round(alive.filter((x) => x.secondary > 0).length / alive.length, 3) : null;
      values[key][kind] = kind === 'wall'
        ? { perHit, share: per.length ? round(per.filter((x) => x.secondary > 0).length / per.length, 3) : null }
        : { perLivingHit };
      const measuredPerHit = kind === 'wall' ? perHit : perLivingHit;
      const ok = measuredPerHit !== null && Math.abs(measuredPerHit - chance) <= 0.15 + 1e-9;
      perHitIsChance &&= ok;
      facts[key][kind] = { hits: per.length, tries, chance, killedByTheHit: per.length - alive.length, perHitOverAllHits: perHit, perLivingHit, partEventsPerLivingHit: alive.length ? round(alive.reduce((t, x) => t + x.secondary, 0) / alive.length, 3) : null, perHitWithinChance: ok, defs: [...new Set(per.flatMap((x) => x.defs))], dealt: per.map((x) => x.dealt) };
    }
  }
  // The brief's check: one extra damage event of the secondary def per hit, by its chance, within +-0.15.
  // A personal shield (docs/TODO.md, Task 12 review): a held, stripped Drifter wearing a charged shield belt is hit
  // SHIELD_SECONDARY_HITS times by the Vulcan's incendiary round (a fresh pawn and belt each hit): no Flame_Secondary
  // while the shield absorbs the hit (CE applies none then, R-CE 5); the same set-up without the belt takes one per
  // living hit. Checks, both modes: shieldAbsorbedNoSecondary, noBeltSecondary. Facts only, nothing compared with CE.
  const sh = await shieldSecondary(h, mode, name, need);
  facts.shield = sh.facts;
  return { values, facts, checks: { perHitIsChance, ...sh.checks } };
}

const SHIELD_SECONDARY_HITS = sized(10);
async function shieldSecondary(h, mode, name, need) {
  const round_ = 'Bullet_20x102mmVulcan_Incendiary';
  const secDef = 'Flame_Secondary';
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const c = rangeCell(s.m, SPOT);
  const cell = add(c, 0, 6);
  await openLine(h, c, cell, 0);
  await startTelemetry(h, `${name}-shield`);
  const out = {};
  for (const belt of [true, false]) {
    const per = [];
    let tries = 0;
    while (per.length < SHIELD_SECONDARY_HITS && tries < SHIELD_SECONDARY_HITS * 3) {
      tries++;
      const pawn = await spawnHeld(h, cell);
      await h.call('pawn_apparel', { id: pawn, strip: true, wear: belt ? ['Apparel_ShieldBelt'] : [] });
      let shieldRoot = null;
      let energy0 = null;
      if (belt) {
        // The worn belt is not a spawned thing: its CompShield is reached through the pawn.
        const comps = listOf(await read(h, `thing:${pawn}`, 'apparel.WornApparel[0].comps', 2));
        const k = comps.findIndex((x) => /CompShield$/.test(String(x?.$class ?? '')));
        if (k < 0) throw new SetupError(`the worn Apparel_ShieldBelt has no CompShield: ${JSON.stringify(comps).slice(0, 200)}`);
        shieldRoot = `apparel.WornApparel[0].comps[${k}]`;
        const max = Number(await read(h, `thing:${pawn}`, `${shieldRoot}.EnergyMax`));
        await h.call('set_member', { root: `thing:${pawn}`, path: `${shieldRoot}.energy`, value: max });
        await h.call('set_member', { root: `thing:${pawn}`, path: `${shieldRoot}.ticksToReset`, value: -1 });
        energy0 = Number(await read(h, `thing:${pawn}`, `${shieldRoot}.Energy`));
      }
      const dmg0 = (await damageLog(h)).length;
      const r = await launchOne(h, { def: round_, x: c.x, z: c.z, launcherId: s.pirate, targetId: pawn, height: 0.65, targetHeight: 0.65 });
      await settle(h, 5);
      const dmg = (await damageLog(h)).slice(dmg0).filter((d) => d.victim === pawn);
      if (r.impact?.other_id === pawn || dmg.length) {
        const energy1 = belt ? Number(await read(h, `thing:${pawn}`, `${shieldRoot}.Energy`).catch(() => NaN)) : null;
        const absorbed = belt && Number.isFinite(energy0) && !(energy1 >= energy0) && dmg.filter((d) => d.def !== secDef).every((d) => d.amount === 0);
        per.push({ secondary: dmg.filter((d) => d.def === secDef).length, absorbed, primaryKilled: dmg.some((d) => d.def !== secDef && d.killed), energy0, energy1, dealt: round(dmg.reduce((t, d) => t + d.amount, 0), 1) });
      }
      await h.call('destroy_thing', { id: pawn }).catch(() => {});
    }
    need(`${round_} hits on the ${belt ? 'shielded' : 'unshielded'} pawn`, SHIELD_SECONDARY_HITS, per.length);
    out[belt ? 'belt' : 'noBelt'] = per;
  }
  const absorbed = out.belt.filter((x) => x.absorbed);
  const living = out.noBelt.filter((x) => !x.primaryKilled);
  return {
    checks: {
      shieldAbsorbedNoSecondary: absorbed.length >= Math.ceil(SHIELD_SECONDARY_HITS / 2) && absorbed.every((x) => x.secondary === 0),
      noBeltSecondary: living.length > 0 && living.every((x) => x.secondary === 1),
    },
    facts: {
      belt: { hits: out.belt.length, absorbed: absorbed.length, secondaryWhenAbsorbed: absorbed.reduce((t, x) => t + x.secondary, 0), sample: out.belt.slice(0, 4) },
      noBelt: { hits: out.noBelt.length, living: living.length, secondaryPerLivingHit: living.length ? round(living.reduce((t, x) => t + x.secondary, 0) / living.length, 3) : null },
    },
  };
}

// damage-cookoff-scale (phase 5 Task 12; Standalone): the cook-off chance AMC's turret comp computes for a hit
// (CompProperties_TurretAmmoCookOff.GetCookOffChance, read from the harness's cookoff_chance events), on
// Turret_U20mmFlak38_Base (minPenForCookOff 10 mm, highPenForCookOff 35) with a full magazine and its hit points set to
// 40% before every hit (under its threshold, so every hit that deals damage asks for a chance), COOKOFF_HITS hits each of
// a vanilla charge rifle's round (Bullet_ChargeRifle, armour penetration 0.35: 7 mm at the tuning's 0.05) and AMC's 30 mm
// AP round (Bullet_30x184mm_AP, 95 mm), launched 8 cells at the turret; a turret that cooked off or was destroyed is
// replaced. Checks: rifleLowPen (every rifle hit gets the low-penetration branch's chance: at most
// lowPenBulletCookOffChance x 1.35 (the largest damage-state factor) x cookOffChanceMultiplier; the brief's "a chance of 0
// below minPenForCookOff" is that branch, whose base chance AMC's comp sets to 0.0005, not 0), ap30AboveLowPen (every
// 30 mm AP hit gets more than that ceiling). And TODO 43's Standalone half: bombExplosive (a damage_thing Bomb hit gets
// more than ten times the chance of a Blunt hit of the same amount: the explosive branch, not the blunt one).
const COOKOFF_HITS = sized(10);
async function damageCookoffScale(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  const at = add(c, 0, 8);
  await openArea(h, at, 2);
  await openLine(h, c, at, 0);
  let turret = null;
  const fresh = async () => {
    if (turret !== null) await h.call('destroy_thing', { id: turret }).catch(() => {});
    turret = (await h.call('spawn_thing', { defName: UFLAK, x: at.x, z: at.z, faction: 'player' })).id;
    await h.call('turret_ammo', { id: turret });
    return turret;
  };
  await fresh();
  const props = {};
  for (const k of ['minPenForCookOff', 'highPenForCookOff', 'lowPenBulletCookOffChance', 'highPenBulletCookOffChance', 'cookOffChanceMultiplier', 'hasBaseAmmoRack', 'baseRackChanceMultiplier', 'hitPointsPercentThreshold']) {
    props[k] = await read(h, compRoot(turret, 'CompTurretAmmoCookOff'), `props.${k}`);
  }
  const max = Number(await read(h, `thing:${turret}`, 'MaxHitPoints'));
  const ready = async () => {
    const st = await pawnState(h, turret);
    const cooked = st === 'gone' ? true : await read(h, compRoot(turret, 'CompTurretAmmoCookOff'), 'cookedOff').catch(() => true);
    if (st === 'gone' || cooked) await fresh();
    await h.call('set_member', { root: `thing:${turret}`, path: 'HitPoints', value: Math.round(max * 0.4) });
    const mag = (await h.thing(turret))?.turret?.ammo?.magCount;
    if (!mag) await h.call('turret_ammo', { id: turret });
  };
  await startTelemetry(h, name);
  const res = {};
  let replaced = 0;
  for (const [key, def] of [['rifle', 'Bullet_ChargeRifle'], ['ap30', 'Bullet_30x184mm_AP']]) {
    const chances = [];
    const pens = [];
    let tries = 0;
    while (chances.length < COOKOFF_HITS && tries < COOKOFF_HITS * 3) {
      tries++;
      const id0 = turret;
      await ready();
      if (turret !== id0) replaced++;
      const ev0 = (await allEvents(h, 'cookoff_chance')).length;
      const l = await h.call('launch_projectile', { def, x: c.x, z: c.z, launcherId: s.pirate, targetId: turret, height: 1.0, targetHeight: 1.0 });
      await flyOne(h, l, 120);
      await settle(h, 2);
      const ev = (await allEvents(h, 'cookoff_chance')).slice(ev0).filter((e) => e.id === turret);
      for (const e of ev) { chances.push(e.f1); pens.push(e.f2); }
    }
    need(`${def} hits that asked for a cook-off chance`, COOKOFF_HITS, chances.length);
    res[key] = { def, hits: chances.length, tries, chance: { min: chances.length ? round(Math.min(...chances), 6) : null, max: chances.length ? round(Math.max(...chances), 6) : null, mean: mean(chances) }, vanillaPenetration: [...new Set(pens.map((x) => round(x, 3)))], chances: chances.map((x) => round(x, 6)) };
  }
  // TODO 43, Standalone half: a Bomb hit and a Blunt hit of the same amount through damage_thing.
  const branch = {};
  for (const def of ['Bomb', 'Blunt']) {
    await ready();
    const ev0 = (await allEvents(h, 'cookoff_chance')).length;
    await h.call('damage_thing', { id: turret, def, amount: 20 });
    const ev = (await allEvents(h, 'cookoff_chance')).slice(ev0).filter((e) => e.id === turret);
    need(`a ${def} hit that asked for a cook-off chance`, 1, ev.length);
    branch[def] = ev.length ? round(ev[0].f1, 6) : null;
  }
  const ceiling = props.lowPenBulletCookOffChance * 1.35 * props.cookOffChanceMultiplier + 1e-9;
  const checks = {
    rifleLowPen: res.rifle.hits > 0 && res.rifle.chance.max <= ceiling,
    ap30AboveLowPen: res.ap30.hits > 0 && res.ap30.chance.min > ceiling,
    bombExplosive: Number.isFinite(branch.Bomb) && Number.isFinite(branch.Blunt) && branch.Bomb > 10 * branch.Blunt,
  };
  return { checks, facts: { props, lowPenCeiling: round(ceiling, 6), ...res, branch, replaced } };
}

// damage-armour-rule (phase 5 Task 12 review; plain, without CE): the kernel's own armour rule, read from vanilla's armour
// outcome of each hit (the damage event's outcome), not compared with CE (that is ref-armour's pending part). A held,
// stripped Drifter in marine armour and helmet (a fresh one every hit), ARMOUR_RULE_HITS hits each of Fragment_Small (2 mm:
// 0.10 at the tuning's 0.05, far under the armour's 1.06) and Bullet_20x139mm_APDS (57 mm: 2.85, far above), launched 6
// cells at his centre. Checks: belowMostlyStopped (at least 70% of the fragment's hits deflected or halved: the fragment
// cannot defeat the armour) and aboveNeverDeflected (no APDS hit is deflected; since TODO 115 the kernel's proportional
// rule halves the damage through a covered part and leaves an uncovered one full, so "halved" is expected and only a
// deflection is wrong). Before Task 12 the APDS carried vanilla's 0.63 (its damage x 0.015) and a fifth of its hits were
// deflected: aboveNeverDeflected failed without the conversion. The outcome flags do not depend on how much of the hit the
// body part's health let through.
const ARMOUR_RULE_HITS = sized(20);
async function damageArmourRule(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const c = rangeCell(s.m, SPOT);
  const cell = add(c, 0, 6);
  await openLine(h, c, cell, 0);
  await startTelemetry(h, name);
  const res = {};
  for (const [key, round_] of [['below', 'Fragment_Small'], ['above', 'Bullet_20x139mm_APDS']]) {
    const per = [];
    let tries = 0;
    while (per.length < ARMOUR_RULE_HITS && tries < ARMOUR_RULE_HITS * 3) {
      tries++;
      const pawn = await spawnHeld(h, cell);
      await h.call('pawn_apparel', { id: pawn, strip: true, wear: MARINE });
      const dmg0 = (await damageLog(h)).length;
      const r = await launchOne(h, { def: round_, x: c.x, z: c.z, launcherId: s.pirate, targetId: pawn, height: 0.65, targetHeight: 0.65 });
      await settle(h, 5);
      const own = (await damageLog(h)).slice(dmg0).filter((d) => d.victim === pawn && d.instigator === s.pirate);
      if (r.impact?.other_id === pawn || own.length) per.push({ outcomes: own.map((d) => d.outcome), ap: own[0]?.ap ?? null, dealt: round(own.reduce((t, d) => t + d.amount, 0), 1) });
      await h.call('destroy_thing', { id: pawn }).catch(() => {});
    }
    need(`${round_} hits on the marine pawn`, ARMOUR_RULE_HITS, per.length);
    const stopped = per.filter((x) => x.outcomes.some((o) => o === 'deflected' || o === 'halved')).length;
    const deflected = per.filter((x) => x.outcomes.some((o) => o === 'deflected')).length;
    res[key] = { round: round_, hits: per.length, tries, stoppedShare: per.length ? round(stopped / per.length, 3) : null, deflectedShare: per.length ? round(deflected / per.length, 3) : null, penetration: [...new Set(per.map((x) => round(x.ap, 3)))], outcomes: [...new Set(per.flatMap((x) => x.outcomes))], dealt: per.map((x) => x.dealt) };
  }
  return {
    checks: {
      belowMostlyStopped: res.below.stoppedShare !== null && res.below.stoppedShare >= 0.7,
      aboveNeverDeflected: res.above.deflectedShare === 0,
    },
    facts: res,
  };
}

// he-direct-spread (TODO 115 1c; plain, without CE, and not part of the gate): an HE shell fired straight at a held,
// stripped Drifter and at one in marine armour and helmet, HE_SPREAD_HITS hits each, a fresh pawn every hit. The full
// blast goes into the struck part, half into its parent and a quarter into its children and siblings; the area explosion
// then skips him. Checks, functional: spreadParts (for each shell at least one hit leaves Bomb damage on more than one
// body part: vanilla's explosion hits one) and armourNotZero (the marine pawn still takes Bomb damage: a stopped blast
// leaves trauma, TODO 115 1a). A hit that kills on the first part leaves no spread, which is why the check is at least
// one hit, not every hit. Facts are the table of events and damage per hit.
const HE_SPREAD_SHELLS = ['Bullet_155mmGCT_HE', 'Bullet_76mmOtomelaraC_HE'];
const HE_SPREAD_HITS = sized(5);
async function heDirectSpread(h, { mode, name, need }) {
  const facts = {};
  let spreadParts = true;
  let armourNotZero = true;
  for (const round_ of HE_SPREAD_SHELLS) {
    const key = round_.replace(/^Bullet_/, '');
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const c = rangeCell(s.m, SPOT);
    const cell = add(c, 0, 6);
    await openLine(h, c, cell, 0);
    await startTelemetry(h, `${name}-${key}`);
    facts[key] = {};
    for (const target of ['unarmoured', 'marine']) {
      const per = [];
      let tries = 0;
      while (per.length < HE_SPREAD_HITS && tries < HE_SPREAD_HITS * 3) {
        tries++;
        const pawn = await spawnHeld(h, cell);
        await h.call('pawn_apparel', { id: pawn, strip: true, wear: target === 'marine' ? MARINE : [] });
        const dmg0 = (await damageLog(h)).length;
        const r = await launchOne(h, { def: round_, x: c.x, z: c.z, launcherId: s.pirate, targetId: pawn, height: 0.65, targetHeight: 0.65 });
        await settle(h, 5);
        const dmg = (await damageLog(h)).slice(dmg0).filter((d) => d.victim === pawn);
        if (r.impact?.other_id === pawn || dmg.length) {
          per.push({ bomb: dmg.filter((d) => d.def === 'Bomb').length, dealt: round(dmg.reduce((t, d) => t + d.amount, 0), 1), killed: dmg.some((d) => d.killed) });
        }
        await h.call('destroy_thing', { id: pawn }).catch(() => {});
      }
      need(`${round_} hits on the ${target} pawn`, HE_SPREAD_HITS, per.length);
      const bomb = mean(per.map((x) => x.bomb));
      if (target === 'unarmoured') spreadParts &&= per.some((x) => x.bomb >= 2);
      else armourNotZero &&= per.some((x) => x.bomb >= 1);
      facts[key][target] = { hits: per.length, tries, bombEventsPerHit: bomb, spreadHits: per.filter((x) => x.bomb >= 2).length, killed: per.filter((x) => x.killed).length, perHit: per.map((x) => x.dealt) };
    }
  }
  return { checks: { spreadParts, armourNotZero }, facts };
}

// damage-buildings (phase 5 Task 12): five rounds launched 8 cells at a granite wall (hit points raised), BUILDING_HITS
// hits each: damage dealt to the wall per hit (every damage event on it). Band +-20%.
const BUILDING_ROUNDS = ['Fragment_Large', 'Bullet_20x102mmVulcan_AP', 'Bullet_20x139mm_APDS', 'Bullet_40x365mm_AP', 'Bullet_105mmL7A3_APFSDS'];
const BUILDING_HITS = sized(10);
async function damageBuildings(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const c = rangeCell(s.m, SPOT);
  const wallCell = add(c, 0, 8);
  await openLine(h, c, wallCell, 0);
  await startTelemetry(h, name);
  for (const round_ of BUILDING_ROUNDS) {
    const key = round_.replace(/^Bullet_/, '');
    const w = await h.call('spawn_thing', { defName: 'Wall', stuff: 'BlocksGranite', x: wallCell.x, z: wallCell.z, faction: 'player' });
    await h.call('set_member', { root: `thing:${w.id}`, path: 'HitPoints', value: 1000000 });
    const dealt = [];
    let tries = 0;
    while (dealt.length < BUILDING_HITS && tries < BUILDING_HITS * 3) {
      tries++;
      const dmg0 = (await damageLog(h)).length;
      const r = await launchOne(h, { def: round_, x: c.x, z: c.z, launcherId: s.pirate, targetId: w.id, height: 1.0, targetHeight: 1.0 });
      await settle(h, 5);
      const dmg = (await damageLog(h)).slice(dmg0).filter((d) => d.victim === w.id);
      if (r.impact?.other_id === w.id || dmg.length) dealt.push({ dealt: dmg.reduce((t, d) => t + d.amount, 0), defs: dmg.map((d) => d.def), before: dmg.reduce((t, d) => t + (Number.isFinite(d.before) ? d.before : 0), 0) });
    }
    await h.call('destroy_thing', { id: w.id }).catch(() => {});
    need(`${round_} hits on the wall`, BUILDING_HITS, dealt.length);
    values[key] = { perHit: mean(dealt.map((x) => x.dealt)) };
    facts[key] = { hits: dealt.length, tries, beforePerHit: mean(dealt.map((x) => x.before)), defs: [...new Set(dealt.flatMap((x) => x.defs))] };
  }
  return { values, facts };
}

// ref-explosion. A first shell, without walls, finds where the shells burst (a shell launched at a ground cell ends a
// little beyond or short of its centre, the same point every time: CE 155 mm 0.5 cells beyond, 76 mm 2.4); the walls
// then stand at their offsets from that point's cell, so their distances from the burst are the same in both modes.
const EXPLOSION_SHELLS = ['Bullet_155mmGCT_HE', 'Bullet_76mmOtomelaraC_HE'];
const WALL_OFFSETS = { d1: { x: 1, z: 0 }, d2: { x: -2, z: 0 }, d3: { x: 0, z: 3 }, d5: { x: 3, z: 4 } };
// Shells per number: 10 at full size, 3 in a gate run (the blast, Bomb, is the same every shell). The 76 mm's far wall
// (d5, 4.7 cells from the burst, beyond its blast) takes only stray fragment damage (with CE about 2.4 a shell, 0-8 per
// shell): over 3 shells its mean ranged 0-5.7 between runs (docs/TODO.md 111), over 10 the band's 5 is several standard
// errors away; it is parity (`all`), so only the full size compares it.
const EXPLOSION_SHELLS_PER_NUMBER = sized(10, 3);
async function refExplosion(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  for (const shell of EXPLOSION_SHELLS) {
    const key = shell.replace(/^Bullet_/, '');
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const aim = rangeCell(s.m, { x: -30, z: -40 });
    const from = add(aim, 0, -20);
    await openLine(h, from, add(aim, 0, 8), 0);
    await startTelemetry(h, `${name}-${key}-sighting`);
    const sight = await launchOne(h, { def: shell, x: from.x, z: from.z, launcherId: s.pirate, tx: aim.x, tz: aim.z, height: 1.0, targetHeight: 0 });
    need(`${shell}: the sighting shell ended`, 1, sight.end ? 1 : 0);
    if (!sight.end) { values[key] = null; continue; }
    await settle(h, 60);
    const burst = { x: Math.floor(sight.end.x), z: Math.floor(sight.end.z) };
    const walls = {};
    for (const [k, o] of Object.entries(WALL_OFFSETS)) {
      const c = { x: burst.x + o.x, z: burst.z + o.z };
      await openArea(h, c, 0);
      const w = await h.call('spawn_thing', { defName: 'Wall', stuff: 'BlocksGranite', x: c.x, z: c.z, faction: 'player' });
      await h.call('set_member', { root: `thing:${w.id}`, path: 'HitPoints', value: 1000000 });
      walls[k] = w.id;
    }
    await startTelemetry(h, `${name}-${key}`);
    const shells = EXPLOSION_SHELLS_PER_NUMBER;
    const ends = [];
    for (let i = 0; i < shells; i++) {
      const r = await launchOne(h, { def: shell, x: from.x, z: from.z, launcherId: s.pirate, tx: aim.x, tz: aim.z, height: 1.0, targetHeight: 0 });
      if (r.end) ends.push({ x: round(r.end.x, 2), z: round(r.end.z, 2), hit: r.impact?.other_id ?? null });
      await settle(h, 30);
    }
    need(`${shell}: shells that ended`, shells, ends.length);
    const dmg = await damageLog(h);
    values[key] = {};
    // Each wall's distance from each shell's burst point (its end), centre to centre.
    const wallDist = Object.fromEntries(Object.entries(WALL_OFFSETS).map(([k, o]) => [k, ends.map((e) => round(dist(e, { x: burst.x + o.x + 0.5, z: burst.z + o.z + 0.5 }), 2))]));
    facts[key] = { sighting: { x: round(sight.end.x, 2), z: round(sight.end.z, 2) }, aimCell: aim, ends, wallDist, defs: [...new Set(dmg.map((d) => d.def))] };
    for (const [k, id] of Object.entries(walls)) {
      const on = dmg.filter((d) => d.victim === id);
      values[key][k] = { bomb: round(on.filter((d) => /^Bomb/.test(d.def)).reduce((t, d) => t + d.amount, 0) / shells, 1), all: round(on.reduce((t, d) => t + d.amount, 0) / shells, 1) };
    }
    facts[key].reach = EXPLOSION_REACH[shell];
    facts[key].beyondReach = Object.keys(WALL_OFFSETS).filter((k) => wallDist[k].length && wallDist[k].every((d) => d > EXPLOSION_REACH[shell]));
  }
  return { values, facts, checks: explosionWallChecks(values, facts, mode) };
}

// explosion-walls (Task 13), as checks of ref-explosion: explosionWallsNothingBeyond (both modes: no Bomb damage on a
// wall farther from every burst than the shell's reach, its radius plus a cell's diagonal: the neighbouring cells both
// modes add, applyDamageToExplosionCellsNeighbors; the 76 mm's d5 wall) and explosionWalls30 (each wall's Bomb damage
// per shell within +-30% of CE's reference; a reference of 0 is held by the first check; without CE a number in
// FALLOFF_PENDING is left out, with its reason in facts).
const EXPLOSION_REACH = { Bullet_155mmGCT_HE: 5.5 + Math.SQRT2, Bullet_76mmOtomelaraC_HE: 2.5 + Math.SQRT2 };
// Numbers of ref-explosion that stay outside +-30% (and its band) of CE's without CE once every named cause of the
// difference is closed, for vanilla's falloff alone (question 6: the falloff is vanilla's, a straight line to 20% at the
// edge, where CE's curve gives full damage to 1.5 cells, the owner's choice): left out without CE, with this reason.
const FALLOFF_WHY = "vanilla's falloff (question 6, the owner's choice): a straight line from the centre to 20% at the radius; CE's curve keeps full damage to 1.5 cells, half at 2.5 (docs/TODO.md 120)";
const FALLOFF_PENDING = {
  '76mmOtomelaraC_HE.d1.bomb': FALLOFF_WHY,
  '76mmOtomelaraC_HE.d2.bomb': FALLOFF_WHY,
  '76mmOtomelaraC_HE.d3.bomb': FALLOFF_WHY,
};
function explosionWallChecks(values, facts, mode) {
  const ref = readReference().cases?.['ref-explosion']?.values ?? null;
  const beyond = [];
  const rows = [];
  for (const [shell, reach] of Object.entries(EXPLOSION_REACH)) {
    const key = shell.replace(/^Bullet_/, '');
    for (const k of facts[key]?.beyondReach ?? []) beyond.push({ key: `${key}.${k}.bomb`, bomb: values[key]?.[k]?.bomb ?? null, reach: round(reach, 2) });
    for (const k of Object.keys(WALL_OFFSETS)) {
      const id = `${key}.${k}.bomb`;
      const m = values[key]?.[k]?.bomb;
      const r = ref?.[key]?.[k]?.bomb;
      if (!ref || r === 0) continue;
      const pending = mode !== 'ce' && FALLOFF_PENDING[id];
      rows.push({ key: id, measured: m ?? null, reference: r, ratio: Number.isFinite(m) && r ? round(m / r, 3) : null, ok: pending ? null : Number.isFinite(m) && Math.abs(m - r) <= 0.3 * r, ...(pending ? { pending: FALLOFF_WHY } : {}) });
    }
  }
  facts.explosionWalls = { beyond, rows, reference: ref ? 'ref-explosion' : 'none yet (recording)' };
  return {
    explosionWallsNothingBeyond: beyond.length > 0 && beyond.every((b) => b.bomb === 0),
    explosionWalls30: rows.every((r) => r.ok !== false),
  };
}

// ------------------------------------------------------------------ explosions (Task 13; area explosions)

/** The explosion events of the open telemetry run (the harness's): {seq, tick, id, instigator, x, z, radius, damage, def, projectile, weapon, target, ap, shake, propagation, falloff, neighbours, cls}. */
async function explosionLog(h) {
  return (await allEvents(h, 'explosion')).map((e) => {
    const [def, ...kv] = String(e.detail ?? '').split('|');
    const f = Object.fromEntries(kv.map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]));
    return { seq: e.seq, tick: e.tick, id: e.id, instigator: e.other_id, x: e.x, z: e.z, radius: round(e.f1, 3), damage: e.f2, def, projectile: f.projectile, weapon: f.weapon, target: Number(f.target), ap: Number(f.ap), shake: Number(f.shake), propagation: Number(f.propagation), falloff: f.falloff === 'true', neighbours: f.neighbours === 'true', cls: f.class };
  });
}

// The overhead shells' XML speed is 0 (with CE their speed comes from the gun's charges), and launch_projectile launches
// at the def's speed: withShellSpeed sets `speed` (the XML's unit; in both modes the launch speed of the shell's high arc,
// cells per second) on each def for `fn` and puts the old value back, reading it back. The def is reached
// through a projectile of it spawned on `at` and destroyed at once (never ticked). That projectile's destroy event
// carries NaN, which the harness's telemetry cannot store: it loses the whole batch the event is in (docs/TODO.md 121), so
// no telemetry run is open while the speed is set or put back (withShellSpeed stops any open run first): `fn` starts its
// own run and reads its events before it returns. The gate runs every case of a mode in one game, so a speed left behind
// would change every later indirect shot: a value that does not read back throws (the script stops, loudly), as
// restoreRound does.
async function withShellSpeed(h, defs, speed, at, fn) {
  return withDefFields(h, defs.map((def) => ({ def, path: 'def.projectile.speed', value: speed })), at, fn);
}
// withDefFields: as withShellSpeed, for any field of a projectile def reached from one of its things (`path`, e.g.
// def.projectile.damageDef; a def-typed field takes a def name and reads back as one).
async function withDefFields(h, edits, at, fn) {
  // read_object shows a def as "<DefType>:<defName>"; set_member takes the def name.
  const norm = (v) => (typeof v === 'string' && /^[A-Za-z]*Def:/.test(v) ? v.slice(v.indexOf(':') + 1) : v && typeof v === 'object' && 'defName' in v ? v.defName : v);
  const setField = async (def, path, v) => {
    const t = await h.call('spawn_thing', { defName: def, x: at.x, z: at.z });
    try {
      const old = norm(await read(h, `thing:${t.id}`, path));
      await h.call('set_member', { root: `thing:${t.id}`, path, value: v });
      return { old, now: norm(await read(h, `thing:${t.id}`, path)) };
    } finally {
      await h.call('destroy_thing', { id: t.id }).catch(() => {});
    }
  };
  const done = [];
  try {
    await h.call('telemetry_stop').catch(() => {});
    for (const e of edits) done.push({ ...e, old: (await setField(e.def, e.path, e.value)).old });
    return await fn();
  } finally {
    await h.call('telemetry_stop').catch(() => {});
    for (const e of done.reverse()) {
      let now = null;
      try { now = (await setField(e.def, e.path, e.old)).now; } catch (err) { now = `error: ${err.message}`; }
      if (String(now) !== String(e.old)) throw new Error(`withDefFields: ${e.def}'s ${e.path} reads ${now} after the restore, not ${e.old}. The def keeps the case's value in this game: every later case is wrong.`);
    }
  }
}
const OVERHEAD_SPEED = 20;

/** Granite walls (player's, hit points raised) on `cells`; their ids. */
async function wallsAt(h, cells) {
  const ids = [];
  for (const c of cells) {
    const w = await h.call('spawn_thing', { defName: WALL, stuff: WALL_STUFF, x: c.x, z: c.z, faction: 'player' });
    await h.call('set_member', { root: `thing:${w.id}`, path: 'HitPoints', value: 1000000 });
    ids.push(w.id);
  }
  return ids;
}

// explosion-in-wall (plain, both modes): a wall line of 3 (hit points raised) 8 cells north of the launch cell, a held
// hostile on the cell directly behind its middle wall; IN_WALL_SHELLS shells of each kind at the middle wall: the
// direct Bullet_155mmGCT_HE (it bursts in the wall's cell, in both modes) and the overhead
// Bullet_127mmMark16_indirect_HE (it lands on the wall's cell; launched at OVERHEAD_SPEED, withShellSpeed): the wall takes
// the blast (Bomb damage on the walls), the man behind it none (no Bomb damage on him; the shell's explosion is judged
// from the side it came from: vanilla's `direction`). Fragment damage on him (they fly over the wall) is a fact.
const IN_WALL_SHELLS = sized(3);
const IN_WALL_KINDS = { direct: 'Bullet_155mmGCT_HE', overhead: 'Bullet_127mmMark16_indirect_HE' };
async function explosionInWall(h, { mode, name, need }) {
  const checks = {};
  const facts = {};
  for (const [kind, shell] of Object.entries(IN_WALL_KINDS)) {
    const s = await range(h, mode);
    await dropColonists(h, s.m, []);
    const c = rangeCell(s.m, SPOT);
    const mid = add(c, 0, 8);
    const behind = add(c, 0, 9);
    await openLine(h, c, add(c, 0, 11), 0);
    await openArea(h, mid, 1);
    const walls = await wallsAt(h, [add(mid, -1, 0), mid, add(mid, 1, 0)]);
    let man = await spawnHeld(h, behind);
    const men = [man];
    const ends = [];
    // The shells, then the run's events (read before withShellSpeed puts the speed back).
    const fly = async () => {
      await startTelemetry(h, `${name}-${kind}`);
      for (let i = 0; i < IN_WALL_SHELLS; i++) {
        const r = await launchOne(h, { def: shell, x: c.x, z: c.z, launcherId: s.pirate, targetId: walls[1], height: 1.0, targetHeight: 1.0 }, 900);
        if (r.end) ends.push({ type: r.end.type, hit: r.impact?.other_id ?? null, x: round(r.end.x, 2), z: round(r.end.z, 2) });
        await settle(h, 30);
        if ((await pawnState(h, man)) !== 'up') { await h.call('destroy_thing', { id: man }).catch(() => {}); man = await spawnHeld(h, behind); men.push(man); }
      }
      return { dmg: await damageLog(h), ex: await explosionLog(h) };
    };
    const log = kind === 'overhead' ? await withShellSpeed(h, [shell], OVERHEAD_SPEED, rangeCell(s.m, { x: 90, z: -90 }), fly) : await fly();
    need(`${shell}: shells that ended`, IN_WALL_SHELLS, ends.length);
    const dmg = log.dmg;
    const onWalls = dmg.filter((d) => walls.includes(d.victim));
    const onMen = dmg.filter((d) => men.includes(d.victim));
    const ex = log.ex.filter((e) => e.projectile === shell);
    checks[`${kind}WallTookBlast`] = onWalls.some((d) => /^Bomb/.test(d.def));
    checks[`${kind}NoBlastBehind`] = !onMen.some((d) => /^Bomb/.test(d.def));
    facts[kind] = {
      shell, ends, explosions: ex.map((e) => ({ x: e.x, z: e.z, radius: e.radius })),
      wallBomb: round(onWalls.filter((d) => /^Bomb/.test(d.def)).reduce((t, d) => t + d.amount, 0), 1),
      manDamageByDef: Object.fromEntries([...new Set(onMen.map((d) => d.def))].map((d) => [d, round(onMen.filter((x) => x.def === d).reduce((t, x) => t + x.amount, 0), 1)])),
      men: men.length,
    };
  }
  return { checks, facts };
}

// explosion-comp-order (plain, both modes; R-CE 4, the layout of docs/TODO.md 35): COMP_ORDER_SHELLS of
// Bullet_106mmM40_HEAT (an explosion of its own, radius 1.5, Bullet; an explosive comp, radius 1, Bomb) launched 8 cells at
// a granite wall: per shell two explosions, the projectile's first (radius 1.5, Bullet), then the comp's (radius 1, Bomb)
// (heatProjectileThenComp); then COMP_ORDER_SHELLS of Bullet_100mmBS3_APHE (a BulletCE with an explosive comp, radius 1,
// Bomb) at a held hostile (a fresh one each shell): per shell the hit (its Bullet damage event on the hostile) comes
// before one explosion, the comp's (apheHitThenOneExplosion). A shell's events are those from its launch to the next
// shell's launch.
const COMP_ORDER_SHELLS = sized(3);
async function explosionCompOrder(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  const t = add(c, 0, 8);
  await openLine(h, c, add(t, 0, 3), 0);
  const facts = {};
  const perShell = (launches, events, def) => launches.map((l, i) => events.filter((e) => e.seq > l.seq && (i + 1 >= launches.length || e.seq < launches[i + 1].seq)));
  // HEAT on a wall
  await startTelemetry(h, `${name}-heat`);
  const [wall] = await wallsAt(h, [t]);
  const heat = 'Bullet_106mmM40_HEAT';
  let ended = 0;
  for (let i = 0; i < COMP_ORDER_SHELLS; i++) {
    const r = await launchOne(h, { def: heat, x: c.x, z: c.z, launcherId: s.pirate, targetId: wall, height: 1.0, targetHeight: 1.0 });
    if (r.end) ended++;
    await settle(h, 20);
  }
  need(`${heat}: shells that ended`, COMP_ORDER_SHELLS, ended);
  let launches = (await allEvents(h, 'launch')).filter((e) => defOf(e) === heat);
  let ex = perShell(launches, (await explosionLog(h)).filter((e) => e.projectile === heat));
  facts.heat = ex.map((list) => list.map((e) => ({ seq: e.seq, tick: e.tick, def: e.def, radius: e.radius, damage: e.damage })));
  const heatOk = ex.length === COMP_ORDER_SHELLS && ex.every((list) => list.length === 2 && list[0].radius === 1.5 && list[0].def === 'Bullet' && list[1].radius === 1 && list[1].def === 'Bomb' && list[0].seq < list[1].seq);
  await h.call('destroy_thing', { id: wall }).catch(() => {});
  // APHE on a pawn
  await startTelemetry(h, `${name}-aphe`);
  const aphe = 'Bullet_100mmBS3_APHE';
  const men = [];
  ended = 0;
  for (let i = 0; i < COMP_ORDER_SHELLS; i++) {
    const man = await spawnHeld(h, t);
    men.push(man);
    const r = await launchOne(h, { def: aphe, x: c.x, z: c.z, launcherId: s.pirate, targetId: man, height: 0.65, targetHeight: 0.65 });
    if (r.impact?.other_id === man) ended++;
    await settle(h, 20);
    await h.call('destroy_thing', { id: man }).catch(() => {});
  }
  need(`${aphe}: shells that hit the hostile`, COMP_ORDER_SHELLS, ended);
  launches = (await allEvents(h, 'launch')).filter((e) => defOf(e) === aphe);
  const dmg = await damageLog(h);
  ex = perShell(launches, (await explosionLog(h)).filter((e) => e.projectile === aphe));
  const hits = perShell(launches, dmg.filter((d) => men.includes(d.victim) && d.def === 'Bullet'));
  facts.aphe = ex.map((list, i) => ({ hit: hits[i]?.[0] ? { seq: hits[i][0].seq, amount: hits[i][0].amount, killed: hits[i][0].killed } : null, explosions: list.map((e) => ({ seq: e.seq, def: e.def, radius: e.radius, damage: e.damage })) }));
  const apheOk = ex.length === COMP_ORDER_SHELLS && ex.every((list, i) => list.length === 1 && list[0].def === 'Bomb' && list[0].radius === 1 && hits[i]?.length > 0 && hits[i][0].seq < list[0].seq);
  return { checks: { heatProjectileThenComp: heatOk, apheHitThenOneExplosion: apheOk }, facts };
}

// explosion-killed-corpse (plain, without CE; Task 14 fix round 1: with CE no hit of these 8 trials killed the man, so
// the case could not show CE's side): a BulletCE with an explosive comp whose hit kills the
// pawn it struck leaves that pawn's corpse out of the comp's blast, as Combat Extended does (its explosion's ignored
// things). Bullet_100mmBS3_APHE (its hit's damageAmountBase raised to 5000 for the case, withDefFields; its comp's blast
// as it is) launched 8 cells at a held Drifter downed first (Damage Until Down), so that the hit mostly kills (1 trial in
// 6 killed with the round's own damage), KILLED_CORPSE_TRIALS trials: in every trial whose hit killed the man (at least one must) no Bomb damage event
// falls on a corpse (killedCorpseNotBlasted). Without CE the hit is dealt before the explosions (BulletCE.Impact), so the
// man is dead when the comp explodes (ProjectileCE.ExplodeOnImpact passes his corpse as ignored).
const KILLED_CORPSE_TRIALS = sized(8);
async function explosionKilledCorpse(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  const t = add(c, 0, 8);
  await openLine(h, c, add(t, 0, 3), 0);
  const aphe = 'Bullet_100mmBS3_APHE';
  const trials = [];
  await withDefFields(h, [{ def: aphe, path: 'def.projectile.damageAmountBase', value: 5000 }], c, async () => {
  for (let i = 0; i < KILLED_CORPSE_TRIALS; i++) {
    await startTelemetry(h, `${name}-${i}`);
    const man = await spawnHeld(h, t);
    await h.call('debug_action', { path: 'Actions\\T: Damage Until Down', pawnId: man }).catch(() => {});
    const r = await launchOne(h, { def: aphe, x: c.x, z: c.z, launcherId: s.pirate, targetId: man, height: 0.65, targetHeight: 0.3 });
    await settle(h, 30);
    const dmg = await damageLog(h);
    const kill = dmg.find((d) => d.victim === man && d.def === 'Bullet' && d.killed);
    const onCorpse = dmg.filter((d) => /^Corpse/.test(String(d.victimDef ?? '')));
    trials.push({ ended: !!r.end, killedByHit: !!kill, corpseEvents: onCorpse.map((d) => ({ def: d.def, amount: d.amount, victimDef: d.victimDef })), explosions: (await explosionLog(h)).filter((e) => e.projectile === aphe).length });
    await h.call('destroy_thing', { id: man }).catch(() => {});
    const corpses = (await h.call('query_things', { class: 'Corpse', limit: 50 })).things ?? [];
    for (const k of corpses) await h.call('destroy_thing', { id: k.id }).catch(() => {});
  }
  });
  const killed = trials.filter((x) => x.killedByHit);
  need('trials whose hit killed the man', 1, killed.length);
  need('shells that ended', KILLED_CORPSE_TRIALS, trials.filter((x) => x.ended).length);
  return {
    checks: { killedCorpseNotBlasted: killed.length > 0 && killed.every((x) => x.explosions >= 1 && !x.corpseEvents.some((d) => d.def === 'Bomb')) },
    facts: { shell: aphe, trials },
  };
}

// explosion-overhead-ap (compared with CE, band +-30%): OVERHEAD_AP_SHELLS Bullet_127mmMark16_indirect_APHE (an overhead
// BulletCE with an explosive comp, radius 1, Bomb 1082; launched at OVERHEAD_SPEED, withShellSpeed) at the middle of a
// 3x3 block of granite walls (hit points raised) 20 cells away: damage per shell on the middle wall, of the hit (Bullet)
// and of the blast (Bomb), and in all. Check, both modes: overheadWallDamaged (every shell's hit damaged the wall).
const OVERHEAD_AP = 'Bullet_127mmMark16_indirect_APHE';
const OVERHEAD_AP_SHELLS = sized(3);
async function explosionOverheadAp(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  const t = add(c, 0, 20);
  await openLine(h, c, add(t, 0, 3), 0);
  await openArea(h, t, 1);
  const cells = [];
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) cells.push(add(t, dx, dz));
  const walls = await wallsAt(h, cells);
  const mid = walls[4];
  const ends = [];
  const log = await withShellSpeed(h, [OVERHEAD_AP], OVERHEAD_SPEED, rangeCell(s.m, { x: 90, z: -90 }), async () => {
    await startTelemetry(h, name);
    for (let i = 0; i < OVERHEAD_AP_SHELLS; i++) {
      const r = await launchOne(h, { def: OVERHEAD_AP, x: c.x, z: c.z, launcherId: s.pirate, targetId: mid, height: 1.0, targetHeight: 1.0 }, 900);
      if (r.end) ends.push({ type: r.end.type, hit: r.impact?.other_id ?? null, x: round(r.end.x, 2), z: round(r.end.z, 2) });
      await settle(h, 20);
    }
    return { dmg: await damageLog(h), ex: await explosionLog(h) };
  });
  need(`${OVERHEAD_AP}: shells that ended`, OVERHEAD_AP_SHELLS, ends.length);
  const dmg = log.dmg;
  const on = dmg.filter((d) => d.victim === mid);
  const per = (re) => round(on.filter((d) => re.test(d.def)).reduce((x, d) => x + d.amount, 0) / OVERHEAD_AP_SHELLS, 1);
  const values = { midWall: { bullet: per(/^Bullet$/), bomb: per(/^Bomb/), all: per(/./) } };
  const hitsOnMid = on.filter((d) => d.def === 'Bullet').length;
  const others = dmg.filter((d) => walls.includes(d.victim) && d.victim !== mid);
  return {
    values,
    checks: { overheadWallDamaged: hitsOnMid >= OVERHEAD_AP_SHELLS },
    facts: { ends, hitsOnMid, explosions: log.ex.filter((e) => e.projectile === OVERHEAD_AP).map((e) => ({ x: e.x, z: e.z, radius: e.radius, def: e.def })), otherWallsPerShell: round(others.reduce((x, d) => x + d.amount, 0) / OVERHEAD_AP_SHELLS, 1) },
  };
}

// explosion-not-ours (plain, without CE: the counterpart of the kernel's wall rules, KernelExplosions): an explosion that is
// not AMC's keeps vanilla's damage to a wall. Vanilla's mortar shell Bullet_Shell_HighExplosive (a vanilla
// Projectile_Explosive) is made the 76 mm HE's twin for the case (withDefFields: damageAmountBase 132, explosionRadius 2.5,
// explosionDamageFalloff on, put back after) and both burst on the same ground cell, a granite wall (hit points raised) 1
// cell east of it; each shell's damage to the wall is read alone, once with both shells' damage type Bomb and once
// Bullet. Shells in the order vanilla, AMC, AMC, vanilla.
// Checked (mechanics only; no damage number is a verdict, AGENTS.md): every shell bursts on the same cell and damages the
// wall (<part>AllDamageTheWall); the vanilla shell deals the same before AMC's two and after them, within rounding
// (<part>VanillaSteady: a mark that leaked from AMC's explosion to the next would change the last one); AMC's two deal the
// same (<part>AmcSteady). How much more or less vanilla's deals than AMC's is the tuning's business (the wall and building
// factors of AMC_CombatTuning): it is in facts.<part>.ratios for a person to read.
const VANILLA_SHELL = 'Bullet_Shell_HighExplosive';
const TWIN_SHELL = 'Bullet_76mmOtomelaraC_HE';
async function explosionNotOurs(h, { mode, name, need }) {
  const checks = {};
  const facts = {};
  const same = (a, b) => a > 0 && b > 0 && Math.abs(a - b) <= Math.max(2, 0.05 * Math.max(a, b));
  for (const [part, damageDef] of [['bomb', 'Bomb'], ['bullet', 'Bullet']]) {
    const s = await range(h, mode);
    await dropColonists(h, s.m, []);
    const c = rangeCell(s.m, SPOT);
    const aim = add(c, 0, 20);
    await openLine(h, c, add(aim, 0, 3), 0);
    await openArea(h, aim, 2);
    const [wall] = await wallsAt(h, [add(aim, 1, 0)]);
    const at = rangeCell(s.m, { x: 90, z: -90 });
    const edits = [
      { def: VANILLA_SHELL, path: 'def.projectile.damageAmountBase', value: 132 },
      { def: VANILLA_SHELL, path: 'def.projectile.explosionRadius', value: 2.5 },
      { def: VANILLA_SHELL, path: 'def.projectile.explosionDamageFalloff', value: true },
      { def: VANILLA_SHELL, path: 'def.projectile.damageDef', value: damageDef },
      ...(damageDef === 'Bomb' ? [] : [{ def: TWIN_SHELL, path: 'def.projectile.damageDef', value: damageDef }]),
    ];
    const shells = await withDefFields(h, edits, at, async () => {
      await startTelemetry(h, `${name}-${part}`);
      const out = [];
      for (const def of [VANILLA_SHELL, TWIN_SHELL, TWIN_SHELL, VANILLA_SHELL]) {
        const dmg0 = (await damageLog(h)).length;
        const ex0 = (await explosionLog(h)).length;
        const r = await launchOne(h, { def, x: c.x, z: c.z, launcherId: s.pirate, tx: aim.x, tz: aim.z, height: 1.0, targetHeight: 0 }, 900);
        await settle(h, 20);
        const dmg = (await damageLog(h)).slice(dmg0).filter((d) => d.victim === wall && d.def === damageDef);
        const ex = (await explosionLog(h)).slice(ex0).filter((e) => e.projectile === def);
        out.push({ def, ended: !!r.end, wall: dmg.reduce((t, d) => t + d.amount, 0), events: dmg.length, burst: ex[0] ? { x: ex[0].x, z: ex[0].z, radius: ex[0].radius, damage: ex[0].damage, def: ex[0].def } : null });
      }
      return out;
    });
    need(`${part}: shells that ended`, 4, shells.filter((x) => x.ended).length);
    const [v1, a1, a2, v2] = shells;
    const ratios = [v1.wall / a1.wall, v2.wall / a2.wall].map((x) => round(x, 3));
    const sameBurst = shells.every((x) => x.burst && x.burst.x === shells[0].burst.x && x.burst.z === shells[0].burst.z && x.burst.def === damageDef);
    checks[`${part}AllDamageTheWall`] = sameBurst && shells.every((x) => x.wall > 0);
    checks[`${part}VanillaSteady`] = same(v1.wall, v2.wall);
    checks[`${part}AmcSteady`] = same(a1.wall, a2.wall);
    facts[part] = { shells, ratios, vanillaOverAmc: 'facts only: set by the tuning', sameBurst };
  }
  return { checks, facts };
}

// explosion-bullet-blast (compared with CE, band +-30%): Bullet_106mmM40_HEAT (its own explosion: radius 1.5, damage def
// Bullet, 248; then its comp's, Bomb) launched 8 cells at a granite wall (hit points raised), BULLET_BLAST_SHELLS shells:
// the wall's damage per shell from the shell's own Bullet-type explosion (the shell deals no hit damage of its own).
// Combat Extended gives vanilla's Bullet a building factor of 0.25 (Patches/Core/DamageDefs/Damages_BuildingModifiers.xml),
// which reaches explosions of that type too; the kernel's own carry the tuning's bulletBuildingDamageFactor. The comp's
// Bomb damage on the wall is a fact (its burst point differs between the modes: the kernel's is the cell before the wall).
const BULLET_BLAST_SHELLS = sized(3);
async function explosionBulletBlast(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  const t = add(c, 0, 8);
  await openLine(h, c, add(t, 0, 3), 0);
  const [wall] = await wallsAt(h, [t]);
  await startTelemetry(h, name);
  const heat = 'Bullet_106mmM40_HEAT';
  let ended = 0;
  for (let i = 0; i < BULLET_BLAST_SHELLS; i++) {
    const r = await launchOne(h, { def: heat, x: c.x, z: c.z, launcherId: s.pirate, targetId: wall, height: 1.0, targetHeight: 1.0 });
    if (r.end) ended++;
    await settle(h, 20);
  }
  need(`${heat}: shells that ended`, BULLET_BLAST_SHELLS, ended);
  const on = (await damageLog(h)).filter((d) => d.victim === wall);
  const per = (def) => round(on.filter((d) => d.def === def).reduce((x, d) => x + d.amount, 0) / BULLET_BLAST_SHELLS, 1);
  return {
    values: { wall: { bullet: per('Bullet') } },
    facts: { bombPerShell: per('Bomb'), events: on.length, explosions: (await explosionLog(h)).filter((e) => e.projectile === heat).map((e) => ({ x: e.x, z: e.z, def: e.def, radius: e.radius })) },
  };
}

// explosion-nuclear-shake (plain, both modes): Bullet_406mm2A3_indirect_Nuclear (screenShakeFactor 8) launched at a ground
// cell 30 cells away (at OVERHEAD_SPEED, withShellSpeed): its explosion (radius 50) carries screenShakeFactor 8, read from
// the explosion thing (the harness's explosion event). The other parameters read there are facts. AMC's nuclear
// detonation that follows (its four zones) is not waited for: the next case loads its range again.
const NUKE_SHELL = 'Bullet_406mm2A3_indirect_Nuclear';
async function explosionNuclearShake(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  const t = add(c, 0, 30);
  await openLine(h, c, t, 0);
  let r = null;
  const all = await withShellSpeed(h, [NUKE_SHELL], OVERHEAD_SPEED, rangeCell(s.m, { x: 90, z: -90 }), async () => {
    await startTelemetry(h, name);
    r = await launchOne(h, { def: NUKE_SHELL, x: c.x, z: c.z, launcherId: s.pirate, tx: t.x, tz: t.z, height: 1.0, targetHeight: 0 }, 900);
    await settle(h, 2);
    return explosionLog(h);
  });
  need(`${NUKE_SHELL}: the shell ended`, 1, r?.end ? 1 : 0);
  const ex = all.filter((e) => e.projectile === NUKE_SHELL);
  const big = ex.find((e) => e.radius >= 49) ?? null;
  return {
    checks: { nuclearShake8: big !== null && Math.abs(big.shake - 8) < 1e-3 },
    facts: { end: r?.end ? { type: r.end.type, x: round(r.end.x, 2), z: round(r.end.z, 2) } : null, explosions: ex },
  };
}

// ref-fragments. With CE the fragments of a shell come out over several rendered frames (frames); without CE every one
// of them is created in the tick of the burst, so the frames are waited for with CE only.
// A shell that threw no fragment, or whose fragments did not end, leaves its end-distance numbers missing (null), never 0:
// the case is then not measured (checks.measured) and cannot read "in band".
const FRAGMENT_SHELLS = ['Bullet_155mmGCT_HE', 'Bullet_203mmSKC34_HE', 'Bullet_88mmFLAK41_HE', 'Bullet_76mmOtomelaraC_HE', 'Bullet_20x139mm_HE'];
async function ceFrames(h, mode) { if (mode === 'ce') await frames(h); }
// Shells per kind at full size: 5, but 25 of the 20x139 HE (gate run: 3, and 10 of the 20x139 HE; the counts per shell
// are exact, the reach is parity), which throws 1 + 1 fragments: with 5 its farthest fragment was the
// largest of five Fragment_Large ends spread over 6-64 cells, which fell below half of CE's in about 1 run of 70 (seen
// in Task 14's concerns round: 24.4 against CE's 61.8; CE's own runs read 63.8, 61.8 and 39.9).
const FRAGMENT_SHELL_COUNT = { Bullet_20x139mm_HE: sized(25, 10) };
const FRAGMENT_SHELLS_EACH = sized(5, 3);
async function refFragments(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  for (const shell of FRAGMENT_SHELLS) {
    const key = shell.replace(/^Bullet_/, '');
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const burst = rangeCell(s.m, { x: 0, z: 30 });
    const from = add(burst, 0, -20);
    await openLine(h, from, burst, 0);
    await startTelemetry(h, `${name}-${key}`);
    const shells = FRAGMENT_SHELL_COUNT[shell] ?? FRAGMENT_SHELLS_EACH;
    const per = [];
    for (let i = 0; i < shells; i++) {
      const r = await launchOne(h, { def: shell, x: from.x, z: from.z, launcherId: s.pirate, tx: burst.x, tz: burst.z, height: 1.0, targetHeight: 0 });
      // Frames first (CE throws fragments over frames), so every fragment of this shell is out, then ticks for them to
      // land, then frames and ticks again.
      await ceFrames(h, mode);
      await settle(h, 300);
      await ceFrames(h, mode);
      await settle(h, 60);
      const at = r.end ? { x: r.end.x, z: r.end.z } : null;
      const launches = (await allEvents(h, 'launch')).filter((e) => e.id !== r.l.id && at && e.tick >= r.end.tick && dist(e, at) < 3 && !per.some((p) => p.ids.has(e.id)));
      const ids = new Set(launches.map((e) => e.id));
      const endsById = new Map([...(await allEvents(h, 'destroy')), ...(await allEvents(h, 'impact'))].map((e) => [e.id, e]));
      const d = launches.map((e) => (endsById.has(e.id) && at ? dist(endsById.get(e.id), at) : null));
      const counts = {};
      for (const e of launches) counts[defOf(e)] = (counts[defOf(e)] ?? 0) + 1;
      need(`${shell} ${i + 1}: the shell ended`, 1, r.end ? 1 : 0);
      need(`${shell} ${i + 1}: fragments that ended`, d.length, d.filter((x) => x !== null).length);
      per.push({ ids, counts, d });
    }
    const defs = [...new Set(per.flatMap((p) => Object.keys(p.counts)))];
    const ds = per.flatMap((p) => p.d).filter(Number.isFinite);
    const share = (lim) => (ds.length ? round(ds.filter((x) => x <= lim).length / ds.length, 3) : null);
    values[key] = { perShell: Object.fromEntries((defs.length ? defs : ['none']).map((d) => [d, round(per.reduce((t, p) => t + (p.counts[d] ?? 0), 0) / shells, 2)])), total: round(per.reduce((t, p) => t + p.d.length, 0) / shells, 2), endMedian: ds.length ? round(median(ds), 2) : null, endMax: ds.length ? round(Math.max(...ds), 2) : null, within1_5: share(1.5), within3: share(3) };
    facts[key] = { shells, unended: per.flatMap((p) => p.d).filter((x) => x === null).length };
  }
  const { fragmentsCounts, fragmentsReach } = fragmentChecks(values, facts);
  // fragmentsFlyOut (functional, no reference needed): every shell throws fragments, a downward spray (DOWNWARD_SPRAY)
  // keeps them in its burst cell (the farthest under 1 cell) and a flat spray throws them out of it (the farthest beyond
  // 3 cells: CE 21-125, every gate-sized sample of a working build tens of cells). It fails when no fragment is thrown
  // or a spray goes the wrong way.
  const flyOut = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Number.isFinite(v?.total) && v.total > 0 && Number.isFinite(v.endMax) && (DOWNWARD_SPRAY.has(k) ? v.endMax < 1 : v.endMax > 3)]));
  facts.fragmentsFlyOut = flyOut;
  return { values, facts, checks: { fragmentsCounts, fragmentsFlyOut: Object.values(flyOut).every(Boolean) }, parity: { fragmentsReach } };
}
// The shells of ref-fragments whose spray goes down into the burst cell (CE: every fragment ends within 0.99 cells).
const DOWNWARD_SPRAY = new Set(['155mmGCT_HE', '88mmFLAK41_HE']);

// The plan's Task 14 cases fragments-counts and fragments-reach, as checks of ref-fragments against its own CE numbers
// (both modes; not applicable, and passing, while recording or without a reference):
//   fragmentsCounts (functional: a def's count, exact): every fragment def's count per shell equals CE's exactly (the
//   five shells);
//   fragmentsReach (parity: where random fragments end): the share of fragments ending within 3 cells of the burst within +-0.15 of CE's, and the farthest
//   within x0.5-x1.5 of CE's farthest. A downward spray (its farthest with CE under 1 cell: every fragment in the burst
//   cell) is held to the same statement, the farthest under 1 cell: with CE such a fragment ends where its first tick of
//   flight took it (up to 0.98 cells, its speed for a tick), without CE in the burst cell itself (its ground distance from
//   a burst on the ground is 0), and no ratio of a cell's fraction says anything more.
function fragmentChecks(values, facts) {
  const stored = readReference().cases?.['ref-fragments']?.values ?? null;
  if (stored === null || RECORD) {
    facts.fragmentChecks = stored === null ? 'not applicable: no ref-fragments reference' : 'not applicable: recording';
    return { fragmentsCounts: true, fragmentsReach: true };
  }
  const rows = {};
  let counts = true;
  let reach = true;
  for (const [key, r] of Object.entries(stored)) {
    const v = values[key] ?? {};
    const defs = [...new Set([...Object.keys(r.perShell ?? {}), ...Object.keys(v.perShell ?? {})])];
    const countOk = defs.every((d) => (v.perShell?.[d] ?? 0) === (r.perShell?.[d] ?? 0));
    const w3 = Number.isFinite(v.within3) && Number.isFinite(r.within3) && Math.abs(v.within3 - r.within3) <= 0.15 + 1e-9;
    const inCell = Number.isFinite(r.endMax) && r.endMax < 1;
    const far = Number.isFinite(v.endMax) && Number.isFinite(r.endMax) && (inCell ? v.endMax < 1 : r.endMax > 0 && v.endMax / r.endMax >= 0.5 && v.endMax / r.endMax <= 1.5);
    counts &&= countOk;
    reach &&= w3 && far;
    rows[key] = { perShell: v.perShell ?? null, cePerShell: r.perShell ?? null, countsEqual: countOk, within3: v.within3 ?? null, ceWithin3: r.within3 ?? null, within3Ok: w3, endMax: v.endMax ?? null, ceEndMax: r.endMax ?? null, farthestRule: inCell ? 'under 1 cell (CE: all in the burst cell)' : 'x0.5-x1.5', farthestOk: far };
  }
  facts.fragmentChecks = rows;
  return { fragmentsCounts: counts, fragmentsReach: reach };
}

// ref-airburst. Fragments are counted in total, not per shell: with CE the shared spray throws them over several frames
// after the burst, while the next shells are already flying.
// It carries the plan's Task 14 case airburst-proximity as a check, both modes: airburstProximity (every shell at the
// hostile bursts, with no impact, within proximityRadius + 1 cells of its centre (the hostile is kept until every shell
// has ended: fireAndCollect keepTarget); the fragments are 20 Airburst_Fragment and 20 Fragment_Small a shell, the
// shell's spec, exactly; on open ground every shell is a dud: no fragment, no damage to either wall).
const AIRBURST_DIRECT = 'Bullet_76mmOtomelaraC_Airburst';
async function airburstExtension(h, def) {
  const d = (await h.call('def_dump', { defName: def, type: 'ThingDef', depth: 4 })).tree;
  const ext = listOf(d?.modExtensions).find((e) => /AirburstExtension$/.test(String(e?.$class ?? '')));
  const comp = listOf(d?.comps).find((c) => /CompProperties_AirburstFragments$/.test(String(c?.$class ?? '')));
  const spec = {};
  for (const f of listOf(comp?.fragments)) spec[String(f.thingDef ?? '').split(':').pop()] = Number(f.count ?? 1);
  return { proximityRadius: Number(ext?.proximityRadius ?? NaN), burstAltitude: Number(ext?.burstAltitude ?? NaN), armingTicks: Number(ext?.armingTicks ?? NaN), type: String(ext?.type ?? ''), spec };
}
async function refAirburst(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  const ext = await airburstExtension(h, AIRBURST_DIRECT);
  const proximity = { radius: ext.proximityRadius, spec: ext.spec };
  {
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const at = rangeCell(s.m, SPOT);
    const cell = add(at, 0, 40);
    const turret = await placeTurret(h, s, OTO, { at, lines: [cell], ammo: 'Ammo_76mmOtomelaraC_Airburst' });
    const r = await fireAndCollect(h, { turret, target: { cell, pawn: true }, shots: AIRBURST_SHOTS, shotGap: 60, name: `${name}-hostile`, flightLimit: 600, keepTarget: true });
    needShots(need, 'at a hostile', r);
    await ceFrames(h, mode);
    await h.tick(600);
    await ceFrames(h, mode);
    const shotIds = new Set(r.shots.map((x) => x.id));
    const ends = r.shots.map((x) => x.end).filter(Boolean);
    const frags = (await allEvents(h, 'launch')).filter((e) => !shotIds.has(e.id) && ends.some((p) => dist(e, p) < 6));
    const target = { x: cell.x + 0.5, z: cell.z + 0.5 };
    const byDef = {};
    for (const f of frags) byDef[defOf(f)] = (byDef[defOf(f)] ?? 0) + 1;
    const burstDistances = r.shots.map((x) => (x.end ? round(dist(x.end, target), 2) : null));
    values.hostile = { fragmentsPerShell: round(frags.length / Math.max(1, r.shots.length), 2), burstDistance: round(median(burstDistances), 3) };
    facts.hostile = { shots: r.shots.length, impacts: r.shots.filter((x) => x.impact).length, burstAhead: mean(r.shots.map((x) => (x.end ? -x.along : null))), burstDistances, fragmentsByDef: Object.fromEntries(Object.entries(byDef).map(([k, v]) => [k, round(v / Math.max(1, r.shots.length), 2)])) };
    // The hostile stays until every shell has ended (fireAndCollect keepTarget: the turret is removed instead), so every
    // shell has something to burst for (before fix round 1 the hostile was removed with the last shot out, and with CE
    // that shell once flew on to the map's edge).
    const bursts = r.shots.filter((x, i) => !!x.end && !x.impact && burstDistances[i] !== null && burstDistances[i] <= proximity.radius + 1 + 1e-9).length;
    proximity.hostile = {
      shots: r.shots.length,
      burstWithinRadiusPlus1: bursts,
      everyShellBursts: r.shots.length > 0 && bursts === r.shots.length,
      fragmentsExact: bursts > 0 && Object.keys(proximity.spec).length > 0 && Object.entries(proximity.spec).every(([d, n]) => (byDef[d] ?? 0) === n * bursts) && Object.keys(byDef).every((d) => d in proximity.spec),
    };
  }
  {
    // Open ground, no hostile pawn anywhere near: launched at a ground cell (the flat solution to the ground), walls
    // (hit points raised) a cell east and west of it. A dud throws no fragment and damages neither wall.
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const cell = rangeCell(s.m, { x: -30, z: 0 });
    const from = add(cell, 0, -25);
    await openLine(h, from, cell, 0);
    const walls = [];
    for (const dx of [1, -1]) {
      const w = await h.call('spawn_thing', { defName: 'Wall', stuff: 'BlocksGranite', x: cell.x + dx, z: cell.z, faction: 'player' });
      await h.call('set_member', { root: `thing:${w.id}`, path: 'HitPoints', value: 1000000 });
      walls.push(w.id);
    }
    await startTelemetry(h, `${name}-ground`);
    const shells = 3;
    const ends = [];
    for (let i = 0; i < shells; i++) {
      const r = await launchOne(h, { def: AIRBURST_DIRECT, x: from.x, z: from.z, launcherId: s.pirate, tx: cell.x, tz: cell.z, height: 1.0, targetHeight: 0 });
      if (r.end) ends.push({ x: round(r.end.x, 2), z: round(r.end.z, 2), impact: !!r.impact });
      await ceFrames(h, mode);
      await settle(h, 300);
    }
    const frags = (await allEvents(h, 'launch')).filter((e) => /Fragment/.test(defOf(e)));
    const dmg = (await damageLog(h)).filter((d) => walls.includes(d.victim));
    // A dud is a shell that ended and did nothing: every shell must have ended for "nothing" to mean anything.
    need('on open ground: shells that ended', shells, ends.length);
    need('on open ground: shells that impacted', shells, ends.filter((e) => e.impact).length);
    values.ground = { fragmentsPerShell: round(frags.length / shells, 2), dud: frags.length === 0 && dmg.length === 0 };
    facts.ground = { ends, wallDamageEvents: dmg.length };
    proximity.groundDud = values.ground.dud && ends.length === shells && ends.every((e) => e.impact);
  }
  facts.airburstProximity = proximity;
  const p = proximity.hostile;
  return { values, facts, checks: { airburstProximity: p.everyShellBursts && p.fragmentsExact && proximity.groundDud } };
}

// ------------------------------------------------------------------ fragments and airburst (Task 14; area fragments)

// The fragments of a shell: the launch events (not the shell's own) on or after its end tick within `near` cells of its
// end point, by def, each with its end (impact or destroy event) and what it hit.
async function fragmentsOf(h, end, shellId, near = 3, taken = new Set()) {
  if (!end) return [];
  const launches = (await allEvents(h, 'launch')).filter((e) => e.id !== shellId && e.tick >= end.tick && dist(e, end) < near && !taken.has(e.id));
  const impacts = new Map((await allEvents(h, 'impact')).map((e) => [e.id, e]));
  const destroys = new Map((await allEvents(h, 'destroy')).map((e) => [e.id, e]));
  return launches.map((e) => {
    taken.add(e.id);
    const imp = impacts.get(e.id) ?? null;
    const fin = imp ?? destroys.get(e.id) ?? null;
    return { id: e.id, def: defOf(e), from: { x: e.x, z: e.z }, end: fin ? { x: fin.x, z: fin.z } : null, hit: imp && imp.other_id >= 0 ? imp.other_id : null };
  });
}
// A fragment's damage events: the damage defs AMC's fragments deal (Fragment, the airburst fragment's own).
const isFragmentDamage = (d) => /Fragment/.test(d.def);

// fragments-hurt (both modes; compared with CE, band +-3): a held Drifter on a cell, a ring of 12 held Drifters 4 cells
// from it (at 15 + 30k degrees, so that none stands on the line of fire), HURT_SHELL (its blast off: its
// damageAmountBase set to 0 for the case, withDefFields) launched 20 cells from the south at the middle one,
// HURT_SHELLS shells, fresh pawns for each: the ring pawns hit by at least one fragment, per shell.
// The first arrangement (Task 14) used Bullet_155mmGCT_HE: its spray points down (-90~-10 degrees) and from a burst at a
// man's height ends within 3.9 cells (CE) or 2.7 (without CE), so the ring at 4 cells read 0 in both modes and tested
// nothing (the concerns round's ruling). The 76 mm HE's flat spray (0~10 degrees, 12 + 1 fragments) reaches the ring but
// gave CE 1.85, 1.3 and 2.0 pawns a shell over three runs of 20 shells: within +-3 of 0, so the band could fail upward
// only. Now the shell is the 203 mm SKC/34 HE, a flat spray (0~10 degrees) of 40 + 6 fragments, so CE's count lies well
// inside 0-12 and the comparison can fail either way.
const HURT_SHELLS = sized(20, 10);
const HURT_SHELL = 'Bullet_203mmSKC34_HE';
// The shell of fragments-kill-target's wall part (a downward spray: every fragment strikes the wall it burst on).
const WALL_KILL_SHELL = 'Bullet_155mmGCT_HE';
async function fragmentsHurt(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const c = rangeCell(s.m, { x: 0, z: 30 });
  const from = add(c, 0, -20);
  await openArea(h, c, 5);
  await openLine(h, from, c, 0);
  const per = [];
  await withDefFields(h, [{ def: HURT_SHELL, path: 'def.projectile.damageAmountBase', value: 0 }], from, async () => {
    for (let i = 0; i < HURT_SHELLS; i++) {
      await startTelemetry(h, `${name}-${i}`);
      const centre = await spawnHeld(h, c);
      const ring = [];
      for (let k = 0; k < 12; k++) {
        const a = ((15 + 30 * k) * Math.PI) / 180;
        ring.push(await spawnHeld(h, { x: Math.round(c.x + 4 * Math.sin(a)), z: Math.round(c.z + 4 * Math.cos(a)) }));
      }
      const r = await launchOne(h, { def: HURT_SHELL, x: from.x, z: from.z, launcherId: s.pirate, targetId: centre, height: 1.0, targetHeight: 0.65 });
      await ceFrames(h, mode);
      await settle(h, 120);
      await ceFrames(h, mode);
      await settle(h, 30);
      const frags = await fragmentsOf(h, r.end, r.l.id);
      const dmg = (await damageLog(h)).filter(isFragmentDamage);
      const ringHit = new Set(dmg.filter((d) => ring.includes(d.victim)).map((d) => d.victim));
      need(`shell ${i + 1}: ended`, 1, r.end ? 1 : 0);
      need(`shell ${i + 1}: fragments that ended`, frags.length, frags.filter((f) => f.end).length);
      per.push({ ringHit: ringHit.size, onCentre: r.impact ? r.impact.other_id === centre : false, fragments: frags.length, ringFragmentEvents: dmg.filter((d) => ring.includes(d.victim)).length, centreFragmentEvents: dmg.filter((d) => d.victim === centre).length, farthest: round(Math.max(0, ...frags.filter((f) => f.end).map((f) => dist(f.end, r.end))), 2) });
      for (const id of [centre, ...ring]) await h.call('destroy_thing', { id }).catch(() => {});
    }
  });
  const hits = per.map((p) => p.ringHit);
  // Functional (every run): every shell throws fragments (fragmentsThrown) and they hurt the ring (ringHurt: at least one
  // ring pawn hit by a fragment over the shells; CE about 5.5 a shell). The count per shell is parity (CE's number, band
  // +-3 in the table).
  return {
    values: { ringHitPerShell: mean(hits) },
    facts: { shell: HURT_SHELL, ringHitPerShellList: hits, ringHitSd: stats(hits).sd, shells: per },
    checks: { fragmentsThrown: per.length > 0 && per.every((p) => p.fragments > 0), ringHurt: hits.some((x) => x > 0) },
  };
}

// fragments-wall (plain, both modes; the dispatch's item 3): a shell that strikes a wall bursts in the wall's own cell, and
// its fragments come out on the side it came from. A line of 9 granite walls (hit points raised) 10 cells north of the
// launch cell; Bullet_155mmGCT_HE (a downward spray) and Bullet_76mmOtomelaraC_HE (a flat one), WALL_SHELLS each, launched
// at the middle wall's cell. Check fragmentsShooterSide: no fragment ends beyond the wall line on a path through it (its
// line from where it was launched to where it ended crosses the wall line within the walls). Facts: the share that hit a
// wall, ended on the ground, or hit something else, and where they were launched from.
const WALL_SHELLS = sized(3);
async function fragmentsWall(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const c = rangeCell(s.m, { x: 20, z: 0 });
  const from = add(c, 0, -10);
  await openArea(h, c, 4);
  await openLine(h, from, c, 0);
  const walls = await wallsAt(h, [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((dx) => add(c, dx, 0)));
  const facts = {};
  let through = 0;
  for (const shell of ['Bullet_155mmGCT_HE', 'Bullet_76mmOtomelaraC_HE']) {
    await startTelemetry(h, `${name}-${shell}`);
    const all = [];
    const taken = new Set();
    for (let i = 0; i < WALL_SHELLS; i++) {
      const r = await launchOne(h, { def: shell, x: from.x, z: from.z, launcherId: s.pirate, tx: c.x, tz: c.z, height: 1.0, targetHeight: 0.5 });
      await ceFrames(h, mode);
      await settle(h, 300);
      await ceFrames(h, mode);
      await settle(h, 30);
      need(`${shell} ${i + 1}: ended`, 1, r.end ? 1 : 0);
      need(`${shell} ${i + 1}: struck a wall`, 1, r.impact && walls.includes(r.impact.other_id) ? 1 : 0);
      const frags = await fragmentsOf(h, r.end, r.l.id, 3, taken);
      need(`${shell} ${i + 1}: fragments that ended`, frags.length, frags.filter((f) => f.end).length);
      need(`${shell} ${i + 1}: fragments`, 1, frags.length);
      all.push(...frags.map((f) => ({ ...f, shellEnd: r.end ? { x: round(r.end.x, 2), z: round(r.end.z, 2) } : null })));
    }
    // Through the wall: ends beyond the wall line's far face (z >= c.z + 1) on a line from its launch point that meets
    // the wall line (z = c.z) within the walls' cells (x in [c.x - 4, c.x + 5)).
    const isThrough = (f) => {
      if (!f.end || f.end.z < c.z + 1) return false;
      const dz = f.end.z - f.from.z;
      if (Math.abs(dz) < 1e-6) return false;
      const t = (c.z - f.from.z) / dz;
      const x = f.from.x + (f.end.x - f.from.x) * Math.max(0, Math.min(1, t));
      return x >= c.x - 4 && x < c.x + 5;
    };
    const n = Math.max(1, all.length);
    const k = all.filter(isThrough).length;
    through += k;
    facts[shell] = {
      fragments: all.length,
      wallShare: round(all.filter((f) => walls.includes(f.hit)).length / n, 3),
      groundShare: round(all.filter((f) => f.end && f.hit === null).length / n, 3),
      otherShare: round(all.filter((f) => f.hit !== null && !walls.includes(f.hit)).length / n, 3),
      through: k,
      launchedFrom: [...new Set(all.map((f) => `${round(f.from.x, 2)},${round(f.from.z, 2)}`))].slice(0, 6),
      shellEnds: [...new Set(all.map((f) => JSON.stringify(f.shellEnd)))],
      launchZRange: all.length ? [round(Math.min(...all.map((f) => f.from.z)), 3), round(Math.max(...all.map((f) => f.from.z)), 3)] : null,
      wallZ: c.z,
    };
  }
  return { checks: { fragmentsShooterSide: through === 0 }, facts };
}

// fragments-performance (plain, both modes; the check without CE only): ten Bullet_152mm2A65_HE launched in one tick at
// ten ground cells 30 cells north (3 cells apart), so that all ten land in the same tick: that tick's wall time (the
// harness's own stopwatch around the tick, `tick`'s elapsedMs, telemetry on) is under 250 ms, every shell lands on it,
// and every fragment of the ten is created on it (CE spreads its fragments over rendered frames: the time is a fact
// there). The tick before it is timed too (facts.tickBeforeMs).
const PERF_SHELL = 'Bullet_152mm2A65_HE';
async function fragmentsPerformance(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const base = rangeCell(s.m, { x: -40, z: 30 });
  const cells = Array.from({ length: 10 }, (_, k) => add(base, 3 * k - 13, 0));
  for (const c of cells) await openLine(h, add(c, 0, -30), c, 0);
  const spec = listOf((await h.call('def_dump', { defName: PERF_SHELL, type: 'ThingDef', depth: 4 })).tree?.comps).find((c) => /CompProperties_Fragments$/.test(String(c?.$class ?? '')));
  // A ThingDefCountClass list: {thingDef, count} items (def_dump), or a def name to count map.
  const fragList = spec?.fragments ?? {};
  const perShell = (Array.isArray(fragList) ? fragList.map((x) => Number(x?.count ?? 0)) : Object.values(fragList).map((v) => (typeof v === 'object' ? Number(v?.count ?? 0) : Number(v)))).reduce((t, v) => t + v, 0);
  await startTelemetry(h, name);
  const shells = [];
  for (const c of cells) shells.push(await h.call('launch_projectile', { def: PERF_SHELL, x: c.x, z: c.z - 30, launcherId: s.pirate, tx: c.x, tz: c.z, height: 1.0, targetHeight: 0 }));
  const launchTick = (await h.call('status')).ticksGame;
  // The tick they land on: the first tick at which one of them has ended. Found by ticking one at a time.
  let tickBefore = null;
  let landing = null;
  for (let t = 0; t < 600 && !landing; t++) {
    const r = await h.call('tick', { n: 1 });
    const ended = [];
    for (const l of shells) { const e = await endsOf(h, l.id); if (e.impact || e.destroy) ended.push(l.id); }
    if (ended.length) landing = { tick: r.ticksGame, elapsedMs: r.elapsedMs, ended: ended.length };
    else tickBefore = r.elapsedMs;
  }
  await ceFrames(h, mode);
  await settle(h, 300);
  await ceFrames(h, mode);
  const launches = (await allEvents(h, 'launch')).filter((e) => !shells.some((l) => l.id === e.id) && /Fragment/.test(defOf(e)));
  const onLanding = landing ? launches.filter((e) => e.tick === landing.tick).length : 0;
  need('shells that landed', 10, landing ? landing.ended : 0);
  const checks = { allLandSameTick: !!landing && landing.ended === 10 };
  if (mode !== 'ce') {
    checks.tickUnder250ms = !!landing && landing.elapsedMs < 250;
    checks.fragmentsInThatTick = !!landing && perShell > 0 && onLanding === 10 * perShell;
  }
  return { checks, facts: { shell: PERF_SHELL, launchTick, landing, tickBeforeMs: tickBefore, fragmentsPerShell: perShell, fragmentsOnLandingTick: onLanding, fragmentsInAll: launches.length, telemetry: true } };
}

// airburst-altitude (plain, both modes): Bullet_76mmOtomelaraC_indirect_Airburst (altitude fuse) fired from its turret,
// Turret_76mmOtomelaraC_indirect_Base, manned, with Ammo_76mmOtomelaraC_Airburst, at a ground cell ALTITUDE_DISTANCE
// cells north: one burst of ALTITUDE_SHELLS shells (fireMany: the turret is removed after them), nine held Drifters in a
// 5-cell disc round the cell (on it and 8 at 3 cells): every shell bursts (ends without an impact), the bursts throw the
// shell's spec's fragments exactly, ALTITUDE_SHELLS times (35 Airburst_Fragment + 20 Fragment_Small each), and pawns in
// the disc are hit by fragments. Without CE also burstAtDestination: each burst within 1 cell of where its flight was to
// come down (its `destination`, read in flight: the altitude fuse bursts over its landing point); with CE it bursts on
// the way down at 15 cells high, short of it (a fact: burstDistance). Until phase 5 Task 15 the case launched the shell
// with launch_projectile at OVERHEAD_SPEED (withShellSpeed): without CE an overhead shell flew at its XML speed, 0, and
// arrived unarmed, a dud (docs/TODO.md 123, closed by Task 15: the charge is its speed now). Without CE also
// burstMoteDrawnAsTheBaseGameDrawsIt: the burst's flash mote, AMC's stand-in, which draws the base game's flash texture,
// has the shader of the base game's own ExplosionFlash fleck (it showed as a dark square without it).
const ALTITUDE_SHELL = 'Bullet_76mmOtomelaraC_indirect_Airburst';
const ALTITUDE_SHELLS = sized(3);
const ALTITUDE_DISTANCE = 30;
const OTO_INDIRECT = 'Turret_76mmOtomelaraC_indirect_Base';
async function altitudeSetup(h, mode) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const c = rangeCell(s.m, { x: 30, z: 0 });
  const from = add(c, 0, -25);
  await openArea(h, c, 5);
  await openLine(h, from, c, 0);
  return { s, c, from };
}
// The airburst's flash mote and the base-game fleck that draws the same texture: {texPath, shader, baseGameTexPath,
// baseGameShader, sameTexture}.
async function burstMoteShader(h) {
  const g = async (args) => (await h.call('def_dump', { depth: 3, ...args }).catch(() => null))?.tree?.graphicData ?? null;
  const mote = await g({ defName: 'Mote_BigExplode' });
  const base = await g({ defName: 'ExplosionFlash', type: 'FleckDef' });
  return { texPath: mote?.texPath ?? null, shader: mote?.shaderType ?? null, baseGameTexPath: base?.texPath ?? null, baseGameShader: base?.shaderType ?? null, sameTexture: !!mote?.texPath && mote.texPath === base?.texPath };
}
async function airburstAltitude(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const c = rangeCell(s.m, { x: 30, z: 0 });
  const at = add(c, 0, -ALTITUDE_DISTANCE);
  await openArea(h, c, 5);
  const ext = await airburstExtension(h, ALTITUDE_SHELL);
  const pawns = [await spawnHeld(h, c)];
  for (let k = 0; k < 8; k++) {
    const a = (45 * k * Math.PI) / 180;
    pawns.push(await spawnHeld(h, { x: Math.round(c.x + 3 * Math.sin(a)), z: Math.round(c.z + 3 * Math.cos(a)) }));
  }
  const turret = await placeTurret(h, s, OTO_INDIRECT, { at, ammo: 'Ammo_76mmOtomelaraC_Airburst', heading: 0, lines: [] });
  const dest = new Map();
  const since = { seq: 0 };
  const onChunk = async (hh) => {
    const fresh = await allEvents(hh, 'launch', since.seq);
    if (fresh.length) since.seq = fresh[fresh.length - 1].seq;
    for (const e of fresh) {
      if (defOf(e) !== ALTITUDE_SHELL || dest.has(e.id)) continue;
      const x = Number(await read(hh, `thing:${e.id}`, 'destination.x').catch(() => NaN));
      const z = Number(await read(hh, `thing:${e.id}`, 'destination.z').catch(() => NaN));
      dest.set(e.id, { x, z });
    }
  };
  const { results } = await fireMany(h, [{ turret, cell: c, shots: ALTITUDE_SHELLS }], { name, limit: 6000, onChunk });
  const r = results[0];
  needShots(need, 'shells', r);
  await ceFrames(h, mode);
  await settle(h, 120);
  await ceFrames(h, mode);
  await settle(h, 30);
  const ended = r.shots.filter((x) => x.end);
  const first = ended.length ? ended.reduce((m, x) => (x.tick + x.flightTicks < m.tick + m.flightTicks ? x : m)) : null;
  const shellIds = new Set(r.shots.map((x) => x.id));
  const frags = first ? (await fragmentsOf(h, { x: c.x + 0.5, z: c.z + 0.5, tick: first.tick + first.flightTicks }, -1, 25)).filter((f) => !shellIds.has(f.id)) : [];
  const byDef = {};
  for (const f of frags) byDef[f.def] = (byDef[f.def] ?? 0) + 1;
  need('fragments that ended', frags.length, frags.filter((f) => f.end).length);
  const dmg = (await damageLog(h)).filter(isFragmentDamage);
  const hit = new Set(dmg.filter((d) => pawns.includes(d.victim)).map((d) => d.victim));
  const per = r.shots.map((x) => {
    const d = dest.get(x.id) ?? null;
    return { burst: !!x.end && !x.impact, burstPoint: x.end, flightTicks: x.flightTicks, destination: d, fromDestination: x.end && d && Number.isFinite(d.x) ? round(Math.hypot(x.end.x - d.x, x.end.z - d.z), 2) : null, burstDistance: x.end ? round(dist(x.end, { x: c.x + 0.5, z: c.z + 0.5 }), 2) : null };
  });
  const exact = Object.keys(ext.spec).length > 0 && Object.entries(ext.spec).every(([d, n]) => (byDef[d] ?? 0) === n * ALTITUDE_SHELLS) && Object.keys(byDef).every((d) => d in ext.spec);
  const checks = {
    everyShellBursts: per.length === ALTITUDE_SHELLS && per.every((p) => p.burst),
    fragmentsExact: exact,
    discPawnsHit: hit.size >= 1,
  };
  if (mode !== 'ce') checks.burstAtDestination = per.length > 0 && per.every((p) => p.fromDestination !== null && p.fromDestination <= 1);
  // The burst's flash (Mote_BigExplode; without CE AMC's stand-in, which draws a base-game texture): drawn with the
  // shader the base game draws that texture with. With another shader the texture's black shows as a dark square.
  const burstMote = await burstMoteShader(h);
  if (mode !== 'ce') checks.burstMoteDrawnAsTheBaseGameDrawsIt = burstMote.sameTexture ? burstMote.shader !== null && burstMote.shader === burstMote.baseGameShader : burstMote.shader !== null;
  for (const id of pawns) await h.call('destroy_thing', { id }).catch(() => {});
  return { checks, facts: { shell: ALTITUDE_SHELL, turret: OTO_INDIRECT, distance: ALTITUDE_DISTANCE, extension: ext, byDef, pawnsHit: hit.size, fragmentDamageEvents: dmg.length, burstMote, shells: per } };
}

// airburst-save-load (plain, without CE: with CE a shell saved mid-flight is destroyed on its first tick after the load,
// docs/TODO.md 110): airburst-altitude's shell and set-up (no pawns), the game saved between arming (armingTicks) and the
// burst; it flies on and bursts (the unsaved twin), then the save is loaded and it flies on again: it bursts once (one
// end, no impact), on the same tick and place as its twin (within 2 ticks, 0.5 cells), with the same fragments.
async function airburstSaveLoad(h, { mode, name, need }) {
  const { s, c, from } = await altitudeSetup(h, mode);
  const ext = await airburstExtension(h, ALTITUDE_SHELL);
  return withShellSpeed(h, [ALTITUDE_SHELL], OVERHEAD_SPEED, from, async () => {
    await startTelemetry(h, `${name}-unsaved`);
    const l = await h.call('launch_projectile', { def: ALTITUDE_SHELL, x: from.x, z: from.z, launcherId: s.pirate, tx: c.x, tz: c.z, height: 1.0, targetHeight: 0 });
    const saveAfter = ext.armingTicks + 20;
    await h.tick(saveAfter);
    const before = await endsOf(h, l.id);
    const save = `amc_airburst_save_${Date.now()}`;
    await h.call('save_game', { name: save });
    const savedAt = (await h.call('status')).ticksGame;
    const runTo = async () => {
      let end = null;
      for (let t = 0; t < 600 && !end; t++) {
        await h.tick(1);
        const e = await endsOf(h, l.id);
        if (e.impact || e.destroy) end = e;
      }
      await settle(h, 5);
      const ends = [...(await allEvents(h, 'impact')), ...(await allEvents(h, 'destroy'))].filter((e) => e.id === l.id);
      const x = end ? end.impact ?? end.destroy : null;
      const frags = await fragmentsOf(h, x, l.id, 25);
      const byDef = {};
      for (const f of frags) byDef[f.def] = (byDef[f.def] ?? 0) + 1;
      return { tick: x?.tick ?? null, x: x ? round(x.x, 3) : null, z: x ? round(x.z, 3) : null, impact: !!end?.impact, endEvents: ends.length, byDef, fragments: frags.length };
    };
    const unsaved = await runTo();
    await h.call('load_save', { name: save });
    await waitPlaying(h, { intervalMs: 25 });
    const loadedAt = (await h.call('status')).ticksGame;
    await startTelemetry(h, `${name}-loaded`);
    const loaded = await runTo();
    need('unsaved shell ended', 1, unsaved.tick !== null ? 1 : 0);
    need('loaded shell ended', 1, loaded.tick !== null ? 1 : 0);
    const spec = Object.values(ext.spec).reduce((t, v) => t + v, 0);
    // Then a spray saved in flight (Task 14 fix round 1): a second shell, launched by a held Pirate standing 4 cells
    // beyond the target cell, in the spray's path; the game is saved in the tick of the burst, its fragments not yet
    // moved, and loaded at once. Each fragment's canTargetSelf (false: the airburst spray spares its launcher) reads the
    // same before the save and after the load, and no fragment hits the launcher after the load.
    const launcher = await spawnHeld(h, add(c, 0, 4));
    await startTelemetry(h, `${name}-spray`);
    const l2 = await h.call('launch_projectile', { def: ALTITUDE_SHELL, x: from.x, z: from.z, launcherId: launcher, tx: c.x, tz: c.z, height: 1.0, targetHeight: 0 });
    let burst = null;
    for (let t = 0; t < 600 && !burst; t++) {
      await h.tick(1);
      const e = await endsOf(h, l2.id);
      burst = e.impact ?? e.destroy ?? null;
    }
    const sprayIds = burst ? (await fragmentsOf(h, burst, l2.id, 25)).map((f) => f.id) : [];
    const flags = async () => {
      const out = {};
      for (const id of sprayIds) out[id] = await read(h, `thing:${id}`, 'canTargetSelf').catch(() => 'gone');
      return out;
    };
    const flagsBefore = await flags();
    const save2 = `amc_airburst_spray_${Date.now()}`;
    await h.call('save_game', { name: save2 });
    await h.call('load_save', { name: save2 });
    await waitPlaying(h, { intervalMs: 25 });
    const flagsAfter = await flags();
    await startTelemetry(h, `${name}-spray-loaded`);
    await h.tick(60);
    // A fragment's own hit (its impact event on the launcher). Its fragment damage events also count the airburst
    // fragment's silent blast on landing (AMC's damageRadius, 2 cells: an explosion, which spares no launcher, in both
    // modes): a fact.
    const sprayIdSet = new Set(sprayIds);
    const onLauncher = (await allEvents(h, 'impact')).filter((e) => sprayIdSet.has(e.id) && e.other_id === launcher).length;
    const blastOnLauncher = (await damageLog(h)).filter((d) => d.victim === launcher && isFragmentDamage(d)).length;
    need('spray shell burst', 1, burst && !(await endsOf(h, l2.id)).impact ? 1 : 0);
    need('spray fragments read', 1, sprayIds.length);
    const spray = { fragments: sprayIds.length, flagsBefore: [...new Set(Object.values(flagsBefore))], flagsAfter: [...new Set(Object.values(flagsAfter))], changed: sprayIds.filter((id) => flagsBefore[id] !== flagsAfter[id]).length, fragmentHitsOnLauncherAfterLoad: onLauncher, fragmentDamageEventsOnLauncherAfterLoad: blastOnLauncher };
    return {
      checks: {
        sprayFlagKept: sprayIds.length > 0 && spray.changed === 0 && sprayIds.every((id) => flagsBefore[id] === false),
        sprayNoHitOnLauncher: onLauncher === 0,
        notBurstAtSave: !before.impact && !before.destroy,
        loadedAtSaveTick: loadedAt === savedAt,
        burstsOnce: !unsaved.impact && !loaded.impact && unsaved.endEvents === 1 && loaded.endEvents === 1,
        sameTickAndPlace: unsaved.tick !== null && loaded.tick !== null && Math.abs(unsaved.tick - loaded.tick) <= 2 && Math.hypot(unsaved.x - loaded.x, unsaved.z - loaded.z) <= 0.5,
        sameFragments: spec > 0 && unsaved.fragments === spec && loaded.fragments === spec && JSON.stringify(unsaved.byDef) === JSON.stringify(loaded.byDef),
      },
      facts: { savedAt, loadedAt, saveAfter, unsaved, loaded, spec: ext.spec, spray },
    };
  });
}

// fragments-kill-target (plain, without CE; the dispatch's item 6, docs/TODO.md 35): a shell whose fragments kill or
// destroy what it hit is harmless to the rest of its impact. Bullet_106mmM40_HEAT (its own explosion, its explosive comp's
// and fragments: CE's error layout) launched by a colonist at the ground cell of a downed held Drifter (Damage Until Down),
// KILL_TRIALS trials: each shell ends, both of its explosions happen (two explosion events) and its fragments are thrown,
// no error. Facts: the trials where a fragment killed the pawn (with CE such a kill inside the impact throws in CE's
// suppression code).
const KILL_SHELL = 'Bullet_106mmM40_HEAT';
const KILL_TRIALS = sized(6);
async function fragmentsKillTarget(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const c = rangeCell(s.m, { x: -20, z: 40 });
  const from = add(c, 0, -15);
  await openArea(h, c, 3);
  await openLine(h, from, c, 0);
  const trials = [];
  for (let i = 0; i < KILL_TRIALS; i++) {
    await startTelemetry(h, `${name}-${i}`);
    const pawn = await spawnHeld(h, c);
    await h.call('debug_action', { path: 'Actions\\T: Damage Until Down', pawnId: pawn }).catch(() => {});
    // Launched by the range's Shooting-10 colonist (the player's): a hit with no launcher (and a cell, not a thing, as its
    // target) leaves a combat log entry vanilla's grammar cannot word ("Grammar unresolvable", as for vanilla's own
    // bullet), and a launcher of the pawn's own faction would never hit it in its cell (vanilla's arrival spares a
    // friendly pawn within 5 cells of where the shot came from).
    const r = await launchOne(h, { def: KILL_SHELL, x: from.x, z: from.z, launcherId: s.gunner, tx: c.x, tz: c.z });
    await settle(h, 60);
    const ex = (await explosionLog(h)).filter((e) => e.tick >= (r.end?.tick ?? 0) - 1);
    const frags = await fragmentsOf(h, r.end, r.l.id);
    const dmg = (await damageLog(h)).filter((d) => d.victim === pawn);
    const killer = dmg.find((d) => d.killed);
    const t = await h.thing(r.l.id).catch(() => null);
    need(`trial ${i + 1}: shell ended`, 1, r.end ? 1 : 0);
    trials.push({ ended: !!r.end, shellGone: !t || t.destroyed === true || t.spawned === false, explosions: ex.length, fragments: frags.length, killedBy: killer ? killer.def : null, killedByFragment: !!killer && isFragmentDamage(killer) });
    await h.call('destroy_thing', { id: pawn }).catch(() => {});
    const corpses = (await h.call('query_things', { class: 'Corpse', limit: 50 })).things ?? [];
    for (const k of corpses) await h.call('destroy_thing', { id: k.id }).catch(() => {});
  }
  // The blast kills the downed pawn before any fragment does (each explosion's cells take damage on later ticks, and so
  // do the fragments): a thing the shell struck is also destroyed by its fragments alone. Bullet_155mmGCT_HE, its blast
  // off (damageAmountBase 0), at a granite wall of WEAK_WALL_HP hit points: every fragment of a shell that bursts on a wall
  // strikes that wall (fragments-wall), and they destroy it.
  const wallCell = add(c, 0, 4);
  const wallFrom = add(wallCell, 0, -12);
  await openLine(h, wallFrom, wallCell, 0);
  const walls = [];
  await withDefFields(h, [{ def: WALL_KILL_SHELL, path: 'def.projectile.damageAmountBase', value: 0 }], wallFrom, async () => {
    for (let i = 0; i < WEAK_WALL_TRIALS; i++) {
      await startTelemetry(h, `${name}-wall-${i}`);
      const w = await h.call('spawn_thing', { defName: WALL, stuff: WALL_STUFF, x: wallCell.x, z: wallCell.z, faction: 'player' });
      await h.call('set_member', { root: `thing:${w.id}`, path: 'HitPoints', value: WEAK_WALL_HP });
      // Launched by the range's Pirate: a hit with no launcher logs vanilla's "Grammar unresolvable" for its combat log
      // entry (seen once here with none; vanilla's own bullet makes the same entry).
      const r = await launchOne(h, { def: WALL_KILL_SHELL, x: wallFrom.x, z: wallFrom.z, launcherId: s.pirate, tx: wallCell.x, tz: wallCell.z });
      await settle(h, 30);
      const frags = await fragmentsOf(h, r.end, r.l.id);
      const dmg = (await damageLog(h)).filter((d) => d.victim === w.id);
      const t = await h.thing(w.id).catch(() => null);
      const shell = await h.thing(r.l.id).catch(() => null);
      need(`wall trial ${i + 1}: shell ended`, 1, r.end ? 1 : 0);
      walls.push({ struck: !!r.impact && r.impact.other_id === w.id, shellGone: !shell || shell.destroyed === true || shell.spawned === false, fragments: frags.length, fragmentEvents: dmg.filter(isFragmentDamage).length, otherEvents: dmg.filter((d) => !isFragmentDamage(d)).length, wallGone: !t || t.destroyed === true || t.spawned === false });
      if (t && t.spawned !== false) await h.call('destroy_thing', { id: w.id }).catch(() => {});
    }
  });
  return {
    checks: {
      impactComplete: trials.length > 0 && trials.every((t) => t.ended && t.shellGone && t.explosions >= 2 && t.fragments > 0),
      fragmentsDestroyStruckWall: walls.length > 0 && walls.every((w) => w.struck && w.shellGone && w.fragments > 0 && w.fragmentEvents > 0 && w.wallGone),
    },
    facts: { shell: KILL_SHELL, trials, killedByFragment: trials.filter((t) => t.killedByFragment).length, wallShell: WALL_KILL_SHELL, wallHitPoints: WEAK_WALL_HP, walls },
  };
}
const WEAK_WALL_HP = 20;
const WEAK_WALL_TRIALS = sized(3);

// ------------------------------------------------------------------ the guided round (Task 16; area guided)
const GUIDED = 'Bullet_76mmOtomelaraC_Guided';
const GUIDED_INDIRECT = 'Bullet_76mmOtomelaraC_indirect_Guided';
const GUIDED_AMMO = 'Ammo_76mmOtomelaraC_Guided';

// A hostile walking to and fro between `ends` (ordered Goto, turned at each end), replaced on ends[0] when it is downed,
// dead or gone (engage: a new one, the turret ordered onto it when `turret` is manned). Returns the walker's controls.
function walker(h, ends, turret) {
  // w.turret: the turret ordered onto each new walker (null once it is removed).
  const w = { pawn: null, pawns: [], leg: 0, moving: 0, samples: 0, turret };
  w.walk = async () => {
    w.leg = 1 - w.leg;
    await h.call('order_job', { pawnId: w.pawn, jobDef: 'Goto', targetX: ends[w.leg].x, targetZ: ends[w.leg].z }).catch(() => {});
  };
  w.engage = async () => {
    const p = await h.call('spawn_pawn', { kindDef: TARGET_KIND, faction: 'Pirate', x: ends[0].x, z: ends[0].z, nearest: false });
    w.pawn = p.id;
    w.pawns.push(w.pawn);
    w.leg = 0;
    await w.walk();
    if (w.turret) await h.call('turret_order_attack', { id: w.turret.id, targetId: w.pawn });
  };
  // After a chunk of ticks: replaced when not up; turned at an end or when it stopped walking.
  w.check = async () => {
    const st = await pawnState(h, w.pawn);
    if (st !== 'up') { await h.call('destroy_thing', { id: w.pawn }).catch(() => {}); await w.engage(); return; }
    const t = await h.thing(w.pawn);
    w.samples++;
    if (t?.pawn?.curJob && /Goto/.test(String(t.pawn.curJob))) w.moving++;
    if (t && dist(t, ends[w.leg]) < 1.5) await w.walk();
    else if (!/Goto/.test(String(t?.pawn?.curJob ?? ''))) await w.walk();
  };
  return w;
}

// ref-guided: GUIDED_SHOTS guided rounds from the manned OTO 76 mm at a hostile walking to and fro across the line 60
// cells north: the share that hit it. Its own loop keeps the field as the shared one does (wild animals removed every
// WILDLIFE_EVERY ticks: one once attacked a gunner in a long case, docs/TODO.md 114). Without CE it also fires the round's
// unguided twin the same way (the same def with its homingAcceleration set to 0 for the run, put back and read back:
// withDefFields): check unguidedTwinLower, the guided share at least 0.25 above the twin's (the brief's "at least 5 fewer
// of 20" at 100 rounds).
async function guidedWalkerRun(h, mode, name, need, label) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const at = rangeCell(s.m, SPOT);
  const cell = add(at, 0, 60);
  const ends = [add(cell, 5, 0), add(cell, -5, 0)];
  for (const e of ends) await openLine(h, at, e, 2);
  const turret = await placeTurret(h, s, OTO, { at, lines: [cell], ammo: GUIDED_AMMO });
  await startTelemetry(h, `${name}-${label}`);
  const w = walker(h, ends, turret);
  await w.engage();
  let ticked = 0;
  const wildlifeRemoved = [];
  const mine = (e) => (e.other_id === turret.id || e.other_id === turret.gunner) && w.pawns.includes(e.target_id) && !isFragmentLaunch(e);
  for (;;) {
    await h.tick(CHUNK);
    ticked += CHUNK;
    const shots = (await allEvents(h, 'launch')).filter(mine);
    if (shots.length >= GUIDED_SHOTS) break;
    if (ticked > 200000) break; // short of shots: counted below (a failure, not a setup error)
    await refill(h, turret, 3);
    if (ticked % WILDLIFE_EVERY === 0) wildlifeRemoved.push(...await removeWildlife(h));
    await w.check();
  }
  await h.call('turret_order_attack', { id: turret.id, clear: true }).catch(() => {});
  if (w.pawn !== null) await h.call('destroy_thing', { id: w.pawn }).catch(() => {});
  await h.tick(300);
  const launches = (await allEvents(h, 'launch')).filter(mine).slice(0, GUIDED_SHOTS);
  const impacts = new Map([...(await allEvents(h, 'destroy')), ...(await allEvents(h, 'impact'))].map((e) => [e.id, e]));
  const dmg = await damageLog(h);
  need(`${label}: guided shots launched`, GUIDED_SHOTS, launches.length);
  need(`${label}: guided shots ended`, GUIDED_SHOTS, launches.filter((l) => impacts.has(l.id)).length);
  const hits = launches.map((l) => {
    const end = impacts.get(l.id);
    if (!end) return false;
    if (end.type === 'impact' && w.pawns.includes(end.other_id)) return true;
    return dmg.some((d) => w.pawns.includes(d.victim) && Math.abs(d.tick - end.tick) <= 1);
  });
  const share = round(hits.filter(Boolean).length / Math.max(1, launches.length), 3);
  return { share, m: s.m, facts: { shots: launches.length, direct: launches.filter((l) => impacts.get(l.id)?.type === 'impact' && w.pawns.includes(impacts.get(l.id)?.other_id)).length, targets: w.pawns.length, movingShare: round(w.moving / Math.max(1, w.samples), 2), ticks: ticked, wildlifeRemoved } };
}
const TWIN_GAP = 0.25;
async function refGuided(h, { mode, name, need }) {
  const guided = await guidedWalkerRun(h, mode, name, need, 'guided');
  const values = { hitShare: guided.share };
  const facts = { ...guided.facts };
  const checks = {};
  if (mode !== 'ce') {
    const at = rangeCell(guided.m, { x: 90, z: -90 });
    const twin = await withDefFields(h, [{ def: GUIDED, path: 'def.projectile.homingAcceleration', value: 0 }], at, () => guidedWalkerRun(h, mode, name, need, 'unguided'));
    facts.unguidedTwin = { hitShare: twin.share, ...twin.facts };
    checks.unguidedTwinLower = Number.isFinite(guided.share) && Number.isFinite(twin.share) && guided.share - twin.share >= TWIN_GAP - 1e-9;
  }
  // guidedHitsWalker (functional, both modes): the guided round hits the walker in at least GUIDED_MIN_SHARE of its shots
  // (CE 0.86-0.96; a round that does not steer 0.04-0.14). The share against CE's is parity.
  checks.guidedHitsWalker = Number.isFinite(guided.share) && guided.share >= GUIDED_MIN_SHARE;
  return { values, facts, checks };
}
const GUIDED_MIN_SHARE = 0.5;

// guided-first-tick (plain, both modes; the plan's question 8): FIRST_TICK_ROUNDS guided rounds (launch_projectile, the
// range's Pirate launcher, so no round suppresses its target with CE) each from its own column at a ground cell 20 cells
// north and 5 east of the column's held hostile, whose launch is then made the round's intended target (set_member
// intendedTarget, before any tick): its 1-second guidance delay would let it fly 168 cells before steering, so it can
// meet the hostile 20 cells away only if it steers from its first tick. Check steersFromFirstTick: every round hits the
// hostile (an impact on him, or damage to him within a tick of the round's end). With CE the round is launched at the
// hostile's centre height (0.9), toward which it steers.
const FIRST_TICK_ROUNDS = sized(5);
async function guidedFirstTick(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  await startTelemetry(h, name);
  const rounds = [];
  for (let i = 0; i < FIRST_TICK_ROUNDS; i++) {
    const from = add(c, i * 12, 0);
    const pawnCell = add(from, 0, 20);
    const aim = add(from, 5, 20);
    await openLine(h, from, aim, 0);
    await openLine(h, from, pawnCell, 0);
    const pawn = await spawnHeld(h, pawnCell);
    const l = await h.call('launch_projectile', { def: GUIDED, x: from.x, z: from.z, launcherId: s.pirate, tx: aim.x, tz: aim.z, height: 1.1, targetHeight: 0.9 });
    await h.call('set_member', { root: `thing:${l.id}`, path: 'intendedTarget', value: `thing:${pawn}` });
    const r = await flyOne(h, l, 300);
    await ceFrames(h, mode);
    const dmg = (await damageLog(h)).filter((d) => d.victim === pawn);
    const end = r.end;
    const hit = !!end && ((r.impact && r.impact.other_id === pawn) || dmg.some((d) => Math.abs(d.tick - end.tick) <= 1));
    rounds.push({ id: l.id, end: end ? { x: round(end.x, 2), z: round(end.z, 2), type: end.type, hit: end.other_id, tick: end.tick - (await h.call('events', { type: 'launch', id: l.id })).events[0]?.tick } : null, fromPawn: end ? round(dist(end, { x: pawnCell.x + 0.5, z: pawnCell.z + 0.5 }), 2) : null, fromAim: end ? round(dist(end, { x: aim.x + 0.5, z: aim.z + 0.5 }), 2) : null, hit });
    await h.call('destroy_thing', { id: pawn }).catch(() => {});
  }
  need('rounds that ended', FIRST_TICK_ROUNDS, rounds.filter((r) => r.end).length);
  return { checks: { steersFromFirstTick: rounds.length === FIRST_TICK_ROUNDS && rounds.every((r) => r.hit) }, facts: { rounds, hits: rounds.filter((r) => r.hit).length } };
}

// guided-retarget (plain, both modes): the manned OTO 76 mm fires one guided round at a held hostile 40 cells north (the
// turret removed on that launch, so it fires no other); 5 ticks into the round's flight the hostile is destroyed. With a
// second held hostile 10 cells east of him: the round ends within 2 cells of the second (checks retargetsSecond, every
// trial; RETARGET_SECOND cells, which tells a search around the first's last place from one around the round); with none: it ends within RETARGET_NEAR cells of the first's cell (checks landsNearLast). RETARGET_TRIALS
// trials of each, each from its own turret on its own column; the round deals no damage (harmless: damage 0, so a hit on
// the second does not decide anything by a wound).
const RETARGET_TRIALS = sized(3);
const RETARGET_NEAR = 3;
// 15 cells, not 10 (fix round 1): with the second 10 cells from the first a round searching around its own position (the
// brief's wording) would find him too, a few ticks later, and still end within 2 cells; at 15 only a search around the
// first's last place (Combat Extended's) turns onto him in time (a throwaway build searching around the round ended 33
// cells off him in 3 of 3, fix round 1).
const RETARGET_SECOND = 15;
async function guidedRetarget(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  // An idle turret would take the range's held Pirate.
  await h.call('destroy_thing', { id: s.pirate });
  const c = rangeCell(s.m, SPOT);
  return withDefFields(h, [{ def: GUIDED, path: 'def.projectile.damageAmountBase', value: 0 }], rangeCell(s.m, { x: 90, z: -90 }), async () => {
  const trials = [];
  await startTelemetry(h, name);
  for (const second of [true, false]) {
    for (let i = 0; i < RETARGET_TRIALS; i++) {
      const at = add(c, (second ? 0 : 3) * 24 + i * 24, 0);
      const firstCell = add(at, 0, 40);
      const secondCell = add(firstCell, RETARGET_SECOND, 0);
      const turret = await placeTurret(h, s, OTO, { at, lines: [firstCell, ...(second ? [secondCell] : [])], ammo: GUIDED_AMMO });
      const first = await spawnHeld(h, firstCell);
      const other = second ? await spawnHeld(h, secondCell) : null;
      await h.call('turret_order_attack', { id: turret.id, targetId: first });
      const r = await h.call('tick_sample', { maxTicks: 3000, until: { event: 'launch' } });
      const l = (await allEvents(h, 'launch')).find((e) => (e.other_id === turret.id || e.other_id === turret.gunner) && e.target_id === first && !isFragmentLaunch(e));
      await h.call('destroy_thing', { id: turret.id }).catch(() => {});
      if (!l) { trials.push({ second, launched: false, ticked: r.ticked }); continue; }
      await h.tick(5);
      const firstPos = await h.thing(first);
      await h.call('destroy_thing', { id: first });
      const f = await flyOne(h, { id: l.id }, 300);
      await ceFrames(h, mode);
      const end = f.end;
      const fromSecond = end && second ? round(dist(end, { x: secondCell.x + 0.5, z: secondCell.z + 0.5 }), 2) : null;
      const fromFirst = end ? round(dist(end, { x: firstPos.x + 0.5, z: firstPos.z + 0.5 }), 2) : null;
      trials.push({ second, launched: true, end: end ? { x: round(end.x, 2), z: round(end.z, 2), type: end.type, hit: end.other_id } : null, onSecond: !!end && end.other_id === other, fromSecond, fromFirst });
      if (other !== null) await h.call('destroy_thing', { id: other }).catch(() => {});
    }
  }
  need('rounds launched', 2 * RETARGET_TRIALS, trials.filter((t) => t.launched).length);
  need('rounds ended', 2 * RETARGET_TRIALS, trials.filter((t) => t.end).length);
  const withSecond = trials.filter((t) => t.second);
  const without = trials.filter((t) => !t.second);
  return {
    checks: {
      retargetsSecond: withSecond.length === RETARGET_TRIALS && withSecond.every((t) => t.fromSecond !== null && t.fromSecond <= 2),
      landsNearLast: without.length === RETARGET_TRIALS && without.every((t) => t.fromFirst !== null && t.fromFirst <= RETARGET_NEAR),
    },
    facts: { trials },
  };
  });
}

// guided-indirect (plain, both modes): Turret_76mmOtomelaraC_indirect_Base, manned, with the guided round, at a hostile
// walking to and fro across the line 150 cells north (between cells 5 east and 5 west), INDIRECT_GUIDED_SHELLS shells:
// each shell's end against the walker's cell at that tick (read every tick: tick_sample); check landsOnWalker: at least
// INDIRECT_GUIDED_MIN of them within 2 cells of it (the brief's 14 of 20). The walker, killed or downed, is replaced (the
// shells in flight at him then take the new one, within the round's retarget radius).
const INDIRECT_GUIDED_SHELLS = sized(20);
const INDIRECT_GUIDED_MIN = Math.ceil(INDIRECT_GUIDED_SHELLS * 0.7);
async function guidedIndirect(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  await h.call('destroy_thing', { id: s.pirate });
  const at = rangeCell(s.m, SPOT);
  const cell = add(at, 0, 150);
  const ends = [add(cell, 5, 0), add(cell, -5, 0)];
  for (const e of ends) await openArea(h, e, 1);
  const turret = await placeTurret(h, s, OTO_INDIRECT, { at, ammo: GUIDED_AMMO });
  await startTelemetry(h, name);
  const w = walker(h, ends, turret);
  await w.engage();
  const track = []; // {tick, pawn, x, z}
  const mine = (e) => (e.other_id === turret.id || e.other_id === turret.gunner) && w.pawns.includes(e.target_id) && !isFragmentLaunch(e);
  let ticked = 0;
  let launches = [];
  let stopped = null;
  for (;;) {
    const r = await h.call('tick_sample', { maxTicks: CHUNK, read: [{ as: 'p', root: `thing:${w.pawn}`, path: 'Position' }] });
    ticked += r.ticked;
    for (const row of r.rows) if (row.p) track.push({ tick: row.tick, pawn: w.pawn, x: Number(row.p.x), z: Number(row.p.z) });
    launches = (await allEvents(h, 'launch')).filter(mine);
    if (stopped === null && launches.length >= INDIRECT_GUIDED_SHELLS) {
      stopped = ticked;
      await h.call('destroy_thing', { id: turret.id }).catch(() => {});
      w.turret = null;
    }
    if (stopped !== null) {
      const ends = new Set([...(await allEvents(h, 'impact')), ...(await allEvents(h, 'destroy'))].map((e) => e.id));
      if (launches.slice(0, INDIRECT_GUIDED_SHELLS).every((l) => ends.has(l.id)) || ticked - stopped > 3000) break;
    } else {
      if (ticked > 60000) break;
      await refill(h, turret, 3);
      if (ticked % WILDLIFE_EVERY === 0) await removeWildlife(h);
    }
    await w.check();
  }
  if (w.pawn !== null) await h.call('destroy_thing', { id: w.pawn }).catch(() => {});
  launches = launches.slice(0, INDIRECT_GUIDED_SHELLS);
  const endsBy = new Map([...(await allEvents(h, 'destroy')), ...(await allEvents(h, 'impact'))].map((e) => [e.id, e]));
  // The walker's cell at a tick: the last sample at or before it.
  const cellAt = (tick) => { let v = null; for (const p of track) { if (p.tick > tick) break; v = p; } return v; };
  const shells = launches.map((l) => {
    const e = endsBy.get(l.id);
    const p = e ? cellAt(e.tick) : null;
    return { id: l.id, flight: e ? e.tick - l.tick : null, end: e ? { x: round(e.x, 2), z: round(e.z, 2), type: e.type } : null, walker: p, off: e && p ? round(Math.hypot(e.x - (p.x + 0.5), e.z - (p.z + 0.5)), 2) : null };
  });
  need('guided shells launched', INDIRECT_GUIDED_SHELLS, launches.length);
  need('guided shells ended', INDIRECT_GUIDED_SHELLS, shells.filter((x) => x.end).length);
  const within = shells.filter((x) => x.off !== null && x.off <= 2).length;
  return { checks: { landsOnWalker: within >= INDIRECT_GUIDED_MIN }, facts: { within, of: shells.length, need: INDIRECT_GUIDED_MIN, shells, targets: w.pawns.length, ticks: ticked } };
}

// guided-ground-cell (plain, both modes; fix round 1): the guided round ordered onto a ground cell steers at the cell
// (as Combat Extended's does: a fixed point; steering takes out the shot's error). Overhead: the manned
// Turret_76mmOtomelaraC_indirect_Base with the guided round ordered onto a ground cell 150 cells north,
// GROUND_OVERHEAD_SHELLS shells: overheadOnCell, every shell ends within GROUND_OVERHEAD_NEAR cells of the cell's centre.
// Direct: the manned OTO 76 mm ordered onto a ground cell 60 cells north, GROUND_DIRECT_SHOTS shots: directOnCell, every
// shot ends within GROUND_DIRECT_NEAR of it. Each is fired again as its unguided twin (the def's homingAcceleration 0 for
// the run, withDefFields): facts. Without CE the overhead guided shell lands on the cell's centre (overheadOnCentre, within
// GROUND_CENTRE) and its twin with its own error (overheadTwinOffCentre: beyond GROUND_CENTRE). The reviewer expected
// the twin several cells off; with this gun and gunner its range error at 150 cells is under a cell (the OTO's verb range
// 14000 makes CE's distance shift tiny), so the direct half is the one where the twin is far off: without CE an unguided
// round at a ground cell that passes a little high flies on (the 2.5D rule), 37.5 cells beyond the cell in 6 of 10. The bounds are CE's measured ends with a margin
// (2026-12-07, recorded before the kernel steered at a cell): the overhead shells 0.08-0.51 cells from the cell's centre,
// the direct rounds 1.02 beyond it (CE's flat solution meets the ground there), so 1.5 for both. CE's twins are facts
// only: with its homing at 0 CE's guided worker still leaves the lerped arc for a ballistic one once its guidance would
// come on, and its overhead twin lands about 30 cells short, its direct twin about 13 (not the range error).
const GROUND_OVERHEAD_SHELLS = sized(6);
const GROUND_DIRECT_SHOTS = sized(10);
const GROUND_OVERHEAD_NEAR = 1.5;
const GROUND_DIRECT_NEAR = 1.5;
const GROUND_CENTRE = 0.1;
async function guidedGroundRun(h, mode, name, def, turretDef, distance, shots, twin) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  await h.call('destroy_thing', { id: s.pirate });
  const at = rangeCell(s.m, SPOT);
  const cell = add(at, 0, distance);
  await openArea(h, cell, 1);
  const indirect = /indirect/.test(turretDef);
  const turret = await placeTurret(h, s, turretDef, { at, ammo: GUIDED_AMMO, lines: indirect ? [] : [cell] });
  const fire = () => fireAndCollect(h, { turret, target: { cell }, shots, shotGap: 300, name: `${name}-${twin ? 'twin' : 'guided'}`, flightLimit: 1500, limit: 60000 });
  const r = twin ? await withDefFields(h, [{ def, path: 'def.projectile.homingAcceleration', value: 0 }], rangeCell(s.m, { x: 90, z: -90 }), fire) : await fire();
  const offs = r.shots.map((x) => (x.end ? round(Math.hypot(x.end.x - (cell.x + 0.5), x.end.z - (cell.z + 0.5)), 3) : null));
  return { r, offs, max: offs.every(Number.isFinite) ? Math.max(...offs) : null, mean: mean(offs) };
}
async function guidedGroundCell(h, { mode, name, need }) {
  const runs = {};
  for (const [k, def, turretDef, distance, shots] of [['overhead', GUIDED_INDIRECT, OTO_INDIRECT, 150, GROUND_OVERHEAD_SHELLS], ['direct', GUIDED, OTO, 60, GROUND_DIRECT_SHOTS]]) {
    for (const twin of [false, true]) {
      const x = await guidedGroundRun(h, mode, name, def, turretDef, distance, shots, twin);
      needShots(need, `${k}${twin ? ' twin' : ''}`, x.r);
      runs[`${k}${twin ? 'Twin' : ''}`] = { offs: x.offs, max: x.max, mean: x.mean, alongs: x.r.shots.map((q) => q.along) };
    }
  }
  const ok = (v, b) => Number.isFinite(v) && v <= b;
  return {
    checks: {
      overheadOnCell: ok(runs.overhead.max, GROUND_OVERHEAD_NEAR),
      directOnCell: ok(runs.direct.max, GROUND_DIRECT_NEAR),
      // Without CE the guided shell's landing point is the cell's centre once its guidance is on; its unguided twin keeps
      // its error (with the case's Shooting-10 gunner the OTO's range error at 150 cells is under a cell: 0.23-0.84
      // measured before the kernel steered at a cell, when the guided shell landed as far out: 0.10-0.70).
      ...(mode !== 'ce' ? {
        overheadOnCentre: ok(runs.overhead.max, GROUND_CENTRE),
        overheadTwinOffCentre: Number.isFinite(runs.overheadTwin.max) && runs.overheadTwin.max > GROUND_CENTRE,
      } : {}),
    },
    facts: { ...runs, bounds: { overhead: GROUND_OVERHEAD_NEAR, direct: GROUND_DIRECT_NEAR } },
  };
}

// guided-overhead-retarget (plain, without CE: the step is the kernel's; fix round 1): an overhead guided round
// (launch_projectile, no launcher: the player's side; at the speed that reaches, the def's speed being 0) at a held
// hostile 100 cells north, a second held hostile OVERHEAD_SECOND cells east of him; the first is destroyed 60 ticks into
// the flight, before the round's guidance comes on (its 4-second delay and half of its flight). Read every tick
// (tick_sample): the round's UpdateRateTicks. Checks: everyTick (it is moved every tick from launch: 1 at every read; a
// headless game moves every other projectile in steps of 15, as the Bullet_76mmOtomelaraC_indirect_HE twin launched the
// same way shows: facts.twinRates), so the place its lost target is searched around is the last tick's whatever the
// camera; landsOnSecond (it ends within 2 cells of the second, on him).
const OVERHEAD_SECOND = 12;
async function guidedOverheadRetarget(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  await h.call('destroy_thing', { id: s.pirate });
  const c = rangeCell(s.m, SPOT);
  const firstCell = add(c, 0, 100);
  const secondCell = add(firstCell, OVERHEAD_SECOND, 0);
  for (const q of [firstCell, secondCell]) await openArea(h, q, 1);
  const first = await spawnHeld(h, firstCell);
  const second = await spawnHeld(h, secondCell);
  await startTelemetry(h, name);
  const twin = await h.call('launch_projectile', { def: 'Bullet_76mmOtomelaraC_indirect_HE', x: c.x + 3, z: c.z, tx: c.x + 3, tz: c.z + 100 });
  const l = await h.call('launch_projectile', { def: GUIDED_INDIRECT, x: c.x, z: c.z, targetId: first });
  const rates = [];
  const twinRates = [];
  let ticked = 0;
  let end = null;
  while (ticked < 1500 && !end) {
    // The twin is read in the first call only (it lands within it or soon after: a read of a thing gone refuses a call).
    const read_ = [{ as: 'g', root: `thing:${l.id}`, path: 'UpdateRateTicks' }, ...(ticked === 0 ? [{ as: 't', root: `thing:${twin.id}`, path: 'UpdateRateTicks' }] : [])];
    const r = await h.call('tick_sample', { maxTicks: 60, read: read_ });
    for (const row of r.rows) {
      if (row.g !== null && row.g !== undefined) rates.push(Number(row.g));
      if (row.t !== null && row.t !== undefined) twinRates.push(Number(row.t));
    }
    if (ticked === 0) await h.call('destroy_thing', { id: first });
    ticked += r.ticked;
    const e = await endsOf(h, l.id);
    end = e.impact ?? e.destroy ?? null;
  }
  need('the round ended', 1, end ? 1 : 0);
  const fromSecond = end ? round(Math.hypot(end.x - (secondCell.x + 0.5), end.z - (secondCell.z + 0.5)), 2) : null;
  return {
    checks: {
      everyTick: rates.length > 0 && rates.every((v) => v === 1),
      landsOnSecond: fromSecond !== null && fromSecond <= 2,
    },
    facts: { rates: [...new Set(rates)], twinRates: [...new Set(twinRates)], end: end ? { x: round(end.x, 2), z: round(end.z, 2), type: end.type, hit: end.other_id, tick: end.tick } : null, fromSecond, second, first },
  };
}

// guided-save-load (plain, without CE: with CE a loaded shell is destroyed on its first tick, docs/TODO.md 110): two
// guided rounds launched with no launcher (the player's side), each at a ground cell beside a held hostile and then made
// to aim at him (as guided-first-tick), so each is steering when the game is saved, SAVE_AT ticks into their flight:
// round A at a hostile 30 cells north and 8 east of its aim; round B at a hostile 40 north and 5 east, with a second
// hostile 10 cells east of him, B's first destroyed on the first tick after the save (in both runs), so that the loaded
// B finds the second only from where the first last stood (saved: ProjectileCE.guidedLastTargetPos). Each flies to its
// end (the unsaved twin), then the save is loaded and each flies again: the loaded one ends within 1 cell and 2 ticks of
// its twin, on the same thing. The rounds deal no damage (harmless, as flight-save-load's: the game's random state is not
// saved, docs/TODO.md 125).
const SAVE_AT = 1;
async function guidedSaveLoad(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  await h.call('destroy_thing', { id: s.pirate });
  const c = rangeCell(s.m, SPOT);
  return withDefFields(h, [{ def: GUIDED, path: 'def.projectile.damageAmountBase', value: 0 }], rangeCell(s.m, { x: 90, z: -90 }), async () => {
    const aFrom = c;
    const aPawnCell = add(aFrom, 0, 30);
    const aAim = add(aFrom, 8, 30);
    const bFrom = add(c, 30, 0);
    const bPawnCell = add(bFrom, 0, 40);
    const bAim = add(bFrom, 5, 40);
    const bSecondCell = add(bPawnCell, 10, 0);
    for (const [f, t] of [[aFrom, aAim], [aFrom, aPawnCell], [bFrom, bAim], [bFrom, bPawnCell], [bFrom, bSecondCell]]) await openLine(h, f, t, 0);
    const aPawn = await spawnHeld(h, aPawnCell);
    const bPawn = await spawnHeld(h, bPawnCell);
    const bSecond = await spawnHeld(h, bSecondCell);
    await startTelemetry(h, `${name}-unsaved`);
    const a = await h.call('launch_projectile', { def: GUIDED, x: aFrom.x, z: aFrom.z, tx: aAim.x, tz: aAim.z });
    const b = await h.call('launch_projectile', { def: GUIDED, x: bFrom.x, z: bFrom.z, tx: bAim.x, tz: bAim.z });
    await h.call('set_member', { root: `thing:${a.id}`, path: 'intendedTarget', value: `thing:${aPawn}` });
    await h.call('set_member', { root: `thing:${b.id}`, path: 'intendedTarget', value: `thing:${bPawn}` });
    await h.tick(SAVE_AT);
    const ctr = (q) => ({ x: q.x + 0.5, z: q.z + 0.5 });
    const launchBearing = { a: round(bearingFrom(ctr(aFrom), aAim), 3), b: round(bearingFrom(ctr(bFrom), bAim), 3) };
    const pawnBearing = { a: round(bearingFrom(ctr(aFrom), aPawnCell), 3), b: round(bearingFrom(ctr(bFrom), bPawnCell), 3) };
    const headingAtSave = { a: round(Number(await read(h, `thing:${a.id}`, 'headingDeg')), 3), b: round(Number(await read(h, `thing:${b.id}`, 'headingDeg')), 3) };
    const save = `amc_guided_save_${Date.now()}`;
    await h.call('save_game', { name: save });
    const savedAt = (await h.call('status')).ticksGame;
    const runTo = async () => {
      await h.call('destroy_thing', { id: bPawn }).catch(() => {});
      const ends = {};
      for (let t = 0; t < 200 && Object.keys(ends).length < 2; t++) {
        await h.tick(1);
        for (const l of [a, b]) {
          if (ends[l.id]) continue;
          const e = await endsOf(h, l.id);
          const x = e.impact ?? e.destroy;
          if (x) ends[l.id] = { tick: x.tick, x: round(x.x, 3), z: round(x.z, 3), type: x.type, hit: x.other_id };
        }
      }
      return ends;
    };
    const unsaved = await runTo();
    await h.call('load_save', { name: save });
    await waitPlaying(h, { intervalMs: 25 });
    const loadedAt = (await h.call('status')).ticksGame;
    await startTelemetry(h, `${name}-loaded`);
    const loaded = await runTo();
    const pairs = [['A', a], ['B', b]].map(([k, l]) => {
      const u = unsaved[l.id];
      const v = loaded[l.id];
      return { round: k, unsaved: u ?? null, loaded: v ?? null, dTicks: u && v ? Math.abs(u.tick - v.tick) : null, dCells: u && v ? round(Math.hypot(u.x - v.x, u.z - v.z), 3) : null };
    });
    need('unsaved rounds that ended', 2, Object.keys(unsaved).length);
    need('loaded rounds that ended', 2, Object.keys(loaded).length);
    const bEnd = unsaved[b.id];
    return {
      checks: {
        loadedAtSaveTick: loadedAt === savedAt,
        // Mid-turn at the save: each round off its launch heading, and A not yet on its hostile's bearing.
        steeringAtSave: angleDiff(headingAtSave.a, launchBearing.a) > 1 && angleDiff(headingAtSave.b, launchBearing.b) > 1 && angleDiff(headingAtSave.a, pawnBearing.a) > 1,
        sameTick: pairs.every((p) => p.dTicks !== null && p.dTicks <= 2),
        samePlace: pairs.every((p) => p.dCells !== null && p.dCells <= 1),
        sameThing: pairs.every((p) => p.unsaved && p.loaded && p.unsaved.type === p.loaded.type && p.unsaved.hit === p.loaded.hit),
        twinBOnSecond: !!bEnd && bEnd.type === 'impact' && bEnd.hit === bSecond,
      },
      facts: { savedAt, loadedAt, headingAtSave, launchBearing, pawnBearing, pairs, hostiles: { aPawn, bPawn, bSecond } },
    };
  });
}

// ref-traverse: the top's heading (degrees, 0 north, clockwise).
const angleDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
// A thing's draw position {x, z} (a turret's centre, which its top turns about).
async function drawPosOf(h, id) {
  const v = await read(h, `thing:${id}`, 'DrawPos');
  if (!v || !Number.isFinite(Number(v.x)) || !Number.isFinite(Number(v.z))) throw new SetupError(`no DrawPos for thing ${id}: ${JSON.stringify(v)}`);
  return { x: Number(v.x), z: Number(v.z) };
}
// The bearing (degrees, 0 north, clockwise, as a top's rotation) from a point {x, z} to the centre of cell {x, z}.
const bearingFrom = (p, c) => ((Math.atan2(c.x + 0.5 - p.x, c.z + 0.5 - p.z) * 180) / Math.PI + 360) % 360;
// A turret's idle test (ref-traverse): {idle, forced, current, verb, warmup, cooldown}. Idle: no forced and no current
// target, the verb not bursting, no warm-up (which holds an aimed burst's aiming) and no cooldown.
async function turretIdle(h, id) {
  const tb = (await h.thing(id))?.turret ?? {};
  const verb = String(await read(h, `thing:${id}`, 'AttackVerb.state'));
  const s = { forced: tb.forcedTarget ?? null, current: tb.currentTarget ?? null, verb, warmup: Number(tb.warmupTicksLeft), cooldown: Number(tb.cooldownTicksLeft) };
  return { idle: s.forced === null && s.current === null && verb === 'Idle' && s.warmup === 0 && s.cooldown === 0, ...s };
}
async function traverseOne(h, mode, def, distance) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  // The range's held Pirate (range()) is not used here: an idle turret would take it as its next target.
  await h.call('destroy_thing', { id: s.pirate });
  const at = rangeCell(s.m, SPOT);
  const cells = { north: add(at, 0, distance), east: add(at, distance, 0), west: add(at, -distance, 0) };
  const indirect = /indirect/.test(def);
  const turret = await placeTurret(h, s, def, { at, heading: 0, lines: indirect ? [] : Object.values(cells) });
  // Prioritize closest off (the player's command), in both modes: while it is on, the turret keeps a cleared order's
  // ground cell as its target and fires there again after every cooldown (docs/TODO.md 122), so it is never idle. It
  // decides nothing while a target is forced, so the turns measured do not depend on it.
  if ((await h.thing(turret.id))?.comps?.includes('CompTurretPrioritizeClosest')) {
    await h.call('set_member', { root: compRoot(turret.id, 'CompTurretPrioritizeClosest'), path: 'prioritizeClosestEnabled', value: false });
  }
  if (indirect) for (const c of Object.values(cells)) await openArea(h, c, 1);
  await startTelemetry(h, `traverse-${def}`);
  const shooters = [turret.id, turret.gunner];
  const centre = await drawPosOf(h, turret.id);
  const bearingTo = (c) => bearingFrom(centre, c);
  const firstLaunchAt = async (cell, limit) => {
    let ticked = 0;
    while (ticked < limit) {
      await keepGunner(h, turret.gunner);
      const r = await h.call('tick_sample', { maxTicks: Math.min(300, limit - ticked), until: { event: 'launch' }, read: [{ as: 'rot', root: `thing:${turret.id}`, path: 'top.CurRotation' }] });
      ticked += r.ticked;
      const l = (await allEvents(h, 'launch')).find((e) => shooters.includes(e.other_id) && e.target_id === 0 && e.tx === cell.x && e.tz === cell.z);
      if (l) return { launch: l, rows: r.rows };
    }
    return null;
  };
  const order = async (cell) => {
    await h.call('turret_order_attack', { id: turret.id, x: cell.x, z: cell.z });
  };
  const LIMIT = 6000;
  // Settle on north: fire there, then the order cleared, and 120 ticks.
  await refill(h, turret, 100);
  await order(cells.north);
  // A turret that never fires at a cell is a failure of the case (counted: launches), not a setup error.
  const out = { launches: {} };
  out.launches.north = (await firstLaunchAt(cells.north, LIMIT)) ? 1 : 0;
  if (!out.launches.north) return out;
  out.idleAtOrder = {};
  let last = cells.north;
  for (const [label, key, heading] of [['turn90', 'east', 90], ['turn180', 'west', 270]]) {
    // The burst at the last cell finished, the order cleared, then the turret idle (turretIdle: no forced or current
    // target, the verb not bursting, no warm-up, no cooldown; true neither during a burst, nor in its warm-up or aiming,
    // nor in the pause after it), then 60 ticks and idle again at the order. The warm-up and cooldown alone are both 0
    // while a burst runs: the order then met a burst (docs/TODO.md 122).
    await h.call('tick_sample', { maxTicks: 3000, until: { event: 'burst_complete' } });
    await h.call('turret_order_attack', { id: turret.id, clear: true }).catch(() => {});
    await keepGunner(h, turret.gunner);
    let state = await turretIdle(h, turret.id);
    for (let i = 0; i < 100 && !state.idle; i++) {
      await h.tick(30);
      state = await turretIdle(h, turret.id);
    }
    if (state.idle) {
      await h.tick(60);
      state = await turretIdle(h, turret.id);
    }
    // Settled: the top still on the last cell (vanilla's idle turn starts 150-350 ticks after the target is lost).
    state.topOffLastCell = round(angleDiff(Number(await read(h, `thing:${turret.id}`, 'top.CurRotation')), bearingTo(last)), 2);
    state.idle = state.idle && state.topOffLastCell <= 1;
    out.idleAtOrder[label] = state;
    if (!state.idle) { out[label] = null; break; }
    last = cells[key];
    await refill(h, turret, 100);
    const t0 = (await h.call('status')).ticksGame;
    const rot0 = Number(await read(h, `thing:${turret.id}`, 'top.CurRotation'));
    await order(cells[key]);
    const rows = [];
    let r = null;
    let ticked = 0;
    while (ticked < LIMIT) {
      await keepGunner(h, turret.gunner);
      const x = await h.call('tick_sample', { maxTicks: Math.min(300, LIMIT - ticked), until: { event: 'launch' }, read: [{ as: 'rot', root: `thing:${turret.id}`, path: 'top.CurRotation' }] });
      ticked += x.ticked;
      rows.push(...x.rows);
      const l = (await allEvents(h, 'launch')).find((e) => shooters.includes(e.other_id) && e.target_id === 0 && e.tx === cells[key].x && e.tz === cells[key].z && e.tick > t0);
      if (l) { r = l; break; }
    }
    out.launches[key] = r ? 1 : 0;
    if (!r) { out[label] = null; break; }
    const onTarget = rows.find((row) => Number.isFinite(Number(row.rot)) && angleDiff(Number(row.rot), heading) <= 1);
    const moved = rows.find((row) => Number.isFinite(Number(row.rot)) && angleDiff(Number(row.rot), rot0) > 0.05);
    out[label] = { ticksToHeading: onTarget ? onTarget.tick - t0 : null, ticksToFire: r.tick - t0, ticksTurning: onTarget && moved ? onTarget.tick - moved.tick : null };
    out[`${label}Start`] = round(rot0, 2);
    // Every launch from the order to the first one at the new cell (at any of the case's cells), with the top's rotation
    // on its tick (the read after that tick: the shot left on it) and the bearing from the turret's centre to its cell
    // (traverse-no-shot-off-target).
    const rotAt = (tick) => { let v = rot0; for (const row of rows) { if (row.tick > tick) break; if (Number.isFinite(Number(row.rot))) v = Number(row.rot); } return v; };
    const cellKeys = Object.entries(cells);
    out[`${label}Shots`] = (await allEvents(h, 'launch'))
      .filter((e) => shooters.includes(e.other_id) && e.target_id === 0 && e.tick > t0 && e.tick <= r.tick && cellKeys.some(([, c]) => c.x === e.tx && c.z === e.tz))
      .map((e) => ({ tick: e.tick - t0, cell: cellKeys.find(([, c]) => c.x === e.tx && c.z === e.tz)[0], rot: round(rotAt(e.tick), 2), bearing: round(bearingTo({ x: e.tx, z: e.tz }), 2), off: round(angleDiff(rotAt(e.tick), bearingTo({ x: e.tx, z: e.tz })), 2) }));
    // The top's heading every 60 ticks from the order (facts only).
    out[`${label}Path`] = rows.filter((x, i) => i === 0 || Math.floor((x.tick - t0) / 60) !== Math.floor((rows[i - 1].tick - t0) / 60)).map((x) => [x.tick - t0, round(Number(x.rot), 1)]);
  }
  return out;
}
// traverse-time (the brief's band): within 10% or 6 ticks of CE's, whichever is larger.
const TRAVERSE_TIME = { rel: 0.1, abs: 6 };
async function refTraverse(h, { mode, need }) {
  const values = {};
  const facts = {};
  const time = [];
  const offTarget = [];
  const idle = [];
  const ref = readReference().cases?.['ref-traverse']?.values ?? null;
  for (const [k, def, d] of [['flak38', FLAK, 30], ['gct155', GCT, 30], ['karl600', KARL, 60]]) {
    const o = await traverseOne(h, mode, def, d);
    for (const cell of ['north', 'east', 'west']) need(`${def}: a launch at the ${cell} cell`, 1, o.launches[cell] ?? 0);
    for (const turn of ['turn90', 'turn180']) idle.push({ key: `${k}.${turn}`, ...(o.idleAtOrder?.[turn] ?? { idle: false, why: 'not reached' }) });
    values[k] = { turn90: o.turn90 ?? null, turn180: o.turn180 ?? null };
    facts[k] = { idleAtOrder: o.idleAtOrder ?? null, startHeadings: { turn90: o.turn90Start, turn180: o.turn180Start }, headingPath: { turn90: o.turn90Path, turn180: o.turn180Path }, shotsDuringTurn: { turn90: o.turn90Shots, turn180: o.turn180Shots } };
    for (const turn of ['turn90', 'turn180']) {
      const key = `${k}.${turn}.ticksToFire`;
      const measured = o[turn]?.ticksToFire ?? null;
      const reference = ref?.[k]?.[turn]?.ticksToFire ?? null;
      time.push({ key, measured, reference, band: TRAVERSE_TIME, ...(RECORD ? { checked: false, why: 'recording the reference' } : { checked: true, ok: reference !== null && inBand(measured, reference, TRAVERSE_TIME) }) });
      const shots = o[`${turn}Shots`] ?? [];
      const first = shots.find((x) => x.cell === (turn === 'turn90' ? 'east' : 'west')) ?? null;
      offTarget.push({ key: `${k}.${turn}`, shots: shots.length, offShots: shots.filter((x) => x.off > 2).length, firstAtNewCell: first, checked: true, ok: shots.length > 0 && shots.every((x) => x.off <= 2) && first !== null && first.off <= 2 });
    }
  }
  facts.traverseTime = time;
  facts.noShotOffTarget = offTarget;
  facts.idleAtOrder = idle;
  const checks = {
    turretIdle: idle.length > 0 && idle.every((x) => x.idle),
    traverseTime: time.filter((t) => t.checked).every((t) => t.ok),
    noShotOffTarget: offTarget.filter((t) => t.checked).every((t) => t.ok),
  };
  return { values, facts, checks };
}

// ------------------------------------------------------------------ traverse (Task 11)

// Ticks the game one tick at a time (tick_sample) reading the turret's top every tick, until a launch by the turret or
// its gunner that `match` accepts (or `until` other than a launch: {event}), at most `limit` ticks. Returns {launch, rows
// (every tick whose rotation changed: {tick, rot}), ticked}.
async function sampleTop(h, turret, { limit, match = () => true, until = { event: 'launch' } }) {
  const shooters = [turret.id, turret.gunner];
  const rows = [];
  let ticked = 0;
  const startTick = (await h.call('status')).ticksGame;
  while (ticked < limit) {
    await keepGunner(h, turret.gunner);
    const x = await h.call('tick_sample', { maxTicks: Math.min(300, limit - ticked), until, read: [{ as: 'rot', root: `thing:${turret.id}`, path: 'top.CurRotation' }] });
    ticked += x.ticked;
    rows.push(...x.rows.filter((r) => r.tick > startTick || rows.length === 0).map((r) => ({ tick: r.tick, rot: Number(r.rot) })));
    if (until.event === 'launch') {
      const l = (await allEvents(h, 'launch')).find((e) => shooters.includes(e.other_id) && e.tick > startTick && match(e));
      if (l) return { launch: l, rows, ticked };
    } else if (x.stoppedBy === 'until') {
      return { launch: null, rows, ticked, stopped: true };
    }
  }
  return { launch: null, rows, ticked };
}
const rotAtTick = (rows, tick) => { let v = null; for (const r of rows) { if (r.tick > tick) break; if (Number.isFinite(r.rot)) v = r.rot; } return v; };
// The largest turn of the top in one tick. Rows hold only the ticks whose rotation changed, so the change between two
// rows happened in the one tick that ends at the later row, however far apart they are.
function largestStep(rows) {
  let max = 0;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].tick > rows[i - 1].tick) max = Math.max(max, angleDiff(rows[i].rot, rows[i - 1].rot));
  }
  return round(max, 4);
}
const trackingOf = async (h, id) => (await h.call('read_object', { call: 'AbsolutelyMoreCannons.TurretTrackingUtility.CanTrackMidBurst', arg: `thing:${id}` })).value === true;

// Puts the def's enableMidBurstTracking back after traverse-mid-burst's `fixed` run, as restoreRound does for
// harmlessRound: the value read before, written raw, read back and CanTrackMidBurst asked again, through the case's
// turret or, when it is gone or the call fails, a GCT spawned for the purpose and destroyed again. All cases of a mode
// share one game in the gate, so a GCT left without tracking would quietly change every later case: a flag that does not
// read back as it was throws (not a setup error: the script stops, loudly).
async function restoreTrackingFlag(h, turret, flagPath, before) {
  const put = async (id) => {
    await h.call('set_member', { root: `thing:${id}`, path: flagPath, value: before });
    return { flag: await read(h, `thing:${id}`, flagPath), canTrack: await trackingOf(h, id) };
  };
  let now = null;
  let how = 'the case\'s turret';
  try {
    now = await put(turret.id);
  } catch (e) {
    how = `a spawned ${turret.def} (the case's turret: ${e.message})`;
    try {
      const t = await h.call('spawn_thing', { defName: turret.def, x: turret.cell.x, z: turret.cell.z, faction: 'player' });
      try { now = await put(t.id); } finally { await h.call('destroy_thing', { id: t.id }).catch(() => {}); }
    } catch (e2) {
      throw new Error(`traverse-mid-burst: ${turret.def}'s enableMidBurstTracking could not be put back to ${JSON.stringify(before)} through ${how}: ${e2.message}. The def stays without mid-burst tracking in this game: every later case is wrong.`);
    }
  }
  if (JSON.stringify(now.flag) !== JSON.stringify(before) || now.canTrack !== true) {
    throw new Error(`traverse-mid-burst: ${turret.def}'s enableMidBurstTracking reads ${JSON.stringify(now.flag)} (CanTrackMidBurst ${now.canTrack}) after the restore through ${how}, not ${JSON.stringify(before)}. The def stays without mid-burst tracking in this game: every later case is wrong.`);
  }
}

// traverse-mid-burst: see the header.
async function traverseMidBurst(h, { mode, name, need }) {
  const runs = {};
  // `verbOnly`: only the verb's target moves (the turret's current and forced target stay on the first wall), so the top
  // follows the burst's own target, not the turret's (Building_TurretGunCE.DeltaAngle during a burst).
  for (const [label, tracking, moved] of [['tracking', true, ['AttackVerb.currentTarget', 'currentTargetInt', 'forcedTarget']], ['verbOnly', true, ['AttackVerb.currentTarget']], ['fixed', false, ['AttackVerb.currentTarget', 'currentTargetInt', 'forcedTarget']]]) {
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const at = rangeCell(s.m, SPOT);
    const c1 = add(at, 0, 30);
    const c2 = add(at, 15, 26); // 30.0 cells away, 29.98 degrees east of north
    const turret = await placeTurret(h, s, GCT, { at, heading: 0, lines: [c1, c2] });
    const walls = [];
    for (const c of [c1, c2]) {
      const w = await h.call('spawn_thing', { defName: 'Wall', stuff: 'BlocksGranite', x: c.x, z: c.z, faction: 'player' });
      await h.call('set_member', { root: `thing:${w.id}`, path: 'HitPoints', value: 1000000 });
      walls.push(w.id);
    }
    const centre = await drawPosOf(h, turret.id);
    const b1 = bearingFrom(centre, c1);
    const b2 = bearingFrom(centre, c2);
    const speed = Number(await read(h, `thing:${turret.id}`, 'NonSnapExtension.speed'));
    // The def's mid-burst tracking flag, set false for the `fixed` run and put back after.
    const exts = (await h.call('read_object', { root: `thing:${turret.id}`, path: 'def.modExtensions', depth: 2 })).value;
    const idx = (Array.isArray(exts) ? exts : []).findIndex((e) => /TurretTrackingExtension$/.test(String(e?.$class ?? '')));
    if (idx < 0) throw new SetupError(`${GCT} has no TurretTrackingExtension: ${JSON.stringify(exts).slice(0, 300)}`);
    const flagPath = `def.modExtensions[${idx}].enableMidBurstTracking`;
    const before = await read(h, `thing:${turret.id}`, flagPath);
    try {
      if (!tracking) await h.call('set_member', { root: `thing:${turret.id}`, path: flagPath, value: false });
      const canTrack = await trackingOf(h, turret.id);
      if (canTrack !== tracking) throw new SetupError(`${GCT}: CanTrackMidBurst is ${canTrack} for the ${label} run (the FCS item may track)`);
      await startTelemetry(h, `${name}-${label}`);
      await h.call('turret_order_attack', { id: turret.id, targetId: walls[0] });
      const first = await sampleTop(h, turret, { limit: 3000, match: (e) => e.target_id === walls[0] });
      need(`${label}: a first shot at the first wall`, 1, first.launch ? 1 : 0);
      if (!first.launch) { runs[label] = { error: 'no first shot' }; continue; }
      // The burst's target moves 30 degrees: the verb's, and (but in verbOnly) the turret's current and its forced target.
      for (const p of moved) {
        await h.call('set_member', { root: `thing:${turret.id}`, path: p, value: `thing:${walls[1]}` });
      }
      const moveTick = first.launch.tick;
      const rest = await sampleTop(h, turret, { limit: 1500, until: { event: 'burst_complete' } });
      const shooters = [turret.id, turret.gunner];
      const complete = (await allEvents(h, 'burst_complete')).find((e) => e.id === turret.id && e.tick >= moveTick) ?? null;
      const rows = [...first.rows, ...rest.rows];
      const shots = (await allEvents(h, 'launch'))
        .filter((e) => shooters.includes(e.other_id) && e.tick >= moveTick && (!complete || e.tick <= complete.tick) && walls.includes(e.target_id))
        .map((e) => ({ tick: e.tick, target: e.target_id === walls[0] ? 'first' : 'second', rot: round(rotAtTick(rows, e.tick), 3) }));
      const later = shots.filter((x) => x.tick > moveTick);
      need(`${label}: shots of the burst after the move`, 1, later.length);
      const burstRows = rows.filter((r) => r.tick >= moveTick && (!complete || r.tick <= complete.tick));
      const offs = later.map((x) => round(angleDiff(x.rot, b2), 3));
      runs[label] = {
        canTrack, speed, bearings: { first: round(b1, 3), second: round(b2, 3) }, moveTick, completeTick: complete?.tick ?? null, shots, offFromSecond: offs,
        largestStep: largestStep(burstRows), topMovedInBurst: burstRows.length ? round(Math.max(...burstRows.map((r) => angleDiff(r.rot, shots[0]?.rot ?? r.rot))), 3) : null,
      };
    } finally {
      if (!tracking) await restoreTrackingFlag(h, turret, flagPath, before);
    }
  }
  const t = runs.tracking ?? {};
  const v = runs.verbOnly ?? {};
  const f = runs.fixed ?? {};
  const follows = (offs = []) => offs.length > 0 && offs.every((o, i) => i === 0 || o <= offs[i - 1] + 0.01) && offs[offs.length - 1] <= 2;
  return {
    checks: {
      trackingWithinSpeed: Number.isFinite(t.largestStep) && t.largestStep <= t.speed + 0.01,
      trackingFollows: follows(t.offFromSecond),
      verbOnlyFollowsTheBurst: follows(v.offFromSecond) && Number.isFinite(v.largestStep) && v.largestStep <= v.speed + 0.01,
      fixedStays: Number.isFinite(f.topMovedInBurst) && f.topMovedInBurst <= 0.01 && (f.shots ?? []).length > 1 && f.shots.every((x) => angleDiff(x.rot, f.shots[0].rot) <= 0.01),
    },
    facts: runs,
  };
}

// aim-after-snapshot: see the header.
const SNAPSHOT_BURSTS = 30;
async function aimAfterSnapshot(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const at = rangeCell(s.m, SPOT);
  const a = add(at, 0, 30);
  const b = add(at, 1, 30); // 1.9 degrees east of A
  const turret = await placeTurret(h, s, FLAK, { at, heading: 0, lines: [a, b], aim: 'Snapshot' });
  await startTelemetry(h, name);
  await h.call('turret_order_attack', { id: turret.id, x: a.x, z: a.z });
  const shooters = [turret.id, turret.gunner];
  let bursts = 0;
  let ticked = 0;
  while (bursts < SNAPSHOT_BURSTS && ticked < 40000) {
    await refill(h, turret, 30);
    const x = await h.call('tick_sample', { maxTicks: 3000, until: { event: 'burst_complete' } });
    ticked += x.ticked;
    bursts = (await allEvents(h, 'burst_complete')).filter((e) => e.id === turret.id).length;
  }
  need('Snapshot bursts at A', SNAPSHOT_BURSTS, bursts);
  // On the last burst's end (its cooldown running), Aimed Shot and the order onto B: the next burst starts at B.
  const aimShots = (await allEvents(h, 'launch')).filter((e) => shooters.includes(e.other_id) && e.target_id === 0 && e.tx === a.x && e.tz === a.z).length;
  await h.call('turret_fire_mode', { id: turret.id, aimMode: 'AimedShot' });
  const t0 = (await h.call('status')).ticksGame;
  await h.call('turret_order_attack', { id: turret.id, x: b.x, z: b.z });
  const r = await sampleTop(h, turret, { limit: 3000, match: (e) => e.target_id === 0 && e.tx === b.x && e.tz === b.z });
  need('a shot at B', 1, r.launch ? 1 : 0);
  const begin = (await allEvents(h, 'burst_begin')).find((e) => e.id === turret.id && e.tick > t0) ?? null;
  const aim = r.launch && begin ? r.launch.tick - begin.tick : null;
  return { values: { aimAfterSnapshotBursts: aim }, facts: { bursts, shotsAtA: aimShots, orderTick: t0, burstBegin: begin?.tick ?? null, launch: r.launch?.tick ?? null, fullAim: 93, note: 'share max(0.5, (turn 1.9 + recoil since the last reckoning) / 45) x 93: 46 when only the last Snapshot burst\'s recoil counts' } };
}

// traverse-save-load (without CE): see the header.
async function traverseSaveLoad(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const at = rangeCell(s.m, SPOT);
  const east = add(at, 30, 0);
  const turret = await placeTurret(h, s, GCT, { at, heading: 0, lines: [east] });
  await h.tick(60);
  const speed = Number(await read(h, `thing:${turret.id}`, 'NonSnapExtension.speed'));
  await startTelemetry(h, `${name}-unsaved`);
  const t0 = (await h.call('status')).ticksGame;
  await h.call('turret_order_attack', { id: turret.id, x: east.x, z: east.z });
  const atEast = (e) => e.target_id === 0 && e.tx === east.x && e.tz === east.z;
  const pre = await sampleTop(h, turret, { limit: 60, match: () => false });
  const save = `amc_traverse_save_${Date.now()}`;
  await h.call('save_game', { name: save });
  const savedAt = (await h.call('status')).ticksGame;
  const savedRot = Number(await read(h, `thing:${turret.id}`, 'top.CurRotation'));
  const unsaved = await sampleTop(h, turret, { limit: 3000, match: atEast });
  need('the unsaved turret fired at the cell', 1, unsaved.launch ? 1 : 0);
  await h.call('load_save', { name: save });
  await waitPlaying(h, { intervalMs: 25 });
  const loadedAt = (await h.call('status')).ticksGame;
  const loadedRot = Number(await read(h, `thing:${turret.id}`, 'top.CurRotation'));
  await startTelemetry(h, `${name}-loaded`);
  const loaded = await sampleTop(h, turret, { limit: 3000, match: atEast });
  need('the loaded turret fired at the cell', 1, loaded.launch ? 1 : 0);
  const fireU = unsaved.launch ? unsaved.launch.tick - t0 : null;
  const fireL = loaded.launch ? loaded.launch.tick - t0 : null;
  const loadedRows = [{ tick: loadedAt, rot: loadedRot }, ...loaded.rows.filter((r) => r.tick > loadedAt)];
  return {
    checks: {
      loadedAtSaveTick: loadedAt === savedAt,
      turnedBeforeSave: angleDiff(savedRot, 0) > 1 && angleDiff(savedRot, 90) > 1,
      startsFromSavedHeading: angleDiff(loadedRot, savedRot) <= 0.5 && angleDiff(loaded.rows.find((r) => r.tick > loadedAt)?.rot ?? loadedRot, savedRot) <= speed + 0.01,
      turnsOnWithinSpeed: largestStep(loadedRows) <= speed + 0.01,
      firesLikeItsTwin: fireU !== null && fireL !== null && Math.abs(fireU - fireL) <= 10,
    },
    facts: { speed, savedAt, loadedAt, savedRot: round(savedRot, 3), loadedRot: round(loadedRot, 3), ticksToFire: { unsaved: fireU, loaded: fireL }, largestStepLoaded: largestStep(loadedRows), preSave: pre.rows.slice(-3), loadedFirst: loaded.rows.slice(0, 3) },
  };
}

// traverse-stale-state (without CE; docs/TODO.md 99): see the header.
async function traverseStaleState(h, { mode, name, need }) {
  const one = async (label) => {
    // The turret is the first thing spawned after the load, so both loads give it the same thing id (the save's next
    // id); then the case's usual set-up (range()'s colonists drafted and its launcher, the other colonists dropped).
    const m = await loadRange(h, 'flat', { mode });
    const at = rangeCell(m, SPOT);
    const east = add(at, 30, 0);
    // The shared traverse dictionary as it is before this turret spawns (thing id -> state).
    const states = (await h.call('read_object', { root: 'static:AbsolutelyMoreCannons.TurretTrackingUtility', path: 'traverseStates', depth: 3 })).value;
    await openArea(h, at, await halfSizeOf(h, GCT));
    const spawned = (await h.call('spawn_thing', { defName: GCT, x: at.x, z: at.z, faction: 'player', power: true })).id;
    await parkColonists(h, m);
    const gunner = (m.gunners ?? []).find((x) => x.shooting === 10)?.id;
    if (!gunner) throw new SetupError('the range has no Shooting-10 gunner');
    await dropColonists(h, m, [gunner]);
    const turret = await placeTurret(h, { m, gunner }, GCT, { at, heading: 0, lines: [east], spawned });
    await startTelemetry(h, `${name}-${label}`);
    const t0 = (await h.call('status')).ticksGame;
    const rot0 = Number(await read(h, `thing:${turret.id}`, 'top.CurRotation'));
    await h.call('turret_order_attack', { id: turret.id, x: east.x, z: east.z });
    const r = await sampleTop(h, turret, { limit: 3000, match: (e) => e.target_id === 0 && e.tx === east.x && e.tz === east.z });
    need(`${label}: a launch at the cell`, 1, r.launch ? 1 : 0);
    const onHeading = r.rows.find((x) => angleDiff(x.rot, 90) <= 1);
    const stateAfter = (await h.call('read_object', { root: 'static:AbsolutelyMoreCannons.TurretTrackingUtility', path: 'traverseStates', depth: 3 })).value;
    return { id: turret.id, rot0: round(rot0, 3), ticksToHeading: onHeading ? onHeading.tick - t0 : null, ticksToFire: r.launch ? r.launch.tick - t0 : null, statesBefore: states, stateAfter: stateEntry(stateAfter, turret.id) };
  };
  const a = await one('first');
  const b = await one('second');
  if (a.id !== b.id) throw new SetupError(`the second turret got thing id ${b.id}, the first ${a.id}: the case needs the same id`);
  const left = stateEntry(b.statesBefore, b.id);
  const leftRot = Number(left?.AuthoritativeRot);
  return {
    checks: {
      staleStateLeft: left !== null && Number.isFinite(leftRot) && angleDiff(leftRot, 90) <= 2,
      startsFromOwnRotation: angleDiff(b.rot0, 0) <= 0.5,
      sameTimeToHeading: a.ticksToHeading !== null && b.ticksToHeading !== null && Math.abs(a.ticksToHeading - b.ticksToHeading) <= 2,
      sameTimeToFire: a.ticksToFire !== null && b.ticksToFire !== null && Math.abs(a.ticksToFire - b.ticksToFire) <= 2,
    },
    facts: { id: a.id, first: { rot0: a.rot0, ticksToHeading: a.ticksToHeading, ticksToFire: a.ticksToFire, stateAfter: a.stateAfter }, second: { rot0: b.rot0, ticksToHeading: b.ticksToHeading, ticksToFire: b.ticksToFire, stateAfter: b.stateAfter }, staleStateBeforeSecond: left },
  };
}
// One thing id's entry in a dump of the traverse dictionary, or null.
function stateEntry(dump, id) {
  if (!dump || typeof dump !== 'object') return null;
  for (const [k, v] of Object.entries(dump)) {
    if (k === String(id)) return v;
    if (v && typeof v === 'object' && (v.key === id || v.Key === id)) return v.value ?? v.Value ?? null;
  }
  const items = dump.items ?? dump.$items ?? dump.entries ?? null;
  if (Array.isArray(items)) for (const v of items) if (v && (v.key === id || v.Key === id || v.k === id)) return v.value ?? v.Value ?? v.v ?? null;
  return null;
}

// ref-shield
const SHIELD_SEED = 7000;
async function seededGunner(h, at, base = SHIELD_SEED) {
  for (let i = 0; i < 12; i++) {
    const p = await h.call('spawn_pawn', { kindDef: 'Colonist', faction: 'player', x: at.x, z: at.z, seed: base + i });
    if (!(await h.thing(p.id))?.pawn?.incapableOfViolence) {
      // Marine armour and helmet, so that a rifle round does not kill him (a replacement mans the turret anew); which
      // body or turret a round meets does not depend on what he wears.
      await h.call('pawn_apparel', { id: p.id, strip: true, wear: MARINE });
      return { id: p.id, seed: base + i };
    }
    await h.call('destroy_thing', { id: p.id });
  }
  throw new SetupError('ref-shield: no seeded colonist capable of violence');
}

// The gun shield's dev-mode log lines since `since` (logCursor) that name one of `ids` as the gunner, in both modes
// (OpenTopShield with CE, GunShieldGlue without): "[AMC OpenTop] shield stop <round> gunner=<id> ..." for a shot the
// shield stopped, "[AMC OpenTop] shield pen <round> gunner=<id> ..." for one that struck it and went through. With
// `def`, only the lines of that projectile def (a shell's own fragments, which the shield meets too, name theirs).
async function shieldLines(h, since, ids, def = null) {
  const r = await h.call('log', { since, contains: '[AMC OpenTop] shield ', limit: 5000 });
  const texts = (r.entries ?? []).map((e) => String(e.text ?? ''));
  return texts.filter((t) => ids.some((id) => new RegExp(`gunner=${id}(\\s|$)`).test(t)) && (def === null || t.includes(` ${def} gunner=`)));
}

// ref-shield's set-up, shared by the shield cases: the range, every colonist dropped, a seeded gunner (the first of seeds
// SHIELD_SEED.. capable of violence, which the burst north needs) seated in the Flak 38 at SPOT, its top facing north
// after one burst at a cell 30 north (its own traverse state: docs/TODO.md 99: with CE a turret of an earlier case with
// the same thing id left its traverse state, and a top set to 0 turned to 270 by itself; seen 2026-12-06), the order
// cleared, the turret idle; the line from `offset` (relative to the turret) to the turret open. The turret's hit points
// are set to 1000000 (read back): it takes every round the shield stops or its hull meets, and a turret destroyed
// part-way would end the series. Returns {s, at, seat, turret, from}, or null when the top does not face north (a
// shortfall through need).
async function shieldTurret(h, mode, name, offset, need, label, def = FLAK) {
  const s = await range(h, mode);
  // The gunner is a seeded colonist, and every replacement is the same seed's pawn: one body in the seat for the whole
  // series. With the range's gunner and replacements of other seeds the side and rear shares moved from 0.65 to 0.83
  // between CE runs.
  await dropColonists(h, s.m, []);
  const at = rangeCell(s.m, SPOT);
  const seat = await seededGunner(h, add(at, -4, -3)); // off every line of the case
  s.gunner = seat.id;
  const from = add(at, offset.x, offset.z);
  await openLine(h, at, from, 1);
  const north = add(at, 0, 30);
  const turret = await placeTurret(h, s, def, { at, heading: 0, lines: [north] });
  await startTelemetry(h, `${name}-settle`);
  await h.call('turret_order_attack', { id: turret.id, x: north.x, z: north.z });
  await h.call('tick_sample', { maxTicks: 3000, until: { event: 'burst_complete' } });
  await h.call('turret_order_attack', { id: turret.id, clear: true }).catch(() => {});
  await h.tick(300);
  const rot = Number(await read(h, `thing:${turret.id}`, 'top.CurRotation'));
  need(`${label}: the top faces north after its burst north (it faced ${round(rot, 1)})`, 1, angleDiff(rot, 0) <= 1 ? 1 : 0);
  if (angleDiff(rot, 0) > 1) return null;
  await h.call('set_member', { root: `thing:${turret.id}`, path: 'HitPoints', value: 1000000 });
  const hp = Number(await read(h, `thing:${turret.id}`, 'hitPointsInt'));
  if (hp !== 1000000) throw new SetupError(`${label}: the turret's hit points did not take 1000000 (read ${hp})`);
  return { s, at, seat, turret, from };
}

// Fires `round_` (launch_projectile, the range's Pirate launcher) from sh.from at the seated gunner, from height 1.0 at
// a height drawn in his box's 45-85% band (`rand`), until `n` rounds have hit him or the turret and the shield has met at
// least `minStops` of them (at most `cap` rounds). Per round: what it hit (its impact), and whether the shield met it
// (shieldLines: stopped, or pierced), and for such a round whether its impact was on the turret, whether the turret
// took damage in its tick, and (pierced) whether the gunner did. His wounds are cleared after every round that hit him
// or pierced the shield (HediffSet.Clear), so the same body sits in the seat (the first CE runs of ref-shield, which
// replaced him with other colonists whenever he went down, 15-19 times per direction, gave front shares of 0.65 and
// 0.27); a gunner who is down or dead anyway is replaced by the same seed's pawn, seated with the top set north.
async function shieldSeries(h, sh, { round_, n, rand, label, need, minStops = 0, cap = n * 4 }) {
  const { s, at, seat, turret, from } = sh;
  let gunner = turret.gunner;
  const gunners = [gunner];
  const r = { toGunner: 0, toTurret: 0, other: 0, tries: 0, stops: 0, pens: 0, stopNotOnTurret: 0, stopTurretUndamaged: 0, penGunnerUndamaged: 0, fragmentLines: 0 };
  const d0 = await allEvents(h, 'damage');
  let dseq = d0.length ? d0[d0.length - 1].seq : 0;
  while ((r.toGunner + r.toTurret < n || r.stops < minStops) && r.tries < cap) {
    r.tries++;
    // The gunner's box runs from barrelHeight - 1 to barrelHeight (Flak 38: 0.1-1.1); aim in its 45-85% band.
    const th = 0.1 + 0.45 + 0.4 * rand();
    const cur = await logCursor(h);
    const one = await launchOne(h, { def: round_, x: from.x, z: from.z, launcherId: s.pirate, targetId: gunner, height: 1.0, targetHeight: th, ...(AIMED_VANILLA_ROUNDS.has(round_) ? { hitFlags: AIMED_FLAGS } : {}) }, 120);
    const hit = one.impact?.other_id;
    if (gunners.includes(hit)) r.toGunner++;
    else if (hit === turret.id) r.toTurret++;
    else r.other++;
    await settle(h, 3);
    // The lines of this round's own def: a shell's fragments meet the shield too (with CE an HE shell that struck the
    // gunner over the shield threw a fragment the shield stopped, 2026-12-07), and are not the round.
    const lines = await shieldLines(h, cur, [gunner], round_);
    r.fragmentLines += (await shieldLines(h, cur, [gunner])).length - lines.length;
    const pen = lines.some((t) => t.includes('shield pen'));
    const stop = pen || lines.some((t) => t.includes('shield stop'));
    const dmg = await allEvents(h, 'damage', dseq);
    if (dmg.length) dseq = dmg[dmg.length - 1].seq;
    if (stop) {
      r.stops++;
      if (pen) r.pens++;
      if (hit !== turret.id) r.stopNotOnTurret++;
      if (!dmg.some((e) => e.id === turret.id)) r.stopTurretUndamaged++;
      if (pen && !dmg.some((e) => e.id === gunner)) r.penGunnerUndamaged++;
    }
    if (gunners.includes(hit) || pen) await read(h, `thing:${gunner}`, 'health.hediffSet.Clear()').catch(() => {});
    if ((await pawnState(h, gunner)) !== 'up') {
      await h.call('destroy_thing', { id: gunner }).catch(() => {});
      const p = await h.call('spawn_pawn', { kindDef: 'Colonist', faction: 'player', x: at.x - 4, z: at.z - 3, seed: seat.seed });
      await h.call('pawn_apparel', { id: p.id, strip: true, wear: MARINE });
      const m = await h.call('man_turret', { id: turret.id, pawnId: p.id, timeoutTicks: 1500 });
      if (!m.manned) throw new SetupError(`${label}: the replacement gunner did not man the turret`);
      gunner = p.id;
      gunners.push(gunner);
      await h.call('set_member', { root: `thing:${turret.id}`, path: 'NonSnapTurretRot', value: 0 }).catch(() => {});
      await h.call('set_member', { root: `thing:${turret.id}`, path: 'top.CurRotation', value: 0 }).catch(() => {});
    }
  }
  need(`${label}: rounds that hit the gunner or the turret`, n, r.toGunner + r.toTurret);
  if (minStops) need(`${label}: rounds the shield met`, minStops, r.stops);
  return { ...r, gunners: gunners.length, gunnerShare: round(r.toGunner / Math.max(1, r.toGunner + r.toTurret), 3), round: round_, topRotationAfter: round(Number(await read(h, `thing:${turret.id}`, 'top.CurRotation').catch(() => NaN)), 2) };
}

// A vanilla bullet launched by the harness flies with the hit flags of a pawn's aimed on-target shot (vanilla's
// Verb_LaunchProjectile.TryCastShot "ToHit": the intended target and pawns on the way, not the world), so like a real
// on-target shot it does not meet the gunner's own turret in flight; the harness's default (All) would roll that turret as
// cover on the way, which no pawn's shot does (fix round 2). What a pawn's shot meets before that (the verb's own cover
// roll, its wild misses) is shield-pawn-fire's. These cases measure the shield's roll on a round that arrives.
const AIMED_VANILLA_ROUNDS = new Set(['Bullet_AssaultRifle', 'Bullet_Autopistol', 'Bullet_ChargeLance']);
const AIMED_FLAGS = ['IntendedTarget', 'NonTargetPawns'];

// Every round the shield met struck the turret (its impact) and damaged it (a damage event in its tick).
const stoppedOnTurret = (rs) => rs.every((r) => r && r.stopNotOnTurret === 0 && r.stopTurretUndamaged === 0);

async function refShield(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  const round_ = mode === 'ce' ? 'Bullet_556x45mmNATO_FMJ' : 'Bullet_AssaultRifle';
  const rand = seeded(7);
  for (const [dir, o] of Object.entries({ front: { x: 0, z: 12 }, side: { x: 12, z: 0 }, rear: { x: 0, z: -12 } })) {
    const sh = await shieldTurret(h, mode, `${name}-${dir}`, o, need, dir);
    if (!sh) { values[dir] = { gunnerShare: null }; continue; }
    await startTelemetry(h, `${name}-${dir}`);
    const r = await shieldSeries(h, sh, { round_, n: SHIELD_HITS, rand, label: dir, need });
    values[dir] = { gunnerShare: r.gunnerShare };
    const { gunnerShare, ...rest } = r;
    facts[dir] = rest;
  }
  // Functional (fix round 1 of the gate restructure; both modes since Task 17): the shield protects from the front
  // (shieldFront: at most SHIELD_FRONT_MAX of the front rounds reach the gunner; CE 0.267) and the rear is less
  // protected than the front (rearLessProtected: the rear share above the front's; CE 0.633). With CE the case's seeded
  // heights give the same shares every run (0.267 / 0.683 / 0.633 in every CE run so far); were they binomial at those
  // rates, a working build would fail shieldFront at 60 rounds about 3e-5 of the time and rearLessProtected about 2e-5.
  // Without CE the shares vary between runs (the shield's roll is the game's); vanilla's flight sends most front rounds
  // into the turret's hull before they reach the seat, so a share near 0.1 from the front is far below 0.5. Vanilla's
  // hull also keeps the front share under 0.5 with no shield at all, so the shield's own work is checked by what it logs
  // (Task 17, the brief's shield-vanilla-bullet and shield-turret-takes-it): it stopped front rounds (shieldStopsFront:
  // at least 1 of the about 10 a working build stops; a run with none would need all of them over the shield or in
  // the hull, under 1e-6), never a round from the side or the rear (noStopOutsideArc: 90 and 180 degrees are outside the
  // Flak 38's 100 degree arc; exact), every round it stopped struck and damaged the turret (stoppedRoundsHitTurret;
  // exact), and no rifle round went through its 10 mm (rifleNeverPierces: 3.3 mm without CE, about 6 with; exact). With
  // the shield taken away (its arc 0) the CE front share is 0.65 and both share checks fail. The shares against CE's
  // are parity.
  const share = (k) => values[k]?.gunnerShare;
  const rs = ['front', 'side', 'rear'].map((k) => facts[k]);
  return {
    values,
    facts,
    checks: {
      shieldFront: Number.isFinite(share('front')) && share('front') <= SHIELD_FRONT_MAX,
      rearLessProtected: Number.isFinite(share('front')) && Number.isFinite(share('rear')) && share('rear') > share('front'),
      shieldStopsFront: (facts.front?.stops ?? 0) >= 1,
      noStopOutsideArc: !!facts.side && !!facts.rear && facts.side.stops === 0 && facts.rear.stops === 0,
      stoppedRoundsHitTurret: stoppedOnTurret(rs),
      rifleNeverPierces: rs.every((r) => r && r.pens === 0),
      ...onlyShieldDecides(mode, facts.front),
    },
  };
}
// Without CE, inside the shield's arc only the shield decides a shot at the seated gunner (Task 17 fix round 1: the
// gunner's own turret takes no part in the cover roll on the way, in the kernel's flight and for vanilla bullets), so
// from the front every round that struck the turret is one the shield stopped (frontOnlyShieldDecides: toTurret equals
// stops; exact, no chance in it). Before the fix the turret's hull roll came first and most front rounds struck the
// turret without the shield (55 turret hits, 12 shield stops), stacking the two. With CE a low shot meets the turret's
// box before the gunner's (TryHullFirst), so the statement is CE's own: not checked there (its numbers are facts).
const onlyShieldDecides = (mode, front) => (mode === 'ce' ? {} : { frontOnlyShieldDecides: !!front && front.toTurret > 0 && front.toTurret === front.stops && front.other === 0 });
const SHIELD_FRONT_MAX = 0.5;

// shield-penetration (Task 17): from the front at the seated Flak 38 gunner (10 mm of plate), until the shield has met
// SHIELD_MET rounds of each: an AMC 30 mm AP round (Bullet_30x184mm_AP, 95 mm), an AMC 30 mm HE round
// (Bullet_30x184mm_HE, explosive) and the vanilla autopistol's round (CE: Bullet_45ACP_FMJ, Combat Extended's round of
// that pistol, 3.5 mm; without CE Bullet_Autopistol). Checks, both modes, each exact (the mm against the plate decides,
// not chance): apPierces (every AP round the shield met went through it, and at least one), apHurtsGunner (a pierced
// round dealt the gunner a hit), pistolNeverPierces and heNeverPierces (the shield met at least one and none went
// through; an explosive round's blast is judged from the seat cell instead), stoppedRoundsHitTurret.
const SHIELD_MET = sized(5);
const LEIG = 'Turret_75mmLEIG18_Base';
async function shieldPenetration(h, { mode, name, need }) {
  const facts = {};
  const rounds = { ap: 'Bullet_30x184mm_AP', he: 'Bullet_30x184mm_HE', pistol: mode === 'ce' ? 'Bullet_45ACP_FMJ' : 'Bullet_Autopistol' };
  const rand = seeded(17);
  for (const [kind, round_] of Object.entries(rounds)) {
    const sh = await shieldTurret(h, mode, `${name}-${kind}`, { x: 0, z: 12 }, need, kind);
    if (!sh) continue;
    await startTelemetry(h, `${name}-${kind}`);
    facts[kind] = await shieldSeries(h, sh, { round_, n: 1, rand, label: kind, need, minStops: SHIELD_MET, cap: 150 });
  }
  // A vanilla-class bullet through the plate (fix round 1, the review's finding B: a pierced vanilla bullet deals the
  // gunner its hit with a log entry, stagger and extras): the charge lance's round at the leIG 18's gunner (8 mm of
  // plate; without CE Bullet_ChargeLance, 0.45 = 9 mm; with CE Bullet_5x35mmCharged, 33 mm).
  {
    const round_ = mode === 'ce' ? 'Bullet_5x35mmCharged' : 'Bullet_ChargeLance';
    const sh = await shieldTurret(h, mode, `${name}-lance`, { x: 0, z: 12 }, need, 'lance', LEIG);
    if (sh) {
      await startTelemetry(h, `${name}-lance`);
      facts.lance = await shieldSeries(h, sh, { round_, n: 1, rand, label: 'lance', need, minStops: SHIELD_MET, cap: 150 });
    }
  }
  const { ap, he, pistol, lance } = facts;
  return {
    facts,
    checks: {
      lancePiercesLeig: !!lance && lance.pens >= 1 && lance.pens === lance.stops && lance.pens > lance.penGunnerUndamaged,
      apPierces: !!ap && ap.pens >= 1 && ap.pens === ap.stops,
      apHurtsGunner: !!ap && ap.pens > ap.penGunnerUndamaged,
      pistolNeverPierces: !!pistol && pistol.stops >= 1 && pistol.pens === 0,
      heNeverPierces: !!he && he.stops >= 1 && he.pens === 0,
      stoppedRoundsHitTurret: stoppedOnTurret([ap, he, pistol, lance]),
    },
  };
}

// shield-kernel-projectile (Task 17): the Flak 38's own round (Bullet_20x138mm_AP, 36 mm; a kernel projectile without
// CE) from the front at the seated Flak 38 gunner, launch_projectile as ref-shield, KERNEL_SHIELD_HITS rounds that hit
// him or the turret and at least 3 the shield met: share that hit the gunner (parity against CE's). The brief's hostile
// Flak 38 firing at him is this round from this direction; launch_projectile fixes the direction and the height band,
// which a turret's own aim and recoil would not. Checks, both modes: kernelShieldStops (the shield met at least 3: at
// most a round in 5 meets it, and a run without needs over 150 rounds none of which it meets), kernelPierces (every round
// it met went through: 36 mm against 10; exact), stoppedRoundsHitTurret (exact).
const KERNEL_SHIELD_HITS = sized(60, 30);
async function shieldKernelProjectile(h, { mode, name, need }) {
  const sh = await shieldTurret(h, mode, name, { x: 0, z: 12 }, need, 'front');
  if (!sh) return { values: { front: { gunnerShare: null } }, facts: {}, checks: {} };
  await startTelemetry(h, name);
  const r = await shieldSeries(h, sh, { round_: 'Bullet_20x138mm_AP', n: KERNEL_SHIELD_HITS, rand: seeded(27), label: 'front', need, minStops: 3, cap: 150 });
  const { gunnerShare, ...rest } = r;
  return {
    values: { front: { gunnerShare } },
    facts: { front: rest },
    checks: { kernelShieldStops: r.stops >= 3, kernelPierces: r.pens === r.stops, stoppedRoundsHitTurret: stoppedOnTurret([r]), ...onlyShieldDecides(mode, r) },
  };
}

// shield-other-pawn-untouched (Task 17): the shield's glue acts for a seated open-top gunner and for nobody else. A
// seeded colonist in marine armour held standing 3 cells east of the seated Flak 38's centre (beside the turret), and
// the gunner of a closed turret (Turret_30mmBMP2_Base, 12 cells east), each shot at from 12 cells north
// (launch_projectile, the range's Pirate launcher) until UNTOUCHED_HITS rounds hit the colonist, and UNTOUCHED_HITS rounds
// at the closed turret's gunner end. Checks, both modes, exact: bystanderUntouched and closedGunnerUntouched (no shield
// line names either pawn), bystanderHit (the colonist was hit: the rounds reached him). The brief's comparison with a
// run where the Flak 38's arc is 0 is not made: what the glue does is what it logs, and it logs nothing for them.
// shield-pawn-fire (Task 17 fix round 2): a pawn's own vanilla weapon at the seated Flak 38 gunner, as in play. The
// gunner's cell is a corner of the turret's own footprint (the Flak 38's interaction cell, south-east of its centre), so
// the turret's cells lie north and west of him and vanilla's shot report gives them as cover from those sides. A seeded
// Mercenary_Sniper of the player's faction (drafted: a hostile would draw the Flak 38's own fire), ordered to attack (AttackStatic) from 12 cells north of the gunner's
// cell (inside the Flak 38's 100 degree arc; the line crosses the turret) and from 12 cells west (outside it; the turret
// is the cover beside him), fires PAWN_FIRE_SHOTS shots each; then, from the north, a forced attack on the turret itself
// (PAWN_FIRE_TURRET_SHOTS). Per shot: the launch event's used target (|used=, the cover a missed shot is sent into),
// its impact, the shield's lines naming the gunner; the game's shot report (shot_report) before each series. Checks,
// without CE (exact unless said): shotReportNoOwnTurretInArc (from the north his own turret is not among the shot
// report's covers: the tooltip shows no cover from it), noShotSentAtOwnTurretInArc (no shot from the north has his own
// turret as its used target), shotReportOwnTurretOutsideArc (from the west it is: vanilla's cover acts there),
// coverShotsStrikeTurret (every west shot sent at the turret as cover struck the turret or the gunner, none the ground:
// rounds the game sends at the turret hit it), frontShieldStops (the shield stopped a north shot: about 1 in 2 of 30 shots
// are stopped by a working build, none only with all of them wide or over the shield, under 1e-6), turretDamagedByStops
// (the turret took a damage event for at least every stop), noStopOutsideArc (no shield line from the west), forced
// attack: forcedAttackHitsTurret (a shot aimed at the turret hit it; at 12 cells a rifle misses a 3x3 building rarely:
// none of PAWN_FIRE_TURRET_SHOTS under 1e-6). With CE (the Mercenary_Sniper's magazine refilled each chunk): only
// noStopOutsideArc; frontShieldStops is not one there (Combat Extended's aimed pawn shot passed over the shield in 30 of
// 30, docs/TODO.md 133); its shares are parity. Shares that hit the gunner from the north and
// from the west are parity. Task 20, parity only (no check): the same pawn with the vanilla assault rifle (Gun_AssaultRifle,
// taken up by the game's Equip job) from 28 cells north (rifleNorth28): a fairer picture than a sniper rifle at 12 cells.
const PAWN_FIRE_SHOTS = sized(60, 30);
const PAWN_FIRE_RIFLE = 'Gun_AssaultRifle';
const PAWN_FIRE_RIFLE_CELLS = 28;
const PAWN_FIRE_TURRET_SHOTS = sized(10);
const PAWN_FIRE_SEED = 7300;
async function pawnFireSeries(h, s, { mode, turret, at, seat, from, shots, targetId, label, need, weaponDef = null }) {
  // The shooter is the player's (a drafted Mercenary_Sniper under an ordered attack: a sniper rifle, accurate at 12 cells (a seeded Mercenary_Gunner carried a pump shotgun)): a hostile one would draw the Flak
  // 38's own fire. A forced attack shoots a friendly pawn as any other: the shot report and the verb's shot are the same.
  const shooter = await h.call('spawn_pawn', { kindDef: 'Mercenary_Sniper', faction: 'player', x: from.x, z: from.z, nearest: false, seed: PAWN_FIRE_SEED });
  await h.call('draft', { pawnId: shooter.id, on: true }).catch(() => {});
  // weaponDef (Task 20): the same pawn takes another weapon, laid on his cell, by the game's own Equip job.
  if (weaponDef) {
    const gun = await h.call('spawn_thing', { defName: weaponDef, x: from.x, z: from.z });
    await h.call('order_job', { pawnId: shooter.id, jobDef: 'Equip', targetId: gun.id });
    let held = null;
    for (let i = 0; i < 20 && held !== weaponDef; i++) {
      await h.tick(30);
      held = await read(h, `thing:${shooter.id}`, 'equipment.Primary.def.defName').catch(() => null);
    }
    if (held !== weaponDef) throw new SetupError(`${label}: the shooter did not take up ${weaponDef} (holds ${held})`);
  }
  const weapon = await read(h, `thing:${shooter.id}`, 'equipment.Primary.def.defName').catch(() => null);
  const report = await h.call('shot_report', { casterId: shooter.id, targetId }).catch((e) => ({ error: String(e.message ?? e) }));
  // With CE the weapon's magazine (CompAmmoUser) is refilled every chunk (his kind carries a few rounds): his shots are
  // not the case's to run out of.
  let magRoot = null;
  let magSize = null;
  if (mode === 'ce') {
    const comps = listOf(await read(h, `thing:${shooter.id}`, 'equipment.Primary.comps', 2).catch(() => []));
    const k = comps.findIndex((x) => /CompAmmoUser$/.test(String(x?.$class ?? '')));
    if (k >= 0) {
      magRoot = `equipment.Primary.comps[${k}]`;
      magSize = Number(await read(h, `thing:${shooter.id}`, `${magRoot}.MagSize`).catch(() => NaN));
    }
  }
  const refill = async () => { if (magRoot && Number.isFinite(magSize)) await h.call('set_member', { root: `thing:${shooter.id}`, path: `${magRoot}.curMagCountInt`, value: magSize }).catch(() => {}); };
  const cursor = await logCursor(h);
  await startTelemetry(h, `${label}`);
  let gunner = turret.gunner;
  const gunners = [gunner];
  const order = async () => h.call('order_job', { pawnId: shooter.id, jobDef: 'AttackStatic', targetId: targetId === turret.gunner ? gunner : targetId });
  await order();
  let launches = [];
  let ticked = 0;
  while (launches.length < shots && ticked < shots * 400) {
    await refill();
    const r = await h.call('tick_sample', { maxTicks: 60 });
    ticked += r.ticked;
    launches = (await allEvents(h, 'launch')).filter((e) => e.other_id === shooter.id && !isFragmentLaunch(e));
    if (targetId === turret.gunner) {
      await read(h, `thing:${gunner}`, 'health.hediffSet.Clear()').catch(() => {});
      if ((await pawnState(h, gunner)) !== 'up') {
        await h.call('destroy_thing', { id: gunner }).catch(() => {});
        const p = await h.call('spawn_pawn', { kindDef: 'Colonist', faction: 'player', x: at.x - 4, z: at.z - 3, seed: seat.seed });
        await h.call('pawn_apparel', { id: p.id, strip: true, wear: MARINE });
        const m = await h.call('man_turret', { id: turret.id, pawnId: p.id, timeoutTicks: 1500 });
        if (!m.manned) throw new SetupError(`${label}: the replacement gunner did not man the turret`);
        gunner = p.id;
        gunners.push(gunner);
        await h.call('set_member', { root: `thing:${turret.id}`, path: 'NonSnapTurretRot', value: 0 }).catch(() => {});
        await h.call('set_member', { root: `thing:${turret.id}`, path: 'top.CurRotation', value: 0 }).catch(() => {});
      }
      if ((await read(h, `thing:${shooter.id}`, 'CurJobDef.defName').catch(() => null)) !== 'AttackStatic') await order();
    }
  }
  launches = launches.slice(0, shots);
  await h.tick(60);
  await h.call('destroy_thing', { id: shooter.id }).catch(() => {});
  need(`${label}: shots the pawn fired`, shots, launches.length);
  const impacts = await allEvents(h, 'impact');
  const byId = new Map(impacts.map((e) => [e.id, e]));
  const turretUsed = new RegExp(`\\|used=[^|#]+#${turret.id}(\\||$)`);
  const out = { shooter: shooter.id, weapon, report, shots: launches.length, ticked, toGunner: 0, toTurret: 0, other: 0, none: 0, sentAtTurret: 0, sentAtTurretGround: 0, gunners: gunners.length, gunnerHitHeights: [] };
  for (const l of launches) {
    const imp = byId.get(l.id);
    const hit = imp?.other_id;
    if (gunners.includes(hit)) { out.toGunner++; if (mode === 'ce') out.gunnerHitHeights.push(round(imp.y, 2)); }
    else if (hit === turret.id) out.toTurret++;
    else if (imp) out.other++;
    else out.none++;
    if (turretUsed.test(String(l.detail ?? ''))) {
      out.sentAtTurret++;
      if (!(hit === turret.id || gunners.includes(hit))) out.sentAtTurretGround++;
    }
  }
  const lines = await shieldLines(h, cursor, gunners);
  out.stops = lines.length;
  out.turretDamageEvents = (await allEvents(h, 'damage')).filter((e) => e.id === turret.id).length;
  out.gunnerShare = round(out.toGunner / Math.max(1, out.toGunner + out.toTurret), 3);
  out.reportCoversTurret = Array.isArray(report?.covers) ? report.covers.some((c) => c.id === turret.id) : null;
  return out;
}
async function shieldPawnFire(h, { mode, name, need }) {
  const facts = {};
  // The Flak 38 faces north; its gunner's cell is (1, -1) from its centre. North: 12 cells north of his cell. West: 12
  // cells west of it.
  for (const [dir, o] of Object.entries({ north: { x: 1, z: 11 }, west: { x: -11, z: -1 } })) {
    const sh = await shieldTurret(h, mode, `${name}-${dir}`, o, need, dir);
    if (!sh) continue;
    const g = await h.thing(sh.turret.gunner);
    facts[dir] = { gunnerCell: g ? { x: g.x - sh.at.x, z: g.z - sh.at.z } : null, ...(await pawnFireSeries(h, sh.s, { ...sh, mode, shots: PAWN_FIRE_SHOTS, targetId: sh.turret.gunner, label: `${name}-${dir}`, need })) };
    if (dir === 'north') {
      const f = await pawnFireSeries(h, sh.s, { ...sh, mode, shots: PAWN_FIRE_TURRET_SHOTS, targetId: sh.turret.id, label: `${name}-turret`, need });
      facts.turret = f;
    }
  }
  // Parity only (Task 20): an ordinary rifle at a longer range, from the north (inside the arc), PAWN_FIRE_RIFLE_CELLS
  // cells from the gunner's cell: the same seeded pawn with the vanilla assault rifle instead of the sniper rifle.
  const far = await shieldTurret(h, mode, `${name}-rifle`, { x: 1, z: PAWN_FIRE_RIFLE_CELLS - 1 }, need, 'rifle');
  if (far) {
    const g = await h.thing(far.turret.gunner);
    facts.rifle = { cells: PAWN_FIRE_RIFLE_CELLS, gunnerCell: g ? { x: g.x - far.at.x, z: g.z - far.at.z } : null, ...(await pawnFireSeries(h, far.s, { ...far, mode, shots: PAWN_FIRE_SHOTS, targetId: far.turret.gunner, label: `${name}-rifle`, need, weaponDef: PAWN_FIRE_RIFLE })) };
  }
  const n = facts.north;
  const w = facts.west;
  const t = facts.turret;
  // With CE a pawn's aimed shot from the north was never stopped (30 of 30 struck the gunner, at heights recorded in
  // gunnerHitHeights; docs/TODO.md 133): the shield's stops from pawn fire are not a CE check, its shares are parity.
  const checks = { noStopOutsideArc: !!w && w.stops === 0 };
  if (mode !== 'ce') {
    Object.assign(checks, {
      frontShieldStops: !!n && n.stops >= 1,
      shotReportNoOwnTurretInArc: !!n && n.reportCoversTurret === false,
      noShotSentAtOwnTurretInArc: !!n && n.sentAtTurret === 0,
      shotReportNoOwnTurretOutsideArc: !!w && w.reportCoversTurret === false,
      hullStopsOutsideArc: !!w && w.toTurret >= 1 && w.stops === 0,
      turretDamagedByStops: !!n && n.turretDamageEvents >= n.stops,
      forcedAttackHitsTurret: !!t && t.toTurret >= 1,
    });
  }
  return { values: { north: { gunnerShare: n?.gunnerShare ?? null }, west: { gunnerShare: w?.gunnerShare ?? null }, rifleNorth28: { gunnerShare: facts.rifle?.gunnerShare ?? null } }, facts, checks };
}

const UNTOUCHED_HITS = sized(10);
async function shieldOtherPawnUntouched(h, { mode, name, need }) {
  const round_ = mode === 'ce' ? 'Bullet_556x45mmNATO_FMJ' : 'Bullet_AssaultRifle';
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const at = rangeCell(s.m, SPOT);
  const seat = await seededGunner(h, add(at, -4, -3));
  s.gunner = seat.id;
  const flak = await placeTurret(h, s, FLAK, { at, heading: 0 });
  const bmpAt = add(at, 12, 0);
  const closer = await seededGunner(h, add(bmpAt, -4, -3), SHIELD_SEED + 100);
  const bmp = await placeTurret(h, { ...s, gunner: closer.id }, 'Turret_30mmBMP2_Base', { at: bmpAt, heading: 0 });
  const by = add(at, 3, 0);
  const bystander = (await seededGunner(h, by, SHIELD_SEED + 200)).id;
  const held = await h.call('pawn_hold', { id: bystander, ticks: HOLD });
  if (!held.held) throw new SetupError(`pawn_hold did not hold ${bystander}`);
  const fromBy = add(by, 0, 12);
  await openLine(h, by, fromBy, 0);
  const bmpGunner = bmp.gunner;
  const bmpGunnerCell = (await h.thing(bmpGunner)) ?? null;
  const fromBmp = add(bmpAt, 0, 12);
  await startTelemetry(h, name);
  const cursor = await logCursor(h);
  const rand = seeded(37);
  const by_ = { hits: 0, tries: 0, onFlakGunner: 0, onFlak: 0, other: 0 };
  while (by_.hits < UNTOUCHED_HITS && by_.tries < UNTOUCHED_HITS * 6) {
    by_.tries++;
    const one = await launchOne(h, { def: round_, x: fromBy.x, z: fromBy.z, launcherId: s.pirate, targetId: bystander, height: 1.0, targetHeight: 0.45 + 0.4 * rand() }, 120);
    const hit = one.impact?.other_id;
    if (hit === bystander) by_.hits++;
    else if (hit === flak.gunner) by_.onFlakGunner++;
    else if (hit === flak.id) by_.onFlak++;
    else by_.other++;
    await settle(h, 3);
    await read(h, `thing:${bystander}`, 'health.hediffSet.Clear()').catch(() => {});
    if ((await pawnState(h, bystander)) !== 'up') throw new SetupError('shield-other-pawn-untouched: the bystander went down in marine armour');
  }
  need('rounds that hit the bystander', UNTOUCHED_HITS, by_.hits);
  const bm = { ended: 0, onGunner: 0, onTurret: 0, other: 0 };
  for (let i = 0; i < UNTOUCHED_HITS; i++) {
    const one = await launchOne(h, { def: round_, x: fromBmp.x, z: fromBmp.z, launcherId: s.pirate, targetId: bmpGunner, height: 1.0, targetHeight: 0.45 + 0.4 * rand() }, 120);
    if (one.end) bm.ended++;
    const hit = one.impact?.other_id;
    if (hit === bmpGunner) bm.onGunner++;
    else if (hit === bmp.id) bm.onTurret++;
    else bm.other++;
    await settle(h, 3);
  }
  need('rounds at the closed turret\'s gunner that ended', UNTOUCHED_HITS, bm.ended);
  const byLines = await shieldLines(h, cursor, [bystander]);
  const bmLines = await shieldLines(h, cursor, [bmpGunner]);
  const flakLines = await shieldLines(h, cursor, [flak.gunner]);
  return {
    facts: { bystander: by_, closedTurret: { ...bm, gunnerCell: bmpGunnerCell ? { x: bmpGunnerCell.x, z: bmpGunnerCell.z } : null }, linesNamingBystander: byLines.length, linesNamingClosedGunner: bmLines.length, linesNamingSeatedGunner: flakLines.length, round: round_ },
    checks: { bystanderHit: by_.hits >= 1, bystanderUntouched: byLines.length === 0, closedGunnerUntouched: bmLines.length === 0 },
  };
}

// ref-indirect: along the range's diagonal, from its south-west part. The launch speed is the shell's own (its
// `shotSpeed`, CE's projectile's and the kernel's, read while it flies: the telemetry's launch speed without CE is the
// def's, 0 for an overhead shell); the verb's ShotSpeed, read at the first launch, is a fact.
// It carries the plan's Task 15 cases indirect-charge and indirect-pattern as checks against its CE reference (a
// recording run has none to check against): indirectCharge (each distance's speed equal to CE's, its ticks of flight
// within 10% of CE's), indirectPattern (each distance's along-track SD x0.67-x1.5 of CE's, its cross-track SD x0.67-x1.5
// of CE's or under 0.3 cells).
async function shellSpeeds(h, since, speeds) {
  const fresh = await allEvents(h, 'launch', since.seq);
  if (fresh.length) since.seq = fresh[fresh.length - 1].seq;
  for (const e of fresh) {
    if (speeds.has(e.id) || isFragmentLaunch(e)) continue;
    const v = Number(await read(h, `thing:${e.id}`, 'shotSpeed').catch(() => NaN));
    speeds.set(e.id, v);
  }
}
function indirectChecks(values, ref) {
  if (!ref) return { indirectCharge: true, indirectPattern: true, note: 'no CE reference (recording): nothing to check against' };
  const out = { indirectCharge: true, indirectPattern: true, rows: {} };
  for (const d of Object.keys(ref)) {
    const v = values[d] ?? {};
    const r = ref[d];
    const charge = v.speed === r.speed && Number.isFinite(v.flightTicks) && Math.abs(v.flightTicks - r.flightTicks) <= 0.1 * r.flightTicks;
    const ratio = (a, b) => (Number.isFinite(a) && b > 0 ? a / b : NaN);
    const along = ratio(v.alongSd, r.alongSd);
    const cross = ratio(v.crossSd, r.crossSd);
    const pattern = along >= 0.67 && along <= 1.5 && ((cross >= 0.67 && cross <= 1.5) || v.crossSd < 0.3);
    out.indirectCharge = out.indirectCharge && charge;
    out.indirectPattern = out.indirectPattern && pattern;
    out.rows[d] = { charge, pattern, alongRatio: round(along, 3), crossRatio: round(cross, 3) };
  }
  return out;
}
// The three distances fire at once (fireMany), from three turrets on parallel diagonals 11 cells apart (the 220-cell
// one from the range's south-west corner), each manned by one of the range's gunners, all set to Shooting 10 (the range's
// gunners have no trait and no hediff), each shell the turret's own: until Task 15 one turret fired at a time.
const INDIRECT_SPOTS = { 60: { x: -99, z: -77 }, 150: { x: -77, z: -99 }, 220: { x: -88, z: -88 } };
async function refIndirect(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  const s = await range(h, mode);
  const gunners = (s.m.gunners ?? []).map((g) => g.id);
  await dropColonists(h, s.m, gunners);
  const groups = [];
  for (const [j, d] of [60, 150, 220].entries()) {
    const g = gunners[j];
    const sk = (await read(h, `thing:${g}`, 'skills.skills', 2)).findIndex((x) => /Shooting$/.test(String(x.def)));
    await h.call('set_member', { root: `thing:${g}`, path: `skills.skills[${sk}].levelInt`, value: 10 });
    const at = rangeCell(s.m, INDIRECT_SPOTS[d]);
    const k = Math.round(d / Math.SQRT2);
    const cell = add(at, k, k);
    if (cell.x >= s.m.origin.x + s.m.size - 3 || cell.z >= s.m.origin.z + s.m.size - 3) throw new SetupError(`ref-indirect: the ${d}-cell target (${cell.x},${cell.z}) is off the range`);
    await openArea(h, cell, 1);
    const turret = await placeTurret(h, { ...s, gunner: g }, GCT_INDIRECT, { at, heading: 45, lines: [cell] });
    groups.push({ turret, cell, shots: INDIRECT_SHOTS, d, at });
  }
  const speeds = new Map();
  const since = { seq: 0 };
  const verbShotSpeed = {};
  const onChunk = async (hh) => {
    await shellSpeeds(hh, since, speeds);
    for (const g of groups) if (verbShotSpeed[g.d] === undefined && speeds.size) verbShotSpeed[g.d] = Number(await read(hh, `thing:${g.turret.id}`, 'AttackVerb.ShotSpeed').catch(() => NaN));
  };
  const { results, ticked } = await fireMany(h, groups, { name, shotGap: 300, limit: 120000, flightLimit: 1500, onChunk });
  for (const [j, g] of groups.entries()) {
    const r = results[j];
    const d = g.d;
    needShots(need, `${d} cells`, r);
    const own = r.shots.map((x) => speeds.get(x.id));
    need(`${d} cells: shells whose speed was read`, r.shots.length, own.filter(Number.isFinite).length);
    values[`d${d}`] = { speed: median(own), flightTicks: median(r.shots.map((x) => x.flightTicks)), alongSd: stats(r.shots.map((x) => x.along)).sd, crossSd: stats(r.shots.map((x) => x.crossRaw)).sd };
    facts[`d${d}`] = { distance: round(dist(g.at, g.cell), 1), n: r.shots.length, ended: r.shots.filter((x) => x.end).length, alongMean: stats(r.shots.map((x) => x.along)).mean, crossMean: stats(r.shots.map((x) => x.crossRaw)).mean, speeds: [...new Set(own)], telemetrySpeeds: [...new Set(r.shots.map((x) => x.speed))], verbShotSpeed: verbShotSpeed[d] ?? null };
  }
  facts.ticks = ticked;
  const ref = RECORD ? null : readReference().cases?.['ref-indirect']?.values ?? null;
  const c = indirectChecks(values, ref);
  facts.indirectChecks = c;
  // indirectSpreadSane (functional): at each distance the shells scatter (along SD above 0) and none lands
  // INDIRECT_SANE_MAX cells or more from its cell along or across (CE's SDs 0.14-1.9 cells).
  const sane = Object.fromEntries(results.map((r, j) => [`d${groups[j].d}`, Number.isFinite(values[`d${groups[j].d}`].alongSd) && values[`d${groups[j].d}`].alongSd > 0 && r.shots.every((x) => Number.isFinite(x.along) && Math.abs(x.along) < INDIRECT_SANE_MAX && Math.abs(x.crossRaw) < INDIRECT_SANE_MAX)]));
  facts.indirectSpreadSane = sane;
  return { values, facts, checks: { indirectCharge: c.indirectCharge, indirectSpreadSane: Object.values(sane).every(Boolean) }, parity: { indirectPattern: c.indirectPattern } };
}
const INDIRECT_SANE_MAX = 20;

// ------------------------------------------------------------------ indirect fire on one map (phase 5 Task 15)

// A salvo of indirect turrets side by side (INDIRECT_ROW of them, INDIRECT_ROW_GAP cells apart, west to east, centred on
// `at`), each manned by one of the range's three gunners, all three set to Shooting 10 (the range's gunners have no trait
// and no hediff), each aimed at the ground cell `distance` north of it. Returns the groups for fireMany.
const INDIRECT_ROW = 3;
const INDIRECT_ROW_GAP = 16;
async function indirectRow(h, s, def, at, distance, shots) {
  const groups = [];
  const gunners = (s.m.gunners ?? []).map((g) => g.id);
  if (gunners.length < INDIRECT_ROW) throw new SetupError(`the range has ${gunners.length} gunners, not ${INDIRECT_ROW}`);
  for (let i = 0; i < INDIRECT_ROW; i++) {
    const g = gunners[i];
    const k = (await read(h, `thing:${g}`, 'skills.skills', 2)).findIndex((x) => /Shooting$/.test(String(x.def)));
    if (k < 0) throw new SetupError(`gunner ${g} has no Shooting skill record`);
    await h.call('set_member', { root: `thing:${g}`, path: `skills.skills[${k}].levelInt`, value: 10 });
    const p = add(at, (i - (INDIRECT_ROW - 1) / 2) * INDIRECT_ROW_GAP, 0);
    const cell = add(p, 0, distance);
    await openArea(h, cell, 1);
    const turret = await placeTurret(h, { ...s, gunner: g }, def, { at: p, heading: 0, lines: [] });
    groups.push({ turret, cell, shots });
  }
  return groups;
}

// The light penalty extension of the direct GCT's gun (Turret_155mmGCT_Weapon: the defaults, litPenaltyMultiplier 0,
// darkPenaltyMultiplier 1) added to the indirect GCT's gun def (Turret_155mmGCT_indirect_Weapon, where AMC's light
// penalty looks first; no indirect gun has one) for `fn`: a new modExtensions list of the def's own extensions and that
// one (set_member's `from`), put back afterwards as a list of its own extensions only, read back (their count and
// classes; a def that cannot be put back stops the script, as restoreRound does). The gun defs are reached through the
// guns of turrets spawned on `at` and destroyed at once (the turret's `Gun`, CE's and the kernel's).
const LIGHT_EXT = 'TurretLightPenaltyExtension';
async function withLightExtension(h, at, fn) {
  return withBorrowedExtension(h, at, { from: GCT, to: GCT_INDIRECT, list: 'Gun.def.modExtensions', cls: LIGHT_EXT, fields: ['litPenaltyMultiplier', 'darkPenaltyMultiplier', 'pitchDarkGlowThreshold'] }, fn);
}
// withBorrowedExtension: the extension of class `cls` of `from`'s def list (`list`: 'Gun.def.modExtensions' for the gun
// def, 'def.modExtensions' for the turret def) added to `to`'s same list for `fn`, then put back and read back (as
// withLightExtension above says). Returns {ext (the `fields` of the borrowed extension), result}.
async function withBorrowedExtension(h, at, { from, to, list, cls, fields = [] }, fn) {
  const extClasses = async (id) => {
    // A def without extensions has none (null): read as null and put back as null.
    const n = await read(h, `thing:${id}`, `${list}.Count`).catch(() => null);
    if (n === null || n === undefined) return null;
    const out = [];
    for (let i = 0; i < n; i++) out.push((await h.call('read_object', { root: `thing:${id}`, path: `${list}[${i}]`, depth: 0 })).type);
    return out;
  };
  // Both turrets stand at once while the list is made (the source 8 cells east of `at`).
  const dAt = add(at, 8, 0);
  await openArea(h, at, 3);
  await openArea(h, dAt, 3);
  const d = (await h.call('spawn_thing', { defName: from, x: dAt.x, z: dAt.z, faction: 'player' })).id;
  const i = (await h.call('spawn_thing', { defName: to, x: at.x, z: at.z, faction: 'player' })).id;
  let before;
  const ext = {};
  try {
    const own = (await extClasses(d)) ?? [];
    const k = own.findIndex((c) => c.endsWith(cls));
    if (k < 0) throw new SetupError(`${from} has no ${cls} in ${list}: ${own.join(', ')}`);
    const e = `${list}[${k}]`;
    for (const f of fields) ext[f] = await read(h, `thing:${d}`, `${e}.${f}`);
    before = await extClasses(i);
    if ((before ?? []).some((c) => c.endsWith(cls))) throw new SetupError(`${to} has a ${cls} already`);
    const value = (before ?? []).map((_, j) => ({ from: { root: `thing:${i}`, path: `${list}[${j}]` } }));
    value.push({ from: { root: `thing:${d}`, path: e } });
    await h.call('set_member', { root: `thing:${i}`, path: list, value });
    const now = await extClasses(i);
    if (!now || now.length !== (before ?? []).length + 1 || !now[now.length - 1].endsWith(cls)) throw new Error(`withBorrowedExtension: ${to}'s ${list} reads ${now} after the extension was added`);
  } finally {
    await h.call('destroy_thing', { id: d }).catch(() => {});
    await h.call('destroy_thing', { id: i }).catch(() => {});
  }
  const restore = async () => {
    await openArea(h, at, 3);
    const r = (await h.call('spawn_thing', { defName: to, x: at.x, z: at.z, faction: 'player' })).id;
    try {
      await h.call('set_member', { root: `thing:${r}`, path: list, value: before === null ? null : before.map((_, j) => ({ from: { root: `thing:${r}`, path: `${list}[${j}]` } })) });
      return await extClasses(r);
    } finally {
      await h.call('destroy_thing', { id: r }).catch(() => {});
    }
  };
  try {
    return { ext, result: await fn() };
  } finally {
    let now = null;
    try { now = await restore(); } catch (e) { now = [`error: ${e.message}`]; }
    if (JSON.stringify(now) !== JSON.stringify(before)) throw new Error(`withBorrowedExtension: ${to}'s ${list} reads ${JSON.stringify(now)} after the restore, not ${JSON.stringify(before)}. The def keeps the extension in this game: every later case is wrong.`);
  }
}

// indirect-night (area indirect; both modes; compared with CE, band +-50% on the ratios). The brief asked for the
// opposite: along-track SD at night at least 1.5 x the day's for a gun whose darkPenaltyMultiplier is 1, the visibility
// shift of R-CE 1.3 moving the landing point along the line of fire. With CE and AMC it does not: Combat Extended's
// ShiftTarget draws the range estimate once per burst and sets the aim point's distance to it after adding the
// circular vector (visibility, circularError, indirectFirePenalty), so that vector turns only the shot's direction, which
// AMC replaces with the barrel's (R-CE finding 1); no indirect gun carries a TurretLightPenaltyExtension. The
// controller's ruling (Task 15): no visibility term on the landing point, established by this case's CE reference
// first. So: Turret_155mmGCT_indirect_Base, a row of INDIRECT_ROW turrets (Shooting-10 gunners) at ground cells
// NIGHT_DISTANCE (60, ref-indirect's nearest: in sight and within 75 cells, where CE's report keeps its light and weather
// shifts) north, NIGHT_SHOTS shells per turret and condition: from 10:00 clear (day), from 22:00 (night; the date
// shifted as ref-dark-rain does, and held between 22:00 and 23:30 while the row fires) and from 10:00 in rain (set
// again every chunk, as ref-dark-rain does); then the night again with the direct GCT's gun's TurretLightPenaltyExtension
// (darkPenaltyMultiplier 1) added to the indirect GCT's gun def (withLightExtension; in the day its lit multiplier, 0,
// and the day's full glow leave nothing to compare, so its night is set against the plain day). Values: the night/day
// and rain/day ratios of the along-track SD of all the row's shells. Checks, both modes: each ratio at most 1.5;
// parity: each within 25% of 1 (nightWithin25, rainWithin25, lightExtensionWithin25). The sky's glow is sampled every 600 ticks (facts).
const NIGHT_DISTANCE = 60;
const NIGHT_SHOTS = sized(20, 10);
async function indirectNightRun(h, mode, name, need, label, hour, rain) {
  const s = await range(h, mode);
  const gunners = (s.m.gunners ?? []).map((g) => g.id);
  await dropColonists(h, s.m, gunners);
  const hr = await setHour(h, gunners[0], hour);
  const setRain = async (hh) => { for (const p of ['curWeather', 'lastWeather']) await hh.call('set_member', { root: 'static:Verse.Find', path: `CurrentMap.weatherManager.${p}`, value: 'Rain' }); };
  if (rain) await setRain(h);
  const groups = await indirectRow(h, s, GCT_INDIRECT, rangeCell(s.m, { x: 0, z: -80 }), NIGHT_DISTANCE, NIGHT_SHOTS);
  await h.tick(60);
  const sky = [await glow(h)];
  // Every chunk: the rain set again, the sky's glow sampled, and a night held between 22:00 and 23:30 (the hour set back
  // to 22:00 when it passes 23:30), so every night shell is fired in the dark.
  const onChunk = async (hh, ticked) => {
    if (rain) await setRain(hh);
    if (hour >= 20 && (await hourFloat(hh, gunners[0])) > 23.5) await setHour(hh, gunners[0], 22);
    if (ticked % 600 === 0) sky.push(await glow(hh));
  };
  const { results, ticked } = await fireMany(h, groups, { name: `${name}-${label}`, onChunk });
  const shots = results.flatMap((r) => r.shots);
  for (const [j, r] of results.entries()) needShots(need, `${label} turret ${j + 1}`, r);
  return { sd: stats(shots.map((x) => x.along)).sd, facts: { hour: hr, hourAfter: round(await hourFloat(h, gunners[0]), 2), sky: { first: sky[0], min: Math.min(...sky), max: Math.max(...sky), samples: sky.length }, weather: await read(h, 'static:Verse.Find', 'CurrentMap.weatherManager.curWeather').catch(() => null), alongMean: stats(shots.map((x) => x.along)).mean, crossSd: stats(shots.map((x) => x.crossRaw)).sd, n: shots.length, ticks: ticked, speeds: [...new Set(shots.map((x) => x.speed))] } };
}
async function indirectNight(h, { mode, name, need }) {
  const facts = {};
  const sd = {};
  for (const [label, hour, rain] of [['day', 10, false], ['night', 22, false], ['rain', 10, true]]) {
    const r = await indirectNightRun(h, mode, name, need, label, hour, rain);
    sd[label] = r.sd;
    facts[label] = { alongSd: r.sd, ...r.facts };
  }
  const s0 = await range(h, mode);
  const lit = await withLightExtension(h, rangeCell(s0.m, { x: 40, z: 40 }), async () => {
    const out = {};
    const r = await indirectNightRun(h, mode, name, need, 'light-night', 22, false);
    out.night = { alongSd: r.sd, ...r.facts };
    return out;
  });
  facts.lightExtension = { ext: { lit: lit.ext.litPenaltyMultiplier, dark: lit.ext.darkPenaltyMultiplier, threshold: lit.ext.pitchDarkGlowThreshold }, ...lit.result };
  const ratio = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && b > 0 ? round(a / b, 3) : null);
  const values = {
    gct: { nightOverDay: ratio(sd.night, sd.day), rainOverDay: ratio(sd.rain, sd.day) },
    gctLightExtension: { nightOverDay: ratio(lit.result.night.alongSd, sd.day) },
  };
  // Functional (every run): neither night, rain nor the light extension widens the shells grossly (each ratio at most
  // 1.5, ref-dark-rain's form: a light or weather penalty of CE's size for other weapons crosses it). Parity: each ratio
  // within 25 % of 1 (the brief's statement, too fine for a gate-sized sample of two SDs).
  const within25 = (x) => Number.isFinite(x) && x >= 0.75 && x <= 1.25;
  const notWider = (x) => Number.isFinite(x) && x <= 1.5;
  return {
    values,
    facts,
    checks: { nightNotWidened: notWider(values.gct.nightOverDay), rainNotWidened: notWider(values.gct.rainOverDay), lightExtensionNotWidened: notWider(values.gctLightExtension.nightOverDay) },
    parity: { nightWithin25: within25(values.gct.nightOverDay), rainWithin25: within25(values.gct.rainOverDay), lightExtensionWithin25: within25(values.gctLightExtension.nightOverDay) },
  };
}

// The roof over a cell of the current map (the RoofGrid's own array): a RoofDef name, or null.
async function roofAt(h, m, c) {
  const v = await read(h, 'static:Verse.Find', `CurrentMap.roofGrid.roofGrid[${c.z * m.mapSize.x + c.x}]`).catch(() => null);
  return v === null || v === undefined ? null : String(v).replace(/^RoofDef:/, '');
}
const cellOf = (p) => ({ x: Math.floor(p.x), z: Math.floor(p.z) });
const inRect = (c, r) => c.x >= r.x && c.x < r.x + r.w && c.z >= r.z && c.z < r.z + r.h;

// indirect-over-walls (plain, both modes): walls range, Turret_155mmGCT_indirect_Base, manned, 45 cells south of the
// centre, at a held hostile OVER_WALL_BEHIND cells north of wallFar (the open cell just behind the far wall line; the
// near walls, the sandbags and the far walls stand on the line), one burst (OVER_WALL_SHOTS): targetHit (a damage event
// on the hostile: the shells came down beyond the walls), noShellOnWall (no shell's impact is on a wall or a sandbag),
// noWallInTheWay (no shell ended short of the far wall line); facts.alongs: each shell's along-track error.
// OVER_WALL_BEHIND (docs/TODO.md 130): the burst's second shell comes down short every time, the mounted recoil's jolt on
// shot 2 raising the high arc: 2.73 to 3.13 cells short with CE (7 runs), 2.54 to 3.84 without (19 runs on two builds;
// the shortfall is fixed per build within about 0.5, the game's random state at load depending on the DLL). At 3 cells
// behind wallFar (the case until 2026-12-07) a shortfall over 3.5 put it on the wall line's cell. The target's centre
// must lie the largest shortfall measured (3.84) plus a margin of 2 cells beyond wallFar's cell start (the far edge of
// the wall line): 3.84 + 2 = 5.84 there, and the centre of the cell n north of wallFar is n + 0.5 beyond it, so n = 6
// (6.5: 2.66 cells of margin).
const OVER_WALL_SHOTS = 3;
const OVER_WALL_BEHIND = 6;
async function indirectOverWalls(h, { mode, name, need }) {
  const s = await range(h, mode, 'walls');
  await dropColonists(h, s.m, [s.gunner]);
  const far = s.m.cells.wallFar;
  const target = add(far, 0, OVER_WALL_BEHIND);
  await openArea(h, target, 1);
  const at = rangeCell(s.m, { x: 0, z: -45 });
  const turret = await placeTurret(h, s, GCT_INDIRECT, { at, heading: 0, lines: [] });
  const r = await fireAndCollect(h, { turret, target: { cell: target, pawn: true }, shots: OVER_WALL_SHOTS, shotGap: 300, name, flightLimit: 1500, limit: 20000 });
  needShots(need, 'shells', r);
  const structureCells = Object.values(s.m.structures ?? {}).flatMap((x) => x.cells ?? []);
  const isStructure = (c) => structureCells.some((q) => q.x === c.x && q.z === c.z);
  const struck = [];
  for (const x of r.shots) {
    if (x.hit === null) continue;
    const t = await h.thing(x.hit).catch(() => null);
    struck.push({ id: x.hit, def: t?.def ?? null, cell: t ? { x: t.x, z: t.z } : null });
  }
  const dmg = await damageLog(h);
  const onTarget = dmg.filter((d) => r.targets.includes(d.victim));
  const farLine = s.m.structures.wallFar.cells[0].z;
  return {
    checks: {
      targetHit: onTarget.length > 0,
      noShellOnWall: struck.every((x) => !/^(Wall|Sandbags)$/.test(String(x.def))) && r.shots.every((x) => !x.end || !isStructure(cellOf(x.end))),
      noWallInTheWay: r.shots.every((x) => x.end && cellOf(x.end).z > farLine),
    },
    facts: { target, farLine, alongs: r.shots.map((x) => x.along), ends: r.shots.map((x) => ({ end: x.end, along: x.along, crossRaw: x.crossRaw, hit: x.hit, flightTicks: x.flightTicks })), struck, damageOnTarget: onTarget.map((d) => `${d.def}:${round(d.amount, 1)}`), targets: r.targets },
  };
}

// indirect-roofs (plain, both modes): walls range. Turret_155mmGCT_indirect_Base, manned, 40 cells south of each roof,
// ordered onto its centre, ROOF_SHOTS shells (fireMany: the turret is removed after them): under the thin rock roof
// (9x9 RoofRockThin, nothing under it) thinLanded (at least one shell came down under it), thinCollapsed (every such
// cell has no roof afterwards), thinExploded (an explosion within 2 cells of every such shell's end); under the thick
// rock roof (the 9x9 room of granite walls, a held hostile in it; the roof taken off for the order and put back over the
// room and a ring round it while the shell flies, as CE does not fire at a cell under a thick roof; one shell: the
// burst's next would be fired 300 ticks later at a target the roof hides again) thickLanded (a shell
// came down on a cell under the thick roof), thickNoExplosion (no explosion within 3 cells of any such shell's end),
// thickNoDamage (no damage event on the hostile or the room's walls while the shells came down: facts.allDamage lists
// every damage event). Then the turret
// under a roof (RoofConstructed set over it and 2 cells round) ordered onto a cell 40 north: roofedNoShot (no launch in
// ROOFED_TICKS), roofedSays (its inspect string names the roof: vanilla's "Cannot fire: Roofed").
const ROOF_SHOTS = 3;
const ROOFED_TICKS = 1200;
async function indirectRoofs(h, { mode, name, need }) {
  const s = await range(h, mode, 'walls');
  await dropColonists(h, s.m, [s.gunner]);
  const st = s.m.structures;
  const facts = {};
  const checks = {};
  const phase = async (label, rect, centre, extra, onLaunched = null, shots = ROOF_SHOTS) => {
    const at = add(centre, 0, -40);
    const turret = await placeTurret(h, s, GCT_INDIRECT, { at, heading: 0, lines: [] });
    const before = await roofAt(h, s.m, centre);
    // onLaunched runs once, in the chunk where every shell of the burst has been launched (they are all in the air).
    let seen = 0;
    let done = false;
    const since = { seq: 0 };
    const onChunk = async (hh) => {
      if (!onLaunched || done) return;
      const fresh = (await allEvents(hh, 'launch', since.seq));
      if (fresh.length) since.seq = fresh[fresh.length - 1].seq;
      seen += fresh.filter((e) => !isFragmentLaunch(e) && (e.other_id === turret.id || e.other_id === turret.gunner)).length;
      if (seen >= shots) { done = true; await onLaunched(hh); }
    };
    const { results } = await fireMany(h, [{ turret, cell: centre, shots }], { name: `${name}-${label}`, limit: 6000, onChunk });
    const r = results[0];
    needShots(need, label, r);
    const expl = await explosionLog(h);
    const dmg = await damageLog(h);
    const shells = [];
    for (const x of r.shots) {
      const c = x.end ? cellOf(x.end) : null;
      const roofAfter = c ? await roofAt(h, s.m, c) : null;
      shells.push({ end: x.end, cell: c, under: c ? (label === 'thick' ? roofAfter === 'RoofRockThick' : inRect(c, rect)) : false, roofAfter, kind: x.impact ? 'impact' : 'destroy', explosionsNear: x.end ? expl.filter((e) => Math.hypot(e.x - x.end.x, e.z - x.end.z) <= 3).length : 0, explosionsWithin2: x.end ? expl.filter((e) => Math.hypot(e.x - x.end.x, e.z - x.end.z) <= 2).length : 0 });
    }
    facts[label] = { roofAtCentreBefore: before, shells, explosions: expl.length, allDamage: dmg.map((d) => `${d.victimDef}#${d.victim}:${d.def}:${round(d.amount, 1)}`), ...(extra ? await extra(dmg) : {}) };
    // The turret's gunner goes back to the next turret.
    return { shells, dmg };
  };
  const thinRect = st.thinRoof.rect;
  const thin = await phase('thin', thinRect, st.thinRoof.centre);
  const thinUnder = thin.shells.filter((x) => x.under);
  checks.thinLanded = thinUnder.length > 0;
  checks.thinCollapsed = thinUnder.length > 0 && thinUnder.every((x) => x.roofAfter === null);
  checks.thinExploded = thinUnder.length > 0 && thinUnder.every((x) => x.explosionsWithin2 > 0);
  const room = st.thickRoofRoom;
  const roomCentre = room.centre;
  const hostile = await spawnHeld(h, roomCentre);
  const roomWalls = new Set();
  for (const c of room.walls ?? room.cells ?? []) for (const t of (await h.call('things_near', { x: c.x, z: c.z, radius: 0, def: 'Wall' })).things ?? []) roomWalls.add(t.id);
  // With CE a turret does not fire at a cell under a thick roof (the kernel does: docs/TODO.md 124), so the room's roof is
  // taken off for the order and put back (radius 6: the 9x9 room and a ring round it) once the burst's shells are all in
  // the air: what is tested is how a shell comes down on a thick roof.
  const ROOF_RADIUS = 6;
  await h.call('set_roof', { x: roomCentre.x, z: roomCentre.z, radius: ROOF_RADIUS, roof: 'none' });
  const thick = await phase('thick', room.rect, roomCentre, null, async (hh) => { await hh.call('set_roof', { x: roomCentre.x, z: roomCentre.z, radius: ROOF_RADIUS, roof: 'RoofRockThick' }); }, 1);
  const thickUnder = thick.shells.filter((x) => x.under);
  checks.thickLanded = thickUnder.length > 0;
  checks.thickNoExplosion = thickUnder.length > 0 && thickUnder.every((x) => x.explosionsNear === 0);
  checks.thickNoDamage = thick.dmg.every((d) => d.victim !== hostile && !roomWalls.has(d.victim));
  facts.thick.roomWalls = roomWalls.size;
  // The turret under a roof.
  const at = rangeCell(s.m, { x: 0, z: -60 });
  const turret = await placeTurret(h, s, GCT_INDIRECT, { at, heading: 0, lines: [] });
  await h.call('set_roof', { x: at.x, z: at.z, radius: turret.half + 2, roof: 'RoofConstructed' });
  await startTelemetry(h, `${name}-roofed`);
  const cell = add(at, 0, 40);
  let order = 'ok';
  try { await h.call('turret_order_attack', { id: turret.id, x: cell.x, z: cell.z }); } catch (e) { order = e.message; }
  await h.tick(ROOFED_TICKS);
  const launches = (await allEvents(h, 'launch')).filter((e) => e.other_id === turret.id || e.other_id === turret.gunner);
  const inspect = String(await read(h, `thing:${turret.id}`, 'GetInspectString()').catch(() => ''));
  checks.roofedNoShot = launches.length === 0;
  checks.roofedSays = /roof/i.test(inspect);
  facts.roofed = { order, launches: launches.length, roof: await roofAt(h, s.m, at), inspect };
  return { checks, facts };
}

// indirect-min-range (plain, both modes): flat range, Turret_155mmGCT_indirect_Base (minimum range 25), manned, no
// order: a held hostile 15 cells north is not engaged in MIN_RANGE_TICKS (notEngaged: no launch, the turret's current
// target never the hostile); a forced order onto the cell 15 north is refused with the game's message (orderRefused: the
// harness's turret_order_attack reports the rejection, no forced target afterwards; refusedWithMessage: a live message
// names the minimum range); then a held hostile 40 cells north is engaged (farEngaged: a launch at it within
// MIN_RANGE_TICKS), so the turret was able to fire all along.
const MIN_RANGE_TICKS = 1500;
async function indirectMinRange(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const at = rangeCell(s.m, SPOT);
  const turret = await placeTurret(h, s, GCT_INDIRECT, { at, heading: 0, lines: [] });
  const minRange = Number(await read(h, `thing:${turret.id}`, 'AttackVerb.verbProps.minRange'));
  await startTelemetry(h, name);
  const near = await spawnHeld(h, add(at, 0, 15));
  let targeted = false;
  for (let t = 0; t < MIN_RANGE_TICKS; t += 60) {
    await h.tick(60);
    const cur = await read(h, `thing:${turret.id}`, 'CurrentTarget.Thing.thingIDNumber').catch(() => null);
    if (cur === near) targeted = true;
  }
  const nearLaunches = (await allEvents(h, 'launch')).filter((e) => e.target_id === near);
  await h.call('destroy_thing', { id: near });
  const cell = add(at, 0, 15);
  let order = null;
  try { await h.call('turret_order_attack', { id: turret.id, x: cell.x, z: cell.z }); order = 'accepted'; } catch (e) { order = e.message; }
  const forced = await read(h, `thing:${turret.id}`, 'ForcedTarget.IsValid').catch(() => null);
  const messages = listOf(await read(h, 'static:Verse.Messages', 'liveMessages', 2).catch(() => [])).map((m) => String(m?.text ?? ''));
  const far = await spawnHeld(h, add(at, 0, 40));
  let farLaunches = [];
  for (let t = 0; t < MIN_RANGE_TICKS && !farLaunches.length; t += 60) {
    await h.tick(60);
    farLaunches = (await allEvents(h, 'launch')).filter((e) => e.target_id === far);
  }
  need('a shot at the hostile beyond the minimum range', 1, farLaunches.length);
  return {
    checks: {
      notEngaged: nearLaunches.length === 0 && !targeted,
      orderRefused: order !== 'accepted' && forced === false,
      refusedWithMessage: messages.some((t) => /minimum/i.test(t)),
      farEngaged: farLaunches.length > 0,
    },
    facts: { minRange, nearLaunches: nearLaunches.length, targeted, order, forcedAfter: forced, messages: messages.slice(-5), farLaunches: farLaunches.length },
  };
}

// indirect-save-load (plain, without CE: with CE a shell saved in flight is destroyed on its first tick after the load,
// docs/TODO.md 110): flat range, Turret_155mmGCT_indirect_Base, manned, ordered onto the ground cell 60 north; at its
// first launch the turret is removed (one shell), the game is saved SAVE_AFTER ticks later; the shell flies on to its end
// (the unsaved twin), then the save is loaded and it flies on again: it ends within 2 ticks and 1 cell of its twin, the
// same way (an impact both times), and the loaded game is at the save's tick.
const SAVE_AFTER = 200;
async function indirectSaveLoad(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const at = rangeCell(s.m, SPOT);
  const cell = add(at, 0, 60);
  await openArea(h, cell, 1);
  const turret = await placeTurret(h, s, GCT_INDIRECT, { at, heading: 0, lines: [] });
  await startTelemetry(h, `${name}-unsaved`);
  await h.call('turret_order_attack', { id: turret.id, x: cell.x, z: cell.z });
  const r = await h.call('tick_sample', { maxTicks: 3000, until: { event: 'launch' }, events: ['launch'] });
  const l = (r.events ?? []).find((e) => e.type === 'launch') ?? null;
  await h.call('destroy_thing', { id: turret.id }).catch(() => {});
  need('a shell launched', 1, l ? 1 : 0);
  if (!l) return { checks: {}, facts: { sample: r } };
  await h.tick(SAVE_AFTER);
  const save = `amc_indirect_save_${Date.now()}`;
  await h.call('save_game', { name: save });
  const savedAt = (await h.call('status')).ticksGame;
  const runTo = async () => {
    for (let t = 0; t < 1200; t += 10) {
      await h.tick(10);
      const e = await endsOf(h, l.id);
      const x = e.impact ?? e.destroy;
      if (x) return { tick: x.tick, x: round(x.x, 3), z: round(x.z, 3), type: x.type, hit: x.other_id };
    }
    return null;
  };
  const unsaved = await runTo();
  await h.call('load_save', { name: save });
  await waitPlaying(h, { intervalMs: 25 });
  const loadedAt = (await h.call('status')).ticksGame;
  await startTelemetry(h, `${name}-loaded`);
  const loaded = await runTo();
  need('the unsaved shell ended', 1, unsaved ? 1 : 0);
  need('the loaded shell ended', 1, loaded ? 1 : 0);
  const dTicks = unsaved && loaded ? Math.abs(unsaved.tick - loaded.tick) : null;
  const dCells = unsaved && loaded ? round(Math.hypot(unsaved.x - loaded.x, unsaved.z - loaded.z), 3) : null;
  return {
    checks: {
      loadedAtSaveTick: loadedAt === savedAt,
      sameTick: dTicks !== null && dTicks <= 2,
      samePlace: dCells !== null && dCells <= 1,
      sameEnd: !!unsaved && !!loaded && unsaved.type === loaded.type && unsaved.type === 'impact',
    },
    facts: { launchTick: l.tick, savedAt, loadedAt, unsaved, loaded, dTicks, dCells },
  };
}

// indirect-range-estimate (plain, both modes): flat range, Turret_155mmGCT_indirect_Base (bursts of 3), manned, ordered onto
// the ground cell 150 north, ESTIMATE_BURSTS bursts; the verb's range estimate read every tick with the launches
// (tick_sample: with CE its estimatedTargDist less the distance from the turret's cell to the target's, as its report
// reckons it; without CE the kernel verb's burstRangeError). As built: sameInBurst (every shell of a burst launched with
// its burst's first shell's error), newPerBurst (each burst's error differs from the burst before), errorWithinShift
// (every error within the gun's distShift, 0.17 cells: CE's rule with the verb's range 23500, sights 2 and a Shooting-10
// gunner's 0.8). Then with mid-burst tracking (the direct GCT's TurretTrackingExtension, enableMidBurstTracking, added to
// the indirect GCT's turret def for the run, withBorrowedExtension: AMC's TurretTrackingUtility.CanTrackMidBurst, which
// with CE makes AMC's ShiftTarget prefix draw the estimate again on every shot after the first, and which is also how an
// FCS item with trackingAbility counts): newPerShot (every shell of a burst with an error of its own). The indirect turrets
// that take an FCS item (the unmanned Msta and Mark 16) fire bursts of 1, so for them a draw per burst is a draw per shot.
const ESTIMATE_BURSTS = 3;
async function estimateRun(h, mode, name, need, label) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const at = rangeCell(s.m, SPOT);
  const cell = add(at, 0, 150);
  await openArea(h, cell, 1);
  const turret = await placeTurret(h, s, GCT_INDIRECT, { at, heading: 0, lines: [] });
  const cellDist = Math.hypot(cell.x - at.x, cell.z - at.z);
  await startTelemetry(h, `${name}-${label}`);
  await h.call('turret_order_attack', { id: turret.id, x: cell.x, z: cell.z });
  const read_ = [{ as: 'err', root: `thing:${turret.id}`, path: mode === 'ce' ? 'AttackVerb.estimatedTargDist' : 'AttackVerb.burstRangeError' }];
  const rows = [];
  const launches = [];
  for (let k = 0; k < 12 && launches.length < ESTIMATE_BURSTS * 3; k++) {
    const r = await h.call('tick_sample', { maxTicks: 1000, read: read_, events: ['launch'] });
    rows.push(...(r.rows ?? []));
    launches.push(...(r.events ?? []).filter((e) => e.type === 'launch' && !isFragmentLaunch(e) && e.target_id === 0 && e.tx === cell.x && e.tz === cell.z));
  }
  await h.call('destroy_thing', { id: turret.id }).catch(() => {});
  need(`${label}: shells launched`, ESTIMATE_BURSTS * 3, launches.length);
  // The error a shell was launched with: the last row at or before its tick (rows are kept on change).
  const errAt = (tick) => { let v = null; for (const r of rows) if (r.tick <= tick) v = r.err; return v === null ? null : mode === 'ce' ? v - cellDist : v; };
  const shells = launches.slice(0, ESTIMATE_BURSTS * 3).map((l) => ({ tick: l.tick, err: errAt(l.tick) }));
  const bursts = [];
  for (const x of shells) {
    const last = bursts[bursts.length - 1];
    if (last && x.tick - last[last.length - 1].tick <= 310) last.push(x); else bursts.push([x]);
  }
  return { shells, bursts };
}
async function indirectRangeEstimate(h, { mode, name, need }) {
  const shift = 150 * (150 / 23500) * Math.min((0.5 * (1.5 - 0.8)) / 2, 0.8);
  const plain = await estimateRun(h, mode, name, need, 'built');
  const s0 = await range(h, mode);
  const tracked = await withBorrowedExtension(h, rangeCell(s0.m, { x: 40, z: 40 }), { from: GCT, to: GCT_INDIRECT, list: 'def.modExtensions', cls: 'TurretTrackingExtension', fields: ['enableMidBurstTracking'] },
    () => estimateRun(h, mode, name, need, 'tracking'));
  const b = plain.bursts;
  const t = tracked.result.bursts;
  const fmt = (bs) => bs.map((x) => x.map((y) => `${y.tick}:${round(y.err, 4)}`));
  return {
    checks: {
      sameInBurst: b.length >= ESTIMATE_BURSTS && b.every((x) => x.length >= 2 && x.every((y) => y.err === x[0].err)),
      newPerBurst: b.length >= ESTIMATE_BURSTS && b.every((x, i) => i === 0 || x[0].err !== b[i - 1][0].err),
      errorWithinShift: plain.shells.length > 0 && plain.shells.every((x) => Number.isFinite(x.err) && Math.abs(x.err) <= shift + 1e-3),
      newPerShot: tracked.ext.enableMidBurstTracking === true && t.length >= 1 && t.every((x) => x.length >= 2 && new Set(x.map((y) => y.err)).size === x.length),
    },
    facts: { shift: round(shift, 4), built: fmt(b), tracking: { extension: tracked.ext, bursts: fmt(t) } },
  };
}

// indirect-range-error (both modes; compared with CE, the spread band x0.67-x1.5): the range error where it dominates.
// Flat range, a row of RANGE_ERROR_SIG Turret_150mmSIG33_indirect_Base (verb range 250, sights 1, bursts of 1), manned
// (Shooting 10), each at a ground cell 150 north, at once (fireMany), RANGE_ERROR_SHOTS shells each. The sIG 33's
// distShift there is 150 x 0.6 x 0.35 = 31.5 cells (uniform: SD 18.2), against about 5 cells of vertical sway. The error
// is drawn once per burst, so the sample is bursts: here every burst is one shell (RANGE_ERROR_SIG x RANGE_ERROR_SHOTS).
// Value: the along-track SD. Check, both modes: sigWithinShift (every shell's along error within its distShift + 10
// cells of sway: a uniform error's largest miss stays inside it). Shells of one burst sharing the estimate, bursts not:
// indirect-range-estimate (the verbs' own estimates; with CE the Type C's two shells of a burst land 7.5 cells apart
// along the line on average, its recoil's work, so the landing points cannot show it).
const RANGE_ERROR_SIG = 3;
const RANGE_ERROR_SHOTS = sized(20, 10);
const SIG_INDIRECT = 'Turret_150mmSIG33_indirect_Base';
async function indirectRangeError(h, { mode, name, need }) {
  const s = await range(h, mode);
  const gunners = (s.m.gunners ?? []).map((g) => g.id);
  await dropColonists(h, s.m, gunners);
  const groups = [];
  for (let i = 0; i < RANGE_ERROR_SIG; i++) {
    const g = gunners[i];
    const k = (await read(h, `thing:${g}`, 'skills.skills', 2)).findIndex((x) => /Shooting$/.test(String(x.def)));
    await h.call('set_member', { root: `thing:${g}`, path: `skills.skills[${k}].levelInt`, value: 10 });
    const at = rangeCell(s.m, { x: (i - (RANGE_ERROR_SIG - 1) / 2) * 18, z: -80 });
    await openArea(h, at, await halfSizeOf(h, SIG_INDIRECT));
    const cell = add(at, 0, 150);
    await openArea(h, cell, 1);
    const turret = await placeTurret(h, { ...s, gunner: g }, SIG_INDIRECT, { at, heading: 0, lines: [] });
    groups.push({ turret, cell, shots: RANGE_ERROR_SHOTS });
  }
  const { results, ticked } = await fireMany(h, groups, { name, shotGap: 60, limit: 60000, flightLimit: 1500 });
  for (const [i, r] of results.entries()) needShots(need, `sIG 33 ${i + 1}`, r);
  const sig = results.flatMap((r) => r.shots);
  const sigShift = 150 * (150 / 250) * Math.min((0.5 * (1.5 - 0.8)) / 1, 0.8);
  const st = stats(sig.map((x) => x.along));
  return {
    values: { sig33: { alongSd: st.sd } },
    facts: { ticks: ticked, sigShift: round(sigShift, 2), n: sig.length, bursts: new Set(sig.map((x) => `${x.origin.x},${x.burst}`)).size, alongMean: st.mean, maxAbsAlong: st.max, crossSd: stats(sig.map((x) => x.crossRaw)).sd },
    // rangeErrorActs (functional): the range error moves the landing point along the line, the along-track SD at least
    // RANGE_ERROR_MIN_SD cells (CE 16.6-19.1, the kernel 18.4-18.7; with the error taken out 3.7, Task 15's review I1).
    checks: { sigWithinShift: sig.length > 0 && sig.every((x) => Number.isFinite(x.along) && Math.abs(x.along) <= sigShift + 10), rangeErrorActs: Number.isFinite(st.sd) && st.sd >= RANGE_ERROR_MIN_SD },
  };
}
const RANGE_ERROR_MIN_SD = 8;

// indirect-all-fifteen (plain, both modes): flat range, the 15 indirect turrets in a row along the range's south edge,
// each at a target min(0.7 x its largest charge's range, 200) cells north (the range v^2/g at 45 degrees, v the largest
// of its chargeSpeeds in cells per second, g = 9.8 x its shell's gravityFactor / 5; 200 for all fifteen), shortened in
// steps of 5 where the gun's own bound (6 + its range error) would reach within 3 cells of the map's north edge (the
// sIG 33, the Type C and the unmanned Mark 16: facts.turrets[].distance; docs/TODO.md 131), one shell each
// (fireMany). First the 13 manned turrets at once, each ordered onto a ground cell (manned by the range's gunners and
// seeded colonists, all set to Shooting 10); then each of the two unmanned ones alone with one held hostile on its target
// cell (an unmanned turret chooses its own target: in one salvo the U-Msta took the U-Mark 16's hostile). Checks:
// everyTurretFired, everyShellLanded (an impact; a shell that leaves the map fails it; no error: the frame's noErrors),
// everyShellWithinBounds.
// The brief's "within 6 cells of the target" is the fact within6 per gun: by the range error the brief itself specifies
// (Combat Extended's distShift, drawn once per burst: d x (d / max(verb range, 20)) x min(0.5 x (1.5 - aiming) / sights,
// 0.8)) four of the fifteen cannot hold it at 200 cells: the sIG 33 (verb range 250, sights 1: +-56 cells), the Type C
// (250, sights 4: +-14), the unmanned Mark 16 (300, sights 2.9, its own aiming 0.75: +-17), and the leIG 18's sway (sway
// factor 0.9, a Shooting-10 gunner: 1.8 degrees, 6.3 cells sideways at 200). So each shell is held to 6 cells beyond the
// gun's own bounds: along the line 6 + its range error, sideways 6 + 200 x tan(its sway amplitude) (with CE alike: a
// fact of the CE run in the report). The bounds are computed here from the defs' stats, as CE's report does.
const ALL_FIFTEEN = [
  'Turret_U152mmMsta_indirect_Base', 'Turret_75mmLEIG18_indirect_Base', 'Turret_150mmSIG33_indirect_Base', 'Turret_122mmGvozdika_indirect_Base',
  'Turret_155mmGCT_indirect_Base', 'Turret_152mmMsta_indirect_Base', 'Turret_406mm2A3_indirect_Base', 'Turret_600mmKarlGerat_indirect_Base',
  'Turret_76mmOtomelaraC_indirect_Base', 'Turret_100mmModel1953_indirect_Base', 'Turret_127mmMark16_indirect_Base', 'Turret_120mmTAK120_indirect_Base',
  'Turret_127mmTypeC_indirect_Base', 'Turret_127mmOtobredaC_indirect_Base', 'Turret_U127mmMark16_indirect_Base',
];
const FIFTEEN_GAP = 13;
const GUNNER_SEED = 91530;
async function extraGunner(h, at, i) {
  const p = await spawnGunner(h, at, 'player', 12, { seed: GUNNER_SEED + i * 17 });
  const k = (await read(h, `thing:${p.id}`, 'skills.skills', 2)).findIndex((x) => /Shooting$/.test(String(x.def)));
  await h.call('set_member', { root: `thing:${p.id}`, path: `skills.skills[${k}].levelInt`, value: 10 });
  await read(h, `thing:${p.id}`, 'health.hediffSet.Clear()').catch(() => {});
  await h.call('set_member', { root: `thing:${p.id}`, path: 'story.traits.allTraits', value: [] }).catch(() => {});
  await h.call('draft', { pawnId: p.id, on: false }).catch(() => {});
  return p.id;
}
// A stat of a def's statBases (def_dump), or `fallback`.
async function statBase(h, defName, stat, fallback) {
  const d = (await h.call('def_dump', { defName, type: 'ThingDef', depth: 3 })).tree;
  const row = listOf(d?.statBases).find((x) => String(x?.stat ?? '').split(':').pop() === stat);
  return row ? Number(row.value) : fallback;
}
// The aiming stat's curve (GunnerSkill.AimingCurve's points, Combat Extended's stat def).
function aimingCurve(raw) {
  const X = [0, 0.5, 1, 1.5, 2, 6.5];
  const Y = [0, 0.5, 0.75, 0.875, 0.9375, 1.5];
  if (!(raw > 0)) return 0;
  for (let k = 1; k < X.length; k++) if (raw <= X[k]) return Y[k - 1] + ((raw - X[k - 1]) / (X[k] - X[k - 1])) * (Y[k] - Y[k - 1]);
  return 1.5;
}
async function indirectAllFifteen(h, { mode, name, need }) {
  const s = await range(h, mode);
  const gunners = (s.m.gunners ?? []).map((g) => g.id);
  await dropColonists(h, s.m, gunners);
  for (const g of gunners) {
    const k = (await read(h, `thing:${g}`, 'skills.skills', 2)).findIndex((x) => /Shooting$/.test(String(x.def)));
    await h.call('set_member', { root: `thing:${g}`, path: `skills.skills[${k}].levelInt`, value: 10 });
  }
  const manned = [];
  const unmanned = [];
  let used = 0;
  const mapSize = (await h.call('status')).mapSize;
  for (let i = 0; i < ALL_FIFTEEN.length; i++) {
    const def = ALL_FIFTEEN[i];
    const at = rangeCell(s.m, { x: (i - (ALL_FIFTEEN.length - 1) / 2) * FIFTEEN_GAP, z: -93 });
    const half = await halfSizeOf(h, def);
    await openArea(h, at, half);
    const probe = (await h.call('spawn_thing', { defName: def, x: at.x, z: at.z, faction: 'player', power: true })).id;
    const tq = await h.thing(probe);
    const isManned = tq.comps.includes('CompMannable');
    const gunner = isManned ? (used < gunners.length ? gunners[used++] : await extraGunner(h, add(at, 0, -(half + 2)), i)) : null;
    const charges = listOf(await read(h, `comp:${probe}:CompCharges`, 'Props.chargeSpeeds').catch(() => [])).map(Number);
    const gf = Number(await read(h, `thing:${probe}`, 'AttackVerb.Projectile.projectile.gravityFactor').catch(() => NaN));
    const verbRange = Number(await read(h, `thing:${probe}`, 'AttackVerb.verbProps.range'));
    const gun = String(await read(h, `thing:${probe}`, 'AttackVerb.EquipmentSource.def.defName'));
    const effectiveRange = Number(await read(h, `thing:${probe}`, 'AttackVerb.EffectiveRange'));
    const vMax = Math.max(...charges);
    const maxRange = (vMax * vMax) / ((9.8 * gf) / 5);
    // The gun's own bounds (Combat Extended's report): its range error and its sway's sideways reach at d.
    const sights = await statBase(h, gun, 'SightsEfficiency', 1);
    const swayFactor = await statBase(h, gun, 'SwayFactor', 0);
    const handling = isManned ? 2.5 : Math.min(4.5, await statBase(h, def, 'ShootingAccuracyTurret', 1));
    const aiming = isManned ? 0.8 : aimingCurve(await statBase(h, def, 'AimingAccuracy', 1));
    const factor = sights > 0 ? Math.min((0.5 * (1.5 - aiming)) / sights, 0.8) : 0.8;
    const errAt = (dd) => Math.max(0, dd * (dd / Math.max(verbRange, 20)) * factor);
    // The target distance: min(0.7 x its largest charge's range, 200), shortened in steps of 5 until the far end of the
    // gun's own bound (d + 6 + its range error) stays FIFTEEN_EDGE_MARGIN cells inside the map's north edge, so a working
    // shell cannot leave the map (docs/TODO.md 131: the sIG 33's +-56 cells at 200 carried one to the edge).
    const room = mapSize.z - 1 - at.z - FIFTEEN_EDGE_MARGIN;
    let d = Math.round(Math.min(0.7 * maxRange, 200));
    while (d > 20 && d + 6 + errAt(d) > room) d -= 5;
    const cell = add(at, 0, d);
    await openArea(h, cell, 1);
    const rangeError = errAt(d);
    const swayReach = d * Math.tan((Math.max(0, (4.5 - handling) * swayFactor) * Math.PI) / 180);
    const turret = await placeTurret(h, { ...s, gunner }, def, { at, heading: 0, lines: [], spawned: probe });
    const row = { def, charges, gravityFactor: gf, maxRange: round(maxRange, 1), effectiveRange: round(effectiveRange, 1), distance: d, manned: isManned, verbRange, sights, swayFactor, handling, aiming: round(aiming, 3), rangeError: round(rangeError, 2), swayReach: round(swayReach, 2) };
    (isManned ? manned : unmanned).push({ group: { turret, cell, shots: 1 }, row });
  }
  const per = [];
  const take = (results, list) => results.forEach((r, i) => {
    const x = r.shots[0] ?? null;
    const row = list[i].row;
    const miss = x && x.end ? round(Math.hypot(x.along, x.crossRaw), 2) : null;
    per.push({ ...row, fired: r.launches, ended: !!(x && x.end), how: x ? (x.impact ? 'impact' : x.end ? 'destroy' : 'none') : 'none', end: x?.end ?? null, miss, along: x?.along ?? null, cross: x?.crossRaw ?? null, within6: miss !== null && miss <= 6, withinBounds: !!(x && x.end) && Math.abs(x.along) <= 6 + row.rangeError && Math.abs(x.crossRaw) <= 6 + row.swayReach, flightTicks: x?.flightTicks ?? null, stall: r.stall });
  });
  let ticks = 0;
  const first = await fireMany(h, manned.map((m) => m.group), { name, limit: 6000, flightLimit: 1500 });
  take(first.results, manned);
  ticks += first.ticked;
  for (const u of unmanned) {
    u.group.pawn = await spawnHeld(h, u.group.cell);
    const r = await fireMany(h, [u.group], { name: `${name}-${u.row.def}`, limit: 3000, flightLimit: 1500 });
    take(r.results, [u]);
    ticks += r.ticked;
  }
  for (const p of per) need(`${p.def}: a shell that ended`, 1, p.ended ? 1 : 0);
  return {
    checks: {
      everyTurretFired: per.length === ALL_FIFTEEN.length && per.every((p) => p.fired >= 1),
      everyShellLanded: per.length === ALL_FIFTEEN.length && per.every((p) => p.ended && p.how === 'impact'),
      everyShellWithinBounds: per.length === ALL_FIFTEEN.length && per.every((p) => p.withinBounds),
      // Without CE the verb's reach is the largest charge's 45-degree range, capped by its range (the brief; vanilla's
      // range ring and forced-order check read the same EffectiveRange); with CE it is the verb's range (a fact).
      ...(mode !== 'ce' ? { effectiveRangeIsChargeReach: per.length === ALL_FIFTEEN.length && per.every((p) => Math.abs(p.effectiveRange - Math.min(p.verbRange, p.maxRange)) <= 0.5) } : {}),
    },
    facts: { ticks, within6: per.filter((p) => p.within6).length, notWithin6: per.filter((p) => !p.within6).map((p) => `${p.def}: ${p.miss}`), turrets: per },
  };
}

const FIFTEEN_EDGE_MARGIN = 3;

// ref-casings
async function casingDefs(h, projectile) {
  const d = await h.call('def_dump', { defName: projectile, type: 'ThingDef', depth: 3 });
  const p = d.tree?.projectile ?? {};
  return { mote: p.casingMoteDefname ?? null, filth: p.casingFilthDefname ?? null, drops: p.dropsCasings ?? null };
}
async function refCasings(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  for (const [k, def, shots, gap] of [['flak38', FLAK, sized(60, 20), 24], ['oto76', OTO, sized(60, 20), 60]]) {
    const x = await casingsRun(h, mode, def, shots, gap, `${name}-${k}`);
    needShots(need, k, x.r);
    // The harness records at most FLECK_CAP fleck events a run, and the OTO 76's HE bursts throw about 200 each: at 60
    // shots the cap is reached part way (with CE that read as 0.57 casing flecks a shot, Task 18). When it is, only the
    // shots launched before the last recorded fleck event's tick, and their casings, are counted.
    const until = x.fleckEvents >= FLECK_CAP ? x.lastFleckTick : Infinity;
    const counted = x.launches.filter((e) => e.tick < until);
    const flecks = x.flecks.filter((e) => e.tick < until);
    values[k] = { flecksPerShot: round(flecks.length / Math.max(1, counted.length), 3), filthPerShot: round(x.filth.length / Math.max(1, x.launches.length), 3) };
    facts[k] = { projectile: x.projectile, casing: x.cd, shots: x.launches.length, flecks: x.flecks.length, filthThings: x.filth.length, fleckEvents: x.fleckEvents, fleckCapReached: x.fleckEvents >= FLECK_CAP, ...(Number.isFinite(until) ? { countedUntilTick: until, shotsCounted: counted.length, flecksCounted: flecks.length } : {}) };
  }
  // Functional (fix round 1 of the gate restructure; both modes since Task 18): both turrets throw casing flecks
  // (casingFlecks: more than 0); one fleck a shot is exact for both (their band det(COUNT) in TABLE; casings-flecks checks
  // it shot by shot). Filth (0.02-0.03 a shot at the chance 0.1) is parity: 20 shots cannot require it (casings-filth
  // shows the kernel's filth with the chance forced).
  return { values, facts, checks: { casingFlecks: Object.values(values).every((v) => Number.isFinite(v.flecksPerShot) && v.flecksPerShot > 0) } };
}

// ------------------------------------------------------------------ casings (phase 5 Task 18; area casings)

// The harness's fleck events stop at FleckCap (5000) a telemetry run (ProbeHooks.FleckCap): a count of casing flecks is
// only whole while the run stays under it.
const FLECK_CAP = 5000;
// Without CE the chance of a casing filth a shot is the kernel's Casings.FilthChance (0.1, R-CE 10): a static field a case
// may set (withFilthChance) and puts back.
const CASINGS = 'static:AbsolutelyMoreCannons.Standalone.Casings';

// Sets Casings.FilthChance to `chance` for `fn` (without CE only) and puts the old value back, reading it back: the gate
// runs every case of a mode in one game, so a chance left at 1 would litter every later case (the script stops, loudly,
// as restoreRound does).
async function withFilthChance(h, chance, fn) {
  const old = Number(await read(h, CASINGS, 'FilthChance'));
  if (!Number.isFinite(old)) throw new SetupError(`withFilthChance: Casings.FilthChance reads ${old}`);
  try {
    await h.call('set_member', { root: CASINGS, path: 'FilthChance', value: chance });
    return await fn(old);
  } finally {
    let now = null;
    try {
      await h.call('set_member', { root: CASINGS, path: 'FilthChance', value: old });
      now = Number(await read(h, CASINGS, 'FilthChance'));
    } catch (e) { now = `error: ${e.message}`; }
    if (now !== old) throw new Error(`withFilthChance: Casings.FilthChance reads ${now} after the restore, not ${old}. The chance stays changed in this game: every later case is wrong.`);
  }
}

// One turret of `def` (manned) fires `shots` shots at a ground cell 30 north. Returns the shots its shooters launched in
// the run (every one, not only the first `shots`), the casing flecks (the projectile's casingMoteDefname) and the casing
// filth things (casingFilthDefname) within 4 cells of its footprint, the projectile's casing fields and the turret.
async function casingsRun(h, mode, def, shots, gap, name) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, [s.gunner]);
  const at = rangeCell(s.m, SPOT);
  const cell = add(at, 0, 30);
  const turret = await placeTurret(h, s, def, { at, lines: [cell] });
  const r = await fireAndCollect(h, { turret, target: { cell }, shots, shotGap: gap, name });
  const shooters = new Set([turret.id, turret.gunner].filter((x) => x !== null));
  const launches = (await allEvents(h, 'launch')).filter((e) => shooters.has(e.other_id) && !isFragmentLaunch(e));
  const projectile = r.shots[0]?.def ?? null;
  const cd = projectile ? await casingDefs(h, projectile) : {};
  const all = await allEvents(h, 'fleck');
  const flecks = all.filter((e) => cd.mote && defOf(e) === cd.mote);
  const filth = cd.filth ? (await h.call('things_near', { x: at.x, z: at.z, radius: 4 + turret.half, def: cd.filth })).things ?? [] : [];
  return { s, turret, r, launches, projectile, cd, flecks, filth, fleckEvents: all.length, lastFleckTick: all.length ? all[all.length - 1].tick : null };
}

// The cell distance (Chebyshev) of a point from a turret's footprint (its centre cell +- half): 0 on it.
const offFootprint = (turret, x, z) => Math.max(0, Math.abs(x - (turret.cell.x + 0.5)) - (turret.half + 0.5), Math.abs(z - (turret.cell.z + 0.5)) - (turret.half + 0.5));

// casings-flecks (both modes): the Flak 38 fires 8 shots and the OTO 76 mm 3; each launch tick has as many casing flecks
// of the projectile's casingMoteDefname as the turret launched shots in it (onePerShot, exact), and every one starts within
// 2 cells of the turret's footprint (nearTurret). A run whose fleck events reached the harness's cap is a setup error (the
// count would be cut short, not wrong).
async function casingsFlecks(h, { mode, name, need }) {
  const facts = {};
  const per = {};
  for (const [k, def, shots, gap] of [['flak38', FLAK, 8, 24], ['oto76', OTO, 3, 60]]) {
    const x = await casingsRun(h, mode, def, shots, gap, `${name}-${k}`);
    needShots(need, k, x.r);
    if (x.fleckEvents >= FLECK_CAP) throw new SetupError(`${k}: the run's fleck events reached the harness's cap (${FLECK_CAP}); the casing count would be cut short`);
    const byTick = (es) => es.reduce((m, e) => m.set(e.tick, (m.get(e.tick) ?? 0) + 1), new Map());
    const shotsAt = byTick(x.launches);
    const flecksAt = byTick(x.flecks);
    const mismatched = [...new Set([...shotsAt.keys(), ...flecksAt.keys()])].filter((t) => (shotsAt.get(t) ?? 0) !== (flecksAt.get(t) ?? 0));
    const far = x.flecks.map((e) => round(offFootprint(x.turret, e.x, e.z), 2)).filter((d) => d > 2);
    // The gun's CasingOffset (x right, y along the barrel) turned with the top, which faces north here (the target cell
    // is due north of the turret's centre): each fleck starts there, within its random jitter (CasingOffsetRandomRange,
    // 0.1 a side on the OTO 76) and a little aim error.
    const off = await casingOffsetOf(h, def);
    const expect = { x: x.turret.cell.x + 0.5 + off.x, z: x.turret.cell.z + 0.5 + off.y };
    const offsetMiss = x.flecks.map((e) => round(Math.hypot(e.x - expect.x, e.z - expect.z), 3));
    per[k] = { onePerShot: x.launches.length > 0 && x.cd.drops === true && !!x.cd.mote && mismatched.length === 0, nearTurret: x.flecks.length > 0 && far.length === 0, atCasingOffset: x.flecks.length > 0 && offsetMiss.every((d) => d <= CASING_OFFSET_TOLERANCE) };
    facts[k] = { projectile: x.projectile, casing: x.cd, launches: x.launches.length, flecks: x.flecks.length, fleckEvents: x.fleckEvents, mismatchedTicks: mismatched.slice(0, 10).map((t) => [t, shotsAt.get(t) ?? 0, flecksAt.get(t) ?? 0]), far: far.slice(0, 10), farthest: round(Math.max(0, ...x.flecks.map((e) => offFootprint(x.turret, e.x, e.z))), 2), casingOffset: off, offsetMissLargest: round(Math.max(0, ...offsetMiss), 3) };
  }
  return { checks: { onePerShot: Object.values(per).every((p) => p.onePerShot), nearTurret: Object.values(per).every((p) => p.nearTurret), atCasingOffset: Object.values(per).every((p) => p.atCasingOffset) }, facts: { ...facts, per } };
}

// How far a casing fleck may start from the gun's CasingOffset turned with the top: the OTO 76's jitter (0.1 a side, 0.14
// at a corner) and an aim error of a few degrees on its 1.2-cell offset.
const CASING_OFFSET_TOLERANCE = 0.25;

// The CasingOffset of a turret def's gun (its GunDrawExtension; 0,0 without one), {x, y}.
async function casingOffsetOf(h, turretDef) {
  const t = (await h.call('def_dump', { defName: turretDef, type: 'ThingDef', depth: 3 })).tree;
  const gun = t?.building?.turretGunDef;
  const gunName = typeof gun === 'string' ? gun.replace(/^[A-Za-z]*Def:/, '') : gun?.defName;
  if (!gunName) throw new SetupError(`casingOffsetOf: ${turretDef} names no turret gun`);
  const g = (await h.call('def_dump', { defName: gunName, type: 'ThingDef', depth: 4 })).tree;
  const ext = listOf(g?.modExtensions).find((e) => /GunDrawExtension$/.test(String(e?.$class ?? '')));
  const v = ext?.CasingOffset;
  const m = typeof v === 'string' ? /\(?\s*([-\d.]+)\s*,\s*([-\d.]+)/.exec(v) : null;
  return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: Number(v?.x ?? 0), y: Number(v?.y ?? 0) };
}

// casings-filth (without CE: with CE the chance is Combat Extended's fixed 0.1, which no case can set) the Flak 38 fires
// 10 shots with Casings.FilthChance forced to 1 (put back after and read back): casing filth of the projectile's
// casingFilthDefname appears (filthAppears), every one on a walkable cell beside the footprint, not on it
// (besideTurret), and the filth's thickness adds up to at least half the shots (filthWhenForced: at the kernel's 0.1 ten
// shots leave about 1; a cell takes at most 5, so it is not required to equal them). The number a shot at the normal
// chance is ref-casings' filthPerShot (parity).
// No AMC round names a casing filth since 2026-12-09, so a round that names none is given one for the run
// (CASING_FILTH_FOR_RUN, put back after): the mechanic checked is "a round that names a casing filth leaves it".
const CASING_FILTH_FOR_RUN = 'Filth_RifleAmmoCasings_HighCal';
async function casingsFilth(h, { mode, name, need }) {
  const proj = 'Bullet_20x138mm_AP';
  const named = (await casingDefs(h, proj)).filth;
  if (named) return casingsFilthRun(h, { mode, name, need, named });
  const s0 = await range(h, mode);
  return withDefFields(h, [{ def: proj, path: 'def.projectile.casingFilthDefname', value: CASING_FILTH_FOR_RUN }], rangeCell(s0.m, SPOT), () => casingsFilthRun(h, { mode, name, need, named }));
}
async function casingsFilthRun(h, { mode, name, need, named }) {
  return withFilthChance(h, 1, async (old) => {
    const x = await casingsRun(h, mode, FLAK, 10, 24, name);
    needShots(need, 'flak38', x.r);
    const things = [];
    for (const t of x.filth) things.push({ id: t.id, x: t.cell?.x, z: t.cell?.z, off: offFootprint(x.turret, t.cell?.x + 0.5, t.cell?.z + 0.5), thickness: Number(await read(h, `thing:${t.id}`, 'thickness').catch(() => NaN)) });
    const thickness = things.reduce((a, t) => a + (Number.isFinite(t.thickness) ? t.thickness : 0), 0);
    return {
      checks: {
        filthAppears: things.length > 0,
        besideTurret: things.length > 0 && things.every((t) => Number.isFinite(t.off) && t.off > 0 && t.off <= 1),
        filthWhenForced: thickness >= Math.ceil(x.launches.length / 2),
      },
      facts: { chanceBefore: old, filthNamedByDef: named, projectile: x.projectile, casing: x.cd, launches: x.launches.length, filthThings: things.length, thickness, things: things.slice(0, 20) },
    };
  });
}

// casings-none (both modes) the Flak 38's round with its def's dropsCasings set false for the run (put back after and read
// back, withDefFields), and without CE the filth chance forced to 1: 10 shots throw no casing fleck (noFlecks) and leave no
// casing filth (noFilth).
async function casingsNone(h, { mode, name, need }) {
  const s0 = await range(h, mode);
  const at = rangeCell(s0.m, SPOT);
  const proj = 'Bullet_20x138mm_AP';
  const body = async () => {
    const x = await casingsRun(h, mode, FLAK, 10, 24, name);
    needShots(need, 'flak38', x.r);
    if (x.projectile !== proj) throw new SetupError(`casings-none: the Flak 38 fired ${x.projectile}, not ${proj}`);
    const named = (await casingDefs(h, proj));
    const flecks = (await allEvents(h, 'fleck')).filter((e) => [named.mote, 'Fleck_RifleAmmoCasings_HighCal', 'Fleck_BigShell'].includes(defOf(e)));
    const filth = [];
    for (const d of new Set([named.filth, 'Filth_RifleAmmoCasings_HighCal', 'Filth_CannonAmmoCasings'].filter(Boolean))) filth.push(...((await h.call('things_near', { x: at.x, z: at.z, radius: 6 + x.turret.half, def: d })).things ?? []));
    return { checks: { dropsCasingsOff: named.drops === false, noFlecks: flecks.length === 0, noFilth: filth.length === 0 }, facts: { launches: x.launches.length, casing: named, flecks: flecks.length, filth: filth.length } };
  };
  return withDefFields(h, [{ def: proj, path: 'def.projectile.dropsCasings', value: false }], at, () => (mode === 'ce' ? body() : withFilthChance(h, 1, body)));
}

// ------------------------------------------------------------------ ammo stacks that burn (phase 5 Task 19; area ammo)

// R-CE 12 as a Combat Extended player sees it with CE's default settings (the controller's ruling of 2026-12-08): a hit
// of fire or a blast that leaves a stack standing queues rounds; each tick one queued round goes off with chance queued /
// stack limit: a cook-off round is a flash (ShotFlash) and a sound, no projectile; a detonating round is its
// detonateProjectile's explosion; each costs the stack one item. A hit that destroys the stack detonates all of it.
const AMMO_HE76 = 'Ammo_76mmOtomelaraC_HE';
const AMMO_HE30 = 'Ammo_30x173mmNATO_HE';
const AMMO_SPOT = { x: 20, z: -60 };
// The small autoloader's own ammo set (AmmoSet_20x138mm_Shells): a cook-off round (cookOffProjectile Bullet_20x138mm_AP).
const AMMO_AP20 = 'Ammo_20x138mm_AP';

/** A stack of `def` (`count` items) on `cell`, with the area around it clear; its id. */
async function spawnStack(h, def, cell, count) {
  await openArea(h, cell, 3);
  const t = await h.call('spawn_thing', { defName: def, x: cell.x, z: cell.z, count });
  return t.id;
}
/** A stack's state: {gone, count, hp, maxHp}. */
async function stackState(h, id) {
  const t = await h.thing(id).catch(() => null);
  if (!t || t.destroyed || t.spawned === false) return { gone: true, count: 0, hp: null, maxHp: null };
  return { gone: false, count: t.stackCount, hp: t.hp ?? null, maxHp: t.maxHp ?? null };
}
const nearCell = (c, r) => (e) => Math.abs(e.x - (c.x + 0.5)) <= r && Math.abs(e.z - (c.z + 0.5)) <= r;
/** Ticks `total` in chunks, recording the stack's count after each; stops early once it is gone. */
async function watchStack(h, id, total, chunk = 60) {
  const trace = [];
  for (let t = 0; t < total; t += chunk) {
    await h.tick(chunk);
    const st = await stackState(h, id);
    trace.push([t + chunk, st.gone ? 0 : st.count]);
    if (st.gone) break;
  }
  return trace;
}

// ammo-detonate (both modes). Blown apart: DETONATE_TRIALS times a stack of 20 Ammo_76mmOtomelaraC_HE (detonateProjectile
// Bullet_76mmOtomelaraC_HE, radius 2.5) on the same cell, a granite wall (hit points raised) 2 cells east, is hit by a
// 20-point Bomb blast and then by a 200-point one that destroys it (damage_thing): the stack is gone every time
// (stackGone, exact); it goes up whole with CE's chance 0.75 a trial (exploded: in one trial at least, none in 8 is
// 1.5e-5), with the round's damage def (explosionsOfItsRound) and its radius scaled by 20^(1/3) (radius, det against
// CE's; scaledRadius: above the round's own). Then on fire: a fresh stack set on fire for AMMO_FIRE_TICKS (its rounds
// go off one at a time, each with chance 0.75). Parity: the wall's damage a whole-stack blast, the explosions of the
// burning stack.
const DETONATE_TRIALS = 8;
const AMMO_FIRE_TICKS = 2000;
const QUEUED_TRIALS = 8;
const QUEUED_TICKS = 600;
async function ammoDetonate(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, AMMO_SPOT);
  await openArea(h, c, 3);
  const [wall] = await wallsAt(h, [add(c, 2, 0)]);
  const tree = (await h.call('def_dump', { defName: 'Bullet_76mmOtomelaraC_HE', type: 'ThingDef', depth: 3 })).tree?.projectile ?? {};
  const dd = String(tree.damageDef ?? '').replace(/^[A-Za-z]*Def:/, '');
  const own = Number(tree.explosionRadius);
  const trials = [];
  for (let i = 0; i < DETONATE_TRIALS; i++) {
    await startTelemetry(h, `${name}-${i}`);
    const t = await h.call('spawn_thing', { defName: AMMO_HE76, x: c.x, z: c.z, count: 20 });
    await h.call('damage_thing', { id: t.id, def: 'Bomb', amount: 20 });
    const kill = await h.call('damage_thing', { id: t.id, def: 'Bomb', amount: 200 });
    await h.tick(60);
    const ex = (await explosionLog(h)).filter(nearCell(c, 1.5));
    const whole = ex.filter((e) => e.radius > own * 1.5);
    const wallDamage = (await damageLog(h)).filter((d) => d.victim === wall && d.def === dd).reduce((a, d) => a + (d.amount ?? 0), 0);
    trials.push({ gone: (await stackState(h, t.id)).gone || kill.destroyed === true, explosions: ex.length, whole: whole.length, radius: whole[0]?.radius ?? null, def: whole[0]?.def ?? null, wallDamage });
  }
  const up = trials.filter((t) => t.whole > 0);
  // Left standing (fix round 1): QUEUED_TRIALS times a fresh stack hit by an 80-point Bomb blast (20 hit points left)
  // queues round(25 x 0.8 x r) rounds (r 0-1) that go off one at a time over QUEUED_TICKS, each a one-round detonation
  // with CE's 0.75 (the stack is below full health): an explosion of the round's own radius (scale 1). A trial sees none
  // only when nothing was queued (r < 0.025) or every queued round failed its 0.75: about 0.042 a trial, so none in 8
  // trials is about 1e-11. Every round queued goes off in the trial (one queued round: chance 1/25 a tick, still
  // queued after 600 ticks about 2e-11).
  const queuedTrials = [];
  for (let i = 0; i < QUEUED_TRIALS; i++) {
    await startTelemetry(h, `${name}-queued-${i}`);
    const t = await h.call('spawn_thing', { defName: AMMO_HE76, x: c.x, z: c.z, count: 20 });
    await h.call('damage_thing', { id: t.id, def: 'Bomb', amount: 80 });
    await h.tick(QUEUED_TICKS);
    const ex = (await explosionLog(h)).filter(nearCell(c, 1.5));
    const single = ex.filter((e) => Math.abs(e.radius - own) <= own * 0.05);
    const st = await stackState(h, t.id);
    queuedTrials.push({ explosions: ex.length, single: single.length, radii: [...new Set(ex.map((e) => e.radius))], left: st.gone ? 0 : st.count, gone: st.gone });
    if (!st.gone) await h.call('destroy_thing', { id: t.id }).catch(() => {});
  }
  const fired = queuedTrials.filter((t) => t.single > 0);
  // On fire.
  await startTelemetry(h, `${name}-fire`);
  const fc = add(c, 0, 15);
  const id = await spawnStack(h, AMMO_HE76, fc, 20);
  const lit = await h.call('ignite_thing', { id, size: 1 });
  need('stack set on fire', 1, lit.burning ? 1 : 0);
  const trace = await watchStack(h, id, AMMO_FIRE_TICKS);
  const fireEx = (await explosionLog(h)).filter(nearCell(fc, 1.5));
  need('trials', DETONATE_TRIALS, trials.length);
  return {
    values: { wholeStack: { radius: up.length ? up[0].radius : null }, queued: { endedWhole: round(queuedTrials.filter((t) => t.explosions > t.single).length / queuedTrials.length, 3) }, wallDamagePerBlast: up.length ? round(up.reduce((a, t) => a + t.wallDamage, 0) / up.length, 1) : null, fire: { explosions: fireEx.length } },
    checks: {
      stackGone: trials.every((t) => t.gone),
      exploded: up.length > 0,
      explosionsOfItsRound: up.length > 0 && up.every((t) => !dd || t.def === dd),
      scaledRadius: up.length > 0 && up.every((t) => t.radius > own * 2),
      queuedRoundExplodes: fired.length > 0,
      queuedRoundsShrinkStack: fired.length > 0 && fired.every((t) => t.left < 20),
      // Without CE a queued round's blast and fragments spare its own stack, so a stack left standing only lets off single
      // rounds. With CE they do not always (seen 2026-12-08: 7 of 8 such stacks were destroyed after a few rounds and the
      // rest went up whole, radius 2.5 x count^(1/3)): the share of trials ending in a whole-stack blast is parity.
      ...(mode === 'ce' ? {} : { queuedOnlySingleRounds: queuedTrials.every((t) => t.explosions === t.single) }),
    },
    facts: { ownRadius: own, damageDef: dd, trials, upShare: round(up.length / trials.length, 3), queuedTrials, fire: { lit, trace: trace.filter((_, i) => i % 5 === 4), explosions: fireEx.slice(0, 10).map((e) => ({ tick: e.tick, radius: e.radius, damage: e.damage })), end: await stackState(h, id) } },
  };
}

// ammo-cookoff (both modes): COOKOFF_STACKS stacks of 150 Ammo_30x173mmNATO_HE (its stack limit; cookOffProjectile, no
// detonateProjectile) set on fire, and as many hit by a 90-point Bomb blast (damage_thing), 6 cells apart on concrete,
// for 1500 ticks. Functional: a fire stack and a blast stack each give ShotFlash flecks at their cell on at least two
// different ticks (flashesOverTime: a blast stack misses it only when it queued under 2 rounds, r < 0.011, so all 3 at
// the gate size about 1e-6) and shrink (shrinks); nothing is launched (noProjectile: CE's default realistic cook-off fires
// none, and neither does the kernel). Without CE also listedForMerging: a full stack (150) standing in a shelf, hit by the
// blast, is listed among the map's mergeables once a round has left it (the game's SplitOff tells the lister; with CE's
// own AmmoThing it is not: a fact there); a hit after which no round leaves is repeated on a fresh stack (MERGE_ATTEMPTS,
// Task 20), so the check cannot fail a working build by chance. Parity: flashes a stack over the 1500 ticks, on fire
// and after the blast.
const COOKOFF_STACKS = sized(12, 3);
const MERGE_ATTEMPTS = 6;
const MERGE_TICKS = 600;
async function ammoCookoff(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const base = rangeCell(s.m, AMMO_SPOT);
  await h.call('clear_area', { x: base.x - 3, z: base.z - 3, w: COOKOFF_STACKS * 6 + 6, h: 20, terrain: 'Concrete' });
  const stacks = [];
  for (let i = 0; i < COOKOFF_STACKS; i++) {
    for (const [kind, dz] of [['fire', 0], ['blast', 10]]) {
      const c = add(base, i * 6, dz);
      const t = await h.call('spawn_thing', { defName: AMMO_HE30, x: c.x, z: c.z, count: 150 });
      stacks.push({ kind, id: t.id, c });
    }
  }
  // The merge listing (without CE a check): a full stack on a shelf, hit by the same 90-point blast, before the other
  // stacks are lit or hit (their 1500 ticks are the same in every run). A hit that queues no round (round(135 r) = 0,
  // r < 1/270), or so few that none leaves within MERGE_TICKS, would test nothing: then the stack is destroyed and a fresh
  // full one is hit, up to MERGE_ATTEMPTS times (all of them without a round leaving: about 0.004^6, under 1e-14). The
  // first attempt in which a round left decides the check; one that ends with the stack gone tests nothing and is
  // repeated too. The defect it fails: a round taken off the stack by setting its count directly (the merge lister is
  // never told), instead of the game's SplitOff.
  const shelfCell = add(base, 0, -8);
  const shelf = await h.call('spawn_thing', { defName: 'Shelf', stuff: 'Steel', x: shelfCell.x, z: shelfCell.z, faction: 'player' }).catch((e) => ({ error: e.message }));
  let listed = null;
  const mergeAttempts = [];
  for (let a = 0; !shelf.error && listed === null && a < MERGE_ATTEMPTS; a++) {
    const onShelf = await h.call('spawn_thing', { defName: AMMO_HE30, x: shelfCell.x, z: shelfCell.z, count: 150 });
    await h.call('damage_thing', { id: onShelf.id, def: 'Bomb', amount: 90 });
    let outcome = 'no round left';
    for (let t = 0; t < MERGE_TICKS; t++) {
      await h.tick(1);
      const st = await stackState(h, onShelf.id);
      if (st.gone) { outcome = 'gone'; break; }
      if (st.count < 150) {
        const list = await read(h, 'static:Verse.Find', 'CurrentMap.listerMergeables.mergeables', 2).catch((e) => `error: ${e.message}`);
        listed = { attempt: a + 1, tick: t + 1, count: st.count, inList: JSON.stringify(list).includes(`"thingIDNumber":${onShelf.id}`), list: JSON.stringify(list).slice(0, 300) };
        outcome = 'a round left';
        break;
      }
    }
    mergeAttempts.push(outcome);
    await h.call('destroy_thing', { id: onShelf.id }).catch(() => {});
  }
  await startTelemetry(h, name);
  const lit = [];
  for (const st of stacks) {
    if (st.kind === 'fire') lit.push((await h.call('ignite_thing', { id: st.id, size: 1 })).burning);
    else await h.call('damage_thing', { id: st.id, def: 'Bomb', amount: 90 });
  }
  need('stacks set on fire', COOKOFF_STACKS, lit.filter(Boolean).length);
  await h.tick(1500);
  const flecks = (await allEvents(h, 'fleck')).filter((e) => defOf(e) === 'ShotFlash');
  const launches = await allEvents(h, 'launch');
  const per = [];
  for (const st of stacks) {
    const mine = flecks.filter(nearCell(st.c, 1));
    const end = await stackState(h, st.id);
    per.push({ kind: st.kind, flashes: mine.length, flashTicks: new Set(mine.map((e) => e.tick)).size, end: end.gone ? 0 : end.count, shrank: end.gone || end.count < 150 });
  }
  const good = (kind) => per.some((p) => p.kind === kind && p.flashTicks >= 2 && p.shrank);
  const meanFlashes = (kind) => round(mean(per.filter((p) => p.kind === kind).map((p) => p.flashes)), 2);
  const fireIds = new Set(stacks.filter((st) => st.kind === 'fire').map((st) => st.id));
  const flameHits = (await damageLog(h)).filter((d) => fireIds.has(d.victim) && d.def === 'Flame');
  const flameTotal = round(flameHits.reduce((t, d) => t + d.amount, 0), 1);
  return {
    values: { fire: { flashesPerStack: meanFlashes('fire') }, blast: { flashesPerStack: meanFlashes('blast') } },
    checks: {
      flashesOverTime: good('fire') && good('blast'),
      shrinks: per.filter((p) => p.shrank).length > 0 && good('blast'),
      noProjectile: launches.length === 0,
      ...(mode === 'ce' ? {} : { listedForMerging: !!listed && listed.inList === true }),
    },
    facts: {
      per,
      listed,
      mergeAttempts,
      shelf: shelf.error ?? shelf.id,
      launches: launches.length,
      launchDefs: [...new Set(launches.map(defOf))].slice(0, 5),
      fireDamage: { hits: flameHits.length, total: flameTotal, perStack: round(flameTotal / COOKOFF_STACKS, 1) },
    },
  };
}

// ammo-autoloader-drop (both modes): AMC_Autoloader_Small stocked with 100 Ammo_20x138mm_AP (its default set's) and destroyed (a Bomb
// hit far above its hit points, damage_thing): it drops its rounds as a stack (dropsStack, every trial), and that stack
// is hit as it falls out (CE's rule: 0-100 Bullet damage; dropHit: below full hit points, cooking off or gone, in at
// least one of AUTOLOADER_TRIALS trials). What the hit did (hit points, flashes) is recorded.
const AUTOLOADER_TRIALS = 3;
async function ammoAutoloaderDrop(h, { mode, name, need }) {
  const trials = [];
  for (let i = 0; i < AUTOLOADER_TRIALS; i++) {
    const s = await range(h, mode);
    await dropColonists(h, s.m, []);
    const c = rangeCell(s.m, AMMO_SPOT);
    await openArea(h, c, 4);
    const l = await h.call('spawn_thing', { defName: 'AMC_Autoloader_Small', x: c.x, z: c.z, faction: 'player', power: true });
    await h.call('turret_ammo', { id: l.id, ammoDef: AMMO_AP20, count: 100 });
    const lq = await h.thing(l.id);
    if (lq?.ammo?.magCount !== 100) throw new SetupError(`could not stock AMC_Autoloader_Small: ${JSON.stringify(lq?.ammo)}`);
    await startTelemetry(h, `${name}-${i}`);
    const kill = await h.call('damage_thing', { id: l.id, def: 'Bomb', amount: 100000 });
    const stacks = (await h.call('things_near', { x: c.x, z: c.z, radius: 4, def: AMMO_AP20 })).things ?? [];
    const st = [];
    for (const t of stacks) st.push({ id: t.id, ...(await stackState(h, t.id)), queued: mode === 'ce' ? null : Number(await read(h, `thing:${t.id}`, 'CookOffQueued').catch(() => NaN)) });
    await h.tick(300);
    const flashes = (await allEvents(h, 'fleck')).filter((e) => defOf(e) === 'ShotFlash' && nearCell(c, 4)(e)).length;
    const after = [];
    for (const t of st) after.push(await stackState(h, t.id));
    trials.push({ destroyed: kill.destroyed, dropped: st.reduce((a, x) => a + x.count, 0), stacks: st, after, flashes, hit: st.some((x) => x.hp !== null && x.hp < x.maxHp) || after.some((a) => a.gone) || flashes > 0 });
  }
  need('autoloaders destroyed', AUTOLOADER_TRIALS, trials.filter((t) => t.destroyed).length);
  return { checks: { dropsStack: trials.every((t) => t.dropped > 0), dropHit: trials.some((t) => t.hit) }, facts: { trials } };
}

// ammo-safe (both modes): an undamaged stack of 20 Ammo_76mmOtomelaraC_HE for 5000 ticks: unchanged (stackUnchanged:
// its count, and its hit points less only what the game's own weathering took: an item left outdoors loses a hit point
// now and then to Deterioration, which is not violence and queues nothing; Task 20, after a quick gate saw 100 -> 99),
// no damage other than Deterioration (onlyDeterioration), no explosion, flash or launch near it (nothing); without CE
// nothing queued (nothingQueued).
async function ammoSafe(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, AMMO_SPOT);
  const id = await spawnStack(h, AMMO_HE76, c, 20);
  const before = await stackState(h, id);
  await startTelemetry(h, name);
  await h.tick(5000);
  const after = await stackState(h, id);
  need('stack still there', 1, after.gone ? 0 : 1);
  const ex = (await explosionLog(h)).filter(nearCell(c, 3));
  const fl = (await allEvents(h, 'fleck')).filter((e) => defOf(e) === 'ShotFlash' && nearCell(c, 3)(e));
  const la = (await allEvents(h, 'launch')).filter(nearCell(c, 3));
  const queued = mode === 'ce' ? null : Number(await read(h, `thing:${id}`, 'CookOffQueued'));
  const hits = (await damageLog(h)).filter((d) => d.victim === id);
  const weathered = hits.filter((d) => /(^|:)Deterioration$/.test(d.def)).reduce((a, d) => a + (d.amount ?? 0), 0);
  return {
    checks: { stackUnchanged: !after.gone && after.count === before.count && after.hp === before.hp - weathered, onlyDeterioration: hits.every((d) => /(^|:)Deterioration$/.test(d.def)), nothing: ex.length + fl.length + la.length === 0, ...(mode === 'ce' ? {} : { nothingQueued: queued === 0 }) },
    facts: { before, after, damage: hits.map((d) => ({ tick: d.tick, def: d.def, amount: d.amount })), explosions: ex.length, flashes: fl.length, launches: la.length, queued },
  };
}

// ammo-save-load (without CE: the queue is the kernel's field) a stack of 150 Ammo_30x173mmNATO_HE hit by a 30-point Bomb
// blast and saved 5 ticks later, cooking off. The unsaved game runs on 300 ticks; then the save is loaded: the queue and
// the count read as saved (queueSaved, exact), the stack goes on cooking off (goesOnAfterLoad), and it loses no more
// rounds after the load than were queued at the save (noRoundTwice).
async function ammoSaveLoad(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, AMMO_SPOT);
  const id = await spawnStack(h, AMMO_HE30, c, 150);
  await h.call('damage_thing', { id, def: 'Bomb', amount: 30 });
  await h.tick(5);
  const queued = async () => Number(await read(h, `thing:${id}`, 'CookOffQueued'));
  const saved = { queued: await queued(), ...(await stackState(h, id)) };
  if (!(saved.queued > 0) || saved.gone) throw new SetupError(`ammo-save-load: the blast queued no rounds or the stack is gone: ${JSON.stringify(saved)}`);
  const save = `amc_ammo_save_${Date.now()}`;
  await h.call('save_game', { name: save });
  await h.tick(300);
  const unsaved = await stackState(h, id);
  await h.call('load_save', { name: save });
  await waitPlaying(h, { intervalMs: 25 });
  const loaded = { queued: await queued(), ...(await stackState(h, id)) };
  await h.tick(300);
  const later = await stackState(h, id);
  const lost = saved.count - (later.gone ? 0 : later.count);
  need('stack after the load', 1, loaded.gone ? 0 : 1);
  return {
    checks: {
      queueSaved: loaded.queued === saved.queued && loaded.count === saved.count,
      goesOnAfterLoad: later.gone || later.count < loaded.count,
      noRoundTwice: lost <= saved.queued,
    },
    facts: { saved, unsaved, loaded, later, lost },
  };
}

// ------------------------------------------------------------------ the kernel's flight (phase 5 Task 9)

const WALL = 'Wall';
const WALL_STUFF = 'BlocksGranite';
const LEO = 'Turret_105mmLeo1A5_Base';
const TYPE_C = 'Turret_127mmTypeC_Base';
const KERNEL_TUNING = 'static:AbsolutelyMoreCannons.Standalone.Combat.CombatTuning';
const KERNEL_TUNING_DEF = 'AbsolutelyMoreCannons.Standalone.Combat.CombatTuningDef';

// The barrel tip's distance from a turret's centre (its TurretBarrelExtension's projectileSpawnOffset; 0 without one).
async function tipOffsetOf(h, def) {
  const d = (await h.call('def_dump', { defName: def, type: 'ThingDef', depth: 4 })).tree;
  const ext = listOf(d?.modExtensions).find((e) => /TurretBarrelExtension$/.test(String(e?.$class ?? '')));
  return Number(ext?.firingAnimation?.projectileSpawnOffset ?? 0);
}

// A plain case of this script: `measure` returns {checks, facts, parity}; it passes when every (functional) check holds,
// every count it asked for was measured (need) and no new error was logged. Nothing is compared with a reference or
// recorded; its parity checks, if any (PARITY_CHECKS), go to facts.parity as combatCase's do.
function plainCase(name, measure) {
  return async ({ port, mode }) => {
    const h = client(port);
    const backend = (await h.call('status')).backend;
    const cursor = await logCursor(h);
    const t0 = Date.now();
    const counts = [];
    const need = (what, wanted, got, note = null) => counts.push({ what, wanted, got, ok: got >= wanted, ...(note ? { note } : {}) });
    const { checks: own, facts = {}, parity = {}, expectedErrors = null } = await measure(h, { mode, name, need });
    sortChecks(name, own, parity);
    // A case that makes the game throw on purpose (fault_inject) names the error it expects: those are facts, not failures.
    const logged = await newErrors(h, cursor);
    const errs = expectedErrors ? logged.filter((e) => !expectedErrors.test(e)) : logged;
    if (expectedErrors) facts.expectedErrors = logged.filter((e) => expectedErrors.test(e));
    const seconds = Math.round((Date.now() - t0) / 1000);
    await h.call('telemetry_stop').catch(() => {});
    const shortfall = counts.filter((c) => !c.ok);
    const checks = { ...own, allCounted: counts.length > 0 && !shortfall.length, noErrors: errs.length === 0 };
    return {
      case: name, backend, pass: Object.values(checks).every(Boolean),
      details: { checks, facts: { ...(shortfall.length ? { shortfall: shortfall.map((c) => `${c.what}: ${c.got} of ${c.wanted}`) } : {}), counts, seconds, sample: FULL ? 'full' : 'gate', ...(Object.keys(parity).length ? { parity: parityFacts(null, parity) } : {}), ...facts }, errors: errs.slice(0, 5) },
    };
  };
}

// The impact and destroy events of a projectile: {impact, destroy}.
async function endsOf(h, id) {
  const impact = (await h.call('events', { type: 'impact', id })).events[0] ?? null;
  const destroy = (await h.call('events', { type: 'destroy', id })).events[0] ?? null;
  return { impact, destroy };
}

// flight-speed: the turret's own shots at a ground cell 40 and 100 cells beyond its barrel tip; median ticks from launch
// to the end, compared with ref-speed's numbers for the same round (+-10%). Without CE it also shows that the kernel's
// tuning (CombatTuning.Current) is the live AMC_CombatTuning def: read against the def, and flipped to vanilla's unit.
const SPEED_TURRETS = [['20x138mm_AP', FLAK, null, [40]], ['155mmGCT_HE', GCT, null, [40, 100]], ['105mmL7A3_APFSDS', LEO, 'Ammo_105mmL7A3_APFSDS', [40, 100]]];
async function flightSpeed(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  let s = null;
  for (const [key, def, ammo, distances] of SPEED_TURRETS) {
    values[key] = {};
    facts[key] = {};
    const offset = await tipOffsetOf(h, def);
    for (const d of distances) {
      s = await range(h, mode);
      await dropColonists(h, s.m, [s.gunner]);
      const at = rangeCell(s.m, SPOT);
      const cell = add(at, 0, d + Math.round(offset));
      const turret = await placeTurret(h, s, def, { at, lines: [cell], ammo });
      const r = await fireAndCollect(h, { turret, target: { cell }, shots: 3, shotGap: 300, name: `${name}-${key}-${d}` });
      needShots(need, `${def} at ${d} cells`, r);
      // Each shot's speed from the distance it flew (to the cell plus its along error: with CE a shot lands long or short
      // of the cell) over its flight ticks, as the ticks it takes to fly d cells (ref-speed's unit).
      const asTicks = r.shots.map((x) => (x.flightTicks > 0 && x.distance + x.along > 0 ? Math.ceil((d * x.flightTicks) / (x.distance + x.along) - 1e-6) : null));
      values[key][`ticks${d}`] = median(asTicks);
      facts[key][`d${d}`] = { turret: def, tipOffset: offset, flightTicks: r.shots.map((x) => x.flightTicks), muzzleToCell: r.shots.map((x) => x.distance), along: r.shots.map((x) => x.along), ticksPerDistance: asTicks };
    }
  }
  const checks = {};
  if (mode === 'standalone') {
    const t = await kernelTuningIsLive(h, s);
    facts.tuning = t;
    checks.tuningIsTheDef = t.currentEqualsDef;
    checks.tuningFollowsTheDef = t.flippedCurrent === false && t.defaultsUnchanged === true && t.ticksAtVanillaUnit === t.expectedAtVanillaUnit;
    need('a round at the vanilla unit that ended', 1, t.ticksAtVanillaUnit === null ? 0 : 1);
  }
  return { values, facts, checks };
}

// CombatTuning.Current against the AMC_CombatTuning def: the def's value; then the def's tuning flipped to vanilla's unit
// (cells per 100 ticks), Current read again, Defaults read, and one 20x138 mm round launched 40 cells: 40 / 1.65 cells a
// tick, 25 ticks. The def's tuning is put back.
async function kernelTuningIsLive(h, s) {
  const defValue = (await h.call('def_dump', { defName: 'AMC_CombatTuning', type: KERNEL_TUNING_DEF, depth: 2 })).tree?.speedIsCellsPerSecond;
  const current = await read(h, KERNEL_TUNING, 'Current.speedIsCellsPerSecond');
  const out = { def: defValue, current, currentEqualsDef: defValue === current && current === true };
  try {
    await h.call('set_member', { root: `static:${KERNEL_TUNING_DEF}`, path: 'Lookup().speedIsCellsPerSecond', value: false });
    out.flippedCurrent = await read(h, KERNEL_TUNING, 'Current.speedIsCellsPerSecond');
    out.defaultsUnchanged = await read(h, KERNEL_TUNING, 'Defaults.speedIsCellsPerSecond');
    const c = rangeCell(s.m, SPOT);
    await startTelemetry(h, 'flight-speed-tuning');
    const r = await launchOne(h, { def: 'Bullet_20x138mm_AP', x: c.x, z: c.z, launcherId: s.pirate, tx: c.x, tz: c.z + 40 });
    const launch = (await h.call('events', { type: 'launch', id: r.l.id })).events[0];
    out.ticksAtVanillaUnit = r.end && launch ? r.end.tick - launch.tick : null;
    out.expectedAtVanillaUnit = Math.ceil(40 / (165 / 100));
  } finally {
    await h.call('set_member', { root: `static:${KERNEL_TUNING_DEF}`, path: 'Lookup().speedIsCellsPerSecond', value: true }).catch(() => {});
  }
  out.restored = await read(h, KERNEL_TUNING, 'Current.speedIsCellsPerSecond');
  return out;
}

// flight-wall-at-tip: Turret_U20mmFlak38_Base (unmanned) on the walls range fires at a held hostile 20 cells north; once
// the burst's first shot has ended a granite wall goes up in the cell 4 cells
// beyond the barrel tip's on that line. The turret's own target search sees past no wall on its line, so only a burst
// already under way reaches the muzzle check. Then 600 ticks: no shot, and the wall is not damaged.
async function flightWallAtTip(h, { mode, name, need }) {
  const s = await range(h, mode, 'walls');
  await dropColonists(h, s.m, []);
  const at = rangeCell(s.m, SPOT);
  const offset = await tipOffsetOf(h, UFLAK);
  const target = add(at, 0, 20);
  const turret = await placeTurret(h, s, UFLAK, { at, lines: [target] });
  const tipCell = { x: at.x, z: Math.floor(at.z + 0.5 + offset) };
  const wallCell = add(tipCell, 0, 4);
  await startTelemetry(h, name);
  const hostile = await spawnHeld(h, target);
  const ours = async () => (await allEvents(h, 'launch')).filter((e) => e.other_id === turret.id);
  let first = null;
  for (let t = 0; t < 900 && !first; t++) {
    await h.tick(1);
    first = (await ours())[0] ?? null;
  }
  need('a first shot before the wall', 1, first ? 1 : 0);
  if (!first) return { checks: {}, facts: { turret: UFLAK, error: 'the turret never fired' } };
  // Once that shot has ended (before the burst's next): off screen the game moves a shot only every 15 ticks, so a wall
  // put up behind a shot that has not yet been moved would still be met (docs/TODO.md 109).
  for (let t = 0; t < 30; t++) {
    const e = await endsOf(h, first.id);
    if (e.impact || e.destroy) break;
    await h.tick(1);
  }
  const wall = await h.call('spawn_thing', { defName: WALL, stuff: WALL_STUFF, x: wallCell.x, z: wallCell.z, faction: 'player' });
  const wallTick = (await h.call('status')).ticksGame;
  const hp0 = (await h.thing(wall.id)).hp;
  const before = (await ours()).length;
  let ticked = 0;
  while (ticked < 600) { await h.tick(CHUNK); ticked += CHUNK; }
  const after = (await ours()).filter((e) => e.tick > wallTick);
  const dmg = (await damageLog(h)).filter((d) => d.victim === wall.id);
  const hp1 = (await h.thing(wall.id).catch(() => null))?.hp ?? null;
  const burst = (await allEvents(h, 'burst_complete')).filter((e) => e.id === turret.id).map((e) => e.tick);
  need('ticks run with the wall', 600, ticked);
  // The burst ended through the refusal: its first burst_complete comes on the tick its second shot was due, after one
  // shot of a burst of more than one.
  const gap = Number(await read(h, `thing:${turret.id}`, 'AttackVerb.verbProps.ticksBetweenBurstShots'));
  const burstSize = Number(await read(h, `thing:${turret.id}`, 'AttackVerb.verbProps.burstShotCount'));
  const endedOnRefusal = burst.length > 0 && Math.abs(burst[0] - (first.tick + gap)) <= 1 && before === 1 && burstSize > 1;
  // The refusal leaves the turret able to fire: the wall removed, the turret fires again (at a standing hostile: the
  // first shot may have downed the one it fired at, which is then no target; he is replaced on his cell).
  const hostileState = await pawnState(h, hostile);
  let refireTarget = hostile;
  if (hostileState !== 'up') {
    await h.call('destroy_thing', { id: hostile }).catch(() => {});
    refireTarget = await spawnHeld(h, target);
  }
  await h.call('destroy_thing', { id: wall.id });
  const goneTick = (await h.call('status')).ticksGame;
  let ticked2 = 0;
  while (ticked2 < 600) { await h.tick(CHUNK); ticked2 += CHUNK; }
  const again = (await ours()).filter((e) => e.tick > goneTick);
  need('ticks run after the wall', 600, ticked2);
  return {
    checks: { noShotWithWall: after.length === 0, wallUndamaged: dmg.length === 0 && hp1 === hp0, burstEndedOnRefusal: endedOnRefusal, firesAgainWithoutWall: again.length >= 1 },
    facts: { turret: UFLAK, tipOffset: offset, tipCell, wallCell, target, hostile, firstShotTick: first.tick, wallTick, shotsBeforeWall: before, shotsWithWall: after.length, ticksBetweenBurstShots: gap, burstShotCount: burstSize, burstCompleteTicks: burst.slice(0, 5), wallHp: [hp0, hp1], wallDamageEvents: dmg.length, wallGoneTick: goneTick, hostileStateBeforeRefire: hostileState, refireTarget, shotsAfterWall: again.length, firstShotAfterWall: again[0]?.tick ?? null },
  };
}

// flight-cover-near-muzzle: the walls range's sandbag line (5 long, 20 cells north of its centre) 3 cells beyond the
// barrel tip of Turret_U20mmFlak38_Base (unmanned, its centre 14 cells north of the range's centre), a held hostile 7
// cells beyond the sandbags (the wall line at +30 behind it); the sandbags' hit points raised so none breaks. 60 shots:
// the share that ended on a sandbag. Band +-0.15 (docs/TODO.md 78).
const COVER_SHOTS = sized(60, 20);
async function flightCoverNearMuzzle(h, { mode, name, need }) {
  const s = await range(h, mode, 'walls');
  await dropColonists(h, s.m, []);
  const C0 = s.m.cells.centre;
  const at = add(C0, 0, 14);
  const offset = await tipOffsetOf(h, UFLAK);
  const target = add(C0, 0, 27);
  const half = await halfSizeOf(h, UFLAK);
  await openArea(h, at, half);
  await openLine(h, at, add(C0, 0, 19), half);
  await openLine(h, add(C0, 0, 20), target, 0).catch(() => {}); // the sandbag cell itself is not open (checked below)
  const bagCells = s.m.structures?.sandbags?.cells ?? [];
  const bags = [];
  for (const c of bagCells) bags.push(...(await h.call('cell_info', c)).things.filter((t) => /Sandbag/.test(t.def)).map((t) => t.id));
  if (bags.length < 5) throw new SetupError(`the walls range has ${bags.length} sandbags, not 5`);
  for (const id of bags) await h.call('set_member', { root: `thing:${id}`, path: 'HitPoints', value: 1000000 });
  const turret = await placeTurret(h, s, UFLAK, { at });
  const r = await fireAndCollect(h, { turret, target: { cell: target, pawn: true }, shots: COVER_SHOTS, shotGap: 30, name });
  needShots(need, 'shots', r);
  const stopped = r.shots.filter((x) => bags.includes(x.hit)).length;
  const tipZ = at.z + 0.5 + offset;
  // noneStoppedNearMuzzle (functional): no shot is stopped by cover 3 cells beyond the barrel tip (the kernel's rule:
  // vanilla's distance ramp from the muzzle, no cover chance within 5 cells, docs/TODO.md 78; with CE 0 of 60 too). The
  // share against CE's is parity.
  return {
    values: { stoppedShare: round(stopped / Math.max(1, r.shots.length), 3) },
    checks: { noneStoppedNearMuzzle: r.shots.length > 0 && stopped === 0 },
    facts: { turret: UFLAK, tipZ, sandbagZ: C0.z + 20, cellsBeyondTip: round(C0.z + 20 - Math.floor(tipZ), 1), shots: r.shots.length, stopped, onTarget: r.shots.filter((x) => x.hitTarget).length, ground: r.shots.filter((x) => x.impact && x.hit === null).length, other: r.shots.filter((x) => x.hit !== null && !x.hitTarget && !bags.includes(x.hit)).length },
  };
}

// flight-over / flight-short (without CE): Bullet_20x138mm_AP launched 30 cells at a held hostile, its VerticalAtTarget
// set right after the launch (before any flight step): +2 passes over (it ends 1.5 x 30 + 10 cells out), -2 comes down
// short (where its line from the launcher's shot height meets the ground). 5 rounds: each ends on the ground beyond /
// before the hostile, at its MaxTravel (+-0.5 cells), and the hostile takes no damage.
async function overOrShort(h, { mode, name, need }, vertical) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  const tc = add(c, 0, 30);
  await openLine(h, c, add(tc, 0, 50), 0);
  const target = await spawnHeld(h, tc);
  await startTelemetry(h, name);
  const rounds = [];
  for (let i = 0; i < 5; i++) {
    const l = await h.call('launch_projectile', { def: 'Bullet_20x138mm_AP', x: c.x, z: c.z, launcherId: s.pirate, targetId: target });
    await h.call('set_member', { root: `thing:${l.id}`, path: 'VerticalAtTarget', value: vertical });
    const maxTravel = Number(await read(h, `thing:${l.id}`, 'maxTravel'));
    const distance = Number(await read(h, `thing:${l.id}`, 'intendedDistance'));
    const r = await flyOne(h, l);
    const e = r.end ? errors({ x: c.x + 0.5, z: c.z + 0.5 }, { x: tc.x + 0.5, z: tc.z + 0.5 }, { x: r.end.x, z: r.end.z }) : null;
    rounds.push({ id: l.id, maxTravel: round(maxTravel, 3), distance: round(distance, 3), end: r.end ? r.end.type : null, hit: r.impact?.other_id ?? null, along: e?.along ?? null, crossRaw: e?.crossRaw ?? null, travelled: e ? round(e.along + e.distance, 3) : null });
    await settle(h, 10);
  }
  const dmg = (await damageLog(h)).filter((d) => d.victim === target);
  need('rounds that ended', 5, rounds.filter((x) => x.end).length);
  const over = vertical > 0;
  return {
    checks: {
      groundImpacts: rounds.every((x) => x.end === 'impact' && x.hit === -1),
      [over ? 'beyondTarget' : 'beforeTarget']: rounds.every((x) => (over ? x.along > 1 : x.along < -1)),
      atMaxTravel: rounds.every((x) => x.travelled !== null && Math.abs(x.travelled - x.maxTravel) <= 0.5),
      targetUndamaged: dmg.length === 0,
    },
    facts: { vertical, rounds, targetDamageEvents: dmg.length },
  };
}

// flight-target-gone: Bullet_155mmGCT_HE launched 60 cells at a held hostile, the hostile destroyed 5 ticks into the
// flight; 3 rounds: each ends with an impact on the ground (not on a thing), no error.
async function flightTargetGone(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  await startTelemetry(h, name);
  const rounds = [];
  for (let i = 0; i < 3; i++) {
    // Each round from its own cell at its own hostile (a shell that lands leaves fire and a crater behind).
    const from = add(c, i * 8, 0);
    const tc = add(from, 0, 60);
    await openLine(h, from, add(tc, 0, 40), 0);
    const target = await spawnHeld(h, tc);
    const l = await h.call('launch_projectile', { def: 'Bullet_155mmGCT_HE', x: from.x, z: from.z, launcherId: s.pirate, targetId: target });
    await h.tick(5);
    const before = await endsOf(h, l.id);
    await h.call('destroy_thing', { id: target });
    const r = await flyOne(h, l);
    rounds.push({ id: l.id, target, endedBeforeDestroy: !!(before.impact || before.destroy), end: r.end?.type ?? null, hit: r.impact?.other_id ?? null, at: r.end ? { x: round(r.end.x, 2), z: round(r.end.z, 2) } : null });
    await settle(h, 30);
  }
  need('rounds that ended', 3, rounds.filter((x) => x.end).length);
  return {
    // Without CE the impact is on the ground; Combat Extended reports its impact on the gone target itself (its
    // intended target, destroyed: nothing takes damage), at the target's cell.
    checks: { inFlightWhenGone: rounds.every((x) => !x.endedBeforeDestroy), groundImpacts: rounds.every((x) => x.end === 'impact' && (x.hit === -1 || (mode === 'ce' && x.hit === x.target))) },
    facts: { rounds },
  };
}

// flight-map-edge: on the flat range's map, a patch at the middle of the east edge made open ground (clear_area,
// Concrete). Turret_U20mmFlak38_Base (unmanned) with its cell 6 cells from the east edge's cells, a held hostile 3 cells
// from them (in front of the turret): 20 shots, each ends (on the hostile, the ground, or off the map:
// turretShotsEnded), none is left alive after the run (noShotAlive), every end point is on the map (endsOnMap). Then 10
// rounds that fly over a ground cell 3 cells from the edge (launched 6 cells west of it: with CE from height 1 to height
// 1, a flat shot; without CE at the cell with VerticalAtTarget 1): each is removed off the map without an impact. No
// error. Where a shot that passes the hostile ends is a check without CE only (nothingLandsBeyondTarget): the kernel's
// rule (FlightRules.MaxTravel) brings a shot down short of the target's distance or flies it on 1.5 x the distance + 10
// cells, past the edge here, so none can land in the 2 cells beyond him. With CE a shot that passes him follows CE's
// arc and spread and may come down there (seen 2026-12-08: 2 of 20, docs/TODO.md 135): a fact (landedBeyond), not pass
// or fail.
async function flightMapEdge(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const size = (await h.call('status')).mapSize;
  const cz = s.m.cells.centre.z;
  const W = size.x;
  await h.call('clear_area', { x: W - 14, z: cz - 6, w: 14, h: 13, terrain: 'Concrete' });
  const at = { x: W - 7, z: cz - 3 };
  const target = { x: W - 4, z: cz - 3 };
  const turret = await placeTurret(h, s, UFLAK, { at, lines: [target] });
  const r = await fireAndCollect(h, { turret, target: { cell: target, pawn: true }, shots: 20, shotGap: 30, name: `${name}-turret` });
  needShots(need, 'turret shots', r);
  const beyond = r.shots.filter((x) => x.impact && x.hit === null && x.end.x > target.x + 1);
  await startTelemetry(h, `${name}-over`);
  const from = { x: W - 10, z: cz + 3 };
  const cell = { x: W - 4, z: cz + 3 };
  const over = [];
  for (let i = 0; i < 10; i++) {
    const args = { def: 'Bullet_20x138mm_AP', x: from.x, z: from.z, launcherId: s.pirate, tx: cell.x, tz: cell.z, height: 1, targetHeight: 1 };
    const l = await h.call('launch_projectile', args);
    if (mode === 'standalone') await h.call('set_member', { root: `thing:${l.id}`, path: 'VerticalAtTarget', value: 1 });
    const f = await flyOne(h, l, 300);
    const gone = await h.thing(l.id).catch(() => null);
    over.push({ id: l.id, end: f.end?.type ?? null, impact: !!f.impact, x: f.end ? round(f.end.x, 2) : null, gone: !gone || gone.destroyed === true || gone.spawned === false });
    await settle(h, 5);
  }
  need('over-flying rounds that ended', 10, over.filter((x) => x.end).length);
  // Every projectile the turret launched in its run (not only the first 20) is gone by now.
  const alive = [];
  for (const x of r.shots) {
    const t = await h.thing(x.id).catch(() => null);
    if (t && !t.destroyed && t.spawned !== false) alive.push(x.id);
  }
  const H = size.z ?? size.y ?? W;
  const offMap = r.shots.filter((x) => x.end && !(x.end.x >= 0 && x.end.x <= W && x.end.z >= 0 && x.end.z <= H));
  return {
    checks: {
      turretShotsEnded: r.shots.every((x) => x.end),
      noShotAlive: alive.length === 0,
      endsOnMap: offMap.length === 0,
      ...(mode === 'ce' ? {} : { nothingLandsBeyondTarget: beyond.length === 0 }),
      // Removed without an impact beyond the cell it flew over (with CE the destroy event is at its last point on the
      // map, within a tick of flight of the edge; without CE at the edge).
      overFlyersRemoved: over.every((x) => x.end === 'destroy' && !x.impact && x.gone && x.x > cell.x + 1),
    },
    facts: { mapWidth: W, turretCell: at, target, turretShots: r.shots.length, hits: r.shots.filter((x) => x.hitTarget).length, landedBeyond: beyond.length, beyondShots: beyond.map((x) => ({ id: x.id, end: x.end, along: x.along, cross: x.cross, flightTicks: x.flightTicks, origin: x.origin })), removedOffMap: r.shots.filter((x) => !x.impact).length, alive, offMap: offMap.map((x) => x.end), over },
  };
}

// flight-own-turret: Turret_20mmFlak38_Base (3x3) and Turret_127mmTypeC_Base (9x9, the largest direct-fire footprint
// whose minimum range allows a target this close), manned, 100 shots each at a held hostile 10 cells north of the
// turret's cell: no shot of the turret ends on the turret or its gunner, no damage event on either but from the fragments
// of its own shells, and none of those on the gunner (NoOwnFragmentOnGunner: the plan's Review Focus 3, "never ... its
// own gunner"; CE measured 0). The fragments' damage to the turret is compared with CE (Task 14, fix round 1): events on
// the turret per shot (ownFragmentOnTurretPerShot, band x0.5-x1.5, or within 0.05 for a turret whose shells throw none),
// and the share of shots after which the turret or gunner took such damage (ownFragmentShotShare: events within 120
// ticks of a shot's end; band atMost: x1.5 or +0.05, the kernel no more dangerous to its own crew).
const OWN_SHOTS = sized(100, 20);
async function flightOwnTurret(h, { mode, name, need }) {
  const facts = {};
  const checks = {};
  const values = {};
  for (const [k, def] of [['flak38', FLAK], ['typeC127', TYPE_C]]) {
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const at = rangeCell(s.m, SPOT);
    const cell = add(at, 0, 10);
    const turret = await placeTurret(h, s, def, { at, lines: [cell] });
    const r = await fireAndCollect(h, { turret, target: { cell, pawn: true }, shots: OWN_SHOTS, shotGap: 60, name: `${name}-${k}` });
    needShots(need, k, r);
    await ceFrames(h, mode);
    await h.tick(120);
    const own = [turret.id, turret.gunner];
    const onOwn = r.shots.filter((x) => own.includes(x.hit)).length;
    const all = (await damageLog(h)).filter((d) => own.includes(d.victim));
    const frag = all.filter((d) => /Fragment/.test(d.def));
    const dmg = all.filter((d) => !/Fragment/.test(d.def));
    checks[`${k}NoShotOnItself`] = onOwn === 0;
    checks[`${k}NoDamageOnItself`] = dmg.length === 0;
    const endTicks = r.shots.map((x) => (x.end ? x.tick + (x.flightTicks ?? 0) : null)).filter(Number.isFinite);
    const shotsHurting = endTicks.filter((t) => frag.some((d) => d.tick >= t && d.tick <= t + 120)).length;
    const onGunner = frag.filter((d) => d.victim === turret.gunner).length;
    checks[`${k}NoOwnFragmentOnGunner`] = onGunner === 0;
    values[k] = { ownFragmentOnTurretPerShot: round(frag.filter((d) => d.victim === turret.id).length / Math.max(1, r.shots.length), 3), ownFragmentShotShare: round(shotsHurting / Math.max(1, r.shots.length), 3) };
    facts[k] = { turret: def, half: turret.half, shots: r.shots.length, onTarget: r.shots.filter((x) => x.hitTarget).length, onOwn, ownDamage: dmg.slice(0, 5).map((d) => ({ victim: d.victim, def: d.def, amount: d.amount })), ownDamageEvents: dmg.length, ownFragmentDamageEvents: frag.length, ownFragmentOnTurret: frag.filter((d) => d.victim === turret.id).length, ownFragmentOnGunner: frag.filter((d) => d.victim === turret.gunner).length, targets: r.targets.length, wildlifeRemoved: r.wildlifeRemoved };
  }
  return { values, checks, facts };
}

// flight-save-load: Bullet_155mmGCT_HE launched at a ground cell 100 cells north and Bullet_20x138mm_AP at a held
// hostile 60 cells north; the game saved 8 ticks into their flight. Each flies on to its end (the unsaved twin), then the
// save is loaded and each flies on again: the loaded one ends within 2 ticks and 0.5 cells of its twin, on the same thing.
// The round is made harmless for the case (FLIGHT_SAVE_HARMLESS, withDefFields: its damage and its secondary damage 0),
// so both runs meet the same standing hostile when the shell passes over him (docs/TODO.md 125: the game's random state
// is not saved, so the round's wound differed after the load, and with it whether the shell could meet him). The
// hostile's states and damage events in both runs are facts.
const FLIGHT_SAVE_HARMLESS = [
  { def: 'Bullet_20x138mm_AP', path: 'def.projectile.damageAmountBase', value: 0 },
  { def: 'Bullet_20x138mm_AP', path: 'def.projectile.secondaryDamage[0].amount', value: 0 },
];
async function flightSaveLoad(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  const cell = add(c, 0, 100);
  const tc = add(c, 0, 60);
  await openLine(h, c, cell, 0);
  const target = await spawnHeld(h, tc);
  // The round deals no damage in either run (TODO 125): the game's random state is not saved, so its wound on the held
  // hostile was drawn afresh after the load, and whether he still stood when the shell passed over him 4 ticks later
  // decided whether the shell's flight could meet him (1 run in 15 ended on him in one run and flew on in the other).
  return withDefFields(h, FLIGHT_SAVE_HARMLESS, rangeCell(s.m, { x: 90, z: -90 }), async () => {
  await startTelemetry(h, `${name}-unsaved`);
  const shell = await h.call('launch_projectile', { def: 'Bullet_155mmGCT_HE', x: c.x, z: c.z, launcherId: s.pirate, tx: cell.x, tz: cell.z });
  const bullet = await h.call('launch_projectile', { def: 'Bullet_20x138mm_AP', x: c.x - 1, z: c.z, launcherId: s.pirate, targetId: target });
  await h.tick(8);
  const save = `amc_flight_save_${Date.now()}`;
  await h.call('save_game', { name: save });
  const savedAt = (await h.call('status')).ticksGame;
  // The held hostile's state on each tick (kept on change: up, downed, dead, gone), and his damage events.
  let states = [];
  const runTo = async () => {
    const ends = {};
    states = [];
    for (let t = 0; t < 300 && Object.keys(ends).length < 2; t++) {
      await h.tick(1);
      const st = await pawnState(h, target);
      const tick = (await h.call('status')).ticksGame;
      if (!states.length || states[states.length - 1].state !== st) states.push({ tick, state: st });
      for (const l of [shell, bullet]) {
        if (ends[l.id]) continue;
        const e = await endsOf(h, l.id);
        const x = e.impact ?? e.destroy;
        if (x) ends[l.id] = { tick: x.tick, x: round(x.x, 3), z: round(x.z, 3), type: x.type, hit: x.other_id };
      }
    }
    return ends;
  };
  const unsaved = await runTo();
  const unsavedStates = states;
  const unsavedDamage = (await damageLog(h)).filter((d) => d.victim === target).map((d) => `${d.tick}:${d.def}:${round(d.amount, 1)}:${d.downed ? 'downed' : ''}${d.killed ? 'killed' : ''}`);
  await h.call('load_save', { name: save });
  await waitPlaying(h, { intervalMs: 25 });
  const loadedAt = (await h.call('status')).ticksGame;
  await startTelemetry(h, `${name}-loaded`);
  const loaded = await runTo();
  const loadedStates = states;
  const loadedDamage = (await damageLog(h)).filter((d) => d.victim === target).map((d) => `${d.tick}:${d.def}:${round(d.amount, 1)}:${d.downed ? 'downed' : ''}${d.killed ? 'killed' : ''}`);
  const pairs = [shell, bullet].map((l) => {
    const a = unsaved[l.id];
    const b = loaded[l.id];
    return { id: l.id, def: l.def, unsaved: a ?? null, loaded: b ?? null, dTicks: a && b ? Math.abs(a.tick - b.tick) : null, dCells: a && b ? round(Math.hypot(a.x - b.x, a.z - b.z), 3) : null };
  });
  need('unsaved rounds that ended', 2, Object.keys(unsaved).length);
  need('loaded rounds that ended', 2, Object.keys(loaded).length);
  return {
    checks: {
      loadedAtSaveTick: loadedAt === savedAt,
      sameTick: pairs.every((p) => p.dTicks !== null && p.dTicks <= 2),
      samePlace: pairs.every((p) => p.dCells !== null && p.dCells <= 0.5),
      sameThing: pairs.every((p) => p.unsaved && p.loaded && p.unsaved.type === p.loaded.type && p.unsaved.hit === p.loaded.hit),
    },
    facts: { savedAt, loadedAt, pairs, hostile: { unsaved: { states: unsavedStates, damage: unsavedDamage }, loaded: { states: loadedStates, damage: loadedDamage } } },
  };
  });
}

// flight-step-parity (without CE): the same 50 rounds (Bullet_20x138mm_AP at ground cells 40 cells north, each round's
// flightSeed set right after its launch) over a field of 5 rows of 7 sandbags (hit points raised), flown once with the
// camera on the field (the game moves a projectile in view every tick) and once, on the range loaded again, with the
// camera away (every 15 ticks): the same end, thing and place for each (the tick of a hit on the way is the tick the
// game moved the projectile, a fact; a round that ends on the ground ends on the same tick). UpdateRateTicks right after the
// launch shows whether the camera made the difference (1 in view, 15 out of it); if it is 15 both times the harness
// could not move the view in this game, and FlightRulesTests same_result_in_steps_of_1_and_15 stands for the case.
const PARITY_SHOTS = 50;
async function flightStepParity(h, { mode, name, need }) {
  const runs = {};
  for (const view of ['on', 'away']) {
    const s = await range(h, mode);
    await dropColonists(h, s.m, []);
    const c = rangeCell(s.m, SPOT);
    for (let dx = -3; dx <= 3; dx++) await openLine(h, c, add(c, dx, 40), 0);
    for (let row = 0; row < 5; row++) {
      for (let dx = -3; dx <= 3; dx++) {
        const b = await h.call('spawn_thing', { defName: 'Sandbags', x: c.x + dx, z: c.z + 14 + row * 4 });
        await h.call('set_member', { root: `thing:${b.id}`, path: 'HitPoints', value: 1000000 });
      }
    }
    const cam = view === 'on' ? { x: c.x, z: c.z + 20, size: 30 } : { x: s.m.cells.centre.x + 90, z: s.m.cells.centre.z + 90, size: 8 };
    const moved = await h.call('camera', cam).then(() => true).catch(() => false);
    await startTelemetry(h, `${name}-${view}`);
    const rounds = [];
    for (let i = 0; i < PARITY_SHOTS; i++) {
      const dx = (i % 7) - 3;
      const l = await h.call('launch_projectile', { def: 'Bullet_20x138mm_AP', x: c.x, z: c.z, launcherId: s.pirate, tx: c.x + dx, tz: c.z + 40 });
      await h.call('set_member', { root: `thing:${l.id}`, path: 'flightSeed', value: 7919 * (i + 1) });
      const rate = Number(await read(h, `thing:${l.id}`, 'UpdateRateTicks'));
      const launch = (await h.call('events', { type: 'launch', id: l.id })).events[0];
      const f = await flyOne(h, l, 200);
      let hitCell = null;
      if (f.impact && f.impact.other_id >= 0) {
        const t = await h.thing(f.impact.other_id).catch(() => null);
        hitCell = t ? { x: t.x - c.x, z: t.z - c.z } : null;
      }
      rounds.push({ i, rate, end: f.end?.type ?? null, hit: f.impact ? (f.impact.other_id >= 0 ? 'thing' : 'ground') : 'none', hitCell, at: f.end ? { x: round(f.end.x - c.x, 3), z: round(f.end.z - c.z, 3) } : null, ticks: f.end && launch ? f.end.tick - launch.tick : null });
    }
    need(`rounds that ended (camera ${view})`, PARITY_SHOTS, rounds.filter((x) => x.end).length);
    runs[view] = { moved, rounds };
  }
  // The same things hit at the same places. The tick of a hit on the way is the tick the game moves the projectile
  // (every 15 ticks off screen, aligned to the game's tick count, not the launch), so it is a fact, not a check; the
  // end of a flight and a meeting with its target are on time (ProjectileCE.KernelUpdateRateTicks).
  const key = (r) => JSON.stringify([r.end, r.hit, r.hitCell, r.at]);
  const differ = runs.on.rounds.filter((r, i) => key(r) !== key(runs.away.rounds[i] ?? {}));
  const tickDiffers = runs.on.rounds.filter((r, i) => r.ticks !== runs.away.rounds[i]?.ticks);
  const rates = { on: [...new Set(runs.on.rounds.map((r) => r.rate))], away: [...new Set(runs.away.rounds.map((r) => r.rate))] };
  const cameraEffective = rates.on.includes(1) && !rates.away.includes(1);
  return {
    checks: {
      sameResults: differ.length === 0,
      someStopped: runs.on.rounds.some((r) => r.hit === 'thing'),
      groundEndsOnTime: tickDiffers.every((r) => r.hit === 'thing'),
    },
    facts: {
      cameraEffective,
      note: cameraEffective ? 'flown in single ticks (camera on) and in steps of 15 (camera away)' : 'the camera did not change the step in this game: FlightRulesTests same_result_in_steps_of_1_and_15 stands for this case',
      rates, cameraMoved: { on: runs.on.moved, away: runs.away.moved }, stopped: runs.on.rounds.filter((r) => r.hit === 'thing').length,
      differ: differ.slice(0, 5).map((r) => ({ on: r, away: runs.away.rounds[r.i] })), sample: runs.on.rounds.slice(0, 5),
      tickDiffers: { count: tickDiffers.length, groundOrTarget: tickDiffers.filter((r) => r.hit !== 'thing').length, first: tickDiffers.slice(0, 3).map((r) => [r.i, r.ticks, runs.away.rounds[r.i]?.ticks]) },
    },
  };
}

// ------------------------------------------------------------------ the case table

// ------------------------------------------------------------------ the phase 5 fix wave

// A method of the impact chain made to throw by the harness's fault_inject (test means only: a Harmony prefix of the
// harness, taken away again by fault_status clear). The game's tick list catches the exception and logs it once per
// thing: that error is expected (FAULT_ERROR) and is not a failure of the case (plainCase's expectedErrors).
const FAULT_ERROR = /RimTestHarness fault_inject/;
const FAULT_THROWS = 3;
async function withFault(h, method, times, fn) {
  await h.call('fault_inject', { method, times });
  try {
    const out = await fn();
    const f = (await h.call('fault_status', {})).faults.find((x) => x.method === method) ?? null;
    return { out, fault: f };
  } finally {
    await h.call('fault_status', { clear: true }).catch(() => {});
  }
}
const spawnedNow = async (h, id) => { const t = await h.thing(id).catch(() => null); return !!t && t.spawned !== false && !t.destroyed; };
const KERNEL = 'AbsolutelyMoreCannons.Standalone';

// flight-impact-throws (plain, without CE; the fix wave's I1): an impact that throws ends its projectile, once. Before the
// fix the kernel applied the impact's effect and destroyed the projectile last, so a throw anywhere in the chain (another
// mod's hook on TakeDamage, a shared impact prefix) left it alive at its flight's end, and it impacted again on every
// tick. Each set-up on its own ground cell of the flat range, the method throwing for its next FAULT_THROWS calls:
//   bullet     Bullet_20x138mm_AP launched at a ground cell 15 north, ProjectileCE.DamageHitThing throwing (before the
//              hit's effect): the round is gone (bulletGone) and its impact ran once (bulletImpactOnce: one call).
//   explosive  Bullet_76mmOtomelaraC_HE at a ground cell 15 north, ProjectileKernelBase.VanillaImpact throwing (the last
//              step, after the explosion and the shared impact prefixes): one explosion there (oneExplosion), the shell
//              gone (explosiveGone).
//   airburst   Bullet_76mmOtomelaraC_Airburst at a held hostile 25 north, CompAirburstFragments.Throw throwing: the shell
//              is gone (airburstGone: before the fix it stayed on the map, landed and inert, for good) and Throw ran
//              once (burstOnce).
//   stack      a stack of 20 Ammo_76mmOtomelaraC_HE with as many rounds queued as its stack limit (one goes off every
//              tick), AmmoBurning.TryDetonate throwing once: on the tick it threw the stack is one round smaller
//              (stackShrinks; before the fix the round was spent after its detonation, so a throw left the stack whole
//              and its next tick detonated again).
async function flightImpactThrows(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  const facts = {};
  const checks = {};
  await startTelemetry(h, name);

  const bulletAt = add(c, -20, 0);
  await openLine(h, bulletAt, add(bulletAt, 0, 15), 0);
  const b = await withFault(h, `${KERNEL}.ProjectileCE:DamageHitThing`, FAULT_THROWS, async () => {
    const l = await h.call('launch_projectile', { def: 'Bullet_20x138mm_AP', x: bulletAt.x, z: bulletAt.z, tx: bulletAt.x, tz: bulletAt.z + 15 });
    await h.tick(120);
    return { id: l.id, alive: await spawnedNow(h, l.id) };
  });
  need('bullet: impacts', 1, b.fault?.calls ?? 0);
  checks.bulletGone = !b.out.alive;
  checks.bulletImpactOnce = b.fault?.calls === 1;
  facts.bullet = { ...b.out, fault: b.fault };

  const heAt = add(c, 0, 0);
  await openLine(h, heAt, add(heAt, 0, 15), 0);
  const e = await withFault(h, `${KERNEL}.ProjectileKernelBase:VanillaImpact`, FAULT_THROWS, async () => {
    const since = (await explosionLog(h)).length;
    const cell = add(heAt, 0, 15);
    const l = await h.call('launch_projectile', { def: 'Bullet_76mmOtomelaraC_HE', x: heAt.x, z: heAt.z, tx: cell.x, tz: cell.z });
    await h.tick(120);
    const blasts = (await explosionLog(h)).slice(since).filter((x) => dist(x, { x: cell.x + 0.5, z: cell.z + 0.5 }) < 3 && x.def === 'Bomb');
    return { id: l.id, alive: await spawnedNow(h, l.id), explosions: blasts.length };
  });
  need('explosive: impacts', 1, e.fault?.calls ?? 0);
  checks.oneExplosion = e.out.explosions === 1;
  checks.explosiveGone = !e.out.alive;
  facts.explosive = { ...e.out, fault: e.fault };

  const abAt = add(c, 20, 0);
  const hostileAt = add(abAt, 0, 25);
  await openLine(h, abAt, add(hostileAt, 0, 5), 0);
  const hostile = await spawnHeld(h, hostileAt);
  const a = await withFault(h, 'AbsolutelyMoreCannons.CompAirburstFragments:Throw', FAULT_THROWS, async () => {
    const l = await h.call('launch_projectile', { def: AIRBURST_DIRECT, x: abAt.x, z: abAt.z, targetId: hostile });
    await h.tick(180);
    return { id: l.id, alive: await spawnedNow(h, l.id) };
  });
  await h.call('destroy_thing', { id: hostile }).catch(() => {});
  need('airburst: bursts', 1, a.fault?.calls ?? 0);
  checks.airburstGone = !a.out.alive;
  checks.burstOnce = a.fault?.calls === 1;
  facts.airburst = { ...a.out, fault: a.fault };

  const stackAt = add(c, 40, 0);
  const id = await spawnStack(h, 'Ammo_76mmOtomelaraC_HE', stackAt, 20);
  const limit = Number(await read(h, `thing:${id}`, 'def.stackLimit'));
  const st = await withFault(h, `${KERNEL}.AmmoBurning:TryDetonate`, 1, async () => {
    const before = await stackState(h, id);
    await h.call('set_member', { root: `thing:${id}`, path: 'cookOffQueued', value: limit });
    let threwAt = null;
    for (let t = 1; t <= 30 && threwAt === null; t++) {
      await h.tick(1);
      const f = (await h.call('fault_status', {})).faults[0];
      if (f && f.thrown > 0) threwAt = { tick: t, ...(await stackState(h, id)) };
    }
    return { before, threwAt };
  });
  await h.call('destroy_thing', { id }).catch(() => {});
  need('stack: a detonation that threw', 1, st.fault?.thrown ?? 0);
  checks.stackShrinks = st.out.threwAt !== null && !st.out.threwAt.gone && st.out.threwAt.count === st.out.before.count - 1;
  facts.stack = { limit, ...st.out, fault: st.fault };
  return { checks, facts, expectedErrors: FAULT_ERROR };
}

// flight-step-releases (plain, without CE; the fix wave's M6): after a flight step the kernel keeps no projectile, map or
// thing in its shared flight state (KernelFlightWorld.Shared, ProjectileCE.FlightScratch), which before the fix held the
// last projectile and its map until the next step, pinning an old map after a load. A round launched at a ground cell 15
// north and flown to its end, a held hostile on its line (so the step met a pawn): the shared world names no projectile,
// map, target or launcher, and the scratch list is empty (released).
async function flightStepReleases(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  await startTelemetry(h, name);
  await openLine(h, c, add(c, 0, 20), 0);
  const hostile = await spawnHeld(h, add(c, 0, 10));
  const r = await launchOne(h, { def: 'Bullet_20x138mm_AP', x: c.x, z: c.z, launcherId: s.pirate, tx: c.x, tz: c.z + 15 });
  await h.tick(5);
  await h.call('destroy_thing', { id: hostile }).catch(() => {});
  need('round ended', 1, r.end ? 1 : 0);
  const world = `static:${KERNEL}.KernelFlightWorld`;
  const kept = {};
  for (const f of ['projectile', 'map', 'target', 'ownLauncher', 'ownTurret', 'ownGunner', 'shieldTurret']) kept[f] = (await read(h, world, `Shared.${f}`, 0)) ?? null;
  kept.seen = Number(await read(h, world, 'Shared.seen.Count'));
  kept.scratch = Number(await read(h, `static:${KERNEL}.ProjectileCE`, 'FlightScratch.Count'));
  return {
    checks: { released: Object.entries(kept).every(([k, v]) => (k === 'seen' || k === 'scratch' ? v === 0 : v === null)) },
    facts: { kept, end: r.end?.type ?? null },
  };
}

// flight-ground-cell (both modes; parity with CE; the fix wave's I2): a direct-fire turret ordered onto a ground cell.
// Before the fix a shot at a ground cell that passed even a little above the ground there (half of them, since every shot
// has an up/down deviation) flew on to 1.5 x the distance + 10 cells. Now it comes down where its line from the muzzle
// meets the ground (FlightRules.MaxTravel: d x h / (h - vertical)), and a thing standing on the aimed cell is met by the
// arrival rule an aimed thing gets. Two set-ups on the flat range:
//   landing  Turret_76mmOtomelaraC_Base (HE), manned, at the ground cell 40 north, GROUND_SHOTS shots: along (how far
//            beyond the cell each ended, along the line). Check landsNear: every shot ends within GROUND_NEAR cells of
//            the cell along the line. The bound comes from the rule, not from CE: from the OTO's barrel (about 1.2 cells
//            up) a shot 0.25 cells high or low at 40 cells comes down 7.7 cells beyond or 6.9 short, and an aimed
//            Shooting-10 gunner's up/down deviation there is about 0.15 cells; the defect lands half the shots 30 cells
//            beyond.
//   onCell   Turret_20mmFlak38_Base, manned, its round harmless (harmlessRound), at the ground cell 30 north with a held
//            hostile standing on it, GROUND_SHOTS shots: the share that struck him. Check hitsPawnOnCell: at least one
//            did (before the fix none could: the aimed cell's things are skipped on the way and the flight's ground end
//            struck nothing).
// Parity: landing.alongMean, landing.alongSd, onCell.hitShare against CE's reference.
const GROUND_SHOTS = sized(60, 20);
const GROUND_NEAR = 10;
async function flightGroundCell(h, { mode, name, need }) {
  const values = {};
  const facts = {};
  {
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const at = rangeCell(s.m, SPOT);
    const cell = add(at, 0, 40);
    await openLine(h, at, add(cell, 0, 40), 0);
    const turret = await placeTurret(h, s, OTO, { at, lines: [cell] });
    const r = await fireAndCollect(h, { turret, target: { cell }, shots: GROUND_SHOTS, shotGap: 30, name: `${name}-landing` });
    needShots(need, 'landing', r);
    const along = r.shots.map((x) => x.along).filter(Number.isFinite);
    const st = stats(along);
    values.landing = { alongMean: mean(along), alongSd: st.sd };
    facts.landing = { ammo: turret.ammo, n: along.length, alongMax: round(Math.max(...along), 2), alongMin: round(Math.min(...along), 2), beyond5: along.filter((x) => x > 5).length, along: along.map((x) => round(x, 2)), flewOn: along.filter((x) => x > 20).length };
    facts.landsNear = along.length > 0 && along.every((x) => Math.abs(x) <= GROUND_NEAR);
  }
  {
    const s = await range(h, mode);
    await dropColonists(h, s.m, [s.gunner]);
    const at = rangeCell(s.m, SPOT);
    const cell = add(at, 0, 30);
    await openLine(h, at, add(cell, 0, 30), 0);
    const turret = await placeTurret(h, s, FLAK, { at, lines: [cell] });
    const pawn = await spawnHeld(h, cell);
    const r = await harmlessRound(h, turret, () => fireAndCollect(h, { turret, target: { cell }, shots: GROUND_SHOTS, shotGap: 24, name: `${name}-oncell` }));
    await h.call('destroy_thing', { id: pawn }).catch(() => {});
    needShots(need, 'onCell', r);
    const hits = r.shots.filter((x) => x.hit === pawn).length;
    values.onCell = { hitShare: r.shots.length ? round(hits / r.shots.length, 3) : null };
    facts.onCell = { pawn, hits, shots: r.shots.length, hitOther: r.shots.filter((x) => x.hit !== null && x.hit !== pawn).map((x) => x.hit), along: r.shots.map((x) => x.along) };
  }
  return { values, facts, checks: { landsNear: facts.landsNear, hitsPawnOnCell: facts.onCell.hits > 0 } };
}

// fragments-battle-log (plain, both modes; the fix wave's I3): a fragment that hits nobody writes nothing to the battle
// log, and one that hits a pawn is logged. Before the fix every fragment wrote an entry, and a fragment of an unmanned
// turret's shell that hit no pawn (its entry concerns no pawn) started a whole new Battle, kept for 7 game days: 40-odd a
// shell. An unmanned Turret_U20mmFlak38_Base is the launcher (a turret: no pawn); the shell is Bullet_203mmSKC34_HE (a
// flat spray of 46 fragments), its blast off (damageAmountBase 0, withDefFields: no explosion entry for a pawn), launched
// 20 cells at a ground cell:
//   misses  BATTLE_SHELLS shells at an open cell with no pawn near: the battle log gains no battle for the fragments
//           that hit no pawn and no turret (missesWriteNoBattle: at most one new battle for each fragment that struck a
//           pawn or a turret, which are logged; one now and then strikes the launcher turret).
//   hits    a ring of 12 held Drifters 4 cells round the cell (as fragments-hurt), shells until a fragment has hurt one
//           (at most BATTLE_SHELLS + 2): every ring pawn a fragment hurt has a ranged-impact entry naming him in the
//           battle log (pawnHitLogged).
const BATTLE_SHELLS = 2;
const BATTLE_SCAN = 400;
async function battleCount(h) { return Number(await read(h, 'static:Verse.Find', 'BattleLog.Battles.Count')); }
// The ids of the pawns named as recipients of ranged-impact entries, over the newest battles (at most BATTLE_SCAN entries).
async function rangedRecipients(h) {
  const out = new Set();
  const n = await battleCount(h);
  let scanned = 0;
  for (let i = 0; i < n && scanned < BATTLE_SCAN; i++) {
    const k = Number(await read(h, 'static:Verse.Find', `BattleLog.Battles[${i}].Entries.Count`));
    for (let j = 0; j < k && scanned < BATTLE_SCAN; j++, scanned++) {
      const p = `BattleLog.Battles[${i}].Entries[${j}]`;
      const e = await h.call('read_object', { root: 'static:Verse.Find', path: `${p}.recipientPawn`, depth: 0 }).catch(() => null);
      if (!e || e.value === null || !/RangedImpact/.test((await h.call('read_object', { root: 'static:Verse.Find', path: p, depth: 0 })).type ?? '')) continue;
      const id = Number(await read(h, 'static:Verse.Find', `${p}.recipientPawn.thingIDNumber`));
      if (Number.isFinite(id)) out.add(id);
    }
  }
  return out;
}
async function fragmentsBattleLog(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, { x: 0, z: 30 });
  const from = add(c, 0, -20);
  await openArea(h, c, 5);
  await openLine(h, from, c, 0);
  const turret = await h.call('spawn_thing', { defName: UFLAK, x: from.x - 4, z: from.z, faction: 'player' });
  const facts = { misses: [], hits: [] };
  let missesWriteNoBattle = true;
  let pawnHitLogged = false;
  await withDefFields(h, [{ def: HURT_SHELL, path: 'def.projectile.damageAmountBase', value: 0 }], from, async () => {
    for (let i = 0; i < BATTLE_SHELLS; i++) {
      await startTelemetry(h, `${name}-miss-${i}`);
      const before = await battleCount(h);
      const r = await launchOne(h, { def: HURT_SHELL, x: from.x, z: from.z, launcherId: turret.id, tx: c.x, tz: c.z, height: 1.0, targetHeight: 0 });
      await ceFrames(h, mode);
      await settle(h, 150);
      const frags = await fragmentsOf(h, r.end, r.l.id);
      const after = await battleCount(h);
      need(`miss shell ${i + 1}: fragments thrown`, 1, frags.length);
      const struck = [];
      for (const f of frags.filter((x) => x.hit !== null)) {
        const t = await h.thing(f.hit).catch(() => null);
        struck.push({ id: f.hit, def: t?.def ?? null, logged: !!t && (!!t.pawn || !!t.turret) });
      }
      const logged = struck.filter((x) => x.logged).length;
      facts.misses.push({ fragments: frags.length, struck, battlesBefore: before, battlesAfter: after });
      if (after - before > logged) missesWriteNoBattle = false;
    }
    for (let i = 0; i < BATTLE_SHELLS + 2 && !facts.hits.some((x) => x.hurt.length); i++) {
      await startTelemetry(h, `${name}-hit-${i}`);
      const ring = [];
      for (let k = 0; k < 12; k++) {
        const a = ((15 + 30 * k) * Math.PI) / 180;
        ring.push(await spawnHeld(h, { x: Math.round(c.x + 4 * Math.sin(a)), z: Math.round(c.z + 4 * Math.cos(a)) }));
      }
      const r = await launchOne(h, { def: HURT_SHELL, x: from.x, z: from.z, launcherId: turret.id, tx: c.x, tz: c.z, height: 1.0, targetHeight: 0 });
      await ceFrames(h, mode);
      await settle(h, 150);
      const hurt = [...new Set((await damageLog(h)).filter(isFragmentDamage).filter((d) => ring.includes(d.victim)).map((d) => d.victim))];
      const named = hurt.length ? await rangedRecipients(h) : new Set();
      facts.hits.push({ hurt, logged: hurt.filter((p) => named.has(p)), ended: !!r.end });
      if (hurt.length) pawnHitLogged = hurt.every((p) => named.has(p));
      for (const id of ring) await h.call('destroy_thing', { id }).catch(() => {});
    }
  });
  await h.call('destroy_thing', { id: turret.id }).catch(() => {});
  need('a ring pawn hurt by a fragment', 1, facts.hits.filter((x) => x.hurt.length).length);
  return { checks: { missesWriteNoBattle, pawnHitLogged }, facts };
}

// airburst-launcher-gone (plain, without CE; the fix wave's M3): a proximity airburst shell whose launcher is destroyed in
// flight still bursts at a hostile. Before the fix the fuse judged hostility against the launcher thing, false once it is
// destroyed, and the shell was a dud. An unmanned Turret_U20mmFlak38_Base of the player is the launcher of
// Bullet_76mmOtomelaraC_Airburst launched at a held Pirate 25 cells north; the turret is destroyed 3 ticks after the
// launch; LAUNCHER_GONE_SHELLS shells: each bursts (fragments thrown near the hostile: burstsWithoutLauncher). The shell
// remembers its launcher's faction at launch (saved).
const LAUNCHER_GONE_SHELLS = 3;
async function airburstLauncherGone(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  const shells = [];
  for (let i = 0; i < LAUNCHER_GONE_SHELLS; i++) {
    await startTelemetry(h, `${name}-${i}`);
    const from = add(c, i * 10, 0);
    const at = add(from, 0, 25);
    await openLine(h, from, add(at, 0, 5), 0);
    const hostile = await spawnHeld(h, at);
    const turret = await h.call('spawn_thing', { defName: UFLAK, x: from.x - 3, z: from.z, faction: 'player' });
    const l = await h.call('launch_projectile', { def: AIRBURST_DIRECT, x: from.x, z: from.z, launcherId: turret.id, targetId: hostile });
    await h.tick(3);
    await h.call('destroy_thing', { id: turret.id }).catch(() => {});
    const r = await flyOne(h, l);
    await settle(h, 60);
    const frags = await fragmentsOf(h, r.end, l.id, 4);
    shells.push({ id: l.id, ended: r.end?.type ?? null, fragments: frags.length, endFromHostile: r.end ? round(dist(r.end, { x: at.x + 0.5, z: at.z + 0.5 }), 2) : null });
    await h.call('destroy_thing', { id: hostile }).catch(() => {});
  }
  need('shells that ended', LAUNCHER_GONE_SHELLS, shells.filter((x) => x.ended).length);
  return { checks: { burstsWithoutLauncher: shells.every((x) => x.fragments > 0) }, facts: { shells } };
}

// indirect-reach-follows-ammo (plain, without CE; the fix wave's M5): an indirect gun's reach (the verb's EffectiveRange,
// capped by its largest charge's 45-degree range under its shell's gravity factor) is worked out once per loaded ammo
// and follows a change of the loaded ammo. Turret_152mmMsta_indirect_Base (two ammos), unmanned: its reach with its first ammo
// (twice, the same: reachSteady); its second ammo's shell given a gravity factor 100 times its own for the run
// (withDefFields) and that ammo loaded: the reach falls (followsAmmo); the first ammo loaded again: the first reach
// (backToFirst).
const MSTA_INDIRECT = 'Turret_152mmMsta_indirect_Base';
async function indirectReachFollowsAmmo(h, { mode, name, need }) {
  const s = await range(h, mode);
  await dropColonists(h, s.m, []);
  const c = rangeCell(s.m, SPOT);
  await openArea(h, c, 4);
  const t = await h.call('spawn_thing', { defName: MSTA_INDIRECT, x: c.x, z: c.z, faction: 'player' });
  const root = `thing:${t.id}`;
  const reach = async () => Number(await read(h, root, 'AttackVerb.EffectiveRange'));
  const ammoA = await read(h, root, 'CompAmmo.CurrentAmmo.defName');
  const n = Number(await read(h, root, 'CompAmmo.CurAmmoSet.ammoTypes.Count'));
  let ammoB = null;
  let shellB = null;
  for (let i = 0; i < n && !ammoB; i++) {
    const a = await read(h, root, `CompAmmo.CurAmmoSet.ammoTypes[${i}].ammo.defName`);
    if (a !== ammoA) { ammoB = a; shellB = await read(h, root, `CompAmmo.CurAmmoSet.ammoTypes[${i}].projectile.defName`); }
  }
  if (!ammoB) throw new SetupError(`${MSTA_INDIRECT} has one ammo only`);
  await h.call('turret_ammo', { id: t.id, ammoDef: ammoA });
  const r1 = await reach();
  const r1again = await reach();
  const gravity = Number(await read(h, root, `CompAmmo.CurAmmoSet.ammoTypes[0].projectile.projectile.gravityFactor`).catch(() => 5)) || 5;
  const r2 = await withDefFields(h, [{ def: shellB, path: 'def.projectile.gravityFactor', value: gravity * 100 }], add(c, 6, 6), async () => {
    await h.call('turret_ammo', { id: t.id, ammoDef: ammoB });
    return reach();
  });
  await h.call('turret_ammo', { id: t.id, ammoDef: ammoA });
  const r3 = await reach();
  await h.call('destroy_thing', { id: t.id }).catch(() => {});
  need('reach read', 1, Number.isFinite(r1) ? 1 : 0);
  return {
    checks: { reachSteady: r1 === r1again, followsAmmo: Number.isFinite(r2) && r2 < r1, backToFirst: r3 === r1 },
    facts: { ammoA, ammoB, shellB, r1, r2, r3 },
  };
}

// The sorting of checks, in one place (the header's "Two kinds of check"):
//   - a case's reference numbers: their kind is their band's, det() or par(), in TABLE below (bandOf);
//   - a case's own checks: every name a measure returns under `checks` is functional (pass/fail in every run); a name
//     it returns under `parity` must be listed here as [the case that returns it, what it compares] (sortChecks enforces
//     both ways, and the case; parity_report.mjs reads the case from here).
// A check that guards an error or a mechanic that does not work is never listed here.
export const PARITY_CHECKS = {
  aimedSkillOrderFull: ['ref-dispersion', 'every pair of R-CE 1.4\'s sway table in order (the gate keeps the pairs a factor of 2 apart: aimedSkillOrder)'],
  fcsOrderFull: ['ref-dispersion', 'each better FCS item at least 25 % tighter than the one below (the gate keeps Spacer at most 0.75 of Basic: fcsOrder)'],
  recoilOverrideShare: ['ref-burst-pattern', 'miss share of shots 2-4 at recoil reduction 90 at most 0.3 of the share at 0 (the gate keeps shot 2 at 90: recoilOverride)'],
  nightWithin20: ['ref-dark-rain', 'the night SD within 20 % of the clear day\'s (the gate keeps at most 1.5 x: nightNotWidened)'],
  rainWithin20: ['ref-dark-rain', 'the rain SD within 20 % of the clear day\'s (the gate keeps at most 1.5 x: rainNotWidened)'],
  damageArmourDefeating70: ['ref-armour', 'every defeating round deals the marine at least 0.7 of its unarmoured damage (the gate keeps 0.55: damageArmourDefeating)'],
  damageArmourUnarmoured20: ['ref-armour', 'every round\'s mean damage to the unarmoured pawn within 20 % of CE\'s'],
  fragmentsReach: ['ref-fragments', 'share within 3 cells +-0.15 of CE\'s, farthest x0.5-x1.5 of CE\'s (the gate keeps fragmentsFlyOut)'],
  indirectPattern: ['ref-indirect', 'along SD x0.67-x1.5 of CE\'s, cross SD x0.67-x1.5 or under 0.3 (the gate keeps indirectSpreadSane)'],
  nightWithin25: ['indirect-night', 'the night along-track SD within 25 % of the day\'s (the gate keeps at most 1.5 x: nightNotWidened)'],
  rainWithin25: ['indirect-night', 'the rain along-track SD within 25 % of the day\'s (the gate keeps at most 1.5 x: rainNotWidened)'],
  lightExtensionWithin25: ['indirect-night', 'with the light extension, the night along-track SD within 25 % of the day\'s (the gate keeps at most 1.5 x: lightExtensionNotWidened)'],
};

const bands = (fn) => fn;
const spreadOr = (k, other) => (/(^|\.)(sd|max|alongSd|crossSd)$/.test(k) ? SPREAD : other);
// A case compared with CE (combatCase); its bandOf is kept on the entry for parity_report.mjs.
const C = (name, area, measure, bandOf, extra = {}) => ({ run: combatCase(name, measure, bandOf), bandOf, modes: ['ce', 'standalone'], area, ...extra });
// A plain case of the flight area (plainCase: its own checks, no reference).
const P = (name, measure, modes = ['ce', 'standalone']) => ({ run: plainCase(name, measure), modes, area: 'flight' });

const TABLE = {
  'ref-dispersion': C('ref-dispersion', 'accuracy', refDispersion, bands((k) => (/\.max$/.test(k) ? DISPERSION_MAX : DISPERSION_SD))),
  'ref-burst-pattern': C('ref-burst-pattern', 'accuracy', refBurstPattern, bands((k) => (/^hitShare\.shot[12]$/.test(k) ? par({ abs: 0.2 }) : SHARE))),
  'ref-dark-rain': C('ref-dark-rain', 'accuracy', refDarkRain, bands(() => DISPERSION_SD)),
  'ref-spread-reduction': C('ref-spread-reduction', 'accuracy', refSpreadReduction, bands((k) => (k === 'ratio90over0' ? par({ none: true }) : DISPERSION_SD))),
  'ref-no-damage-rounds': C('ref-no-damage-rounds', 'explosions', refNoDamageRounds, bands(() => EQUAL)),
  'ref-speed': C('ref-speed', 'flight', refSpeed, bands(() => TIME)),
  'ref-armour': C('ref-armour', 'damage', refArmour, bands((k) => (/deflected$/.test(k) ? SHARE : par({ ratio: [0.67, 1.5], abs: 3 })))),
  // damage-secondary: every entry's chance is 1, so one secondary application per hit is exact (deterministic), not a share.
  'damage-secondary': C('damage-secondary', 'damage', damageSecondary, bands(() => det({ abs: 0.15 }))),
  'damage-cookoff-scale': { run: plainCase('damage-cookoff-scale', damageCookoffScale), modes: ['standalone'], area: 'damage' },
  'damage-armour-rule': { run: plainCase('damage-armour-rule', damageArmourRule), modes: ['standalone'], area: 'damage' },
  'he-direct-spread': { run: plainCase('he-direct-spread', heDirectSpread), modes: ['standalone'], area: 'damage' },
  'damage-buildings': C('damage-buildings', 'damage', damageBuildings, bands(() => det({ rel: 0.2 }))),
  // ref-explosion: the blast (`.bomb`) at a fixed distance is deterministic; `.all` adds stray fragments (parity); without CE
  // the three numbers vanilla's falloff moves (FALLOFF_PENDING) are parity, with their reason.
  'ref-explosion': C('ref-explosion', 'explosions', refExplosion, bands((k, mode) => (/\.all$/.test(k) ? par({ ratio: [0.67, 1.5], abs: 5 }) : mode !== 'ce' && FALLOFF_PENDING[k] ? par({ ratio: [0.67, 1.5], abs: 5, why: FALLOFF_WHY }) : det({ ratio: [0.67, 1.5], abs: 5 })))),
  'explosion-in-wall': { ...P('explosion-in-wall', explosionInWall), area: 'explosions' },
  'explosion-comp-order': { ...P('explosion-comp-order', explosionCompOrder), area: 'explosions' },
  'explosion-overhead-ap': C('explosion-overhead-ap', 'explosions', explosionOverheadAp, bands(() => det({ rel: 0.3 }))),
  'explosion-nuclear-shake': { ...P('explosion-nuclear-shake', explosionNuclearShake), area: 'explosions' },
  'explosion-killed-corpse': { ...P('explosion-killed-corpse', explosionKilledCorpse, ['standalone']), area: 'explosions' },
  'explosion-not-ours': { ...P('explosion-not-ours', explosionNotOurs, ['standalone']), area: 'explosions' },
  'explosion-bullet-blast': C('explosion-bullet-blast', 'explosions', explosionBulletBlast, bands(() => det({ rel: 0.3 }))),
  'ref-fragments': C('ref-fragments', 'fragments', refFragments, bands((k) => (/within(1_5|3)$/.test(k) ? SHARE : /end(Median|Max)$/.test(k) ? par({ ratio: [0.5, 2], abs: 2 }) : COUNT))),
  'ref-airburst': C('ref-airburst', 'fragments', refAirburst, bands((k) => (/dud$/.test(k) ? EQUAL : /burstDistance$/.test(k) ? par({ ratio: [0.67, 1.5], abs: 1 }) : COUNT))),
  'fragments-hurt': C('fragments-hurt', 'fragments', fragmentsHurt, bands(() => par({ abs: 3 }))),
  'fragments-wall': { ...P('fragments-wall', fragmentsWall), area: 'fragments' },
  'fragments-performance': { ...P('fragments-performance', fragmentsPerformance), area: 'fragments' },
  'fragments-kill-target': { ...P('fragments-kill-target', fragmentsKillTarget, ['standalone']), area: 'fragments' },
  'airburst-altitude': { ...P('airburst-altitude', airburstAltitude), area: 'fragments' },
  'airburst-save-load': { ...P('airburst-save-load', airburstSaveLoad, ['standalone']), area: 'fragments' },
  'ref-guided': C('ref-guided', 'guided', refGuided, bands(() => SHARE)),
  'guided-first-tick': { ...P('guided-first-tick', guidedFirstTick), area: 'guided' },
  'guided-retarget': { ...P('guided-retarget', guidedRetarget), area: 'guided' },
  'guided-indirect': { ...P('guided-indirect', guidedIndirect), area: 'guided' },
  'guided-save-load': { ...P('guided-save-load', guidedSaveLoad, ['standalone']), area: 'guided' },
  'guided-ground-cell': { ...P('guided-ground-cell', guidedGroundCell), area: 'guided' },
  'guided-overhead-retarget': { ...P('guided-overhead-retarget', guidedOverheadRetarget, ['standalone']), area: 'guided' },
  'ref-traverse': C('ref-traverse', 'traverse', refTraverse, bands(() => det({ rel: 0.1, abs: 2 }))),
  'ref-shield': C('ref-shield', 'shield', refShield, bands(() => SHARE)),
  'shield-penetration': { ...P('shield-penetration', shieldPenetration), area: 'shield' },
  'shield-kernel-projectile': C('shield-kernel-projectile', 'shield', shieldKernelProjectile, bands(() => SHARE)),
  'shield-other-pawn-untouched': { ...P('shield-other-pawn-untouched', shieldOtherPawnUntouched), area: 'shield' },
  'shield-pawn-fire': C('shield-pawn-fire', 'shield', shieldPawnFire, bands(() => SHARE)),
  'ref-indirect': C('ref-indirect', 'indirect', refIndirect, bands((k) => spreadOr(k, TIME))),
  'indirect-night': C('indirect-night', 'indirect', indirectNight, bands(() => par({ rel: 0.5 }))),
  'indirect-over-walls': { ...P('indirect-over-walls', indirectOverWalls), area: 'indirect' },
  'indirect-roofs': { ...P('indirect-roofs', indirectRoofs), area: 'indirect' },
  'indirect-min-range': { ...P('indirect-min-range', indirectMinRange), area: 'indirect' },
  'indirect-save-load': { ...P('indirect-save-load', indirectSaveLoad, ['standalone']), area: 'indirect' },
  'indirect-all-fifteen': { ...P('indirect-all-fifteen', indirectAllFifteen), area: 'indirect' },
  'indirect-range-estimate': { ...P('indirect-range-estimate', indirectRangeEstimate), area: 'indirect' },
  'indirect-range-error': C('indirect-range-error', 'indirect', indirectRangeError, bands(() => SPREAD)),
  'ref-casings': C('ref-casings', 'casings', refCasings, bands((k) => (/flecksPerShot$/.test(k) ? COUNT : SHARE))),
  'casings-flecks': { ...P('casings-flecks', casingsFlecks), area: 'casings' },
  'casings-filth': { ...P('casings-filth', casingsFilth, ['standalone']), area: 'casings' },
  'casings-none': { ...P('casings-none', casingsNone), area: 'casings' },
  'ammo-detonate': C('ammo-detonate', 'ammo', ammoDetonate, bands((k) => (k === 'wholeStack.radius' ? det({ rel: 0.02 }) : par({ ratio: [0.5, 2], abs: 5 })))),
  'ammo-cookoff': C('ammo-cookoff', 'ammo', ammoCookoff, bands(() => par({ ratio: [0.5, 2], abs: 3 }))),
  'ammo-autoloader-drop': { ...P('ammo-autoloader-drop', ammoAutoloaderDrop), area: 'ammo' },
  'ammo-safe': { ...P('ammo-safe', ammoSafe), area: 'ammo' },
  'ammo-save-load': { ...P('ammo-save-load', ammoSaveLoad, ['standalone']), area: 'ammo' },
  'flight-speed': { run: combatCase('flight-speed', flightSpeed, bands(() => TIME), { refFrom: 'ref-speed' }), bandOf: bands(() => TIME), refFrom: 'ref-speed', modes: ['ce', 'standalone'], area: 'flight' },
  'flight-wall-at-tip': P('flight-wall-at-tip', flightWallAtTip),
  'flight-cover-near-muzzle': C('flight-cover-near-muzzle', 'flight', flightCoverNearMuzzle, bands(() => SHARE)),
  'flight-over': P('flight-over', (h, ctx) => overOrShort(h, ctx, 2), ['standalone']),
  'flight-short': P('flight-short', (h, ctx) => overOrShort(h, ctx, -2), ['standalone']),
  'flight-target-gone': P('flight-target-gone', flightTargetGone),
  'flight-map-edge': P('flight-map-edge', flightMapEdge),
  'flight-own-turret': C('flight-own-turret', 'flight', flightOwnTurret, bands((k) => (/ownFragmentOnTurretPerShot$/.test(k) ? par({ ratio: [0.5, 1.5], abs: 0.05 }) : par({ atMost: { ratio: 1.5, abs: 0.05 } })))),
  'flight-save-load': P('flight-save-load', flightSaveLoad, ['standalone']),
  'flight-step-parity': P('flight-step-parity', flightStepParity, ['standalone']),
  'traverse-mid-burst': { ...P('traverse-mid-burst', traverseMidBurst), area: 'traverse' },
  'aim-after-snapshot': C('aim-after-snapshot', 'traverse', aimAfterSnapshot, bands(() => det({ abs: 3 }))),
  'traverse-save-load': { ...P('traverse-save-load', traverseSaveLoad, ['standalone']), area: 'traverse' },
  'traverse-stale-state': { ...P('traverse-stale-state', traverseStaleState, ['standalone']), area: 'traverse' },
  'flight-impact-throws': P('flight-impact-throws', flightImpactThrows, ['standalone']),
  'flight-step-releases': P('flight-step-releases', flightStepReleases, ['standalone']),
  'flight-ground-cell': C('flight-ground-cell', 'flight', flightGroundCell, bands((k) => (/hitShare$/.test(k) ? SHARE : spreadOr(k, par({ abs: 2 }))))),
  'fragments-battle-log': { ...P('fragments-battle-log', fragmentsBattleLog), area: 'fragments' },
  'airburst-launcher-gone': { ...P('airburst-launcher-gone', airburstLauncherGone, ['standalone']), area: 'fragments' },
  'indirect-reach-follows-ammo': { ...P('indirect-reach-follows-ammo', indirectReachFollowsAmmo, ['standalone']), area: 'indirect' },
};

// Pending cases: a case whose mechanic is not built yet without CE, and the task of the phase 5 plan that builds it. It
// is declared for CE mode only (where its numbers are recorded and its functional checks run); named explicitly it runs
// without CE too (and fails while it is pending). Each task removes the flag of its cases. Since the gate restructure
// (2026-12-07) a statistic outside its band is not a reason to be pending: such a number goes to the parity report, and
// the case runs its functional checks in both modes (ref-armour, docs/TODO.md 115; ref-explosion's three 76 mm numbers,
// docs/TODO.md 120, were never pending as a case).
const PENDING = {};

export const CASES = Object.fromEntries(Object.entries(TABLE).map(([n, c]) => [n, PENDING[n] ? { ...c, modes: ['ce'], pendingUntil: PENDING[n] } : c]));

async function main() {
  const args = parseArgs();
  RECORD = args['record-reference'] === true;
  const mode = String(args.mode || '');
  if (RECORD && mode !== 'ce') {
    console.log(JSON.stringify({ case: args.case ?? null, mode, pass: false, setupError: '--record-reference records CE mode only' }));
    process.exit(2);
  }
  if (RECORD && args.parity) {
    console.log(JSON.stringify({ case: args.case ?? null, mode, pass: false, setupError: '--record-reference and --parity do not go together (both run full size; record first, then compare)' }));
    process.exit(2);
  }
  let table = CASES;
  const all = !args.case || args.case === 'all';
  const pending = Object.keys(CASES).filter((n) => CASES[n].pendingUntil && !CASES[n].modes.includes(mode));
  if (all && pending.length) for (const n of pending) console.error(`pending: ${n} (${mode}; until ${CASES[n].pendingUntil}; name it to run it)`);
  if (!all) {
    const named = String(args.case).split(',');
    table = Object.fromEntries(Object.entries(CASES).map(([n, c]) => [n, named.includes(n) && c.pendingUntil ? { ...c, modes: [...new Set([...c.modes, mode])] } : c]));
  }
  await runCli(table, { tmpPrefix: 'amc-combat-', args });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
