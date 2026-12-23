# Toronto Rising Storyteller Dashboard

## Agent Routing

Read this when:
- running or modifying the standalone Storyteller second-monitor dashboard
- adding a dashboard tab or moving tools between tabs
- showing live game state in a view (read [Listening to TTS.md](../Storyteller%20Dashboard%20Docs/Listening%20to%20TTS.md) first)
- debugging OpenAI-backed NPC generation, image generation, local server behavior, or vector-store chronicle retrieval

Source of truth:
- this app folder
- this app's `.env.example`
- `data/chronicle/README.md` for chronicle-source routing

Verification:
- `npm run typecheck`
- `npm test`
- `npm run build`
- local app at `http://127.0.0.1:8788`

This is a **Storyteller-only** second-monitor web app. It will not grow into a player HUD. Players keep using Tabletop Simulator for the table and their own UI. The dashboard is a localhost control surface on port **8788**.

It lives in **this same git repo and GitHub remote** as the TTS mod. Do not split it into another workspace or GitHub project. Dashboard-only UI work is tracked on [agent/Running Tasklist.md](agent/Running%20Tasklist.md) — not Linear, and not Pending Author Verification. When a change also ships Lua (scene library rows, bridge ops, snaps, image paths), land the Lua, dashboard, and [Scene Import Guide](../Storyteller%20Dashboard%20Docs/Scene%20Import%20Guide.md) together.

The GitHub remote is public. Never commit `.env`, API keys, or private chronicle dumps.

## Consolidated spreadsheet imports

FULL and Dashboard startup now read the twelve named EXPORT_ packages through the shared validated loader. `Catalog?` controls Main roster visibility; historical entries stay available to Memoriam and saved references. Weather/location details, NPC project events, and Areas of Focus are served by `/api/chronicle-exports`; Compulsion text is regenerated from Toronto Rising Decks. Run `npm run test:exports:browser` against a fresh dev server for the focused API/visibility checks. Commands, output routes and local asset requirements: [Spreadsheet Exports](../Chronicle%20Data/Spreadsheet%20Exports.md).

## Architecture

- **Vite + React** render the tab shell, Scenes, PCs and the dev-only note pins. The Lua and Generate NPC tab bodies still boot as plain DOM through `initLuaTab` and `initGenerateNpc`. Do **not** wrap the app in React StrictMode while those inits run (it would bind listeners twice).
- **Node** on **8788** keeps secrets, the TTS Lua bridge, and image/catalog files. In `--dev`, Vite middleware provides HMR on that same port. Production serves `dist/public`.
- **SCSS** (nested) is the stylesheet source. Policy: [toronto-rising-dashboard-scss.mdc](../../.cursor/rules/toronto-rising-dashboard-scss.mdc). In `--dev`, Vite emits CSS source maps and the server advertises this folder to Chrome DevTools Workspaces so Sources can save SCSS edits back to disk.
- **Tests:** [TESTING.md](TESTING.md). Vitest covers logic and the React shell, but every Dashboard implementation also requires a running-server Playwright pass at 1920×1080 plus the applicable browser smoke. Prefer Playwright MCP for the visual board; use the local headless Playwright runner when MCP is unavailable. Do not steal OS focus from the existing Chrome window. Full recipe: [PLAYWRIGHT.md](PLAYWRIGHT.md).

`gameState` stays in TTS. The dashboard holds drafts and sends small host commands.

Live game state reaches the dashboard as TTS pushes relayed over `GET /api/tts/events` (cache at `GET /api/tts/cache`). **Zero polling toward TTS:** the Dashboard talks to Tabletop Simulator only on startup/connect and when you take an action in the UI (load a sheet, apply stats, Broadcast, Claim Port, and so on). No timers may call `executeLua` or keep probing the bridge. What is broadcast and how a view should listen: [Listening to TTS.md](../Storyteller%20Dashboard%20Docs/Listening%20to%20TTS.md). Transport design: [Live Push Channel.md](../Storyteller%20Dashboard%20Docs/Live%20Push%20Channel.md). Agent rule: [toronto-rising-dashboard.mdc](../../.cursor/rules/toronto-rising-dashboard.mdc) § TTS interaction.

## Tabs

A compact tab row sits flush with the top of the viewport:

1. **Scenes** (default) — the live scene console, drawn from the TTS push: phase and spotlight, clocks, location card and hunt odds, weather and sound, the stage (drag tokens; stage edits wait in a queue pop-up over the board until Send), the roster (including the **Generic** catalogue view, see [Generic NPCs.md](../Storyteller%20Dashboard%20Docs/Generic%20NPCs.md)), the scene library, and the Storyteller's roll controls (PC roll rows and the NPC roll panel). Code: `src/client/scenesPanel/` (`ScenesPanel.tsx` is the entry; `glance.tsx`, `sketch.tsx`, `stageEdit.tsx`, `preview.tsx` are its panels; `DraftPanels.tsx` reuses them for a scene preview). Catalogs are generated from Lua plus the live **STAGE_BOARD** size in your TTS save (`npm run dashboard:scene-catalogs`, also on `npm run dev` / `npm run build`). Fixed vocabularies TTS owns (seat colours, NPC seats, lighting presets, music playlists, ambience and featured tracks, structural roll options, weather-code decoding) come from that catalog through `src/client/catalogVocab.ts`, which throws at load when the catalog drifts from the dashboard's types; do not hand-copy those lists. Plan and history: [Scenes Redesign/Build Plan.md](agent/Scenes%20Redesign/Build%20Plan.md); what TTS pushes: [Listening to TTS.md](../Storyteller%20Dashboard%20Docs/Listening%20to%20TTS.md).

   **Scene preload:** each library row has **Preload** beside its other actions. Use it shortly before a large scene to create that scene's NPC figurine/light pairs in small batches and park them below the table, so Apply can reuse them instead of spawning them during the covered transition. This is opt-in: the pool is disabled until the first click and has no timer or background polling. If preload fails, the Dashboard says ordinary on-demand spawning remains available. See [Game-Night Performance Recovery](../Sychronizing%20Game%20Functionality/Game%20Night%20Performance%20Recovery.md).

   **Token headshots:** tokens crop each figurine cutout to the face automatically in the browser (`src/client/headshots/autoCrop.ts`, chin-anchored where a neck is found). **Right-click a roster token** (Main or Generic roster, search results, "In this scene") to open its configuration window (`src/client/scenesPanel/npcConfig.tsx`): name, ring colour, **Edit crop…**, card scale and seated Y; blank fields keep the defaults and clicking off saves. **Edit crop…** opens the crop editor: drag moves the figurine behind the ring, the mouse wheel zooms around the pointer, and closing saves (Cancel discards; Reset to automatic removes the correction). Crop corrections live in tracked `data/headshot-crops.json` (`{ crops: { <characterKey>: { cx, cy, size } } }`; `cx` is a fraction of image width, `cy` and `size` fractions of image height) via `/api/headshot-crops` (`GET`, `PUT ?key=`, `DELETE ?key=`). The other settings live in tracked `data/npc-overrides.json` (`{ overrides: { <characterKey>: { name?, color?, cardScale?, seatedY? } } }`, shared validation in `src/shared/npcOverride.ts`) via `/api/npc-overrides` (`GET`, `PUT ?key=`; an empty body clears it). The dashboard shows name overrides everywhere it reads the scene catalogs (`useSceneCatalogs` in `roster.ts`) and colour overrides on roster and stage token rings. Crops, overrides and the roster colour groups drive the TTS spotlight tokens drawn by `npm run npc-art:draw` ([NPC Art Pipeline](../NPC%20Object%20Spawning%20%26%20Spotlighting/NPC%20Art%20Pipeline.md)), which also writes `lib/npc_overrides.ttslua` (name, card scale, seated Y) for TTS; token art changes show up after generate, commit and push, the Lua fields after generate and Save & Play.

   **Scene deck file:** the Scenes tab's on-deck scenes and scene notes live in git-ignored `data/scene-deck.json` via `/api/scene-deck` (`GET`; `PUT` replaces whole sections). The roster layout (categories, group colours, picked leaders) travels in the same API as `roster` but is stored as `layout` in tracked `data/npc-roster.json` (`src/server/sceneDeckStore.ts`; a `roster` left in `scene-deck.json` by an older server moves across on startup). That file also holds the roster itself, edited by hand: `members` (each named NPC's groups, primary first), `bosses` (each group's default leader, mirroring the "Boss?" column of the chronicle sheet's NPCs tab) and `groupLabels` (names of groups that are not coteries). `npm run dashboard:scene-catalogs` exports those as the catalog's `pickerGroups`, `groupBosses` and `pickerGroupLabels`; `npm run npc-art:draw` checks the figurines and writes the TTS overrides. Backups: `<backupDir>/Dashboard Data` from the repo's `tts-assets.config.json`, at most every 10 minutes. See [Scenes Redesign/Build Plan.md](agent/Scenes%20Redesign/Build%20Plan.md) Phase 2.
2. **PCs** — live play sheet only: left player rail plus a two-page spread, filled **exclusively** from Tabletop Simulator (`GlobalDashboardPcSheetSnapshot`). If the TTS bridge is not connected or TTS does not answer, the tab shows an empty notice — never a stand-in sheet. Clicks update the dashboard immediately and queue `GlobalDashboardPcSheetApply`; clicks that pile up while TTS is busy go in one JSON array. The Dashboard uses **`@tts-tools/gateway-client`**: with Cursor / TTS Tools open it registers on the local gateway; otherwise it binds **39998** directly and rejoins when the gateway returns. **Claim Port** connects (and only force-clears 39998 if needed). **Release Port** disconnects until you Claim again.

   Spread tabs **I · II**, **III · IV**, **V · VI** show sheet Pages 1–6 (`src/client/pcSheet/pages.tsx` registry). Pages 7–8 are art only and stay placeholders.

   | Page | Shows / edits | Lua bridge |
   | --- | --- | --- |
   | 1 | Identity, attributes, skills, trackers, Hunger, Desire, XP jewel | `dashboard/pc_sheet.ttslua` |
   | 2 | Disciplines, powers, Blood Sorcery rituals, Oblivion ceremonies (dot ring + add/edit popups) | `dashboard/pc_sheet_traits.ttslua` |
   | 3 | Backgrounds, Merits, Flaws and Status strip. **Character Advantages** and **The Court** share the Advantage popup with portrait choices and preview. Court sections cover Coterie, Domain and Haven. | `dashboard/pc_sheet_traits.ttslua` |
   | 4 | Touchstone, Sire, Childer, Blood Bonds, Other Relationships (Relationship popup) | `dashboard/pc_sheet_relationships.ttslua` (`gameState.relationships`) |
   | 5 | Project cards + Coterie view; Project editor (R, Lock & Begin, Complete, Delete). Equipment / Boons not yet | `dashboard/projects.ttslua` — **own** snapshot (`GlobalDashboardProjectsSnapshot` / `Apply`), fetched when Page 5 opens and after each change |
   | 6 | Experience Log (all sessions) + Experience popup (Apply / Apply to All / Undo) | `dashboard/pc_sheet_xp.ttslua` |

   Pages 1–4 and 6 ride the seat snapshot (`pc_sheet.ttslua` `EXTENSIONS`; see [`dashboard/README.md`](../../dashboard/README.md)). Popup edits wait for TTS and show its error in the popup; dot clicks paint at once and queue. The TTS Storyteller Projects and Stats panels still work alongside these pages until they are retired.
3. **Lua** — Execute Code into a live TTS session through the **same** shared bridge as PCs / Scenes. You do **not** need to disable TTS Tools when the gateway is running. Claim / Release on the PCs tab connects or disconnects that bridge. To stop a leftover dashboard `node` stuck on 39998 without closing Cursor: Run Task **FREE TTS EDITOR PORT (39998)**, or `npm run tts-bridge:free-port` from the repo root.
4. **Generate NPC** — the existing OpenAI NPC generator (prompt, cards, session history).

## Note pins

Dev server only (absent from `npm run build`). **Add note** and **Show notes** sit right after the tabs. While adding, a click anywhere outside the tab bar (pop-ups and modals included) opens a numbered note at that spot on the tab that is showing, without the click reaching the page; Esc or the button stops adding. The note box stays open if you click elsewhere; **Cancel** is what closes it. Notes are drawn in the tab panel's scrolling content (`src/client/lab/LabPins.tsx`, portaled into the active `.tab-panel`, above the modals), and each note's `sketch` field names its tab (`scenes`, `pcs`, `lua`, `generate-npc`; see `TABS` in `App.tsx`). They are stored in tracked `agent/lab-notes.json` through `/api/lab-notes` (dev only). Agents answer a note by writing its `reply` field in that file, and clear resolved notes with `DELETE /api/lab-notes?id=N`. This pin loop is the author's preferred way to iterate on UI design: build on the real tab, then let the author pin it. Round history: [Scenes Redesign/Job Inventory.md](agent/Scenes%20Redesign/Job%20Inventory.md).

## Term tooltips (clipboard image + markdown text)

Right-click any tagged term (a discipline, power, skill, advantage, …) to open a popup. Paste an image with **Ctrl+V** (or drop an image file), write optional **markdown** notes in the text box (live preview beside it), and Save. Hovering that term anywhere on the dashboard then shows the tooltip. Right-click again to Update it, **Clear image** (keeps the text), or **Remove tooltip** (both). **Shift+right-click** still opens the normal browser menu, and elements with their own right-click action (Hunger, the dot ring) keep it.

- **Layout:** a landscape (or square) image puts the text below it at the image's width; a portrait image puts the text in a column to its right; text-only tooltips show just the text. The tooltip sits beside the cursor, flips to the other side near an edge, and is clamped (and size-capped) so it never leaves the browser window.
- **Markdown:** `react-markdown` + `remark-gfm` (tables, strikethrough, task lists). Raw HTML in the text is shown as text, never rendered.
- **Keys:** one tooltip per term name, shared by every copy (`termProps(kind, name)` in `src/client/termImages/store.ts` adds `data-term="<kind>:<name>"`; normalisation in `src/shared/termKey.ts`). To tag a new element, spread `termProps(...)` onto it — the page-wide layer (`TermImageLayer.tsx`, mounted in `App.tsx`) handles right-click, paste and hover.
- **Storage:** `data/term-images/` (image files + `index.json`; each entry has an image `file`, markdown `text`, or both), **git-ignored** because the remote is public and pasted images may be rulebook screenshots. Back the folder up yourself if you care about it. Routes on `/api/term-images`: `GET` (index), `PUT ?key=` (raw image body), `DELETE ?key=` (whole entry) or `DELETE ?key=&part=image` (image only); `PUT /api/term-images/text?key=` with `{ "text": "…" }` (blank clears the text). Images at `/term-images/<file>`. PNG, JPEG, WebP or GIF up to 15 MB; text up to 20,000 characters.
- **Tagged today:** PCs tab sheet Pages 1–4.

## What is included

- Vite + React client with a local Node HTTP API so `OPENAI_API_KEY` stays server-side.
- NPC text generation through the OpenAI Responses API with structured JSON output and **vector-store `file_search`** chronicle retrieval.
- Optional NPC portrait generation through the OpenAI Images API.
- Compact NPC cards, full screen-pin-friendly modal export cards, local browser-session history, pinned/favorite NPCs, field reroll buttons, and field locks for mass rerolls.
- PC sheet animations use GSAP (`npm` `gsap`), bundled by Vite.
- NPC cutouts are served at `/figurine-images/<characterKey>.webp`: the server serves `npc_<characterKey>.webp` from the local Steam Cloud mirror `assets/NPC Art/Figurines/Named/` or `Generic/`, according to the export. See [NPC Art Pipeline](../NPC%20Object%20Spawning%20%26%20Spotlighting/NPC%20Art%20Pipeline.md).

## Repository placement

This app lives under `.dev/storyteller-dashboard/`.

## Setup

```powershell
cd .dev/storyteller-dashboard
Copy-Item .env.example .env
```

Edit `.env` and set OpenAI keys (and the companion vars below when using the Player Companion):

**Companion Worker (Deck, pins, chronicle snapshot push)**

| Variable | Role |
| --- | --- |
| `COMPLICATIONS_API_URL` | Companion origin (preferred). Production: `https://toronto-rising.player-companion-app.workers.dev`. Local Worker: `http://127.0.0.1:8789`. |
| `COMPLICATIONS_HOST_SECRET` | Must match the companion `HOST_SECRET` (`.dev.vars` or `wrangler secret`). Used for deck host calls and chronicle `POST` (`x-host-secret`). |
| `PLAYER_MAP_ENDPOINT` | Companion origin for live map pins (and chronicle-push fallback if `COMPLICATIONS_API_URL` is unset). |
| `PLAYER_MAP_SESSION_CODE` | Session path segment, usually `tts-tr`. |
| `PLAYER_MAP_PUSH_SECRET` | Live map pins only — not used for chronicle push. |

On a successful start with chronicle configured, the server logs `Companion chronicle push → …`. You can also `POST /api/chronicle-snapshot/push` after PC/projects snapshots exist on disk.

Also set:

```text
OPENAI_API_KEY=sk-...
OPENAI_VECTOR_STORE_ID=vs_...
```

Optional model overrides:

```text
OPENAI_TEXT_MODEL=gpt-4.1-mini
OPENAI_IMAGE_MODEL=gpt-image-1
PORT=8788
```

## Run locally

**From Cursor / VS Code:** Run Task → **STORYTELLER DASHBOARD**. Builds, starts the server on `http://127.0.0.1:8788`, and opens the **Cursor** Chrome profile with two tabs: the local dashboard and the live player companion already logged in as Storyteller (`?user=storyteller&session=tts-tr` on `https://toronto-rising.player-companion-app.workers.dev`). Use **STORYTELLER DASHBOARD DEBUG** (or `npm run storyteller-dashboard:dev:debug`) when you also want one companion tab per PC (`aishe`, `blackCaesar`, `fomorach`, `lordLucien`, `rashid`). Skip either task if a Playwright Chrome window is already open — it would steal keyboard focus. `dev:open` launches `chrome.exe` with `--profile-directory` for the profile named Cursor. Override with `STORYTELLER_DASHBOARD_CHROME_PROFILE_DIR` (folder such as `Profile 3`) if needed. Override the companion origin with `PLAYER_COMPANION_LIVE_URL`, or the session code with `PLAYER_COMPANION_SESSION` / `PLAYER_MAP_SESSION_CODE`.

Agents driving the UI must use Playwright MCP in a **dedicated Chrome** (no extension debugger bar), not the Cursor-profile window and not the IDE browser pane. Recipe: [PLAYWRIGHT.md](PLAYWRIGHT.md).

**From a terminal:**

```powershell
cd .dev/storyteller-dashboard
npm install
npm run dev
```

Open <http://127.0.0.1:8788> in a browser. `npm run dev` first frees port **8788** if an old Dashboard is still holding it, refreshes Scenes catalogs from Lua and the live **STAGE_BOARD** object in your TTS save (`tts-assets.config.json`), then compiles the Node server and serves the Vite client with hot reload (`--dev`). After you resize or move STAGE_BOARD in-game, save the game and restart this server (or run `npm run scene-catalogs` here / `npm run dashboard:scene-catalogs` from the repo root). `npm run start` is the production build (no HMR). `npm run dev:open` also launches the Cursor Chrome profile with the local dashboard and a Storyteller companion tab; `npm run dev:open:debug` adds the five PC companion tabs. Do not use either open script while the Playwright window is already running.

### Edit SCSS from Chrome DevTools

This works only while the dashboard is running in `--dev`. Inspector Styles-pane property tweaks stay a live preview. To lock a change in:

1. Open the dashboard, then Chrome DevTools.
2. In **Sources → Workspace**, connect the folder Chrome offers, or add `.dev/storyteller-dashboard` by hand, and allow Chrome to edit files.
3. In **Elements → Styles**, click the source-mapped filename beside a rule (for example `_lab.scss`). That opens the original SCSS in Sources. A green dot beside the filename means Chrome has mapped it to the file on disk.
4. Edit the SCSS text and save with **Ctrl+S**. Vite recompiles and hot-reloads the dashboard.

If a file opened from Styles still ignores typing, open the same `.scss` file from **Sources → Workspace** instead of the `D:/Projects/...` tree. That Workspace copy is the writable one.

The first connect asks Chrome for permission to write that folder. After that, Sources saves go to the real `.scss` files.

## Offline mode (no TTS)

The Dashboard can stay useful when Tabletop Simulator is closed:

1. **Snapshots** — Successful TTS reads write last-good world / PC / projects JSON under `data/tts-snapshot-*.json`. When the bridge is down, the UI loads those instead of an empty sheet.
2. **DATA queue** — Edits that update saved game data (PC stats, projects, session name, NPC trackers, and so on) are queued in `data/tts-offline-queue.json` with a `gameStateOverlay`. Live game actions (rolls, play scene, stage moves, soundscape) stay blocked until TTS is connected.
3. **Send to TTS** — When offline data edits are queued and the bridge is usable, a centered **Send to TTS** button replays those Apply commands, then clears the queue. Companion project sheet mirrors write automatically on Launch Broadcast after the overlay FadeIn (and retry while TTS is connected); they do not use that prompt.
4. **FULL build** — `npm run build:full` (via `run_export_build.js --full`) merges `gameStateOverlay` into save **230**’s Global `LuaScriptState` and clears the queue. Dashboard-only files (scene library, NPC overrides) stay on disk and are not injected. You can also run `npm run dashboard:flush-offline-queue` alone.

Scene library and other dashboard-owned catalogs already live on disk; they do not need a TTS connection.

## Chronicle vector store

1. Create an OpenAI vector store and upload chronicle files (`.md`, `.json`, etc.).
2. Set `OPENAI_VECTOR_STORE_ID=vs_...` in `.env`.
3. Restart the server. Status line and `GET /api/health` report `chronicleMode`, `hasVectorStore`, and `chronicleStatus`.

No local `data/chronicle/` folder is required.

## Live-play controls

- `Enter`: generate one NPC.
- `Shift+Enter`: generate three NPCs from the same prompt.
- `Ctrl+Enter`: generate one NPC and then generate its image asynchronously.
- `Ctrl+Shift+Enter`: generate three NPCs and generate images asynchronously.
- Use the visible buttons if keyboard focus/shortcuts are inconvenient during play.
- Each compact card has a `FULL CARD` button for a modal designed to be pinned or captured with ShareX.
- `REROLL` changes one field. `LOCK` protects a field from mass rerolls.
- Bottom mutation buttons make current generated NPCs more political, monstrous, sympathetic, or chronicle-tied.

## OpenAI notes

- Text generation uses the Responses API with JSON Schema output and `file_search` against your vector store.
- Image generation is a separate request so text cards can render immediately and portraits can populate when ready.
- API keys are read only by the Node server from environment variables; the frontend never receives the key.

## Useful commands

Roll Options reads available condition checkboxes and active condition labels from TTS.
Contextual choices appear only when their location and roll type apply; saving uses the
shared condition overlay API. The active-condition list includes stat effects as well as
roll effects. TTS remains authoritative, including when a stale popup's context changes.

```powershell
npm run scene-catalogs
npm run typecheck
npm test
npm run build
npm run dev
```

### NPC custom roll browser regression

`npm run test:npc-rolls:browser` starts an isolated Vite harness and checks the real Stats editor
at 1920×1080 with synthetic data. It covers all three animated bar layouts, focus within the
controls, save payloads and the minimum-difficulty strip. It opens no TTS connection and
changes no campaign files. Install its browser once with `npx playwright install chromium --only-shell`.
The temporary harness files and browser/server processes are cleaned up after the check.
