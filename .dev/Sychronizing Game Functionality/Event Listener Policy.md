# Event Listener Policy (TTS)

## Agent Routing

Read this when:
- adding or changing a TTS event handler, `HUD_*` handler, object click, or `Global.call` mutator
- reviewing hot-path guards for drops, randomize events, or object callbacks

Source of truth:
- `core/global_script.ttslua`
- `objects/`
- `ui/ui_*.ttslua`
- `.dev/Multiplayer Functionality/Preparing For Multiplayer.md`

Verification:
- `npm run build`
- relevant TTS smoke or multiplayer playbook when event behavior changes

Status: current event-handler inventory and policy; update when handlers are added or changed.

**Linear:** TOR-197 (event listener early-return audit + policy)
**Related:** [Preparing For Multiplayer](../Multiplayer%20Functionality/Preparing%20For%20Multiplayer.md) §1 (P1–P10), [Multiplayer-E2E](../E2E%20Playbooks/Multiplayer-E2E.md) (TOR-144 / TOR-284), [Performance Audit](Performance%20Audit.md), [Reconciler Contract](Reconciler%20Contract.md), TOR-201 (Clear / token-drop lag)

> **Agents:** Any new or changed handler listed below (or added to the codebase) must be registered here with **delivery** (host-executed event vs clicker) and **tier** (A/B/C). Until **TOR-144 (multiplayer E2E)** passes, apply [`.cursor/rules/toronto-rising-multiplayer-authority.mdc`](../../.cursor/rules/toronto-rising-multiplayer-authority.mdc) on every edit.

**Execution model:** TTS runs all mod Lua on the host only. Clients transmit interactions; host handlers execute once. Handlers that run heavy logic (module `require`, state scans, reconcile, coroutine polls) on unrelated objects cause session lag — especially `onObjectDrop` during NPC control-board editing.

## Rule: one cheap guard before any work

Every high-frequency handler must be able to **reject unrelated events in one O(1) step** (typical: player color for Storyteller-only paths, tag, GUID, object type, or a single `hasTag` / `getGUID` compare) before:

- `require()` of heavy modules
- Iterating `gameState` or NPC instance tables
- Starting `U.await` / coroutines
- Calling `Sync.*` or domain reconcilers

If the guard fails, **return immediately** — no logging in the hot path unless `DEBUG` gated.

For heavy/moderate TTS APIs, the cheap guard must happen before broad scans/casts, module fan-out, and UI/world writes. In hot listeners, prefer known-object `hasTag`/GUID checks and board-local bounds checks over `getObjects`, `getAllObjects`, `getObjectsWithTag`, `getObjectsWithAllTags`, `Physics.cast`, `UI.setXml`, spawn/reload/custom-object APIs, component traversal/writes, or AssetBundle/audio mutation. If one of those APIs is unavoidable, document why it is cold/setup/debug-only, bounded, fingerprinted, chunked/deferred, or narrower than the cataloged alternative. See [TTS API Heavy-Workload Catalog](TTS-API-Heavy-Workload-Catalog.md), [TTS API Heavy-Workload Usage Inventory](TTS-API-Heavy-Workload-Usage-Inventory.md), and [Performance Audit](Performance%20Audit.md).

**Actor identity:** Storyteller **interaction** gates use **`U.isStorytellerSteamPlayer(playerRef)`** on the event's player param. See [Preparing For Multiplayer](../Multiplayer%20Functionality/Preparing%20For%20Multiplayer.md) for tiers A/B/C and delivery types.

## Host Authority Inventory (TOR-144 audit)

Columns: **Delivery** = host-executed event vs clicker-only. **Tier** = A UI / B state / C world. **Phase** = fix phase from sync audit.

### TTS built-in Global handlers

| Handler | File | Delivery | Tier | Guards | World I/O | Risk | Phase |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `onLoad` | `global_script` | Host | B+C | Startup readiness: TOR-384 Global HUD canary remount before gate Sync.full when `overlay_globalBlindfold_panel` missing. The gate `Sync.full` is the only startup full sync (TOR-671); `startupCoverHeld` keeps the session-start cover down until the gate's last step (remount / seat-assignment / connect paths cannot lift it early) | bootstrap | Low | Done |
| `onSave` | `global_script` | Save | B | — | lights state | Med | 4 |
| `onObjectDrop` | `global_script` | Host | C | Steam + tag | NPCS figurine drop | High | 4 |
| `onObjectRandomize` | `global_script` | Host | B+C | d10 tag | roll FSM + lights | High | 4 |
| `onObjectCollisionEnter` | `global_script` | Host | C | Fires only for objects that called `registerCollisions(false)` (idle-bag quick Rouse dice in flight); `RC.onAutoRouseDieCollision` drops unknown GUIDs via `_autoRouseImpactByGuid`, ignores die-on-die contact, unregisters on first impact (2s fallback lock) | 0.5s later locks the die; last lock → `RC.onDiceSettled` (TOR-526) | Low | — |
| `onObjectHover` | `global_script` | Host (every player's pointer move) | C | `WPG.onObjectHover`: O(1) exit unless a Willpower reroll glow exists or this player was hovering one; only the rolling player's hover counts | Repaints one glowing die brighter blue / back (TOR-673) | Low | - |
| `onObjectLeaveContainer` | `global_script` | Host | B+C | d10 **or** Card + `Compulsion:` GM Notes prefix | Die GM Notes; Compulsions world I/O (TOR-204) | Med | 4 |
| `onObjectEnterZone` | `global_script` | Host | C | Card + `Compulsion:` prefix + hand `FogColor` | Compulsions finish selection or removal (TOR-204): `onSelectedEnteredHand` then `onPresentedEnteredHand`; both re-announce the seat to the dashboard (`DashPush.seat`, cached `Compulsions.activeForColor` for the seat snapshot's `compulsion`) | Med | — |
| `onPlayerConnect` | `global_script` | Host | B+C | — | Steam ID → `C.PlayerData.color` (incl. Black); unregistered → White; **Grey join is valid current seat** (TOR-372 amend of TOR-345); load: `M.assignAllConnectedSeatsFromChronicle`. O(1) early exit when `connectionControls.deferConnectByColor[chronicleColor]` (TOR-430; manual Connect force-runs). Skips PC auto-seat when `connectionControls.deferAutoSeatByColor[target]` (TOR-428). TOR-293: default camera + `PlayerConnection.handleSeatConnected` (unoccupied PC seat → occupied **immediately**, no blindfold: fixed table default chair, random table the PC's session chair (lowest free chair if taken), Scatter empty group; relayout + token mirror only when a seat was filled; then re-light) then blindfold. Load: every PC counts as connected during startup (`PlayerConnection.seatAllPlayersForStartup` in `M.setupPlayers`, state only; the startup gate `Sync.full` applies); the startup readiness gate's last step runs `PlayerConnection.finishStartupConnectionAssumption` (first connection checkpoint). TOR-319: Intermission keeps blindfold; else `Phases.lowerBlindfoldForConnectingPlayer`. | Med | 4 |
| `onPlayerDisconnect` | `global_script` | Host | B+C | — | TOR-293: cancel roll if any; `PlayerConnection.handleSeatDisconnected` darkens the seat only (still occupied). The next connection checkpoint (`PlayerConnection.applyConnectionCheckpoint` under blindfold cover) sets `absentFromSession` if they are still disconnected. | Med | 4 |
| `onPlayerChangeColor` | `global_script` | Host | B | Seat HUD visibility reveal (`revealSeatHudVisibility`) + UpdateUIDisplays; deferred Global full UI resync for join clients unless `connectionControls.deferSetXml` (TOR-381 / TOR-428); Host hotseat swaps manual via `HUD_refreshUi` | state row | Med | 4 |
| `addHotkey` (`Spotlight NPC (hold)`) | `global_script` | Clicker (per player) | C | ST steam in callee | complication select only; NPC token spotlight retired | Low | — |
| `addHotkey` (`Storyteller toolbar (toggle)`) | `global_script` | Clicker (per player) | A | ST steam in callee | one-shot toggle `storytellerToolbarBody` (TOR-481) | Low | — |
| `addHotkey` (`Debug panel (toggle)`) | `global_script` | Clicker (per player) | A | ST steam in callee | one-shot toggle `adminControlsBody` + TOR-406 sync on open (TOR-481) | Low | — |

### `Global.call` targets (mutating)

| Function | Tier | Phase | Notes |
| --- | --- | --- | --- |
| *(load guard)* | — | — | Every Dashboard execute-lua entry in this block (`GlobalDashboard*`) refuses until `S.isReady()` — the Global chunk is callable before `onLoad` fills `gameState`. They return `ok=false, loading=true`. See [`dashboard/README.md`](../../dashboard/README.md) § Load guard. |
| `GlobalDashboardPcSheetSnapshot` | B | — | Dashboard execute-lua (`dashboard.pc_sheet`): JSON snapshot of five PC seats (stats, Desire, Ambition, identity overlay, session flags, conditions). No Steam gate (no clicker). |
| `GlobalDashboardPcSheetApply` | B+C | — | Dashboard execute-lua (`dashboard.pc_sheet`): one typed mutation **or a JSON array of mutations** (trackers, dots, disabled, ST badges, Hunger, Desire, join spike controls, ST rolls; Page 2–3 discipline/power/ritual/advantage ops in `dashboard.pc_sheet_traits`; Experience Log append/undo in `dashboard.pc_sheet_xp`; Page 4 `relationshipUpsert` / `relationshipDelete` in `dashboard.pc_sheet_relationships` (refreshes every linked PC's sheets); CSHEET display panel `displayPanelBroadcast` / `displayPanelHide` / `displayPanelSave` / `displayPanelDelete` in `dashboard.pc_sheet_display_panel` (writes `playerData.displayPanel` / `displayBroadcasts`, applies object UI via `core.csheet_display_panel`; broadcast also snaps that seat to `default` camera via `Main.setCamera`); **`mergePlayerData`** developer JSON Apply: deep-merge assign into `gameState.playerData.<pid>` with **no** defaults/normalize/validateState) then one snapshot. Most ops are state-only; display broadcast/hide also apply Tier C object UI before the batch ends. After the batch, `Dash.apply` calls `Sync.player` once per touched seat (which also pushes the seat to the dashboard). Damage uses V5 overflow (super→agg). Stain add is a no-op while impaired. No Steam gate. Reuses `P` / `Sync.player` / `RC.initiateRoll`. Seat occupancy is read-only here (`absentFromSession` + `connected` in the snapshot); connection is the sole authority. |
| `GlobalDashboardScenesApply` | B+C | — | Dashboard execute-lua (`dashboard.scenes`): one Scenes tab op **or a JSON array of ops** (phase advance, spotlight `rotateBy` / `bringToFront`, live real-time clock on/off + speed via `StorytellerScenesPanel.setLiveRealTimeClock`, animated clock move via `NarrativeClockLerp.startToTarget`, present day via `PresentDayClock.setPresentDay`, soundscape setters + `commitEagerSteadyState` + `UpdateUIDisplays({ soundscape = true })`, narrative seat presence via `StorytellerScenesPanel.setLiveSeatPresence`, live location / skybox / top fog / lighting preset / table (Scatter included) / scene conditions via the `StorytellerScenesPanel.setLive*` setters, weather held until the next dawn via `ChronicleWeather.setOverride` + `applyScheduledWeather({ force = true })` (TOR-683), Memoriam enter via `Memoriam.applyEnter(payload)` and `leaveMemoriam` via `applyExit({ mode = "restore" })` (back to the interrupted scene while it is new or ongoing, else Downtime; TOR-705), library scene play (refuses templates and ended scenes; marks the scene ongoing), End Scene (marks it ended), scene library `upsertScene` (refuses rows `SceneLibrary.validateRow` rejects; TOR-718) / `deleteScene` / `setSceneStatus` (`SceneLibrary.setStatus`; TOR-705) via `dashboard.scene_library` (the only library row editor) and `unlinkScene` / `forkScene` via `StorytellerScenesPanel.unlinkLiveMirror` / `forkLiveScene` (TOR-684), stage edits / Clear / Reset via `StageApply.applyStageChanges` (`core/npc_stage_apply`: placements write, seat darkening, `Sync.npcs` reason `stage_apply`; spotlight tokens follow via `StageTokens.reconcileFromState`; an NPC with no figurine defers the write behind `NPCS.prewarmNpcs`, TOR-707; **refuses new placements when `Scenes.stageIsActive` is false** — Downtime / Intermission / no live scene have no stage; clear/remove call `Scenes.enforceEmptyStageWhenIdle`), Scatter moves via `ScatterMode.movePcToGroup` / `moveNpcToGroup`, generic NPC add via `GenericNpcs.importNamed` (with an optional stat tier or kept character id per key; **same idle-stage refusal**), rename via `GenericNpcs.rename`, stat tier via `GenericNpcs.setTier` and keep-as-a-character via `GenericNpcs.setKept` (`genericKeep`; moves the tracker record with `NpcTrackers.relocate`) (state-only; seats push) (TOR-685), NPC tracker clicks via `NpcTrackers.applyChange` (`npcTracker`; state-only; seats push; if that NPC is being played, `PcAsNpc.refreshPlayingTrackers` repaints the NPC sheet from tonight's record; stage adds, `seatNpc`, Scatter NPC moves and `genericAdd` also create tonight's record via `NpcTrackers.ensure` / `ensureKeys`, and scene apply calls `ensureSceneCast`), Play-as-NPC via `playAsNpc` / `clearPlayAsNpc` (seatSlots `isPlayingNPC` + `npcCharacterKey`, generic membership name/tier, double-book stage/homeland remove, `SceneLibrary.syncNpcRoleOverrideFromSeatSlots`, seats push; TOR-95 — selective hide world apply still follow-up)). Replies `{ ok, error? }`; the world push carries the result. Same entry points as the in-game HUD, so no extra sync or dual apply. Scene play and End Scene reach Steam-gated panel paths, so the op passes the connected Storyteller player (fails when the Storyteller is not in the game). Never touches `absentFromSession`. TOR-680. |
| `GlobalDashboardSceneLibrarySnapshot` | B | — | Dashboard execute-lua (`dashboard.scene_library.snapshot`): JSON of `gameState.sceneLibrary` rows (all, or the keys in the optional JSON list) plus `order` and the table's `liveKey`, leaving out E2E fixture rows (`e2e_*`). Seeds the dashboard's master scene library once, then reads back the linked row after the table's scene changes. Read-only. No Steam gate (no clicker). TOR-684. |
| `GlobalDashboardWorldSnapshot` | B | — | Dashboard execute-lua (`dashboard.world_snapshot`): JSON of the six world push slices (phase, scene, clock anchor, soundscape, seats, rolls) for a tab that opens before the server has cached them. Read-only. No Steam gate (no clicker). TOR-679, TOR-686. |
| `GlobalDashboardRollsApply` | B+C | — | Dashboard execute-lua (`dashboard.rolls`): one roll op **or a JSON array of ops** — PC rolls (initiate, difficulty (opens a setup roll), roll type, options, post-roll pool die, override, confirm, cancel, broadcast held result with optional `secretSafe`), the Black seat's NPC rolls (initiate in a free drawer, pool, difficulty, ROLL / Take Half / Willpower / pick die / reroll / recalc / confirm with optional `secretSafe`, `npcReveal`, cancel, drawer cancel / broadcast), DnD helpers (`duplicateRoll`, `retargetRoll`, `applyRollSetup`, `difficultyFromMargin`, `pinToDrawer`), stat-block NPC rolls (`npcStatRoll` → `RC.applyNpcStatPlan`, per-check rouse judging, failed checks → `NpcTrackers.addHunger` (marks `seats`); rouse-only plans roll and confirm themselves), `npcSurge` (Blood Surge on / off as pool arithmetic via `RC.setNpcBloodSurge`; a failed surge rouse raises the NPC's Hunger), `npcAnnounce` (passive power banner via `RUI.showNpcAnnouncement`), `npcMend` (self-confirming one-die rouse in a free drawer + `NpcTrackers.heal`), Oblivion / Brutal choices, and `hunt` (resonance banner via `RUI.showHuntBroadcast` + `playerData[pid].huntResonance`, then `Sync.player`). Ops call `RC.*`, `STR.*` and the in-game roll panels' HUD handlers (synthetic `rollPanelST_` ids map to Black); each command marks the `rolls` slice. Replies `{ ok, error? }`. No Steam gate (no clicker). TOR-686; Scenes DnD matrix bridge. |
| `GlobalDashboardRollOptions` | B | — | Dashboard execute-lua (`dashboard.rolls.optionsJson`): the TTS roll options modal's starting values for one PC seat (roll types, permanent toggles, per-roll rules with locks, roll conditions with negating pairs, reroll numbers). Read-only. No Steam gate (no clicker). TOR-686. |
| `GlobalDashboardProjectsSnapshot` | B | — | Dashboard execute-lua (`dashboard.projects`): JSON of every project with Lua-derived auto phase, required stake, project die, start/end text, Begin eligibility + message, launch eligibility; `companionSessionId` when mirrored from Companion; per-source advantage lists with free dots; present day; owner/source order; `listForDisplaySource` id order per source (**ongoing / `inProgress` only**, and not yet due-complete, on Page 5). Read-only. No Steam gate (no clicker). |
| `GlobalDashboardProjectsApply` | B+C | — | Dashboard execute-lua (`dashboard.projects`): Companion is lasting SoT. Write ops from Page 5 UI are refused (`create` / `patch` / `setStakeRows` / `begin` / `complete` / `launchRoll`). Sheet mirrors use `upsertFromCompanion` (create or patch by `companionSessionId`, force `inProgress`, write `stakeRows` + `displayFor`) and `removeFromCompanion` (delete by Companion id, releases stakes). Orphan `delete` only when no `companionSessionId`. Mutations end with `PJP.refresh` + `Projects.refreshAfterMutation`. Returns a fresh snapshot. No Steam gate. |
| `GlobalDashboardProjectMirrorIndex` | B | — | Dashboard execute-lua (`dashboard.projects.mirrorIndex`): `{ ok, rows[] { companionSessionId, mirrorRevision } }` for every Companion-linked project row. Read on Dashboard connect / game load (the Broadcast-map refresh) so mirrors an older save rolled back are re-sent. Read-only; bounded by the projects map. No Steam gate (no clicker). |
| `GlobalDashboardComplicationsApply` | B+C | — | Dashboard execute-lua: apply a finished Companion Deck of Complications queue (`core.complications_queue_apply`). With `effectsOnly` (Project Launch decks after Companion Launch / ongoing), skips roll capture/finish and applies spoken lines / helpers only — Storyteller clicks Broadcast on the Rolls strip; Companion Launch does not auto-apply. Without `effectsOnly`, also capture+finish via `core.complications_rolls`. Args: color, rollId, roomId, optional finalTotal / appliedDelta / queue / effectsOnly. Returns `{ ok, error? }`. No Steam gate. |
| `GlobalDashboardProjectLaunchBroadcast` | B+C | — | Dashboard execute-lua (`core.project_launch_broadcast`): show or dismiss the all-player Project Result overlay (`player_overlay_project_broadcast`). Launch show fills outcome / Deck / status copy, writes `gameState.projectLaunchBroadcasts[sessionId]` (save-backed), `UI.show`s immediately, then after the 1s FadeIn applies any queued Deck helpers via `Queue.apply` and, for launched settlements, writes the first sheet mirror (`upsertFromCompanion`), then emits the Dashboard push. Completion and Rush kinds (`completed`, `rushFailure`, `rushAdvance`, `rushCompleted`) reuse the same overlay with different copy, write `projectCompletionBroadcasts` and/or `projectRushBroadcasts`, and skip Deck helpers and the first sheet mirror. Overlay stays up until dismiss (no auto-timeout). Dashboard Broadcast apply reuses the last listed Companion row and restyles locally without starting sheet-sync; Companion sheet-sync waits for the post-FadeIn push on Launch only. Dismiss cancels an unfinished follow-up, `UI.hide`s immediately, marks the matching save record `dismissed`, and pushes after FadeOut. Does not re-apply. The Dashboard must not poll this via executeLua. `{ statusOnly = true }` returns the Launch, completion, and Rush save maps. Args: settlement payload, `{ dismiss, sessionId, cardId?, kind? }`, or `{ statusOnly }`. Returns `{ ok, error?, showing?, dismissed?, broadcasts?, completionBroadcasts?, rushBroadcasts?, verbose? }`. While Storyteller Debug Verbose Logging is on, show / FadeIn follow-up / dismiss / FadeOut each print one `[ProjectBroadcast]` timing block. No Steam gate. |
| `GlobalStageLerpOrchestrator` | C | 5 | `startLuaCoroutine` entry for animated stage moves (`core/npc_stage_lerp`); started by `Sync.npcs` with `animateStageMoves` (Dashboard stage edits) |
| `GlobalHideObject` | C | — | Unified off-table park (`O.hideObject`); object scripts pass `guid` + optional park opts |
| `GlobalRestoreObject` | C | — | Unified reveal (`O.restoreObject`); object scripts pass `guid` + optional restore opts |
| `GlobalNpcSheetShowAbility` | C | — | NPC sheet object click on a Power / Ritual / Ceremony name; paints the rules box from `EXPORT_DISCIPLINES` (Ancilla uses hidden `npc_ancilla_overlay`) |
| `GlobalToggleSignalFireState` | C | 5 | signal lights; player click raises an off flame or puts out a raised/acknowledged flame via hide/restore — seat layout preserves per-seat Y (TOR-380), no gameState reconciler; dashboard `signalOff` acknowledges first (`O.AcknowledgeSignalFire`, Y −1.85) then puts out; marks the dashboard `seats` slice dirty (O(1)) |
| `GlobalApplyTarotState` | C | — | Pink tarot drawer/deck/button poses; `consultDraw` right-click ritual (TOR-144 W2) |
| `GlobalApplyCompanionToggleClick` | C | — | Red/Brown famulus companion left/right click (TOR-288) |
| `GlobalDiceBagClick/RightClick` | B+C | 5 | rolls; idle Rouse / Oblivion-Rouse right-click = 1-die check + Open + auto-toss (TOR-490 / TOR-491); concurrent idle-bag auto-Rouse exception (TOR-493) |
| `GlobalSpawn*` / `GlobalDestroy*` / `GlobalRelease*` / `GlobalTagDie*` / `GlobalOnBagDie*` | C | 5 | dice |
| `GlobalInitiateRoll` / `GlobalRollSpawnDieRequest` | B+C | 5 | rolls |
| `GlobalResolveRollPhysicalPrep` | C | 5 | rolls — coupled drawer + DBV + auto-spawn; tray open also moves Compulsion → LIVEROLL + companion state 1→2 (TOR-452 via `DiceDrawer`) |
| `DiceDrawer.openForRoll` / `applyClosePose` | C | — | PC tray open/close; TOR-452 Compulsion + companion choreography (host-only) |
| `GlobalRollSeatCamera` | A | — | per-seat camera |
| `GlobalIsStorytellerSteamPlayer` | — | 2 | bundle-safe actor-identity gate |
| `GlobalPostRollModifyPool` / `GlobalPostRollAddDie` / `GlobalPostRollRemoveDie` | B+C | W4 | ST post-roll pool |
| `GlobalStRerollDiceByGuids` | B+C | W4 | ST roll panel selective dice reroll (TOR-224) |
| `GlobalClearFinishedRollsOffTable` | B+C | — | Called from `RSL.alertAndBlockIfDiceOnTable` (scene apply, table switch) only when dice are loose: clears finished, broadcast rolls (PC post-broadcast cleanup, confirmed non-held ST drawers); clears nothing while a roll is live or a drawer holds its result |
| `GlobalGetRollPhase`, `GlobalResolveSheetPlayerID`, `GlobalGetMergedPlayerData`, `GlobalGetRelationshipsForChar`, `GlobalGetSeatLayoutCenterPoint`, `GlobalIsPlayerDiceBagEnabled`, `GlobalCollectSheetImageUpdates`, `GlobalCollectPersonalConditionSheetUpdates`, `GlobalPage3AdvantageLists` | A | — | read-only (`GlobalGetRelationshipsForChar`: Page 4 object scripts, called from the page fingerprint on each sheet refresh). Personal-condition paint is attributes for page 1 resonance/dyscrasia and the six page 2 cards. Page 3 asks `GlobalPage3AdvantageLists` with a bare `playerID` string; Global returns JSON (object `JSON.decode`s) so nested tables never cross script VMs. |

### Sync orchestrator

| API | Behavior |
| --- | --- |
| `Sync.full` | Full reconcile (state → world) |
| `Sync.npcs` | Domain reconcilers; marks the dashboard `seats` slice |
| `Sync.soundscape` / `Sync.lightRef` | Domain reconcilers |
| `Sync.player` | Per-seat announcer: lights, HUD, overlays, dice bags, CSHEET slices, PCs row (visible only), `DashPush.seat` (TOR-677 / TOR-676) |
| `Sync.ui` | UI-only refresh; `UpdateUIDisplays` ends by marking the matching dashboard world slices (`DashPush.markWorldDirty`, one coalesced flush, TOR-679) |

### Object scripts

| Script | Delivery | Guards | Phase |
| --- | --- | --- | --- |
| `dice_bag.ttslua` | clicker + onLoad | Spawn via Global.call | W2 |
| `ui_signal_candle.ttslua` | clicker → Global.call | Global callee | 5 |
| `ui_tarot_button.ttslua` | clicker → `GlobalApplyTarotState` | Global callee | W2 |
| `ui_companion_toggle.ttslua` | clicker → `GlobalApplyCompanionToggleClick` | Global callee | TOR-288 |
| `ui_csheet_core.ttslua` | clicker → Global.call; Desire InputField onValueChanged/onEndEdit → `GlobalSetPlayerDesire` (end-edit `syncText` also pushes the seat to the dashboard); onLoad layout; `refreshFromGameState({ forceRebuild })` called by Global only when that page's slice changed | Global mutators; seat owner or ST steam for Desire | W4 / TOR-97 |

### HUD handlers (summary)

`GlobalDashboardPcSheetApply` also accepts `courtAdvantageUpsert` and `courtAdvantageDelete`. These use the existing `core.coterie` methods and their cached attribute reconciliation, skip the unrelated PC seat sync, preserve baked slot indices, and validate portrait recipient assignments before mutation. Sheet snapshots include the Court data and recipient-filtered portrait options.

| Group | Examples | Tier | ST steam gate | TOR-144 |
| --- | --- | --- | --- | --- |
| UI-only | `HUD_togglePanel`, `HUD_selectStorytellerPanel`, modals, `HUD_show`/`hide`, roll opts open/cancel | A | — | — |
| ST state+world | soundscape, scenes apply, `HUD_resetGame`, `HUD_syncAll` | B+C | Yes | D |
| Roll | `HUD_roll*` | B (+ `Global.call` for C) | Partial | C |
| Debug world | `HUD_debugLightActivate/ButtonClick/Slider`, `HUD_toggleAllAnchors/Spotlights` | C | Yes | — |
| Debug read/UI | `HUD_debugLightGuidInput`, `HUD_debugLightDone/Snapshot`, camera capture, `HUD_toggleRunTestPanel`, `HUD_runtest`, `HUD_runtest_step`, `HUD_STcamera` | A | Yes (RunTest / ST camera) | — |

**TOR-144 column:** multiclient verification target from [Preparing §2](../Multiplayer%20Functionality/Preparing%20For%20Multiplayer.md) — blank until friend session passes.

Full handler list: `grep '^function HUD_' core/global_script.ttslua`.

### HUD handlers (appendix — mechanical audit 2026-06-25)

| Handler | Tier | ST steam | Notes |
| --- | --- | --- | --- |
| `HUD_selectStorytellerPanel` | A | — | panel visibility; repaints the panel on open only (closing click skips refresh). Toolbar hotkey repaints the selected panel when it shows the toolbar body (TOR-678) |
| `HUD_debugToggleSimulatedConnection` | B+C | Yes | Debug column, Assume Connected mode only: per-seat simulated connect (seats PC immediately) / disconnect (darken only) via `PlayerConnection.simulateSeatConnection` |
| `HUD_debugRefreshSeatSheet` | C | Yes | Debug column: five seat buttons force-repaint that seat's on-table PC sheet pages, or the NPC sheet while that seat is playing an NPC |
| `HUD_toggleConnectionMode` | B+C | Yes | Debug panel: persisted `debug.assumeConnected`; seats newly connected PCs once, then one relayout (`PlayerConnection.switchAssumeConnectedMode`); marks the dashboard seats slice dirty so the scene board updates without a server restart |
| `HUD_toggleSyncTrace` | A | Yes | Debug panel: persisted `debug.syncTraceEnabled`; grey off / yellow on; on installs timing wrappers on sync targets, off removes them and prints the summary; host `[SyncTrace]` prints only (TOR-634, TOR-657) |
| `HUD_toggleVerboseLogging` | A | Yes | Debug panel master diagnostic switch: persists `debug.verboseLoggingEnabled`, enables the bounded dice-bag/Tarot/companion event log, and follows it with Sync Trace so one switch captures both interaction and reconciliation evidence. |
| `HUD_rebootInteractions` | B+C | Yes | Emergency bounded recovery over the five PC seats and known Tarot/companion GUIDs: cancels active PC rolls, clears bag spawn queues/dice, rebuilds object button layers, and reapplies current Tarot/companion poses. No broad world scan. |
| `HUD_toggleStRollUi` | — | — | Removed. In-game Storyteller roll panels and the debug toggle are gone. Storyteller rolls come from the dashboard. |
| `HUD_togglePanel` | A | — | XmlUI collapse |
| `HUD_soundscape*` (mutators) | B+C | Yes | inspect read-only |
| `HUD_scenesPanel` / apply / lib / clock / location+skybox modals / clock lerp | B+C | Yes | modal opens Tier A; TOR-718: a previewed library row is read-only (handlers refuse; no library row writes from the panel); TOR-142/TOR-401: Apply button ids → clock modes via `HUD_scenesLibApply` (incl. `presentPlus15`–`120`); TOR-222: `HUD_scenesClockLerpDelta` / `Sun` / `YearGo` animate live clock (display-only mid-lerp; settle = tryAdvance on forward + weather + Sync); TOR-482: `HUD_scenesDaysleepRefresh` ST-gated WP heal (no live scene required; overlay auto-hides); TOR-488: live Apply Location is staged blindfold (fadeIn owns soundscape); skybox pick/clear Tier B until Apply location; TOR-573: `scenes_tbl_Scatter` is a table-change (host, stash/restore Standard occupancy, no new listener). Scatter CONTROL_BOARD `reload()` waits for mesh-ready before snaps/XmlUI so the cover `U.chain` does not C# NRE. |
| `HUD_statsTarget` / `HUD_statsBack` | A | — | Stats panel navigation |
| `HUD_statsAdd` / `HUD_statsEdit` / `HUD_statsEditRating` / `HUD_statsEditorConfirm` / `HUD_statsEditorDelete` | B+C | Yes | advantage mutations |
| `HUD_statsEditorField` / `HUD_statsEditorCancel` | A | — | draft stash / close |
| `onXpLogNavigateForward` / `onXpLogNavigateBack` | A | — | CSHEET page 6 pagination (object XmlUI) |
| `onPageForward` / `onPageBack` (page 6 hide) | B | — | Turning page 6 off the table calls `GlobalResetXpLogPage` so the experience log reopens on the newest session (TOR-645). Show still paints via `GlobalPaintXpLogPage6`, using the moved page's GM Notes. |
| `onPageInnerClick` | A | — | CSHEET inner edge (object XmlUI) → `GlobalSetSheetCamera`. Left-click: that seat's sheet camera. A second left-click on the same seat within ~0.45s (after a 0.05s arm, so one click on both pages does not zoom) uses the same preset with look-at Y `-3` and distance 14, and does not write state (TOR-823). Right-click: that seat's roll camera (TOR-483). |
| `HUD_projectsTarget` / `HUD_projectsBack` | A | — | Projects panel navigation |
| `HUD_projectsAdd` / `HUD_projectsEdit` / `HUD_projectEditorConfirm` / `HUD_projectEditorDelete` / `HUD_projectEditorBegin` / `HUD_projectEditorComplete` / `HUD_projectEditorLaunchR` | B+C | Yes | project mutations / Launch roll |
| `HUD_projectEditorField` / `HUD_projectDropdown` / `HUD_projectStakeDropdown` / `HUD_projectStakeAdvOpen` / `HUD_projectAdvPick` / `HUD_projectAdvPickCancel` / `HUD_projectEditorCancel` | A/B | Yes (field persist) | live project editor writes; advantage picker uses Buttons (TTS Dropdown Options do not refresh labels); Cancel may delete pre-inProgress |
| `HUD_phaseSessionStartQuick` | B+C | Yes | Quick Transition: Intermission→Play skips Music C + `playAttribute(0)`. Phase Advance, Play subphase and session number/title are Storyteller Dashboard ops (`dashboard/scenes.ttslua`). |
| `HUD_genericNpcImportConfirm` / `HUD_genericNpcImportCancel` / `HUD_genericNpcImportLabelChanged` | B+C / A | Yes | TOR-560 label modal Confirm/Cancel + InputField stash; clicker ST-gated |
| `HUD_phaseDeferSetXml` / `HUD_phaseRefreshXml` / `HUD_phaseArmJoinXml` / `HUD_phaseRestoreJoinAssets` / `HUD_phaseRestoreJoinHud` / `HUD_phaseRestoreJoinEmitters` | A/B + C (remount / spawn) | Yes | TOR-428 defer; TOR-439 Arm + staged restore (assets → HUD → emitters); NPC figurines are no longer pooled (TOR-707) |
| `HUD_resetDisciplineHands` | B+C | Yes | Storyteller Debug (under Sort Master Decks): `DEBUG.ResetDisciplineHands` / `U.resetDisciplineHands` — stash loose `DisciplineCard`s and Discipline decks with `HeldCard`, wait for absorption, redeal to connected seats only, snap facing hand+180° (TOR-763) |
| `HUD_prepareOnboarding` | B+C | Yes | Storyteller Debug (above Refresh UI): park live scene as `ongoing`, destroy NPCs/preload, cold emitters, Play/Downtime, re-arm full `sessionStartJoin` bar for mid-session joins |
| `HUD_sessionStartJoinStep` | B+C | Host | Onboarding bar: one pack / Place Stored / Refresh HUD / Seat Players, or **Load remaining** to run every step still owed |
| `HUD_resetGame` / `HUD_syncAll` | B+C | Yes | |
| `HUD_saveState` / `HUD_logState` / `HUD_printState` | A/B | — | encode/log |
| `HUD_toggleOverlayAlpha` | A | Yes | debug: Full↔Min child-image alpha + panel `raycastTarget` on `overlay_globalBlindfold_panel` |
| `HUD_toggleAllAnchors` / `HUD_toggleAllSpotlights` | C | Yes | |
| `HUD_clearLoadingOverlay` | A | Yes | `SessionExplode.cancel` then hide both global covers (`overlay_globalBlindfold_panel` + `_panel_end`) |
| `HUD_toggleDebugAmbient` | C | Yes | ambient intensity 0↔2 (debug, not persisted) |
| `HUD_toggleRunTestPanel` / `HUD_runtest` / `HUD_runtest_step` | A | Yes | Host RunTest strip; arms/continues/stops `DEBUG.RunTest` (TOR-347) |
| `HUD_STcamera` | A | Yes | Host ST camera strip → `M.setCamera(Black, mode)` from `C.StorytellerCameraAngles` (TOR-348) |
| `HUD_cameraControl_click` | A | — | Player camera overlay; MAIN left=`default`, right=`wideFacing`; all picker clicks `M.setCamera` → ThirdPerson (TOR-594) |
| `HUD_popoutCameraControl_click` / `_mouseDown` / `_mouseUp` / `_mouseExit` / `HUD_alphaControl_hover*` | A | — | Camera picker: left-click `default` ThirdPerson (picker stays closed); hold 1s opens picker without moving camera (TOR-597); right-click `M.lookAtNPC` (elevated default focus, horizon yaw toward next occupied stage NPC, keep distance, then FirstPerson) (TOR-538 / TOR-562 / TOR-594); Apply resets cycle |
| `HUD_locationOverlay_hoverOn` / `_hoverOff` / `_mouseDown` / `_mouseUp` | A | — | Player location dock: hover shows district + site cards; hold shows `siteHub_*` when the live site is in a hub (TOR-784); non-hub hold is a no-op |
| `HUD_stMessageOpen` / `_Changed` / `_Clear` / `_Cancel` / `_Confirm` | A/B | — | PC click on the time/location overlay opens that seat's private-note window. Draft text stays in `core.st_messages` runtime only. Confirm writes `gameState.stMessages[color]`, shows the green ack, then hides after 2.5s (`U.await`). Marks the dashboard `seats` slice dirty. Storyteller / non-PC click is a no-op. |
| `HUD_scatterModeControl_toggleClick` / `_toggleHoverOn` / `_toggleHoverOff` | A | — | TOR-602 player Scatter strip toggle; clicker seat must match id color suffix; closed uses inactive/hover images, open hides Hit except on hover |
| `HUD_scatterModeControl_selectorClick` | B+C | — | TOR-602 move that PC to the clicked scatter group (`ScatterMode.movePcToGroup`); no-op (strip stays open) if already there; successful move poses that player's seat objects and does not repose NPC figurines, then closes that player’s strip |
| `HUD_scatterModeControl_selectorHoverOn` / `_selectorHoverOff` | A | — | TOR-602 selector hover: other groups show/hide overlay; occupied group keeps hover image and pulses color to half alpha |
| `HUD_CloseDisplayPanel` | B+C | — | Object XmlUI on `CSHEET_BASE_BACK_*` (`Global/HUD_CloseDisplayPanel`): clears `playerData.displayPanel`, hides the panel via `core.csheet_display_panel`, `Sync.player` for the clicker's seat |
| `HUD_debugLightActivate/ButtonClick/Slider` | C | Yes | Tuner select / sliders / Enable (on for testing, click again for off) / Zero / Discard / close; `getObjectsWithTag("Spotlight")` on open and when returning to the grid |
| `HUD_debugLightGuidInput/Enabled/ResetRow/Done/Snapshot` | A | — | Guid/Enabled/ResetRow are leftover no-ops; Done returns to selection; Snapshot writes workspace Lua |
| `HUD_debugCamera*` / `HUD_debugCaptureCameraPreset` | A | — | local camera |
| `HUD_rollInitiate/RollButton/Confirm/Cancel/…` | B (+C via Global) | Partial | PC Roll stays visible after a left-click drop until the first die toss (`initialPoolTossed`); a later left- or right-click tosses the sitting dice |
| `HUD_rollBroadcast` | B | — | ST dashboard slot **B** → `RC.broadcastHeldResult` (manual secret-roll reveal) |
| `HUD_rollRollButton/Confirm/TakeHalf` (Black, value `-2`) | B | — | Sets `active.meta.secretDice` / `suppressBroadcast` on ST roll panel only |
| `HUD_rollStDieClick` | B | — | ST selective reroll toggle (`RC.toggleStSelectiveDie`) |
| `HUD_rollStRerollSelected` | B+C | — | → `GlobalStRerollDiceByGuids` (Tier C) |
| `HUD_postRollCellMouseUp` | B+C | Yes | → `GlobalPostRollModifyPool` |
| `HUD_debugRollTest/CancelAll` | B+C | Yes | |
| `HUD_gridStrip*` / `HUD_postRollCellMouseEnter/Exit/Down` | A | — | hover UI |

## Global handlers (inventory)

| Handler | File | Frequency | Guard status | Notes |
| --- | --- | --- | --- | --- |
| `onObjectDrop` | `core/global_script.ttslua` | **Very high** | **Pass** | Steam + tag gates |
| `onObjectRandomize` | `core/global_script.ttslua` | High (rolls) | **Pass** | `hasTag("d10")` before `getTags` / roll FSM |
| `onObjectCollisionEnter` | `core/global_script.ttslua` | Low (registered dice only) | **Pass** | Only idle-bag quick Rouse dice are registered (`stay=false`); GUID map lookup first, unregister after first non-die impact (TOR-526) |
| `onObjectHover` | `core/global_script.ttslua` | **Very high** | **Pass** | `next(glowByGuid) == nil` and no prior hovered glow → return before any `getGUID` / repaint (TOR-673) |
| `onObjectLeaveContainer` | `core/global_script.ttslua` | Medium | **Pass** | `d10` die path **or** `type==Card` + `Compulsion:` notes prefix before `require("core.compulsions")` |
| `onObjectEnterZone` | `core/global_script.ttslua` | Medium | **Pass** | `type==Card` + `Compulsion:` prefix + hand `FogColor` in `C.PlayerColors` before finish selection (TOR-204) |
| `addHotkey` → `Spotlight NPC (hold)` | `core/global_script.ttslua` | Low (ST hold) | **Pass** | `isStorytellerSteamPlayer` before `require`. The hold no longer spotlights NPC tokens. Complication card selection still uses the same key. |

## Module handlers (called from Global)

| Entry | Module | Guard | Notes |
| --- | --- | --- | --- |
| `NPCS.onObjectDropped` | `core/npcs.ttslua` | **Pass** | Global `npc_figurine` tag only (seated figurines use seat `*Object` tag, not drop path) |
| `NPCS.isPooledFigurineObject` | `core/npcs.ttslua` | **Pass** | `npc_figurine` **or** seat `*Object` tag + `Figurine_Custom` + (`npcInstance:` GM Notes **or** instance `figurineGuid` registry when seated) |
| `NPCS.resolveNpcNameFromFigurine` | `core/npcs.ttslua` | **Pass** | GM Notes, then O(1) `figurineGuidToNpcName` cache (rebuilt on bulk instance replace) |
| `NPCS.prewarmNpcs` `U.chain` wait predicate (Tier C, host) | `core/npcs.ttslua` | **Pass** | Polls only the figurines it just spawned (GUID list, usually 1–3) for `spawning` / `loading_custom`; wall-clock cap `NPC_PREWARM_MAX_WAIT_SEC` (15 s). Callers: `StageApply.applyStageChanges` (one pending edit; newer edits absorb it and bump an epoch so the older wait no-ops), `SeatMoves.seatNpc`, `ScatterMode.moveNpcToGroup` — each only when `NPCS.needsPrewarm` (no live figurine, or still parked from a spawn). TOR-707 |
| `Compulsions.onGenericDrawn` / `onPresentedEnteredHand` / `onSelectedEnteredHand` | `core/compulsions.ttslua` | **Pass** | Called only after Global Card + `Compulsion:` prefix gates (TOR-204); selected path requires `<Color>Object` tag |

## Object-script handlers

Per-object scripts (`objects/*.ttslua`, `ui/ui_*.ttslua`) run in **isolated chunks** on the host — guards must be local to that object (bag color/kind tags, candle color, etc.). Prefer tag/GUID checks at the top of `click_*` handlers before `Global.call`.

| Script | Events | Guard pattern |
| --- | --- | --- |
| `objects/dice_bag.ttslua` | `click_roll`, spawn, onLoad | tags; spawn via Global.call |
| `ui/ui_signal_candle.ttslua` | click | Object GUID / color from name |
| `ui/ui_tarot_button.ttslua` | click | Pink/Black left → `GlobalApplyTarotState` toggle (scoop on hide). Right → `consultDraw` (shuffle + face-up top card on deck). |
| `ui/ui_csheet_core.ttslua` | click, onLoad | Global mutators; layout onLoad; inner-strip right-click → seat `roll` camera |

## Forbidden patterns

1. **Unconditional Global hot-path work** — e.g. calling `NPCS.*` or `Sync.full` from `onObjectDrop` without tag/type guard.
2. **`require()` inside hot handlers** without guard — cache module locals at chunk load when the handler lives in Global; object scripts may `require` at top of file only.
3. **Full table scans** (`pairs(getInstances())`, all snap catalog rebuilds) on every drop — use tag/GUID fast path first; cache indexes when scans are unavoidable.
4. **Synchronous reconcile on drop** — drops may schedule work; Dashboard stage edits own bulk NPC reconcile via `Sync.npcs`.
5. **Unbounded `waitForCondition`** on common drops — only when eligibility flags were set on pick-up.

## Required pattern (Global drop example)

```lua
function onObjectDrop(playerColor, object)
    if object == nil or object.hasTag == nil then
        return
    end
    if not U.isStorytellerSteamPlayer(playerColor) then
        return
    end
    if object.hasTag("npc_figurine") == true and NPCS and NPCS.onObjectDropped then
        NPCS.onObjectDropped(object)
    end
end
```

## Adding a new listener

1. Prefer **object script** scope so Global is not invoked for unrelated objects.
2. Document the handler in this file (table above).
3. Implement **guard first**, handler body second — PR review checks guard line count ≤ 3 before any `require` / loop / sync.
4. If the handler mutates world state, follow [Reconciler Contract](Reconciler%20Contract.md): mutate state, then narrow sync — never hide reconcile in a drop handler unless explicitly spec'd.

## Blindfold raise / layout finish — default camera (TOR-368)

Snap default cameras **after** layout has written seat `cameraAngles` (including the Storyteller occupancy copy). Wood-table scene/table switches do this **under** the transition cover so lookAt does not hitch-freeze parent/card animations. Scatter uses the same `M.snapDefaultCamerasAfterLayout` immediately after piles move (no cover). **TOR-446:** do **not** force `setCameraMode("FirstPerson")` afterward (reverses TOR-443).

| Raise / layout path | File | When |
| --- | --- | --- |
| Global overlay show | `global_script.showStartupLoadingOverlays` | after `UI.show(overlay_globalBlindfold_panel)`, then `U.await(1.5)` |
| Staged scene transition (Apply / End) | `HUDBF.runStagedTransition` | After TOR-434 lead-in (~5.0s) + ambient fade-out (~1s); heavy Sync/table work first, then `M.snapDefaultCamerasAfterLayout` (TOR-368 / TOR-603 occupied-seat Storyteller copy). `beginTransition` arms UI only (no early camera await). |
| Intermission → Play enter | `Phases.onEnter[PLAY]` | After `applySessionChairsUnderCover` (session-chair shuffle + `cameraAngles` rewrite), while the global cover is still up; before HUD arm / lights / explode. Cover is already visible after Intermission, so `showStartupLoadingOverlays` does not snap again. |
| Simple / lead-in transition settle | `HUDBF.scheduleEnd` | When settle delay > 0, snap default cameras at the start of the settle wait (after work). |
| Dashboard PCs blindfold toggle on | `dashboard/pc_sheet.ttslua` `toggleBlindfold` | after `Conditions.setManual(hudBlindfold)`, then `U.await(1.5)` |
| Scatter world apply | `ScatterMode.applyWorldLayout` | After group-origin rigs + `RSL.applyCameraModesFromComputed` (same camera writer as wood tables). Immediate; no cover. |

Lift paths may still reset cameras while the blindfold is down via `scheduleEnd` when a positive settle delay is used.

## Follow-ups (outside TOR-197 scope)

- [x] Sync audit — inventory + actor-identity gates + Global.call routing (TOR-144 prep)
- [ ] `Sync.full` / `Sync.npcs` call-site pass — see TOR-168, Performance Audit rank 1.
- [ ] Agent review Prompt 2 — dual-apply on drop paths (TOR-102).

### Deck of Complications

The tabletop board is gone. Startup clears a saved tabletop game and its master-sort job before `Sync.full` draws roll panels, unlocks that seat's compulsion deck at the same time, then calls `Compulsions.restoreClanSources` so a Clan Compulsion still in progress can lock the deck again. The board and both master decks stay in the hidden-storage bag. The phone game still applies through `GlobalDashboardComplicationsApply`. There is no `onPlayerAction` gate, board button, Hide cards control, or Sort Master Decks control.
