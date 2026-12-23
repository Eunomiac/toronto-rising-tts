# Hide / restore objects (Toronto Rising TTS)

## Severity

**Mandatory contract for every off-table park at `y = C.HIDDEN_OBJECT_WORLD_Y` (-200).** Do not hand-roll `setPosition({ y = -200 })`, inline `setInvisibleTo({...})`, or parallel lock/interactable toggles for “hide this object from play.”

Always-on rule: [`.cursor/rules/toronto-rising-hide-restore.mdc`](../../.cursor/rules/toronto-rising-hide-restore.mdc).

## Goal

One pair of functions owns the full hide protocol and the matching restore path:

| Concern | Hide (`O.hideObject`) | Restore (`O.restoreObject`) |
| --- | --- | --- |
| World Y | Park at `C.HIDDEN_OBJECT_WORLD_Y` (default: same X/Z) | Caller `opts.position` → `keepWorldPose` live pose → snapshot → stay put |
| Lock | `setLock(true)` | `opts.locked` → `C.ClickableSeatControls` / `C.LockedObjects` (`true`) → snapshot |
| Interactable | `false` | `opts.interactable` → `C.ClickableSeatControls` / `C.LockedObjects` → snapshot → `true` |
| Visibility (parked) | All viewer colors (PC seats + White/Grey/Black) | — |
| Visibility (active) | — | Always `C.HiddenObjects[guid]` when catalogued; else snapshot / `{}` |
| Tag | Add `HiddenObject` | Remove `HiddenObject` |
| State snapshot | Write `gameState.hiddenObjects[guid]` once (fallback restore) | Clear snapshot after restore |

**Source of truth:** `core/objects.ttslua` (`O.hideObject`, `O.restoreObject`, `O.isHiddenObject`, `O.activeVisibilityForGuid`, `O.applyActiveVisibility`, `O.noteHiddenObjectWorldXZ`, `O.transferHideSnapshot`).

**Constant:** `C.HIDDEN_OBJECT_WORLD_Y` in `lib/constants.ttslua`.

Session-start save 9001 also packs `C.StagedObjects` into the bag `G.GUIDS.HIDDEN_STORAGE`. Onboarding step 2 shows anything that was not hidden, parks the entries marked `true` that were hidden, and leaves the hidden `false` entries in the bag. Play-as-NPC face sheets (`CSHEET_NPC_*`) are in that last group: they stay packed until the first assign takes them out. After that they hide and restore in the world. `O.showGuid` still takes an NPC sheet out when that seat's PC client is disconnected, because the tile is not part of the packed PC pile. Player sheet pages are the exception: pages 1 and 2 are always placed on the table, and pages 3 and later are always parked under the table. `O.hideGuid` treats an object already in that bag as already hidden. `O.showGuid` takes it out and then runs the normal restore. The startup seat-light wait treats a seat light that is still in that bag as not missing, because `getObjectFromGUID` cannot see it until something shows it. Refresh HUD, the third onboarding step, reapplies page 4's UI after the sheets have left the bag, so its portraits bind once their image files have downloaded. Startup lock checks and the complications deck check treat an object that is still in that bag as stored, not missing. The offline deck build looks for the two source decks on the table or inside that bag, and writes a rebuild back into the same place. Entering Spotlight takes the packed stand-in figurines and lights out of the bag and puts them on the stage. Do not put those objects back under the table by hand.

## When to use (mandatory)

Use `O.hideObject` / `O.restoreObject` when code would otherwise:

- Move an object to `y = -200` (or any off-table stash Y used as a hide)
- Lock + disable + hide from players as a unit (bags, drawers, markers, absent piles, scatter hide-list, etc.)
- Apply `ObjectPositions` / CSHEET `isHidden == true` poses

## API (Global / object scripts)

### Global chunk

```lua
local O = require("core.objects")

O.hideObject(obj, {
  parkPosition = { x, y, z },      -- optional; default: live X/Z + HIDDEN_Y
  parkRotation = { x, y, z },      -- optional
  snapshotPosition = { x, y, z },  -- optional; when live Y is already parked
})

O.restoreObject(obj, {
  position = { x, y, z },          -- preferred restore authority when known
  rotation = { x, y, z },
  locked = true|false,
  interactable = true|false,
})
```

### Object-hosted scripts (bundle-safe)

**Never** `require("core.objects")` from object VMs. Route through Global:

```lua
Global.call("GlobalHideObject", { guid = obj.getGUID(), parkPosition = ... })
Global.call("GlobalRestoreObject", { guid = obj.getGUID(), position = ... })
```

Calibrated examples: `lib/csheet_pose.ttslua`, `ui/ui_csheet_core.ttslua`.

## Restore merge order

When `O.restoreObject` runs, each field resolves in this order (first win):

1. **Caller `opts`** (`position`, `rotation`, `locked`, `interactable`)
2. **`opts.keepWorldPose`** — if true, fill missing pose from the object’s live `getPosition` / `getRotation` (unhide after layout already placed it; do not replay the hide snapshot)
3. **Catalogs** — `C.ClickableSeatControls` forces `locked = true` and `interactable = true` (sheets, bags, candles stay clickable but not pickable). `C.LockedObjects` forces `locked = true` and `interactable = false` when not clickable. Catalog lock/interactable win over a stale hide snapshot. **`C.HiddenObjects[guid]` always wins for active visibility** when the GUID is catalogued
4. **`gameState.hiddenObjects[guid]` snapshot** (`position` / `invisibleTo` / `locked` when no catalog)
5. **Defaults** — `{}` (visible to all); interactable `true` unless locked catalog says otherwise; lock left unchanged when neither catalog nor snapshot supplies it

**Position** snapshot is omitted when the object is already parked at `C.HIDDEN_OBJECT_WORLD_Y` (never store −200 as restore Y). **Visibility** is always snapshotted on first hide (active `C.HiddenObjects` entry or `{}`) so restore has a fallback when the GUID is not catalogued.

Snapshot position is **not** the primary restore authority when a catalog pose or computed slot is known — pass `opts.position` explicitly.

## Visibility rules (no inline color lists)

| Mode | Rule |
| --- | --- |
| **Parked** | All viewer colors (every PC seat + White/Grey/Black) inside `applyHideProtocol` — do not pass custom `invisibleTo` to hide |
| **Active** | Always `C.HiddenObjects[guid]` when catalogued (`O.restoreObject`, `O.applyActiveVisibility`); else snapshot `invisibleTo` → `{}`. Do not hard-code player color arrays for catalogued GUIDs |

`opts.invisibleTo` is **not** an authority override when the GUID is in `C.HiddenObjects`. Add or adjust `C.HiddenObjects[guid]` when a GUID needs persistent per-seat visibility while active.

## Helper utilities

| Function | Use |
| --- | --- |
| `O.isHiddenObject(obj)` | Guard before re-hide; detect tagged hides |
| `O.activeVisibilityForGuid(guid)` | Read active `setInvisibleTo` list from `C.HiddenObjects` |
| `O.applyActiveVisibility(obj)` | Apply catalog active visibility on an on-table (not parked) object |
| `O.noteHiddenObjectWorldXZ(obj)` | After layout moves X/Z on a still-hidden satellite — keeps snapshot position in sync |
| `O.transferHideSnapshot(fromGuid, toGuid)` | Multi-state figurines (companion toggle state swap) |

## Idempotency

- `O.hideObject` **always** re-applies lock, non-interactable, parked visibility, and `HiddenObject` tag — even when the object is already at `y = -200` or already tagged.
- Repeat calls keep the pre-hide lock and click flags. Layout can still update a parked object's saved position via `refreshSnapshotPosition`.
- When live Y is already parked, **omit** a position move when X/Z matches the target; visibility and lock still apply.
- Safe for reconcilers and Spotlight re-park — second call refreshes invisibility instead of skipping.

## Documented exceptions (do **not** use hide/restore)

| Case | Why | Use instead |
| --- | --- | --- |
| **Startup `C.HiddenObjects` catalog** | Visibility-only registry; objects stay at authored Y while **present** | `O.ApplyHiddenObjectsFromConstants` |
| **Secret ST roll dice** | Hidden from spawn until destroyed, briefly shown while tossed; never parked | `STDICE.spawnPool(..., invisibleTo)` and `flashSecretRollDice` in `core/global_script.ttslua` |
| **Spotlight seat figurines (visibility only)** | Stay at seat Y; active visibility from `C.HiddenObjects` only — not off-table park | `O.applyActiveVisibility` / `O.restoreObject` via `applySeatFigurineSpotlightVisibility` in `core/spotlight.ttslua` |
| **Scatter floor / plinth** | Stay at playfield Y; PC+spectator invisibility only while Scatter is active | `ScatterMode` `applyScatterPlayfieldVisibility` (`setInvisibleTo` via `C.HideFromPcSeatsAndSpectators`) |
| **BOTTOM_FOG emitter** | Authored at y ≈ −350 (below park threshold); Scatter plays AssetBundle Looping Effect 2/1 | `Scenes.applyFogEmitterLooping` via ScatterMode; `O.hideObject` refuses this GUID |
| **Signal fire on/off** | Hide snapshots store the raised pose so the next click can put the flame back. Seat-presence restore must not replay that snapshot | `O.applyPcSeatHiddenObjectPresence` leaves a hidden signal fire parked; `O.SetSignalFireState` is the only raise/put-out path |
| **Player hand zones (disconnected PC)** | Moving a populated hand zone under the table scatters cards; `O.hideObject` on the zone is also unsafe (tag drops untagged cards) | Before parking, `U.movePlayerHand` stashes every loose owned `DisciplineCard` plus remaining in-hand cards into that PC's storage with temporary `HeldCard`, **waits for `putObject` absorption**, then parks the empty zone (TOR-763). A same-frame world scan after `putObject` is not treated as failure. Storage bags are `<Color>Object` and hide after a longer settle so absorption can finish. **Table-height layout** uses the same stash → empty-zone pose → deal path (XZ + yaw only; live Y kept) so multi-seat scene/table Apply cannot HandTrigger-scoop foreign cards. Cards are never locked. Debug recovery: Storyteller Debug → **Reset Discipline Hands** |

**No preload pools (TOR-707 / TOR-708):** NPC figurines and stage lights are spawned on demand (`core/npc_spawn.ttslua`) and destroyed when no longer targeted; roll dice are taken from the bag at roll time and destroyed on release. A fresh NPC spawn appears under the table (`NpcSpawn.parkPosition`) only until its image loads — it is never parked with `O.hideObject`, and has no `gameState.hiddenObjects` row. `DEBUG.retirePreloadPools()` is the one-shot cleanup for a save that still holds the old preload NPCs and lights, `d10Preload` dice, or `CB_` board pieces.

**Character sheet pages:** World Y selects on/off; **`GlobalHideObject` / `GlobalRestoreObject` only** for lock, invisibility, tag, and interactable (`ui/ui_csheet_core.ttslua` → `applyCsheetHideOrRestore`). XmlUI nav/root `active` is separate (`applyCsheetXmlUiActive`). Pose apply (`lib/csheet_pose.ttslua`) moves geometry only.

**Tarot (object script):** `lib/tarot_toggle.ttslua` → `lib/object_positions_object.ttslua` — `pose.isHidden` routes through **`GlobalHideObject` / `GlobalRestoreObject`**. Reveal (`isHidden == false`) must pass the **ObjectPositions-resolved** position/rotation (Pink deck: `TAROT_DECK_ANCHOR_PINK` + height), not the hide snapshot alone.

**NPC stage lights (`npc_light`):** exist only while the NPC is on the stage; seating or leaving the stage destroys the light (`dropNpcLightForSeat` / `NPCS.despawnNpc`), so there is no light park. Gameboard spotlight preview: `core/npc_gameboard_spotlight.ttslua`.

**Rain particle emitter:** Off Play, `Phases.reconcileParticleEmitterFromPhase` parks `G.GUIDS.PARTICLE_EMITTER` with `O.hideObject`. On Play it restores at table-origin X/Z plus snapshot Y. Scatter hides it on purpose (author decision 2026-10-13): it is in Scatter's `objectsToHide`, and Play restore does not un-park it while Scatter is active.

**Storyteller dice trays in Scatter:** `C.Tables["Scatter"]` has no tray homes, so `STD.closeForSlot` parks each tray under where it stands (`O.hideObject` with a flat park rotation); the next open or a table switch re-poses X/Z.

**PC seat absent (`C.HiddenObjects` catalog):** `O.applyPcSeatHiddenObjectPresence` / `O.reconcilePcSeatHiddenObjectsFromState` — when a PC seat is narratively absent or disconnected, every matching catalog GUID and `<Color>Object` tag entry uses **`O.hideObject`** (not on-table `setInvisibleTo`). When present again, **`O.restoreObject`** when tagged `HiddenObject`, else active catalog visibility via `O.activeVisibilityForGuid`. That restore passes no position, so it replays the hide snapshot: a reconciler that owns a catalog object's pose (Pink tarot button via `lib/tarot_toggle.ttslua` after seat layout) must, while the object is parked, re-park it under the new seat with `snapshotPosition` + `refreshSnapshotPosition` instead of moving it onto the table.

When adding a **new** exception, document it here and in the cursor rule — do not silently reintroduce inline `-200` hides.

## Agent pre-flight checklist

- [ ] Grep touched files for `y = -200`, `setPosition.*-200`, and hide-pattern `setInvisibleTo({` — migrate to `O.hideObject` / `O.restoreObject` or document an exception above.
- [ ] Object scripts use `GlobalHideObject` / `GlobalRestoreObject`, not `require("core.objects")`.
- [ ] Restore paths pass explicit `opts.position` when authority is a catalog pose, table home, or board UV — not snapshot alone.
- [ ] No new inline player-color lists on hide/restore paths; use `C.HiddenObjects`.
- [ ] After layout moves hidden satellites, call `O.noteHiddenObjectWorldXZ` when X/Z changes but object stays hidden.
- [ ] Register new `Global.call` hide/restore entry points in [Event Listener Policy](../../.dev/Sychronizing%20Game%20Functionality/Event%20Listener%20Policy.md).

## Related docs

- [Reconciler Contract](../../.dev/Sychronizing%20Game%20Functionality/Reconciler%20Contract.md) — mutation vs world apply
- [Object-script bundling](../../.cursor/rules/toronto-rising-object-script-bundling.mdc) — Global.call from object VMs
- [Revision of Player Positioning Proposal](../../.dev/Revision%20of%20Player%20Positioning/Revision%20of%20Player%20Positioning%20Proposal.md) — default Y vs deactivation override
- [PENDING AUTHOR VERIFICATION — Unified hide/restore](../../.dev/PENDING%20AUTHOR%20VERIFICATION.md) — Save & Play smoke steps
