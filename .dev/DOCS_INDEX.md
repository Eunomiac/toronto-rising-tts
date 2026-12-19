# `.dev` Agent Docs Index

## Agent Routing

Read this when:
- choosing which repository docs to read for a task
- updating `.dev` documentation links or routing
- aligning `.cursor/rules` or `.cursor/skills` with current docs

Source of truth:
- `AGENTS.md`
- `.dev/README.md`
- `.cursor/rules/`
- `.cursor/skills/`

Verification:
- check linked paths after edits
- verify task-specific claims against current code before implementation

Status: current routing index; linked docs may still need code verification.

Use this file to decide what to read before touching a system. It is a routing index, not proof that the linked docs are current.

Always verify important claims against code before changing behavior.

**Author-facing writing:** Chat, Linear notes, verify lists, and playbooks use plain English ([`toronto-rising-author-voice.mdc`](../.cursor/rules/toronto-rising-author-voice.mdc)). Agent-first routing docs may stay compact.

## Start By Intent

| If the task is... | Read first | Then check |
|---|---|---|
| Starting the next scheduled task | [`RUNNING TASKLIST.md`](RUNNING%20TASKLIST.md), current workflow: [`../.cursor/skills/tr-start/SKILL.md`](../.cursor/skills/tr-start/SKILL.md) | Linear issue, relevant system docs below |
| Combined small Focus batch (plan only) | [`RUNNING TASKLIST.md`](RUNNING%20TASKLIST.md) **Focus**, current workflow: [`../.cursor/skills/tr-quick/SKILL.md`](../.cursor/skills/tr-quick/SKILL.md) | Linear issues; do not wait for author to confirm the set |
| Writing chat / Linear / verify text the author will read | [`../.cursor/rules/toronto-rising-author-voice.mdc`](../.cursor/rules/toronto-rising-author-voice.mdc), [`AGENTS.md`](../AGENTS.md) § Author voice | [`PENDING AUTHOR VERIFICATION.md`](PENDING%20AUTHOR%20VERIFICATION.md) checklist; agent policy in [`PENDING AUTHOR VERIFICATION.agent.md`](PENDING%20AUTHOR%20VERIFICATION.agent.md) |
| Author TTS verification debt (shipped but untested) | [`PENDING AUTHOR VERIFICATION.md`](PENDING%20AUTHOR%20VERIFICATION.md) (checklist — **add a row in the same session as the ship**; process marks on `/tr-inbox`), [`PENDING AUTHOR VERIFICATION.agent.md`](PENDING%20AUTHOR%20VERIFICATION.agent.md) (agent policy) | Linear **Awaiting Author Review** comments (how-to-verify), tasklist domain bullets |
| Processing captured ideas/bugs | [`INBOX.md`](INBOX.md), current workflow: [`../.cursor/skills/tr-inbox/SKILL.md`](../.cursor/skills/tr-inbox/SKILL.md) | [`DEVELOPMENT_WORKFLOW.md`](DEVELOPMENT_WORKFLOW.md), Linear |
| Linear completion status / issue-cap recovery | [`../.cursor/rules/toronto-rising-linear.mdc`](../.cursor/rules/toronto-rising-linear.mdc), [`DEVELOPMENT_WORKFLOW.md`](DEVELOPMENT_WORKFLOW.md) § Linear | Ship to **Awaiting Author Review**; after PAV **✅**, use **Fully Complete** by default or **Complete (KEEP)** sparingly; at cap, ask the author to clear all **Fully Complete** issues |
| Debugging a runtime issue | [`SOLVING ISSUES & DEBUGGING.md`](SOLVING%20ISSUES%20%26%20DEBUGGING.md), [`DEBUG_FILE_LOGGING.md`](DEBUG_FILE_LOGGING.md) | `core/debug.ttslua`, relevant system docs |
| Running or writing tests/playbooks | [`TESTING.md`](TESTING.md) (incl. [Console print ordering](TESTING.md#console-print-ordering-tts)), [`PAV_AGENT_VERIFICATION.md`](PAV_AGENT_VERIFICATION.md) (opt-in agent checks, captures, bounded probes), [`E2E Playbooks/README.md`](E2E%20Playbooks/README.md), [`Step-By-Step Playbooks/README.md`](Step-By-Step%20Playbooks/README.md) | [`../.cursor/skills/step-by-step-guidance/SKILL.md`](../.cursor/skills/step-by-step-guidance/SKILL.md) |
| Writing TEST BED Execute Code Lua | [`../.cursor/skills/testbed/SKILL.md`](../.cursor/skills/testbed/SKILL.md) | [`.dev/testbed/TEST BED.ttslua`](testbed/TEST%20BED.ttslua) (gitignored), `core/debug.ttslua` |
| Lua/XML changes touching TTS APIs or UI fan-out | [`Sychronizing Game Functionality/TTS-API-Heavy-Workload-Catalog.md`](Sychronizing%20Game%20Functionality/TTS-API-Heavy-Workload-Catalog.md), [`Sychronizing Game Functionality/TTS-API-Heavy-Workload-Usage-Inventory.md`](Sychronizing%20Game%20Functionality/TTS-API-Heavy-Workload-Usage-Inventory.md), [`Sychronizing Game Functionality/Performance Audit.md`](Sychronizing%20Game%20Functionality/Performance%20Audit.md), [`Sychronizing Game Functionality/Event Listener Policy.md`](Sychronizing%20Game%20Functionality/Event%20Listener%20Policy.md) | `core/`, `lib/`, `objects/`, `ui/`, `docs/solutions/lua-ui-full-xml-policy.md` |
| Bundling, Save & Play, or TTS extension issues | [`TTS_BUNDLING_SETUP.md`](TTS_BUNDLING_SETUP.md) (§ Build pipelines: Main / XML / Full), [`TTS_MCP.md`](TTS_MCP.md) | `package.json`, `.tools/tts-save/`, `.tts/` |
| Reusing helpers or avoiding duplicate utilities | [`AVAILABLE_FUNCTIONS.md`](AVAILABLE_FUNCTIONS.md) | `lib/util.ttslua`, relevant modules |
| Timing utilities (`U.stagger` / `U.chain` / `U.await`) | [`Timing Optimizations/Agent-Handoff-Timing-API.md`](Timing%20Optimizations/Agent-Handoff-Timing-API.md), [`Timing Optimizations/Timing-Utilities-Plan.md`](Timing%20Optimizations/Timing-Utilities-Plan.md) | `lib/util.ttslua`, [`../docs/solutions/lua-wait-api-policy.md`](../docs/solutions/lua-wait-api-policy.md) |
| Hiding or revealing world objects | [`../docs/solutions/lua-hide-restore-policy.md`](../docs/solutions/lua-hide-restore-policy.md) | `core/objects.ttslua`, `GlobalHideObject` / `GlobalRestoreObject` |

## Core Architecture

| System | Read first | Source-of-truth code/data |
|---|---|---|
| Synchronization/reconcilers | [`Sychronizing Game Functionality/Reconciler Contract.md`](Sychronizing%20Game%20Functionality/Reconciler%20Contract.md), [`Sychronizing Game Functionality/Performance Audit.md`](Sychronizing%20Game%20Functionality/Performance%20Audit.md), game-night stage/scene/Spotlight audit: [`Sychronizing Game Functionality/Game Night Performance Recovery.md`](Sychronizing%20Game%20Functionality/Game%20Night%20Performance%20Recovery.md), [`Sychronizing Game Functionality/TTS-API-Heavy-Workload-Catalog.md`](Sychronizing%20Game%20Functionality/TTS-API-Heavy-Workload-Catalog.md), [`Sychronizing Game Functionality/TTS-API-Heavy-Workload-Usage-Inventory.md`](Sychronizing%20Game%20Functionality/TTS-API-Heavy-Workload-Usage-Inventory.md), [`../.cursor/rules/toronto-rising-synchronization.mdc`](../.cursor/rules/toronto-rising-synchronization.mdc) | `core/sync.ttslua`, `core/state.ttslua`, domain reconcilers |
| Multiplayer authority | [`Multiplayer Functionality/Preparing For Multiplayer.md`](Multiplayer%20Functionality/Preparing%20For%20Multiplayer.md), [`E2E Playbooks/Multiplayer-Session.md`](E2E%20Playbooks/Multiplayer-Session.md) (author session), [`E2E Playbooks/Multiplayer-E2E.md`](E2E%20Playbooks/Multiplayer-E2E.md) (agent checklist), [`Multiplayer Functionality/Join-Load Inventory.md`](Multiplayer%20Functionality/Join-Load%20Inventory.md) (engine vs Host Lua join cost), [`Multiplayer Functionality/Multiplayer-Session-Investigation-2026-07-12.md`](Multiplayer%20Functionality/Multiplayer-Session-Investigation-2026-07-12.md) (join timeouts + Hunger 5 pulse), [`../.cursor/rules/toronto-rising-multiplayer-authority.mdc`](../.cursor/rules/toronto-rising-multiplayer-authority.mdc), [`Sychronizing Game Functionality/Event Listener Policy.md`](Sychronizing%20Game%20Functionality/Event%20Listener%20Policy.md) | `core/global_script.ttslua`, `core/main.ttslua` (seat assign), `core/phases.ttslua`, event handlers, object scripts |
| Game phases | [`Phases/Phases Overview.md`](Phases/Phases%20Overview.md), Memoriam runtime: [`Phases/Memoriam.md`](Phases/Memoriam.md) | `core/phases.ttslua`, `core/session_explode.ttslua`, `core/memoriam.ttslua`, `lib/constants.ttslua` (`C.Phases`, `C.MemoriamSkyboxes`), `ui/storyteller/panel_phases.xml`, `ui/shared/panel_overlay_session_start.xml`, `ui/shared/panel_overlay_global_blindfold.xml` |
| Lua local function order | [`../docs/solutions/lua-local-function-order.md`](../docs/solutions/lua-local-function-order.md), [`../.cursor/rules/toronto-rising-lua-local-function-order.mdc`](../.cursor/rules/toronto-rising-lua-local-function-order.mdc) | Every touched `.ttslua` file |
| Seat occupancy / client connection (`absentFromSession`, `isPresent`, disconnect checkpoint) | [`../docs/solutions/seat-occupancy-and-connection.md`](../docs/solutions/seat-occupancy-and-connection.md), [`../.cursor/rules/toronto-rising-seat-occupancy-terms.mdc`](../.cursor/rules/toronto-rising-seat-occupancy-terms.mdc) | `core/player_connection.ttslua`, `lib/figurine_seat_layout.ttslua`, `core/hud_blindfold.ttslua` |
| Hide / restore objects (`y = -200`) | [`../docs/solutions/lua-hide-restore-policy.md`](../docs/solutions/lua-hide-restore-policy.md), [`../.cursor/rules/toronto-rising-hide-restore.mdc`](../.cursor/rules/toronto-rising-hide-restore.mdc) | `core/objects.ttslua`, any hide/stash/park call site |
| Object-script bundling | [`TTS_BUNDLING_SETUP.md`](TTS_BUNDLING_SETUP.md), [`../.cursor/rules/toronto-rising-object-script-bundling.mdc`](../.cursor/rules/toronto-rising-object-script-bundling.mdc) | `objects/`, `ui/ui_csheet*.ttslua`, `.tools/bundle-size-gate/` |

## Gameplay Systems

| System | Read first | Source-of-truth code/data |
|---|---|---|
| Dice and rolls | [`Dice System/Dice System Outline.md`](Dice%20System/Dice%20System%20Outline.md), [`Dice System/Custom Roll Mechanics.md`](Dice%20System/Custom%20Roll%20Mechanics.md), [`Dice System/Roll Broadcast Messages.md`](Dice%20System/Roll%20Broadcast%20Messages.md) | `core/dice.ttslua`, `core/roll_controller.ttslua`, `core/roll_ui.ttslua`, `lib/dice-roller.ttslua` |
| Conditions | [`PC Data & Tracking/Conditions System Guide.md`](PC%20Data%20%26%20Tracking/Conditions%20System%20Guide.md), [`../.cursor/skills/toronto-rising-conditions/SKILL.md`](../.cursor/skills/toronto-rising-conditions/SKILL.md) | `lib/condition_defs.ttslua`, `core/mechanics.ttslua`, roll mechanic modules |
| PC data/state | [`PC Data & Tracking/PC Tracking & State Behavior.md`](PC%20Data%20%26%20Tracking/PC%20Tracking%20%26%20State%20Behavior.md), [`PC Data & Tracking/Character Sheet Modifications.md`](PC%20Data%20%26%20Tracking/Character%20Sheet%20Modifications.md) | `lib/json/PCS.json`, `lib/pcs_data.ttslua`, `core/state.ttslua`, csheet UI modules |
| Player HUD/overlays | [`HUDs & Overlays/Player HUD Overview.md`](HUDs%20%26%20Overlays/Player%20HUD%20Overview.md), [`HUDs & Overlays/Global-UI-Image-Stacks.md`](HUDs%20%26%20Overlays/Global-UI-Image-Stacks.md) (remount weight: stacks / chrome tint / shared visibility), [`HUD_FUNCTIONS.md`](HUD_FUNCTIONS.md) | `core/hud_player.ttslua`, `core/hud_overlays.ttslua`, `ui/player/`, `ui/storyteller/`, `lib/util.ttslua` (audience visibility) |
| NPC spawning/spotlighting | [`NPC Object Spawning & Spotlighting/NPC Object Overview.md`](NPC%20Object%20Spawning%20%26%20Spotlighting/NPC%20Object%20Overview.md), [`NPC Object Spawning & Spotlighting/NPC Reconciler Procedure.md`](NPC%20Object%20Spawning%20%26%20Spotlighting/NPC%20Reconciler%20Procedure.md), [`NPC Object Spawning & Spotlighting/Storyteller Gameboard Control.md`](NPC%20Object%20Spawning%20%26%20Spotlighting/Storyteller%20Gameboard%20Control.md), Generic NPC spawn/import: [`NPC Object Spawning & Spotlighting/Generic NPCs.md`](NPC%20Object%20Spawning%20%26%20Spotlighting/Generic%20NPCs.md), NPC figurine + token art (add/change an NPC's image): [`NPC Object Spawning & Spotlighting/NPC Art Pipeline.md`](NPC%20Object%20Spawning%20%26%20Spotlighting/NPC%20Art%20Pipeline.md) | `core/npcs.ttslua`, `core/npc_spawn.ttslua`, `core/stage_tokens.ttslua`, `lib/npc_art_urls.ttslua` (generated by `npm run npc-art:urls` from Steam Cloud links), `core/generic_npcs.ttslua`, `core/npc_gameboard.ttslua` (+ siblings `npc_gameboard_{board,tokens,snaps,reconcile,apply,interactions,spotlight}`), `lib/npcs_data.ttslua` |
| Lighting/table layout | [`Rotational Coordinate Generator.md`](Rotational%20Coordinate%20Generator.md), [`Revision of Player Positioning/Revision of Player Positioning Proposal.md`](Revision%20of%20Player%20Positioning/Revision%20of%20Player%20Positioning%20Proposal.md), [`NPC Object Spawning & Spotlighting/NPC Light Object Data.jsonc`](NPC%20Object%20Spawning%20%26%20Spotlighting/NPC%20Light%20Object%20Data.jsonc) | `core/lighting.ttslua`, `lib/figurine_seat_layout.ttslua`, `lib/figurine_frame.ttslua`, `lib/rotational-seat-layout.ttslua`, `lib/constants.ttslua`, `lib/seat_role_offsets.ttslua` |
| Soundscape/audio | [`Soundscape & Audio/SOUNDSCAPE_LUA_IMPLEMENTATION.md`](Soundscape%20%26%20Audio/SOUNDSCAPE_LUA_IMPLEMENTATION.md), [`Soundscape & Audio/SOUNDSCAPE_UNITY_SETUP.md`](Soundscape%20%26%20Audio/SOUNDSCAPE_UNITY_SETUP.md), [`Soundscape & Audio/UNITY_VS_TTS_AUDIO_LIFECYCLE.md`](Soundscape%20%26%20Audio/UNITY_VS_TTS_AUDIO_LIFECYCLE.md) | `core/soundscape.ttslua`, `lib/soundscape_catalog.ttslua`, `lib/guids.ttslua` |
| Scenes/scene library | [`Storyteller Dashboard Docs/Scene Import Guide.md`](Storyteller%20Dashboard%20Docs/Scene%20Import%20Guide.md) — library row contract (dashboard ops, `validateRow`, chairs), live mirror / fork / unlink / End, present-day clock, Apply, switching scenes (TOR-569; dashboard is the only editor, TOR-718). | `core/scenes.ttslua`, `core/scene_library.ttslua`, `core/storyteller_scenes_panel.ttslua`, `dashboard/scene_library.ttslua`, `lib/figurine_seat_layout.ttslua` (`checkOccupancy`), `lib/skyboxes_catalog.ttslua` (`npm run skyboxes:import`, after `cloud-asset-sync`: keys/labels/Memoriam periods from Sheet ranges `SKYBOXCSV`, `SKYBOXMEMORIAMCSV` (Memoriam NPCs: `MEMORIAMNPCCSV` → `data/memoriam-npcs.json`); links from `assets/Skyboxes/skybox_<key>.jpg` and `GenericSkybox_<n>.jpg` via the manifest; a sheet key with no file fails the import). Memoriam chronology: `C.MemoriamSkyboxKeysByCharacter` / `C.getMemoriamSkyboxesForCharacter` in `lib/constants.ttslua`. Memoriam panel art: `assets/Memoriam/` → generated `lib/cloud_memoriam_panels.ttslua` (`npm run cloud-asset-sync`) → `panelA–D.url` at Constants load; `C.resolveMemoriamPanelURL`. |
| Projects/coteries | [`Projects/Project System Overview.md`](Projects/Project%20System%20Overview.md). Dated reading of the running PC projects: [`Projects/Current PC Projects.md`](Projects/Current%20PC%20Projects.md) (save slot 230, November 20, 2026). | `lib/json/Coterie.json`, `lib/coterie_data.ttslua`, `core/coterie.ttslua`, `core/projects.ttslua` |

## Tooling And Generated Outputs

| Area | Read first | Notes |
|---|---|---|
| Build/generator scripts | `package.json`, [`scripts/`](scripts/) | Path-sensitive; many package scripts call `.dev/scripts/*` |
| Asset links (Steam Cloud) | Policy [`../docs/solutions/cloud-asset-ownership.md`](../docs/solutions/cloud-asset-ownership.md) (gates `check:asset-ownership` / `check:asset-references`), [`../.tools/tts-cloud/README.md`](../.tools/tts-cloud/README.md), [`../.tools/Cloud-Asset-Sync-Plan.md`](../.tools/Cloud-Asset-Sync-Plan.md) (job config, outputs, purge rules), author guide [`!! User Guides/Cloud Assets — Step by Step.md`](!!%20User%20Guides/Cloud%20Assets%20%E2%80%94%20Step%20by%20Step.md), [`custom-ui-assets/Asset URL Survey.md`](custom-ui-assets/Asset%20URL%20Survey.md) (pre-migration snapshot) | `assets/` (gitignored mirror of Cloud) is the source of truth; `.tools/cloud-asset-sync.jsonc` jobs write every link; generated `lib/cloud_*.ttslua` + `lib/json/cloud-assets.json` |
| TTS save patch hooks | [`../.tools/tts-save/README.md`](../.tools/tts-save/README.md) | Daily save snapshot + soundscape emitter silencing in `npm run build` |
| Complications deck sheets / save assembly | [`../.tools/complications/decks/README.md`](../.tools/complications/decks/README.md) | `assets/Objects/Deck of Complications/` (private PNGs), `.tools/complications/decks/settings/` (ordered sidecars), `complicationsDeckSheets` Cloud manifest job, `npm run complications:decks` after sync/consolidation in Full build |
| TTS save inventory | [`TTS_BUNDLING_SETUP.md`](TTS_BUNDLING_SETUP.md), [`custom-ui-assets/README.md`](custom-ui-assets/README.md) | `.dev/TS_Save_230.json` is a local ignored working snapshot used by save-analysis scripts |
| CSV to Markdown parser | [`CSV to Markdown Parser/README.md`](CSV%20to%20Markdown%20Parser/README.md) | Local app; package scripts use this path |
| Storyteller dashboard | [`storyteller-dashboard/README.md`](storyteller-dashboard/README.md), [`storyteller-dashboard/PLAYWRIGHT.md`](storyteller-dashboard/PLAYWRIGHT.md) (dedicated Playwright Chrome, no extension banner), [`storyteller-dashboard/TESTING.md`](storyteller-dashboard/TESTING.md), [`Storyteller Dashboard Docs/Generic NPCs.md`](Storyteller%20Dashboard%20Docs/Generic%20NPCs.md), [`Storyteller Dashboard Docs/Scene Import Guide.md`](Storyteller%20Dashboard%20Docs/Scene%20Import%20Guide.md), [`Storyteller Dashboard Docs/Live Push Channel.md`](Storyteller%20Dashboard%20Docs/Live%20Push%20Channel.md) (TTS→dashboard push transport, topics, mark sites; no polling), [`Storyteller Dashboard Docs/Listening to TTS.md`](Storyteller%20Dashboard%20Docs/Listening%20to%20TTS.md) (agent guide: what TTS broadcasts and what a dashboard view should listen for), [`../dashboard/README.md`](../dashboard/README.md) (TTS Lua bridge under `dashboard/`), [`../.cursor/rules/toronto-rising-dashboard.mdc`](../.cursor/rules/toronto-rising-dashboard.mdc) | Second-monitor **Storyteller-only** web app (never a player HUD). Same git/GitHub repo as TTS Lua; dashboard-only tracking is [`storyteller-dashboard/agent/Running Tasklist.md`](storyteller-dashboard/agent/Running%20Tasklist.md). Stack: Vite + React + Node on port 8788. Generic NPC rows refresh from **Generics Export** on dashboard server startup. Scenes catalogs: `npm run dashboard:scene-catalogs` (also dashboard `dev`/`build`); polar stagger reads STAGE_BOARD from the live TTS save. Scene Import Guide is the scene library row contract. Playwright must use the dedicated TorontoRising Chrome with the automation infobar off, not `--extension` into Cursor Chrome (that debugger bar shrinks the layout). |
| Sheets Obsidian dashboard | [`sheets-obsidian-dashboard/README.md`](sheets-obsidian-dashboard/README.md) | Local app with ignored runtime outputs |
| Soundtrack wizard (shareable screener kit) | [`soundtrack-wizard/README.md`](soundtrack-wizard/README.md), [`soundtrack-wizard/DESIGN.md`](soundtrack-wizard/DESIGN.md) | Friend-facing download → screen → calibrate → loudness/fade prepare package; design parked 2026-11. TR-local screening remains [`Background Music Audit/README.md`](Background%20Music%20Audit/README.md) |
| Background music audit (TR-local) | [`Background Music Audit/README.md`](Background%20Music%20Audit/README.md) | DSP + CLAP ranking, Plague Tale calibration, MPC playlists for this machine’s library |

## Chronicle And Reference Data

| Area | Path | Notes |
|---|---|---|
| Consolidated named spreadsheet exports and consumer migration | [`Chronicle Data/Spreadsheet Exports.md`](Chronicle%20Data/Spreadsheet%20Exports.md), [`schema`](Chronicle%20Data/Spreadsheet%20Export%20Contract.json) | Eleven prepared `EXPORT_*` packages, exact headers, current importer/runtime routes, validation, review items, and the boundary before switching FULL/Dashboard readers |
| Chronicle Google Sheets (source of truth for aspects, resonance, characters, weather, V5 rules) | [`Chronicle Data/Google Sheets.md`](Chronicle%20Data/Google%20Sheets.md) | Sheet ids, tab map, Drive MCP and public CSV access, privacy rule; `C.Districts` / `C.Sites` (`npm run locations:import` → `lib/locations_catalog.ttslua`) and the weather schedule (`npm run weather:import`) are generated from the sheets |
| Chronicle/campaign material | [`Chronicle Data/`](Chronicle%20Data/) | Human review preferred; not engineering source of truth unless code explicitly consumes generated data |
| TTS API reference | [`tts-api/`](tts-api/) and [`TTS-Scripting-Guide.htm`](TTS-Scripting-Guide.htm) | Vendored/reference material |
| Positioning guide | [`User Guides/TTS-3D-Positioning-Coordinate-Utilities.md`](User%20Guides/TTS-3D-Positioning-Coordinate-Utilities.md) | Useful for coordinate/math tasks |

## Path-Sensitive Notes

Moving these paths requires a dedicated reference update.

- `.dev/Sychronizing Game Functionality/` is misspelled but path-sensitive.
- `/tr-start`, `/tr-inbox`, and `/tr-quick` are current workflows, not permanent commitments.
