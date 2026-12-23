# Player Companion Debug Notes

## Agent Routing

Read this when:
- reviewing or implementing feedback pinned on the local Player Companion (map, Project Dashboard, or Deck of Complications);
- changing the debug-note controls, storage, or development API.

Source of truth:
- note data: `agent/debug-notes.json`;
- development interface: `src/debug/DebugNotesSlot.dev.tsx`;
- development API and validation: `scripts/debug-notes-plugin.ts` and `scripts/debug-note-store.ts`;
- production exclusion: `src/debug/DebugNotesSlot.tsx`, the Vite alias, and `scripts/check-production-debug-boundary.mjs`.

Verification:
- `npm run test:debug-notes:browser` exercises map, Project Dashboard, Deck, and interface pins on desktop and a Pixel 7-sized viewport;
- `npm run build` fails if known debug-note content reaches the production bundle.

Status:
- current

## Author workflow

1. Start the local companion with Run Task → **PLAYER MAP**, or `npm run dev` from `.dev/player-companion-app`. Deck games also need `npm run dev:worker`. The public Cloudflare build does not include Debug notes.
2. Open **Debug notes** in the lower-left corner on the map, Project Dashboard, or Deck of Complications.
3. Choose **Add note**, then click the map, board, modal, or interface element you want to discuss.
4. Write the instruction and press Enter to save. Use Shift+Enter for another line. Clicking off the note box does not close it; use **Cancel** to discard the draft.
5. Leave **Show notes** on to review pins, edit their text, mark them done, or delete them. Click **Close** to dismiss an open note. Deletion requires two clicks so a stray click cannot remove a note.
6. On the map only, the gold **Zoom** readout shows the current map zoom to two decimal places. A higher number is closer: 1 is the widest view and 18 is the closest. Quote that number in a note when a label or other detail should appear or disappear. Hover the readout for the same reminder.

Map pins store longitude and latitude, so they remain on the same place while
the map pans or zooms. Interface pins store a named surface (`data-note-surface`)
and a position within that surface, so they follow that panel or modal when the
layout changes. If the surface is not mounted (for example a closed Stake modal),
the pin is hidden until that surface returns. Viewport pins only appear on the
same URL pathname where they were created.

Stable Project / Deck surfaces include:

| Surface | Meaning |
| --- | --- |
| `project-dashboard` | Project Dashboard board |
| `project-modal-draft` / `submitted` / `ready` / `ongoing` | Project modal by mode |
| `project-modal-stake` | Stake modal |
| `project-modal-launch-roll` | Launch roll overlay |
| `project-modal-complications-failed` | Failure-after-Complications modal |
| `project-modal-prompt` | New Project title prompt |
| `deck-board` | Deck of Complications screen |
| `deck-hud` | Floating score / Stop HUD |

Each new note also records the page address, viewport size, selected District
(when on the map), and current map camera as reproduction context.

## Agent one-pass workflow

1. Read every open entry in `agent/debug-notes.json` before changing the companion. Do not assume one pin is independent of the others.
2. Group compatible notes and implement them in one coherent pass. Use each note's `anchor` and `context` to reproduce the author's view (open the matching modal / deck when the surface name requires it).
3. Preserve any note that is ambiguous, blocked, or not yet implemented. Add a concise `reply` only when the author needs an answer, limitation, or choice explained.
4. Run the relevant checks and inspect the changed interface through the real local companion.
5. Remove notes that are fully implemented and verified. Keep unresolved notes open; do not clear the file wholesale.

The local API at `/api/debug-notes` supports GET, POST, PATCH, and DELETE while
Vite is running. Direct edits to the tracked JSON file are appropriate for
agent replies and carefully reviewed cleanup. Display numbers start at 1 and
count only active notes. Completed notes show a check mark. The API keeps each
note's stored ID stable until it is deleted.

## Production boundary

This feature is deliberately local-development-only. Vite substitutes a null
component during production builds, the API plugin applies only to the Vite
development server, and the note file sits outside `public/`. Cloudflare must
never receive the controls, API, note comments, replies, or reproduction
context. Do not weaken the automated production-bundle check when changing the
feature.
