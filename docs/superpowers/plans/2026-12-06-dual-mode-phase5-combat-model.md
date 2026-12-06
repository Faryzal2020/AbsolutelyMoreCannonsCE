# Dual-mode phase 5: a faster test base, then the combat model — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Without Combat Extended, AMC's turrets fight with a combat model of their own that feels like CE with AMC on top and is fed the same XML numbers: accuracy (sway, mounted recoil, spread, aim modes, FCS and accuracy-override bonuses), armour penetration and damage through global constants, explosions, fragments, secondary damage, airburst, the guided 76 mm round, inertial traverse, the open-top gun shield, casings, and same-map indirect fire with charges. Before any of that is built, the tests get a faster and steadier base (prepared reusable test maps, fewer game launches, a quick gate), and every phase 5 test is written on it.

**Architecture:** Two parts. **Part A (Tasks 1-6)** changes only test tooling: the harness pauses a game the moment it is playable, a script builds a few cleared "range" maps per mode and saves them into a cache, every scenario loads a range instead of generating a random map, and the gate is rebuilt to launch far fewer games and to offer a quick mode. **Part B (Tasks 7-20)** is the combat model, all under `Source/AbsolutelyMoreCannons/Standalone/`. Its centre is the kernel's own flight for its projectiles (own position, heading and speed per projectile, its own walk over the cells crossed, its own rule for hitting the intended target), because the research shows vanilla's flight cannot give per-charge speed, homing, a line of fire judged from the muzzle, or damage from overhead armour-piercing shells. Around it: a pure accuracy model that turns the XML numbers into a sideways and an up/down deviation per shot; the shot leaves along the barrel; the up/down deviation decides whether the shot passes over the target, falls short, or meets it ("2.5D": flat flight, with a height test at the target only). CE mode is measured first and is the reference; the CE payload stays byte-identical unless the owner approves one of the two fixes this plan asks about.

**Tech Stack:** C# (`net10.0`, `Krafs.Rimworld.Ref`, `Lib.Harmony` 3.0), RimWorld 1.7 (game 1.7.5028), RimTestHarness (C# mod + Node runner), bash and Node for dev scripts.

**Spec:** `docs/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md`. Read "Anti-goals", "Mechanic mapping" (the rows marked Analogue), "Standalone kernel components" (Verbs, Projectiles, the accuracy model's three requirements), "Conversion constants", "Testing", "Phases" (5).

**Research (read the part your task names; do not re-derive it):**
- `docs/superpowers/research/2026-12-06-phase5-amc-combat-inventory.md` — **R-INV**: the 56 turrets by kind, every phase 5 XML field with counts and examples (section 1), what the kernel does with each today and today's shot from trigger to impact (2), the shared code involved (3), what earlier phases promised (4), existing tests and pinned numbers (5).
- `docs/superpowers/research/2026-12-06-phase5-ce-combat-behaviour.md` — **R-CE**: how each mechanic plays with CE and AMC, as rules, plain maths and worked examples with AMC numbers; section 0 lists ten findings to confirm in game; section 13 says what an analogue must keep and what it can drop.
- `docs/superpowers/research/2026-12-06-phase5-vanilla-combat-hooks.md` — **R-VAN**: vanilla 1.7's shot pipeline, flight, impact, armour, explosions, turret top, mortars, `CompExplosive`, with the exact signatures, and the traps (section 12).
- `docs/superpowers/research/2026-12-06-phase5-test-speed.md` — **R-SPEED**: where the gate's 45 minutes go, what was measured about saved maps, parallel games and flakiness, and the ranked options.
- Phase 4's plan, section "Outcome": `docs/superpowers/plans/2026-12-05-dual-mode-phase4-shared-features.md` (gate, retry rules, pinned numbers, differences from CE, the three approved CE-mode changes).

**Paths:** `$RW` = the RimWorld install folder. `$AMC` = `$RW/Mods/AbsolutelyMoreCannonsCE`. `$RTH` = `$RW/Mods/RimTestHarness`. `$K` = `$AMC/Source/AbsolutelyMoreCannons/Standalone`, `$S` = `…/Shared`, `$B` = `…/BackendCE`. CE is the Workshop item `294100/2890901044`. Decompile with `~/.dotnet/tools/ilspycmd -t <Full.Type> <dll>`; the game assembly is `$RW/RimWorld.app/Contents/MacOS/Assembly-CSharp.dll`.

**Branches:** AMC `feature/dual-mode-phase5` (from `testing` at `161b4d0`). Harness `feature/dual-mode-combat-model` (from `main` at `38cd102`), cut in Task 0. Work in place; the game only loads mods from `Mods/`. Never push.

## Questions for the owner (answer before execution; the plan is written for the answer in bold)

1. **How faithful to today's CE mode?** With CE, AMC makes every turret's shot leave along the barrel, so darkness, weather, smoke, moving-target lead and artillery "circular error" do not move a shot sideways; they only change the range estimate (R-CE section 0, finding 1). **Copy that (sideways error = sway + recoil vibration + spread only)**, or let those errors scatter shots sideways without CE?
2. **Spread reduction does nothing to shots with CE.** The spread slider, the per-turret `spreadReduction` and the FCS's spread multiplier only change CE's hit-chance tooltip (finding 3; Task 7 confirms it in game). **Make them act in both modes (a fourth approved change to the CE build, Task 10)**, or keep them without effect in both modes?
3. **Three rounds deal no damage with CE**, by reading: `Bullet_20x138mm_AP` (the Flak 38's only round), `Bullet_150mmKC36_APHE`, `Bullet_203mmSKC34_APHE` (finding 4; Task 7 confirms it in game). Without CE they do damage what they hit. **If Task 7 confirms it, fix the three defs so they also deal damage with CE (a change under `Common/Defs` that CE players will see, Task 13)**, or leave CE mode as it is?
4. **Flight speed.** CE reads the XML `speed` as cells per second, vanilla as cells per 100 ticks, so today's no-CE shells fly at 0.6 of CE's speed. **Fly at CE's unit**, or keep vanilla's?
5. **Conversion constants.** Starting values: sharp penetration × 0.05 (the design's; it makes every round above about 40 mm ignore all vanilla armour, and maps vanilla power armour to 21 mm against CE's 20), blunt penetration × 0.01 (new: maps vanilla power armour's blunt 0.45 to CE's 45 MPa), damage × 1.0, spread × 1.0. **Start there and tune by playtest**, or other values?
6. **Explosion falloff.** **Vanilla's (straight line to 20% at the edge, as the design says)**, or CE's curve by distance in cells (100% to 1.5 cells, 50% at 2.5, 25% at 5, 10% at 8, 5% from 12)?
7. **The BS-3's firing arc** acts with CE only when a CE setting is on, and it is off by default. **Leave the arc without effect without CE too**, or make it act?
8. **Two CE behaviours that may be unintended:** a proximity airburst shell that meets no hostile is a dud, and the direct guided round steers from its first tick, ignoring its guidance delay. **Copy both**, or change them (in both modes)?
9. **Ammo stacks burning and exploding** (to-do 70) is not in the design's phase 5 list. **Include it (Task 19)**, or leave it for later?
10. **Casing art.** The stand-in casing flecks and filth point at base-game textures. **Apply your placeholder rule (red X copies under AMC names, four more files for you to draw)**, or keep the base-game textures?
11. **Tests.** (a) Prepared maps are regenerated by a script into a git-ignored cache, not committed (they are 3-15 MB each and go stale with every game, CE or AMC change): **yes**. (b) A quick gate for day-to-day work, the full gate before every merge: **yes**. (c) An opt-in switch that skips the CE-mode steps when nothing they depend on has changed since the last green run, never used for the run before a merge: **yes**. (d) Running the CE and no-CE halves of the gate at the same time needs the developer bridge's fixed port changed (a change to the CE build): **not in this plan**.

**The owner's answers (2026-12-06):** the owner reviewed this plan and approved its execution with the answer in bold to every one of the eleven questions ("Yes, execute it", in reply to "Does the phase 5 plan capture what you want, with the defaults for its 11 questions?"). So: question 2's change to the CE build is approved (Task 10); question 3's def fix is approved if Task 7 confirms the finding (Task 13); Task 19 is in.

## Global Constraints

- **The CE payload is pinned.** `DevTools/dualmode/baseline/ce_payload.sha256` holds `f39a46e6…4ade`. After every AMC task: `bash Source/build.sh` passes, `shasum -a 256 -c DevTools/dualmode/baseline/ce_payload.sha256` passes, `git diff --quiet c4117db -- Assemblies Patches` holds, and under `Common/Defs` only `ThingDefs_Items/Items_FCS.xml` differs from `c4117db`. Only two tasks may break this, each only if the owner answered its question with the answer in bold: Task 10 (question 2; the hash file is updated with `ce_payload_diff.sh` evidence naming the changed types) and Task 13 (question 3; three named projectile defs). In every other task: new code goes under `$K`; an edit in `$S` is allowed only inside an existing method, inside a branch on `Backend.IsCE` that leaves the CE build's output unchanged; no new type, member or file in `$S`.
- **CE mode is the reference.** Task 7 measures CE mode first and writes the numbers down; Standalone is compared with them in bands the task names. If CE mode does not behave as R-CE says, the task corrects its reference to what CE mode does and says so in its report; a case is never weakened to make Standalone pass.
- **Never impersonate CE; never copy CE code; no CE textures.** No type in a `CombatExtended` namespace without CE. R-CE describes behaviour; write the code from it. AMC's own `$B` files are AMC's code and may be read and adapted. New defs get AMC names (`AMC_…`). Player-visible text goes under `AMC_Standalone_…` keys in `Common/Languages/English/Keyed/AMC_Keys.xml`.
- **Placeholder textures (owner's rule).** A texture not drawn yet is a byte copy of `DevTools/placeholders/placeholder_x.png` at its final path and name under `Common/Textures/`, listed in `DevTools/placeholders/placeholders.txt`.
- **One XML def set.** Nothing under `Common/Defs` or `Patches/` changes (except Task 13 under question 3). Standalone-only XML goes in `Standalone/Defs` and `Standalone/Patches`.
- **Pure rules are pure.** Every formula of the combat model lives in `$K/Combat/` in classes that use no game type, and is unit-tested in `Source/AMC.Kernel.Tests` before the game code calls it.
- **Nothing depends on the camera.** A kernel projectile's collisions, fuses and steering give the same result whether it moves one tick at a time (on screen) or in steps of up to 15 ticks (off screen and headless).
- **Tests are born on the new base (from Task 3 on):** a case starts from a named range, uses fixed coordinates on it, spawns hostiles of a named faction, takes gunners from the range's colonists or `spawnGunner`, and never relies on the game being paused unless the harness paused it. A new case that needs a random map says why.
- **Play-data reload rule:** anything that modifies defs runs again after every play-data load and is safe to run twice.
- **Tracked DLLs, pinned numbers.** A task that changes C# commits the rebuilt DLL(s). A task that adds defs or Harmony patches updates the pinned numbers of `DevTools/dualmode/phase4.matrix.json` (renamed in Task 6) in the same commit and says which and why.
- **Non-blocking problems** go into `docs/TODO.md` (next free number, what was seen, evidence, date) and are not fixed now.
- **Game runs:** one game at a time unless a task says otherwise; quit every game you start. Steam may be in offline mode; that is fine.
- **Commits** end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. No machine paths or personal details in committed files.

## Review Focus

Conditions the spec implies that no single feature's test would catch; each has a test in the task named.

1. **Every shot ends somewhere sane.** A shot that passes over its target, falls short, is aimed at a target that died or left the map in flight, is fired at the minimum range, or would leave the map: it lands or is removed without an error, and a shell def with `speed` 0 never divides by zero. (Task 9: cases `flight-over`, `flight-short`, `flight-target-gone`, `flight-map-edge`; Task 8: unit tests on zero distance and zero speed.)
2. **Save and load with shells in the air.** A direct shell, an overhead shell under a charge, a guided round that is steering, an armed airburst shell and a half-thrown fragment spray, saved and loaded: each goes on as it would have, and no fragment is thrown twice. (Task 9: `flight-save-load`; Task 14: `airburst-save-load`; Task 15: `indirect-save-load`; Task 16: `guided-save-load`.)
3. **A turret never harms itself.** Neither the shot, the fragments of its own shell beyond the safe distance, nor the muzzle check makes a manned turret hit its own gunner or itself, on turrets of every footprint (3×3 to 8×8+). (Task 9: `flight-own-turret` over the largest and smallest footprints.)
4. **On screen and off screen give the same result.** The same seeded shot sequence run with single-tick steps and with 15-tick steps hits the same things. (Task 9: `flight-step-parity`.)
5. **Nothing reaches CE mode or anyone else's weapons.** The CE payload hash holds; a vanilla gun's bullet fired by a raider is touched only by the gun shield, and only when its target is a seated AMC gunner; another faction's AMC turret uses the same model. (Task 17: `shield-vanilla-bullet`, `shield-other-pawn-untouched`; Task 20: matrix pins and the CE halves of the gate.)

---

## File structure

```
$RTH/Source/RimTestHarness/
  Commands.cs, ActionCommands.cs        pause on arrival; clear_area; spawn_pawn seed; status backend cache
  SampleCommands.cs (new)               tick_sample
  Telemetry/…                           damage events
$AMC/DevTools/dualmode/
  ranges.mjs (new)                      builds the range saves per mode into the cache; loadRange()
  .ranges/ (git-ignored)                the cache: <mode>/<key>/<range>.rws
  combat_scenario.mjs (new)             every phase 5 case; --record-reference writes baseline/combat.ce.json
  run_phase5.sh (new)                   the gate, full and --quick; run_phase4.sh becomes a retired stub
  phase5.matrix.json (new)              phase4.matrix.json renamed, with merged same-configuration cases
$K/Combat/ (new; no game types)
  CombatMath.cs        angles, disc sampling, ballistic ground range
  GunnerSkill.cs       handling and aiming from a Shooting level or a turret's own stats
  AccuracyModel.cs     sway, spread, clamp, aim-mode effect -> ShotDeviation
  MountedRecoil.cs     AMC's mounted recoil: clean first shot, one jolt, vibration
  Penetration.cs       CE units -> vanilla units and back
  ChargeTable.cs       which charge reaches a distance; flight speed and time
  FragmentSpray.cs     fragment headings and ground distances
  FlightRules.cs       what a step of flight can hit, and the arrival rule
  Steering.cs          the guided round's turn per tick
$K/Data/CombatTuningDef.cs (new)        the conversion constants; def in Standalone/Defs/AMC_CombatTuning.xml
$K/Things/ProjectileKernelBase.cs, ProjectileCE.cs, BulletCE.cs, ProjectileCE_Explosive.cs   the kernel's flight and impact
$K/Things/GuidedFlight.cs (new)         steering for the guided round
$K/Verbs/Verb_LaunchProjectileCE.cs, Verb_ShootMortarCE.cs   deviation, muzzle check, charges
$K/Verbs/ShotAccuracy.cs (new)          gathers the model's inputs from the turret, gunner, gun, FCS, settings
$K/Things/Building_TurretGunCE.cs       traverse around base.Tick
$K/Comps/CompFragments.cs, CompExplosiveCE.cs, CompCharges.cs   real implementations
$K/Features/GunShieldGlue.cs (new)      the open-top shield without CE
$K/Features/Casings.cs (new)
$K/Ammo/AmmoBurning.cs (new)            Task 19
Source/AMC.Kernel.Tests/                + one test file per $K/Combat class
```

---

# Part A: the test base

### Task 0: Branches and starting point

- [ ] **Step 1:** In `$AMC` on `feature/dual-mode-phase5`: this plan and the four research files are committed (`docs: phase 5 plan and research`); the tree is clean.
- [ ] **Step 2:** In `$RTH`: `git checkout -b feature/dual-mode-combat-model` from a clean `main`.
- [ ] **Step 3:** `bash $AMC/DevTools/dualmode/run_phase4.sh <fresh empty dir>` in the background (about 45 minutes). Expected: `PHASE 4 GREEN`. Keep its log: its per-step minutes are the "before" numbers Task 6 compares against. If it fails on a flaky case that `docs/TODO.md` already records, run it once more and report both; on anything else, stop and report.

---

### Task 1 (harness): a game that waits, an area that is clear, a pawn that is the same every time

**Files:** Modify `$RTH/Source/RimTestHarness/Commands.cs`, `ActionCommands.cs`, `README.md`; test `$RTH/runner/tests/range_commands.mjs` (new); rebuild and commit `Assemblies/RimTestHarness.dll`.

**Interfaces — Produces** (R-SPEED sections 1.5, 2a, 2g):
- `status` returns what it returns today; the backend name is computed once after the payload has loaded and cached (today each call scans every loaded type without CE: 31 ms against 0.5 ms).
- `new_quicktest_game {pause?}` and `load_save {name, pause?}`: `pause` defaults to true; the harness pauses the game in the same frame it first becomes playable, so the first `status` that reports `Playing` with no long event also reports `paused: true` and the tick count the game started or was saved with. `pause: false` keeps today's behaviour.
- `clear_area {x, z, w, h, terrain?, keepPawns?}`: in the rectangle whose south-west cell is (x, z): destroys every thing that is not a pawn (pawns too unless `keepPawns`, default true), removes roofs and fog, and, with `terrain` (a `TerrainDef` name), sets that terrain on every cell. Returns `{cells, thingsDestroyed, roofsRemoved, terrainSet}`. `ok:false` naming the first cell outside the map.
- `spawn_pawn {…, seed?}`: with `seed` (an integer) the pawn is generated under `Rand.PushState(seed)`, so the same seed gives the same pawn (skills, gear, capacities) in the same mod set. Existing arguments unchanged; `faction` already accepts a `FactionDef` name.

- [ ] **Step 1: Write the failing test** `tests/range_commands.mjs` (Standalone order with `-AmcStandalone`, then CE order):
  - `new_quicktest_game` then poll `status`: the first reply with `programState` `Playing` and no long event has `paused === true`; wait 2 s of wall time; `ticksGame` is unchanged.
  - `save_game`, `load_save`: the same two assertions, and `ticksGame` equals the tick at the save.
  - time 200 `status` calls: mean under 3 ms in both modes.
  - `clear_area {x:100, z:100, w:60, h:60, terrain:"Concrete"}`: every one of 40 sampled cells in it reports `standable`, not roofed, not fogged, terrain `Concrete`, and no thing whose class is not a pawn's; a wall spawned inside beforehand is gone; a colonist standing inside is still there.
  - `spawn_pawn {kindDef:"Drifter", faction:"Pirate", seed:7}` twice: equal Shooting skill, equal equipment def, both hostile to the player.
- [ ] **Step 2:** Run it. Expected: FAIL (`clear_area` unknown).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Rebuild; the test passes in both orders; every existing `runner/tests/*.mjs` still passes (they must tolerate a game that now starts paused: fix any that waited for free-running ticks, and say which).
- [ ] **Step 5:** README rows. Commit: `feat: games start paused; clear_area; seeded pawns; status caches the backend`.

---

### Task 2 (harness): tick and sample in one call; damage events

**Files:** New `$RTH/Source/RimTestHarness/SampleCommands.cs`; modify `Telemetry/ProbeHooks.cs`, `VanillaProbe.cs`, `CeProbe.cs`, `README.md`; test `$RTH/runner/tests/sample_commands.mjs`; rebuild and commit the DLL.

**Interfaces — Produces:**
- `tick_sample {maxTicks, read?, events?, until?}`: advances the game one tick at a time, at most `maxTicks`. `read` is a list of `{as, root, path}` (the roots and paths of `read_object`); after each tick each is read and, when any value differs from the previous tick's, a row `{tick, <as>: value, …}` is appended. `events` is a list of telemetry event types; events of those types raised in the call are returned in order. `until` stops the call early: `{event: type, count?: n}` (the n-th such event, default 1) or `{as: name, equals: v}` / `{as: name, atLeast: v}`. Returns `{ticked, stoppedBy: "until"|"maxTicks", rows, events}`. Rows are capped at 5000, with `truncated: true` beyond.
- Telemetry event type `damage` (in both probes; add it only if the telemetry has no such event yet, and say so): raised when a thing takes damage while a run is open: victim id, instigator id, damage def, amount dealt after armour, the armour penetration the hit carried, and for a pawn whether the hit was deflected, halved or full, and whether it downed or killed. The README names the fields. Capped at 5000 per run.

- [ ] **Step 1: Write the failing test** `tests/sample_commands.mjs` (both orders): a loaded `Turret_U20mmFlak38_Base` and a held hostile 15 cells away; `tick_sample {maxTicks: 2000, read:[{as:"mag", root:"thing:<id>", path:"CompAmmo.CurMagCount"}], events:["launch"], until:{event:"launch", count:3}}` → `stoppedBy` `until`, exactly 3 launch events, rows show `mag` falling by one per launch, `ticked` equals the third launch's tick minus the start tick. A second call with `until:{as:"mag", equals:-1}` → `stoppedBy` `maxTicks`. `damage_thing` on a pawn with a telemetry run open → one `damage` event with that amount and def.
- [ ] **Step 2:** Run it. Expected: FAIL (`tick_sample` unknown).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Rebuild; passes in both orders; existing harness tests pass.
- [ ] **Step 5:** README rows. Commit: `feat: tick_sample; damage events`.

---

### Task 3 (AMC): prepared ranges

**Files:** New `DevTools/dualmode/ranges.mjs`; modify `DevTools/dualmode/standalone_fire.mjs` (export `loadRange` beside `freshGame`), `.gitignore` (`DevTools/dualmode/.ranges/`); test inside `ranges.mjs --self-test`.

**Interfaces — Produces:**
- `node DevTools/dualmode/ranges.mjs --mode=<ce|standalone> [--force]`: launches one game in that mode, builds each range below on a quicktest map with `clear_area` and ordinary spawn commands, saves each with `save_game`, copies the save files to `DevTools/dualmode/.ranges/<mode>/<key>/<name>.rws`, quits. `<key>` is the first 16 hex digits of a SHA-256 over: `$RW/Version.txt`, the CE DLL (CE mode only), `Payload/<mode>/AbsolutelyMoreCannons.dll`, `Assemblies/*.dll`, the harness DLL, and `ranges.mjs` itself. With an up-to-date cache it does nothing and exits 0 (prints `ranges up to date <key>`).
- `loadRange(h, name, {mode})` (exported from `standalone_fire.mjs`): makes sure the cache for the running mode exists (runs the generator's check; a missing cache while a game is running is a setup error telling the caller to run `ranges.mjs` first), copies the save into the session's save folder, `load_save` (paused on arrival), then sets what `freshGame` sets (dev mode, `unlimitedPower`, storyteller off). Returns the range's manifest.
- The ranges, each on a 250×250 quicktest map, with a manifest `{name, origin:{x,z}, size, cells:{…named cells}, colonists:[ids], hostileFaction}` written beside the save:

| Range | Content | Named cells |
|---|---|---|
| `flat` | cleared 200×200 area of `Concrete` centred on the map, no pawn but 3 colonists capable of violence (Shooting 10, 5, 0; made with seeds), wildlife and visitors destroyed | `centre`, and `north(n)`, `east(n)`… are computed from it |
| `colony` | `flat` plus 6 colonists (the three above plus three haulers), no AMC thing. No stockpile zone: no scenario uses one and the harness has no command to make one at fixed cells (ruling during execution, 2026-12-06) | `stacks` (a 10×10 open area east of the centre where cases put their ammo and material stacks), `bench` |
| `walls` | `flat` plus, at fixed offsets north of the centre: a wall line 5 long at 4 cells, one at 12 cells, one at 30 cells; a sandbag line at 20 cells; a 9×9 roofed square (thin roof) at 40 cells east; a 9×9 thick-roofed, walled room at 40 cells west | `wallNear`, `wallMid`, `wallFar`, `sandbags`, `thinRoof`, `thickRoofRoom` |

  No range holds an AMC thing (cases spawn turrets and ammo), so AMC def changes do not stale it beyond the key. The hostile faction every case uses is `Pirate`, by name.

- [ ] **Step 1: Write the self-test** (`--self-test`, both modes): generate with `--force`; then in a fresh game `loadRange` each range 5 times: 0 errors and 0 warnings logged by each load; `paused` on arrival; each named cell of the manifest satisfies `openCell`; every wall, sandbag and roof is where the manifest says; the three colonists have Shooting 10, 5, 0; print the median load time per range and mode. Expected before implementing: FAIL (`ranges.mjs` missing).
- [ ] **Step 2:** Implement.
- [ ] **Step 3:** Run the self-test in both modes. Expected: pass; median load under 2 s (Standalone) and 3 s (CE). Record the numbers in the report. If a 250×250 load is over that, try a smaller map through the generator and report both timings.
- [ ] **Step 4:** Commit: `test: prepared ranges per mode, built into a cache; loadRange`.

---

### Task 4 (AMC): the phase 4 scenarios move onto ranges

**Files:** Modify `DevTools/dualmode/feature_scenario.mjs`, `targeting_scenario.mjs`, `modes_scenario.mjs` (and `standalone_fire.mjs` helpers they share).

**What changes:** each case starts with `loadRange` (`flat`, or `walls` for `muzzle-edge`'s wall part, `view-transfer`, `enclosed` and any case that needs a roof) instead of `freshGame`, and takes its layout from the manifest's cells instead of searching. A case whose needs the range does not meet either changes the range for itself with `clear_area` (terrain) or stays on a fresh game, and says which in its header. R-SPEED 2a lists the known ones: `decals` needs ground that takes a decal (if `Concrete` does not, the case lays `Soil` on its impact area), `nuclear` needs flammable ground or its wood and a 108-cell line, and `muzzle-edge`'s four map-edge parts need a real map edge (they stay on a fresh game). Hostiles are `Pirate` by name; test gunners come from the range's colonists or `spawnGunner`. `step-throws` runs in a game of its own (TODO 92). A case that fails `noErrors` only on one of Combat Extended's own known error texts (the list starts with the two that `docs/TODO.md` 35 and 91 record) is retried once, printed as `RETRIED … ce-known-error`, at most twice per gate run. Per-tick loops that read state after every tick (`modes_scenario`'s timing cases above all) use `tick_sample`. No pass condition changes; a case whose numbers move because the game now starts paused says which and why.

- [ ] **Step 1:** Before changing anything, run each of the three scripts with `--case=all` once in each mode and keep the outputs (the "before": per-case seconds, attempts).
- [ ] **Step 2:** Move the cases.
- [ ] **Step 3:** Run each script `--case=all` three times in each mode. Expected: every case passes on its first attempt in every run, with 0 setup-error retries from layout searches (a retry of another kind is reported with its cause); total seconds per script and mode at most 60% of Step 1's.
- [ ] **Step 4:** Commit: `test: phase 4 scenarios start from prepared ranges`.

---

### Task 5 (AMC): the smoke test and the phase 3 scenarios move onto ranges

**Files:** Modify `DevTools/dualmode/turret_smoke.mjs`, `standalone_fire.mjs`, `reload_scenario.mjs`, `autoloader_scenario.mjs`, `crafting_scenario.mjs`, `fabricator_scenario.mjs`, `ce_smoke_check.mjs` if it shares helpers.

**What changes:** as Task 4. The 56-turret smoke loads `flat` once per turret (or clears and reuses one loaded game per group of turrets if that proves faster and leaks nothing: report which); reload, autoloader and crafting cases load `colony`. `reload_scenario`'s save-and-load cases keep their own saves.

- [ ] **Step 1:** "Before" outputs as in Task 4 (one run per script and mode; the smoke in both modes).
- [ ] **Step 2:** Move the cases.
- [ ] **Step 3:** Three runs per script and mode. Expected: every case passes on its first attempt; Standalone smoke 56/56 and CE smoke with only its known failures; total seconds at most 70% of Step 1's.
- [ ] **Step 4:** Commit: `test: smoke and phase 3 scenarios start from prepared ranges`.

---

### Task 6 (AMC + harness runner): the gate launches fewer games and has a quick mode

**Files:** New `DevTools/dualmode/run_phase5.sh`; `git mv DevTools/dualmode/phase4.matrix.json phase5.matrix.json`; modify `$RTH/runner/runner.js` (matrix), `run_phase4.sh` (becomes a stub that prints "superseded by run_phase5.sh" and exits 2, as `run_phase3.sh` did); test `$RTH/runner/tests/matrix_lib.test.mjs` (extend).

**Interfaces — Produces:**
- Runner `matrix`: a control run is launched once per distinct configuration (mods, arguments, files put in place) within one `matrix` invocation and across invocations that pass the same `--control-cache=<dir>`; cases with the same configuration and no step that reloads play data may be declared `"sameGameAs": "<case>"` and then share one launch, a reload case last. Reports keep one entry per case.
- `run_phase5.sh <fresh empty out dir> [--quick=<area>[,<area>…]] [--reuse-ce]`:
  - full (no option): every step of `run_phase4.sh`, reordered so that one Standalone game serves the smoke, the phase 3 scenarios and the phase 4 and 5 scenarios, and one CE game serves the same for CE (the `settings` case, `step-throws`, the matrices and the save-and-load cases keep their own games); the ranges are generated first (`ranges.mjs` for both modes); the phase 1 and phase 5 matrices and the CE regression share one control cache. Prints `PHASE 5 GREEN`, the table, and minutes per step.
  - `--quick=<area>`: build, unit tests, seam check, the CE payload pin, then only the Standalone cases of the named areas (`flight`, `accuracy`, `traverse`, `damage`, `explosions`, `fragments`, `indirect`, `guided`, `shield`, `casings`, `ammo`, `phase3`, `phase4`; each maps to scripts and `--case=` lists at the top of the file) and the smoke on 6 turrets, one of each kind of R-INV 1.0. Prints `PHASE 5 QUICK GREEN (<areas>)` and never `PHASE 5 GREEN`.
  - `--reuse-ce`: skips the CE-mode steps and the matrices when a key over their inputs (CE payload hash, `Common/Defs`, `Patches/`, `Assemblies/`, the harness DLL, CE's DLL, `$RW/Version.txt`, the CE-relevant scripts) equals the key written by the last full green run (`DevTools/dualmode/.ranges/last_green_ce.key`); prints which steps it skipped and `PHASE 5 GREEN (CE steps reused from <key>)`. The run before a merge is made without it.

- [ ] **Step 1:** Extend `matrix_lib.test.mjs`: two cases with one configuration and `sameGameAs` produce one launch and two report entries; a control with a cached result is not launched. Expected: FAIL.
- [ ] **Step 2:** Implement the runner change; the test passes; `matrix_smoke.json` still passes.
- [ ] **Step 3:** Write `run_phase5.sh` (phase 5's own cases are added by Tasks 7-19; at this task it runs what phase 4's gate ran).
- [ ] **Step 4:** Run it in full twice. Expected: `PHASE 5 GREEN` both times; every count of the table equal to the phase 4 gate's (Task 0's run) except the autoloader's and others changed by name in Tasks 4-5; total minutes at most 30 (against about 45), with minutes per step in the report beside Task 0's. Run `--quick=phase4`: expected under 8 minutes.
- [ ] **Step 5:** Commit (both repos): `test: phase 5 gate: shared launches, a quick mode, reuse of unchanged CE steps`.

---

# Part B: the combat model

### Task 7 (AMC): CE mode measured; the combat scenario script

**Files:** New `DevTools/dualmode/combat_scenario.mjs`, `DevTools/dualmode/baseline/combat.ce.json`.

**Interfaces — Produces:** `node DevTools/dualmode/combat_scenario.mjs --mode=<ce|standalone> --case=<name>[,…|all] [--out=<dir>] [--record-reference]` (same command line, retry rule and output as `feature_scenario.mjs`). With `--mode=ce --record-reference` each case writes its measured numbers into `baseline/combat.ce.json` under its name, with the date and commit. Without CE each case compares with that file in the band the case names. Helpers exported for later tasks: `fireAndCollect(h, {turret, target, shots, mode})` → per shot `{tick, origin, impact:{x,z}, hit:thingId|null, cross, along}` (cross-track and along-track error against the muzzle-to-target line, in cells), and `damageLog(h)` from the `damage` events.

**Cases recorded with CE in this task** (all on `flat` unless said; turrets and distances fixed; damage off where shots must not kill the target):

| Case | Measures | Confirms |
|---|---|---|
| `ref-dispersion` | Flak 38 (manned, Shooting 10 colonist) Snapshot and Aimed at 40 cells, 155 mm GCT direct at 100 cells, U-Flak 38 at 40: 200 shots each: SD and maximum of cross-track error | R-CE 1.4, 1.1 |
| `ref-burst-pattern` | Flak 38 Aimed at a standing human at 40 cells, 30 bursts: per shot index 1-8, the share that hit the target | R-CE 1.6 (shot 2 flies over) |
| `ref-dark-rain` | `ref-dispersion`'s Flak 38 case at night and in rain (weather and hour forced): cross-track SD against the clear-day value | finding 1 |
| `ref-spread-reduction` | 155 mm GCT direct with the spread slider at 0 and at 90: cross-track SD of 200 shots each, sway and recoil sliders at 100 | finding 3 |
| `ref-no-damage-rounds` | 20 hits each of `Bullet_20x138mm_AP`, `Bullet_150mmKC36_APHE`, `Bullet_203mmSKC34_APHE` on a wall and on a held pawn: damage events | finding 4 |
| `ref-speed` | ticks from launch to impact at 40 and 100 cells for three direct rounds | finding 5 |
| `ref-armour` | 11 rounds of R-CE section 3's table against an unarmoured human and one in marine armour: share deflected, mean damage dealt | R-CE 3 |
| `ref-explosion` | 155 mm HE and 76 mm HE: damage dealt to walls at 1, 2, 3, 5 cells from the burst | finding 7 |
| `ref-fragments` | fragment projectiles spawned per shell for five shells (counts by def), and how far from the burst they end | R-CE 5 |
| `ref-airburst` | the 76 mm direct airburst at a hostile (detonation distance, fragments thrown) and at open ground (dud or not) | finding 10 |
| `ref-guided` | the 76 mm guided round at a walking pawn 60 cells away, 20 shots: hits | finding 9, R-CE 7 |
| `ref-traverse` | ticks to turn 90° and 180° and fire, for Flak 38, 155 mm GCT, Karl-Gerät | R-CE 8 |
| `ref-shield` | Flak 38 with a seated gunner shot by a vanilla rifle from the front, the side and the rear, 60 hits each: share reaching the gunner | R-CE 9 |
| `ref-indirect` | 155 mm GCT indirect at 60, 150 and 220 cells: charge speed used (`ShotSpeed`), ticks of flight, along- and cross-track SD of 60 shells each | R-CE 11 |
| `ref-casings` | flecks and filth per shot for a Flak 38 burst and a 76 mm shot | R-CE 10 |

- [ ] **Step 1:** Write the script with these cases (each fails without a reference: "no CE reference, record it first").
- [ ] **Step 2:** Record with CE. For every finding of R-CE section 0 that the numbers contradict, correct the finding in the task report (not in the research file) and name every later task of this plan that leaned on it.
- [ ] **Step 3:** Run every case without CE. Expected: each runs to the end without an error and reports its numbers; most are outside their bands (this is the starting point; print the table CE against Standalone).
- [ ] **Step 4:** Commit: `test: combat scenario; CE reference numbers`. Report the table and the verdict on findings 1, 3, 4, 5, 7, 9, 10. **If finding 3 or 4 is not confirmed, the owner's question 2 or 3 falls away: say so at the top of the report.**

---

### Task 8 (AMC): the conversion constants and the pure rules

**Files:** New `$K/Data/CombatTuningDef.cs`, `Standalone/Defs/AMC_CombatTuning.xml`, `$K/Combat/{CombatMath,GunnerSkill,AccuracyModel,MountedRecoil,Penetration,ChargeTable,FragmentSpray}.cs`; tests `Source/AMC.Kernel.Tests/{AccuracyModelTests,MountedRecoilTests,GunnerSkillTests,PenetrationTests,ChargeTableTests,FragmentSprayTests}.cs`. No game behaviour changes in this task.

**Interfaces — Produces** (namespace `AbsolutelyMoreCannons.Standalone.Combat`; no `Verse`/`UnityEngine` types; angles in degrees unless named):
- `CombatTuningDef : Def` with `sharpPenetrationScale` 0.05, `bluntPenetrationScale` 0.01, `damageScale` 1, `spreadScale` 1, `speedIsCellsPerSecond` true; one def `AMC_CombatTuning`; `CombatTuning.Current` reads it (and falls back to those defaults when the def database is empty, for the tests).
- `GunnerSkill`: `static float Handling(int shooting)` (1 + 0.2 × level through the curve of R-CE "Reference numbers", capped 4.5), `static float Aiming(int shooting)` (0.2 + 0.1 × level, capped 1.5).
- `readonly struct ShotDeviation { float lateralDeg; float verticalDeg; }`.
- `AccuracyModel`: `static float SwayAmplitude(float handling, float swayFactor)`; `static (float lateral, float vertical) Sway(float amplitude, int tick, int shooterId)` (the slow wander of R-CE 1.4); `static float AimedSwayFactor(float aiming, float sights)`; `static ShotDeviation Combine(in AccuracyInputs i, float discX, float discY)` where `AccuracyInputs` carries: handling, aiming, `swayFactor`, `shotSpread`, `sightsEfficiency`, aim mode (Aimed, Snapshot, Suppress, none), tick, shooter id, the recoil offsets of this shot (lateral, vertical), `swayScale`, `recoilScale`, `spreadScale` (each 0-1: what the settings, the override comp and the FCS leave), the clamp (`maxRotationDeviation`, `maxVerticalDeviation`, or none), and `discX`, `discY` a point of the unit disc. Order: sway (× aimed factor when Aimed) × `swayScale`, plus recoil × `recoilScale`, clamped, plus spread disc × `shotSpread` × `spreadScale` × the tuning's `spreadScale`.
- `MountedRecoil`: `static (float lateral, float vertical) Offset(in RecoilInputs i, int shotIndexInBurst, float prevLateral, float prevVertical, float rand1, float rand2)` reproducing AMC's own mounted model (`$B/HarmonyPatches_TurretRecoil.cs`, AMC's code: read it and port its arithmetic; R-CE 1.6 gives the sizes).
- `Penetration`: `static float SharpToVanilla(float mm)`, `BluntToVanilla(float mpa)`, `VanillaToSharpMm(float ap)`, `ExplosionPenetrationMpa(float damage)` (0.4 × damage, R-CE 4).
- `ChargeTable`: `static int Pick(IReadOnlyList<float> chargeSpeeds, float distance, float gravityFactor)` (the smallest charge that reaches, the last one if none does), `static float MaxRange(float speed, float gravityFactor)`, `static int FlightTicks(float speed, float distance, float gravityFactor)` (R-CE 11's rule; it reproduces R-CE's worked flight times within 10%).
- `FragmentSpray`: `static float GroundDistance(float speed, float angleDeg, float height, float gravityFactor)` (0 for a spray that points down from the ground), `static void Fill(Span<(float headingDeg, float distance)> into, in FragmentInputs i, Func<float> rand)`.
- `CombatMath`: `PointInUnitDisc(float r1, float r2)`, `NormalizeAngle`, `SignedAngle`.

- [ ] **Step 1: Write the failing tests.** They must include, by name:
  - `accuracy_zero_sway_and_recoil_cone_is_shot_spread`: with sway and recoil 0 and scale 1, the largest deviation over the disc's rim equals `shotSpread` degrees (the spec's first requirement).
  - `accuracy_is_monotonic`: raising handling, aiming, sights or any scale's reduction never raises the amplitude; raising `swayFactor`, `shotSpread` or recoil never lowers it (the spec's second requirement), over a grid of inputs.
  - `aimed_shot_with_aiming_one_has_no_sway`; `snapshot_keeps_full_sway`; `no_fire_modes_keeps_full_sway`.
  - `sway_matches_ce_sizes`: the six rows of R-CE 1.4's table within 2%.
  - `clamp_limits_sway_plus_recoil_not_spread`.
  - `mounted_recoil_first_shot_is_clean`; `mounted_recoil_flak38_jolt`: shots 2, 3, 4 of the Flak 38 (recoil 1, actuator 1.4375) give +0.83, −0.23, +0.03 degrees vertical within 0.02 (R-CE 1.6).
  - `gunner_skill_points`: handling 1.0, 2.0, 2.5, 2.875 at Shooting 0, 5, 10, 20; aiming 0.2, 0.7, 1.0, 1.2 at 0, 5, 8, 10.
  - `penetration_round_trips`; `power_armour_is_about_21_mm`.
  - `charge_picks_smallest_that_reaches`; `charge_beyond_all_picks_last`; `flight_ticks_never_zero` (distance 0, speed 0); `gct_155_lands_in_about_ten_seconds`.
  - `fragment_ground_distances`: the worked distances of R-CE section 5 "How far they matter" within 10%; `downward_spray_stays_in_the_burst_cell`; `fill_is_deterministic_for_a_seed`.
- [ ] **Step 2:** `dotnet test Source/AMC.Kernel.Tests`. Expected: FAIL (types missing).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Tests pass; `bash Source/build.sh` passes; the Standalone load matrix case shows one more def (`AMC_CombatTuning`): update its pin and say so. CE payload check passes.
- [ ] **Step 5:** Commit: `feat: combat tuning constants and the pure combat rules (no behaviour change)`.

---

### Task 9 (AMC): the kernel flies its own projectiles

**Files:** Modify `$K/Things/ProjectileKernelBase.cs`, `ProjectileCE.cs`, `BulletCE.cs`, `ProjectileCE_Explosive.cs`, `$K/Verbs/Verb_LaunchProjectileCE.cs`; new `$K/Combat/FlightRules.cs` + `Source/AMC.Kernel.Tests/FlightRulesTests.cs`; cases in `combat_scenario.mjs`; modify `feature_scenario.mjs` (`muzzle-edge`, `muzzle-origin`, `high-rpm-spacing`).

**Interfaces — Produces:**
- A kernel projectile keeps its own state, saved with it: `flightOrigin`, `headingDeg`, `speedCellsPerTick`, `travelled`, `maxTravel`, `intendedDistance`, `verticalAtTarget` (cells above or below the aim point when it reaches the intended distance), `overhead`, `launchTick`. `ProjectileKernelBase` overrides vanilla's `ExactPosition` and `ExactRotation` (public virtual) from that state, so vanilla's drawing and `CompProjectileInterceptor` read the true position; `ProjectileCE.ExactPosition` stops being a `new` property that vanilla cannot see.
- `ProjectileCE.LaunchKernel(Thing launcher, Vector3 muzzle, float headingDeg, float speedCellsPerTick, LocalTargetInfo intended, float intendedDistance, float verticalAtTarget, float maxTravel, Thing equipment)`: the one way kernel code launches. The existing vanilla 8-argument `Launch` override and the by-heading `Launch` (used by the shared airburst code) forward to it. Speed: `def.projectile.speed / 60` cells per tick when the tuning's `speedIsCellsPerSecond` (question 4), else `/100`; a caller may pass its own (charges).
- Each `KernelTickInterval(delta)` moves `delta` ticks in single-tick sub-steps. Per sub-step, for a flat shot, `FlightRules` decides over the cells newly crossed:
  - a `CompProjectileInterceptor` segment check with the sub-step's segment (vanilla's own method);
  - a full-fill thing that is not an open door: hit, from the first cell beyond the launcher's footprint (there is no free zone for walls);
  - a pawn other than the intended target: vanilla's chances (R-VAN 2.2: 0.4 × body size, × 0.1 not standing, friendly-fire factor), with vanilla's distance ramp measured from the muzzle;
  - cover with fill over 0.2: vanilla's chances with the same ramp;
  - the intended target, when the projectile's travelled distance passes its distance along the line: hit when the target's centre is within its half width of the shot line (pawn: 0.5 × clamp(body size, 0.5, 2) cells; building: its occupied cells) **and** `|verticalAtTarget|` ≤ half the target's height (`CollisionVertical`); a lying pawn is as low as that says. Otherwise the shot goes on.
  - the launcher, its turret and a pawn manning that turret: never.
- End of flight: at `maxTravel` (a shot with `verticalAtTarget` below −half height ends short of the target, at the fraction of the distance where its line meets the ground, at least 1 cell from the muzzle; every other shot flies on to `min(intendedDistance × 1.5 + 10, the map edge)`) the projectile impacts the ground cell (an explosive shell explodes there; a bullet makes vanilla's miss sound and fleck). Leaving the map removes it without an impact. Overhead shells: Task 15.
- `Verb_LaunchProjectileCE.TryCastShot`: before taking a round, a **muzzle check**: a line of sight from the barrel tip's cell to the target cell with `skipFirstCell: false` over the cells up to 5 from the tip (so a wall standing in or just beyond the tip's cell refuses the shot, as CE does: TODO 52); refused shots end the burst as `stopBurstWithoutLos` does today and cost no round. The shot leaves the tip along the **top's rotation** (TODO 51), with zero deviation in this task.
- `ProjectileCE.DamageHitThing` builds what vanilla's `Bullet.Impact` builds (R-VAN 2.4): `instigatorGuilty`, weapon quality, `NotifyImpact`, stagger, the miss sound and fleck, `igniteCellChance`.

- [ ] **Step 1: Write the failing tests.** `FlightRulesTests`: `wall_in_first_cell_beyond_footprint_stops_the_shot`; `launcher_and_its_gunner_are_never_hit` (footprints 3×3 and 8×8); `intended_target_hit_needs_line_and_height`; `target_that_stepped_aside_is_missed`; `short_shot_lands_before_the_target`; `over_shot_flies_past`; `same_result_in_steps_of_1_and_15` (a seeded sequence of 200 shots over a fixed cell map: identical hit lists). Scenario cases (Standalone and CE unless said; `walls` range): `flight-speed` (launch-to-impact ticks at 40 and 100 cells within 10% of `ref-speed`); `flight-wall-at-tip` (wall at 4 cells: 0 shots in 600 ticks in both modes; the wall takes no damage); `flight-cover-near-muzzle` (sandbags 3 cells beyond the tip, 60 shots: the count stopped by them is recorded for both modes, Standalone within ±15 points of CE: TODO 78); `flight-over`, `flight-short` (Standalone only, with `verticalAtTarget` forced through `set_member`: the shot lands beyond / before the target and the target takes no damage); `flight-target-gone` (target destroyed mid-flight: an impact on the ground, no error); `flight-map-edge` (a turret 6 cells from the east edge firing east at a target 3 cells from it: no error, the over-flying shots are removed); `flight-own-turret` (Flak 38 and Karl-Gerät, manned, 100 shots each at a target 10 cells away: 0 damage events on the turret or its gunner); `flight-save-load` (a shell saved in mid-flight impacts within 2 ticks and 0.5 cells of where an unsaved twin did); `flight-step-parity` (Standalone: the same seeded 50 shots with the camera on the range and away from it hit the same things; if the harness cannot move the camera headless, the unit test above stands for it and the case says so).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Tests pass. `muzzle-edge`'s wall part now asserts 0 shots in both modes instead of recording; `muzzle-origin` and `high-rpm-spacing` still pass (the sub-tick push of the shared launch postfix is applied once: TODO 50). Quick gate `--quick=flight,phase4`, and the Standalone smoke 56/56. CE payload check passes.
- [ ] **Step 5:** `docs/TODO.md`: close 50, 51, 52, 78 with the commit and the cases; 48 (the high-RPM push along a mirrored heading) is re-measured with the kernel's heading and its entry updated, not decided here; 18 stays open until Task 15. Commit: `feat: the kernel flies its own projectiles; line of fire judged from the muzzle`.

---

### Task 10 (AMC): accuracy on the shot

**Files:** New `$K/Verbs/ShotAccuracy.cs`; modify `$K/Verbs/Verb_LaunchProjectileCE.cs`, `$K/Comps/CompFireModes.cs` (read only), `$S/AMCSettings.cs` and `$S/CompProperties_AccuracyOverride.cs` (only inside their existing `Backend.IsCE` branches: show the rows and the inspect line without CE); cases in `combat_scenario.mjs`; modify `feature_scenario.mjs` (`overlay`, `settings`). **Under question 2 only:** `$S/HarmonyPatches_AccuracyControl.cs` so that the spread reduction reaches CE's shots, and the hash file.

**Interfaces — Produces:**
- `ShotAccuracy.For(Verb_LaunchProjectileCE verb, int shotIndexInBurst) → ShotDeviation`: gathers `AccuracyInputs`: handling and aiming from the gunner's Shooting level (`GunnerSkill`) when manned, else the building's `ShootingAccuracyTurret` and `AimingAccuracy` stats; the gun's `SwayFactor`, `ShotSpread`, `SightsEfficiency`; the aim mode from `CompFireModes`; `MountedRecoil` with `recoilAmount` and the resolvers of `$S/TurretRecoilResolver.cs` (shared, callable as it is); the three scales computed the way `$S/HarmonyPatches_AccuracyControl.cs` computes them (base = slider + override × (1 − slider/100), then 100 − (100 − base) × the FCS item's multiplier; write the arithmetic again under `$K`, do not add an accessor to `$S`); the gun's `TurretClampingExtension`. Random numbers come from `Rand` at the call, so a saved game replays differently, as vanilla's shots do.
- `TryCastShot` launches along the top's rotation + `lateralDeg`, with `verticalAtTarget = intendedDistance × tan(verticalDeg)`.
- Without CE the settings page shows the sway, recoil and spread sliders and "Show Accuracy Override Info", and the comp shows its inspect line (TODO 45).
- **Question 2, bold answer:** in CE mode the spread reduction scales the spread of the shot itself; `ce_payload.sha256` is updated with `ce_payload_diff.sh` output naming only `HarmonyPatches_AccuracyControl`. Otherwise `spreadScale` is 1 without CE too, and the spread slider's row stays hidden without CE.

- [ ] **Step 1: Write the failing cases** (bands against `baseline/combat.ce.json`): `accuracy-dispersion` (the four set-ups of `ref-dispersion`: cross-track SD within ×0.67 to ×1.5 of CE's, maximum within ×2); `accuracy-burst-pattern` (per shot index, the share hitting the target within ±0.15 of CE's; shot 1 and shot 2 on their own within ±0.2); `accuracy-aimed-skill` (Shooting 0, 5, 10 gunners from the range, Aimed and Snapshot: SD ordered as R-CE 1.4's table, Aimed at Shooting 10 under 0.1 cells at 40); `accuracy-fcs` (U-Flak 38 with no FCS, Advanced, Spacer: SD falls in that order, by at least 25% each); `accuracy-override` (sliders 0 and 90: SD at 90 at most 0.3 × SD at 0 for sway; the same for recoil on shots 2-4's vertical share); `accuracy-spread-reduction` (155 mm GCT, sway and recoil sliders at 100: SD with the spread slider at 90 at most 0.3 × SD at 0 in both modes under question 2; equal within 20% in both modes otherwise); `accuracy-dark-rain` (SD at night and in rain within 20% of the clear-day SD, in both modes: question 1). `feature_scenario.mjs overlay` asserts the inspect line present in both modes.
- [ ] **Step 2:** Run. Expected: FAIL (zero dispersion without CE).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Cases pass in both modes; `--quick=accuracy,flight,phase4`; pinned Harmony counts unchanged without CE (no by-name patch is created: the kernel calls its own model); CE payload check passes, or, under question 2, the bounded diff is in the report and the CE halves of the gate's `phase4` and `accuracy` areas pass.
- [ ] **Step 5:** `docs/TODO.md` 45 closed; 24 updated (`AimingAccuracy` now has a meaning on unmanned turrets: say where the stat shows and leave the decision on hiding it to the owner); spec decisions log. Commit: `feat: sway, mounted recoil, spread and aim modes act without CE`.

---

### Task 11 (AMC): traverse

**Files:** Modify `$K/Things/Building_TurretGunCE.cs`; cases in `combat_scenario.mjs`; `modes_scenario.mjs` (its Standalone reference bands).

**Interfaces — Produces:** in the kernel turret's `Tick`, `TurretTrackingUtility.StepInertialTraversePreTick(this)` before `base.Tick()` and `EnforceAuthoritativeRotationPostTick(this)` after it (both shared, callable as they are: R-INV 3.3, R-VAN 6), so the top turns at most `NonSnapTurretExtension.speed` degrees per tick with the shared inertia, the warm-up waits until the head is on the target, and vanilla's snap is undone. During a burst the top keeps turning toward the verb's current target when `TurretTrackingUtility.CanTrackMidBurst` says so (the kernel must step it itself: vanilla returns early while bursting), and stays where it is otherwise (TODO 73). The repeated-aim time gets the recoil term CE adds (TODO 66) from `MountedRecoil`'s last offset.

- [ ] **Step 1: Write the failing cases:** `traverse-time` (`ref-traverse`'s three turrets: ticks from the order to the first shot at 90° and 180° within ±10% or ±6 ticks of CE's, whichever is larger); `traverse-no-shot-off-target` (during the turn, 0 shots; at the first shot the top is within 2° of the target's bearing); `traverse-mid-burst` (a tracking turret, the forced target moved by 30° during a burst: later shots' headings follow at no more than the traverse speed; a non-tracking turret's headings stay); `traverse-save-load` (saved mid-turn: goes on and fires). `modes_scenario.mjs` `aim-after-turn` and `first-shot-timing` keep passing against `baseline/modes_timing.ce.json` (the Flak 38's 61-against-64 ticks difference of phase 4 should close: report the new numbers).
- [ ] **Step 2:** Run. Expected: FAIL (the top snaps).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Cases pass in both modes; `--quick=traverse,accuracy,phase4`; `swap-rotation` still passes. CE payload check passes.
- [ ] **Step 5:** `docs/TODO.md` 66, 73 closed. Commit: `feat: inertial traverse and mid-burst tracking without CE`.

---

### Task 12 (AMC): penetration, damage, secondary damage

**Files:** Modify `$K/Things/ProjectileCE.cs`, `BulletCE.cs`, `$K/Util/AmmoUtility.cs`; `$S/CompTurretAmmoCookOff.cs`, `$S/CompAirburstFragments.cs`, `$S/OpenTopShield.cs` only inside `Backend.IsCE` branches (the unit of the penetration they compare); cases in `combat_scenario.mjs`.

**Interfaces — Produces:**
- `ProjectileCE.PenetrationAmount` = `Penetration.SharpToVanilla(armorPenetrationSharp)` for a Sharp damage def with the field set, `BluntToVanilla(armorPenetrationBlunt)` for a Blunt one, vanilla's own value when neither is set; `DamageAmount` × the tuning's `damageScale`.
- After a bullet's hit on a thing, each `secondaryDamage` entry is applied to the same thing (to the same body part for a pawn), by its chance; an explosive kind carries `Penetration.BluntToVanilla(0.8 × amount)` (R-CE 5).
- Shared code that compares a hit's penetration with numbers written in CE millimetres (cook-off thresholds `minPenForCookOff` / `highPenForCookOff`, the shield's `shieldArmor`) converts the hit's vanilla value back with `VanillaToSharpMm` without CE, so a vanilla rifle (AP 0.35 → 7 mm) and an AMC round are judged on one scale. The explosion penetration the shared callers pass (cook-off, damage radius, fragments' own blasts) is converted the same way.
- `Bomb` stays vanilla's (Sharp) without CE; the cook-off chance's branch order is corrected for that inside the `Backend.IsCE` branch so that a `Bomb` hit takes the explosive branch in both modes (TODO 43).

- [ ] **Step 1: Write the failing cases:** `damage-armour` (the 11 rounds of `ref-armour`: unarmoured mean damage within ±20% of CE's; against marine armour, every round CE's table shows defeating the armour deals at least 70% of its unarmoured damage, and the rounds it shows stopped (fragments, 20 mm HE) are deflected or halved in at least 50% of hits); `damage-secondary` (the four Vulcan and GAU-8 rounds with secondary damage: one extra damage event of the secondary def per hit, by its chance within ±0.15); `damage-cookoff-scale` (Standalone: a vanilla charge rifle's hits on an AMC turret give a cook-off chance of 0 below `minPenForCookOff`; an AMC 30 mm AP hit gives a chance above 0; read through the comp's own chance method); `damage-buildings` (wall damage per hit for five rounds within ±20% of CE's).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Cases pass; `feature_scenario.mjs cook-off` and `enclosed` pass in both modes; `--quick=damage,phase4`. CE payload check passes.
- [ ] **Step 5:** `docs/TODO.md` 43 closed. Commit: `feat: CE penetration and damage reach vanilla armour through the tuning constants; secondary damage`.

---

### Task 13 (AMC): explosions

**Files:** Modify `$K/Util/GenExplosionCE.cs`, `$K/Things/ProjectileCE_Explosive.cs`, `BulletCE.cs`, `$K/Comps/CompExplosiveCE.cs`; cases in `combat_scenario.mjs`. **Under question 3 only:** `Common/Defs/Ammo/` (three defs).

**Interfaces — Produces:**
- `GenExplosionCE.DoExplosion` forwards every parameter vanilla's 1.7 `DoExplosion` has (R-VAN 4.1), among them `direction` (the shell's heading, so a shell that explodes in a wall's cell hurts only the side it came from), `screenShakeFactor`, `propagationSpeed` (the damage def's), `explosionEffect`. Penetration of an explosion: `Penetration.BluntToVanilla(Penetration.ExplosionPenetrationMpa(damage))`. Falloff: vanilla's (question 6).
- On impact, in this order (R-CE 4, the layout of TODO 35): the projectile's own explosion when `explosionRadius` > 0; then `CompExplosiveCE`'s explosion (its own radius, damage and damage def) when the projectile has the comp; then fragments (Task 14). A `BulletCE` with the comp first damages what it hit.
- An overhead `BulletCE` (five defs, R-VAN 2.3) damages one thing in its landing cell (a building, else a pawn, else nothing), then follows the order above.
- `ProjectileCE_Explosive` with radius 0 and no comp keeps damaging what it hits, and applies its secondary damage. **Question 3, bold answer and Task 7's confirmation:** the three defs get the thing class and fields that make them deal the same damage with CE (decide the smallest def change that does it, test it with CE, and say what a CE player will see); otherwise nothing changes and the difference is recorded in `docs/TODO.md`.

- [ ] **Step 1: Write the failing cases:** `explosion-walls` (`ref-explosion`'s two shells: wall damage at 1, 2, 3, 5 cells within ±30% of CE's; nothing beyond the radius); `explosion-in-wall` (a shell that hits a wall: 0 damage to a pawn standing directly behind it, in both modes); `explosion-comp-order` (`Bullet_106mmM40_HEAT` on a wall: two explosion events, the projectile's first, then the comp's; `Bullet_100mmBS3_APHE` on a pawn: a hit, then one explosion); `explosion-overhead-ap` (`Bullet_127mmMark16_indirect_APHE` landing on a wall: the wall is damaged; Standalone compared with CE's damage within ±30%); `explosion-nuclear-shake` (the 406 mm shell passes `screenShakeFactor` 8: read from the explosion thing); under question 3, `explosion-three-rounds` (each deals damage on a wall and on a pawn in both modes).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Cases pass; `feature_scenario.mjs nuclear`, `decals`, `cook-off` pass in both modes; `--quick=explosions,damage,phase4`. CE payload check passes; under question 3 the `Common/Defs` invariant names its three files and the CE halves of `explosions` and the CE smoke pass.
- [ ] **Step 5:** Commit: `feat: explosions with every vanilla parameter, the explosive comp, and damage from overhead armour-piercing shells`.

---

### Task 14 (AMC): fragments and airburst

**Files:** Modify `$K/Comps/CompFragments.cs`, `$K/Things/ProjectileCE_Explosive.cs`, `ProjectileCE.cs` (the by-heading `Launch` takes an elevation angle and a height and turns them into a ground distance with `FragmentSpray.GroundDistance`); `$S/ProjectileCE_Airburst.cs` and `$S/CompAirburstFragments.cs` only inside `Backend.IsCE` branches (the `PHASE5` switch goes; the fuse reads the kernel's flight state without CE); cases in `combat_scenario.mjs`; `feature_scenario.mjs` (`sparks`).

**Interfaces — Produces:**
- `CompFragments.Throw(Vector3 at, Map map, Thing instigator, float height = 0)`: for each fragment entry, `count` kernel projectiles of that def, headings and ground distances from `FragmentSpray.Fill` with the entry's `fragAngleRange`, speed and `gravityFactor`; a fragment with ground distance 0 hits the burst cell (one thing in it, by vanilla's arrival chances); the others fly as flat kernel shots with `maxTravel` = their ground distance, able to hit anyone on the way beyond 1 cell from the burst. All fragments of one shell are created in the tick of the burst (no coroutine), so a save cannot throw them twice.
- Airburst without CE: after `armingTicks`, the **proximity fuse** bursts when the intended target or a hostile standing pawn is within `proximityRadius` cells of the shell (flat distance); the **altitude fuse** bursts when the shell reaches its destination (the design's "detonates over the target cell"), at a height of `burstAltitude`. A burst plays the sound and the flash and calls `CompAirburstFragments.Throw` along the flight heading; the airburst fragments' cone (`fragAngleRange`, `fragXZAngleRange`) becomes headings and ground distances through the by-heading `Launch`. A proximity shell that ends its flight without a burst is a dud (question 8).
- Tracers and sparks ride on real fragments without CE (TODO 68).

- [ ] **Step 1: Write the failing cases:** `fragments-counts` (the five shells of `ref-fragments`: fragment projectiles per def equal to CE's counts exactly); `fragments-reach` (share of fragments ending within 3 cells of the burst within ±0.15 of CE's; the farthest fragment within ×0.5 to ×1.5 of CE's farthest); `fragments-hurt` (a ring of 12 held pawns at 4 cells from a 155 mm HE burst, damage from the blast off: pawns hit by at least one fragment within ±3 of CE's count); `fragments-performance` (ten 152 mm shells landing in one tick: no error, and the tick's wall time under 250 ms headless); `airburst-proximity` (the 76 mm direct airburst at a hostile 40 cells away: bursts within `proximityRadius` + 1 cells of it, throws 20 + 20 fragments; at open ground: no burst, no fragments, no damage); `airburst-altitude` (the 76 mm indirect airburst: bursts at its destination, 35 + 20 fragments, pawns in a 5-cell disc are hit); `airburst-save-load` (saved between arming and burst: bursts once after loading, with the same fragment count). `feature_scenario.mjs sparks` uses the real 76 mm airburst shell in both modes.
- [ ] **Step 2:** Run. Expected: FAIL (no fragments without CE).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Cases pass; `--quick=fragments,explosions,phase4`; the pinned Standalone def and patch counts say what moved. CE payload check passes.
- [ ] **Step 5:** `docs/TODO.md` 68 closed. Commit: `feat: fragments and airburst without CE`.

---

### Task 15 (AMC): indirect fire on one map

**Files:** Modify `$K/Verbs/Verb_ShootMortarCE.cs`, `$K/Comps/CompCharges.cs`, `$K/Things/ProjectileCE.cs` (overhead flight), `$K/Things/Building_TurretGunCE.cs` (range rings, roof message); cases in `combat_scenario.mjs`.

**Interfaces — Produces:**
- `CompCharges.Pick(float distance) → (int index, float speed)` through `ChargeTable.Pick` with the gun's `chargeSpeeds` and the shell's `gravityFactor`; `Verb_ShootMortarCE.ShotSpeed` is that speed (TODO 76); `EffectiveRange` is the largest charge's `ChargeTable.MaxRange`, capped by the verb's `range`; the minimum range stays the verb's `minRange`. Charge boost stays off (the design).
- An overhead kernel shell flies from the muzzle to its landing point in `ChargeTable.FlightTicks` ticks, hits nothing on the way, is drawn on vanilla's arc, and on arrival follows vanilla's roof rule (thick roof: destroyed with the roof sound, no explosion; thin roof: collapses, then the impact) and then Task 13's impact order. `speed` 0 in the def is never used for it (TODO 18).
- The landing point: the target cell moved **along the line of fire** by a range error uniform in ±`distShift` (R-CE 1.2: d × (d / max(range, 20)) × min(0.5 × (1.5 − aiming) / sights, 0.8)), plus the visibility shift of R-CE 1.3 along the same line (glow at the target through vanilla's glow grid, × the gun's `TurretLightPenaltyExtension` multiplier; the weather's accuracy multiplier unless both cells are roofed), and sideways by Task 10's lateral deviation. `circularError` and `indirectFirePenalty` move nothing on the same map (question 1); phase 6 uses `circularError` for arrivals from another map.
- A roofed indirect turret does not fire and says so (vanilla's own rule already resets the target: keep it and keep its inspect line).

- [ ] **Step 1: Write the failing cases:** `indirect-charge` (155 mm GCT indirect at 60, 150, 220 cells: `ShotSpeed` equal to CE's in `ref-indirect`; ticks of flight within ±10%); `indirect-pattern` (60 shells at each distance: along-track SD within ×0.67 to ×1.5 of CE's, cross-track SD within ×0.67 to ×1.5 or under 0.3 cells); `indirect-over-walls` (`walls` range: a target behind the far wall line is hit; the wall is not); `indirect-roofs` (target cell under the thin roof: the roof collapses and the shell explodes; under the thick roof: no explosion, no damage; the turret under a roof: 0 shots, in both modes); `indirect-min-range` (a hostile inside the minimum range is not engaged; a forced order there is refused with the game's message); `indirect-night` (along-track SD at night at least 1.5 × the day's for a gun whose `darkPenaltyMultiplier` is 1, equal within 25% for one whose multiplier is 0; compared with CE's ratio within ±50%); `indirect-save-load` (a shell saved in flight lands within 1 cell and 2 ticks of its twin); `indirect-all-fifteen` (each of the 15 indirect turrets lands one shell within 6 cells of a target at 70% of its largest charge's range or 200 cells, whichever is smaller: no error).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Cases pass; `DevTools/firing_accuracy.mjs` on the Msta without CE is reported beside its CE baseline (not gated); `--quick=indirect,explosions,fragments,phase4`; Standalone smoke 56/56. CE payload check passes.
- [ ] **Step 5:** `docs/TODO.md` 18, 76 closed. Commit: `feat: indirect fire with charges, overhead flight and range error without CE`.

---

### Task 16 (AMC): the guided round

**Files:** New `$K/Things/GuidedFlight.cs`; modify `$K/Things/ProjectileCE.cs`, `$K/Stubs/VLSTrajectoryWorker.cs` (stays a stub type the XML resolves; says so); new `$K/Combat/` rule `Steering.cs` + tests; cases in `combat_scenario.mjs`.

**Interfaces — Produces:** a kernel projectile whose def has AMC's `ProjectilePropertiesCE` with `homingAcceleration` > 0 steers: each tick while guidance is active its heading turns toward its target's present position by at most `homingAcceleration` radians (pure `Steering.Turn(heading, bearingToTarget, maxTurnRad)`); when the target is gone it takes the nearest hostile standing pawn within `retargetRadius` cells of its own position, else flies straight on. Guidance is active from the first tick for the direct round (question 8), and for the overhead round after `guidanceDelay` seconds and past half of its flight; an overhead guided round ends its flight on its target's cell at arrival time. A round that has passed its target (bearing more than 90° off its heading) stops steering.

- [ ] **Step 1: Write the failing tests and cases:** unit `steering_turns_at_most_the_limit`, `steering_stops_past_the_target`; `guided-walking-target` (`ref-guided`: hits out of 20 within ±4 of CE's; an unguided 76 mm HE twin fired the same way hits at least 5 fewer in Standalone); `guided-retarget` (the target destroyed in mid-flight with another hostile 10 cells from it: the round lands within 2 cells of the second; with none: lands near the first's last cell); `guided-indirect` (the overhead guided round at a walking pawn 150 cells away: lands within 2 cells of the pawn's cell at arrival in at least 14 of 20); `guided-save-load` (saved while steering: lands within 1 cell of its twin).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Cases pass; `--quick=guided,flight,indirect`. CE payload check passes.
- [ ] **Step 5:** Commit: `feat: the guided 76 mm round steers without CE`.

---

### Task 17 (AMC): the open-top gun shield

**Files:** New `$K/Features/GunShieldGlue.cs`; modify `$K/Combat/FlightRules.cs` (kernel projectiles crossing a seated turret), `$S/HarmonyPatches_EnclosedTurret.cs` and `$S/OpenTopShield.cs` only inside `Backend.IsCE` branches; cases in `combat_scenario.mjs`; `DevTools/open_top_scenario.mjs` cases run in both modes where they can.

**Interfaces — Produces** (the design: "block chance by front arc"; R-CE 9 for what a gunner gets with CE):
- A ranged hit on a pawn seated in an open-top AMC turret (vanilla bullets through the existing prefix on the pawn's damage, kernel projectiles through `FlightRules`) is resolved by the shield first: the hit's direction against the top's facing through `OpenTopGeometry` (the pure class, already tested): inside `shieldArc`, the shot is stopped with chance `shieldHeight` / the gunner's height (a shot is as likely at any height of him), and a stopped shot damages the turret instead. A stopped Sharp shot whose penetration in millimetres (`VanillaToSharpMm`) exceeds `shieldArmor` goes through to the gunner with its penetration reduced by the plate (`OpenTopGeometry.RemainingPenetration`); a Blunt-only shot never does. Outside the arc, and above the shield, the gunner is hit as anyone is.
- Explosions keep being judged from the seat cell with `explosiveProtection` (exists in both modes).
- `OpenTopShield.IsExplosive` recognises the kernel's explosive projectiles as well as AMC's own props class (TODO 20).
- Nothing changes for a pawn that is not seated in an open-top AMC turret.

- [ ] **Step 1: Write the failing cases:** `shield-vanilla-bullet` (`ref-shield`: share of 60 rifle hits reaching the gunner from the front within ±0.15 of CE's, from the rear within ±0.15, and front < rear by at least 0.3 in Standalone); `shield-turret-takes-it` (stopped shots appear as damage events on the turret); `shield-penetration` (an AMC 30 mm AP from the front reaches the gunner through a 10 mm shield in at least 80% of stopped shots; a vanilla pistol never does); `shield-other-pawn-untouched` (a colonist standing beside the turret, and one manning a closed turret, take the same share of hits with and without the shield glue: compared with a run where the turret's `shieldArc` is set to 0); `shield-kernel-projectile` (a hostile AMC Flak 38 firing at the seated gunner: front share reaching him within ±0.2 of CE's).
- [ ] **Step 2:** Run. Expected: FAIL (the gunner takes everything without CE).
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Cases pass in both modes; `OpenTopGeometry.Tests` pass; `open_top_scenario.mjs` `front`, `rear`, `enclosed` run without CE and are reported beside CE's baseline; `--quick=shield,phase4`. CE payload check passes.
- [ ] **Step 5:** `docs/TODO.md` 20, 69 closed; spec: the mechanic table's shield row. Commit: `feat: the open-top gun shield without CE`.

---

### Task 18 (AMC): casings

**Files:** New `$K/Features/Casings.cs`; modify `$K/Verbs/Verb_LaunchProjectileCE.cs`; **under question 10:** `Standalone/Defs/StandIns/Effects.xml` (texture paths), four placeholder files, `placeholders.txt`; cases in `combat_scenario.mjs`.

**Interfaces — Produces:** after each shot whose projectile has `dropsCasings`, one fleck of `casingMoteDefname` thrown from the turret's centre plus the gun's `GunDrawExtension.CasingOffset` turned by the top's rotation, at `CasingAngleOffset` from the barrel (the advanced ranges on the two guns that set them), only on the current map; with chance 0.1, one filth of `casingFilthDefname` on a walkable cell beside the turret (R-CE 10). Under question 10 the four stand-in defs point at `Things/Mote/AMC_Casing_HighCal`, `Things/Mote/AMC_Casing_BigShell`, `Things/Filth/AMC_Casings_HighCal`, `Things/Filth/AMC_Casings_Cannon` (placeholders).

- [ ] **Step 1: Write the failing cases:** `casings-flecks` (Flak 38 burst of 8 and a 76 mm shot with the map shown, through `fleck` events: one casing fleck per shot of the right def, within 2 cells of the turret; `ref-casings` equal counts); `casings-filth` (200 shots: filth things of the right def between 8 and 35); `casings-none` (a projectile without `dropsCasings`: 0 of either).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Cases pass in both modes; `check-textures` passes; `--quick=casings,phase4`. CE payload check passes.
- [ ] **Step 5:** Commit: `feat: casings without CE`.

---

### Task 19 (AMC): ammo stacks that burn (only if the owner answered question 9 with the answer in bold)

**Files:** New `$K/Ammo/AmmoBurning.cs` + `$K/Combat/AmmoBurnRules.cs` + tests; modify `$K/Ammo/AmmoThing.cs` (or where the ammo item's class is), `$K/Things/Building_AutoloaderCE.cs` (the stack it drops when destroyed: TODO 29); cases in `combat_scenario.mjs`.

**Interfaces — Produces** (R-CE 12; R-VAN 10 for vanilla's triggers): an ammo stack without CE that is damaged by fire or explosions, or destroyed by violence: with `detonateProjectile`, explodes as that projectile's explosion and fragments scaled by (stack count)^(1/3), with CE's chance; with `cookOffProjectile`, fires its rounds off over time at `cookOffSpeed`, each as a kernel shot of that projectile in a random heading with a short travel, with `cookOffSound`. A stack is consumed as it cooks off. The nuclear item keeps vanilla's `CompExplosive`. Pure rule: `AmmoBurnRules.DetonationScale(int count)`, `RoundsThisTick(int count, float speed, int ticksBurning)`.

- [ ] **Step 1: Write the failing tests and cases:** unit `detonation_scale_is_cube_root`, `cook_off_consumes_the_whole_stack`; `ammo-detonate` (a stack of 20 `Ammo_76mmOtomelaraC_HE` set on fire: at least one explosion event within 2000 ticks in both modes, the stack is gone, wall damage at 2 cells within ×0.5 to ×2 of CE's); `ammo-cookoff` (a stack of 200 `Ammo_30x173mmNATO_HE`: launch events of its projectile over at least 100 ticks, the stack shrinking, in both modes); `ammo-autoloader-drop` (a destroyed autoloader's dropped stack takes the blast that destroyed it: recorded for both modes); `ammo-safe` (an undamaged stack next to a campfire-free cell for 5000 ticks: nothing).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Cases pass; `--quick=ammo,explosions,phase3`. CE payload check passes.
- [ ] **Step 5:** `docs/TODO.md` 70 closed, 29 updated. Commit: `feat: ammo stacks detonate and cook off without CE`.

---

### Task 20 (AMC): the phase 5 gate, docs, the owner's checklist

**Files:** Modify `DevTools/dualmode/run_phase5.sh`, `phase5.matrix.json`, `ce_smoke_known_failures.json` if needed; docs: the spec (decisions log, mechanic table rows that are built, status line), this plan (an "Outcome" section), `docs/TODO.md`.

- [ ] **Step 1:** `run_phase5.sh` in full runs every case of `combat_scenario.mjs` in both modes (the `ref-*` cases only compare; they never record in a gate), in the shared games, and its `--quick` areas list every case added by Tasks 9-19. Its table has one row per script and mode.
- [ ] **Step 2:** Run the full gate three times on the final tree. Expected: `PHASE 5 GREEN` three times; report minutes per step, every retry with its kind, and any case that passed in fewer than three runs (such a case is a flake to explain, not to retry away). Run the phase 1 gate (`run_phase1.sh`).
- [ ] **Step 3:** Write the plan's "Outcome": what was built, the answers to the owner's questions and what each changed, every difference from CE that remains (with numbers from the cases), what was not built and who owns it (CIWS: phase 7; cross-map: phase 6, with what this phase left ready: per-charge overhead flight, `circularError`, the map-edge rule), the rulings made on the owner's behalf, pinned numbers, gate times before and after, and **"For the owner: what no test has seen"** (how the model feels in play; the constants; windowed checks: casings and their placeholder art, the overhead arc, the airburst flash, traverse on screen, the settings page without CE).
- [ ] **Step 4:** Commit: `test: phase 5 gate`; `docs: phase 5 outcome`.

---

## Decisions made in this plan (the spec left them open, or the research raised them)

1. **The kernel flies its own projectiles** instead of patching vanilla's flight (Task 9). Vanilla's flight cannot carry a per-charge speed, steer, judge a wall near the muzzle, or let an overhead armour-piercing shell damage anything (R-VAN 2, 5, 7, 9). Vanilla shields and interceptors still see the shells, through vanilla's own check.
2. **Flat flight with a height test at the target only** ("2.5D"). The spec turns shot height off; CE's recoil is almost all up and down. So the up/down part of a shot's deviation decides only whether the shot meets its intended target, passes over it or falls short. Other things on the way are hit by vanilla's chances.
3. **The shot leaves along the barrel**, as AMC makes it do with CE; the traverse brings the barrel onto the target before the first shot.
4. **Shared code is called, not changed.** The inertial traverse and the recoil resolvers in `Shared/` are called from the kernel as they are; the accuracy scales' arithmetic is written again under `Standalone/` rather than exposed from `Shared/`, to keep the CE build identical.
5. **Fragments are real projectiles thrown in one tick**, with ground distances from a ballistic rule, so a save can never throw them twice.
6. **Bands, not equality, against CE.** The analogue is compared with CE's measured numbers in the bands each case names (typically ×0.67 to ×1.5 on spreads, ±0.15 on shares, ±10% on times). The owner tunes the constants afterwards.
7. **Ranges are generated, never committed**, and hold no AMC thing.
8. **Not in this plan:** the fire arc acting (question 7), CE's explosion falloff curve (question 6), explosion merging, charge boost, artillery markers, suppression (all off in the design), parallel CE and no-CE gate halves (question 11d), CIWS (phase 7), cross-map shelling (phase 6).
