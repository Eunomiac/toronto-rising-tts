---
name: toronto-rising-conditions
description: Toronto Rising — mechanic registry, kinds, channels, and roll policy contract. Sheet Conditions stay in personalConditions.
---
# Toronto Rising — mechanics and sheet Conditions

Before adding or changing a mechanic, read the **Agent quick guide** in [`.dev/PC Data & Tracking/Conditions System Guide.md`](../../../.dev/PC%20Data%20&%20Tracking/Conditions%20System%20Guide.md).

A **Condition** is a sheet card in `playerData.personalConditions`. A **mechanic** is an on/off effect. Do not write mechanic ids under `playerData.conditions`.

## Contract

- **Registry:** `lib/condition_defs.ttslua` — `canApplyManually` (boolean), effect channels (`statChanges`, `hud`, `lighting`, `roll`). `requiresMechanic` names another mechanic that must already be on.
- **Parameterized ids** live in `lib/mechanic_params.ttslua`, not in the registry: `StatMod:<trait>[:<focus>]:<modifier>`, `RollMod:<rollType>:<modifier>`, `WPRerollLimit:<limit>`, `WPRefresh:<low-or-number>`, `WPRerollLink:<pc_key>`, and `NoResonance`. Each is stored as `true` in `playerData.mechanics`. `2` and `+2` add temporary dots. `-2` disables that many dots. `half` disables half the trait, counting temporary dots, rounded up. `zero` disables the whole trait. Stamina also moves Health by the same amount. Resolve and Composure also move Willpower by the same amount. StatMod changes the trait. `StatMod:politics:2`, `StatMod:etiquette:2`, `StatMod:awareness:-2`, and `StatMod:bloodPotency:1` replaced the old registry rows. A hosted Blood Potency bonus waits until the character has a Blood Potency rating. WPRerollLink deals one superficial Willpower to that character when this character spends Willpower to reroll. NoResonance keeps resonance cards stored and off the sheet.
- **Persisted:** `playerData.mechanics` stores active mechanic ids (`true`, or `{ variant }` for the blindfold). Never inline effect payloads. Location and scene lists are `mechanics` too. One roll's force on/off map is `active.rollMechanicOverlay`.
- **Mutation:** reconcile / `setManual` / `setEvent` / `clear` / hosted reconcile — then `Sync.player(color)`, the single per-seat announcer. `setManual` / `setEvent` / `clear` reach it through `Mechanics.afterChange` unless `skipAfterChange`; `reconcileDerivedForPlayer(pid, { skipPresentation = true })` leaves it to the caller.
- **Presentation:** consumers call `Mechanics.resolveForPlayer(playerID)` — do not scatter `CD.Defs` reads.
- **Read-time stat math:** use `EffectiveStats.forPlayer(playerID)` / `forSeat(color)` for mechanic-aware tracker max, dot ratings, BP derived row — see Conditions Guide §9.
- **Roll FSM:** snapshot `Mechanics.resolveRollPolicy(playerID)` on `RC.initiateRoll` → `active.rollPolicy`; `RC` reads policy only, not the mechanic map.
- **Hosted reconcile + `Sync.full`:** pass `{ skipPresentation = true }` to `reconcileHostedForSession`, then `Sync.player` the changed seats it returns after `Sync.full`.

## Modules

| Module | Role |
| --- | --- |
| `lib/condition_defs.ttslua` | Registry |
| `lib/condition_derive.ttslua` | Derived `suppressedBy` wrapper |
| `lib/condition_effects.ttslua` | Stat/HUD/light merge |
| `lib/condition_roll_policies.ttslua` | Roll policy merge |
| `lib/effective_stats.ttslua` | Read-time stat facade |
| `core/mechanics.ttslua` | Public mutation + resolve APIs |
| `core/roll_condition_handlers.ttslua` | Tier 3 roll handlers |

## Debug

- `DEBUG.dumpConditions(seatColor)`
- `DEBUG.dumpEffectiveStats(seatColor)`
- `DEBUG.dumpRollPolicy(seatColor)`

## Related

- [PC Tracking & State Behavior](../../../.dev/PC%20Data%20&%20Tracking/PC%20Tracking%20&%20State%20Behavior.md) — persisted shape
- [conditions-registry-pattern.md](../../../docs/solutions/conditions-registry-pattern.md) — solutions digest
- [Custom Roll Mechanics §D](../../../.dev/Dice%20System/Custom%20Roll%20Mechanics.md) — roll policy hooks
