# Conditions system — brief for agents

Read this before touching conditions, mechanics, sheet cards, or location effects. The long checklist is [Conditions System Guide](Conditions%20System%20Guide.md). Persisted shapes are in [PC Tracking & State Behavior](PC%20Tracking%20%26%20State%20Behavior.md).

## Two different things

A **Condition** is a sheet card on a character. The list is `playerData.personalConditions`.

A **mechanic** is an on/off effect. The map is `playerData.mechanics`. A value is `true`, or `{ variant }` for the blindfold only. Do not store mechanic ids under `playerData.conditions`. That key is gone.

A sheet card may name a mechanic in `mechanic`. `ownsMechanic` says whether removing that card also clears the mechanic. Naming a mechanic does not by itself mean the card owns it.

Resonance is also stored in `personalConditions`, but it is not a sheet-card condition. It is written directly, with `displayType = "resonance"`. Do not fold it into the sheet-card type, and do not build a queue type. How a condition arrives does not matter to the character. Applying one is the same path either way.

## Where behavior lives

| Kind | Where | Stored as |
| --- | --- | --- |
| Registry mechanic | `lib/condition_defs.ttslua` (`CD.Defs`) | `true` at that id |
| Parameterized mechanic | `lib/mechanic_params.ttslua` | `true` at the exact id, including the parameters |
| Location or scene listing | `C.Districts`, `C.Sites`, `sessionScene.mechanics` | a list of mechanic ids |
| One roll's overrides | `active.rollMechanicOverlay` | force on / force off for that roll only |

Parameterized ids are not rows in the registry. The families are:

- `StatMod:<trait>[:<focus>]:<modifier>` — `2` and `+2` add temporary dots. `-2` disables that many dots. `half` disables half the current dots, counting temporary dots, rounded up. `zero` disables all of them. A bonus and a penalty on the same trait both show. Stamina moves Health by the same amount. Resolve and Composure move Willpower by the same amount, and both add together. An advantage taken more than once needs the focus, such as `StatMod:Status:Camarilla:+1`.
- `RollMod:<rollType>:<modifier>` — adds that many dice to rolls of that type. `RollMod:launch:2`, `RollMod:remorse:2`.
- `WPRerollLimit:<limit>` — caps a Willpower reroll at that many dice.
- `WPRefresh:low` or `WPRefresh:<number>` — session-start Willpower heal. `low` is the lower of Resolve or Composure.
- `WPRerollLink:<pc_key>` — when this character spends Willpower to reroll, the named character takes one superficial Willpower damage.
- `NoResonance` — resonance cards stay stored, but the sheet tag and dyscrasia stay off.

`StatMod:politics:2`, `StatMod:etiquette:2`, `StatMod:awareness:-2`, `StatMod:bloodPotency:1`, and `StatMod:resolve:half` replaced older registry rows. Do not add those old ids back.

## How a change is applied

Mutation and presentation stay separate.

1. Write the mechanic through `core/mechanics.ttslua`: `setManual`, `setEvent`, `clear`, or a reconcile. Do not hide the world update inside the state write.
2. Then announce the seat with `Sync.player(color)`, or `Sync.full()` when the change is wider. Hosted reconcile should use `{ skipPresentation = true }` when the caller is about to sync anyway.

Readers use `Mechanics.resolveForPlayer` for stats, HUD, and lights, and `Mechanics.resolveRollPolicy` for the roll. Roll code reads the snapshotted `active.rollPolicy`, not the mechanic map. Dot and tracker ratings go through `lib/effective_stats.ttslua`.

`canApplyManually = false` means the mechanic is derived from stats (torpor, impaired tracks). It cannot be toggled or listed on a place. `canApplyManually = true` may be toggled, or listed on a district, site, or scene. Those hosted ids apply only while the character is present, and clear when they leave unless a sheet card owns that id.

A hosted `StatMod:bloodPotency:1` waits until the character already has a Blood Potency rating.

## Do not

- Require `lib.mechanic_params` from a character-sheet object. Page 3 asks `GlobalPage3AdvantageLists` with a bare `playerID` and receives JSON (then `JSON.decode`) so the parser is not copied onto every sheet and nested tables never cross script VMs.
- Put effect payloads inside `playerData.mechanics`. The registry and the parser own the effects.
- Treat a location's mechanic list as a list of sheet Conditions.
- Reintroduce `playerData.conditions`, `rollConditionOverlay`, or the removed registry ids.

Debug from the table: `DEBUG.dumpConditions(seatColor)`, `DEBUG.dumpEffectiveStats(seatColor)`, `DEBUG.dumpRollPolicy(seatColor)`.
