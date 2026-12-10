# 03. Architecture

The full design is `docs/archive/superpowers/specs/2026-12-04-dual-mode-ce-optional-design.md`. This is the short map.

## One package, two payloads

- `Assemblies/AMC.Loader.dll` is a small loader that references neither CE, nor Harmony, nor the payload. At mod
  construction it decides the mode and loads one payload DLL.
- `Payload/CE/AbsolutelyMoreCannons.dll`: the build used when CE is active and loaded before AMC.
- `Payload/Standalone/AbsolutelyMoreCannons.dll`: the build used without CE.
- CE active but after AMC: the loader loads nothing and logs one error.
- Until phase 7, running without CE is refused too ("this build requires Combat Extended") unless the game is started
  with the developer switch `-AmcStandalone`. The harness passes it for Standalone runs. `About.xml` still names CE as
  a dependency; that flips in phase 7.

## Source layout

`Source/AbsolutelyMoreCannons/` has three folders, and one compile-time constant, `Backend.IsCE`:

| Folder | Compiled into | What it holds |
|---|---|---|
| `Shared/` | both payloads | AMC's features that work on either backend |
| `BackendCE/` | CE payload | Code that needs CE's types |
| `Standalone/` | Standalone payload | The "kernel": AMC's own classes that stand in for CE's |

The kernel's classes carry CE's class names (for example `ProjectileCE`, `Building_TurretGunCE`,
`Verb_LaunchProjectileCE`) in AMC's own namespace, built on vanilla `Building_TurretGun` and `Projectile`.

## One XML def set

- `Common/Defs` and `Patches/` are written in CE's vocabulary and serve both modes.
- Without CE, a Harmony prefix rewrites `CombatExtended.X` to AMC's own `X` for this mod's XML only, at load.
- `Standalone/Defs` and `Standalone/Patches` hold what only the no-CE mode needs: stand-in stat defs, abstract
  parents, ammo categories, the tuning constants (`Standalone/Defs/AMC_CombatTuning.xml`).

## Inside the kernel (`Source/AbsolutelyMoreCannons/Standalone/`)

- `Combat/`: every formula of the combat model, as pure classes that use no game type. Unit-tested in
  `Source/AMC.Kernel.Tests` (a console runner; `bash Source/build.sh` runs it).
- `Things/`: projectiles, flight, ammo things, the turret and the autoloader.
- `Verbs/`, `Comps/`, `Features/`, `Util/`, `Ammo/`, `Data/`: the game-facing code that calls those rules.

Rule kept since phase 5: a formula goes into `Combat/` with a unit test before game code calls it.

## Invariants (the gate checks them)

- **The CE build is pinned.** `DevTools/dualmode/baseline/ce_payload.sha256` holds its SHA-256. After every build:
  `shasum -a 256 -c DevTools/dualmode/baseline/ce_payload.sha256` must print OK. A changed hash means the CE build
  changed, which needs the owner's approval.
- **`Shared/` edits must not change the CE build.** Edit only inside an existing method, inside a branch on
  `Backend.IsCE`. Finding from phase 5: dead code on the non-CE side of a shared method can still change the CE DLL
  (it counts toward the method's stack size). Always check the hash.
- `git diff --quiet c4117db -- Assemblies Patches` holds.
- Under `Common/Defs` only four files differ from commit `c4117db`: `ThingDefs_Items/Items_FCS.xml` and the ammo files
  `Ammo/150mmKC36.xml`, `Ammo/203mmSKC34.xml`, `Ammo/20x138mm.xml` (all owner-approved).
- **Pinned counts** live in `DevTools/dualmode/phase5.matrix.json`: AMC's Harmony patches (66 without CE, 59 of them
  in the turret-features group; 121 with CE) and the def counts. A task that adds a patch or a def updates the pin in
  the same commit and says why.
- **Tracked DLLs.** The three DLLs are committed. A task that changes C# commits the rebuilt DLL. Builds are
  reproducible: the gate fails if a committed DLL differs from a fresh build.
- **Play-data reload.** The game can reload its defs in-process without re-running mod constructors. Anything that
  modifies defs must run again after every reload and be safe to run twice.
- **Nothing depends on the camera.** A projectile gives the same result moving one tick at a time (on screen) or in
  steps of up to 15 ticks (off screen and headless).

## What phase 6 will stand on

Phase 5 left these ready for cross-map shelling: overhead flight per charge (`Standalone/Combat/ChargeTable.cs`,
`IndirectRules.cs`); `circularError`, read from the XML and unused on one map, as with CE; and the map-edge rule (a
shot that reaches the map's edge is removed without an impact). `Verb_ShootMortarCE` is the entry point the design
names for cross-map orders.
