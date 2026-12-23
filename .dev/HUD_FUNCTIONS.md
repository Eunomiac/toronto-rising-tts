# HUD Function Reference

## Agent Routing

Read this when:
- changing Storyteller or player HUD XML callbacks
- tracing `HUD_*` handlers from XML into Lua
- debugging TTS `InputField` value handling

Source of truth:
- `ui/storyteller/`
- `ui/player/`
- `core/global_script.ttslua`
- `core/hud_player.ttslua`
- storyteller panel modules under `core/`

Verification:
- `rg -n "HUD_[A-Za-z0-9_]+" ui core objects`
- `npm run build`
- Save & Play before in-TTS UI verification

Status: current HUD callback reference; verify touched handlers against XML and Lua.

Reference for `HUD_*` onClick handlers wired from Storyteller and shared UI XML.

## Global UI `InputField` — reading typed text

Per the TTS **InputField** note ([Input Elements](https://api.tabletopsimulator.com/ui/inputelements/)), live typed text is only delivered on **`onValueChanged`** / **`onEndEdit`** as the **`value`** argument. **Do not read `InputField` content with `UI.getValue` or `UI.getAttribute(id, "text")`.** Stash `value` in Lua and read that on **Confirm**; prefill with **`UI.setAttribute(id, "text", ...)`** when the field may be inactive (see `core/roll_ui.ttslua` `uiSetInputField`, `rollDash_difficulty_*` + `HUD_rollSetDifficulty`, `HUD_rollOptsInputChanged`). Full checklist: [`.dev/SOLVING ISSUES & DEBUGGING.md`](SOLVING%20ISSUES%20%26%20DEBUGGING.md) (*Global UI `InputField` — typed text*).

> **Source files:**
>
> - XML triggers: `ui/storyteller/panel_*.xml`, `ui/storyteller/hud_storyteller.xml`, `ui/player/panel_overlay_camera.xml` (from `ui/.templates/panel_overlay_camera.xml`), `ui/player/panel_overlay_location.xml` (from `ui/.templates/panel_overlay_location.xml`)
> - Handler implementations: `core/global_script.ttslua`, `core/hud_player.ttslua` (loaded via stub `.tts/objects/Global.lua`)
> - Helper functions: `lib/util.ttslua` (`U.*` UI helpers), `core/storyteller_panel_ui.ttslua`, `core/light_debug.ttslua`, `core/light_debug_focus.ttslua`

---

## Storyteller admin column (`hud_storyteller.xml`)

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `HUD_toggleOverlayAlpha` | `Overlay Alpha: Full` / `Min` (`debug_overlayAlpha`) | `(player, button, id)` | ST-gated debug toggle for `overlay_globalBlindfold_panel`. Reads panel `raycastTarget`: `true` (Full) → child Image `color=rgba(1,1,1,0.25)` + panel `raycastTarget=false` + label **Min**; `false` (Min) → child `color=White` + panel `raycastTarget=true` + label **Full**. |
| `HUD_printState` | `Print State` button | `(player, button, id)` | Calls `DEBUG.logStateToFile("game_state")`. Writes **`.dev/.debug/debug_logs/game_state.txt`** when the tts-bridge listens on **39998**. |
| `HUD_syncAll` | `Sync All (force)` button | `(player, button, id)` | Calls `Sync.full({ force = true })` — bypass scene/soundscape fingerprints; full `UpdateUIDisplays` (overlay repair). |
| `HUD_toggleSyncTrace` | `Trace Sync` (`debug_syncTrace`) | `(player, button, id)` | ST-gated. Persisted `debug.syncTraceEnabled`. Grey when off, yellow when on. Prints one timed, nested `[SyncTrace] #N` block per outermost sync call; turning it off prints a per-function summary. `DEBUG.setSyncTrace` / `DEBUG.toggleSyncTrace` / `DEBUG.printSyncTraceSummary` / `DEBUG.resetSyncTraceSummary`. |
| `HUD_toggleStRollUi` | Removed | — | The in-game Storyteller roll panels and the debug toggle are gone. Storyteller rolls are started from the dashboard. Player seat panels stay. |
| `HUD_clearLoadingOverlay` | `Clear Loading Overlay` button | `(player, button, id)` | ST-gated. Cancels an in-flight session explode (`SessionExplode.cancel`) then hides `overlay_globalBlindfold_panel` (escape hatch). Normal visibility is **phase-owned**: shown in Intermission, exploded/hidden on Play enter, hidden on connect outside Intermission. Do not nest numeric **`U.await`** inside a predicate-**`U.await`** / `Wait.condition` completion — TTS can fire the timer immediately; use **`U.chain`** instead. |
| `HUD_toggleDebugAmbient` | `Toggle Lights` button | `(player, button, id)` | ST-gated debug toggle: ambient intensity **0** ↔ **2** via `U.changeLighting` (not persisted; for scene inspection). |
| `HUD_toggleRunTestPanel` | `RunTest` button | `(player, button, id)` | ST-gated. Toggles Host `panel_runtest` (`ui/storyteller/panel_runtest.xml`) for on-screen E2E `RunTest` controls (TOR-347). |
| `HUD_runtest` | `button_runtest_Dice` / `Scenes` / `Gameboard` / `Next` / `Stop` | `(player, button, id)` | ST-gated. Campaign ids arm `RunTest(campaign, stepDraft)` then show live strip; **Continue** (`Next`) calls `RunTest()`; **Stop** calls `StopRunTest()` and returns to start strip. Step label shows the next step to run. |
| `HUD_runtest_step` | `input_runtest_step` | `(player, value, id)` | Stashes typed step index (`1`..`N`) or suite id (`0`, `A`–`P`, `E2`) for campaign arm (do not `UI.getValue` on click). Input uses `contentType="Standard"` so letters work (TOR-353). |
| `HUD_STcamera` | `button_STcamera_default` / `mid` / `stage_control` / `rolls` | `(player, button, id)` | ST-gated. Applies `C.StorytellerCameraAngles[<mode>]` via `M.setCamera(Player.Black, mode)` (TOR-348). |
| `HUD_debugLightActivate` | `Debug Light` button | `(player, button, id)` | ST-gated. Opens `panel_debug_lights` on the selection grid and fills the 400-slot pool from in-world `Spotlight` objects (skips the focal marker). |
| `HUD_debugLightButtonClick` | Selection pool `debug_light_selection_01`..`60`; selection `DONE` (`close`); control Enable / Refresh / Discard / Zero / Snapshot / Done | `(player, button, id)` | ST-gated. Pool click selects a light (hold GUID so lighting reconcile does not overwrite, place focal marker 5 units down the beam). `close` hides the panel. Control `done` returns to the grid. Enable turns the selected spotlight on so the beam is visible while testing, and a second click turns it back off without reverting the other sliders. Zero recenters unbalanced thumbs; Refresh rereads light + marker; Discard restores the start snapshot; Snapshot writes `.dev/.debug/debug_logs/focused_light.lua`. |
| `HUD_debugLightSlider` | `debug_light_slider_*` | `(player, value, id)` | ST-gated. Unbalanced thumbs (`-1`..`1`) log-map to world min/max around a captured center (XYZ / range / intensity / distance). Balanced sliders are linear. Pitch / yaw / distance orbit the light around the marker and snap look-at; Cartesian XYZ / rotation do not snap-aim. |
| `HUD_debugLightSnapshot` | Legacy Snapshot handler | `(player, button, id)` | Same write as the control Snapshot button (`LightDebugFocus.snapshot`). |
| `HUD_debugLightDone` | Legacy Done handler | `(player, button, id)` | Returns to the selection grid (`LightDebugFocus.done`); does not revert the object. |
| `HUD_debugLightGuidInput` / `HUD_debugLightEnabled` / `HUD_debugLightResetRow` | Removed XML | — | No-ops kept so leftover UI cannot nil-call. |

## Storyteller Toggle Bar

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `HUD_selectStorytellerPanel` | `toggle_phases` | `(player, button, id)` | Opens the Phases panel. The in-game Scenes, Stats, and Projects panels are gone; those edits are on the Storyteller Dashboard. Re-clicking the open tab (or `closeAllPanels`) collapses `storytellerToolbarBody` (TOR-395). Every blindfold transition (`HUDBF.beginTransition`) also collapses the whole toolbar before the cover drops. |
| `HUD_togglePanel` | `toggleElem_*` buttons (where present) | `(player, button, id)` | Strips `toggleElem_` prefix from `id`, calls `U.toggleXmlElement(elemID, button)` to collapse/expand the target panel. Swaps toggle button text between `►` and `▼` when a matching `toggleElem_*` exists. **ST toolbar** (`storytellerToolbarBody`) and **debug** (`adminControlsBody`) open/close via one-shot Game Keys instead of ► (TOR-481); opening debug still syncs last-load clock + seat colors (TOR-406). |
| `HUD_refreshUi` | `Refresh UI` button | `(player, button, id)` | Manual **`refreshGlobalUiAfterSeatAssignment`** for the Host's current seat (`hostCurrentSeatColor`). Use after debug hotseat swaps — Host seat changes no longer auto-refresh (join clients and first connect after `onPlayerConnect` still do). Same post-refresh path as TOR-285: `UI.setXml` once per player per seat since connect, then targeted `UpdateUIDisplays`, loading overlay hide, blindfold/orphan cleanup (TOR-324). |
| `HUD_debugSeatColor` | `debugSeat_Black`, `debugSeat_Red`, `debugSeat_Orange`, `debugSeat_Brown`, `debugSeat_Pink`, `debugSeat_Purple` | `(player, button, id)` | Bottom-right debug row (left of admin twirl-down). **Left-click (`"-1"`):** `player.changeColor(<Color>)`, then `hideStartupLoadingOverlays()`. **Right-click (`"-2"`):** `M.setCamera(player, "default<Color>")` (e.g. `defaultBrown`). Changing into a PC seat copies that seat's `cameraAngles` onto the Storyteller. Table/scene/Scatter layout then uses one finish: `M.snapDefaultCamerasAfterLayout` recopies the occupied seat and snaps seated players to `default` (wood tables under the cover; Scatter immediately). TOR-368 / TOR-603 / TOR-605. Active Host seat button gets a **red** outline (`#FF0000`, 4px) via `syncDebugSeatColorButtons()` (`onPlayerChangeColor`, `UpdateUIDisplays`, after left-click). Host hotseat swaps do **not** auto-run `refreshGlobalUiAfterSeatAssignment` — use **`HUD_refreshUi`**. |

## Scenes tab (`panel_scenes_host.xml` → `panel_scenes.xml` + `panel_scenes_library.xml`)

**Authority:** `sessionScene.lightingPresetKey` (a `C.LightModes` key) is the lighting intent for `Scenes.reconcileFromState`; `gameState.currentScene` is only a label (`default` / `dark` / `standard` / `bright`). Narrative/table/location/seat-presence fields live under **`gameState.sessionScene`** (see `core/state.ttslua`).

The in-game Scenes tab and its Scene Library column are gone. Saved scenes live in the dashboard file. Playing a scene sends that scene to the table. The table keeps only the scene that is on it (`gameState.sessionScene`). The handlers below still exist for the dashboard commands.

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `HUD_scenesPanel` | `scenes_tbl_*`, `scenes_seat_*` | `(player, button, id)` | `core/storyteller_scenes_panel.ttslua`: **Preview** library row (`activeKey` ≠ `lastAppliedKey`, blue “on” colors) is read-only — controls are not interactable and a click alerts “edit on the Storyteller Dashboard, or Apply first” (TOR-718). **Live** (selected = applied or no selection): table buttons call `core.hud_blindfold.runTransition` wrapping `RSL.SetTableTo(..., { skipTransitionBlindfold = true })` and `Sync.full`; seat buttons flip live narrative presence, then reconcile hosted objects. |
| `HUD_scenesClockFieldChanged` | `scenes_clock_day`, `scenes_clock_year`, `scenes_clock_time12`, `scenes_clock_speed` | `(player, value, id)` | `StorytellerScenesPanel.onClockInputChanged` — stashes typed text in `clockDraft` (TTS `UI.getValue` on `InputField` is unreliable). **Live** row: use **Apply clock** to commit to `sessionScene.clock`. **Preview** row: refused (read-only); Downtime edits the Downtime clock. `HUD_scenesPanelInput` is an alias. |
| `HUD_scenesOpenDistrictModal` | `Browse districts...` / `scenes_openDistrictModal` | `(player, button, id)` | Shows `scenes_modal_districts_root` (`ui/storyteller/panel_scenes_location_modals.xml`, generated from `C.Districts`). Hides site/skybox modals. |
| `HUD_scenesOpenSiteModal` | `Browse sites...` / `scenes_openSiteModal` | `(player, button, id)` | Calls `StorytellerScenesPanel.applySiteModalDistrictVisibility()` then shows `scenes_modal_sites_root`. Modal XML lays out district buckets then `scenes_site_group_generic`. Visibility from the live district. Wide modal (~1120px), 8 buttons per row (generator). |
| `HUD_scenesOpenSkyboxModal` | `Skyboxes...` / `scenes_openSkyboxModal` | `(player, button, id)` | Left-click: shows `scenes_modal_skyboxes_root` (generated from `C.Skyboxes` where `isShown` is true, plus leading **Generic**; baked into Global remount XML). After a catalog import, Save & Play updates Lua; click Phases **Refresh XML** to remount the picker. **Right-click** (`button == "-2"`): clears live `sessionScene.skyboxOverride` (refused while previewing) — site default returns; no `Sync.full` until Apply location. |
| `HUD_scenesCloseLocationModals` | modal Close buttons | `(player, button, id)` | Hides district, site, and skybox picker roots. |
| `HUD_scenesPickDistrict` | `scenes_pick_district_*` | `(player, button, id)` | Parses key from `id`, `StorytellerScenesPanel.setLocationKeyFromPicker("district", key)` — live `sessionScene.districtKey` (refused while previewing). Closes district modal, opens sites; `applySiteModalDistrictVisibility` + panel refresh. Overlay still uses last-applied site until Apply location (TOR-314). |
| `HUD_scenesPickSite` | `scenes_pick_site_*` | `(player, button, id)` | Same via `setLocationKeyFromPicker("site", key)` (also derives district when site has one). |
| `HUD_scenesPickSkybox` | `scenes_pick_skybox_*` | `(player, button, id)` | Parses key from `id` (`Generic` or `C.Skyboxes` key), `StorytellerScenesPanel.setSkyboxKeyFromPicker(key)` — live `sessionScene.skyboxOverride` (refused while previewing). Closes modals + panel refresh; Apply location required for world. |
| `HUD_scenesMonthPick` | `scenes_month_1` … `scenes_month_12` | `(player, button, id)` | `StorytellerScenesPanel.setPendingMonth` — live: writes live `sessionScene.clock.month`; Downtime: `downtimeClock.month`; preview: refused (read-only). |
| `HUD_scenesToggleRealTimeClock` | `scenes_clock_rtToggle` | `(player, button, id)` | `StorytellerScenesPanel.toggleRealTimeClock` — preview: refused (read-only); live: toggles `sessionScene.clock.useRealTime`, starts/stops overlay ticker, `Sync.ui({ gameStateOverlay = true })`. Real time only runs during Play's Main and Memoriam (`GameStateOverlay.isRealTimeAllowed`); turning it on elsewhere alerts instead, and the ticker never runs outside them (no Downtime real time). |
| `HUD_scenesApplyLocation` | `Apply location + soundscape` | `(player, button, id)` | Live scene only (preview: refused). **Live District/Site:** staged blindfold (`HUDBF.runStagedTransition`) with destination district/site cards (TOR-488); work writes live keys + hosted reconcile / sheets with `skipSoundscape`; fade-in owns soundscape. **Skybox-only:** brief `runTransition` (TOR-478). |
| `HUD_scenesApplyClock` | `Apply clock` | `(player, button, id)` | **Preview** row: refused (read-only). **Live** on-table scene: writes `sessionScene.clock` from `clockDraft`, `PresentDayClock.tryAdvance`, weather + `Sync.full()`, ticker carry reset. |
| `HUD_scenesSetPresentDayClock` | `scenes_clock_setPresentDay` (`Set`) | `(player, button, id)` | Overwrites `gameState.presentDayClock` from stashed month + day/year/time (`clockDraft`); does not mutate live `sessionScene.clock`. |
| `HUD_scenesClockLerpDelta` | `scenes_lerp_min_*` / `hr_*` / `day_*` / `wk_*` / `mo_*` (e.g. `scenes_lerp_hr_1p5`) | `(player, button, id)` | ST: left = forward, right-click (`-2`) = rewind. Live scene only; animates via `NarrativeClockLerp` (TOR-222). Mid-lerp ignored. |
| `HUD_scenesClockLerpSun` | `scenes_lerp_sun_0` / `_5` / `_15` / `_30` / `_60` / `_120` | `(player, button, id)` | ST: left = dawn−N, right-click = dusk+N on current date (absolute). Live scene only. |
| `HUD_scenesClockLerpYearChanged` | `scenes_lerp_year_input` | `(player, value, id)` | Stashes year draft for Go (not library clock draft). |
| `HUD_scenesClockLerpYearGo` | `scenes_lerp_year_go` | `(player, button, id)` | ST: lerp to target year (dusk+1h; Feb 29→28). Live scene only. |
| `HUD_scenesDaysleepRefresh` | `scenes_daysleep_refresh` (`Refresh`, gold) | `(player, button, id)` | ST: session-start Superficial Willpower heal (`Phases.runSessionStartWillpowerHeal`) — Health is not healed. Does not require a live scene. Overlay hides after ~6s (same hold as Play enter). Button stays gold (not greyed when no scene). (TOR-482) |
| `HUD_scenesLibSlot` | `scenes_lib_slot_01` … `scenes_lib_slot_40` | `(player, button, id)` | Host: left-click sets `sceneLibrary.activeKey` from `order[slot]` (pending preview when ≠ `lastAppliedKey`, blue “on” colors). **Right-click** (`button == "-2"`) on the pending selected row clears preview (`clearLibraryPreviewSelection`) and restores live / no-scene panel controls (green). Does not apply live state. Row labels show **title + status** only (no `[sceneKey]` prefix). |
| `HUD_scenesLibUnlink` | `scenes_lib_btn_unlink` | `(player, button, id)` | Host: `receivesLiveWrites = false` on the linked mirror row (`resolveMirrorSceneKey`, else selected row). |
| `HUD_scenesLibApply` | `scenes_lib_btn_apply_clock`, `scenes_lib_btn_apply_x5`, `scenes_lib_btn_apply_set_present`, `scenes_lib_btn_apply_present`, `scenes_lib_btn_apply_present_15` / `_30` / `_60` / `_120` | `(player, button, id)` | ST: id → clock mode (`scene` / `x5` / `setPresent` / `present` / `presentPlusN`). Same staged blindfold Apply for all; they differ only in clock handling (TOR-142 / TOR-401). Scene Time / ×5 / SET Now require authored library datetime; NOW and NOW+N always allowed. NOW+N advances `presentDayClock` by N minutes then fills session clock (no TOR-222 lerp). Work phase uses `Sync.full({ skipSoundscape = true })`; fade-in owns soundscape. |
| `HUD_scenesLibEnd` | `scenes_lib_btn_end` | `(player, button, id)` | Host: `U.Alert` to table; clears `sessionScene.districtKey` / `siteKey`; stops real-time clock (`useRealTime = false`, overlay ticker); `Soundscape.setLocationAudio("none")`, `reapplyWeatherNaturalVolumes`, `invalidateReconcileCache`, `Sync.full`. Closes the Scenes panel. |

## Private note to the Storyteller (`ui/.templates/panel_st_message.xml` → `ui/player/panel_st_message.xml`)

Per-seat copy under `HUD_PANEL_PLAYER` (`visibility` = that color). Opened by clicking the shared time/location overlay. The window sits below that overlay (`offsetXY` Y is negative, because TTS positive Y moves up). Draft text is runtime-only; Confirm stores the note on `gameState.stMessages`.

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `HUD_stMessageOpen` | `gameStateOverlay_stMessageHit` | `(player, value, id)` | Opens `stMessage_root_<Color>` for the clicker's PC seat. Non-PC click is ignored. Restores any unsent draft. |
| `HUD_stMessageChanged` | `stMessage_input_<Color>` | `(player, value, id)` | Stashes typed text. Enables Clear and Confirm only when the draft has non-space text. |
| `HUD_stMessageClear` | `stMessage_clear_<Color>` | `(player, value, id)` | Clears the input and draft; window stays open. |
| `HUD_stMessageCancel` | `stMessage_cancel_<Color>` | `(player, value, id)` | Hides the window and keeps the draft. |
| `HUD_stMessageConfirm` | `stMessage_confirm_<Color>` | `(player, value, id)` | Saves the note, clears the input, shows the green received line, then hides after 2.5 seconds. |

## Game state overlay (`ui/shared/game_state_overlay.xml`)

| Source | Behavior |
| ------ | -------- |
| `core/game_state_overlay.ttslua` | **`GameStateOverlay.reconcileFromState()`** is the only writer for the overlay (driven from `UpdateUIDisplays` when `gameStateOverlay`, `phase`, or `scenesPanel` is requested, on every incremental `Sync.full`, or via `Sync.ui({ gameStateOverlay = true })` after district/site picker mutations). **`GameStateOverlay.refresh`** is an alias for the same function. Intermission→Play enter arms this overlay (and player HUD) **behind the global cover** via `Phases.armPlayHudBehindCover` so it is already visible when the explode hides the panel (TOR-532). When `currentPhase` is **`Play`** (any Play subphase), shows `gameStateOverlay_timeAndLocation` (session roman / district/site/date/time) and toggles `gameStateOverlay_weather` per site rules. **`gameStateOverlay_root` is not hidden by Lua** — only child panels are toggled. Library scene **Apply** promotes to **Play** via `Phases.ensurePlayPhaseForSceneApply()` so the overlay appears without re-running Play enter events. **`GameStateOverlay.reconcileWeatherFromState()`** fills `gameStateOverlay_weather*` from `ChronicleWeather.resolveHudForClock`. Sets **`gameStateOverlay_weather` `active = false`** when the current `C.Sites[siteKey]` is indoors with **`weatherDucking == 0`**. The first Intermission→Play **Downtime** (no live scene) uses prologue copy: **T O R O N T O   R I S I N G**, compact ASCII roman session, spaced uppercase session title on the date line, and **PROLOGUE**; later Downtime keeps the date + **DOWNTIME** and writes that same spaced title onto the district/site line (`small_white_text gold_text bold_italic_text`, so the size stays 18) (TOR-744). Leaving prologue or that later Downtime restores the usual overlay styles (TOR-598). When `currentPhase` is **Spotlight**, the same time/location panel stays up with ritual copy (session name in the diamond slot / gold **S P O T L I G H T** / front character). When **End**, it uses the same bookend copy as session-start prologue (**T O R O N T O   R I S I N G**, compact roman, spaced session title) with **EPILOGUE** on the time line (TOR-599). When Intermission, **`gameStateOverlay_timeAndLocation`** and weather are hidden. Real-time: `ensureTicker` runs each wall second; time-only ticks update **`gameStateOverlay_time`**; hour/day rollovers refresh weather. |

## Per-seat camera overlay (`ui/.templates/panel_overlay_camera.xml` → `ui/player/panel_overlay_camera.xml`)

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `HUD_alphaControl_hoverOn` | `Image` with class `alpha_control` (popout + preset buttons) | `(player, value, id)` | `U.setAttributes(id, { color = "rgba(1, 1, 1, 1)" })` — TTS Image has no `alpha` attribute; tint uses `color` rgba. |
| `HUD_alphaControl_hoverOff` | same | `(player, value, id)` | `U.setAttributes(id, { color = "rgba(1, 1, 1, 0.15)" })` — matches XML default on `alpha_control`. |
| `HUD_popoutCameraControl_mouseDown` / `_mouseUp` / `_mouseExit` | `popout_cameraPanel_<Color>` | `(player, value, id)` | Left press starts a 1s hold. Quick release snaps to `default` ThirdPerson and leaves the picker closed. Hold ~1s opens the picker without moving the camera. Leaving the icon before the hold cancels without a camera snap (TOR-597). Right-click is ignored here. |
| `HUD_popoutCameraControl_click` | `popout_cameraPanel_<Color>` | `(player, value, id)` | Right-click (`-2`) runs the stage look (`M.lookAtNPC`) then FirstPerson after a short settle. Left-click is handled by mouseDown/Up. Closing the picker resets camera `alpha_control` tints on that seat. |
| `HUD_cameraControl_click` | `cameraControl_*_<Color>` preset Images | `(player, value, id)` | Parses `id` into a `Main.setCamera` mode (`default`, `diceTray`, `sheet`, `diceTray<OtherSeat>`, `sheet<OtherSeat>`), calls `Main.setCamera(player, mode)` (ThirdPerson), then collapses the controls panel (same idle tint reset as popout close). MAIN right-click uses `wideFacing`. Unknown ids: log + close panel. |

On the first `Sync.full` bootstrap only, `HUDP.reconcileCameraOverlaySelfMatchRowsFromXmlDefaults` (from `core/sync.ttslua` before `Sync.ui`) sets `active="false"` on diagonal ids `cameraControls_otherControls<Color>_<Color>` (XML defaults all other rows active for a simpler template).

`HUDP.updatePlayerUI` then sets each `cameraControls_otherControls<RowSeat>_<HudSeat>` from state: self row stays inactive; other rows active only when `S.getPlayerID(RowSeat)` resolves (occupied seat).

## Per-seat location card dock (`ui/.templates/panel_overlay_location.xml` → `ui/player/panel_overlay_location.xml`)

Root `Panel` id `gameStateOverlay_location_<Color>` uses class `playerHud_overlay_location` (defaults in `ui/player/panel_overlays_defaults.xml`) so it does not share the center HUD class name `gameStateOverlay_location` on `shared/game_state_overlay.xml`.

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `HUD_locationOverlay_hoverOn` | `popout_locationPanel_<Color>` `Image` | `(player, value, id)` | `setActive` on `gameStateOverlay_locationPanel_<Color>` to true; popout tint `rgba(1, 1, 1, 1)`. |
| `HUD_locationOverlay_hoverOff` | same `Image` | `(player, value, id)` | Hides the inner panel; popout tint back to `rgba(1, 1, 1, 0.15)`. |

## Scatter Mode control (`ui/.templates/panel_scatter_mode_control.xml` → `ui/player/panel_scatter_mode_control.xml`)

Per-seat copy under `HUD_PANEL_PLAYER` (`visibility` = that color). Root is Lua-activated only while Scatter is the table. Gold / first-join is PC **slot 1** (`pc1`, visual middle of the row). Clicking another group is a full move; clicking the group you already occupy does nothing and leaves the strip open (TOR-602). Lucien’s portrait key is `scatterModeControlPC_lordLucien`. Selector inactive art and the open-toggle art are baked into the strip background.

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `HUD_scatterModeControl_toggleClick` | `scatterModeControlTogglePad_<Color>` | `(player, value, id)` | Seat color must match the id suffix. Opens or closes that player’s strip (`pcRowContainer` + `db_scatterModeControl_container`). Re-applies hover so the graphic stays correct while the cursor is still over the pad. |
| `HUD_scatterModeControl_toggleHoverOn` / `_toggleHoverOff` | same | `(player, value, id)` | Strip closed: swap `scatterModeControlToggleHit` between `scatterGroupToggle_inactive` and `_hover`. Strip open: show/hide that Hit (`active` true/false); image stays `_hover`. |
| `HUD_scatterModeControl_selectorClick` | `scatterModeControlGroupN_selectorHit_<Color>` | `(player, value, id)` | `ScatterMode.movePcToGroup` for that PC. On a real move: pose that player's figurine, bags, sheet and camera, refresh portraits, close **that** player’s strip. NPC figurines stay put. No-op if they click their current group (strip stays open) or the destination already has five PCs. |
| `HUD_scatterModeControl_selectorHoverOn` / `_selectorHoverOff` | same | `(player, value, id)` | Other groups: show/hide `scatterGroupSelector_hover`. Occupied group: hover image stays on; hover-over sets `color=rgba(1,1,1,0.5)`, hover-off restores full alpha. |

`ScatterMode.reconcileControlHudFromState` paints roots, portraits, selectors, and NPC name lists from `scatterPlacements` (fingerprint-skipped). PC slot Images stay `active=true`; occupied slots use full alpha + `scatterModeControlPC_<pcKey>`, empty slots use alpha 0 so row spacing does not collapse. The player’s current group keeps the selector hover image on and sets the NPC list class to `scatterModeControl_npcList scatterModeControl_activeList`. Called from world layout, leave Scatter, token drop/clear, `UpdateUIDisplays` (`playerHud`), and Global XML remount.

## Soundscape debug buttons (`hud_storyteller.xml` debug column)

Music mood, location music, featured tracks, lane volumes and Stop all live on the Storyteller Dashboard **Scenes** tab (sound ops in `dashboard/scenes.ttslua`). Only the two save/diagnostic buttons stay in-game.

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `HUD_soundscapePrepareSave` | `Silence for save` (debug column) | `(player, button, id)` | Calls `SS.prepareEmittersForSave()` — `bootstrapSilenceStrayEmitterLoops` + `invalidateReconcileCache` only (physical silence; does **not** mutate `gameState.soundscape`). Load resync from active scene vs Main-only is **TOR-152**. |
| `HUD_soundscapeInspect` | `Inspect sound` (debug column) | `(player, button, id)` | Calls `SS.inspectEmitters()`, prints JSON emitter/effect information including GUID/tag validation plus Looping and Trigger Effects, and alerts the GM. |

## Stats tab (`panel_stats.xml` + `advantage_editor_modal.xml`)

Storyteller **Stats** panel: edit PC backgrounds/merits/flaws and coterie advantages. Input fields stash values in `StorytellerStatsPanel` draft on `HUD_statsEditorField` (`onValueChanged` / `onEndEdit`); Confirm reads draft, not `UI.getAttribute`.

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `HUD_statsTarget` | `stats_target_Brown` … `stats_target_Coterie` | `(player, button, id)` | Strips `stats_target_` prefix; `StorytellerStatsPanel.selectTarget`. Shows PC or Coterie advantage lists. |
| `HUD_statsBack` | `stats_back` | `(player, button, id)` | Returns to target picker landing view. |
| `HUD_statsAdd` | `stats_add_pc_*`, `stats_add_coterie_*` | `(player, button, id)` | Opens Advantage Editor for a new entry (PC append or coterie blank activation on OK). |
| `HUD_statsEdit` | `stats_pc_*_row_*_edit`, `stats_coterie_*_row_*_edit` | `(player, button, id)` | Opens Advantage Editor populated from state. |
| `HUD_statsEditRating` | `stats_rating_*_edit` | `(player, button, id)` | Opens dot-only editor for domain rating (`chasse`, `lien`, `portillon`, `haven`). |
| `HUD_statsEditorField` | `statsEditor_*` InputFields | `(player, value, id)` | Stashes field into editor draft (no host guard — read-only stash). |
| `HUD_statsEditorConfirm` | `statsEditor_confirm` | `(player, button, id)` | Writes draft to `gameState`; PC path refreshes csheet page 3 via `CharacterSheets.refreshCharacterSheetsForColor`; coterie path `Coterie.reconcileAll`; a full coterie section broadcasts "… is full" to the clicker and keeps the editor open. |
| `HUD_statsEditorCancel` | `statsEditor_cancel` | `(player, button, id)` | Closes modal without writes. |
| `HUD_statsEditorDelete` | `statsEditor_delete` | `(player, button, id)` | Double-click confirm (5s); removes PC array row or deactivates coterie blank. |

## Phase Controls (`panel_phases.xml`)

Phase Advance, Play subphase and session number / title live on the Storyteller Dashboard (`phaseAdvance`, `leaveMemoriam`, `sessionNum`, `sessionName` ops in `dashboard/scenes.ttslua`). The in-game Phases panel keeps only Quick Transition and the join repair controls.

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `HUD_phaseSessionStartQuick` | `phase_sessionStartQuick` | `(player, value, id)` | ST-gated. When on, Intermission→Play skips the session-start track and runs the splash at `songDuration` 0 (Quick Transition). Host preference; resets on Save & Play. |
| `HUD_genericNpcImportConfirm` / `HUD_genericNpcImportCancel` | `generic_npc_import_modal` Confirm / Cancel | `(player, button, id)` | ST-gated. Confirm spawns pending generic NPCs with typed label overrides; Cancel drops the pending import (TOR-560). |
| `HUD_genericNpcImportLabelChanged` | `genericImport_label_NN` | `(player, value, id)` | ST-gated. Stashes live InputField text (TTS `UI.getValue` does not return it). |
| `HUD_phaseDeferSetXml` | `phase_deferSetXml` | `(player, value, id)` | ST-gated. Persists `connectionControls.deferSetXml`; when on, cancels pending deferred Global full UI remount and blocks future automatic ones (TOR-428). |
| `HUD_phaseRefreshXml` / `HUD_phaseRestoreJoinHud` | `phase_refreshXml` / `phase_restoreJoinHud` | `(player, button, id)` | ST-gated. Staged restore **2/3**: remounts **full** Global XmlUI; clears `joinXmlArmed`. Does **not** restore CustomUIAssets or cold pools (TOR-439). After the remount, repaints Prince's Court traits, project cards, open-page audience (`setVisibleTo` only — no `UI.show`), and page-1 trackers (caches cleared first). |
| `HUD_phaseArmJoinXml` | `phase_armJoinXml` | `(player, button, id)` | ST-gated. Arms minimal XmlUI + slim assets + cold soundscape emitters (TOR-439). |
| `HUD_phaseRestoreJoinAssets` | `phase_restoreJoinAssets` | `(player, button, id)` | ST-gated. Staged restore **1/3**: `setCustomAssets` from Arm backup. |
| `HUD_phaseRestoreJoinEmitters` | `phase_restoreJoinEmitters` | `(player, button, id)` | ST-gated. Staged restore **3/3**: warm soundscape emitters (GUID keep). |
| `HUD_debugToggleSimulatedConnection` | `debugSimConn_<Color>` (Debug column row `debug_simConnectRow`) | `(player, button, id)` | ST-gated. **Assume Connected** debug mode only (row hidden in By Connection Status); green = simulated connected, red = disconnected. Flips the seat's simulated connection: connect seats an unoccupied PC immediately; disconnect only darkens the seat (unoccupied at the next blindfold transition). `PlayerConnection.simulateSeatConnection`. See [seat-occupancy-and-connection.md](../docs/solutions/seat-occupancy-and-connection.md). |
| `HUD_debugRefreshSeatSheet` | `debugRefreshSheet_<Color>` (Debug column row `debug_refreshSheetRow`) | `(player, button, id)` | ST-gated. Force-repaints that seat's on-table character-sheet pages. If the seat is playing an NPC, redraws the NPC sheet from the fill kept since assign. |
| `HUD_toggleConnectionMode` | `debug_connectionMode` (Debug panel) | `(player, button, id)` | ST-gated. Persisted `debug.assumeConnected`: green **Assume Connected** (default; per-seat simulated values, default connected) / yellow **By Connection Status** (Steam). Switching fires connect for seats that become connected; disconnects only darken. `PlayerConnection.switchAssumeConnectedMode`. |

## Character sheet Desire (object UI — not Global HUD)

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `onDesireChanged` / `onDesireEndEdit` | page1 `player_desire` | `(player, value, id)` | Object script → `GlobalSetPlayerDesire`. Seat owner or ST steam only. Whitespace → `""` + unset class. Prefill on sheet refresh from state: write the saved text, then restyle from whether that text is empty. |

## Character sheet display panel (object UI on `CSHEET_BASE_BACK_*`)

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `HUD_CloseDisplayPanel` | `csheet_display_panel_bg` Panel (`onClick = Global/HUD_CloseDisplayPanel`) | `(player, value, id)` | Clears `playerData.displayPanel`, hides `csheet_display_panel` on that seat's base-back object via `core.csheet_display_panel`, then `Sync.player`. Object scripts are empty, so the callback must use the `Global/` prefix. Red/black fills are solid `#FF0000` / `#050505` (no `bg_red` / `bg_black` images). |
| `HUD_resetGame` | `utility_reset` | `(player, button, id)` | Calls `S.resetGameState()`, `Scenes.resetScene()` (scene label back to `default`), updates UI, broadcasts "Game has been reset." to all players. |
| `HUD_saveState` | `utility_save` | `(player, button, id)` | Reads state via `S.getGameState()`, JSON-encodes it for verification. Broadcasts confirmation to the clicking player. Note: TTS also auto-saves via `onSave()`. |

## Debug Controls (panel_phases.xml)

| Handler | XML Element(s) | Params | Behavior |
| ------- | ---------------- | ------ | -------- |
| `HUD_logState` | `debug_logState` | `(player, button, id)` | Prints `JSON.encode_pretty(S.getGameState())` to console. Broadcasts confirmation to player. |

## Focused Debug Light panel (`panel_debug_light.xml`)

Included from `hud_storyteller.xml`. Host-only. Sliders and Snapshot/Done are documented in the **Storyteller admin column** table above.

**Selection pool labels:** `LightDebugFocus` fills `debug_light_selection_001`..`400` via `refreshSelectionClasses` — `UI.setClass` for lit/selected (owns color / fontSize / fontStyle / textColor), then `U.setAttributes({ text, active })` only. Never `UI.setValue` for Button labels.
