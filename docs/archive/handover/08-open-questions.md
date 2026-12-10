# 08. Questions waiting for the owner

None of these blocks phase 6. Do not answer them yourself. When the owner answers one, record the answer in the
design's decisions log and in the TODO entry.

## From phase 5 (O1 to O16) — Resolved 2026-12-08 on `vanilla-wip`

The owner approved applying all recommendations from O1–O16 and documenting remaining caveats and CE-mode issues in [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md):

| # | Resolution | TODO | Where recorded |
|---|---|---|---|
| O1 | **Fixed (both modes):** `Shared/TurretTrackingUtility.cs` resets on `Current.Game` change and checks turret object identity | 99 (closed) | `ce_payload.sha256` updated |
| O2 | **Fixed (both modes):** CE spray-discipline write-back gated (`HarmonyPatches_SprayDiscipline.cs`); unforced ground cells dropped (`CompTurretPrioritizeClosest.cs`) | 106, 122 (closed) | `ce_payload.sha256` updated |
| O3 | **Fixed (both modes):** `Bomb`/explosive checked before `Blunt` in `CompProperties_TurretAmmoCookOff.GetCookOffChance` | 43 (closed) | `ce_payload.sha256` updated |
| O4 | **Deferred (low priority):** Mid-flight 155 mm save/load under CE | 110 | [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md) |
| O5 | **Kept (upstream CE):** CE HEAT fragment suppression error | 35 | [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md) |
| O6 | **Kept for playtest:** Vanilla injury cap & fragments vs. power armour | 115 | [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md) |
| O7 | **Kept:** Vanilla blast falloff on small shells | 120 | [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md) |
| O8 | **Kept for now:** CE aim-above-cover vs. Standalone uniform shield roll | 133 | [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md) |
| O9 | **Fixed (Standalone):** Symmetric outside-arc hull cover (`GunShield.HullHeight`, `OwnTurretSkipped`) | 132 (closed) | `AMC.Kernel.Tests`, `shield-pawn-fire` |
| O10 | **Kept (cause recorded):** CE globally patches `Fire.DoFireDamage` and fire growth; blast pops match | 136 | [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md) |
| O11 | **Kept:** Vanilla target finder without CE when Prioritize Closest is off | 96 | [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md) |
| O12 | **Fixed (Standalone):** Refuse forced orders under thick roofs (`Building_TurretGunCE.OrderAttack`) | 124 (closed) | `AMC_Standalone_CannotTargetThickRoof` |
| O13 | **Fixed TODO 134 (Standalone):** No hauling/reloading while `IsCookingOff`; remaining O13 items deferred | 134 (closed), 108, others | [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md) |
| O14 | **Kept:** Spread slider scope on CE turrets | none | [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md) |
| O15 | **Kept (both modes):** Full-health ammo stack destroyed in one hit does not explode | none | [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md) |
| O16 | **Kept:** Colonist on ordered direct-fire ground cell is struck like an enemy | 145 | [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md) |

## Pre-release / earlier items still open

| Question | TODO |
|---|---|
| How to gate the developer bridge before any publication | 22 |
| Whether the Dev Mode debug action stays in release builds | 36 |
| With CE, CE's own retarget can move one shot off a downed forced target (recorded in `docs/KNOWN_ISSUES.md`) | 93 |
| What the review of "a forced target wins over continuous firing" left, both modes (recorded in `docs/KNOWN_ISSUES.md`) | 94 |

## Review leftovers (deferred, recorded in `docs/KNOWN_ISSUES.md`)

- A round whose turret or gunner was destroyed in flight, saved and loaded, then hits a pawn, logs one grammar error (TODO 146).
- An indirect shell's thin-roof collapse runs outside the safety net that ends a shell whose landing throws an error (TODO 145, part b).
- The gate tolerates two of the three old flaky gun-shield checks flipping in one run (TODO 144).
