# TTS Tools Extension - Bundling Setup Guide

## Agent Routing

Read this when:
- changing Save & Play, bundling, object-script, or custom UI asset workflows
- debugging TTS extension path/module resolution
- editing scripts that read or write `.dev/TS_Save_230.json`

Source of truth:
- `package.json`
- `.tools/`
- `.vscode/settings.json`
- `.tts/objects/Global.lua` stub behavior
- `core/global_script.ttslua`

Verification:
- `npm run build` (Main — default Ctrl+Shift+B)
- `npm run build:xml` after XML / HUD template edits
- `npm run build:full` after JSON / sheet / constants / CustomUIAssets inputs
- `npm run check:bundle-size-gate`
- Save & Play in TTS for runtime bundling behavior

Status: current workflow guide; generated outputs and save snapshots are local/ignored unless a script writes committed stubs.

## Build pipelines

Three npm scripts / VS Code tasks (`.vscode/tasks.json`):

| Pipeline | npm | VS Code task | When to run |
| --- | --- | --- | --- |
| **Main** (default) | `npm run build` | **BUILD PIPELINE (Main)** | Before most Save & Play — daily save backup, gates, object stub fix |
| **XML** | `npm run build:xml` | **BUILD PIPELINE (XML)** | After UI XML / template / Global HUD edits (includes Main) |
| **Full** | `npm run build:full` | **BUILD PIPELINE (Full)** | After JSON data, Google Sheet imports, constants cleanup, CustomUIAssets merge, Cloud asset sync, NPC art (`npc-art:draw` before the sync, `npc-art:urls` after — [NPC Art Pipeline](NPC%20Object%20Spawning%20%26%20Spotlighting/NPC%20Art%20Pipeline.md)), E2E playbook markdown — same coverage as the former single `npm run build` |

Helpers: `build:gates`, `build:stubs`, `build:xml-tooling`, `build:all-tooling` (Full without the daily backup). `build:full` runs the daily backup, silence-emitters, then `build:all-tooling`, and writes a review log. Near the end of Full tooling, **Bundle Into Save** (`npm run tts-save:bundle-into-save`) injects current scripts from `.tts/objects` into the main save (`TS_Save_230`). If cloud sync found an object-image target missing from that save, FULL stops immediately after this injection and does not refresh `TS_Save_9001`. Otherwise session-start generation copies that save into `TS_Save_9001` (with its own restore-block Global). No separate inject into 9001.

Full also runs `complications:decks` after cloud asset sync and consolidation. It assembles the two source decks from the eight private deck sheet PNGs and checked-in sidecars, and skips unchanged inputs. Install filenames and load/verification instructions: [Complications deck assembly](../.tools/complications/decks/README.md). Main/XML builds do not regenerate these decks.

Full publishes the Player Companion (map, pins, and deck) onto the existing companion worker address. Escape hatch for that publication: `TR_SKIP_PLAYER_MAP_PUBLISH=1`.

**Full build review log:** only `npm run build:full` collects warnings, hard errors, and a few other notes worth reading into `.dev/build-logs/full-build-review.txt` (gitignored) and opens that file when it has any entries. Each Full build replaces that file; notes are not added onto the previous review. Terminal spinner frames and color codes are left out. Routine lines stay in the terminal: successful file writes, a daily backup still inside 24 hours, emitters already parked on silent, and "No NPC art discrepancies." A clean Full build prints `Full build review: nothing to flag.` and does not open a file. What counts is `.tools/build-review/classify.cjs`. `console.warn` and `console.error` are collected unless that file lists them as routine progress. A `console.log` is collected only when it matches a note pattern there, or when the line starts with `[build-review]`.

**XML pipeline** runs: CSHEET defaults + NPC control board embeds, `ui-xml-templates:embed`, debug light + Prince’s Court placeholders + color template expansion, roll dashboard/options, then `ui-global-xml:embed`. It does **not** fetch sheets or regenerate location modals from constants (use Full / `skyboxes:import` for that).

## Overview

Based on the [TTS Tools documentation](https://sebaestschjin.github.io/tts-tools/editor/latest/bundling.html), here's how bundling works and how to troubleshoot issues.

## How Bundling Works

**Important**: The TTS Tools extension works with files in the `.tts/objects/` directory. This is the "output directory" where the extension stores scripts it reads from TTS.

### Global script source of truth (read this)

- `.tts/objects/Global.lua` stays a **stub** only: `require("core.global_script")`. With TTS Tools **Preserve Global Stubs** on, a game load keeps that stub. Sync will replace a bundled `Global.lua` only when reversing the bundle yields that same `require` line. It will not copy a session-start restore block, or the raw bundle, over the stub.
- The session-start save's Global script is a bundle and includes luabundle's metadata comment, so tools can tell it is already bundled. That comment is required. The restore block is generated into the save. It does not belong in the editor stub.
- **All global game logic** lives in **`core/global_script.ttslua`** (same `require()` roots as `lib/`, `core/`, and `dashboard/`). Edit that file, not the stub, when adding `onLoad`, HUD handlers, etc.
- **Local function order (top recurring runtime bug):** In **every** `.ttslua` file you edit (especially `core/global_script.ttslua`), declare each **`local function`** **before** any `Global.*` / `HUD_*` / `local function` / callback that calls it — or **forward-declare** (`local foo` at top, assign later). Otherwise Lua treats the name as a global → **`attempt to call a nil value`** at Save & Play. **`npm run build` does not catch this.** Agents: grep helper vs caller line numbers before marking work done. See [`docs/solutions/lua-local-function-order.md`](../docs/solutions/lua-local-function-order.md) and `.cursor/rules/toronto-rising-lua-local-function-order.mdc`.

See also [`README.md`](../README.md) at the repo root (Global script overview).

**Rolandostar / `Global.-1.lua` in Temp:** The synced file under e.g. `%LocalAppData%\Temp\TabletopSimulator\Tabletop Simulator Lua\` is **not** where `require()` looks. Module names like `core.global_script` resolve against your **project workspace** (`core/global_script.ttslua`, `lib/…`). Prefer **`require("core.global_script")`** in the stub. If a save or old stub still says **`require("global.global_script")`**, the repo provides a one-line shim at [`global/global_script.ttslua`](../global/global_script.ttslua) so that id keeps working; **edit game logic only in `core/global_script.ttslua`.** In a **multi-root** VS Code/Cursor window, put **this repo first** (or use a single-folder window) so the extension’s include path finds `core/` and `global/`.

1. **Entry Point (stub)**: `.tts/objects/Global.lua` is what the extension bundles first; it should only `require("core.global_script")`.
2. **Module Files**: Your module files (e.g., `lib/util.ttslua`, `core/state.ttslua`, `core/global_script.ttslua`, `dashboard/pc_sheet.ttslua`) are in the workspace directory
3. **Require Syntax**: Use dot notation: `require("lib.util")` for `lib/util.lua` or `lib/util.ttslua`; `require("dashboard.pc_sheet")` for dashboard bridge modules under `dashboard/`
4. **Bundling Process**: When you use "Save and Play":
   - Extension reads `.tts/objects/Global.lua`
   - For each `require()` call, it looks for the file in the workspace directory (based on `ttsEditor.includePath`)
   - It bundles everything into one script
   - Sends the bundled version to TTS
   - Saves a copy to `.tts/bundled/Global.lua`

## Rolandostar (`tabletopsimulator-lua`): Temp folder vs this repo

Official reference: [Module resolution](https://github.com/rolandostar/tabletopsimulator-lua-vscode/blob/main/docs/content/extension/moduleResolution/index.md) (same content as [tts-vscode.rolandostar.com — Module resolution](https://tts-vscode.rolandostar.com/extension/moduleResolution)).

**Symptom:** Save & Play / catalog errors like **Could not catalog `<Include />` — file not found: `defaults_classes`** (or similar), and the error or tooltip mentions **`...\AppData\Local\Temp\TabletopSimulator\Tabletop Simulator Lua`**.

**Why:** Pulling scripts from TTS writes copies under that **Temp** tree. **`require`** and **`<Include src="...">`** are **not** resolved from “the folder where `Global.-1.lua` lives” as a project root. The extension uses an **ordered search** per the doc above: **Documents/Tabletop Simulator** first, then **`ttslua.fileManagement.includePaths`**, then **folders opened in the workspace**. In practice (rolandostar with this repo), **`<Include src>`** is resolved from the **workspace folder root**: use paths like **`ui/defaults_tags.xml`**, **`ui/storyteller/panel_camera.xml`**, not bare **`defaults_tags.xml`** (which would look next to the repo root). If catalog runs only against **Temp** while your real **`ui/*.xml`** lives in the **repo**, also ensure the repo is the Save & Play working directory and on the search path.

**Repo defaults (committed):** [`.vscode/settings.json`](../.vscode/settings.json) sets:

- **`ttslua.fileManagement.includePaths`:** `["${workspaceFolder}"]` — adds this clone as an **additional** search root (priority2 in the doc), so `require` / `<Include>` can find **`core/`**, **`lib/`**, **`ui/`** regardless of Temp.
- **`ttslua.fileManagement.luaSearchPattern`:** `["?", "?.lua", "?.ttslua"]` — the extension default is **`?.lua`** only; this project uses **`.ttslua`** modules, so **`?.ttslua`** must be listed per [Lua search-path patterns](https://www.lua.org/pil/8.1.html) as described in the module-resolution doc.

**What to do if errors persist:**

1. **Open this folder as the workspace** — **File → Open Folder…** → `toronto-rising-tts` (single-folder is simplest). For **multi-root**, open the **repo** folder, not only Temp.
2. **Change working directory for Save & Play** — Command **“TTS Lua: Change working directory where scripts will be saved to and loaded from.”** (`ttslua.changeWorkDir`). Point it at **`toronto-rising-tts`** so the extension loads/bundles from **`ui/Global.xml`** and the rest of the tree (see [issue #20](https://github.com/rolandostar/tabletopsimulator-lua-vscode/issues/20)).
3. **Debug resolution** — `"ttslua.misc.debugSearchPaths": true` and **Developer Tools** (**Ctrl+Shift+I**); see [Debugging module resolution](https://tts-vscode.rolandostar.com/support/debugModuleResolution).

**Settings note:** Sebaestschjin uses **`ttsEditor.*`**. Rolandostar uses **`ttslua.*`**. This repo’s layout expects **`core/`**, **`lib/`**, **`ui/`** at the **repository root**.

## Workflow

### Recommended Workflow

1. **Edit global logic**: Use **`core/global_script.ttslua`** (not the `.tts/objects/Global.lua` stub).
2. **Edit other modules**: Edit files in `lib/` and `core/` directly.
3. **Keep the stubs**:
   - `.tts/objects/Global.lua` is one line, `require("core.global_script")`.
   - `.tts/objects/Global.xml` is a thin `<Include src="ui/Global.xml" />` (under 4 KB). If this file is a full expanded HUD dump (~1 MB), Save & Play **will not** re-expand from `ui/` and your panel edits under `ui/player/` never reach TTS.
   - Neither stub is tracked in git (see [`.gitignore`](../.gitignore)). TTS Tools keeps them when **Preserve Global Stubs** is on.
4. **Bundle and send**: Use "Save and Play" - extension will:
   - Read `.tts/objects/Global.lua` / `Global.xml`
   - Resolve all `require()` / `<Include>` calls from the workspace (including `ui/Global.xml` → your panel files)
   - Bundle everything together
   - Send to TTS
5. **If HUD XML looks stale after editing `ui/`**: Check that `.tts/objects/Global.xml` is still the Include stub (not an expanded dump). Restore the stub, Save & Play again. An already-mounted HUD may also need **Refresh XML** / remount so `UI.setXml` picks up the new tree.

### Working with Bundled Only

1. Edit `.tts/bundled/Global.lua` directly
2. Use "Save and Play (Bundled)" to send as-is (no bundling)

### Bundle Into Save (all matching objects, no TTS)

Preferred offline install: bundle every stub under `.tts/objects` and write `LuaScript` / `XmlUI` into save JSON by GUID (including objects nested in containers). Does not need TTS running.

**FULL:** runs on the main save (`TS_Save_230`) **before** session-start generation, so `TS_Save_9001` inherits the injected object scripts when it is copied. Session-start still writes its own Global.

**Manual:**

```text
npm run tts-save:bundle-into-save
npm run tts-save:bundle-into-save -- --saveName 230 --no-backup
```

Requires a sibling build of [tts-tools](../../tts-tools) `packages/savefile` (`npm run build --prefix packages/savefile`). Object stubs must already exist under `.tts/objects` (Get Objects / prior sync). Extension command: **TTS Editor: Bundle Into Save**.

### Inject bundled Global into save JSON (no External Editor send)

When you only need **Global** (or extension **Save & Play** hangs on “Sending Scripts” from huge object bundles), you can patch Global only into the on-disk save file — same parse → mutate → backup → write pattern as [`cloud-asset-sync.js`](../.tools/cloud-asset-sync.js). Prefer **Bundle Into Save** when object scripts should update too.

**Prerequisites**

1. Bundle Global first (extension bundle step, or any flow that writes `.tts/bundled/Global.lua` and `Global.xml`).
2. Know your TTS save slot (e.g. `123` → `TS_Save_123.json`).
3. **Close TTS** or load a different slot before patching (avoid writing while the game holds the file open).

**Cursor task**

**CLI:** `node .tools/tts-save/inject-bundled-global-from-save-name.js --saveName <id>` — writes root `LuaScript`, `XmlUI`, and clears `LuaScriptState`. (No longer a Run Task; use when you need a surgical inject without Save & Play.)

**CLI**

```text
npm run tts-save:inject-global -- --saveName 123
```

Optional: `--savesDir <path>` (override Saves folder), `--lua`, `--xml`, `--dryRun`, `--noBackup`.

Default Saves folder resolution: `--savesDir` → env `TTS_SAVES_DIR` → `tts-assets.config.json` `savesDir` → first existing candidate (`D:/Owner/Documents/.../Saves`, OneDrive, `%USERPROFILE%/Documents/...`) → hard default `D:/Owner/Documents/My Games/Tabletop Simulator/Saves`.

**After inject**

1. Load the patched save from the TTS menu.
2. Save in-game if you want the slot persisted.

A timestamped backup is written beside the save (`TS_Save_<n>.pre-inject-global.<timestamp>.json`) unless `--noBackup`.

**Scope:** Global Lua + Global UI only. Object scripts (character sheets, dice bags, etc.) are unchanged.

### Inject join-minimal + Arm Loading purge (TOR-439)

Writes expanded `ui/Global.join_minimal.xml` into save `XmlUI`, and by default also applies the same Loading cuts as Host **Arm Join XML**:

- Slim global `CustomUIAssets` to join-minimal image keep-list
- Remove soundscape emitters from `ObjectStates`
- Patch `LuaScriptState.connectionControls` (`joinXmlArmed`, `deferSetXml`, asset + cold-pool backups for staged restore 1–3)

Does **not** replace `LuaScript`. Use `--xmlOnly` for XmlUI + armed flags only. Pre-inject file copies go to `{backupDir}/join-minimal-inject/` from `tts-assets.config.json` (not the TTS Saves folder).

```text
npm run tts-save:inject-join-minimal -- --saveName 123
npm run tts-save:inject-join-minimal -- --saveName 123 --xmlOnly
```

Then File → Load. Do not Save & Play / inject-global before that load. Author confirmed (2026-07-30): CustomUIAssets load whether or not XmlUI references them — purge is required for Loading relief. See [Join-Load Inventory](Multiplayer%20Functionality/Join-Load%20Inventory.md).

### Issue 0: Connection Refused (ECONNREFUSED 127.0.0.1:39999)

**Symptom**: Error in Extension Host: `Error: connect ECONNREFUSED 127.0.0.1:39999`

- "Save & Play" doesn't work
- "Load Objects" doesn't work
- Extension can't communicate with TTS

**Root Cause**: The extension connects to TTS on port **39999** (External Editor API). Get Lua Scripts can work while Save & Play hangs — often because Save sends **all modified object bundles** (~150 MB for this mod), not because External Editor is “disabled” in a menu (there is no such toggle in current TTS builds).

**Solution**:

1. **Ensure TTS is Running** with your save loaded when using the extension.
2. **Verify port 39999** while TTS has a table open: `netstat -ano | findstr ":39999"` should show `LISTENING`.
3. **Avoid port 39998 conflicts** — only one listener (extension or repo tts-bridge/MCP). See Issue 0b.
4. **Prefer Global-only deploy** when object scripts did not change — use **Inject bundled Global into save JSON** (above) or in-game paste of `.tts/bundled/Global.lua` + `Global.xml`.
5. **Alternative: Manual Script Loading** — paste bundled Global into the in-game Scripting editor and Save & Play there.

**Note**: External Editor is built into TTS when a game is loaded; no in-game checkbox is required.

### Issue 0b: Port 39998 already in use (EADDRINUSE)

**Symptom**: Local tooling that binds the port directly (for example `npm run tts-bridge:listen`) fails with `listen EADDRINUSE` on `127.0.0.1:39998`. Gateway clients (TTS Tools extension, Storyteller Dashboard, the extension's bundled MCP) share the port through **39997** and do not hit this.

**Root cause**: In the External Editor protocol, **your editor** (or bridge process) must listen on **39998** so Tabletop Simulator can open **outbound** connections to deliver `print` output, errors, return values, etc. Only **one** process at a time can bind that port.

**What to do**:

1. Quit or disable other External Editor integrations that listen on **39998** (e.g. another VS Code / Cursor extension talking to TTS at the same time).
2. Or stop leftover **node** holders (Storyteller Dashboard, `tts-bridge:listen`) with `npm run tts-bridge:free-port` (Cursor **Run Task → FREE TTS EDITOR PORT (39998)**). That does **not** stop Cursor or Tabletop Simulator. Cursor’s TTS Tools bind is often IPv6 (`::`) and can coexist with an IPv4 `127.0.0.1` listener.
3. Then start the bridge again if that is the tool you want on the port.

See [TTS_MCP.md](TTS_MCP.md) for the bundled MCP server and agent guidance.

### Issue 1: Extension Not Reading Your Script

**Symptom**: Changes don't appear in TTS

**Root Cause**: Save & Play bundles from `.tts/objects/Global.lua`. If that file is the full bundled script instead of the stub, the extension bundles the bundle. Logic belongs in `core/global_script.ttslua`.

**Solution**:

- Restore `.tts/objects/Global.lua` to only `require("core.global_script")` if it is no longer that line. With **Preserve Global Stubs** on, a later sync keeps the stub.
- Edit **`core/global_script.ttslua`** for global script changes.
- Module files in `lib/` and `core/` are resolved automatically during bundling.

**Important**: The `.tts/objects/` directory is the extension’s sync target; **`core/global_script.ttslua`** is the source of truth for global Lua logic.

### Issue 2a: Module only used inside functions → missing from bundle

**Symptom**: Console shows `DEBUG.workspaceNdjsonBegin: lib.workspace_ndjson_log unavailable` (or
`require failed: ...`) while another explicit debug export such as **Print State** still works.

**Cause**: Some bundlers only pull in modules reachable from **top-level** `require("...")` on the dependency graph. A module loaded **only** via `pcall(require, ...)` inside a function may never be embedded, so it is missing at runtime.

**Solution**: Add a **module-level** `require("lib_that_must_ship")` once from an entry module (e.g. `core/debug.ttslua` already preloads `lib.workspace_ndjson_log`). Do the same for any other “lazy” dependency you need in TTS.

**Object scripts** (e.g. character sheet `ui/ui_csheet.ttslua`): stubs are only `require("ui.ui_csheet")`. Anything you `require` **inside** a function may be **missing at runtime**. Keep **`require("lib.workspace_ndjson_log")`** (and similar) at **file top level**.

### Issue 2: Require Path Errors

**Symptom**: `Tried to require "lib.util", but no such module has been registered`

**Solution**:

- Ensure files exist: `lib/util.ttslua` or `lib/util.lua`
- Check require path uses dots: `require("lib.util")` not `require("lib/util")`
- Verify workspace root is correct (extension searches from workspace directory)
- Check if "include path" setting needs adjustment

### Issue 3: Special Characters in Filenames

**Symptom**: Files with `++` or other special chars in names

**Solution**:

- The bundler handles `console++.lua` correctly
- Use `require("lib.Console.console++")` as-is
- If issues persist, consider renaming to `console_plus_plus.lua`

### Issue 4: Extension Settings

**Correct Settings** (for TTS Tools extension):

```json
{
  "ttsEditor.includePath": ".",
  "ttsEditor.enableMessages": true
}
```

**Explanation**:

- `ttsEditor.includePath`: Relative path from workspace root where modules are located. Default is `"src"`, but since our files are in the root (`lib/`, `core/`), we use `"."` (current directory).
- `ttsEditor.enableMessages`: Enables handling of custom messages from TTS (for external command support).

**Old Settings** (for older extension - remove these):

- `TTSLua.includeOtherFiles` - Not used by TTS Tools
- `TTSLua.bundleSearchPattern` - Not used by TTS Tools
- `TTSLua.includeOtherFilesPaths` - Not used by TTS Tools

## Player character data (`lib/json/PCS.json`)

- **Authoring**: Edit chronicle PC definitions in **`lib/json/PCS.json`** (source of truth in git).
- **TTS runtime**: Lua cannot read arbitrary files on disk. After changing the JSON, regenerate the embedded module:
  - From repo root: `node .dev/scripts/generate_pcs_data_lua.js`
  - This rewrites **`lib/pcs_data.ttslua`** (large file, committed) so `require("lib.pcs_data")` decodes the JSON inside Tabletop Simulator.
- Game code uses `PCS.getPC(charKey)`; player seats and `charKey` come from **`lib/constants.ttslua`** (`C.PlayerData`).

## Character sheet defaults (`ui/player/csheets/csheet_defaults.xml`)

- **Authoring**: Edit shared character sheet UI defaults in **`ui/player/csheets/csheet_defaults.xml`**.
- **TTS runtime**: `UI.setXml(...)` cannot resolve `<Include>` from runtime strings, so dynamic character sheet pages use generated Lua defaults:
  - From repo root: `node .dev/scripts/generate_csheet_defaults_lua.js`
  - This rewrites **`lib/csheet_defaults_xml.ttslua`** (committed) so dynamic XML builders can embed the same defaults while XML remains the source of truth.
- The default VS Code build task runs **Main** (`npm run build`: gates + stub fix). CSHEET defaults / XML generators run in **`npm run build:xml`** or **`npm run build:full`**.

## Character sheet pages 1–8 (object UI)

Every `CSHEET_PAGE_<n>_<COLOR>` object has a one-line stub under **`.tts/objects/`** (normalized by `npm run tts-objects:fix-stubs`):

```lua
require("ui.ui_csheet")
```

**NPC gameboard objects** (same script / build task):

| Object prefix | Lua stub | XML stub |
| --- | --- | --- |
| `DICEBAG_*` | `require("objects.dice_bag")` | **none** (invisible `createButton` roll target — no Custom UI file). **Thin bundle only** (~3 modules / ~54 KB): `lib.dice_kinds`, `lib.guids`. Tray Y offset during live rolls: `Global.call("GlobalGetPcRollTrayYOffset")` — **never** `require("lib.pc_roll_tray_lower")` (pulls `core.state` → ~2.6 MB × 22 bags; broke Save & Play 2026-07-03). |
| `COMPANION_TOGGLE_*` | `require("ui.ui_companion_toggle")` | **none** (invisible `createButton` like dice bags; clicks → `GlobalApplyCompanionToggleClick`; Global swaps Custom Tile front/back images — no rotX flip). GMNotes roles: `COMPANION_TOGGLE_A_RED` / `_A_BROWN` (Purple tiles use same stub; handler deferred). |
| `SIGNAL_CANDLE_*` | `require("ui.ui_signal_candle")` | **none** |
| `SOUNDSCAPE_*` / `TAROT_BUTTON_*` | matching `require(...)` in fix script | **none** |

The TTS extension often scrambles these (e.g. pasting a csheet `<Include>` or the Global-injected fallback `click_*` script onto the board object). Run **`npm run tts-objects:fix-stubs`** after Save & Play if stub **content** drifts; the build task also **deletes** stray `.xml` stubs on Lua-only objects when the extension copies csheet UI onto dice bags, candles, etc.

**Stub filenames vs GUIDs:** TTS Tools syncs `.tts/objects/{displayNickname}.{guid}.lua` (and `.xml`, `.data.json`). Display nicknames are free-form (e.g. `Aishe - p.1.c4abec.lua`); **role identity** for build tooling comes from the companion `.data.json` → **`GMNotes`** (e.g. `CSHEET_PAGE_1_PINK`). `fix_tts_object_stubs` normalizes stub **content** from that role; **`check:tts-object-stub-guids`** verifies the filename `{guid}` suffix matches `lib/guids.ttslua` for that role. After workshop edits or a partial sync, the wrong GUID can land on a nickname — Save & Play then never repairs the broken object. **`npm run build`** (Main) runs the stub GUID gate **first** (then other gates; skips when `.tts/objects` is absent). On failure: **Get Lua Scripts** from TTS to refresh from the save, then `npm run tts-objects:fix-stubs`, then Save & Play.

**Pages 2–5** (`CSHEET_PAGE_2_*` … `CSHEET_PAGE_5_*`) use separate entries so each page’s XML builder (and embedded templates when shipped) is **not** bundled into all ~80 sheet objects. **Page 6** uses the default entry (`require("ui.ui_csheet")`) with **build-baked** Include XML (`page6_<charKey>.xml` from `npm run csheet-xp-log:bake`) and live `setAttribute` paint only — no page-6 XML builder in the object bundle.

```lua
require("ui.ui_csheet_page2")   -- disciplines / rituals / ceremonies (live setXml)
require("ui.ui_csheet_page3")   -- backgrounds / merits / flaws (live setXml)
require("ui.ui_csheet_page4")   -- relationships / bonds
require("ui.ui_csheet_page5")   -- projects / equipment
require("ui.ui_csheet")         -- pages 1, 6, 7–8 (page 6 = baked Include + setAttribute)
```

Each page 2–5 entry loads `ui/ui_csheet_pageN_local.ttslua` (registers `lib/csheet_pageN_xml` on `_G`) then `ui/ui_csheet_core.ttslua`. Default pages (1, 6, 7–8) must **not** pull another page’s template chain. Page 3 adds ~+30 KB vs the default entry; pages 4–5 placeholders add only a few KB until real templates land.

Object scripts run in a **separate Lua VM** from Global. They must not pull the full game stack (`lib.pc_stats` → `core.sync`, etc.). **Agents:** treat every object-script `require()` as high risk — import **piecemeal** (thin object-only modules) or **`Global.call`**; never entire libraries or anything that transitively requires `core.*`. Each object is bundled separately, so cost multiplies by object count (22 dice bags, ~37 CSHEET pages). See [`.cursor/rules/toronto-rising-object-script-bundling.mdc`](../.cursor/rules/toronto-rising-object-script-bundling.mdc). Thin modules and `Global.call` keep each CSHEET bundle small (~tens of KB vs ~1.4 MB before slimming). **Signal candles** use `GlobalToggleSignalFireState`; **CSHEET hide/show** uses `GlobalHideObject` / `GlobalRestoreObject` (via `lib/csheet_pose.ttslua`); **tarot** uses `lib/object_positions_object.ttslua` (not `lib/object_positions.ttslua`); **dice bags** use `GlobalGetPcRollTrayYOffset` (not `lib.pc_roll_tray_lower`).

| Layer | Module | Role |
| ----- | ------ | ---- |
| Object UI (shared) | `ui/ui_csheet_core.ttslua` via `ui/ui_csheet.ttslua` or `ui/ui_csheet_pageN.ttslua` | Page/seat from GM Notes `CSHEET_PAGE_<n>_<COLOR>` (`lib/csheet_identity.ttslua`); navigation; applies UI from Global payloads |
| Sheet diffs (Global) | `GlobalCollectSheetImageUpdates({ playerID, pageNum })` → resolves registry effects → `lib/pc_sheet_collect.ttslua` | Dot/box `setAttribute` list |
| Dynamic page XML (pages 2–5 objects) | `require("ui.ui_csheet_pageN")` → `ui/ui_csheet_pageN_local.ttslua` → `lib/csheet_pageN_xml.ttslua` | `self.UI.setXml` in object VM |
| Page 6 Experience Log | Build: `ui/.templates/csheet/page6*.xml` → `ui/player/csheets/page6_<charKey>.xml`; runtime: `core/xp_sheet.ttslua` | Include + `setAttribute` only (no setXml) |
| BP decals (object) | `lib/blood_potency_decals.ttslua` bundled into CSHEET object script | `self.getDecals` / `self.setDecals` — uses `lib/blood_potency_derived.ttslua` + `lib/blood_potency_constants.ttslua` (not `lib.constants` or `lib.effective_stats`) |
| Object-only | `lib/csheet_constants.ttslua`, `lib/csheet_util.ttslua`, `lib/csheet_pose.ttslua`, `lib/blood_potency_constants.ttslua`, `lib/blood_potency_derived.ttslua`, `lib/object_positions_object.ttslua` | CSHEET poses, delay, BP tables/decals, tarot pose — no `core.*`, no full `lib.constants` |

**Verify bundle size**

```powershell
npm run check:bundle-size-gate          # build gate: luabundle object entries + spike baseline
npm run check:bundle-size-gate -- --write-baseline   # approve intentional size growth
npm run tts-save:bundle-csheet-sample   # local luabundle without Save & Play
npm run tts-save:measure-bundles        # sizes + regression checks
npm run tts-save:measure-bundles -- --estimate   # require-tree only
```

Baseline: `.dev/build-logs/bundle-size-gate.json` (updated on each passing Main/XML/Full build that runs the gate). Fails on hard byte ceilings, `core.*` / `lib.constants` in thin object bundles, or **>20% / >8 KB** growth vs baseline (catches dice-bag-style regressions without Save & Play).

Without `.tts/bundled/` output, the script prints a **require-tree estimate** from `ui.ui_csheet` and flags heavy modules (`core.*`, `lib.pc_stats`, `lib.constants`, …). `lib.blood_potency_constants` is allowed on the CSHEET path. After Save & Play bundles one CSHEET object, it also reports `.tts/bundled/CSHEET_*.lua` sizes and regression checks. NPC Control Board bundles must stay under 10 KB with no `core.*` modules.

**Save loading asset inventory (in-game “Loading (N/M)” bar)**

When TTS opens a save it reports how many assets it is loading (e.g. **1020** for `TS_Save_230.json`). To export a CSV aligned with that progress bar:

```powershell
npm run tts-save:list-loading-assets
# or
node .tools/tts-save/list-save-loading-assets.js --save .dev/TS_Save_230.json --outBasename save-loading-assets-latest
```

**Model:** global `CustomUIAssets` registry (**579** in save 230) plus every `ObjectStates` node (recursive) **except** `HandTrigger`, `Block*`, and `Custom_Assetbundle` / `CustomAssetbundle` objects (**443** → **1022** total from JSON; in-game may show **1020** due to engine-side dedup).

Outputs under `.dev/build-logs/`:

| File | Contents |
| --- | --- |
| `save-loading-assets-latest.csv` | One row per loading-bar asset (header + N data rows) |
| `save-loading-assets-latest-extras.csv` | Asset bundles (meshes), sky URL, decal pallet — loaded in-engine but excluded from the progress total |
| `save-loading-assets-latest.json` | Full structured report |

Columns include `customAssetName`, `objectGuid`, `primaryUrl`, `gGuidsKey` (from `lib/guids.ttslua`), `saveJsonPath`, `category`, and `gmNotes` (object `GMNotes` from the save JSON). The `notes` column is script extraction metadata, not GM Notes. Pair with `npm run tts-save:extract-assets` for prune/reference-source analysis of Custom UI only.

**Object tag usage (prune ComponentTags registry)**

To list tags **actually assigned** on table objects (ignores `ComponentTags.labels` registry and save-level Workshop `Tags`):

```powershell
npm run tts-save:list-object-tags
```

Outputs under `.dev/build-logs/`:

| File | Contents |
| --- | --- |
| `save-object-tags-latest.csv` | `tag`, `objectCount` — every unique tag on `ObjectStates` / `ContainedObjects` |
| `save-object-tags-latest-registry-unused.csv` | Registry labels never assigned to any object (prune candidates) |

Pass `--noPruneCandidates` to skip the registry-unused file.

**Prune unused registry labels (mutates save JSON)**

Removes `ComponentTags.labels` entries whose `displayed` name is not on any object. Object `Tags` are unchanged. Timestamped backup beside the save unless `--noBackup`.

```powershell
npm run tts-save:prune-component-tags          # dry-run on .dev/TS_Save_230.json
npm run tts-save:prune-component-tags:apply    # write (349 → 32 labels for save 230)
```

Optional: `--keepFile path/to/tags.txt` (one tag per line) to retain registry names not currently on objects.

**Smoke checklist (after re-bundle)**

1. Page 1: dot/box refresh when ST panel or conditions change (`obj.call("refreshFromGameState")`).
2. Page 2: discipline dots update.
3. Page 3: `setXml` when backgrounds/merits/flaws change; fingerprint skips redundant rebuilds.
4. Spread navigation (on/off y poses).
5. Roll clicks (humanity / willpower / rouse / frenzy) via `GlobalInitiateRoll`.

Shipped XML per page (object Custom UI asset):

```xml
<Include src="ui/player/csheets/page<n>.xml" />
```

TTS resolves that path on **Save & Play** before object Lua runs. You always need a file at **`ui/player/csheets/page<n>.xml`** for each page index in use.

| Pages | Mode today | What to edit |
| ----- | ---------- | ------------- |
| **1** | Static shipped XML | `ui/player/csheets/page1.xml` — dot/box updates via `UI.setAttribute` from `GlobalCollectSheetImageUpdates` |
| **2** | **Dynamic** (`UI.setXml`) | Layout: **`ui/.templates/csheet/page2.xml`** + partials; builder: **`lib/csheet_page2_xml.ttslua`**. Shipped **`ui/player/csheets/page2.xml`** is the pre-refresh object XML; the builder replaces it. |
| **3** | **Dynamic** (`UI.setXml`) | Layout: **`ui/.templates/csheet/page3.xml`** + partials; builder: **`lib/csheet_page3_xml.ttslua`**. Shipped **`ui/player/csheets/page3.xml`** is only a minimal Include placeholder. |
| **4** | **Dynamic** (`UI.setXml`) | `gameState.relationships` read via `Global.call("GlobalGetRelationshipsForChar", charKey)` → **`lib/csheet_page4_xml.ttslua`**; templates **`ui/.templates/csheet/page4.xml`** + partials. The object bundle no longer embeds relationship data; `lib/json/PC_Relationships.json` only seeds Global state on a save without relationships (`node .dev/scripts/generate_pc_relationships_lua.js`). |
| **5** | **Dynamic** (`UI.setXml` via Global) | Object entry `ui.ui_csheet_page5`; XML built in Global `Projects.buildPage5DocumentXml` (templates pack `ui_xml_templates_csheet_page5`). |
| **6** | **Build-baked Include** + live `setAttribute` | Templates **`ui/.templates/csheet/page6.xml`** + `partials/xp_*.xml` → **`ui/player/csheets/page6_<charKey>.xml`** via `npm run csheet-xp-log:bake`. Object stub `require("ui.ui_csheet")`; Include per character. Thin meta in `lib/csheet_xp_log_baked.ttslua`. **No runtime setXml.** |
| **7–8** | Static shipped XML (scaffolding / WIP) | `ui/player/csheets/page7.xml`, `page8.xml` — default csheet entry only |

**Do not** bundle dynamic template chains on the default csheet entry. When a page needs PCS-driven layout like page 3: (1) add templates under `ui/.templates/csheet/`, (2) replace **`lib/csheet_pageN_xml.ttslua`** placeholder with a real builder (entry + `_local` shims for pages 2–5), (3) run `npm run ui-xml-templates:embed`, (4) **replace** the shipped `ui/player/csheets/pageN.xml` with a thin placeholder (keep the file so Includes still resolve). **Page 6 is different:** bake finished markup into `page6_<charKey>.xml` at build time (no Lua XML builder). Pages 7–8 remain static until you add dedicated stubs if needed.

## Runtime UI XML templates (`ui/.templates/`)

Some panels are assembled at runtime via `UI.setXml` (character sheet **pages 2–4** today). Lua cannot read the repo filesystem in TTS, so template XML is **embedded at build time**:

- **Authoring**: Edit templates under **`ui/.templates/csheet/`** or **`ui/.templates/princes_court/`** (for example `page3.xml` and `partials/*.xml`). The embed script does not read top-level `ui/.templates/*.xml` (those are color-expansion sources).
- **Parameters**: `@@NAME@@` tokens substituted by `lib/ui_xml_template.ttslua` at runtime.
- **Conditionals**: `##IF @@NAME@@##` … `##ENDIF##` — inner XML is kept only when the caller included `NAME` in the params table (omit keys you do not want rendered).
- **Build**: `npm run ui-xml-templates:embed` (also in `npm run build:xml` / `build:full`) writes **per-consumer packs**:
- **Global remount docs (TOR-439):** `npm run ui-global-xml:embed` expands `ui/Global.xml` + `ui/Global.join_minimal.xml` into `lib/ui_global_xml_docs.ttslua` for Host Arm/Refresh remount (also in `build:xml` / `build:full`; Full runs it via `skyboxes:import` after location modals). Run generated HUD Includes **before** this embed — `debug-light-panel:generate`, `roll-dashboard:generate`, `roll-options-modal:generate`, and on Full also `skyboxes:import` / `scenes-location-modals:generate` (TOR-511). Save & Play updates Lua; an already-mounted HUD keeps the previous XmlUI until **Refresh XML** or a canary remount.
  - `lib/ui_xml_templates_csheet_page2.ttslua` — page 2 + discipline / ritual partials
  - `lib/ui_xml_templates_csheet_page3.ttslua` — page 3 + bg/merit/flaw partials
  - `lib/ui_xml_templates_csheet_page4.ttslua` — page 4 + relationship partials
  - `lib/ui_xml_templates_csheet_page5.ttslua` — page 5 + project_block (Global `Projects.buildPage5DocumentXml`)
  - `lib/ui_xml_templates_princes_court.ttslua` — Prince’s Court HUD partials (Global only)
- **Consumers**: Register the pack before apply — `require("lib.ui_xml_template").registerPack(require("lib.ui_xml_templates_csheet_page3"))` — then map data → params and call `.apply(templateKey, params, opts)`; use `opts.rawKeys` for values that are already XML fragments (column slot concatenations). **Do not** pull every pack into an object script VM.
- **Not the same as color templates**: Top-level `ui/.templates/*.xml` files with `<!-- TARGET: ui/... -->` are processed by `xml_color_template_generator.js` into shipped per-color UI files. Nested folders such as `ui/.templates/csheet/` are **embed-only** (no `TARGET` line). **`ui/.templates/roll/`** is a **build-time composer** (partials + `dash_body.xml` → `ui/shared/roll_dash_generated.xml` via `npm run roll-dashboard:generate`); not embedded in Lua and not expanded by the color generator. **`ui/.templates/storyteller/panel_debug_light.xml`** is the same kind of composer (partial `debug_button_light.xml` × 400 → `ui/storyteller/panel_debug_light.xml` via `npm run debug-light-panel:generate`); run it **before** `ui-global-xml:embed` so the Storyteller HUD Include sees the generated pool. Lua still fills those slots at runtime (`UI.setClass` / `U.setAttributes` text); it does not remount Global XML.

## File Structure

```text
workspace/
├── global/
│   ├── global_script.ttslua   # Global game logic (edit this)
│   └── README.md
├── lib/
│   ├── util.ttslua
│   ├── constants.ttslua
│   ├── console.lua
│   └── Console/
│       ├── console.lua
│       └── console++.lua
├── core/
│   ├── state.ttslua
│   ├── main.ttslua
│   └── ...
└── .tts/
    ├── objects/
    │   └── Global.lua     # Stub only: require("core.global_script") — may be overwritten by TTS
    └── bundled/
        └── Global.lua     # Bundled output (generated, not edited)
```

## Debugging Steps

1. **Check Bundled Output**: Look at `.tts/bundled/Global.lua` to see if all modules are included
2. **Check TTS Console**: Look for Lua errors in TTS (press `` ` `` for system console)
3. **Check Extension Logs**: Look for bundling errors in VS Code/Cursor output panel
4. **Verify File Paths**: Ensure all `require`d files exist in the workspace
5. **Test Simple Require**: Try a minimal test to verify bundling works

## Testing Bundling

Create a simple test:

**test.lua**:

```lua
local Test = {}
Test.message = "Hello from test module"
return Test
```

**`core/global_script.ttslua`** (add temporarily at end of file, then remove after test):

```lua
local Test = require("test")
print(Test.message)
```

Or keep the stub and add the same two lines to a scratch module required from `global_script`. If bundling works, TTS receives the full tree. If not, check extension configuration (and that `core/` is on the include path like `lib/`).

---

## XML UI template generator

Helper script for player (and other) UI XML that is generated from templates.

### What it does

- Templates live in `ui/.templates/*.xml`.
- The first non-empty line of each template must be `<!-- TARGET: path/from/repo/root.xml -->`.
- If the template root contains `@@color@@`, it is duplicated once per `C.PlayerColors` value (from `lib/constants.ttslua`); otherwise a single root is written (pass-through).
- Each output file begins with a banner pointing back to the template source.
- Tag parsing for finding the single root element ignores matches inside `<!-- ... -->` comments, so placeholders like `<Color>` in prose comments do not corrupt the tag stack (see `listXmlCommentRanges` in `.dev/scripts/xml_color_template_generator.js`).

### Where it writes outputs

- Whatever path is declared in the template `TARGET` line (for example `ui/player/panel_map_core_generated.xml`).

### How to run it

From repo root:

```bash
node .dev/scripts/xml_color_template_generator.js
```

Optional: `--templateDir` (defaults to `ui/.templates`), `--token` (defaults to `@@color@@`).

### How generated XML is included

- Include the output file directly from other `ui/**/*.xml` files (for example `ui/player/panel_right_sidebar_layers.xml`).

If you change templates, re-run the generator before using TTS Tools "Save and Play".
