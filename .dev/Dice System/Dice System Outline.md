# Dice System Reference

## Agent Routing

Read this when:
- changing dice/roll mechanics, result classification, roll state, or roll UI
- adding new roll kinds or modifying physical dice integration

Source of truth:
- `core/roll_controller.ttslua`
- `core/dice.ttslua`
- `core/roll_ui.ttslua`
- `lib/dice_kinds.ttslua`
- `objects/dice_bag.ttslua`

Verification:
- `npm run build`
- `.dev/E2E Playbooks/Dice-E2E.md`
- `.dev/Dice System/Custom Roll Mechanics.md` for roll policy and extension details

Status: broad dice architecture reference. Verify implementation details against code and the focused dice docs linked above.

---

## 1. VTM5E Dice Mechanics Reference

This section is the canonical rules reference for the system. Every design decision in later sections traces back to one of these rules.

### 1.1 The Dice Pool

- A roll uses a pool of **d10s** equal to an Attribute + Skill (or other combination).
- A number of dice equal to the character's current **Hunger** level are **Hunger Dice** (distinguished physically; typically red); the remainder are **Normal Dice**.
- If a character's Hunger exceeds the pool size, the entire pool is Hunger Dice.

### 1.2 Counting Successes

- Any die showing **6 or higher** = 1 success.
- **Critical Success** pairs: every pair of 10s in the pool (across both Normal and Hunger dice) grants **+2 bonus successes** on top of the 2 from the dice themselves. Each die showing 10 counts as a success AND contributes to pair formation. Three 10s = 1 pair (+2 bonus) + 1 unpaired 10 (+1 success) = 5 successes from 3 dice. Formula:
  - `pairs = floor(count_of_tens / 2)`
  - `base_successes = count of all dice >= 6`
  - `total_successes = base_successes + (pairs * 2)`

### 1.3 Result Classification (7 Classes)

The result class is determined by the combination of total successes, difficulty, and the specific faces shown on Hunger dice. Priority order for classification: Messy Critical > Critical Win > Win > Bestial Failure > Failure > Total Failure (> Total Bestial Failure as a sub-class of Bestial Failure).

| Result Class | Successes vs. Difficulty | Critical Pair? | Hunger Die Shows 10? | Hunger Die Shows 1? |
| ------------- | ----------------------- | --------------- | -------------------- | ------------------- |
| **Messy Critical** | `>= difficulty` | Yes | Yes (at least one) | — |
| **Critical Win** | `>= difficulty` | Yes | No | — |
| **Win** | `>= difficulty` | No | — | — |
| **Failure** | `< difficulty` (> 0) | — | — | No |
| **Bestial Failure** | `< difficulty` | — | — | Yes (at least one) |
| **Total Failure** | 0 | — | — | No |
| **Total Bestial Failure** | 0 | — | — | Yes (at least one) |

**Difficulty** is required to classify a result. Until difficulty is set, dice values are recorded but classification is deferred (see §4.3 for how this enables opposed-roll patterns without special-casing).

### 1.4 Rouse Checks

A Rouse Check is a single-die roll with no Hunger dice. Roll 1 Normal d10:

- **Success (6–10):** No consequence.
- **Failure (1–5):** Hunger increases by 1. If Hunger was already 5, the character must attempt a **Frenzy roll** (Composure + Resolve vs. difficulty set by ST, typically 2–4).

**Oblivion Rouse Check** (when risking Stains for an Oblivion power): Same as above, but on failure, the character also gains **1 Stain** in addition to the Hunger increase.

Multiple Rouse Checks (e.g., healing 3 Aggravated Health) are queued and resolved sequentially; each result is applied immediately before the next die is rolled.

### 1.5 Remorse Rolls

Used at end-of-session to resolve accumulated Stains.

- Pool = number of **empty** (unstained, unscarred) Humanity boxes = `10 - current_humanity - stains`. Minimum 1 die even if pool would be 0.
- **No Hunger dice.** No critical pairs apply (pairs of 10s are still counted as successes, but have no narrative significance).
- **Any success:** Humanity is preserved; all Stains clear.
- **All failures:** Humanity permanently decreases by 1; all Stains clear.
- Available only when `currentPhase == "end"`.

### 1.6 Willpower Rerolls

Once per roll (during `POST_ROLL` phase, before result is confirmed):

- Player suffers **1 Superficial Willpower damage**.
- Player may choose up to **3 dice** from their pool to reroll (**hover** the die on the tray, press **R** — not left-click).
- The system records that a reroll occurred; second die readings replace only the rerolled dice.
- Willpower rerolls are **not** available for Rouse Checks or Remorse rolls.
- Custom chronicle rules may expand or restrict this (tracked in `rollData.active.willpower`).

### 1.7 "Take Half" (Automatic Success)

- Before rolling (in `PRE_ROLL` phase), a player may opt to take automatic successes equal to **half the non-Rouse pool size** (rounded down) instead of rolling.
- **ST difficulty is optional.** When unset, Take Half classifies vs implicit difficulty **1**; margin is omitted (same as physical rolls).
- Not available for Rouse Checks, Remorse rolls, Frenzy rolls, or Humanity rolls.
- Result class: **Win** / **Failure** / **Total failure** vs effective difficulty (never Critical or Messy Critical — synthetic normal dice only).
- Broadcast shows full-pool synthetic normal faces: half with one success (ankh), remainder blank.
- **Take Half + Rouse:** leftover Rouse / Oblivion-Rouse dice unlock and auto-toss after a short delay (same timing as right-click Roll). They do not wait for a manual throw (TOR-487). When Rouse settles and the only remaining action is Confirm, the roll auto-broadcasts (TOR-328 / TOR-306).
- **Idle Rouse / Oblivion-Rouse bag right-click:** with no live roll of another kind, right-click starts a 1-die dedicated check, Opens it (skip Storyteller approval), and auto-tosses (TOR-490, TOR-491). Several seats may do this at once when **every** live player roll is also that shortcut (TOR-493). Hunger 5 still blocks Oblivion-Rouse. The same seat cannot start a second auto-Rouse while one is still going. Live-roll right-click still removes a die of that kind.

### 1.8 Extended Rolls *(Phase 3)*

A series of rolls toward a cumulative success target:

- Defined by `targetSuccesses` (total needed) and `maxRolls` (maximum attempts).
- Each individual roll produces a sub-result; successes accumulate.
- A Bestial Failure or Total Bestial Failure on any sub-roll may have catastrophic consequences (per ST ruling).
- When `accumulatedSuccesses >= targetSuccesses`, the extended roll is resolved as a success.
- If `maxRolls` is exhausted before the target is reached, the extended roll fails.

### 1.9 Teamwork Rolls *(Phase 3)*

Multiple characters contribute to a single roll:

- One character is the **primary actor**; others are **contributors**.
- Each contributor rolls their own relevant pool. For every contributor who achieves at least **1 success**, their total successes are added to the primary actor's pool (as bonus dice or successes, per ST ruling).
- The primary actor then rolls their own pool with the accumulated bonus.
- A Bestial Failure or Total Bestial Failure by the primary actor overrides any contributor successes.

### 1.10 Opposed Rolls *(Phase 3 / Enabled by Difficulty Decoupling)*

Two characters roll against each other:

- Both parties roll their relevant pools independently.
- The party with more total successes wins. Ties typically go to the attacker or active party (ST ruling).
- **Implementation:** The Storyteller sets the difficulty for one roll equal to the result of the opposing roll (post-hoc difficulty assignment; see §4.3). This requires no dedicated code path.

---

## 2. Architecture Overview

### 2.1 Module Structure

Three new Lua modules are introduced, following the project's standard pattern:

```text
core/dice.ttslua           -- Pure VTM5E math engine (no TTS dependencies)
core/roll_controller.ttslua -- Baton-passing state machine and flow control
core/roll_ui.ttslua        -- Translates roll state into TTS XML UI updates
```

Supporting changes:

- `lib/constants.ttslua` — new enumerations (RollType, RollPhase, BatonHolder, ResultClass)
- `core/state.ttslua` — `rollData` default in `getDefaultPlayerHUD()`
- `lib/guids.ttslua` — dice bag GUIDs + helper functions
- `core/global_script.ttslua` — `onObjectRandomize` hook + module requires
- `ui/shared/roll_panels.xml` — new XML panels (new file, included from `ui/Global.xml`)
- `ui/storyteller/panel_storyteller_toolbar.xml` — ST Roll Dashboard section

### 2.2 Dependency Graph

```text
core/global_script
    ├── core/roll_controller   (requires core/dice, core/state, lib/constants, lib/guids)
    ├── core/roll_ui           (requires core/roll_controller, lib/constants)
    └── onObjectRandomize hook → core/roll_controller.onDieRandomized()
```

`core/dice` has **zero** TTS dependencies and can be unit-tested in isolation via the TTS console or external test harness.

### 2.3 Inactive Prior Paths

The following are retired by this system. Their physical dice bag objects in TTS are preserved as props but their Lua scripts are no longer called:

- `lib/dice-roller.ttslua` — replaced by `core/dice.ttslua` + `core/roll_controller.ttslua`
- MrStump click-roller logic in bundled `DICEBAG_NORMAL_*` and `DICEBAG_HUNGER_*` object scripts
- `ui/shared/hud_shared.xml` `diceResultsPanel` — replaced by the richer panels in `ui/shared/roll_panels.xml`

---

## 3. Constants Additions (`lib/constants.ttslua`)

Add the following blocks after the existing `C.DICE_SUCCESS_THRESHOLD` / `C.DICE_CRITICAL_SUCCESS_VALUE` lines:

```lua
-- ============================================================================
-- DICE SYSTEM ENUMERATIONS
-- ============================================================================

--- Roll types. Determines pool construction rules and available options.
-- STANDARD / DISCIPLINE: Normal pool with Hunger dice.
-- ROUSE / ROUSE_OBLIVION: Single Normal die, no Hunger dice.
-- REMORSE: No Hunger dice; pool = empty Humanity boxes (min 1).
-- WILLPOWER_ROLL / HUMANITY_ROLL / FRENZY: Normal pool, no Hunger dice.
C.RollType = {
    STANDARD        = "standard",
    DISCIPLINE      = "discipline",
    ROUSE           = "rouse",
    ROUSE_OBLIVION  = "rouseOblivion",
    REMORSE         = "remorse",
    WILLPOWER_ROLL  = "willpowerRoll",
    HUMANITY_ROLL   = "humanityRoll",
    FRENZY          = "frenzy",
}

--- Roll phases. Each roll progresses through these states in order.
-- SETUP:     Roll initiated; ST is being asked to set parameters.
-- PRE_ROLL:  Parameters confirmed; player may Take Half or proceed to roll.
-- ROLLING:   Dice out; system is waiting for all dice to settle.
-- POST_ROLL: Dice read; Willpower reroll is available; waiting for confirmation.
-- RESOLVED:  Final result calculated and broadcast to all players.
C.RollPhase = {
    SETUP       = "setup",
    PRE_ROLL    = "preRoll",
    ROLLING     = "rolling",
    POST_ROLL   = "postRoll",
    RESOLVED    = "resolved",
}

--- Who currently holds the "baton" (i.e. whose action is required to advance the roll).
C.BatonHolder = {
    PLAYER      = "player",
    STORYTELLER = "storyteller",
    AUTO        = "auto",   -- System advances automatically (no human input required)
}

--- Result classification for a completed roll.
-- See §1.3 of Dice System Outline for classification rules.
C.ResultClass = {
    MESSY_CRITICAL          = "messyCritical",
    CRITICAL_WIN            = "criticalWin",
    WIN                     = "win",
    FAILURE                 = "failure",
    BESTIAL_FAILURE         = "bestialFailure",
    TOTAL_FAILURE           = "totalFailure",
    TOTAL_BESTIAL_FAILURE   = "totalBestialFailure",
}

--- Human-readable labels for result classes (used in chat broadcast and UI).
C.ResultClassLabel = {
    messyCritical           = "MESSY CRITICAL",
    criticalWin             = "CRITICAL WIN",
    win                     = "WIN",
    failure                 = "FAILURE",
    bestialFailure          = "BESTIAL FAILURE",
    totalFailure            = "TOTAL FAILURE",
    totalBestialFailure     = "TOTAL BESTIAL FAILURE",
}

--- Roll types that do not use Hunger dice.
C.RollTypesWithoutHunger = {
    [C.RollType.ROUSE]          = true,
    [C.RollType.ROUSE_OBLIVION] = true,
    [C.RollType.REMORSE]        = true,
    [C.RollType.WILLPOWER_ROLL] = true,
    [C.RollType.HUMANITY_ROLL]  = true,
    [C.RollType.FRENZY]         = true,
}

--- Roll types for which Take Half is not available.
C.RollTypesNoTakeHalf = {
    [C.RollType.ROUSE]          = true,
    [C.RollType.ROUSE_OBLIVION] = true,
    [C.RollType.REMORSE]        = true,
    [C.RollType.FRENZY]         = true,
}

--- Roll types for which Willpower reroll is not available.
C.RollTypesNoWillpower = {
    [C.RollType.ROUSE]          = true,
    [C.RollType.ROUSE_OBLIVION] = true,
    [C.RollType.REMORSE]        = true,
}

--- Debounce window (seconds) to wait after the last die randomizes before reading values.
C.DICE_SETTLE_DEBOUNCE_SECONDS = 3

--- Display label strings for roll types (for UI panels and chat).
C.RollTypeLabel = {
    standard        = "Standard Roll",
    discipline      = "Discipline Roll",
    rouse           = "Rouse Check",
    rouseOblivion   = "Rouse Check (Oblivion)",
    remorse         = "Remorse Roll",
    willpowerRoll   = "Willpower Roll",
    humanityRoll    = "Humanity Roll",
    frenzy          = "Frenzy Roll",
}
```

---

## 4. State Model (`core/state.ttslua`)

### 4.1 `playerData.rollData` Shape

Add to `getDefaultPlayerHUD()` (appended to the returned table):

```lua
rollData = {
    -- The currently active roll for this player. nil when no roll is in progress.
    active = nil,
    -- Sequential queue of roll configs (e.g., 3 Rouse Checks for aggravated healing).
    -- Each entry is a RollConfig table (same shape as the fields used to call initiateRoll).
    queue = {},
    -- Rolling history: last N resolved roll results (for display/debug).
    history = {},
}
```

### 4.2 `active` Roll Record Shape

The `active` field is `nil` or a table with this shape:

```lua
active = {
    -- Unique identifier for this roll (timestamp string).
    id = string,

    -- Roll type (C.RollType value).
    rollType = string,

    -- Current phase (C.RollPhase value).
    phase = string,

    -- Who holds the baton (C.BatonHolder value).
    batonHolder = string,

    -- Optional human-readable label set by ST or player (e.g. "Stealth vs Security Guard").
    label = string | nil,

    -- Dice pool composition as set when the roll was initiated.
    -- For Rouse: normal=1, hunger=0.
    -- For Remorse: normal = max(1, emptyHumanityBoxes), hunger=0.
    pool = {
        normal = number,    -- Number of normal dice
        hunger = number,    -- Number of hunger dice (0 for no-hunger roll types)
    },

    -- Difficulty. nil until ST sets it. Classification deferred until set.
    difficulty = number | nil,

    -- Whether the player chose Take Half instead of rolling.
    tookHalf = boolean,

    -- Dice values as read from physical objects after rolling.
    -- nil until dice settle (ROLLING → POST_ROLL transition).
    dice = {
        normal = {number},  -- Array of face values for normal dice
        hunger = {number},  -- Array of face values for hunger dice
    } | nil,

    -- Computed result. nil until dice values are available AND difficulty is set.
    result = {
        successes     = number,
        pairs         = number,
        bonusSuccesses = number,
        resultClass   = string,     -- C.ResultClass value
        margin        = number,     -- successes - difficulty (can be negative)
        hasTens       = boolean,    -- any die (normal or hunger) shows 10
        hungerTens    = boolean,    -- any hunger die shows 10
        hungerOnes    = boolean,    -- any hunger die shows 1
    } | nil,

    -- Willpower reroll slot. One reroll permitted per roll (subject to roll type restrictions).
    willpower = {
        available = boolean,    -- Whether a Willpower reroll is still permitted
        spent     = boolean,    -- Whether Willpower was spent this roll
        -- Indices (1-based) into dice.normal/hunger arrays for rerolled dice.
        -- nil until a reroll is committed.
        rerolledNormal = {number} | nil,
        rerolledHunger = {number} | nil,
    },

    -- Extended roll sub-record. nil unless this is an extended roll (Phase 3).
    extended = {
        targetSuccesses      = number,
        maxRolls             = number,
        rollCount            = number,
        accumulatedSuccesses = number,
        subResults           = {result...},
    } | nil,

    -- Teamwork sub-record. nil unless this is a teamwork roll (Phase 3).
    teamwork = {
        primaryColor       = string,
        contributorColors  = {string},
        contributorResults = { [color] = result },
    } | nil,

    -- Opposed sub-record. nil unless this is an opposed roll (Phase 3 / post-hoc difficulty).
    -- The ST sets active.difficulty = opponentSuccesses after the opponent's roll resolves.
    opposed = {
        opponentColor     = string | nil,
        opponentSuccesses = number | nil,
    } | nil,
}
```

### 4.3 Key Design Principle: Difficulty Decoupling

`active.difficulty` is **not** required when a roll is initiated. This is deliberate:

- **Pre-roll difficulty:** ST sets `difficulty` during `SETUP` or `PRE_ROLL`. Margin is shown once it is set.
- **Player-started Standard:** the roll opens at `PRE_ROLL` with the player holding the baton and `difficulty` still nil. The player builds the pool (Blood Surge, Rouse) and can throw the dice immediately. Take Half stays grey until a difficulty is declared (Blood Surge still hides it). Confirm and the table announcement stay off until then. When the difficulty arrives, dice already down are scored at once. The announcement fires immediately if Confirm is the only action left; a Willpower reroll or a Hunger/Stain choice still waits for the player.
- **Storyteller-started Standard:** still waits in `SETUP` until the dashboard difficulty opens it (`RC.openRoll`).
- **Post-roll difficulty:** ST sets `difficulty` after dice settle, during `POST_ROLL` (opposed rolls, hidden difficulty, corrections).
- **No ST difficulty:** **Werewolf** still classifies with implicit difficulty **1** and can confirm; margin is omitted. **Standard** no longer confirms or announces on that implicit result. **Simple Check / Rouse / Oblivion Rouse** auto-set `difficulty = 1` at initiate. **Remorse** auto-sets `difficulty = 0` (dashboard; implicit **1** for classification).
- `RC.recalculate` / classification helpers apply effective difficulty without writing implicit `1` into `active.difficulty`.

### 4.4 Roll physical prep (drawer + bags + auto-spawn)

`GlobalResolveRollPhysicalPrep({ color })` runs these together (spawn deferred one frame):

1. `DBV.reconcileForPlayer` — hunger/rouse/obliv bag visibility (Hunger 5 hides Oblivion-Rouse; `hudFrenzy` hides Rouse and Oblivion-Rouse — TOR-505)
2. `DiceDrawer.openForRoll` — PC dice tray
3. `GlobalSpawnActivePoolDiceForActive` — staged dice to match `active.pool`

**When it runs:**

| Initiator | SETUP skipped? | Prep at |
| --- | --- | --- |
| Player, Standard | Yes (difficulty still unset; Take Half and the announcement wait) | `initiateRoll` (PRE_ROLL entry) |
| Player, other types that use SETUP | No | `initiateRoll` (SETUP entry) |
| Storyteller | No | `openRoll` (PRE_ROLL entry) |
| Either | Yes (Remorse, Rouse, Oblivion Rouse — auto difficulty) | `initiateRoll` |

`RC.shouldSkipSetupForRollType` covers **Remorse** (locked pool + difficulty) and **Rouse / Oblivion Rouse** (difficulty 1, nothing for the ST to set; the player can still add or remove rouse dice at the bag before Roll — TOR-674). A player-started **Standard** roll also opens at `PRE_ROLL` (`playerOwnsStandardRoll`); the Storyteller's difficulty is not an approval step. Dedicated Rouse results use the same short broadcast hold as idle-bag quick Rouse. Simple Check and Frenzy keep SETUP so pool/difficulty can still be adjusted before ST opens the roll.

Entry points: `RC.initiateRoll` (`shouldResolvePhysicalPrepAtInitiate`), `RC.openRoll`, `RC.changeRollType` (when prep due).

---

## 5. GUID Additions (`lib/guids.ttslua`)

Add the following to `G.GUIDS` (sourced from `.dev/tts-color-object-tags-by-seat.md`):

```lua
-- Dice bags (one per seat color; each bag spawns d10 objects when rolled)
DICEBAG_HUNGER_BROWN   = "2cb469",
DICEBAG_HUNGER_ORANGE  = "846db1",
DICEBAG_HUNGER_RED     = "6d1c15",
DICEBAG_HUNGER_PINK    = "90f17d",
DICEBAG_HUNGER_PURPLE  = "496dd5",

DICEBAG_NORMAL_BROWN   = "b5b3bd",
DICEBAG_NORMAL_ORANGE  = "a0766e",
DICEBAG_NORMAL_RED     = "a3ae6c",
DICEBAG_NORMAL_PINK    = "4637da",
DICEBAG_NORMAL_PURPLE  = "03cb81",
```

Add the following helper functions:

```lua
--- Gets the GUID for a player's Normal dice bag.
-- @param color string Player color (Brown/Orange/Red/Pink/Purple)
-- @return string|nil
function G.GetDiceNormalGUID(color)
    if color == nil then return nil end
    return G.GUIDS["DICEBAG_NORMAL_" .. string.upper(color)]
end

--- Gets the GUID for a player's Hunger dice bag.
-- @param color string Player color (Brown/Orange/Red/Pink/Purple)
-- @return string|nil
function G.GetDiceHungerGUID(color)
    if color == nil then return nil end
    return G.GUIDS["DICEBAG_HUNGER_" .. string.upper(color)]
end

--- Returns the player color and die type ("normal"|"hunger") for a given object GUID,
--- or nil if the object is not a recognized dice bag.
-- @param guid string Object GUID
-- @return string|nil color, string|nil dieType
function G.GetDiceOwner(guid)
    if guid == nil then return nil, nil end
    for _, color in ipairs({"Brown", "Orange", "Red", "Pink", "Purple"}) do
        if G.GUIDS["DICEBAG_NORMAL_" .. string.upper(color)] == guid then
            return color, "normal"
        end
        if G.GUIDS["DICEBAG_HUNGER_" .. string.upper(color)] == guid then
            return color, "hunger"
        end
    end
    return nil, nil
end
```

---

## 6. Module: `core/dice.ttslua`

Pure math engine. No `require` for TTS modules; only `lib.constants` and `lib.util`.

### 6.1 Exported Functions

```lua
--- Count the number of pairs of 10s in a set of dice values.
-- @param values table Array of die face values
-- @return number
function Dice.countPairs(values) end

--- Count base successes (dice >= C.DICE_SUCCESS_THRESHOLD) in a set of values.
-- @param values table Array of die face values
-- @return number
function Dice.countBasicSuccesses(values) end

--- Check if any value in the array equals the target.
-- @param values table Array of die face values
-- @param target number
-- @return boolean
function Dice.anyEquals(values, target) end

--- Compute total successes for a pool (normal + hunger dice combined).
-- Accounts for critical pair bonuses.
-- @param normalDice table Array of normal die values
-- @param hungerDice table Array of hunger die values
-- @return number totalSuccesses, number pairs, number bonusSuccesses
function Dice.computeSuccesses(normalDice, hungerDice) end

--- Classify a completed roll result.
-- Returns nil if difficulty is nil (classification deferred).
-- @param normalDice table Array of normal die values
-- @param hungerDice table Array of hunger die values (empty table for no-hunger rolls)
-- @param difficulty number|nil
-- @return table|nil  { successes, pairs, bonusSuccesses, resultClass, margin,
--                      hasTens, hungerTens, hungerOnes }
function Dice.classifyRoll(normalDice, hungerDice, difficulty) end

--- Calculate the Remorse roll pool size for a character.
-- Pool = max(1, 10 - currentHumanity - stains)
-- @param currentHumanity number
-- @param stains number
-- @return number
function Dice.remorsePool(currentHumanity, stains) end

--- Calculate the Take Half value for a pool.
-- @param poolSize number  Total dice in pool (normal + hunger)
-- @return number  Floor of poolSize / 2
function Dice.takeHalf(poolSize) end

--- Format a set of dice values as a display string.
-- Normal dice values are shown plainly; hunger dice values are shown in brackets.
-- Example: "3 7 [10] 4 [1]"
-- @param normalDice table
-- @param hungerDice table
-- @return string
function Dice.formatDiceDisplay(normalDice, hungerDice) end
```

### 6.2 Classification Algorithm (Pseudocode)

```pseudocode
function classifyRoll(normalDice, hungerDice, difficulty):
    if difficulty == nil: return nil

    totalNormal = concat(normalDice, hungerDice)
    pairs = floor(count_of(totalNormal, equals 10) / 2)
    base  = count_of(totalNormal, >= 6)
    total = base + pairs * 2

    hasTens     = any(totalNormal, == 10)
    hungerTens  = any(hungerDice,  == 10)
    hungerOnes  = any(hungerDice,  == 1)
    margin      = total - difficulty

    if total >= difficulty:
        if pairs > 0 and hungerTens:  return MESSY_CRITICAL
        if pairs > 0:                 return CRITICAL_WIN
        return WIN
    else:
        if total == 0 and hungerOnes: return TOTAL_BESTIAL_FAILURE
        if hungerOnes:                return BESTIAL_FAILURE
        if total == 0:                return TOTAL_FAILURE
        return FAILURE
```

---

## 7. Module: `core/roll_controller.ttslua`

The baton-passing state machine. Requires: `core.dice`, `core.state`, `lib.constants`, `lib.guids`, `lib.util`.

### 7.1 Public API

```lua
--- Initiate a new roll for a player. Sets phase = SETUP, baton = STORYTELLER.
-- @param color string Player seat color
-- @param config table { rollType, label?, pool?, difficulty? }
--   pool is optional; defaults are:
--     ROUSE/ROUSE_OBLIVION: { normal=1, hunger=0 }
--     REMORSE: { normal=Dice.remorsePool(...), hunger=0 }
--     Others: { normal=0, hunger=0 } (ST or player sets pool in SETUP)
-- @return boolean success
function RC.initiateRoll(color, config) end

--- ST sets (or revises) the difficulty for a player's active roll.
-- Triggers result classification if dice values are already present.
-- Callable in any phase except RESOLVED.
-- @param color string Player seat color
-- @param difficulty number
-- @return boolean success
function RC.setDifficulty(color, difficulty) end

--- ST or player sets the pool size for an active roll in SETUP phase.
-- @param color string  Player seat color
-- @param normal number
-- @param hunger number
-- @return boolean success
function RC.setPool(color, normal, hunger) end

--- Advances the roll from SETUP to PRE_ROLL (ST "opens" the roll for the player).
-- Baton passes to PLAYER.
-- @param color string
-- @return boolean success
function RC.openRoll(color) end

--- Player opts to Take Half instead of rolling.
-- Requires: phase == PRE_ROLL, difficulty set, roll type supports take-half.
-- Records tookHalf = true, computes successes = takeHalf(pool), classifies result.
-- Advances to POST_ROLL.
-- @param color string
-- @return boolean success
function RC.takeHalf(color) end

--- Called when a die settles for a player's active roll.
-- Accumulates the die value and resets the debounce timer.
-- @param color string  Player seat color
-- @param dieType string  "normal" or "hunger"
-- @param value number  Face value of the settled die
function RC.onDieRandomized(color, dieType, value) end

--- Called by the debounce timer when all dice appear to have settled.
-- Reads accumulated values, computes result (if difficulty set), advances to POST_ROLL.
-- @param color string
function RC.onDiceSettled(color) end

--- Player spends Willpower to reroll up to 3 dice.
-- Requires: phase == POST_ROLL, willpower.available == true.
-- Marks willpower.spent = true, re-enters ROLLING phase for a targeted reroll.
-- Suffers 1 Superficial Willpower damage via state.
-- @param color string
-- @return boolean success
function RC.spendWillpower(color) end

--- Player or ST confirms the roll result (no more changes).
-- Advances phase to RESOLVED. Broadcasts result. Clears active roll.
-- Processes next entry in queue, if any.
-- @param color string
-- @return boolean success
function RC.confirmRoll(color) end

--- ST overrides the result class of an active roll (error correction / narrative adjustment).
-- @param color string
-- @param resultClass string  C.ResultClass value
-- @return boolean success
function RC.overrideResult(color, resultClass) end

--- Cancel the active roll without resolving it.
-- Also cancels any pending queue.
-- @param color string
-- @return boolean success
function RC.cancelRoll(color) end

--- Queue a RollConfig for sequential execution after the current active roll resolves.
-- Used for multi-rouse chains (e.g., aggravated healing = 3 Rouse Checks).
-- @param color string
-- @param config table  Same shape as config in initiateRoll()
function RC.queueRoll(color, config) end

--- Broadcast the resolved result to all players via chat and result panel.
-- Called automatically by confirmRoll().
-- @param color string
-- @param result table  active.result snapshot
-- @param label string|nil
function RC.broadcastResult(color, result, label) end

--- Re-classifies the active roll's result if both dice and difficulty are present.
-- No-ops if either is missing. Called internally by setDifficulty and onDiceSettled.
-- @param color string
function RC.tryClassifyResult(color) end
```

### 7.2 Internal Die Accumulation

To handle physical dice rolling (multiple dice settling over time), the controller uses an internal accumulation table and a debounce coroutine:

```lua
-- Internal accumulator (not persisted to state; transient during ROLLING phase)
-- RC._pendingDice[color] = { normal = {values...}, hunger = {values...} }
-- RC._debounceTimer[color] = coroutine handle (reset on each new die event)
```

When `RC.onDieRandomized(color, dieType, value)` is called:

1. Append `value` to `RC._pendingDice[color][dieType]`.
2. Cancel existing `RC._debounceTimer[color]` if present.
3. Start new `C.DICE_SETTLE_DEBOUNCE_SECONDS`-second timer that calls `RC.onDiceSettled(color)`.

When `RC.onDiceSettled(color)` fires:

1. Copy `RC._pendingDice[color]` into `active.dice`.
2. Clear `RC._pendingDice[color]`.
3. Call `RC.tryClassifyResult(color)`.
4. Advance phase to `POST_ROLL`.
5. Set `willpower.available = true` if roll type permits it.
6. Call `RC_UI.refreshPlayerRollPanel(color)` and `RC_UI.refreshSTDashboard()`.

### 7.3 Phase Transition Table

| From Phase | Trigger | To Phase | Baton Moves To |
| ------------- | ----------------------- | --------------- | -------------------- |
| `SETUP` | `RC.openRoll(color)` | `PRE_ROLL` | PLAYER |
| `PRE_ROLL` | `RC.takeHalf(color)` | `POST_ROLL` | PLAYER |
| `PRE_ROLL` | Player clicks "Roll" in UI | `ROLLING` | AUTO |
| `ROLLING` | All dice settled (debounce) | `POST_ROLL` | PLAYER |
| `POST_ROLL` | `RC.spendWillpower(color)` | `ROLLING` (reroll) | AUTO |
| `POST_ROLL` | `RC.confirmRoll(color)` | `RESOLVED` | AUTO |
| `RESOLVED` | — | — (roll cleared) | — |
| Any | `RC.cancelRoll(color)` | — (roll cleared) | — |

ST may call `RC.setDifficulty` or `RC.overrideResult` at any phase except `RESOLVED`.

---

## 8. Module: `core/roll_ui.ttslua`

Translates roll state into TTS XML UI updates. Requires: `core.roll_controller`, `lib.constants`, `lib.util`.

### 8.1 Public API

```lua
--- Refresh the ST Roll Dashboard to show all active player rolls.
function RUI.refreshSTDashboard() end

--- Refresh a specific player's roll panel to match their current rollData.active state.
-- @param color string
function RUI.refreshPlayerRollPanel(color) end

--- Show the Roll Result Broadcast Panel with the resolved result (visible to all).
-- Rapid confirms enqueue FIFO (TOR-492): each item holds 6s, then a 1s fade gap, then the next.
-- @param color string  Roller's color
-- @param result table  Resolved result record
-- @param label string|nil
function RUI.showResultBroadcast(color, result, label) end

--- Hide the Roll Result Broadcast Panel now and drop any queued items.
function RUI.hideResultBroadcast() end

--- Update the result broadcast panel from the last entry in a player's history.
-- Used when loading a saved game to restore the last visible result.
-- @param color string
function RUI.restoreLastResult(color) end
```

**Storyteller rolls are started from the dashboard.** The in-game Storyteller roll panels and the debug toggle are gone. `RUI.isStRollUiEnabled()` stays false, so the old Storyteller panel refresh does nothing. Player seat panels are unchanged. TTS keeps the roll that just finished. The dashboard keeps the longer roll log (`data/roll-chronicle.json`) and the automation flags, and writes those flags into the live copy TTS reads when a player confirms.

### 8.2 UI Element ID Conventions

All roll-related UI element IDs follow a consistent naming pattern:

| Element | ID Pattern | Notes |
| ------------- | ----------------------- | --------------- |
| ST Roll Dashboard panel | `rollDash_ST` | Visibility: `"Black\|Host"`; body from generated `ui/shared/roll_dash_generated.xml` |
| ST row for player color | `rollDash_row_<Color>` | One per `C.PlayerColors`; template `ui/.templates/roll/partials/dash_row_pc.xml` |
| ST drawer slot row | `rollDash_stRow_<1-3>` | Live ST roll summary + CLEAR; template `dash_slot_row.xml` |
| ST dashboard difficulty strip | `gridStrip_rollDash<Color>_difficulty` | Grid strip (0–10); SETUP click sets difficulty and opens roll (`RC.openRoll`) |
| ST open/confirm button | `rollDash_btn_<Color>` | Removed from dashboard; confirm/cancel live on player roll panel |
| Player Roll Panel (PC) | `rollControl_root_<Color>` | Generated: `ui/player/panel_roll_controls.xml` from `ui/.templates/panel_roll_controls.xml`; visibility `"<Color>"` |
| ST live roll panel | `rollPanelST` | In `ui/storyteller/panel_storyteller_roll_controls.xml`; fallback only (see below) |
| Player roll type | `rollControl_rollType_<Color>` | Title-case `C.RollTypeLabel` |
| Player instructions | `rollControl_rollInstructions_<Color>` | Phase guidance (title case) |
| Player pool dots | `rollControl_*Dice_<Color>` | Colored ◆ per kind; see template comments |
| Player difficulty | `rollControl_difficulty_<Color>` | Numeric; `rollControl_difficultyDisplay_<Color>` gates visibility |
| Player die images | `rollControl_rouseDie_*`, `rollControl_die_*`, etc. | Partitioned strips per template |
| Player result | `rollControl_resultDisplay_<Color>` | ALL CAPS + class color |
| Player "Roll" button | `rollControl_btnRoll_<Color>` | `PRE_ROLL` only |
| Player "Take Half" button | `rollControl_btnHalf_<Color>` | `PRE_ROLL` when eligible |
| Player "Spend WP" button | `rollControl_btnWP_<Color>` | `POST_ROLL` when available |
| Player "Confirm" button | `rollControl_btnConfirm_<Color>` | `POST_ROLL` when no pending Obliv/Brutal choice; interactable only while `batonHolder` is `PLAYER` (greyed when ST confirms) |
| Result Broadcast Panel | `rollRes_panel` | Shared; fullscreen; fade in/out via `UI.show`/`UI.hide`; `ui/shared/panel_roll_results.xml` |
| Broadcast roll type | `rollRes_rollType` | `C.RollTypeLabel` |
| Broadcast roll intro | `rollRes_rollIntro` | `"{charName} rolls …"` |
| Broadcast figure | `rollRes_screen_content_figure` | CustomUIAssets key (`charKey` or NPC `name`) |
| Broadcast rouse panels | `rollRes_rousePanel_1/2`, `rollRes_rouseDie_{n}_{slot}`, `rollRes_rouseText_{n}` | Up to two rouse strips; labels `ROUSED`, `ROUSED & STAINED`, `STAINED` |
| Broadcast standard dice | `rollRes_die_1..15` | Normal/hunger/werewolf/rage only |
| Broadcast successes | `rollRes_successes`, `rollRes_successesPhrase` | Omitted for Rouse / Remorse / Simple Check |
| Broadcast difficulty | `rollRes_difficultyDisplay`, `rollRes_difficulty` | Hidden when no difficulty was set |
| Broadcast result | `rollRes_resultDisplay` | ALL CAPS headline + signed margin; class via `rollRes_result_*` |

**ST dashboard difficulty (grid strip):** `gridStrip_rollDash<Color>_difficulty` cells use the generic grid-strip HUD handlers. Registry context **`rollDash<Color>`** (one per `C.PlayerColors`, registered in `core/roll_ui.ttslua`): kind `difficulty` (0–10). On commit: `RC.setDifficulty`; when the roll is still in **SETUP**, also `RC.openRoll` (replaces the former Open button). Refresh: `RUI.refreshDashDifficultyStrip(color, active)` from `RUI.refreshSTDashboard()`.

**Legacy InputField contract:** If `rollDash_difficulty_<Color>` InputFields are reintroduced, use **`onValueChanged="HUD_rollSetDifficulty"`** and read difficulty from the callback **`value`** argument only ([Input Elements — InputField](https://api.tabletopsimulator.com/ui/inputelements/)). Project-wide guidance: [`.dev/SOLVING ISSUES & DEBUGGING.md`](../SOLVING%20ISSUES%20%26%20DEBUGGING.md) (*Global UI `InputField` — typed text*).

---

## 9. Physical Dice Integration (`core/global_script.ttslua`)

### 9.0 Dice Drawer Lighting Hooks

- Opening a player's dice drawer now applies `ROLLING` to any `isPlayerLight` entries in `L.LIGHTMODES` that define a `ROLLING` mode for that seat color.
- Closing the drawer now clears `playerData[playerID].lighting.isRolling` and re-runs player light reconciliation against state-derived priorities (`ROLLING` > `DARK/OFF` > `HUNGRY` > `STANDARD`).
- Hunger writes (`S.setPlayerVal(color, "hunger", value)`) trigger explicit `Sync.player(color)` reconciliation; there is no `modeRestore` stack.
- On load (`L.InitLights` and deferred pass), hunger-based lighting is re-synced so players at Hunger 4/5 are immediately shown in `HUNGRY` mode without forcing lights on when the base mode is `OFF`.
- `Global.onLoad` performs a delayed overlays-only refresh (`UpdateUIDisplays({ overlays = true })`) so hunger smoke objects that spawn a little late still reconcile correctly to Hunger 4/5.
- Load orchestration now runs additional deferred retries for both lighting and overlays so late-spawned lights/smoke still converge without requiring a manual hunger change.

### 9.1 `onObjectRandomize` Hook

TTS fires `onObjectRandomize(obj, playerColor)` when any object is randomized by a player (including dice). The hook determines whether the object is a player's die, which player it belongs to, and whether that player has an active roll in `ROLLING` phase.

```lua
function onObjectRandomize(obj, playerColor)
    -- Identify whether the randomized object is a die spawned from a player's dice bag.
    -- Use G.GetDiceOwner() to check the object's container parent GUID.
    -- If the die belongs to a player in ROLLING phase, forward to RC.onDieRandomized().
end
```

**Die Attribution:** When TTS spawns dice from a bag (player shakes bag), each die object's
`obj.getGMNotes()` or container parent can be checked. The recommended approach:

- Use `obj.getVar("diceOwnerColor")` if set by the bag's onLoad script.
- Fall back to zone-based attribution: use `getObjectsInZone()` on the player's seating area.
- Simplest reliable approach: check if the object's name matches `"DICEBAG_NORMAL_<COLOR>"` or `"DICEBAG_HUNGER_<COLOR>"` pattern (set by the bag spawn script).

### 9.2 Module Requires

Add to the require block in `core/global_script.ttslua`:

```lua
RC  = require("core.roll_controller")
RUI = require("core.roll_ui")
```

These are exposed as globals so TTS UI handlers (e.g. `onClick="HUD_rollConfirm"`) can call them.

### 9.3 UI Handler Functions

Add the following global handler functions (TTS XML `onClick` targets):

```lua
--- ST sets difficulty for a player's roll (from ST Dashboard input field).
-- @param player Player object
-- @param value string  Difficulty value from InputField
-- @param id string     Element ID (encodes player color: "rollDash_difficulty_<Color>")
function HUD_rollSetDifficulty(player, value, id) end

--- ST opens a pending roll (advances SETUP → PRE_ROLL).
-- @param player Player object
-- @param value string
-- @param id string  Encodes player color: "rollDash_btn_<Color>"
function HUD_rollSTAction(player, value, id) end

--- Player clicks "Roll" button (advances PRE_ROLL → ROLLING).
-- @param player Player object
-- @param value string
-- @param id string  "rollPanel_btnRoll_<Color>"
function HUD_rollRollButton(player, value, id) end

--- Player clicks "Take Half".
-- @param player Player object
-- @param value string
-- @param id string  "rollPanel_btnHalf_<Color>"
function HUD_rollTakeHalf(player, value, id) end

--- Player clicks "Spend Willpower".
-- @param player Player object
-- @param value string
-- @param id string  "rollPanel_btnWP_<Color>"
function HUD_rollSpendWP(player, value, id) end

--- Player clicks "Confirm" to finalize a POST_ROLL result.
-- @param player Player object
-- @param value string
-- @param id string  "rollPanel_btnConfirm_<Color>"
function HUD_rollConfirm(player, value, id) end

--- Player or ST cancels the active roll.
-- @param player Player object
-- @param value string
-- @param id string  "rollPanel_btnCancel_<Color>"
function HUD_rollCancel(player, value, id) end

--- Left sidebar roll buttons (one per roll type).
-- id encodes the roll type: "rollBtn_<RollType>_<Color>"
-- @param player Player object
-- @param value string
-- @param id string
function HUD_rollInitiate(player, value, id) end
```

---

## 10. UI XML Design

**ST dashboard and result broadcast:** [`ui/shared/roll_panels.xml`](../../ui/shared/roll_panels.xml) (included from `ui/Global.xml` at root level). Dashboard **rows** are generated [`ui/shared/roll_dash_generated.xml`](../../ui/shared/roll_dash_generated.xml) from [`ui/.templates/roll/`](../../ui/.templates/roll/) (`npm run roll-dashboard:generate`).

**PC player roll control panels:** generated [`ui/player/panel_roll_controls.xml`](../../ui/player/panel_roll_controls.xml) from [`ui/.templates/panel_roll_controls.xml`](../../ui/.templates/panel_roll_controls.xml) (`xml_color_template_generator.js`); included inside `HUD_PANEL_PLAYER` in `ui/Global.xml`.

### 10.1 ST Roll Dashboard

```xml
<!-- ST Roll Dashboard shell (visibility via rollPanel_ST default: Black|Host) -->
<Panel id="rollDash_ST" class="rollPanel_ST">
  <Include src="roll_dash_generated.xml" />
</Panel>
```

Generated body (`roll_dash_generated.xml`) contains: ACTIVE ROLLS header, five PC rows (`rollDash_row_<Color>`), STORYTELLER SLOTS header + three slot rows (`rollDash_stRow_<n>`). ST live-roll controls live in `panel_storyteller_roll_controls.xml`, not the dashboard. Edit layouts in `ui/.templates/roll/partials/`; `RUI.refreshSTDashboard()` drives labels and visibility.

**Secret ST rolls:** Right-click **Roll** on `rollPanelST` sets `active.meta.secretDice` before the dice spawn. `spawnBlackPoolOnTray` passes `C.HideFromPcSeatsAndSpectators` to `STDICE.spawnPool`, so every die is hidden from PC seats and spectators from spawn until it is destroyed; nothing ever reveals it. On the first throw `randomizeAllRollDiceForColor` flashes a random subset visible (`SRD.pickRevealed`: between max(1, min(3, 25%)) and min(pool, max(8, 75%)) dice) for `SRD.REVEAL_SECONDS` while they tumble; a selective reroll (`GlobalStRerollDiceByGuids`) flashes every rerolled die the same way. The result banner shows filtered dice — see Roll Broadcast Messages § Secret rolls. **Held results (TOR-226):** Right-click **Confirm** / **Take Half** sets `suppressBroadcast` → confirm skips auto `rollRes_panel`; slot row **B** appears until ST manually broadcasts via `HUD_rollBroadcast` → `RC.broadcastHeldResult`. Static click hint on `rollPanelST_clickHint`.

### 10.2 Player Roll Panels (PC colors — generated template)

PC seats use `rollControl_*` element ids from [`ui/player/panel_roll_controls.xml`](../../ui/player/panel_roll_controls.xml). Edit [`ui/.templates/panel_roll_controls.xml`](../../ui/.templates/panel_roll_controls.xml), then regenerate with `node .dev/scripts/xml_color_template_generator.js --templateDir ui/.templates` or `npm run build`.

### 10.3 Result Broadcast Panel (shared, all players)

Canonical markup: `ui/shared/panel_roll_results.xml` (included from `ui/shared/roll_panels.xml` → `ui/Global.xml`).

Key element IDs: fullscreen `rollRes_panel`; split header (`rollRes_rollType`, `rollRes_rollIntro`); figure cutout (`rollRes_screen_content_figure`); up to two rouse strip panels; standard die row `rollRes_die_1..15`; successes + optional difficulty; combined headline+margin on `rollRes_resultDisplay` (class tokens `rollRes_result_*`). Use `UI.show`/`UI.hide` for fade animations.

**Staged NPC steps to the tray (TOR-738).** Outside Scatter, the moment `STR.activateDrawerForSlot` raises a Storyteller drawer for an NPC standing on the stage (not a seated, present NPC), `core/npc_roll_present.ttslua` walks the figurine and spotlight to that drawer's X, the Center group's stand height, and the Center group's central spot Z − 15, rotation `{0,0,0}`, light mode SPOTLIGHT. The height is the Center ring's `groundLevel` (the Y a figurine would have if placed on that spot). They stay there while the drawer is on the table. `STD.closeForSlot` (roll clear) and `STD.reconcileAllToWorkshopHome` walk them back, including their original height. Scatter rolls and seated-present NPC rolls are unchanged. Tune `D.ROLL_PRESENT.centerZOffset` in `lib/npc_gameboard_data.ttslua`.

**Figure cutout resolution (`resolveRollFigureAssetKey`):** PC rolls use `playerData[pid].charKey`. ST (Black) NPC rolls prefer the **authoritative `npcCharacterKey`** carried on the active roll → history entry (set by `RC.initiateRoll` from `config.npcCharacterKey`, threaded by `STR.initiateNpcRoll`). This avoids the ambiguous `resolveCharacterKeyByDisplayName` reverse-lookup, which returns the **first** `fullName` match and picked the wrong cutout for human/garou pairs that share a display name (e.g. "Rot-in-the-River" — **TOR-252**). Rolls without a key still fall back to display-name lookup.

**Dashboard stat-block NPC rolls:** `RC.applyNpcStatPlan` stores `active.npcPlan` (rouse checks, Hunger on fail, heading / line, margin bonus). `applyNpcRousePlan` (in `tryClassifyResultInternal` and `RC.recalculate`, Black only) deals the rouse dice of each kind to the checks in plan order and judges each one (any 6+ passes); `RC.npcBroadcastText` builds the header override, carried on the history entry as `npcHeading` / `npcLine` and read by `snapshotBroadcastPayload`. Storyteller (Black) rolls never write Hunger, Stains or Willpower damage onto the Black player record: `_applyRouseOutcomeStrips` sends failed plan checks to `NpcTrackers.addHunger` (on every confirm, PC or NPC, even when the pool had no difficulty and so no result), `confirmOblivionChoice` only records the narrative, and both `spendWillpower` and every Storyteller selective reroll wave (`RC.beginStSelectiveRerollWave` on Black, i.e. the dashboard's "Reroll the picked dice") charge the rolling NPC 1 superficial Willpower when Auto-WP is on. `meta.npcAutoConfirm` (rouse-only powers, Mend) confirms the roll as soon as it settles. Passive powers use `RUI.showNpcAnnouncement` (no dice).

**Storyteller Blood Surge (`RC.setNpcBloodSurge`, dashboard `npcSurge`):** the Black seat has no surge bag, so surging is pool arithmetic while the roll is in SETUP / PRE_ROLL on a `C.RollTypesBloodSurge` type. On: the surge dice go in as Hunger dice up to the NPC's tracker Hunger (less the Hunger dice already in the pool), the rest as normal dice, plus one `rouse` die; `meta.bloodSurgeActive`, `meta.npcSurgeDice` and `meta.bloodSurgeAddedToPool` record it. Off (or `RC.deactivateBloodSurge` on Black, e.g. a roll-type change): exactly those dice come back out. `RC.applyNpcStatPlan` re-adds a surge passed as `plan.surgeDice` after rebuilding the pool. `applyNpcRousePlan` judges the surge's rouse die after the plan's checks; a failed surge check always raises the NPC's Hunger (plan checks only when the plan says `hungerOnFail`).

**Declared difficulty (Black):** a Storyteller roll is not rolled or halved until it has a difficulty. `RUI.stRollPanelActions` keeps `rollEnabled` / `halfEnabled` false while `active.difficulty` is nil, and `HUD_rollRollButton` / `HUD_rollTakeHalf` print a reminder and stop for Black (`blackRollNeedsDifficulty` in `core/global_script.ttslua`). Difficulty 0 is the explicit "no difficulty" (success count); the dashboard's NPC strip shows it as "–".

**ST tray dice layout (`lib/st_dice_tray_spawn.ttslua`):** Drawer world X/Z center (no Y rotation) + ellipse from `getBounds()` with playable-surface shrink (78%), 20% edge inset, proportional die-footprint inset (~42% of post-inset half-axis; calibrated for scale-1.75 dice), and outer ring at 88% of padded radii. Surface Y = the drawer's destination Y (default, NPC-seat or Scatter pose) + `STS.TRAY_SURFACE_ABOVE_DRAWER` (2.68): 2.04 at the default pose, ≈ 5.65 at an NPC seat. Full 360° rings: 10 outer, 8 middle, 6 inner per Y layer; overflow stacks at Y+2. `STDICE.spawnPool` lays out every staged die in `STDICE.KINDS` order (Normal, Hunger, Rouse, Oblivion-Rouse, Werewolf, Rage). Tune `TRAY_PLAYABLE_FRACTION` if mesh bounds exceed the red tray surface.

### 10.4 Storyteller roll panel grid strips (`rollPanelST`)

**Live panel:** [`ui/storyteller/panel_storyteller_roll_controls.xml`](../../ui/storyteller/panel_storyteller_roll_controls.xml) (`rollPanelST`, visibility `Black|Host`, hidden until a Black-seat roll is active), included from [`ui/storyteller/hud_storyteller.xml`](../../ui/storyteller/hud_storyteller.xml).

**Generic library:** [`lib/grid_strip.ttslua`](../../lib/grid_strip.ttslua) — parse ids, hover/selected alpha, `(context, kind)` registry. HUD delegates: `HUD_gridStripCellMouseEnter`, `HUD_gridStripCellMouseDown`, `HUD_gridStripCellMouseUp`, `HUD_gridStripMouseExit` in `global_script.ttslua`.

**ID contract** (optional prefix before `gridStrip`, e.g. `db_` on the design mockup only):

| Element | Pattern | Example (live) |
| --- | --- | --- |
| Strip (`GridLayout`) | `gridStrip_<context>_<kind>` | `gridStrip_rollPanelST_hunger` |
| Cell (`Panel`) | strip id + `_` + index | `gridStrip_rollPanelST_normal_3` |

Registry context **`rollPanelST`** (registered in `core/roll_ui.ttslua`): kinds `hunger` (1–5), `normal` (1–10), `difficulty` (0–10). Commits map to `RC.setPoolKindCount` / `RC.setDifficulty` on Black; Werewolf rolls map `hunger`→rage, `normal`→werewolf. Full panel refresh: `refreshStRollPanel(active)` from `RUI.refreshPlayerRollPanel("Black")`; grid strips: `RUI.refreshStRollGridStrips(active)`.

**POST_ROLL selective dice reroll (TOR-224):** Die strip slots `rollPanelST_dieSlot_1..15` wrap clickable images `rollPanelST_die_1..15` (`raycastTarget`, `HUD_rollStDieClick`). Selection maps to physical dice via `guid` on `active.diceFaces` (built in `RC.buildDiceFacesForActive` from `objectsByKind`). State: `active.stSelectiveReroll.selectedGuids` / `inProgress`. Button `rollPanelST_btnReroll` (`HUD_rollStRerollSelected`) → `GlobalStRerollDiceByGuids` (host unlock/randomize/lock). No WP spend, no reroll cap; hunger/rage OK; repeat until Confirm. **SPEND WILLPOWER** is hidden on `rollPanelST` when GUID-mapped faces are present — use click-dice + **REROLL** instead of the WP wave. Settle path: `RC.watchStSelectiveRerollSettle` (one watch per wave: every rerolled die resting, at least 1 s after the toss, capped at `C.WP_REROLL_DIE_REST_MAX_WAIT_SECONDS`) → re-lock + `RC.recalculate(color, true)` preview refresh + dashboard push. It does not count per-die `onObjectRandomize` events, so a missed event cannot leave the wave stuck. Cleared on Confirm, Cancel, full Recalculate, or WP spend. The Storyteller Dashboard keeps its picks locally and sends them only with Reroll: `npcReroll { indices }` (`dashboard/rolls.ttslua`) → `RC.setStSelectiveDice` (replaces the selection) → `GlobalStRerollDiceByGuids`.

### 10.5 ST Roll Dashboard difficulty strips (`rollDash<Color>`)

**Template:** [`ui/.templates/roll/partials/dash_row_pc.xml`](../../ui/.templates/roll/partials/dash_row_pc.xml) → generated [`ui/shared/roll_dash_generated.xml`](../../ui/shared/roll_dash_generated.xml).

One registry context per PC seat: **`rollDashBrown`**, **`rollDashOrange`**, etc. (context id = `rollDash` + color, no underscore). Strip id: `gridStrip_rollDash<Color>_difficulty`; cells `…_0` … `…_10`.

Kind **`difficulty`** only (0–10). **`onCommit`:** `RC.setDifficulty(<Color>, value)`; if phase is **SETUP**, also **`RC.openRoll(<Color>)`** (replaces the removed Open button). **`canInteract`:** Black/Host only; not when roll is RESOLVED. Refresh: **`RUI.refreshDashDifficultyStrip(color, active)`** from **`RUI.refreshSTDashboard()`**.

**Physical dice (Black only):** the Storyteller has **no dice bags**. Pool counts are configured in state (dashboard pool clicks, grid strips) during SETUP/PRE_ROLL; nothing spawns until **ROLL**. `HUD_rollRollButton` drives **`U.chain`** (`maxWait` 10s per drawer gate, same threshold as `STD.isRaisedForRelease`): (1) smooth-open ST drawer (`STR.activateDrawerForSlot`; un-parks it in place first so it rises visible), then wait until raised; (2) tray light on + `STDICE.spawnPool` (`core/st_dice.ttslua`) spawns each die from its built-in `Custom_Dice` definition straight onto the tray rings (`STS.worldPositionForTrayDie`, surface Y = drawer destination Y + **2.68**), locked, non-interactable, tagged `<Kind>Die` + `d10` + `StorytellerObject` with the roll id in GM Notes; wait 1s; (3) wait until drawer raised; (4) `RC.startRolling` + `STDICE.release()` (unlock, stop tracking); (5) 0.15s; (6) simultaneous `Object.randomize(clickerSeat)`. Cancel destroys staged dice (`STDICE.destroyStaged`) and sweeps released ones by tag + roll id (`STR.destroyTableDiceForActive` / `destroyTableDiceForRollId`). The first spawn of a kind in a session may show a brief texture placeholder. Old saves' parked Storyteller preload dice resolve to no bag in `DPP.reconcileAllParkedFromWorld` and are destroyed on load.

---

## 11. Control Flow — Step-by-Step Per Roll Type

### 11.1 Standard / Discipline Roll

```text
1. Player starts a Standard roll (Normal dice bag, or a player-initiated Standard button)
   → phase=PRE_ROLL, batonHolder=PLAYER, difficulty=nil
   → The player builds the pool and can Roll immediately
   → Take Half is shown grey until a difficulty is set (hidden entirely if Blood Surge is on)
   → Confirm and the table announcement stay off until a difficulty is set

2. Storyteller-started Standard / Discipline still begin in SETUP (baton STORYTELLER).
   Setting a difficulty on a SETUP roll also opens it (RC.openRoll).

3. When the Storyteller sets a difficulty on a player Standard roll:
   → If the dice are not down yet, Take Half becomes usable (unless Blood Surge is on)
   → If the dice are already down, the result is scored immediately and announced
     when Confirm is the only remaining action

4a. Player clicks "ROLL"
    → phase=ROLLING (debounce accumulator reset)
    → rollPanel shows "ROLLING..."

4b. (Alternative) Player clicks "TAKE HALF"
    → RC.takeHalf(color)
    → active.tookHalf=true, result.successes=floor(pool/2), resultClass=WIN
    → phase=POST_ROLL → proceed to step 6

5. Player physically rolls their dice (DICEBAG_NORMAL_<COLOR> and/or DICEBAG_HUNGER_<COLOR>)
   → onObjectRandomize fires for each die → RC.onDieRandomized(color, dieType, value) accumulates
   → After C.DICE_SETTLE_DEBOUNCE_SECONDS of silence → RC.onDiceSettled(color)
   → active.dice recorded; RC.recalculate(color)
     → If a difficulty is set: result classified vs that value; margin shown; confirm allowed
     → Standard with no difficulty: success count only; Confirm and the announcement stay off
     → Werewolf with no difficulty: implicit 1, margin omitted, confirm allowed

6. (Optional) ST sets difficulty in POST_ROLL for opposed/hidden targets:
   → RC.setDifficulty(color, D) → RC.recalculate(color) → margin shown

7. Player reviews result panel (dice display, resultClass, margin)
   → "SPEND WILLPOWER" button shown if eligible
   → "CONFIRM" button available

8a. Player spends Willpower (optional):
    → RC.spendWillpower(color) → active.willpower.spent=true, phase=ROLLING (targeted reroll)
    → Player physically rerolls up to 3 dice (system collects new values)
    → RC.onDiceSettled re-fires → replaces rerolled die values → re-classifies → phase=POST_ROLL

8b. Player clicks "CONFIRM":
    → RC.confirmRoll(color)
    → phase=RESOLVED → RC.broadcastResult() fires
    → RUI.showResultBroadcast() — fullscreen panel enqueues FIFO (TOR-492); each result holds 6s, then a 1s fade gap, then the next
    → Roll cleared from active; RC.queueRoll follow-ups (e.g. Frenzy) processed if non-empty

9. If queue non-empty: immediately run next queued roll (repeat from step 2, SETUP skipped
   if ST pre-approved all queued rolls).
```

### 11.2 Rouse Check

```text
1. Triggered by: clicking Hunger dot (HUD) or Health dot (healing), or HUD_rollInitiate with ROUSE type
2. RC.initiateRoll(color, {rollType=ROUSE, pool={normal=1, hunger=0}})
   → phase=SETUP, batonHolder=STORYTELLER (ST can skip to PRE_ROLL or auto-open)
   NOTE: ST may auto-open Rouse Checks since they have no meaningful difficulty/pool variation.
         RC.openRoll can be called programmatically without ST interaction for queue-driven Rouses.

3. phase=PRE_ROLL → ROLLING (no Take Half available for Rouse)
4. Player rolls their 1 Normal die
5. RC.onDiceSettled(color):
   → difficulty for Rouse is always 1 (any success = pass)
   → result classified: WIN (≥1 success) or TOTAL_FAILURE (0 successes)
   → phase=POST_ROLL

6. RC.confirmRoll(color):
     → If TOTAL_FAILURE: S.setPlayerVal(color, "hunger", hunger+1)
     → If hunger crosses to MAX (was &lt;5, now 5): RC.queueRoll(color, {rollType=FRENZY}) added to queue
   → If Rouse was triggered by a queue (healing), process next queued roll

Oblivion variant: same, but on TOTAL_FAILURE also S.setPlayerVal(color, "stains", stains+1)
```

### 11.3 Remorse Roll

```text
1. Triggered by: Humanity dot click in End Phase, or HUD_rollInitiate with REMORSE type
2. RC.initiateRoll(color, {rollType=REMORSE}):
   → Pool auto-computed: max(1, 10 - currentHumanity - stains) Normal dice, 0 Hunger
   → difficulty auto-set to 0 on dashboard (implicit 1 for classification; any success = preserve Humanity)
   → phase=PRE_ROLL at initiate (skips SETUP — locked pool + difficulty; Rouse checks also skip it)
   → GlobalResolveRollPhysicalPrep: drawer + bag visibility + auto-spawn (immediate for any initiator)

3. Player rolls their dice
4. RC.onDiceSettled(color):
   → WIN / CRITICAL_WIN: Humanity preserved, stains clear
   → TOTAL_FAILURE: Humanity decreases by 1, stains clear
   → phase=POST_ROLL

5. RC.confirmRoll(color):
   → Applies state changes (humanity, stains)
   → Broadcasts result
```

### 11.4 Willpower Reroll (within any eligible roll)

```text
(Occurs at step 8a of Standard Roll flow above)
1. Player clicks "SPEND WILLPOWER" button (phase must be POST_ROLL)
2. RC.spendWillpower(color):
   → Validate: willpower.available == true, willpower.spent == false, roll type permits it
   → S.setPlayerVal(color, "stats.willpower.superficial", superficial+1)
   → active.willpower.spent = true, active.willpower.available = false
   → Clear RC._pendingDice[color] (fresh accumulation for the reroll)
   → phase = ROLLING

3. Player picks up any 3 dice and re-rolls them physically
   → System collects new die values via onObjectRandomize (same mechanism)
   → Debounce fires → RC.onDiceSettled(color)

4. Since willpower.spent == true:
   → Store the new 3 values in active.willpower.rerolledNormal / rerolledHunger
   → Replace the lowest 3 values from active.dice with the new values
     (The player is physically responsible for only picking up 3; system trusts this)
   → Re-classify result
   → phase = POST_ROLL (confirm button re-enabled, WP button now disabled)
```

---

## 12. Implementation Phases

### Phase 1 — Core Math + State Foundation

**Goal:** The math works; state structure is in place; nothing breaks existing code.

Tasks:

1. Add constants to `lib/constants.ttslua` (RollType, RollPhase, BatonHolder, ResultClass enums + helper lookup tables)
2. Add `rollData` default to `getDefaultPlayerHUD()` in `core/state.ttslua`
3. Add dice GUIDs + helper functions to `lib/guids.ttslua`
4. Create `core/dice.ttslua` (pure math; no TTS, no UI)
5. Write debug tests in `core/debug.ttslua` for `Dice.classifyRoll` covering all 7 result classes + Remorse pool + Take Half

### Phase 2 — Controller + Basic UI + Physical Dice

**Goal:** ST can initiate a Standard Roll; player rolls physical dice; result is displayed.

Tasks:

1. Create `core/roll_controller.ttslua` with full public API (§7.1); physical die accumulation (§7.2)
2. Create `core/roll_ui.ttslua` with full panel update functions (§8)
3. Create `ui/shared/roll_panels.xml` with all panels (§10)
4. Add `onObjectRandomize` hook + module requires + HUD handler stubs to `core/global_script.ttslua`
5. Wire Left Sidebar roll buttons (HUD_rollInitiate) — requires corresponding XML changes to `ui/player/panel_left_sidebar.xml` (or new left sidebar file; see HUD Overview)
6. Wire ST Dashboard input field and buttons to handlers
7. End-to-end test: Standard Roll, Rouse Check, Remorse Roll

### Phase 3 — Advanced Roll Types

**Goal:** Extended, Teamwork, and Opposed rolls work.

Tasks:

1. Add extended sub-record handling to `RC.initiateRoll` and `RC.confirmRoll`
2. Add teamwork coordination functions: `RC.initiateTeamworkRoll`, `RC.contributeToTeamwork`
3. Add opposed flow: ST uses `RC.setDifficulty` post-hoc (the mechanism already exists from Phase 2)
4. Update ST Dashboard to show teamwork contributor rows
5. Add "Convert to Teamwork" button on ST Dashboard (callable during SETUP/PRE_ROLL)

### Phase 4 — Polish & Reliability

**Goal:** Production-ready; handles all edge cases gracefully.

Tasks:

1. Result panel animations (fade in/out, color-coded by result class)
2. Chat broadcast formatting (colorized, structured message)
3. Roll history display (last 5 results accessible from reference sidebar)
4. Timeout handling: if roll stays in ROLLING phase > 60 seconds, notify ST
5. Full error-recovery: ST can force-cancel any roll from Dashboard
6. Disconnect handling: if a player disconnects during ROLLING, auto-cancel their roll
7. Custom rule hooks: `C.RollModifiers` table for chronicle-specific rule overrides (e.g., "Willpower allows 4 dice reroll", "District rule: Rouse Checks always fail on 1–3")

---

## 13. Error Handling & Edge Cases

| Scenario | Handling |
| ------------- | ----------------------- |
| Player clicks Roll while another roll is active | RC.initiateRoll returns false; no-op |
| Player disconnects during ROLLING | onPlayerDisconnect hook calls RC.cancelRoll |
| ST sets invalid difficulty (< 0 or NaN) | RC.setDifficulty validates; rejects with console warning |
| All dice randomize events missed (bag not used) | Player or ST can use "Manual Entry" fallback on rollPanel to type die values |
| Willpower reroll produces worse result | Accepted; no reversal permitted (per V5 rules) |
| Take Half with difficulty nil | RC.takeHalf returns false; button hidden in UI |
| Queue item fails validation when dequeued | Skipped with console warning; next queue item attempted |
| Physical dice from wrong player's bag rolled | Die values attributed to wrong player; ST can override result |
| Phase skipped out of order (e.g. confirmRoll called during SETUP) | RC.confirmRoll validates phase; returns false |

---

## 14. Testing Notes

Manual dice verification: [`.dev/E2E Playbooks/Dice-E2E.md`](../E2E%20Playbooks/Dice-E2E.md) (TOR-141). Console helpers: `rollTest`, `rollState`, `rollCancel`, `rollCancelAll`, `rollConfirm`, `rollStTest`, `rollStSlots` in `core/debug.ttslua` — see [`.dev/TESTING.md`](../TESTING.md).

Planned automation (`DEBUG.testRollFlow_*`, classification/remorse unit tests) is **not** implemented in the repo; do not reference those names until added.

---

## 15. Extending custom roll mechanics

For **where** to add new toggles, classification modes, table/session behavior, and post-confirm automation—without duplicating the roll pipeline—see **[Custom Roll Mechanics](Custom%20Roll%20Mechanics.md)**.
