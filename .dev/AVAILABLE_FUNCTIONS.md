# Available Functions Reference

## Agent Routing

Read this when:
- looking for an existing helper before adding new Lua code
- updating shared utility/function references
- reviewing duplicate helper implementations

Source of truth:
- `lib/util.ttslua`
- `core/*.ttslua`
- `lib/*.ttslua`

Verification:
- `rg -n "function [A-Za-z0-9_]+\\.|function U\\.|^[A-Za-z0-9_]+\\.[A-Za-z0-9_]+\\s*=\\s*function" core lib objects`
- verify any referenced function in source before relying on this document

Status: living function reference; useful for discovery, not a substitute for source reads.

**Purpose:** Living reference document listing available utility functions and reusable code patterns in the VTM5E module. **ALWAYS check this document before writing new code** to avoid duplicating existing functionality.

---

## Project tracking (Linear)

**Linear is primary project tracking.** Before starting feature work, check [RUNNING TASKLIST](RUNNING%20TASKLIST.md) and related `TOR-*` issues. When adding or completing functions tied to planned work, update Linear and the tasklist per [`.cursor/rules/toronto-rising-linear.mdc`](../.cursor/rules/toronto-rising-linear.mdc).

---

## IMPORTANT: Before Writing Code

**⚠️ CRITICAL:** Before implementing any new function or writing code that performs common operations:

1. **Check this document first** - Search for existing functions that might already do what you need
2. **Check the utilities library** (`lib/util.ttslua`) - It contains 75+ functions for common operations
3. **Check other modules** - State, lighting, main, `U.*` UI utilities, and Storyteller HUD modules may have relevant functions
4. **Only create new functions if no existing function meets your needs**

**Common mistakes to avoid:**

- ❌ Writing a custom `map` function when `U.map()` exists
- ❌ Writing a custom `filter` function when `U.filter()` exists
- ❌ Writing custom type checking when `U.Type()`, `U.isGameObject()`, etc. exist
- ❌ Writing custom table operations when utilities provide them
- ❌ Writing custom state access when `S.getStateVal()` / `S.setStateVal()` exist
- ❌ Hand-rolling `setPosition({ y = -200 })` + `setInvisibleTo({...})` when hiding objects — use `O.hideObject` / `O.restoreObject` (see [`docs/solutions/lua-hide-restore-policy.md`](../docs/solutions/lua-hide-restore-policy.md))

---

## 1. UTILITIES MODULE (`lib/util.ttslua`)

**Require:** `local U = require("lib.util")`

### 1.1 Table Operations

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.map(tb, func)` | Apply function to each element, return new table | `U.map({1,2,3}, function(x) return x*2 end)` |
| `U.iMap(tb, func)` | Map with index-aware function | Transform with position awareness |
| `U.filter(tb, func)` | Return elements where func returns true | `U.filter(objects, function(obj) return obj.tag == "Card" end)` |
| `U.find(tb, func)` | Return first element matching predicate | `U.find(objects, function(obj) return obj.guid == targetGuid end)` |
| `U.findIndex(tb, func)` | Return index of first matching element | Get position in list |
| `U.forEach(tb, func)` | Execute function for side effects | Iterate and call methods |
| `U.iForEach(tb, func)` | forEach with index parameter | Iterate with position |
| `U.keyMap(tb, keyFunc, valFunc)` | Transform both keys and values | Restructure table |
| `U.pluck(arr, func)` | Extract values from nested objects | Get all names from objects |
| `U.flatten(tb)` | Flatten nested table to single level | Combine arrays |
| `U.shuffle(arr)` | Randomize array in-place | Randomize player order |
| `U.concat(...)` | Concatenate multiple tables | Merge arrays |
| `U.slice(arr, iStart, iEnd)` | Extract subarray | Get subset |
| `U.merge(...)` | Deep merge multiple tables | Combine configs |
| `U.join(tb, delim)` | Join table values with delimiter | Create comma-separated string |
| `U.pop(arr)` | Remove and return last element | Queue operations |
| `U.push(elem, arr)` | Add element to end | Add to queue |
| `U.shift(arr)` | Remove and return first element | Queue operations |
| `U.unshift(elem, arr)` | Add element to beginning | Priority queue |
| `U.compact(tb)` | Remove nil/false values | Clean array |
| `U.reverse(tb)` | Reverse array in-place | Display in reverse order |
| `U.isIn(elem, tb)` | Check if element exists in table | Membership test |
| `U.invert(tb)` | Swap keys and values | Reverse lookup table |
| `U.getValues(tb)` | Extract all values | Get all entries |
| `U.getKeys(tb)` | Extract all keys | Get all identifiers |
| `U.count(T)` | Count table elements | Get length (handles nil) |
| `U.sumVals(tb)` | Sum numeric values in table | Calculate totals |

### 1.2 Seat spotlight refs (`L.LIGHTMODES` keys)

Use these instead of hand-rolled `string.sub` checks: the PC prefix `playerLight` is **11** characters (`sub(…, 1, 10)` was a latent bug that never matched).

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.lightRefIsPlayerSeat(lightRef)` | PC seat spotlight registry key | Gate custom lighting paths; seat presets use `U.applyLightingPreset` + `L.reconcileForPlayer` |
| `U.lightRefIsNpcSeat(lightRef)` | NPC seat spotlight key (`npcLight…`) | Same as player row for NPC seat rigs |
| `U.lightRefIsSeatSpotlight(lightRef)` | Player or NPC seat spotlight | `if U.lightRefIsSeatSpotlight(ref) then …` |

### 1.3 Type Checking & Validation

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.Type(val)` | Enhanced type checker (handles TTS Userdata) | `U.Type({}) == "table"` |
| `U.ToString(val)` | Safe string conversion (returns "NIL" for nil) | Debug output |
| `U.isGameObject(val)` | Check if value is a TTS Object | Validate object param |
| `U.isPlayer(val)` | Check if value is a TTS Player | Validate player param |
| `U.isInstance(val, super)` | Check if value is instance of type | Type inheritance check |
| `U.isArray(val)` | Check if table is array-like | Validate input format |
| `U.isFlipped(obj)` | Check if object is flipped | Orientation check |
| `U.Val(source, checkVal, testResult, errorMsg, params)` | Assert with custom error handling | Input validation |
| `U.Assert(source, val, typeOrTest, tableType, isSilent)` | Type/condition assertion | Runtime checks |
| `U.error(source, message, val)` | Error logging utility | Debugging |

### 1.4 Math & Numeric Utilities

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.pFloat(num)` | Round to 2 decimal places | Position precision |
| `U.pAngle(num, interval)` | Round angle to nearest interval (default 45°) | Snap rotations |
| `U.pRotation(rot, interval)` | Round rotation vector components | Orient objects |
| `U.round(num, sigDigits)` | Round to significant digits | Coordinate precision |
| `U.roundVector(vec, sigDigits)` | Round vector components | Position snap |
| `U.roundTableVals(tb, sigDigits)` | Round all numeric values in table | Clean data |
| `U.randBetween(min, max, isInt)` | Random number in range | Dice-like rolls |
| `U.cycle(val, min, max)` | Wrap value within range | Circular increments |
| `U.rotateAroundPoint(center, radius, angle, y)` | Calculate position rotated around center | Position objects in circle |
| `U.XYZToCylindrical(pos, center)` | Convert XYZ to cylindrical coords | Get angle/radius from position |
| `U.XYZToSpherical(pos, center)` | Convert XYZ to spherical coords | 3D angle calculations |
| `U.SphericalToXYZ(spherical, center)` | Convert spherical `{radius,angle,angle2}` to XYZ | Aim-centered light pose lerp |
| `U.Distance(pos1, pos2)` | 3D distance between points | Object proximity |
| `U.HorizontalDistance(pos1, pos2)` | Distance in XZ plane only | Table-top distance |
| `U.RotateToFrom(frameRefs, toAngle, fromAngle, origin)` | Rotate objects/frames in cylindrical coords | Rotate objects around point |

### 1.5 Object & Physics Utilities

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.findAboveObject(obj, testFunc, params)` | Physics cast upward, return matching objects | Find stacked cards |
| `U.findBelowObject(obj, testFunc, params)` | Physics cast downward | Find base object |
| `U.isObjectAbove(obj, testObj, params)` | Check if object is above another | Stack validation |
| `U.getScatterPosition(boundsOrPosOrObj, yShift, padPercentOrDiameter)` | Calculate random position within bounds | Random spawn |
| `U.getSnapPoints(board, coordsFilter, sortAxis)` | Get snap points with filtering | Board alignment |
| `U.findSnapPoint(snapPoints, pos, fuzziness)` | Find nearest snap point | Auto-align |
| `U.parsePosition(obj)` | Extract position from object/table | Position extraction |

### 1.6 Zone Utilities

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.getZoneBounds(zone)` | Get bounding box of zone | Zone size check |
| `U.isInside(zone, pos, ignoreY)` | Check if position is inside zone | Containment test |
| `U.getHandZone(color)` | Get player's hand zone | Access hand zone |
| `U.movePlayerHand(playerRef, position, rotation)` | Sole writer: always-instant rigid move of Hand Zone + in-hand cards. Parking (Y −200) stashes every loose owned `DisciplineCard` plus remaining in-hand cards into that PC's storage with `HeldCard`, waits for `putObject` absorption, then parks the empty zone. Any move to table height deals `HeldCard` / legacy `StashedHandCard` back (native `card.deal`, snap facing hand+180°), even if the zone never reached parked Y. Cards are never locked. Do not `setPosition` the zone first. | Table/Scatter layout / occupancy park |
| `U.stashOwnedDisciplineCards(color)` / `U.stashAllWorldDisciplineCards()` | Put loose `DisciplineCard`+`<Color>Card` objects into the owning storage with `HeldCard`. | Occupancy park, debug reset |
| `U.reconcileDisciplineCardsForColor` / `U.reconcileAllDisciplineCardHomes` | World rule: owned discipline cards live in that color's hand or storage; move strays by occupancy. | Connection checkpoint |
| `U.resetDisciplineHands` / `DEBUG.ResetDisciplineHands` | Debug: stash all loose discipline cards, wait for absorption, redeal `HeldCard`s to connected seats only, snap facing. HUD: **Reset Discipline Hands** under Sort Master Decks. | Storyteller Debug |

### 1.7 String & Data Utilities

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.split(inputstr, sep)` | Split string by delimiter | Parse CSV |
| `U.trim(s)` | Strip whitespace from both ends. Non-strings become `""`. Do not trim with one `"^%s*(.-)%s*$"` capture — MoonSharp raises "pattern too complex" on long GM Notes | `U.trim(obj.getGMNotes())` |
| `U.GetHex(color, newAlpha)` | Convert Color to hex string | UI color strings |

### 1.8 Tag Utilities

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.hasAnyTag(obj, tags)` | Check if object has any of specified tags | Tag filtering |
| `U.findTag(obj, tagList)` | Find matching tag from list | Tag matching |
| `U.findColorTag(obj)` | Extract player color from tags | Get owner color |

### 1.9 Time & Sequence Utilities (COROUTINE-BASED)

**⚠️ IMPORTANT:** These require `startLuaCoroutine(Global, "CoroutineName")` to work.

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.await(callback, testRef, opts?)` | One-shot after seconds \| pred \| object rest \| AND-table | Debounce, settle, light ready |
| `U.cancel(handle)` | Cancel a numeric `U.await` (`Wait.stop`) | Real-time ticker, roll cleanup |
| `U.scheduleAtOffsets(callback, offsetsSeconds)` | Same callback at multiple delays | Bootstrap retries in `Sync.full` |
| `U.chain(funcs, opts?)` | Dependent sequential steps; step **return** = wait before next (`return 2.5` = 2.5s; prefer over empty `U.await`) | Scene transitions, phase Advance, playbook HUMAN pauses |
| `U.stagger(funcs, timeDelay)` | Parallel fixed offsets (not dependent) | Staggered UI / lighting updates |

### 1.10 Animation & Interpolation Utilities

**⚠️ IMPORTANT:** These require coroutine context to work.

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.GetEasedPath(start, endVal, duration, ease, easeIntensity, coordinateSystem)` | Pre-compute eased path for PositionOrientationData | Generate orbit path |
| `U.Lerp(setFunc, paramStart, paramEnd, duration, isRotationLerp, easing)` | Interpolate value over time | Smooth position/rotation changes |
| `U.LerpPath(path, setFunc)` | Execute a pre-computed path | Apply eased path |
| `U.LerpDeferred(start, endVal, duration, ease, easeIntensity, coordinateSystem, setFunc)` | Execute deferred path with Object refs | Dynamic targets |
| `U.resolvePositionData(data, coordinateSystem, center)` | Convert coordinate data to XYZ | Debug/test utilities |
| `U.getObject(ref, isSilent?)` | Resolve object from GUID or object | `local obj = U.getObject("abc123")` |
| `U.setPositionSlow(obj, position, duration, easing, isColliding)` | Animate position smoothly | Slide object |
| `U.setRotationSlow(obj, rotation, duration, easing, isColliding)` | Animate rotation smoothly | Rotate object |
| `U.setScaleSlow(obj, scale, duration, easing)` | Animate scale smoothly | Grow/shrink object |

### 1.11 Lighting Utilities

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.changeLighting(params)` | Apply global lighting changes | Scene lighting |
| `L.SetColor(light, color)` | Set light color immediately | `L.SetColor(lightObj, Color.Red)` |
| `L.SetRange(light, range)` | Set light range immediately | `L.SetRange(lightObj, 30)` |
| `L.SetAngle(light, angle)` | Set light cone angle immediately | `L.SetAngle(lightObj, 45)` |
| `L.SetIntensity(light, intensity)` | Set light intensity immediately | `L.SetIntensity(lightObj, 12)` |
| `L.GetColor(light)` | Get light color | `local c = L.GetColor(lightObj)` |
| `L.GetRange(light)` | Get light range | `local r = L.GetRange(lightObj)` |
| `L.GetAngle(light)` | Get light cone angle | `local a = L.GetAngle(lightObj)` |
| `L.GetIntensity(light)` | Get light intensity | `local i = L.GetIntensity(lightObj)` |

### 1.12 Clone & Copy Utilities

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.clone(t, isDeepCloning)` | Deep copy table (handles Vectors) | Duplicate config tables |

### 1.13 Player & Network Utilities

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.getHost()` | Get host player color | Identify game host |
| `U.getUID(length)` | Generate unique identifier | Temporary IDs |

### 1.14 UI Utilities

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.splashUIElement(elemID, duration, delay)` | Flash/highlight UI element | Draw attention |

### 1.15 Debug & Logging Utilities

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.Alert(message, color)` | Print message to all/color | Broadcast notifications |
| `U.AlertGM(message, color)` | Print message to GM only | Private GM alerts |

---

## 2. STATE MODULE (`core/state.ttslua`)

**Require:** `local S = require("core.state")`

### Core Functions for State

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `S.InitializeGameState(saved_data)` | Load or create game state | Called in `onLoad` |
| `S.GetDefaultGameState()` | Return default state structure | Initialization |
| `S.getGameState(shouldSanitize)` | Get raw or save-safe state table; prefer nested access outside save/debug code. Save-safe (`true`) is **fail-open**: every top-level key round-trips unless ephemeral (`rollConcurrency`, `sceneTransition`, `lastLoadClockLabel`) or JSON-unsafe; special scrub for `playerData` / `lights` (TOR-433). | `S.getGameState(true)` in `onSave` |
| `S.setGameState(data)` | Set entire game state | Bulk state update |
| `S.getStateVal(...)` | Get nested state value safely | `S.getStateVal("sessionScene", "clock")` |
| `S.setStateVal(value, ...)` | Set nested state value safely | `S.setStateVal(clock, "sessionScene", "clock")` |
| `S.mergeDefaults(target, defaults)` | Merge default values into state | Ensure all keys exist |
| `S.resetGameState()` | Reset to defaults | New game |
| `S.validateState()` | Validate state structure | State integrity check |
| `S.setCurrentPhase(phase)` | Set game phase | Phase management |
| `S.isInPhase(phase)` | Check current phase | Conditional logic |

### Player-Specific Functions

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `S.getStorageID(player)` | Get steam_id for a Player object | Used internally for state keys |
| `S.getPlayerID(playerRef)` | Get player ID from player or color | `S.getPlayerID(Player.Brown)` or `S.getPlayerID("Red")` |
| `S.initNewPlayer(playerID, color, steamName)` | Initialize new player state, notify GM | Called when player selects seat |
| `S.getPlayerData(playerRef)` | Get player's state data | Access player state |
| `S.setPlayerVal(playerRef, key, value)` | Set player-specific value | `S.setPlayerVal("Red", "hunger", 3)` |
| `S.getPlayerVal(playerRef, key)` | Get player-specific value | `S.getPlayerVal("Red", "hunger")` |
| `S.mergePlayerData(statePlayerData)` | Merge player data with defaults | Player initialization |

### Canonical State Access Patterns

`gameState.playerData` is keyed by Steam ID, not seat color. Resolve a player ID before reading nested player state unless the value is the special hunger helper.

| Field | Read Pattern | Write Pattern |
| :--------- | :------------- | :--------------- |
| Hunger | `S.getPlayerVal(color, "hunger")` | `S.setPlayerVal(color, "hunger", value)` |
| Player stats | `local pid = S.getPlayerID(color); S.getStateVal("playerData", pid, "stats", "willpower", "superficial")` | `S.setStateVal(value, "playerData", pid, "stats", "willpower", "superficial")` |
| Player mechanics (persisted ids) | `S.getStateVal("playerData", pid, "mechanics", mechanicKey)` | `S.setStateVal(entry, "playerData", pid, "mechanics", mechanicKey)` — prefer `Mechanics.*` mutation APIs |
| Player HUD | `S.getStateVal("playerData", pid, "hud", "rollData", "active")` | `S.setStateVal(active, "playerData", pid, "hud", "rollData", "active")` |
| Player rolling light context | `S.getStateVal("playerData", pid, "lighting", "isRolling")` | `S.setStateVal(isRolling, "playerData", pid, "lighting", "isRolling")` |
| Scene lighting preset | `S.getStateVal("sessionScene", "lightingPresetKey")` | `S.setStateVal(presetKey, "sessionScene", "lightingPresetKey")` |

### Mechanics module (`core/mechanics.ttslua`)

**Require:** `local Mechanics = require("core.mechanics")`
**Guide:** `.dev/PC Data & Tracking/Conditions System Guide.md`

| Function | Description |
| :--------- | :------------- |
| `Mechanics.resolveForPlayer(playerID)` | Merged stat/HUD/lighting effects for presentation |
| `Mechanics.resolveRollPolicy(playerID)` | Merged roll policy (snapshot at roll initiate) |
| `EffectiveStats.forPlayer(playerID)` | One resolve pass; `trackerMax`, `dotRating`, `bloodPotencyDerived`, etc. |
| `EffectiveStats.forSeat(color)` | Seat-color convenience for roll paths |
| `EffectiveStats.trackerMaxFromStats(stats, statChanges, key)` | Pure helper (derive, tests) |
| `Mechanics.effectiveStatDelta(playerID, dotKey)` | Legacy: temp + condition delta for dot lines |
| `Mechanics.effectiveAggregateDelta(playerID, trackerKey)` | Legacy: temp + condition delta for trackers |
| `Mechanics.reconcileDerivedForPlayer(playerID, opts?)` | Recompute derived condition keys from stats; `opts.skipPresentation` leaves the `Sync.player` call to the caller |
| `Mechanics.reconcileHostedForSession(opts?)` | Apply hosted (`location` + `scene`) conditions for present PCs; pass `{ skipPresentation = true }` when caller runs `Sync.full` |
| `Mechanics.setManual(playerID, id, value)` | ST toggle manual condition |
| `Mechanics.setEvent(playerID, id, instance)` | Scene-driven event condition |
| `Mechanics.clear(playerID, id)` | Remove condition key |
| `Mechanics.afterChange(playerID)` | Resolves the seat color and calls `Sync.player` (the only per-seat presentation path) |

**Roll controller:** `RC.applyRollPolicyToActive(active)` seeds `rollOptions` from `active.rollPolicy`.

**Debug:** `DEBUG.printTable(value, label?)`, `DEBUG.dumpConditions(seatColor)`, `DEBUG.dumpRollPolicy(seatColor)`

---

## 4. LIGHTING MODULE (`core/lighting.ttslua`)

**Require:** `local L = require("core.lighting")`

### Core Functions for Lighting

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `L.InitLights()` | Reconcile lights from state on load; missing recorded mode defaults to `OFF` (or disables light + warns GM if `OFF` mode is undefined) | Setup function |
| `L.ResetLights()` | Reset all lights to defaults | Cleanup function |
| `L.reconcileLightRef(lightRef, transitionTime)` | Reconcile one registered light from state record (`gameState.lights[lightRef]`) | Targeted light resync |
| `L.SetLightMode(lightName, mode, player, transitionTime)` | Set light to predefined mode | Primary API |
| `L.LoadLights(lightNames, lightMode, transitionTime, playerRef)` | Apply light mode to named lights | Batch control |

---

## 4.1 OBJECTS MODULE (`core/objects.ttslua`)

**Require:** `local O = require("core.objects")` (Global / `core/*` / `lib/*` only — **not** object-hosted scripts).

**Policy:** [`docs/solutions/lua-hide-restore-policy.md`](../docs/solutions/lua-hide-restore-policy.md) — every off-table park at `C.HIDDEN_OBJECT_WORLD_Y` uses the hide/restore pair below.

### Hide / restore (mandatory for y = -200 hides)

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `O.hideObject(obj, opts?)` | Park at `C.HIDDEN_OBJECT_WORLD_Y`, lock, non-interactable, parked visibility, `HiddenObject` tag; optional `parkPosition`, `parkRotation`, `snapshotPosition` | `O.hideObject(bag, { snapshotPosition = restPos })` |
| `O.restoreObject(obj, opts?)` | Reveal: pose/lock/interactable from opts → `keepWorldPose` live pose → snapshot; active visibility from `C.HiddenObjects[guid]` | `O.restoreObject(page, { position = onPos, interactable = true })` / `O.restoreObject(chair, { keepWorldPose = true })` |
| `O.isHiddenObject(obj)` | True when object has `HiddenObject` tag | Guard before re-hide |
| `O.activeVisibilityForGuid(guid)` | Active-mode `setInvisibleTo` list from `C.HiddenObjects` or `{}` | Do not inline color lists at call sites |
| `O.noteHiddenObjectWorldXZ(obj)` | Sync snapshot X/Z after layout moved a hidden satellite | Seat layout after table change |
| `O.transferHideSnapshot(fromGuid, toGuid)` | Move snapshot when multi-state figurine GUID changes | Companion toggle state swap |

**Object scripts:** `Global.call("GlobalHideObject", { guid = … })` / `GlobalRestoreObject` — see `core/global_script.ttslua`.

### Signal fire / hunger smoke

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `O.SetSignalFireState(color, state, duration)` | Set a player's signal fire `"on"` or `"off"` (uses hide/restore internally) | `O.SetSignalFireState("Brown", "on", 0.2)` |
| `O.GetSignalFireState(color)` | Infer a player's signal fire state from its current height | `local state = O.GetSignalFireState("Brown")` |
| `O.ToggleSignalFireState(color, duration)` | Toggle a player's signal fire and return the new state | `local state = O.ToggleSignalFireState("Brown", 0.2)` |
| `O.SetHungerSmokeState(color, state, duration)` | Hunger smoke on/off (uses hide/restore internally) | `O.SetHungerSmokeState("Red", "off", 0)` |

### Locked / catalog hidden objects (startup)

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `O.ApplyLockedAndHiddenAtStartupGate()` | Apply `C.LockedObjects` + `C.HiddenObjects` visibility after load | Global startup readiness |
| `O.reconcilePcSeatHiddenObjectsFromState()` | PC seat catalog hide/restore per narrative presence (`C.HiddenObjects`) | NPC reconciler Step Four — absent seats bury at −200 |

---

## 5. SOUNDSCAPE MODULE (`core/soundscape.ttslua`)

**Require:** `local Soundscape = require("core.soundscape")`

### Core Functions for Soundscape

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `Soundscape.reconcileFromState(opts?)` | Reconcile live soundscape from persisted state; skips deferred apply when fingerprint unchanged unless `opts.force` | `Sync.full()` / `Sync.soundscape()`; `Soundscape.invalidateReconcileCache()` clears incremental memory |
| `Soundscape.markReconciledToCurrentState()` | Prime the reconcile fingerprint to the current `gameState.soundscape` **without** touching emitters — call after `applyContext` when the next `Sync.full` must not re-run the same fades | Library scene apply / location apply / scene presets after direct `applyContext` |
| `Soundscape.getState()` | Return current soundscape state | UI/debug state reads |
| `Soundscape.applyContext(context)` | Apply weather/site/calendar audio context; optional `appliedSiteKey` updates `soundscape.lastAppliedSiteKey`. `isSilent = true` mutes ambient lanes only (featured unchanged); `isSilent = false` clears that latch. `locationMusic`/`musicMood` `"none"` **suppresses** background music (site playlist none, e.g. Ravenwing). If both are non-none playlists, **only `musicMood` is applied** (one background crossfade). | `Soundscape.applyContext({ isIndoors = true, weather = "lightRain" })`, `Soundscape.applyContext({ isSilent = true })` |
| `Soundscape.contextFromSite(site, siteKey?)` | Build an applyContext table from a `C.Sites` row; optional `siteKey` stamps `appliedSiteKey` for Storyteller Location UI | `Soundscape.applyContext(Soundscape.contextFromSite(C.Sites.CLGrounds, "CLGrounds"))` |
| `Soundscape.mergeSessionSceneNarrativeIntoContext(sessionScene, base)` | Copy `sessionScene.soundscapeNarrative` fields into `base` (mutates `base`); used to merge site + narrative into **one** `applyContext` call | `StorytellerScenesPanel.applyActiveLibraryScene` |
| `Soundscape.applySessionSceneNarrativeOverrides(sessionScene)` | `mergeSessionSceneNarrativeIntoContext(sessionScene, {})` then `applyContext` | Scene import / partial narrative apply |
| `Soundscape.reapplyWeatherNaturalVolumes()` | Reapply indoor/outdoor multipliers to rain/wind emitters from stored natural volumes | After manual indoor toggle without swapping tracks |
| `Soundscape.getPlayingLanesForUi()` | Rows for Storyteller sliders (`music`, `location`, `featured`, `rain`, `wind`) with natural/applied volumes | `core/global_script.ttslua` sound panel refresh |
| `Soundscape.setStorytellerLaneVolume(laneId, volume01)` | Adjust `music` / `location` / `featured` / `rain` / `wind` / `thunder` lane gain | Location ambience is saved on that one clip. Music, featured, rain, and wind are saved on the playlist (`soundscape.trackVolumes`, global, never per scene), so every clip in it uses that level next time. A clip-only level is still used when the playlist has none. Weather lanes interpret the slider as **natural** volume; `thunder` scales each hit's catalog volume from the next hit |
| `Soundscape.setMusicMood(moodKey)` | Set trigger-based Storyteller music mood (currently only `main`) | `Soundscape.setMusicMood("main")` |
| `Soundscape.setLocationMusic(playlistKey)` | Set site-specific background music playlist | `Soundscape.setLocationMusic("CasaLoma")` |
| `Soundscape.playFeaturedMusic(featureKey)` | Play featured music on the dedicated lane | `Soundscape.playFeaturedMusic("TR_Loop")` |
| `Soundscape.stopFeaturedMusic(opts?)` | Stop the featured lane only; optional `{ fadeSeconds, resumeBackground }` | Intro/song cleanup; Intermission→Play uses `resumeBackground=false`. Default resume also restores location ambience (TOR-494). |
| `Soundscape.playSessionIntro(trackKey?, opts?)` | Play the Intermission→Play overture on Music C at full volume (`fadeSeconds` 0 = set gain to catalog volume before `playTriggerEffect`, no fade-in). Omit key to use `TR_SessionStart<sessionNum>` from the sound catalog (a missing track picks another session intro at random). Holds Main via `sessionIntroActive`. | `Soundscape.playSessionIntro(nil, { fadeSeconds = 0 })` |
| `Soundscape.describeSessionIntro()` | Probe Music C GUID, live trigger/loop names, and name vs index resolve | Console: `inspectSessionIntro()` |
| `Soundscape.stopSessionIntro(opts?)` | Silence Music C and clear the session-intro latch | Intermission enter / Spotlight silence |
| `Soundscape.finishSessionIntro()` | Clear the session-intro latch after the sting ends (does not cut the clip) | Play enter after 71s, before Main |
| `Soundscape.resumeBackgroundMusic()` | Restart saved mood/location **playlist** music context | After featured music; location ambience is restored separately via the featured pause flags |
| `Soundscape.setWeatherCondition(weatherKey)` | Set layered weather preset | `Soundscape.setWeatherCondition("thunderstorm")` |
| `Soundscape.setRainLayer(rainKey)` | Set rain loop directly | `Soundscape.setRainLayer("heavyRain")` |
| `Soundscape.setWindLayer(windKey)` | Set wind loop directly | `Soundscape.setWindLayer("whistlingWind1")` |
| `Soundscape.setThunderEnabled(isEnabled)` | Start/cancel scheduled thunder triggers | `Soundscape.setThunderEnabled(true)` |
| `Soundscape.triggerThunder(hitKey)` | Play one thunder trigger immediately | `Soundscape.triggerThunder("thunder1")` |
| `Soundscape.setLocationAudio(locationKey)` | Set site/location ambience loop | `Soundscape.setLocationAudio("sewers")` |
| `Soundscape.setIndoors(isIndoors)` | Apply indoor/outdoor weather ducking context | `Soundscape.setIndoors(true)` |
| `Soundscape.stopAll()` | Stop all channels with the silent loop | Emergency silence |
| `Soundscape.inspectEmitters()` | List hidden emitters, effects, and AudioSources | Debug verification |
| `Soundscape.validateEmitterHealth()` | One-shot health report for all configured soundscape GUIDs, tags, AudioSources, effects, volume control, and bundle metadata | Cold onboarding; `DEBUG.inspectSoundscapeAudio()`; Storyteller debug action |
| `Soundscape.recoverAfterTransition(opts?)` | Close a transition fade window; `{ reconcile = true }` also force-restores persisted soundscape intent after failure | `HUDBF.runStagedTransition` finalization |
| `Soundscape.testLayeredPlayback()` | Start music, weather, and location together | Live soundscape smoke test |

### Session explode (`core/session_explode.ttslua`)

**Require:** `local SessionExplode = require("core.session_explode")`

Play enter paints HUD behind the cover first (`Phases.armPlayHudBehindCover`, TOR-532), then applies OutdoorDim + seat lights (`Phases.applyPlayEnterNoSceneLights`, TOR-535) while the cover is still up. Seat lights snap instantly; Play enter then waits `C.SessionStartPlayEnterSettleSec` before the splash (TOR-536). `SessionExplode.playAttribute()` runs the tuned splash (TR_Loop fade is 4/3 of the scaled lead-in so Music C starts at about 25% loop volume). Phases **Quick Transition** calls `playAttribute(0)` (timeRatio 0, skip Music C). Wait `attributeSequenceDurationSec()` on the Play-enter chain.

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `SessionExplode.resolveAnimationData()` | `introKey` + `songDuration` for current `sessionNum` from catalog key `TR_SessionStart<sessionNum>`; missing key picks a random existing session-intro track | Play enter / `playAttribute` |
| `Phases.armPlayHudBehindCover(_ctx)` | Paint game-state overlay + player HUD/overlays while the global cover is still up | Play enter after `showGlobalBlindfold` (TOR-532) |
| `SessionExplode.playAttribute(songDuration?)` | Start the splash. Hides Host `adminControls` and `panel_STcamera` for the duration (TOR-596). Nil uses the catalog track `TR_SessionStart<sessionNum>` (duration from that entry; a missing track picks another at random) and refreshes the session splash images. `0` is Quick Transition (timeRatio 0, skip Music C). | Default Play enter after lights; Quick Transition passes `0` |
| `SessionExplode.attributeSongLeadInSec(songDuration?)` | Seconds from splash start until Music C (`ATTRIBUTE_SONG_START_DELAY * timeRatio`) | Music C delay; loop fade is this divided by 0.75 |
| `SessionExplode.fadeIntermissionLoopForAttributeIntro(songDuration?)` | Start TR_Loop fade lasting `leadIn / 0.75` so Music C begins at ~25% loop volume | Called from `playAttribute` |
| `SessionExplode.attributeSequenceDurationSec(songDuration?)` | Wall-clock seconds Play enter should wait after `playAttribute()` | Play enter return value |
| `SessionExplode.maxPlayEnterWaitSec()` | Catalog-length splash wait for Advance `U.chain` maxWait | `Phases.advanceTo` |
| `SessionExplode.resetLayers()` | Opaque session cover; splash panels inactive; splash images opaque white (attribute-path ready under inactive parents); title panels black; restore Host camera/seat chrome | Intermission show |
| `SessionExplode.cancel()` | Stop an in-flight splash (does not snap attrs) and restore Host camera/seat chrome | Play exit; `HUD_clearLoadingOverlay` |
| `DEBUG.resetToIntermission()` | Snap to Intermission: session cover + TR_Loop; aborts an in-flight Play intro. Does not move tables/skyboxes. | Host console: re-test Intermission→Play Advance |

### Chronicle weather (`lib/chronicle_weather.ttslua`)

**Require:** `local ChronicleWeather = require("lib.chronicle_weather")`
**Data:** `npm run weather:import` reads the Toronto Rising sheet's `WEATHER` tab into `lib/tr_weather_schedule.ttslua` (`TRWeatherSchedule.DATA` with five-character hourly codes).

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `ChronicleWeather.getCode(month, day, hour)` | Returns five-character code + month `avgTemp`, or `nil` | Debug schedule lookup |
| `ChronicleWeather.parseCode(code, avgTemp)` | Parses code via `C.WEATHER` → rain/wind keys, HUD strings, `tempC`/`tempF` | Unit-style inspection |
| `ChronicleWeather.resolveForClock(month, day, hour)` | `getCode` + `parseCode` combined | HUD + audio derivation |
| `ChronicleWeather.applyHudAudioOverrides(resolved)` | When `chronicleWeatherManualHold`, maps live soundscape rain/wind/thunder to `C.WEATHER_AUDIO_OVERRIDES` HUD text | Scene weather lock (authored weather trio) |
| `ChronicleWeather.resolveHudForClock(month, day, hour)` | `resolveForClock` + `applyHudAudioOverrides` for overlay | `GameStateOverlay.reconcileWeatherFromState` |
| `ChronicleWeather.getRow(month, day, hour)` | Returns `{ wind, rain, thunder }` layer keys for that hour or `nil` | Legacy inspect shape |
| `ChronicleWeather.shouldAutoApply()` | Currently always `true` (gates removed); reserved for future hold/follow wiring | Rarely called directly |
| `ChronicleWeather.applyScheduledWeather(opts)` | Resolves schedule, sets `soundscape.weather` to `"none"`, applies rain/wind/thunder via `Soundscape.set*`; on **full success** primes `Soundscape.markReconciledToCurrentState`; on **partial failure** calls `invalidateReconcileCache`; returns `ok`, `message`, `outcome` (`"skipped"` \| `"applied"` \| `"partial"`); `opts.force` | `local ok, msg, outcome = ChronicleWeather.applyScheduledWeather({ force = true })` |

### Narrative calendar (`lib/narrative_calendar.ttslua`)

**Require:** `local NarrativeCalendar = require("lib.narrative_calendar")`
In-fiction Y/M/D/h/m arithmetic (leap-aware; no DST). Used by TOR-401 travel Apply and TOR-222 clock lerp.

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `NarrativeCalendar.isLeapYear(year)` | Gregorian leap | Feb 29 checks |
| `NarrativeCalendar.daysInMonth(year, month)` | 28–31 (29 in leap Feb) | DOM clamp |
| `NarrativeCalendar.addMinutes(dt, delta)` | Rollover across days/months/years | NOW+N travel; minute/hour jumps |
| `NarrativeCalendar.addMonths(dt, delta)` | Same DOM or clamp to month length | Month grid |
| `NarrativeCalendar.addYears(dt, delta)` | Same month/day or clamp (Feb 29→28) | Year Go |
| `NarrativeCalendar.toAbsoluteMinutes(dt)` | Minutes since year-1 epoch | Lerp scrub |
| `NarrativeCalendar.fromAbsoluteMinutes(n)` | Inverse of `toAbsoluteMinutes` | Lerp scrub |

### Toronto sunrise / sunset (`lib/toronto_sun.ttslua`)

**Require:** `local TorontoSun = require("lib.toronto_sun")`
Rough geometric sunrise/sunset for Toronto (~43.65°N, 79.38°W). Fixed Eastern Standard (UTC−5 / −75° meridian); **no DST** (matches narrative clock). Not civil twilight — use `deltaMinutes` / `offset` for worry windows. Scenes panel dusk/dawn UI is **TOR-222**, not this module.

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `TorontoSun.estimate(month, day)` | `{ sunrise = {hour, minute}, sunset = {hour, minute} }` | Dusk/dawn labels; land-at-dusk+1h targets |
| `TorontoSun.offset(month, day, anchor, deltaMinutes)` | Clock at `"sunrise"` / `"sunset"` ± minutes | Absolute dawn−N / dusk+N targets |
| `TorontoSun.addMinutes(hm, deltaMinutes)` | Wrap `{hour, minute}` by minute delta | Shared by `offset` |

### Narrative clock lerp (`core/narrative_clock_lerp.ttslua`)

**Require:** `local NarrativeClockLerp = require("core.narrative_clock_lerp")`
Animated Scene Time jumps (TOR-222 / TOR-470). Mid-lerp: overlay date/time text only. Present day / weather / `Sync.full` / Scenes panel clock fields on settle. Duration + `ease` (`cubic`/`quint`/`expo`) from `C.CLOCK_LERP`. Tick interval defaults to every frame (`tickSeconds = 0`); overridable via DEBUG. Live scene required (`SceneLibrary.hasLiveSceneOnTable`).

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `NarrativeClockLerp.isActive()` | Mid-lerp lock | Ignore month/Apply/Set/RT while true |
| `NarrativeClockLerp.setPanelHooks(hooks)` | Register panel `onSettled` (avoids circular require; mid-lerp is overlay-only) | Called by `storyteller_scenes_panel` at load |
| `NarrativeClockLerp.getTickSeconds()` | Effective tick (`"frame"` or seconds) | DEBUG / inspect |
| `NarrativeClockLerp.setTickSeconds(s)` | Runtime override; `nil` restores constant; `0`/`"frame"` = every frame | `DEBUG.setClockLerpTickSeconds(0.05)` |
| `NarrativeClockLerp.resolveDeltaTarget(start, unit, amount, forward)` | Minutes/hours keep H:M; days+ land dusk+1h; may pass present day (tryAdvance on settle) | Delta grid |
| `NarrativeClockLerp.resolveDawnDuskTarget(start, minutes, towardDawn)` | Dawn−N / dusk+N on **current night block** (pre-sunrise → prior dusk / today's dawn; else dusk today / next dawn) | Sun grid L/R |
| `NarrativeClockLerp.resolveYearGoTarget(start, raw, isRightClick)` | Years Go: ≥1000 absolute; 0–999 unsigned delta (R=−); signed never flips | Year Go L/R |
| `NarrativeClockLerp.resolveYearTarget(start, year)` | Same month/day (Feb 29→28) then dusk+1h | Year Go |
| `NarrativeClockLerp.startToTarget(targetDt)` | Ease scrub overlay; settle side effects. Zero-delta → `false, err` (no Sync.full; TOR-418) | After resolve* |

**Debug:** `DEBUG.setClockLerpTickSeconds(secondsOrNil)`, `DEBUG.getClockLerpTickSeconds()`

---

## 5b. SYNC ORCHESTRATOR (`core/sync.ttslua`)

**Require:** `local Sync = require("core.sync")`

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `Sync.full(opts?)` | Orchestrate scene + soundscape + seat presentation + UI; `opts.force == true` bypasses fingerprints and runs full `UpdateUIDisplays` | Debug **Sync All (force)**; routine paths omit `force` |
| `Sync.player(color, opts?)` | **The** per-seat announcer: lighting, HUD, overlays, dice-bag visibility, CSHEET pages (slice-fingerprinted), PCs panel row (only while visible), dashboard push; `opts.forceOverlays` clears the seat's overlay cache first | Call once per touched seat after state-only mutations; hunger changes pass `{ forceOverlays = true }` |
| `Sync.ui(delta?)` | Passthrough to `UpdateUIDisplays` | Targeted UI deltas |
| `Sync.soundscape(opts?)` | `Soundscape.reconcileFromState(opts)` | Audio-focused repair |

---

## 6. MAIN MODULE (`core/main.ttslua`)

**Require:** `local M = require("core.main")`

### Core Functions for Main

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `M.onLoad()` | Main initialization | Setup sequence |
| `M.setupPlayers()` | Promote players + load-time Steam seat assign (TOR-345) | Bootstrap |
| `M.tryAutoAssignSeatFromChronicle(colorOrPlayer, opts?)` | Steam ID → chronicle color (ST → Black; else White) | Connect / seat assign |
| `M.assignAllConnectedSeatsFromChronicle()` | Assign all connected players from chronicle (two-pass) | Load-time seat assign |
| `M.manualAssignSeatForColor(color)` | Manual Auto-Seat for a PC row (Steam ID from `C.PlayerData`) | ST PCs panel (TOR-428) |
| `M.manualRunPlayerConnect(color)` | Manual Connect: force-run `onPlayerConnect` for that PC (bypasses Defer Connect) | ST PCs panel (TOR-430) |
| `M.forPlayers(func)` | Iterate over all players | DRY pattern |
| `M.advancePhase(newPhase)` | Lifecycle transition via `core.phases` (enter/exit registries) | `M.advancePhase(C.Phases.PLAY)` |
| `M.advancePhaseNext()` | Advance one step in `C.PhaseSequence` | Storyteller Dashboard `phaseAdvance` op |
| `M.setPlaySubPhase(sub)` | Free switch Main/Downtime/Memoriam during Play | Scene apply / end, Memoriam enter / leave |
| `M.syncPhase()` | Log/align UI with `currentPhase` + `playSubPhase` | Load / after advance |
| `M.setCamera(player, cameraMode, lookAtPos)` | LookAt the preset (or custom position), then `setCameraMode("ThirdPerson")`. Cancels a pending overlay FirstPerson settle. Overlay right-click stage look is `M.lookAtNPC`. | Cinematic control |
| `M.lookAtNPC(player, npcPositionVector)` | Elevated default lookAt, yaw toward a staged figurine, then FirstPerson after 0.25s (overlay camera right-click) | Stage look (TOR-538 / TOR-562 / TOR-594) |
| `M.onObjectDrop(playerColor, droppedObject, zone)` | Handle object drops | Event delegation |
| `M.onPlayerAction(playerColor, action, clickState)` | Handle player actions | Custom hotkeys |

---

## 7. UI UTILITIES (`lib/util.ttslua`)

**Require:** `local U = require("lib.util")`

General-purpose UI helpers (system-agnostic). Prefer **`U.setAttribute` / `U.setAttributes`** for buttons — TTS can reset button styling when attributes are set one at a time; these wrappers restore key fields by setting them together.

### Button-safe attributes and flashes

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.setAttribute(elemID, attr, val)` | Set one attribute; preserves button color/textSize/textColor when needed | `U.setAttribute("myButton", "text", "OK")` |
| `U.setAttributes(elemID, attrs)` | Set many attributes; same button preservation | `U.setAttributes("btn", { text = "Go", fontSize = 18 })` |
| `U.UISet(...)` / Global `UISet` | Batch element ids and/or object GUIDs; optional `#`-style sequence map (cartesian if several keys) onto `setAttributes` | `UISet("dot_rc_#_@", { image = "dot_yellow" }, { ["#"] = { 1, 2 }, ["@"] = { "L", "R" } })` |
| `U.isButton(elemID)` | True if element has click handlers | Guards / branching |
| `U.splashUIElement(elemID, duration, delay)` | Show element briefly then hide | Notifications |

### Collapse / expand (`active` + `toggleElem_<id>`)

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.toggleXmlElement(elemID, button)` | Toggle `active`; syncs `toggleElem_<elemID>` text ► / ▼ | Panel sections |
| `U.showXmlElement(elemID)` | Force expanded (`active`) | Open section |
| `U.hideXmlElement(elemID)` | Force collapsed (`active`) | Close section |
| `U.isXmlElementExpanded(elemID)` | Whether `active` reads as true | State checks |

### Audience visibility (`visibility` attribute — TOR-444)

Distinct from `active`. Empty audience serializes as `U.VISIBILITY_EMPTY_SENTINEL` (`"Blue"` — unused PC seat). Do not write TTS team `None` for empty (TOR-462). If `visibility` is missing or blank (TTS unrestricted / remount unread), `setVisibleTo` / `showTo` / `hideFrom` always rewrite.

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `U.VISIBILITY_EMPTY_SENTINEL` | `"Blue"` — empty-audience write target | Docs / asserts |
| `U.setVisibleTo(elemID, colorsOrString)` | Absolute audience replace; missing/blank live visibility always rewritten | Seat reveal / shared panels |
| `U.showTo(elemID, color)` / `U.hideFrom(elemID, color)` | Add/remove one color; heal missing/blank attr first | Open/close shared ref for one seat |
| `U.parseVisibilityAudience` / `U.serializeVisibilityAudience` | Parse/format `Red\|Orange`; empty ↔ sentinel | Lua-side audience sets |
| `U.getVisibilityAudience(elemID)` | Read live attribute into token list | Debug / reconcile |

### Global UI `InputField` text

Do not use `UI.getValue` / `UI.getAttribute(id, "text")` to read typed `InputField` content. Use **`onValueChanged` / `onEndEdit`**, stash the callback **`value`**, and prefill with **`U.setAttribute(id, "text", ...)`** (see `uiSetInputField` in `core/roll_ui.ttslua`). Full checklist: [`.dev/SOLVING ISSUES & DEBUGGING.md`](SOLVING%20ISSUES%20&%20DEBUGGING.md) section *Global UI `InputField` — typed text*.

TTS also exposes **`UI.setAttributes`** natively; use **`U.setAttributes`** when the target may be a **Button**. Prefer **`UISet` / `U.UISet`** when you need one call to hit many element ids, many object GUIDs, or a `#`-style id sequence (Global alias is set in `core/global_script.ttslua` after `lib.util` loads).

### Storyteller HUD toolbar (not in `lib/`)

**Require:** `local StorytellerPanelUI = require("core.storyteller_panel_ui")`

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `StorytellerPanelUI.selectStorytellerPanel(panelKey, forceOpen?)` | Mutually exclusive bottom-bar panels; optional `forceOpen` skips “click same tab to close” | `StorytellerPanelUI.selectStorytellerPanel("npcs")` |
| `StorytellerPanelUI.isPanelVisible(panelKey)` | True only when the toolbar body, content area and that panel are all active; errors on an unknown key. Guards the PCs row, Stats, Projects and Scenes paints | `if not StorytellerPanelUI.isPanelVisible("pcs") then return end` |
| `StorytellerPanelUI.selectedPanelKey()` | Currently selected panel key, or nil | Reopen paint after the toolbar hotkey |

### Storyteller Dashboard push (`dashboard/push.ttslua`, Global only)

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `DashPush.seat(color)` | Emits the slim seat snapshot through the `<@DASHBOARD@>` console route when it differs from the last one emitted. Called by `Sync.player`; do not call from mutation sites | (internal to `Sync.player`) |
| `DashPush.projects()` | Pushes the current Projects snapshot so the Dashboard does not executeLua a refetch | `Projects.refreshAfterMutation` |
| `DashPush.markWorldDirty(slices)` | Marks world slices (`phase`, `scene`, `clock`, `soundscape`, `seats`, `rolls`) for one coalesced push 0.25 s later; unchanged slices are skipped; errors on an unknown slice. Only needed where a mutation bypasses `UpdateUIDisplays` | `require("dashboard.push").markWorldDirty({ seats = true })` |
| `DashPush.markAllWorldDirty()` | Marks every world slice (full `UpdateUIDisplays`) | (internal to `UpdateUIDisplays`) |

### Storyteller Dashboard world slices (`dashboard/world_snapshot.ttslua`, Global only)

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `W.build(slice)` | Builds one world slice table from `gameState` (read-only) | `W.build("clock")` |
| `W.snapshot()` | All slices keyed by topic | `GlobalDashboardWorldSnapshot` |
| `GlobalDashboardWorldSnapshot()` | Execute-lua entry: JSON of every slice with `ok = true`, or the loading refusal JSON | Dashboard `refreshWorldSnapshot()` |

### Storyteller Dashboard rolls (`dashboard/rolls.ttslua`, Global only)

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `Rolls.apply(jsonText)` | Runs one roll op or an array of ops (list at the top of the file) and marks the `rolls` slice; returns `{ ok, error? }` JSON | `GlobalDashboardRollsApply` |
| `Rolls.optionsJson(color)` | The TTS roll options modal's starting values for one PC seat, as JSON | `GlobalDashboardRollOptions` |
| `Rolls.werewolfKeys()` / `Rolls.oblivionSeats()` | Werewolf NPC keys (`werewolf = true` in `lib/npcs_data`) / PC seats with an Oblivion-Rouse bag | `rolls` slice builder |

---

## 8. SCENES MODULE (`core/scenes.ttslua`)

**Require:** `local Scenes = require("core.scenes")`

### Core Functions for Scenes

| Function | Description | Usage Example |
| :--------- | :------------- | :--------------- |
| `Scenes.reconcileFromState(opts?)` | Apply ambient lighting from `sessionScene.lightingPresetKey` (`C.LightModes`); skips when the fingerprint is unchanged unless `opts.force` | `Scenes.invalidateReconcileCache()` clears incremental memory |
| `Scenes.resolveLightingPresetFromState()` | Resolved preset table, key, and source (Intermission dark / no-location default / `lightingPresetKey` / default) | Debug logging |
| `Scenes.getCurrentScene()` | Scene label (`default` / `dark` / `standard` / `bright`) | Debug prints |
| `Scenes.resetScene()` | State only: label back to `default` (Reset Game) | `HUD_resetGame` |

---

## 9. CONSTANTS MODULE (`lib/constants.ttslua`)

**Require:** `local C = require("lib.constants")`

### Available Constants

- `C.PlayerColors` - Array of player colors
- `C.StorytellerID` - Hard-coded Storyteller Steam ID. Other IDs extracted on seat selection
- `C.PlayerData` - Static player character data (merged with state on load)
- `C.Clans` - VTM5E clan names
- `C.Disciplines` - VTM5E discipline names
- `C.Phases` - Top-level phase constants (INTERMISSION, PLAY, SPOTLIGHT, END); see also `C.PlaySubPhases` / `C.PhaseSequence` (TOR-143)
- `C.UI_IDS` - UI element ID constants
- `C.MAX_HUNGER` - Maximum hunger value (5, VTM5E scale is 0-5)
- `C.DICE_SUCCESS_THRESHOLD` - Dice success threshold (6)
- `C.DICE_CRITICAL_SUCCESS_VALUE` - Critical success value (10)
- `C.StorytellerColor` - Storyteller/GM player color
- `C.CameraAngles` - Camera preset positions (placeholder structure)
- `C.LightModes` - Scene lighting presets (`IndoorBright`, `OutdoorDim`, …). Chronicle location presets (`Indoor*` / `Outdoor*` / `Underground*` / `Memoriam*`) use `ambient_intensity = 0`, `ambient_type = 1`, and transfer fill to directional overhead via `light_intensity` plus `setLightColor` (amber / cool moonlight / pale green tints via `chronicleOverheadPreset` in `lib/constants.ttslua`). Table spotlights use explicit `spotlights` maps via `chronicleSpotlights`. Darkness is expressed by low `light_intensity` and/or `"OFF"` spotlight entries — preset key suffixes (e.g. `IndoorDark`) do not auto-disable seat lights. When `sessionScene.siteKey` is absent, reconcilers apply `C.DefaultNoLocationLightingPresetKey` (`OutdoorDim`) via `Scenes.syncSessionLightingPresetForLocation` / `Scenes.resolveLightingPresetFromState`.
- `G.GUIDS` - Placeholder GUIDs for TTS objects (in `lib/guids.ttslua`)

---

## Quick Reference by Task

### Need to iterate over a table?

→ Use `U.map()`, `U.forEach()`, `U.filter()`, `U.find()`

### Need to check object types?

→ Use `U.Type()`, `U.isGameObject()`, `U.isPlayer()`, `U.isArray()`

### Need to access game state?

→ Use `S.getStateVal()` / `S.setStateVal()` for exact schema paths. Use `S.getPlayerID(color)` before nested `playerData` paths. Use `S.getPlayerVal()` / `S.setPlayerVal()` for `hunger` only.

### Need to query objects in a TTS Hand Zone or bounds?

→ Use `U.getHandZone(color)`, `U.getZoneBounds()`, `U.isInside()`

### Need to change lighting?

→ Use `L.SetLightMode()`, `U.changeLighting()`

### Need to animate objects?

→ Use `U.setPositionSlow()`, `U.setRotationSlow()`, `U.setScaleSlow()`, `U.Lerp()`

### Need to control signal fires?

→ Use `O.SetSignalFireState()`, `O.GetSignalFireState()`, `O.ToggleSignalFireState()`

### Need to wait for conditions?

→ Use `U.await()`, `U.cancel()`, `U.scheduleAtOffsets()`, `U.chain()`, `U.stagger()` — not raw `Wait.time` / `Wait.condition` (see `docs/solutions/lua-wait-api-policy.md`)

### Need to manipulate UI?

→ Use `U.toggleXmlElement()` / `U.setAttributes()`, `U.splashUIElement()`; Storyteller tab bar → `StorytellerPanelUI.selectStorytellerPanel()`

### Need to work with players?

→ Use `M.forPlayers()`, `U.getHost()`, `S.getPlayerData()`

### Need to work with tags?

→ Use `U.hasAnyTag()`, `U.findTag()`, `U.findColorTag()`

### Need to work with math/numbers?

→ Use `U.round()`, `U.pFloat()`, `U.pAngle()`, `U.randBetween()`, `U.cycle()`

### Need to work with strings?

→ Use `U.split()`, `U.join()`, `U.ToString()`, `U.GetHex()`

### Need to work with tables?

→ Use `U.merge()`, `U.clone()`, `U.flatten()`, `U.concat()`, `U.invert()`

### Need to debug/log?

→ Use `U.Alert()`, `U.AlertGM()`, `U.error()`

---

## Maintenance

**MANDATORY (see `AGENTS.md` and `.cursor/rules/toronto-rising-development.mdc`):** Keep this file aligned with the codebase **in the same change** — do not wait for a separate doc request.

**This document must be updated when:**

- New functions are added to any module
- Functions are removed or renamed
- Function signatures change significantly
- New modules are created with reusable functions

**Update process:**

1. Add new functions to the appropriate section
2. Update the "Quick Reference by Task" section if needed
3. Update the "Last Updated" date at the top
4. Commit the changes

---

**Related Documentation:**

- `lib/util.ttslua` - Source code for utilities module
- `core/state.ttslua` - Source code for state module
- `core/lighting.ttslua` - Source code for lighting module
- `core/main.ttslua` - Source code for main module
- `core/storyteller_panel_ui.ttslua` - Storyteller toolbar mutually exclusive panels
