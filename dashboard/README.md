# Dashboard Lua bridge

Execute-lua modules used by the Storyteller Dashboard (`.dev/storyteller-dashboard/`). These talk to `gameState` through Global entry points, but they are not general TTS table logic — keep them here instead of `core/`.

| Module | Require | Global entry |
| --- | --- | --- |
| `pc_sheet.ttslua` | `dashboard.pc_sheet` | `GlobalDashboardPcSheetSnapshot` / `GlobalDashboardPcSheetApply` |
| `pc_sheet_traits.ttslua` | `dashboard.pc_sheet_traits` | none — registered in `pc_sheet.ttslua` `EXTENSIONS` (Page 2 disciplines/powers/rituals, Page 3 advantages, `projectStakes`) |
| `pc_sheet_xp.ttslua` | `dashboard.pc_sheet_xp` | none — `EXTENSIONS` (Experience Log append / Apply to All / undo, `lastXpEntry`) |
| `pc_sheet_relationships.ttslua` | `dashboard.pc_sheet_relationships` | none — `EXTENSIONS` (Page 4 `relationshipUpsert` / `relationshipDelete` via `core.relationships`, `relationships` snapshot rows) |
| `pc_sheet_display_panel.ttslua` | `dashboard.pc_sheet_display_panel` | none — `EXTENSIONS` (CSHEET display panel broadcast / hide / save / delete; `displayPanel` + `displayBroadcasts` snapshot fields; world apply via `core.csheet_display_panel`) |
| `projects.ttslua` | `dashboard.projects` | `GlobalDashboardProjectsSnapshot` / `GlobalDashboardProjectsApply` — sheet Page 5 projects (Companion lasting SoT; Dashboard mirrors ongoing via `upsertFromCompanion` / `removeFromCompanion`; Page 5 UI is read-only) |
| `world_snapshot.ttslua` | `dashboard.world_snapshot` | `GlobalDashboardWorldSnapshot` — phase, scene, clock anchor (plus tonight's dusk/dawn and scheduled temperature), soundscape and seats slices; the same builders feed the world push topics |
| `scenes.ttslua` | `dashboard.scenes` | `GlobalDashboardScenesApply` — Scenes tab commands (phase, spotlight, clock, soundscape, seat presence, play/end scene); replies `{ ok, error? }` and the push channel carries the result |
| `scene_library.ttslua` | `dashboard.scene_library` | `GlobalDashboardSceneLibrarySnapshot` (read; `e2e_*` test rows left out) and the `upsertScene` / `setSceneStatus` / `deleteScene` ops of `GlobalDashboardScenesApply` — the dashboard's master scene library writes the rows TTS plays; `upsertScene` refuses rows TTS could not play (`SceneLibrary.validateRow`). Contract: `.dev/Storyteller Dashboard Docs/Scene Import Guide.md` |
| `push.ttslua` | `dashboard.push` | none — live push (`DashPush.seat`, `DashPush.projects` with the Projects snapshot, `DashPush.markWorldDirty`); see `.dev/Storyteller Dashboard Docs/Live Push Channel.md` |

## Load guard

TTS runs the Global chunk (so every `Global*` entry is callable) many seconds before `onLoad` reads the save into `gameState`. Dashboard execute-lua that lands in that gap would read an empty state, and any write would be discarded when `S.InitializeGameState` replaces `gameState`. Every dashboard entry above therefore checks `S.isReady()` first (`dashboardLoadingRefusal` in `core/global_script.ttslua`) and returns `{ ok = false, loading = true, error = "TTS is still loading the save…" }`. The PCs tab shows that message and retries every 3 seconds while the tab is open.

New dashboard Global entries must start with the same guard.

## PC sheet extensions

PC Advantage snapshots include `portraitOptions` from the generated recipient assignments. The full sheet snapshot also carries `coterieData` and `courtPortraits`. `advantageUpsert` saves or clears a PC's `portrait` reference and rejects images assigned only to other recipients. The Page 3 Cloud job supplies those images to the PC's object UI.

`courtAdvantageUpsert` and `courtAdvantageDelete` edit the Coterie, Domain or Haven arrays through `core.coterie`, which already reconciles the shared Court UI. These commands skip the selected PC's normal seat sync. Court creation activates a baked blank slot. Deletion preserves the slot's index, and category moves require a free destination before retiring the source.

`pc_sheet.ttslua` keeps the seat snapshot and the Page 1 ops. Each sibling module in its `EXTENSIONS` list exports:

- `ops[op] = function(color, pid, cmd) -> err|nil` — dispatched before the built-in ops; `pid` is already checked (never the Storyteller). Return a plain-English error string to reject; the dashboard shows it in the open popup.
- optional `snapshotFields(color, pid, stats) -> table` — keys merged into that seat's snapshot.

Add new sheet pages as new sibling modules rather than growing `pc_sheet.ttslua`.

Do **not** `require("dashboard.*")` from object-hosted scripts (same bundling rule as `core.*`).
