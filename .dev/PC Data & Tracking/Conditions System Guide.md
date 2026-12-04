# Conditions System Guide

## Agent Routing

Read this when:
- adding or changing a condition
- changing condition persistence, hosted conditions, or roll policies
- debugging condition-driven HUD, stat, lighting, or roll behavior

Source of truth:
- `lib/condition_defs.ttslua`
- `core/mechanics.ttslua`
- `lib/condition_effects.ttslua`
- `lib/condition_roll_policies.ttslua`
- `lib/effective_stats.ttslua`

Verification:
- `npm run build`
- condition-specific TTS/step-by-step verification from `.dev/TESTING.md`

Status: current condition workflow guide; verify exact API names against source before editing.

Canonical reference for creating or changing **any** condition in Toronto Rising. Persisted runtime shape and sheet math live in [PC Tracking & State Behavior](PC%20Tracking%20&%20State%20Behavior.md); this guide covers registry design, mutation triggers, effect channels, and roll policies.

---

## Agent quick guide — adding or changing a condition

> **Read this section first.** Full detail is in the sections below.

### `canApplyManually`

| Value | Meaning |
| --- | --- |
| `false` | Automatic only (e.g. torpor, impaired health). Has `derive`; never listed on scene/location import; never `setManual` / `setEvent`. |
| `true` | May be applied manually, listed on `sessionScene.mechanics` / `C.Districts` / `C.Sites`, or toggled from ST UI. May still have `derive` for gating. |

**Effect type** (`type` = roll | stat | ui) is separate from manual applicability — use registry channels (`statChanges`, `roll`, `hud`, `lighting`).

### Typical mutation paths

| Situation | Typical mutation |
| --- | --- |
| Auto from stats (damage, humanity stains, …) | `canApplyManually = false` → `reconcileDerivedForPlayer` on stat paths; load |
| Storyteller panel toggle (frenzy) | `canApplyManually = true`, no `instanceSchema` → `setManual` / `clear` |
| Instance payload (blindfold variant) | `canApplyManually = true`, `instanceSchema` → `setEvent` / `clear` |
| District/site while PC is **present** | `canApplyManually = true` on `C.Districts` / `C.Sites` row + `reconcileHostedForSession` |
| Scene bundle while PC is **present** | `canApplyManually = true` on `sessionScene.mechanics` (scene library row) + `reconcileHostedForSession` |

### Which effect channels?

| Channel | Registry key | Consumers (do not edit unless new channel) |
| --- | --- | --- |
| Stat dots / tracker length | `statChanges` | Sheets (`resolveForPlayer`), **`EffectiveStats.forPlayer`**, legacy `Mechanics.effectiveStatDelta` / `effectiveAggregateDelta` |
| HUD overlay | `hud.overlay` or `hud.blindfoldVariant` | `core/hud_overlays.ttslua` |
| Seat spotlight | `lighting.seatLight2` | `core/lighting.ttslua` |
| Roll behavior | `roll = { ... }` | `active.rollPolicy` snapshot → `RC` hooks (see §6) |

### Checklist

1. Add entry to [`lib/condition_defs.ttslua`](../../lib/condition_defs.ttslua): `id`, `type`, `displayName`, `canApplyManually`, `priority`, effect channels.
2. If `canApplyManually = false`: add `derive(stats, activeConditions, statChanges?)`; optional `deriveSticky`, `suppressedBy`. If `canApplyManually = true` with hosting: optional `derive` for gating at reconcile time.
3. Wire **mutation** (skip if reconcile handles it):
   - Auto (`canApplyManually = false`) → `Mechanics.reconcileDerivedForPlayer` on the mutation path
   - Hosted → `mechanics` on a district/site row or `sessionScene.mechanics`; `reconcileHostedForSession` on scene lifecycle hooks
   - ST toggle (no `instanceSchema`) → `Mechanics.setManual` / `clear`
   - Instance payload → `Mechanics.setEvent` / `clear`
4. Roll effect → add `roll = { ... }`; pick tier (§6). Tier 1 = registry only; Tier 3 = handler module.
5. New HUD overlay → `ui/.templates/panel_overlays.xml` + `HO.allManagedOverlayIdsForSeat`.
6. Update `ConditionId` in [PC Tracking doc](PC%20Tracking%20&%20State%20Behavior.md) if adding a new id.
7. **Do not** scatter `CD.Defs` / `playerData.mechanics` reads in consumers; **do not** hide reconciliation inside state setters.

### Decision tree

```
Auto from current stats only (never manual / scene list)?
  → canApplyManually = false (+ derive + reconcileDerivedForPlayer on stat writes)
Listed on a district, site, or sessionScene.mechanics?
  → canApplyManually = true (+ optional derive for gating)
ST toggles in panel (boolean)?
  → canApplyManually = true, no instanceSchema → setManual
Needs instance payload (blindfold variant)?
  → canApplyManually = true, instanceSchema → setEvent
```

### Roll effect decision tree (only if `roll` channel needed)

```
Changes success math from faces only (crits, bestial null)?
  → Tier 1: roll.countCriticalPairs / roll.bestialNull
Changes a numeric knob (surge dice, reroll count, hunger reroll)?
  → Tier 1: matching roll.* policy key
Changes which dice unlock on WP spend (same FSM)?
  → Tier 2: roll.wpRerollScope enum
Changes confirm gating or mandatory full reroll lifecycle?
  → Tier 3: roll.handlers + core/roll_condition_handlers.ttslua
```

### Key files

| File | Role |
| --- | --- |
| `lib/condition_defs.ttslua` | Registry (**you edit this**) |
| `lib/condition_derive.ttslua` | Derived `suppressedBy` wrapper |
| `lib/condition_effects.ttslua` | Merge stat/HUD/light for presentation |
| `lib/condition_roll_policies.ttslua` | Merge `roll` → policy table |
| `core/mechanics.ttslua` | Mutate, reconcile, `resolveForPlayer`, `resolveRollPolicy` |
| `core/roll_condition_handlers.ttslua` | Tier 3 roll lifecycle handlers |
| `core/roll_controller.ttslua` | Roll FSM (Tier 2/3 hooks only) |

### Verify

- `DEBUG.dumpConditions(seatColor)` — active ids + resolved stat/HUD/light
- `DEBUG.dumpRollPolicy(seatColor)` — merged roll policy for active roll (when rolling)

---

## 1. Architecture

**Registry** ([`lib/condition_defs.ttslua`](../../lib/condition_defs.ttslua)) defines behavior. **Persisted state** ([`playerData.mechanics`](PC%20Tracking%20&%20State%20Behavior.md)) stores only **which** ids are active (plus minimal instance data).

Two phases on every change:

1. **Mutation** — write/remove keys in `playerData.mechanics` (derive reconcile, location reconcile, setManual, setEvent, clear).
2. **Presentation** — `Sync.player(color)`, the single per-seat announcer (lights, HUD, overlays, sheets, dice-bag visibility, PCs row, dashboard push). `setManual` / `setEvent` / `clear` reach it through `Mechanics.afterChange` unless `skipAfterChange`; `reconcileDerivedForPlayer(pid, { skipPresentation = true })` leaves it to the caller. Consumers read **`Mechanics.resolveForPlayer`** or **`Mechanics.resolveRollPolicy`** on demand.

Do not embed world side effects in `S.setStateVal` for stats without an explicit sync/reconcile call afterward.

### Module map

| Module | Role |
| --- | --- |
| `lib/condition_defs.ttslua` | Static registry: `derive`, effects, priority |
| `lib/condition_derive.ttslua` | `suppressedBy` for derived evaluation |
| `lib/condition_effects.ttslua` | Merge → `statChanges`, `hudElementIds`, `lightingModes` |
| `lib/condition_roll_policies.ttslua` | Merge → roll policy snapshot |
| `core/mechanics.ttslua` | Global API: mutate, reconcile, resolve |
| `core/roll_condition_handlers.ttslua` | Tier 3 roll hook dispatch |

---

## 2. `canApplyManually`

### `canApplyManually = false` (automatic only)

- Requires `derive(stats, activeConditions, statChanges?)`.
- `Mechanics.reconcileDerivedForPlayer` adds/removes keys from stats (+ `suppressedBy`, `deriveSticky`).
- `deriveSticky = true` (torpor): reconcile **adds** when derive is true; **never auto-removes** when false — only `Mechanics.clear`.
- **Cannot** appear on `sessionScene.mechanics`, district/site rows, or `setManual` / `setEvent`.

### `canApplyManually = true`

- May be listed on scene import, `C.Districts` / `C.Sites`, or applied via ST APIs.
- **Boolean toggle:** no `instanceSchema` → `Mechanics.setManual(playerID, id, true)`.
- **Instance payload:** `instanceSchema` present → `Mechanics.setEvent(playerID, id, instance)` (e.g. blindfold `variant` 1..6).
- **Hosted session:** `Mechanics.reconcileHostedForSession` applies listed ids to **present** PCs only. Unions site/district rows and `sessionScene.mechanics`.
- Optional `derive` gates who receives a hosted registry key and when effects apply. A hosted `StatMod:bloodPotency:1` waits until the character has a Blood Potency rating.

Pass `{ skipPresentation = true }` to `reconcileHostedForSession` when the caller runs `Sync.full` immediately afterward.

---

## 3. Effect channels

### `statChanges`

Merged into presentation via `Mechanics.resolveForPlayer`. **Read-time game logic** must use [`lib/effective_stats.ttslua`](../../lib/effective_stats.ttslua) (`EffectiveStats.forPlayer` / `forSeat`) — see §10. Legacy `Mechanics.effectiveStatDelta` / `effectiveAggregateDelta` delegate to the same math.

These mechanic ids are not registry rows. They are parsed by `lib/mechanic_params.ttslua` and stored as `true` under that exact id:

- `StatMod:<trait>:<modifier>` or `StatMod:<trait>:<trait focus>:<modifier>` adds the modifier to that trait. `2` and `+2` add that many temporary dots. `-2` disables that many dots, so they stay on the line and do not count. `half` disables half the trait's dots, counting temporary dots, rounded up. `zero` disables every dot, counting temporary dots. A bonus and a penalty on the same trait both show. When the trait is Stamina, Health moves by the same amount. When it is Resolve or Composure, Willpower moves by the same amount, and both add together. A trait taken once can omit the focus (`StatMod:politics:2`, `StatMod:Awareness:-2`). An advantage taken more than once needs the focus (`StatMod:Status:Camarilla:+1`). Attribute, skill, and discipline bonuses feed the same read-time temp math as `statChanges`. Penalties are disabled dots. Advantage changes are painted on character sheet page 3. Dupont by the Castle lists `StatMod:bloodPotency:1`. Politics +2, Etiquette +2, and Awareness -2 are the same kind of id (`StatMod:politics:2`, `StatMod:etiquette:2`, `StatMod:awareness:-2`).
- `RollMod:<rollType>:<modifier>` adds that many dice to rolls of that type. `RollMod:launch:2` and `RollMod:remorse:2` are the launch and remorse bonuses.
- `WPRerollLimit:<limit>` caps a Willpower reroll at that many dice. `WPRerollLimit:2` and `WPRerollLimit:1` are the usual caps.
- `WPRefresh:<refresh>` changes the Willpower healed at session start. `low` heals the lower of Resolve or Composure. A number heals that many. `WPRefresh:low` and `WPRefresh:1` are the usual settings.
- `WPRerollLink:<pc_key>` — when this character spends Willpower to reroll, the named character takes one superficial Willpower damage. `<pc_key>` is that character's key, such as `aishe`.
- `NoResonance` leaves resonance cards stored and keeps the page 1 resonance tag and dyscrasia off the sheet until it is cleared.

### `hud` / `lighting`

- `hud.overlay` → managed overlay id per seat
- `hud.blindfoldVariant` → instance-driven blindfold overlay
- `lighting.seatLight2` → seat spotlight mode override (priority merge)

### `roll`

See §6. Snapshot on `active.rollPolicy` at roll initiate; `RC` reads policy only — not raw condition tables.

---

## 4. When conditions refresh

| Event | What runs |
| --- | --- |
| Health/willpower Apply | `reconcileDerivedForPlayer(pid, { skipPresentation = true })` → caller `Sync.player` |
| Humanity stain/base/clear | `reconcileDerivedForPlayer(pid, { skipPresentation = true })` → caller `Sync.player` |
| ST torpor clear | `clear("torpor", { skipAfterChange = true })` → `reconcileDerivedForPlayer` → caller `Sync.player` |
| ST frenzy/blindfold | `setManual` / `clear` → `afterChange` → `Sync.player` |
| Scene transition blindfold | `setEvent` / `clear` with `skipAfterChange` → batched `HO.syncAll` (multi-seat) |
| Game load | `validateAllPersisted` → `reconcileDerivedAllPlayers` → `reconcileHostedForSession` |
| Location / scene apply / End scene | `reconcileHostedForSession` |
| Seat presence / table switch | `reconcileHostedForSession` |
| Roll initiate | `resolveRollPolicyForActive` → `RC.computeEffectiveRollState` |
| Hunger, XP, other stats alone | **No** automatic derive reconcile |

---

## 5. Registry examples

**Automatic — torpor** (`canApplyManually = false`, `deriveSticky`, suppressed downstream impaired health via separate `suppressedBy` on those entries):

```lua
torpor = {
  canApplyManually = true,
  priority = 100,
  deriveSticky = true,
  derive = function(stats, _activeConditions) ... end,
  lighting = { seatLight2 = "OFF" },
}
```

Torpor and impaired-willpower no longer have a HUD overlay (overlay art removed); they keep their stat/lighting effects only.

**Automatic — stained** (`canApplyManually = false`; overlay shows whenever Humanity has ≥ 1 Stain):

```lua
stained = {
  canApplyManually = false,
  priority = 45,
  derive = function(stats, _activeConditions)
    local stains = tonumber(stats.humanity and stats.humanity.stains) or 0
    return stains >= 1
  end,
  hud = { overlay = "overlay_stained" },
}
```

**Manual ST toggle — hudFrenzy:**

```lua
hudFrenzy = {
  canApplyManually = true,
  priority = 30,
  hud = { overlay = "overlay_frenzy" },
}
```

While `hudFrenzy` is active, `DBV.reconcileForPlayer` hides that seat’s Rouse and Oblivion-Rouse bags (TOR-505). Clearing frenzy restores them (Oblivion-Rouse still follows Hunger 5 lockout).

**Per-roll overlay — bestialNull:** `type = "roll"`, `canApplyManually = true`, `roll = { bestialNull = true }`. Shown in Roll Options modal for all roll types. Dice-E2E Suite F applies via `rollE2eApplyConditions("Brown", { "bestialNull" })`.

**Event instance — hudBlindfold:**

```lua
hudBlindfold = {
  canApplyManually = true,
  priority = 70,
  instanceSchema = { variant = "number" },
  hud = { blindfoldVariant = true },
}
```

**Hosted location — `StatMod:bloodPotency:1`** (Dupont by the Castle): present characters who already have a Blood Potency rating gain +1. A character with no Blood Potency rating does not gain a tracker. Leaving the district clears the id unless a sheet Condition owns it.

**Skill bonus — `StatMod:etiquette:2`:** `Mechanics.setManual(playerID, "StatMod:etiquette:2", true)` merges +2 into effective Etiquette via `EffectiveStats` / sheet dots without writing `stats.skills.etiquette.temp` directly. It stays until `Mechanics.clear`. `StatMod:politics:2` and `StatMod:awareness:-2` work the same way.

---

## 6. Roll policy layer

Location Aspect implementations and verification: [Location Aspect Conditions](Location%20Aspect%20Conditions.md).
Registry `roll.features` merges by boolean OR into the roll-policy snapshot. The
`locationConditions` handler groups their pool, dice, consequence and entry hooks.
Optional `statChangesFromStats(stats, mergedChanges)` computes stat deltas after earlier
conditions; Resolve halving uses it without changing permanent ratings.
Optional per-roll checkboxes use `showInRollOptions`, `requiresMechanic` and
`onlyRollType`; the resolver enforces their prerequisites as well as hiding unavailable controls.

Conditions may declare **`roll = { ... }`**. At `RC.initiateRoll`, `Mechanics.resolveRollPolicyForActive(playerID, active)` merges persisted conditions plus per-roll `active.rollMechanicOverlay` into **`active.rollPolicy`**. `RC.computeEffectiveRollState` seeds effective structural `rollOptions`; `RC` and handlers read the snapshot — never `CD.Defs` directly.

### Merge order (with ST roll options)

1. `RO.defaultsForRollType`
2. **Condition roll policy** (from registry via active `playerData.mechanics`)
3. ST modal overrides — **except** keys listed in `rollPolicy.locked`

### Policy schema (v1)

| Key | Type | Merge | Consumer |
| --- | --- | --- | --- |
| `bloodSurgeDiceMultiplier` | number | multiply (default 1) | `RC.activateBloodSurge` |
| `wpCanRerollHunger` | boolean | OR | `active.rollPolicy.wpCanRerollHunger` (WP reroll wave) |
| `wpRerollCountBonus` | number | sum | `ROLL_NUMBER_OF_REROLLS` |
| `countCriticalPairs` | boolean | last-wins by priority | `CLASSIFICATION_OPT_BUILDERS` |
| `bestialNull` | boolean | OR | classification builder |
| `takeHalfAllowed` | boolean | AND | seed / sanitize |
| `wpRerollScope` | enum | highest severity | `applyWpRerollWaveStart`, handlers |
| `handlers` | string[] | union | `RollConditionHandlers.run` |
| `locked` | table | union of field names | `RC.setRollOptions` guard |

**`wpRerollScope` values:**

- `selective` — default: cap N dice; hunger locked unless `wpCanRerollHunger`
- `all_optional` — unlock all eligible dice; player chooses
- `all_mandatory` — Tier 3: must reroll every die before confirm (handler-owned)

### Roll tiers

| Tier | Meaning | Author work |
| --- | --- | --- |
| **1** | Boolean/number policy keys | Registry `roll` table only |
| **2** | Algorithm variant (enum) | Registry + one branch in existing `RC` helper |
| **3** | Lifecycle change | Registry `handlers` + entry in `core/roll_condition_handlers.ttslua` |

### Hook inventory

| Hook | When | Policy use |
| --- | --- | --- |
| `onRollInitiated` | After `RO.seedActiveRoll` in `initiateRoll` | snapshot + apply |
| `onBloodSurgeActivate` | `RC.activateBloodSurge` | `bloodSurgeDiceMultiplier` |
| `onClassifyOpts` | `CLASSIFICATION_OPT_BUILDERS` | crits, bestial null |
| `onPostRollSettle` | `recalculate` → POST_ROLL | WP offer (future) |
| `onWillpowerSpent` | `RC.spendWillpower` | handlers + scope |
| `onWpRerollWaveStart` | `applyWpRerollWaveStart` | `wpRerollScope` |
| `onWpDieRandomized` | `RC.onWpRerollDieRandomized` | mandatory-all tracking |
| `onConfirmRoll` | `RC.confirmRoll` | gate confirm (Tier 3) |

### Roll examples

```lua
-- Tier 1: double Blood Surge bonus dice (automatic from stats)
doubleBloodSurge = {
  canApplyManually = false,
  priority = 20,
  derive = function(stats) ... end,
  roll = { bloodSurgeDiceMultiplier = 2 },
}

-- Tier 1: allow Hunger dice on WP reroll (hosted or manual)
allowHungerWpReroll = {
  canApplyManually = true,
  priority = 15,
  roll = { wpCanRerollHunger = true },
}

-- Tier 3: mandatory full reroll on WP spend (handler stub)
compulsionFullReroll = {
  canApplyManually = true,
  priority = 80,
  roll = {
    wpRerollScope = "all_mandatory",
    handlers = { "mandatoryFullWpReroll" },
    locked = { wpRerollScope = true },
  },
}
```

### Roll non-goals (v1)

- Pool-size modifiers at initiate (`poolBonus` — future)
- Mid-roll live policy refresh when conditions change
- Post-resolution consequence registry (keep `RC._applyRollConsequences` as-is)

---

## 7. Walkthrough — add a derived stat penalty

1. Add `myCondition` to `CD.Defs` with `canApplyManually = false`, `derive`, `statChanges`, optional `hud`/`lighting`.
2. Call `Mechanics.reconcileDerivedForPlayer(playerID)` from the stat mutation path that should trigger it.
3. No sheet/HUD/light code changes if using existing channels.
4. Test with `DEBUG.dumpConditions(seatColor)`.

---

## 8. Debug and test matrix

| Check | Command / action |
| --- | --- |
| Active ids + presentation | `DEBUG.dumpConditions("Brown")` |
| Effective stat getters | `DEBUG.dumpEffectiveStats("Brown")` |
| Roll policy on active roll | `DEBUG.dumpRollPolicy("Brown")` |
| Location condition | Apply Dupont by the Castle; a character with Blood Potency gains +1 from `StatMod:bloodPotency:1` |
| Roll Tier 1 | Blood Surge with multiplier condition; WP reroll hunger toggle |
| Locked policy | ST modal cannot override `rollPolicy.locked` fields |

---

## 9. Effective stats (read-time)

**Single facade:** [`lib/effective_stats.ttslua`](../../lib/effective_stats.ttslua) — one `Mechanics.resolveForPlayer` pass per `forPlayer` / `forSeat` call; typed getters by stat family.

```lua
local ES = require("lib.effective_stats")
local ctx = ES.forPlayer(playerID)  -- or ES.forSeat(color)

ctx.trackerMax("health")           -- damage overflow, remorse pool, derive thresholds
ctx.bloodPotencyDerived().bloodSurge
ctx.humanityLineLen()
ctx.dotRating("athletics")         -- future roll pool hooks (v1: not used for pool sizing)
ctx.scalar("hunger")               -- explicit no-merge scalars
ctx.rollPolicy()                   -- convenience; rolls still snapshot at initiateRoll
```

**Pure helper (no playerID):** `EffectiveStats.trackerMaxFromStats(stats, statChanges, trackerKey)` — shared with derive predicates via `PSC.trackerMaxFromStats`.

**Roll policy vs stats:** Stat-derived values use `EffectiveStats`. Roll knobs (`crits`, WP scope, surge multiplier) stay on **`active.rollPolicy`** snapshot at `initiateRoll`. Blood Surge may re-resolve policy at activation via `ctx.rollPolicy()` (intentional mid-PRE_ROLL exception).

### Anti-patterns

- Manual `base + temp` on health/willpower/humanity for outcomes (damage, remorse, derive, admin HUD).
- `S.getPlayerVal(..., "stats")` + ad-hoc condition math in game logic.
- `CD.trackerMaxFromStats` for outcome thresholds without merged `statChanges` (deprecated wrapper — base+temp only).
- `P.effectiveBloodPotencyWithConditions` (removed — use facade).

### Audit appendix — stat read access points

| Area | Module / function | Pattern | Verdict |
| --- | --- | --- | --- |
| Blood Surge dice | `RC.activateBloodSurge` | `ES.forSeat` → `bloodPotencyDerived` + `rollPolicy` | Facade |
| Remorse pool | `RC.initiateRoll` REMORSE | `ctx.trackerMax("humanity")` | Facade |
| Roll policy | `RC.initiateRoll` | `resolveRollPolicy` snapshot on `active` | Keep separate |
| Damage overflow | `P.applyDamageOrHeal` | `ctx.trackerMax(which)` | Facade |
| Derived conditions | `condition_defs` derive fns | `PSC.trackerMaxFromStats(stats, statChanges, …)` | Effective |
| Admin sidebar HUD | `UpdateUIDisplays` | `ctx.trackerMax` health/willpower | Facade |
| Sheets / decals | `GlobalCollectSheetImageUpdates`, `BPD` | `EffectiveStats` / `ctx.statChanges` | Facade |
| Attribute pool sizing | roll pool build | **Not consumed v1** | Documented non-goal |
| Hunger / XP | various | `ctx.scalar` / raw | No condition channel v1 |

### Raw stat read allowlist (grep gate)

Allowed without `EffectiveStats` (mutation, bootstrap, pure math):

- `lib/effective_stats.ttslua`, `lib/blood_potency_derived.ttslua` (BP rating + derived row lookup; object-safe split for CSHEET bundles), `lib/pc_sheet_collect.ttslua`
- `core/state.ttslua`, `lib/pc_bootstrap.ttslua` (bootstrap / persistence)
- `lib/condition_defs.ttslua` (registry only — derive receives pre-merged `statChanges`)
- Tests / `.tools/` gate scripts

New game-logic consumers needing condition-aware values **must** use `EffectiveStats.forPlayer`.

---

## 10. Related documents

- [PC Tracking & State Behavior](PC%20Tracking%20&%20State%20Behavior.md) — persisted shape, sheet math, API table
- [conditions-registry-pattern.md](../../docs/solutions/conditions-registry-pattern.md) — solutions digest
- [Custom Roll Mechanics](../Dice%20System/Custom%20Roll%20Mechanics.md) — roll FSM buckets A/B/C + §D roll policies
