# Setting, Saving, and Loading PC State Data, and Refreshing XML Elements

## Agent Routing

Read this when:
- changing `playerData`, PC stats, trackers, conditions, or sheet refresh behavior
- editing PCS source data or generated PC data modules
- debugging state save/load for player characters

Source of truth:
- `core/state.ttslua`
- `lib/json/PCS.json`
- `lib/pcs_data.ttslua`
- `core/character_sheets.ttslua`
- `ui/ui_csheet*.ttslua`
- `.dev/PC Data & Tracking/Conditions System Guide.md`

Generated/dependent files:
- `lib/pcs_data.ttslua`
- `.dev/PC Data & Tracking/PC Reference.md`

Verification:
- `node .dev/scripts/generate_pcs_data_lua.js`
- `node .dev/scripts/export_pc_reference_markdown.js`
- `npm run build`

Status: current PC state reference; verify runtime state paths against `core/state.ttslua`.

## Context Regarding the PCs' Character Sheets

To reduce the need for numerous dynamic XML elements to be present in the Character Sheet XML (so they can be toggled on/off as needed to display proper stat values), the majority of each PCs stats have been embedded into the image files that will be used for each page of the PCs' character sheets. Thus, it is unnecessary to dynamically activate each PC's entire range of stats; only when something *changes* will one of the `active="false"` elements in the Character Sheet XML need to be toggled to `active="true"`.

Nevertheless, for simplicity and clarity, a PC's full stat block will be stored in their `stats` table, and the necessary changes (i.e. dynamic XML elements) will need to be derived from this table.

## Source Data for Initial `playerData` Entries

The source data for the initial `playerData` entries is stored in **`lib/json/PCS.json`** (embedded into `lib/pcs_data.ttslua` for TTS; regenerate with `node .dev/scripts/generate_pcs_data_lua.js`, also part of **`npm run build:full`**). A storyteller-facing markdown digest (PCS + `lib/json/PC_Relationships.json`, one section per PC) is generated to **`.dev/PC Data & Tracking/PC Reference.md`** via `node .dev/scripts/export_pc_reference_markdown.js`. When first populating the `playerData` table, derive all values from that file. Only the slices described in **`PCStatsPartA`–`D`** (and the root **`mechanics`** map documented below) need to be reflected in runtime `stats` / `playerData`.

The steam ID numbers (used as keys in the `playerData` table) are stored in the `C.PlayerIDs` table in `lib/constants.ttslua`, along with the player's name and color, as well as the character key (used to look up the character data from **`lib/json/PCS.json`**) and full name.

### Example: Initial `playerData` Entry for Thaumaterge

```jsonc
    "76561198062386601": {
        "charKey": "fomorach",
        "charName": "Fomórach",
        "color": "Brown",
        "hud": PlayerHUDData, // As changing this is beyond the scope of this document, it is not detailed here.
        "playerName": "Thaumaterge",
        "stats": PCStatsPartA & PCStatsPartB & PCStatsPartC & PCStatsPartD,
        "mechanics": {},
        "desire": "", // Session Desire string (TOR-97); whitespace-only stored as ""
        "ambition": "" // Ambition string (dashboard PCs tab); whitespace-only stored as ""
    }
```

`mechanics`, **`desire`**, and **`ambition`** are **siblings** of `stats` on the same `playerData` entry (not nested under `stats`). The Storyteller entry in `playerData` does not use `stats`, `mechanics`, `desire`, or `ambition`. Sheet Conditions are a separate list, `personalConditions`.

### `playerData.desire` (TOR-97)

- **Type:** string. Missing/nil normalizes to `""`.
- **Unset:** whitespace-only input is stored as `""`. Sheet InputField class becomes `player_desire player_desire_unset`.
- **Mutation:** page1 CSHEET `onValueChanged` / `onEndEdit` → `GlobalSetPlayerDesire` (seat owner or Storyteller steam); Storyteller Dashboard PCs tab `desire` op → `CharacterSheets.setDesireForColor`.
- **UI sync:** page1 `player_desire` text/class (no `Sync.full`). Sheet refresh writes the saved text, then restyles from whether that text is empty. The page XML starts in the empty class, so a refresh must not skip that restyle.

### `playerData.ambition`

- **Type:** string. Missing/nil normalizes to `""` (same trim rules as Desire).
- **Read:** Storyteller Dashboard PCs tab snapshot (`GlobalDashboardPcSheetSnapshot` via `dashboard/pc_sheet.ttslua`) includes `ambition` from **live `playerData` only** (no PCS-catalog fill-in). Not yet an in-game CSHEET InputField (Ambition is still baked into page-1 art for many sheets).
- **Mutation:** author TEST BED `SetPcAmbition(charKey, text)` / future dashboard edit — `S.setStateVal(text, "playerData", pid, "ambition")`.

### Dashboard PCs tab (live-only)

The Storyteller Dashboard **PCs** tab must never paint a stand-in sheet when the editor bridge is down. If port 39998 is unclaimed or TTS does not return a snapshot, the tab shows an empty **No live sheet** notice with the bridge reason. Identity (name, clan, chronology, convictions) and trackers all come from `GlobalDashboardPcSheetSnapshot` (`dashboard/pc_sheet.ttslua`, required as `dashboard.pc_sheet`).

JSON **Apply** deep-merges a patch into the seat's raw `playerData` dump (arrays replace; objects merge; JSON `null` deletes) and writes it through `GlobalDashboardPcSheetApply` `mergePlayerData` with no defaults or normalization. An Experience Log edit in that patch is saved on `playerData.xp`. The in-game character sheet copies it into the page 6 rows from the last bake (see [Experience Log.md](Experience%20Log.md)); lines the bake did not create stay hidden until the next bake and Save & Play. The PCs tab does **not** poll TTS on an interval — it loads once when the tab opens and after Claim Port / Apply.

Sheet Pages 2, 3 and 6 read `playerData.stats.disciplines`, `stats.backgrounds|merits|flaws` and `playerData.xp` from that same dump and edit them through sibling extension modules (`dashboard/pc_sheet_traits.ttslua`, `dashboard/pc_sheet_xp.ttslua`; contract in [`dashboard/README.md`](../../dashboard/README.md)). XP entries use `XpLog.appendEntry` / `undoLastEntry` like the TTS XP popup; there is no scalar XP write. Page 4 reads and edits `gameState.relationships` (not `playerData`; seeded once from `lib/json/PC_Relationships.json`, so the generated **PC Reference** digest reflects the seed, not later in-game edits) through `dashboard/pc_sheet_relationships.ttslua`.

## `PCStatsPartA`: `stats.attributes`, `stats.skills`, and `stats.specialties`

Both attributes and skills are simple 5-dot dotlines of matching size and shape. The only variation is in the position of each dotline on the sheet, and the addition of "specialties" to the skill dotlines.

Each attribute and each skill should be recorded in state following the following format:

```typescript
    type AttributeKey = "strength" | "dexterity" | "stamina" | "charisma" | "manipulation" | "composure" | "intelligence" | "wits" | "resolve";
    type SkillKey = "athletics" | "brawl" | "craft" | "drive" | "firearms" | "larceny" | "melee" | "stealth" | "survival" | "animalKen" | "etiquette" | "insight" | "intimidation" | "leadership" | "performance" | "persuasion" | "streetwise" | "subterfuge" | "academics" | "awareness" | "finance" | "investigation" | "medicine" | "occult" | "politics" | "science" | "technology";
    type SpecialtyType = "standard" | "archaic";
    interface Specialty {
        skill: SkillKey;
        type: SpecialtyType;
        name: string;
        decade?: number; // Only required for archaic skills.
    }
    interface BasicStat {
        base: number; // The base value of the attribute or skill, as a number from 0 to 5. This is the value that is "baked in" to the character sheet image.
        temp: number; // Any modification to the attribute or skill, such as a temporary bonus or penalty, is stored here. Dynamic updates to the character sheet will be triggered whenever this value is non-zero.
    }

    interface PCStatsPartA {
      attributes: Record<AttributeKey, BasicStat>;
      skills: Record<SkillKey, BasicStat>;
      specialties: Array<Specialty>;
    }
```

* For **attributes**, all nine attributes should be recorded in the `stats.attributes` table.
* For **skills**, all twenty-seven skills should be recorded in the `stats.skills` table.
* For **specialties**, an array containing one `Specialty` object for each of the PC's specialties should be recorded in the `stats.specialties` table.

### Example: `PCStatsPartA`

```jsonc
    "stats": {
      "attributes": {
        "strength": {"base": 1, "temp": 0},
        "dexterity": {"base": 2, "temp": 0},
        "stamina": {"base": 2, "temp": 0},
        "charisma": {"base": 3, "temp": 0},
        "manipulation": {"base": 2, "temp": 0},
        "composure": {"base": 3, "temp": 0},
        "intelligence": {"base": 4, "temp": 0},
        "wits": {"base": 2, "temp": 0},
        "resolve": {"base": 3, "temp": 0}
      },
      "skills": {
        "athletics": {"base": 0, "temp": 0},
        "brawl": {"base": 0, "temp": 0},
        "craft": {"base": 0, "temp": 0},
        "drive": {"base": 0, "temp": 0},
        "firearms": {"base": 0, "temp": 0},
        "larceny": {"base": 1, "temp": 0},
        "melee": {"base": 1, "temp": 0},
        "stealth": {"base": 2, "temp": 0},
        "survival": {"base": 0, "temp": 0},
        "animalKen": {"base": 0, "temp": 0},
        "etiquette": {"base": 2, "temp": 0},
        "insight": {"base": 2, "temp": 0},
        "intimidation": {"base": 1, "temp": 0},
        "leadership": {"base": 3, "temp": 0},
        "performance": {"base": 0, "temp": 0},
        "persuasion": {"base": 3, "temp": 0},
        "streetwise": {"base": 0, "temp": 0},
        "subterfuge": {"base": 1, "temp": 0},
        "academics": {"base": 0, "temp": 0},
        "awareness": {"base": 2, "temp": 0},
        "finance": {"base": 1, "temp": 0},
        "investigation": {"base": 1, "temp": 0},
        "medicine": {"base": 0, "temp": 0},
        "occult": {"base": 3, "temp": 0},
        "politics": {"base": 2, "temp": 0},
        "science": {"base": 0, "temp": 0},
        "technology": {"base": 0, "temp": 0}
      },
      "specialties": [
        {
          "skill": "etiquette",
          "type": "standard",
          "name": "Muslims"
        },
        {
          "skill": "persuasion",
          "type": "standard",
          "name": "Camarilla"
        },
        {
          "skill": "politics",
          "type": "standard",
          "name": "Camarilla"
        },
        {
          "skill": "persuasion",
          "type": "standard",
          "name": "Negotiation"
        },
        {
          "skill": "leadership",
          "type": "standard",
          "name": "Inspiration"
        },
        {
          "skill": "investigation",
          "type": "archaic",
          "name": "Geneologies",
          "decade": 1910
        }
      ]
    }
```

## `PCStatsPartB`: `stats.health`, `stats.willpower`, `stats.humanity`, and `stats.bloodPotency`

* `stats.health`, `stats.willpower` and `stats.humanity` are 10-box boxlines of matching size and shape. They vary in their position on the character sheet, and in what needs to be dynamically tracked in `playerData.stats`, as shown below. **Importantly**, these stats have *not* been baked into the character sheet image; they are fully dynamic and the appropriate image for each slot will need to be toggled to the `active="true"` state.

```typescript
    interface HealthOrWillpower {
      base: number; // The base value of the PC's health or willpower, as a number from 0 to 10.
      temp: number; // Any temporary bonus or penalty to the PC's *base* health or willpower is recorded here. The actual value of the PC's base health or willpower is the sum of `base` and `temp`.
      superficial: number; // The number of superficial damage points the PC has sustained.
      aggravated: number; // The number of aggravated damage points the PC has sustained.
    }
    interface Humanity {
      base: number; // The base value of the PC's humanity, as a number from 0 to 10.
      temp: number; // Any temporary bonus or penalty to the PC's *base* humanity is recorded here. The actual value of the PC's base humanity is the sum of `base` and `temp`.
      stains: number; // The number of stains the PC has sustained.
    }
```

* `stats.hunger` is recorded as a single `number` value.
* **Experience** is **not** under `stats`. It lives at `playerData.<pid>.xp` as a session-keyed log (see [Experience Log.md](Experience%20Log.md)). Current banked XP is the latest session’s `newTotal` (`core/xp_log.ttslua` → `XpLog.getCurrentXp`).
* `stats.bloodPotency` is recorded as a `BasicStat` object, with the `base` value being the player's current blood potency (as baked into the character sheet image), and the `temp` value being the player's current temporary blood potency bonus or penalty.

```typescript
  interface PCStatsPartB {
    health: HealthOrWillpower;
    willpower: HealthOrWillpower;
    humanity: Humanity;
    bloodPotency: BasicStat;
    hunger: number;
  }
```

### Example: `PCStatsPartB`

```jsonc
    "stats": {
      "health": {
        "base": 5,
        "temp": 0,
        "superficial": 0,
        "aggravated": 0
      },
      "willpower": {
        "base": 6,
        "temp": 0,
        "superficial": 0,
        "aggravated": 0
      },
      "humanity": {
        "base": 6,
        "temp": 0,
        "stains": 0
      },
      "bloodPotency": {
        "base": 2,
        "temp": 0
      },
      "hunger": 2
    }
```

## `PCStatsPartC`: `stats.disciplines`

At present, each discipline should be recorded as a `BasicStat` object, with the `base` value being the player's current discipline level (as baked into the character sheet image), and the `temp` value being the player's current temporary discipline bonus or penalty.

Future augmentation may enable the addition or removal of specific discipline powers, as text strings.

```typescript
  type DisciplineKey = "animalism" | "auspex" | "bloodSorcery" | "celerity" | "dominate" | "fortitude" | "obfuscate" | "oblivion" | "potence" | "presence" | "protean";
  interface PCStatsPartC {
    disciplines: Partial<Record<DisciplineKey, BasicStat>>; // Only disciplines that the player has should be recorded here, unlike attributes & skills.
  }
```

### Example: `PCStatsPartC`

```jsonc
    "stats": {
      "disciplines": {
        "animalism": {
          "base": 2,
          "temp": 0
        }
      }
    }
```

## `PCStatsPartD`: `stats.backgrounds`, `stats.merits`, `stats.flaws`, `stats.bloodline` and `stats.loresheet`

To be implemented later. For now, lay the groundwork for these data structures by assigning them an empty array.

```typescript
  interface PCStatsPartD {
    backgrounds: Array<>;
    merits: Array<>;
    flaws: Array<>;
    bloodline: Array<>;
    loresheet: Array<>;
  }
```

## `playerData.mechanics`

The mechanic on/off map lives at **`playerData[playerId].mechanics`**, a sibling of **`stats`**. Sheet Conditions live in `personalConditions`. This map stores **only active mechanic ids** plus minimal **instance data** — never inline effect payloads.

```typescript
type ConditionId =
  | "torpor"
  | "impairedHealth"
  | "impairedWillpower"
  | "impairedHumanity"
  | "hudFrenzy"
  | "hudBlindfold"
  | "hudTransitionBlindfold"
  | "StatMod:bloodPotency:1"
  | "StatMod:politics:2"
  | "StatMod:etiquette:2"
  | "StatMod:awareness:-2"
  | "bonusWPReroll" | "noTakeHalf" | "noWPReroll" | "noHungerDice" | "noCriticals"
  | "canRerollHunger" | "bestialNull"
  | "RollMod:launch:2" | "memoriamBonus2" | "criminalLaunchBonus2"
  | "messyRouseTallyBonus" | "messyCompulsion" | "fullWPReroll"
  | "surviveFailure" | "doubleBloodSurge" | "noFrenzy" | "noBloodSurge"
  | "upgradeStandardSuccess" | "rerollSuccessfulRouse" | "setHungerWPReroll"
  | "scaryWPReroll" | "StatMod:resolve:half" | "RollMod:remorse:2" | "toxicRouse"
  | "scaryStain" | "noObvRouseDice" | "bestialReset" | "woundToCompulsion";

/** true when no instance fields; otherwise a small table (e.g. blindfold variant). */
type PersistedCondition = true | { variant?: number };

type PlayerConditions = Partial<Record<ConditionId, PersistedCondition>>;
```

**Registry (definitions, not persisted):** [`lib/condition_defs.ttslua`](../../lib/condition_defs.ttslua) — per-condition `derive(stats, activeConditions, statChanges?)` functions, stat/HUD/light effects, merge priority. Shared math: `PSC.trackerMaxFromStats`, `CD.humanityHasImpairedSlot`.

**Effective stats (read-time):** [`lib/effective_stats.ttslua`](../../lib/effective_stats.ttslua) — `EffectiveStats.forPlayer` / `forSeat` for condition-aware tracker max, dot ratings, BP derived row. See [Conditions System Guide §9](Conditions%20System%20Guide.md#9-effective-stats-read-time).

**Derive orchestration:** [`lib/condition_derive.ttslua`](../../lib/condition_derive.ttslua) — generic only (`suppressedBy` wrapper); no condition-specific rule catalog.

**Orchestration (Global):** [`core/mechanics.ttslua`](../../core/mechanics.ttslua)

| API | Role |
| --- | --- |
| `Conditions.setManual(playerID, id, true \| instance)` | Storyteller toggles (`hudFrenzy`, `hudBlindfold`) |
| `Conditions.setEvent(playerID, id, instance)` | Scene transition blindfold |
| `Conditions.clear(playerID, id)` | Remove any condition (incl. ST torpor clear) |
| `Conditions.reconcileDerivedForPlayer(playerID, opts?)` | Sync derived keys from stats; `{ skipPresentation = true }` when the caller announces with `Sync.player` |
| `Conditions.reconcileDerivedAllPlayers()` | Load / bulk repair |
| `Conditions.reconcileHostedForSession(opts?)` | Apply/remove hosted (`location` + `scene`) keys for present PCs; `skipPresentation` when followed by `Sync.full` |
| `Conditions.afterChange(playerID)` | Resolves the seat color and calls `Sync.player` (lights, HUD, overlays, sheets, Rouse/Oblivion-Rouse bags, PCs row, dashboard push) |
| `Conditions.resolveForPlayer(playerID)` | Merged statChanges / HUD ids / lighting modes |
| `EffectiveStats.forPlayer(playerID)` / `forSeat(color)` | **Preferred** read-time stat math (tracker max, BP, dots) |
| `Conditions.effectiveStatDelta` / `effectiveAggregateDelta` | Legacy delegates to `EffectiveStats` |

**Derive triggers:** health/willpower damage (`P.applyDamageOrHeal`), humanity stain/base/clear, game load (`InitializeGameState` → validate + reconcile), ST torpor clear.

**When conditions refresh (not every stat write):**

| Event | What runs |
| --- | --- |
| Health/willpower Apply (ST panel) | `reconcileDerivedForPlayer(pid, { skipPresentation = true })` → caller `Sync.player` |
| Humanity stain/base/clear Apply | `reconcileDerivedForPlayer(pid, { skipPresentation = true })` → caller `Sync.player` |
| ST torpor clear | `clear("torpor", { skipAfterChange = true })` → `reconcileDerivedForPlayer` (state only) → caller `Sync.player` |
| ST frenzy/blindfold toggle | `setManual` / `clear` → `afterChange` → `Sync.player` (no derive) |
| Scene transition blindfold | `setEvent` / `clear` with `skipAfterChange` → batched `HO.syncAll` (multi-seat) |
| Game load | `validateAllPersisted` → `reconcileDerivedAllPlayers` → `reconcileHostedForSession` |
| Location Apply / scene bundle / End scene | `reconcileHostedForSession` |
| Seat presence toggle / table switch | `reconcileHostedForSession` (present-only hosted keys) |
| Hunger, XP, other stats | **No** automatic condition reconcile unless the mutation path adds it |

**Two phases:**

1. **Derive (mutation)** — recompute which *derived* IDs belong in `playerData.mechanics` from current `stats` (+ `suppressedBy` / `deriveSticky`).
2. **Hosted (mutation)** — add/remove `location` and `scene` ids from district/site rows and `sessionScene.mechanics` for PCs **present** in the active scene (`L.isPlayerPresentInActiveSeatLayout`).
3. **Apply (presentation)** — `Sync.player(color)` (directly, or via `afterChange`) reconciles seat lights, HUD, overlays, character sheets, Rouse/Oblivion-Rouse bag visibility, the PCs panel row and the dashboard push for that PC. Consumers also **read** resolved effects on demand (`resolveForPlayer`, `resolveRollPolicy`) during sheet collect, lighting reconcile, and rolls.

**Load policy:** Unknown ids or legacy inline payloads (`statChanges`, `hudChanges`, `lightingModeChanges`, …) → **`error(...)`** (no migrator). One-time fix: clear `mechanics = {}` or restore a pre-migration save.

**Presentation:** HUD ([`core/hud_overlays.ttslua`](../../core/hud_overlays.ttslua)), lighting ([`core/lighting.ttslua`](../../core/lighting.ttslua)), and sheets read **resolved effects** only — not raw persisted blobs.

**Torpor sticky rule:** Derived `torpor` auto-adds when aggravated health fills the track; it is **not** auto-removed by derive (Storyteller **`Conditions.clear`** / PCs panel **Torpor** button). Reconcile re-adds torpor if the track is still full after a clear.

**Adding a condition:** See [Conditions System Guide](Conditions%20System%20Guide.md) (Agent quick guide §0). Pattern digest: [`docs/solutions/conditions-registry-pattern.md`](../../docs/solutions/conditions-registry-pattern.md).

## Dynamic HUD Updates

The character sheet uses an **object-attached** Custom UI, not the global HUD bundle. Each page object loads the same script, `ui/ui_csheet.ttslua`, which must:

1. **Identify the page and seat** from the object’s **name** (`Object.getName()`). Use the pattern `CSHEET_PAGE_<page_number>_<PLAYER_COLOR>`, e.g. `CSHEET_PAGE_1_BROWN`, `CSHEET_PAGE_2_ORANGE` (matching `C.PlayerColors` spelling).
2. **Resolve the Steam id** via **`Global.call("GlobalResolveSheetPlayerID", seatColor)`**. Object scripts do not share the Global script’s `gameState` table; do not call `S.getPlayerData` or `C.GetPlayerID` from the sheet object path (those live in the Global bundle).
3. **Pull merged `playerData`** via **`Global.call("GlobalGetMergedPlayerData", playerID)`**.

**Per-page updates:** **`Global.call("GlobalCollectSheetImageUpdates", { playerID = playerID, pageNum = pageNum })`** — Global resolves condition stat deltas from the registry, then delegates to **`lib/pc_sheet_collect.ttslua`**. (TTS **`call()` accepts only one parameter** after the function name — always bundle arguments in a table.)

On load, each sheet object calls **`GlobalRegisterTrackerDisplay`** with local tracker glyph/image config so Global-side collect logic can read `_G.TRACKER_DISPLAY` when building box images.

### Image Assets

Each dot or box on the PC's sheet can be modified by a single image asset positioned absolutely on the character sheet XML. All possible image assets have been defined in the Character Sheet XML, set to `active="false"` in the `<Defaults>` section.

Below, the dynamic modifications for each category of stat are described, and the corresponding `id`s of the image assets to be toggled are listed.

#### `stats.attributes`, `stats.skills`, `stats.disciplines`, and `stats.bloodPotency`

First, dynamically apply any applicable `statChanges` to the `"temp"` value of the corresponding stat. Then, using this updated `"temp"` value, follow the steps below to determine which of the five dots in the dot-line should be toggled "on" or "off".

* **When `"temp"` is zero:** No changes are necessary (there should be no dynamic elements on the sheet for this stat).
* **When `"temp"` is positive:** Determine which of the five dots in the dot-line should be toggled "on", and from that derive the ID of the image asset(s) to toggle: `id="dot_on_<attribute_or_skill>_<slot_number>"`. Then, toggle the `active="false"` element(s) with the corresponding `id`(s) to `active="true"`. (E.g., if `"attributes.strength.base"` is 3, `"attributes.strength.temp"` is 1, and the character has a condition with `"statChanges" = { "strength": 1}`, the fourth Strength dot should be toggled on --- three dots are baked into the sheet, and two additional dots have been activated by `"temp" = 1` and the condition. The ids of these elements are `dot_on_strength_4` and `dot_on_strength_5`, respectively.)
* **When `"temp"` is negative:** Determine which of the five dots in the dot-line should be toggled "off", and from that derive the ID of the image asset(s) to toggle: `id="dot_off_<attribute_or_skill>_<slot_number>"`. Then, toggle the `active="false"` element(s) with the corresponding `id`(s) to `active="true"`. (E.g., if `"bloodPotency.base"` is 3, `"bloodPotency.temp"` is 1, and the character has a condition with `"statChanges" = { "bloodPotency": -2}`, the third Blood Potency dot should be toggled off --- three dots are baked into the sheet, but one dot has been deactivated by `"temp" = 1` and the condition (which subtracts 2, for a total of -1). The id of this element is `dot_off_bloodPotency_3`.)

#### `stats.health` & `stats.willpower`

All boxes in the ten-box boxlines must be dynamically generated and absolutely positioned on the character sheet XML. The image assets to use for each box are determined by the values of `"base"`, `"temp"`, `"superficial"`, and `"aggravated"`, by following the steps below:

1. **Apply Conditions:** Apply any applicable conditions to the `"temp"` value of the corresponding stat, as described in the previous section.
2. **Determine Length of Boxline:** The length of the boxline is determined by the value of `"base"` + `"temp"`. This is the number of boxes that will need to be toggled to the `active="true"` state.
3. **Process Aggravated Damage:** Starting at slot 1, assign aggravated damage first, by activating an equal number of `id="box_agg_<tracker_key>_<slot_number>"` elements.
4. **Process Superficial Damage:** Starting at the next slot, assign superficial damage, by activating an equal number of `id="box_sup_<tracker_key>_<slot_number>"` elements.
5. **Process Remaining Boxes:** For any remaining boxes, activate an equal number of `id="box_on_<tracker_key>_<slot_number>"` elements.

##### Example: `stats.health`

Given the following state data:

```jsonc
    "stats": {
      "health": {
        "base": 5,
        "temp": 3,
        "superficial": 2,
        "aggravated": 3
      }
    },
    "mechanics": {
      "illustrativeOnly": {
        "statChanges": {
          "health": -1
        }
      }
    }
```

> **Note:** `"illustrativeOnly"` is a **fictional** key for this walkthrough only—not a real chronicle condition. It shows how a condition would adjust **effective** tracker length via `statChanges.health` without mutating `stats.health.temp` in saved state.

The above steps would proceed as follows:

1. **Apply Conditions:** Apply any applicable conditions to the `"temp"` value of the corresponding stat, as described in the previous section. In this case, the illustrative condition has `"statChanges"."health" = -1`, thus the relevant **effective** `"temp"` value of `3` is treated as `2` for this calculation only. (Importantly, do not modify the `"temp"` value in the state object, since that would double-apply the penalty.)
1. **Determine Length of Boxline:** The length of the boxline is determined by the value of `"base"` + `"temp"` (after applying conditions). This is the number of boxes that will need to be toggled to the `active="true"` state. In this case, `5 + 2 = 7` boxes need to be toggled.
2. **Process Aggravated Damage:** Starting at slot 1, assign aggravated damage first, by activating an equal number of `id="box_agg_health_<slot_number>"` elements. In this case, 3 boxes need to be toggled. The ids of these elements are `box_agg_health_1`, `box_agg_health_2`, and `box_agg_health_3`, all of which should be set to `active="true"`.
3. **Process Superficial Damage:** Starting at the next slot, assign superficial damage, by activating an equal number of `id="box_sup_health_<slot_number>"` elements. In this case, 2 boxes need to be toggled. The ids of these elements are `box_sup_health_4` and `box_sup_health_5`, all of which should be set to `active="true"`.
4. **Process Remaining Boxes:** For any remaining boxes, activate an equal number of `id="box_on_health_<slot_number>"` elements. In this case, 2 boxes need to be toggled. The ids of these elements are `box_on_health_6` and `box_on_health_7`, all of which should be set to `active="true"`.

The same process would be followed for `stats.willpower`.

#### `stats.humanity`

Similar to `stats.health` & `stats.willpower`, `stats.humanity` is a 10-box boxline, and none of the boxes have been baked into the character sheet image. However, instead of tracking superficial/aggravated damage, Humanity tracks Stains.The process for dynamically updating `stats.humanity` is as follows:

1. **Apply Conditions:** Apply any applicable conditions to the `"temp"` value of the corresponding stat, as described in the previous section.
2. **Determine Length of Boxline:** The length of the boxline is determined by the value `"base"` + `"temp"` (after applying conditions). This is the number of boxes that will need to be toggled to the `active="true"` state.
3. **Process Active Humanity Boxes from the Left:** Starting at slot **1**, assign active humanity boxes, by activating a number of `id="box_on_humanity_<slot_number>"` elements equal to the full length of the boxline (as determined in step 1).
4. **Process Stains from the Right:** Starting at slot **10** (i.e. the right side), assign stains, by activating an equal number of `id="box_stain_humanity_<slot_number>"` elements.
5. **Break On Collision:** If, during step 3, there is an active humanity box in a slot that would be activated as a Stain, stop, and convert that active humanity box into an "impaired" box by first deactivating the active humanity box, and then activating the `id="box_impaired_humanity_<slot number>"` element for that slot.

##### Example: `stats.humanity`

Given the following state data:

```jsonc
    "stats": {
      "humanity": {
        "base": 5,
        "temp": 2,
        "stains": 5
      }
    }
```

The above steps would proceed as follows:

1. **Apply Conditions:** Apply any applicable conditions to the `"temp"` value of the corresponding stat, as described in the previous section. There are none in this case, so the `"temp"` value remains at `2`.
1. **Determine Length of Boxline:** The length of the boxline is determined by the value `"base"` + `"temp"` (after applying conditions). This is the number of boxes that will need to be toggled to the `active="true"` state. In this case, `5 + 2 = 7` boxes need to be toggled.
2. **Process Active Humanity Boxes from the Left:** Starting at slot **1**, assign active humanity boxes, by activating a number of `id="box_on_humanity_<slot_number>"` elements equal to the full length of the boxline (as determined in step 1). In this case, 7 boxes need to be toggled. The ids of these elements are `box_on_humanity_1`, `box_on_humanity_2`, `box_on_humanity_3`, `box_on_humanity_4`, `box_on_humanity_5`, `box_on_humanity_6`, and `box_on_humanity_7`, all of which should be set to `active="true"`.
3. **Process Stains from the Right:** Starting at slot **10** (i.e. the right side), assign stains, by activating an equal number of `id="box_stain_humanity_<slot_number>"` elements. In this case, 5 boxes need to be toggled. The ids of these elements are `box_stain_humanity_10`, `box_stain_humanity_9`, `box_stain_humanity_8`, `box_stain_humanity_7`, and `box_stain_humanity_6`, all of which should be set to `active="true"`.
4. **Break On Collision:** If, during step 3, there is an active humanity box in a slot that would be activated as a Stain, stop, and convert that active humanity box into an "impaired" box by first deactivating the active humanity box, and then activating the `id="box_impaired_humanity_<slot number>"` element for that slot. In this case, upon reaching the fourth stain (`box_stain_humanity_7`), we collide with the last humanity box (`box_on_humanity_7`). Thus, we stop processing stains and instead toggle off `box_on_humanity_7` and toggle on `box_impaired_humanity_7`.

### Text Assets

#### `stats.specialties`

To be implemented later.

#### `playerData.xp` (Experience Log)

Session-keyed log under `playerData.<pid>.xp` (not `stats.xp`). Current XP for page 1 `xp_text` and the PCs panel is `XpLog.getCurrentXp(pid)` (latest session `newTotal`). Spec: [Experience Log.md](Experience%20Log.md).

#### `stats.hunger`

Hunger is stored under **`stats.hunger`**. The Storyteller panel includes Hunger controls (buffer + Apply).

`S.getPlayerVal` / `S.setPlayerVal` accept the key **`"hunger"`** as an alias for **`stats.hunger`**.

## Storyteller Controls

Per-player Storyteller controls live on the Storyteller Dashboard **PCs** tab (`dashboard/pc_sheet.ttslua` ops: damage, humanity, hunger, Desire, Torpor, Frenzy, blindfold, XP, Defer Auto-Seat / Defer Connect). The in-game PCs pop-out panel and XP popup were retired (TOR-721). Assume Connected per-seat simulated connect buttons sit in the Storyteller **Debug** column (`HUD_debugToggleSimulatedConnection`).

The original in-game panel spec below is kept for the damage/healing rules it defines; the button layout it describes no longer exists in TTS.

### Health & Willpower Controls

* **Health Tracker Display:** A `<Text>` object with the `text` attribute set to render a simplified version of the player's health tracker, using `O` for full boxes, `X` for aggravated damage, and `/` for superficial damage.
* **Aggravated Damage Control:** A red "▲" button and a red "▼" button, with a `<Text>` element separating them, displaying "+0" by default. Pressing the "▲" button should increase the value in this display by 1, and the aggravated damage value by 1. Pressing the "▼" button should decrease the value in this display by 1, (allowing negative numbers). Alone, these buttons should not change the player's state: This is simply a way for the Storyteller to set the amount of damage/healing that will be applied..
* **Superficial Damage Control:** Located horizontally on the same row as the Health Tracker Display and Aggravated Damage Control, a grey "▲" button and a grey "▼" button, with a `<Text>` element separating them, displaying "+0" by default. Pressing the "▲" button should increase the value in this display by 1, and the superficial damage value by 1. Pressing the "▼" button should decrease the value in this display by 1, (allowing negative numbers). Alone, these buttons should not change the player's state: This is simply a way for the Storyteller to set the amount of damage/healing that will be applied.
* **Apply Button:** Located horizontally on the same row as the Health Tracker Display, Aggravated Damage Control, and Superficial Damage Control, a green "Apply" button. Pressing this button should apply the current values in the Aggravated Damage Control and Superficial Damage Control to the player's state, and reset the displays to "+0".
* **Willpower Controls:** Located directly beneath the health controls described above, willpower controls should be presented in the same format.

#### Applying Superficial & Aggravated Damage

Globally-available functions for modifying player health and willpower trackers should be created in an appropriate library. These functions should accept a player reference (name, color, ID, or object), a number for superficial damage (negative for healing), and a number for aggravated damage (negative for healing). These functions should then apply the rules of Vampire: the Masquerade 5th Edition, along with the recorded data describing the player's current health/willpower state, to determine the new state of the player's health/willpower.

Generally, adding damage is simply a matter of increasing/decreasing the `"superficial"` or `"aggravated"` values in the player's state. However, there are some exceptions and special cases to consider:

* **Healing Exceeds Damage:** Damage values cannot be negative. If the amount of healing requested exceeds the amount of damage, the damage should be set to zero, with any excess healing ignored.
* **Total Damage Exceeds Total Boxes:** If the total amount of damage (i.e. `"superficial" + "aggravated"`) would exceed the total number of boxes in the player's health/willpower tracker (i.e. `"base" + "temp"`, after applying any conditions), the following steps should be followed:

1. **Apply All Possible Damage:** First, apply the maximum amount of damage possible to the player's health/willpower tracker (i.e. the amount that can be applied without exceeding the total number of boxes in the player's health/willpower tracker). At this point, all active boxes should be damage boxes (either aggravated or superficial). Track the amount of damage left over after this step.
2. **Convert Superficial to Aggravated:** For each point of excess damage (regardless of whether it is superficial or aggravated), convert one of the player's *existing* superficial damage boxes into an aggravated damage box, until the entire tracker is filled with aggravated damage boxes. Any excess damage after this point should be ignored.

##### Assigning & Removing Conditions After Applying Damage/Healing

Three conditions depend on the amount of damage a player has suffered to their Health and/or Willpower trackers:

* **Torpor:** A character gains the "Torpor" condition if the amount of Aggravated damage they have sustained to their Health tracker equals their current health tracker length (i.e. `"aggravated" = "base" + "temp"`). A player only loses the "Torpor" condition when the above is no longer true (i.e. they have been healed of at least one point of aggravated damage) *and* the Storyteller manually toggles the "Torpor" condition off.
* **Impaired Health**: A character gains the "Impaired Health" condition if the total amount of damage they have sustained to their Health tracker (regardless of type) equals their current health tracker length (i.e. `"superficial" + "aggravated" = "base" + "temp"`). A character loses the "Impaired Health" condition automatically when they receive enough healing such that the above is no longer true, OR if they receive the "Torpor" condition (which supercedes the "Impaired Health" condition).
* **Impaired Willpower**: A character gains the "Impaired Willpower" condition if the total amount of damage they have sustained to their Willpower tracker (regardless of type) equals their current willpower tracker length (i.e. `"superficial" + "aggravated" = "base" + "temp"`). A character loses the "Impaired Willpower" condition automatically when they receive enough healing such that the above is no longer true, OR if they receive the "Torpor" condition (which supercedes the "Impaired Willpower" condition).

These conditions are written to persisted state as **IDs only** (effects come from the registry at read time):

```lua
mechanics = {
  torpor = true,
  impairedHealth = true,
  impairedWillpower = true,
}
```

`Mechanics.reconcileDerivedForPlayer` runs after damage/heal (state only); the caller's **`Sync.player(color)`** drives HUD, lighting, sheets and the dashboard for that seat.

### Humanity Controls

* **Humanity Tracker Display:** A `<Text>` object with the `text` attribute set to render a simplified version of the player's humanity tracker, using `O` for full boxes, `_` for empty/unused boxes, and `*` for stains.
* **Stain Control:** A purple "▲" button and a purple "▼" button, with a `<Text>` element separating them, displaying "+0" by default. Pressing the "▲" button should increase the value in this display by 1, and the number of stains by 1. Pressing the "▼" button should decrease the value in this display by 1, (allowing negative numbers). Alone, these buttons should not change the player's state: This is simply a way for the Storyteller to set the number of stains that will be applied.
* **Apply Button:** Located horizontally on the same row as the Humanity Tracker Display and Stain Control, a purple "Apply" button. Pressing this button should apply the current values in the Stain Control to the player's state, and reset the displays to "+0".
* **Clear Button:** Located horizontally on the same row as the Stain Control, a purple "Clear" button. Pressing this button should clear all stains from the player's state, and reset the displays to "+0".
* **Humanity Control:** A black "▲" button and a black "▼" button. Clicking either immediately increases or decreses the player's Humanity score by 1 (no apply button or modifier displays are needed for this control).

#### Applying Stains

Stains should be applied as described in the section "##### Example: `stats.humanity`", above. When stain collision creates an impaired humanity box, **`impairedHumanity = true`** is set by derived reconcile; it clears automatically when stains no longer impair the track.

```lua
mechanics = {
  impairedHumanity = true,
}
```

### XP Controls

* **XP Tracker Display:** A `<Text>` object with the `text` attribute set to render the player's current XP level, as a number.
* **XP Control:** A blue "▲" button and a blue "▼" button, with a `<Text>` element separating them, displaying "+0" by default. Pressing the "▲" button should increase the value in this display by 1, and the player's XP level by 1. Pressing the "▼" button should decrease the value in this display by 1, (allowing negative numbers). Alone, these buttons should not change the player's state: This is simply a way for the Storyteller to set the player's XP level.
* **Apply Button:** Located horizontally on the same row as the XP Tracker Display and XP Control, a blue "Apply" button. Pressing this button should apply the current value in the XP Control to the player's state, and reset the display to "+0".

### Hunger Controls

* **Hunger Tracker Display:** A `<Text>` object showing the player's current Hunger (0–5).
* **Hunger Control:** Same interaction model as **XP Controls** (orange-themed buttons): ▲/▼ adjust a "+0" buffer only; **Apply** commits `stats.hunger` (clamped to allowed range) and resets the buffer to "+0".

### Torpor (Storyteller)

* **Torpor clear:** A per-row control (e.g. **Torpor** button) lets the Storyteller **clear** the `torpor` condition when appropriate. Automatic gains still apply when aggravated damage fills the health track; removal per chronicle rules may require healing **and** this manual clear.

### Complications conditions

Additional manual mechanic ids: `WPRerollLimit:2`, `WPRerollLimit:1`, `WPRefresh:low`, `WPRefresh:1`, `BestialNullBasicSuccess`, `BestialNullCrit`, `NoMessyReroll`, `ExpensiveMessyReroll`, `NoDisciplineBonus`. These use boolean persisted instances and remain until manually cleared. `noBloodSurge` is reused. Roll policy caps apply even when the configured reroll count is unlimited; a mandatory full reroll with a cap requires at most that many eligible dice. Basic Bestial cancellation targets 6–9 (normal before Hunger); critical cancellation targets only normal 10s. Original faces remain unchanged.
