# Offline Storyteller Dashboard — handoff for companion / TTS agents

**Audience:** agents (and humans) working on the **Player Companion** app, FULL build, or anything that assumes the Storyteller Dashboard needs a live TTS session.

**Status:** First slice shipped on `master` (2026-11-29). Dashboard-only work — no Linear / PAVE row.

**Canonical plan:** Cursor plan `offline_dashboard_sync_c1f6efc6` (Offline Dashboard Sync). Author-facing summary also in [`.dev/storyteller-dashboard/README.md`](../README.md) § Offline mode.

---

## 1. What we planned

### Goal

Run and use the **Storyteller Dashboard** usefully **without Tabletop Simulator open**, then get durable edits back into the chronicle save / live game without inventing a second source of truth.

### Rules the author locked in

| Rule | Meaning |
| --- | --- |
| **DATA vs ACTION** | If the Dashboard is **updating saved data**, it may work offline (queue). If it is **triggering a live game action**, it must not (blocked until TTS is connected). |
| **Dashboard-only data stays on the Dashboard** | Scene library, NPC overrides, catalogs, and other files TTS does not own are **not** copied into the save “for completeness.” |
| **FULL injects `gameState` only** | The only save write for this feature is Global **`LuaScriptState`** on **`TS_Save_230.json`**. |
| **No load-time pending-ops drain** | Prefer merging intended state into the save so `onLoad` / join / onboarding stay unchanged. |

### Architecture (intended)

```text
TTS live ──successful reads──► disk snapshots
disk snapshots ──TTS down──► Dashboard UI
Dashboard UI ──DATA while disconnected──► offline queue + gameStateOverlay
offline queue ──Send to TTS (bridge up)──► GlobalDashboard*Apply (live)
offline queue ──FULL build──► merge overlay into save 230 LuaScriptState
```

- **Live flush:** replay queued Apply payloads through the existing bridges.
- **FULL flush:** deep-merge `gameStateOverlay` into save 230, then clear the queue.
- **Not chosen:** stuffing a pending-ops list into the save for TTS to apply on load.

### Scope of DATA (queue) vs ACTION (never queue)

**Queue / offline-edit (examples):** PC sheet stats and trackers, XP, projects create/patch/begin/complete/delete, session name/number, present day, many session-scene field writes, NPC trackers/conditions (as data), scene-library validate/ack paths that already primarily hit dashboard disk.

**Never queue (examples):** rolls / dice, phase & Memoriam transitions, play / end / preload scene, stage & scatter moves, seat chair moves, soundscape & weather *playback*, signal, spotlight, `autoSeat` / `connect`, project `launchRoll`.

MIXED ops that both write state and refresh the table (hunger, damage, project create, …) **do** queue as DATA; live Send still runs normal Apply so `Sync.*` can refresh the table when TTS is up.

---

## 2. What has been implemented

### Durable snapshots (read path)

| File (under `.dev/storyteller-dashboard/data/`, gitignored) | Role |
| --- | --- |
| `tts-snapshot-world.json` | Last good world snapshot / store dump |
| `tts-snapshot-pcs.json` | Last good PC sheet snapshot |
| `tts-snapshot-projects.json` | Last good projects snapshot |
| `tts-snapshot-meta.json` | `capturedAt`, optional bridge mode / note |

**APIs:** `GET /api/tts-snapshots`, `PUT /api/tts-snapshots/{world\|pcs\|projects}`.

**Behavior:** Successful live reads persist. When the TTS bridge is down (or a fetch fails), world / PCs / projects hydrate from disk instead of empty UI. Badge: “Using snapshot from …”.

### Offline DATA queue

| File | Role |
| --- | --- |
| `tts-offline-queue.json` | `{ version, updatedAt, ops[], gameStateOverlay }` |

**APIs:** `GET` / `POST` / `DELETE` `/api/tts-offline-queue`.

**Behavior:**

- While disconnected **or** while the queue is already non-empty: new DATA edits **append** (no silent auto-flush).
- While connected and queue empty: today’s immediate Apply path unchanged.
- ACTION ops are gated with a clear offline message.

**Code:** `src/client/ttsOffline/` (`opKind`, `overlayReduce`, `store`, `api`, `flushLive`, `OfflineChrome`), `src/server/ttsOfflineStore.ts`, `src/shared/ttsOffline.ts`. Wired through PC sheet, Scenes command queue, and projects bridge.

### Centered “Send to TTS”

When `ops.length > 0` **and** the bridge is usable, a shell-level dialog offers **Send to TTS**. That replays queued PC / Scenes / Projects Apply payloads, then clears the queue on full success.

### FULL build → save 230

- Script: [`scripts/flush-offline-queue-to-save.mjs`](../scripts/flush-offline-queue-to-save.mjs)
- Hooked from [`.dev/scripts/run_export_build.js`](../../scripts/run_export_build.js) on `--full` (after daily backup in the FULL pipeline, so 9001 can inherit)
- Also: `npm run dashboard:flush-offline-queue` from repo root
- Merges **`gameStateOverlay` only** into Global `LuaScriptState`; clears queue after a successful write; no-op if empty

### Tests / docs

- Vitest: queue normalize/merge, op kinds, overlay reduce, save merge, App shell “Send to TTS” when queue non-empty
- README Offline mode section; Listening to TTS offline note; Running Tasklist checkbox

---

## 3. What remains to be done

These are **follow-ups**, not blockers for the companion app’s current map/deck work unless you depend on them.

| Gap | Why it matters |
| --- | --- |
| **Overlay fidelity is best-effort** | Live Send replays exact Apply ops (high fidelity). FULL merge uses `gameStateOverlay`, which is complete for many PC/session fields but **thin or empty** for some ops (e.g. project **create** before TTS assigns an id, some NPC tracker/condition shapes, relationship graph writes). Prefer **Send to TTS** when a live session is available; treat FULL merge as “saved intent for fields we mapped.” |
| **Optimistic Projects UI offline** | Queued project DATA edits persist in the queue; the projects panel does not yet fully reshape the local project list to match every queued create/patch the way PC `applyLocal` does. |
| **Snapshots must be seeded once** | Until TTS has been connected and a successful read has run, offline hydrate has nothing to show. |
| **No dedicated Playwright smoke script** | Coverage is Vitest + App test for the Send chrome; a headed Playwright pass against fixture snapshots is still optional polish. |
| **Broader Scenes optimistic paint** | Scenes DATA ops queue for TTS/FULL; local world store may not always mirror every queued field until Send or a later live push. |
| **Auto-flush on reconnect** | Intentionally **out of scope** — author must click Send (or run FULL). |

Nothing in this slice changes companion Worker deploy, pin KV policy, or “companion never calls TTS.”

---

## 4. How this interfaces with the Player Companion and TTS

### Three systems, three jobs

| System | Owns | Talks to |
| --- | --- | --- |
| **TTS** | Live `gameState`, table objects, rolls, Sync / reconcilers | Dashboard via editor bridge (`GlobalDashboard*`); does **not** call the companion |
| **Storyteller Dashboard** | ST UI, scene library / overrides on disk, offline snapshots + DATA queue, pin **relay** to companion, complications host integration | TTS when bridge up; companion HTTP APIs when configured |
| **Player Companion** | Public map, session pins UI, Deck of Complications rooms | Cloudflare Worker / KV; **does not call** the Dashboard or TTS ([companion README](../../player-companion-app/README.md)) |

### Companion ↔ Dashboard (unchanged contract; offline implications)

| Surface | Direction | Offline Dashboard impact |
| --- | --- | --- |
| **Session pins** | Dashboard → companion `POST /api/session/:code/pins` when TTS reports live scene / map pins | With TTS down, the Dashboard is **not** receiving new pin pushes from TTS, so it will **not** overwrite the companion’s last live pin snapshot. That matches existing policy: Dashboard downtime does not clear pins; KV keeps the last live feed. |
| **Complications / finished decks** | Dashboard reads companion / host APIs for finished games | Works without TTS if the companion Worker is up; independent of offline snapshots. |
| **Public map URL** | Players open companion; ST may open it beside Dashboard (`STORYTELLER DASHBOARD` opens the live companion as Storyteller; **DEBUG** also opens one tab per PC) | No dependency on offline queue. |
| **Projects “between sessions”** | Older Player Map plan: Dashboard should keep last PC stats + a project queue so launches can happen without TTS | **Delivered:** PC/projects snapshots + DATA queue + Send/FULL flush, plus companion Lock & Begin → `collected-pending` → Dashboard `tts-project-collect-queue.json` (ack removes the companion row) → live create/begin or **Send to TTS**. FULL merge still does **not** consume the collect queue (prefer Send when TTS can assign project ids). Deck Apply stays live-only. |
| **Finished decks / effect queues** | Dashboard reads companion finished games and Applies margin + queue into TTS | Works whenever the Worker is up; Apply needs a live TTS bridge (not queued into `tts-offline-queue.json`). |

### Companion agents should

- **Not** assume the Dashboard requires TTS for every ST workflow (library, roster, offline PC/project edits).
- **Not** write companion code that talks to TTS or mutates `TS_Save_230` for Dashboard offline sync — that path is Dashboard → save / Apply only.
- **Keep** the companion ↔ Dashboard HTTP contracts (pins secret, complications URLs, `PUBLIC_ORIGIN`) as documented in the companion README and Dashboard `.env.example`.
- **Treat** pin KV as “last live table pins,” not “whatever the offline Dashboard is editing on a snapshot.”

### TTS / FULL build agents should

- Know FULL may merge `data/tts-offline-queue.json` → save **230** `LuaScriptState` before later tooling copies into **9001**.
- Never add a load-time “drain dashboard queue” path unless the author revisits that decision.
- Remember ObjectStates / live presentation still come from normal load + Sync after state is in the save or Apply has run.

### Key paths (quick index)

| Concern | Path |
| --- | --- |
| Client offline module | `.dev/storyteller-dashboard/src/client/ttsOffline/` |
| Server store + save merge helper | `.dev/storyteller-dashboard/src/server/ttsOfflineStore.ts` |
| Shared queue/overlay types | `.dev/storyteller-dashboard/src/shared/ttsOffline.ts` |
| FULL flush script | `.dev/storyteller-dashboard/scripts/flush-offline-queue-to-save.mjs` |
| FULL hook | `.dev/scripts/run_export_build.js` (`--full`) |
| Author summary | `.dev/storyteller-dashboard/README.md` § Offline mode |

---

## One-sentence takeaway for the companion agent

The Dashboard can now author and hold **chronicle `gameState` intent** (and its own disk catalogs) without TTS; the companion app remains a **separate public surface** that never calls TTS, keeps last-live pins across Dashboard/TTS downtime, and only needs to care that the Dashboard—not the companion—is responsible for offline PC/project queues and save-230 merges.
