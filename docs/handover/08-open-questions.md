# 08. Questions waiting for the owner

None of these blocks phase 6. Do not answer them yourself. When the owner answers one, record the answer in the
design's decisions log and in the TODO entry.

## From phase 5 (O1 to O16)

Each is written out with its costs in phase 5's Outcome, section "Open questions for the owner"
(`docs/superpowers/plans/2026-12-06-dual-mode-phase5-combat-model.md`). The recommendation column is the previous
orchestrator's, not the owner's.

| # | Question | TODO | Recommendation | Changes the CE build? |
|---|---|---|---|---|
| O1 | With CE, a turret inherits another turret's heading after a load | 99 | The Outcome's option (a) | yes if fixed |
| O2 | With CE, an order during a burst is undone; a cleared ground order keeps firing | 106, 122 | Fix | yes |
| O3 | With CE, a bomb hit barely ever cooks off a magazine | 43 | Fix | yes |
| O4 | With CE, a 155 mm shell saved in mid-flight is destroyed on load | 110 | Look into it, low priority | perhaps |
| O5 | CE's own suppression error on a HEAT fragment kill | 35 | Report to the CE team | no |
| O6 | Without CE, unarmoured men take less damage; fragments against power armour | 115 | Leave; playtest | no |
| O7 | Without CE, small shells are weaker on walls | 120 | Keep unless it feels wrong | no |
| O8 | Gun shield against a pawn's aimed shot: CE reaches the gunner far more often | 133 | Decide what the shield is for | no |
| O9 | Gun shield from the sides and the rear | 132 | Same from every side | no |
| O10 | Ammo on fire cooks off 2.6 times slower without CE; whole-stack blasts only with CE | 136 | Look into the fire's hits first | no |
| O11 | Target choice with prioritize closest off | 96 | Leave | no |
| O12 | A forced order onto a cell under a thick roof | 124 | Refuse the order | no |
| O13 | Smaller recorded differences | 134, 108 and others | Fix TODO 134; TODO 108 if smoke belts matter | no |
| O14 | With CE, FCS items and per-turret spread reductions now act at default settings | none | Keep | already changed |
| O15 | A full-health shell stack destroyed in one hit never explodes (CE's rule, both modes) | none | Keep for now | yes if changed in both modes |
| O16 | A colonist on a cell ordered under direct fire is hit like an enemy | 145 | Leave; measure CE first | no |

## From earlier phases, still open

| Question | TODO |
|---|---|
| How to gate the developer bridge before any publication | 22 |
| Whether the Dev Mode debug action stays in release builds | 36 |
| With CE, CE's own retarget can move one shot off a downed forced target | 93 |
| What the review of "a forced target wins over continuous firing" left, both modes (a forced ground cell now holds a burst) | 94 |

## Small defects the last review left, with the previous orchestrator's choice

Each was left as built so that no unreviewed code followed the last review. The owner may want any of them fixed.

- A round whose turret or gunner was destroyed in flight, saved and loaded, then hits a pawn, logs one grammar error
  (TODO 146). One condition would fix it.
- An indirect shell's thin-roof collapse runs outside the safety net that ends a shell whose landing throws an error
  (TODO 145, part b).
- The gate tolerates two of the three old flaky gun-shield checks flipping in one run (TODO 144).

## How to put a question to the owner

- One question at a time where you can, with the choice and its cost on each side.
- Say what a player would see, not which function changes.
- Give a recommendation and say it is yours.
- A plan's questions come with default answers so that the owner can approve them in bulk.
