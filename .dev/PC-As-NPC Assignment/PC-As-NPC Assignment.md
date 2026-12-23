# Assigning NPCs to Players (Play as NPC — TOR-95)

## Agent Routing

Read this when:
- implementing or testing Play-as-NPC assignment, NPC face sheets, or `CSHEET_NPC_*` tiles
- changing `seatSlots.isPlayingNPC` / `npcCharacterKey`, Memoriam `assignments`, or map-pin stamp rules for playing NPCs

Source of truth:
- This document (author contract)
- Scene seat fields: [Scene Import Guide § Seat slots](../Storyteller%20Dashboard%20Docs/Scene%20Import%20Guide.md)
- Memoriam enter/exit remaining work: [Memoriam.md](../Phases/Memoriam.md)
- Sheet recipe: [`lib/json/pc-as-npc-template.jsonc`](../../lib/json/pc-as-npc-template.jsonc) + [`ui/player/csheets/npc_sheet.xml`](../../ui/player/csheets/npc_sheet.xml)
- Pure fill engine (no TTS): `.tools/pc-as-npc/` — `npm run test:pc-as-npc`
- Save inject: `.tools/tts-save/inject-csheet-npc-sheets.js`

Verification:
- `npm run test:pc-as-npc` (fill + inject fixtures + contract helpers)
- Dashboard Playwright assign smoke (drop → confirm → Unassign)
- After inject: File → Load `TS_Save_230`; five HiddenObject NPC sheets at Y −200 follow seat moves

Status: world swap shipped, pending Save & Play. Memoriam roster-drop and map-pin last-seen are still open.

---

## Overview

A seated player can be assigned a **named** or **generic** NPC for a period of time. For the duration of the assignment:

- The player's seated **figurine** and **PC character sheets** are replaced by the NPC figurine and that seat's **NPC sheet** tile (`G.CSHEET_NPC_<COLOR>`), dynamically filled from export data.
- Rolls from that seat broadcast and display as the **NPC**.
- The Storyteller Dashboard is the **only** assigner (no control-board assign path).

## State model

| Field | Meaning |
| --- | --- |
| `seatSlots.<Color>.characterKey` | Real chronicle PC (unchanged while playing an NPC) |
| `seatSlots.<Color>.isPlayingNPC` | Player is portraying an NPC from this PC chair |
| `seatSlots.<Color>.npcCharacterKey` | NPC portrayed (required when `isPlayingNPC`) |
| `seatSlots.<Color>.isPresent` | Remains **true** while playing an NPC (seat stays lit) |
| `npcRoleOverride` | Derived — rebuilt from PC rows (`SceneLibrary.syncNpcRoleOverrideFromSeatSlots`) |

**Generics:** reuse scene **generic membership** (`displayName` / `tier` / `keptId`) — same path as `genericAdd` / `GenericNpcs.importNamed`. Do not invent a parallel name/tier store on the seat.

**Roleplay Notes** come from `RP Notes` in both character exports. Stats and Play as NPC edit the same saved block. Generic notes follow the selected tier. On confirmation or scene playback the fill service places the current permanent text first, then a blank line and any temporary text. Only temporary notes go on the seat. Older `playAsRoleplayNotes` values are read as temporary.

## Assigning NPCs

### 1. Token → seated PC (Dashboard)

When an NPC token is dragged from the roster or stage onto a seated PC, show a **confirmation** modal:

- Rich-text **Roleplay Notes** above **Temporary Roleplay Notes**. Cancel discards the draft.
- For **generics:** tier buttons (only tiers that have stats) + display name field.

**Live table:** apply immediately — **no blindfold**. Mid-scene assign does not move map pins as a transition; stamp the PC's `lastActiveMapPin` to the **current** scene site/clock (“last seen here”), then while `isPlayingNPC` skip further pin stamps on scene/location apply.

**Scene library / preview:** store on the row; world apply under blindfold only when that scene is played.

### 2. Memoriam initialization

The Memoriam popup must allow dragging tokens onto PC names without auto-closing when clicking away, and must allow interacting with the roster. Assignees are auto-marked present playing that NPC. Advance payload uses existing `assignments` kinds (`library` / `memoriam` / `generic`).

## Restoring / unassign

Assignments are **per-scene** (and Memoriam payload). They do not survive a normal scene switch or Memoriam exit. **Forks** (e.g. mid-scene location change) copy seating and **keep** the assignment.

Assigning a different NPC on the same seat keeps the PC hidden and the Discipline cards in storage. Only a true Unassign puts those PC pieces back.

**Unassign** clears `isPlayingNPC` / `npcCharacterKey`, reverses hide/show, redeals `HeldCard`s. Triggers:

- Scene switch (non-fork)
- Memoriam exit
- Dashboard **Unassign** on the NPC tracker popup when that NPC is played by a PC
- **Themselves** on that PC's live Scenes seat (same `clearPlayAsNpc` command)

## Map pins

- Player is present (`isPresent`); **character** pin behaves as if the PC did not travel with the NPC role.
- Mid-scene assign: stamp last-seen to current site, then skip stamps while playing.
- Scene Apply where the row already has Play-as-NPC: do not stamp the PC pin to the new site.

Pure helpers: `.tools/pc-as-npc/contract.js` (`shouldStampMapPinOnSceneApply`, etc.).

## Double-booking

Not allowed. If the assigned NPC is on a homeland seat or the stage, remove them from that seat/stage on confirm.

## Selective object hide (not disconnect / not full `absentFromSession`)

New selective path — do **not** reuse unoccupied-pile park wholesale (that parks the hand zone).

### Keep

- Signal fire and candle
- Throne / chair
- Dice bags
- Base and back supporting the character sheet and dice bags
- Dice tray
- Anchor objects
- Spotlights
- **Hand zone** (discipline cards in hand still go to storage with `HeldCard`, and they stay there until Unassign — later seat-layout hand moves must not deal them back)

### Hide

Same park protocol as an unoccupied pile for these objects only:

- PC figurine
- All PC CSHEET pages 1–8
- Compulsion / tarot decks
- Hunger smoke
- Prince scenery (Red)
- Any other `<Color>Object` not listed under Keep

Frozen role lists for tests: `.tools/pc-as-npc/selective-hide.json`.

Live apply is `core/pc_as_npc.ttslua` (`O.hideObject` / `O.restoreObject` only). The dashboard runs `.tools/pc-as-npc/fill.js` and sends the element map with the assign, and again when a scene that already has the assignment is played. The real PC `characterKey` is not changed.

**Sheet fill after bag extract:** the five `CSHEET_NPC_*` tiles stay in hidden storage until the first Play as NPC reveal, so they do not load unused. Assign takes the tile out, waits until it is in the world and no longer in the bag, then paints. `getObjectFromGUID` can see the sheet while `O.showGuid` is still taking it out, but painting then throws a Unity null-reference. Parked PC pages still supply the seat X/Z, so a disconnected seat whose sheets are already hidden can still place the NPC tile. The NPC sheet is not held in the bag just because that PC's client is disconnected. After the first reveal, Unassign parks the NPC sheet with the usual hide; it does not go back into the bag. XmlUI may still ignore the first ready paint, so retries continue until `npc_name_title` matches (or a short give-up). The fill map is kept for that seat until Unassign so a later reconcile can repaint. The Storyteller Debug panel's seat sheet-refresh buttons also reuse that fill to redraw the NPC sheet. The live Dashboard assign refuses to send when fill returns no elements. PC character sheets are hidden and restored with `O.hideObject` / `O.restoreObject`; they are not put back into hidden storage.

While assigned, that seat’s PC trait HUD overlays stay off: Hunger, impaired Health, impaired Humanity, stains, and frenzy. Overlay reconcile reads `isPlayingNPC` and hides them; Unassign turns them back on from the PC’s own Hunger and Conditions.

**Unassign / Themselves:** Do not `O.restoreObject` every role that Play-as-NPC hid. Character-sheet pages and hunger smoke are feature-owned (pages 1–2 on the table, later pages parked; smoke follows hunger ≥ 4). Unassign restores the figurine and other selective hides, then runs `RSL.ensureMinVisibleCsheetPagesForSeat` and `Sync.player({ forceOverlays = true })`.

### Show

- NPC figurine at that chair (or Scatter group center as a PC)
- That seat's `G.CSHEET_NPC_<COLOR>` **double-wide** sheet (centered between that seat's PAGE_1 and PAGE_2), filled from the template — left pane combat/powers, right pane Advantages + Roleplay Notes
- Clicking a Discipline Power, Ritual, or Ceremony name opens that ability's rules in a box at the bottom right of the sheet. Powers show Description, System, and Duration. Duration stays on the bottom edge of that box. Rituals and Ceremonies also show Ingredients and Process. Ancilla powers put the NPC's own rules text in System. Power names have no hover tooltip. Roleplay Notes and the rules box shrink the font so the text fits. The rules box uses a single line break between sections.

## Scatter

NPCs may be assigned to Scatter PCs. The player moves between Scatter groups like a PC. The Scatter control indicator keeps the **PC's** default art (no per-NPC assets yet).

## Trackers

- Max Health / Willpower from export; Hunger/Rage from live `npc_trackers` for `npcCharacterKey`. Paint overlays tonight's Hunger, Health damage, and Willpower damage from `gameState.npcTrackers`. Dashboard tracker clicks and roll damage refresh that sheet.
- Face sheet uses Shared Custom UI images (`pc-as-npc-template.jsonc` → `trackerImages`): Hunger `dot_blank` / `dot_red`; Health & Willpower `box_white` / `box_grey_slash` / `box_red_x`. Status, dice pools, and power ratings use `dot_yellow`.
- Those assets land on the five `CSHEET_NPC_*` tiles via cloud jobs `csheetSharedDotsBlankRed`, `csheetSharedBoxes`, and `csheetSharedDots` (`assets/CSheets/Shared`).
- Status labels sit left and right of the page center, with the full Sect / Clan Status name. Standard pools sit two to a row, with a gap after every fifth dot. The power pool label uses the Kind name in caps (DISCIPLINES / GIFTS / MANIFESTATIONS / POWERS). Exceptional pools sit in two columns, with the dots on the same line as the name and a gap after every fifth dot. Powers use three cells per row, with the Kind header Disciplines / Gifts / Manifestations / Powers. Each cell can show ten names in two columns of five, so a Discipline can list at least seven powers and a Ritual or Ceremony block can list ten. Trackers sit at the bottom of the left pane. Health and Willpower stay one run of boxes. Exceptional pools show twice the left Difficulty as one line of dots, grouped in fives, so eight dice read as five then three. Attacks read `Fists +0 (PHY)` or `Fists +0 (Brawl)` when that exceptional pool exists.
- Storyteller Dashboard: a left-click on a PC seat that is playing an NPC opens that **NPC's** tracker pop-up (`npcTracker` commands). Damage there updates `npc_trackers`, not the PC sheet.
- PC Hunger / XP stay on the PC (seat droplet / XP awards). NPC-body damage does not convert onto the PC on unassign / Memoriam exit.

## Physical NPC sheet objects

Five seat-bound **double-wide** tiles `CSHEET_NPC_<COLOR>` live in the save:

- Cloned from `CSHEET_PAGE_1_<COLOR>` art/scripts; `scaleX` is twice a PC page; XZ is the midpoint of that seat's PAGE_1 and PAGE_2 (interior edges of the two-page pair); parked at hide Y (−200). Inject clears `AttachedDecals` (PAGE_1 Blood Potency / decorative decals must not appear on the NPC face). Live show also calls `clearPlayAsNpcDecals` on the tile after it leaves storage.
- XmlUI root matches PC `page_root` scale/pose with width ×2 (left + right panes)
- Tags: `HiddenObject` + `<Color>Object`; registered in `guids.ttslua`, `LockedObjects`, `ClickableSeatControls`, `TableSourceObjects.player` (`CSHEET_NPC`), and `ObjectPositions.CSHEET_NPC`
- XmlUI on `npc_sheet_root` is visible only to `Black` and that seat's color (`ui_csheet_npc` on load; paint/show re-apply after storage)
- Face art: `assets/CSheets/Faces/NPC SHEET.webp` via cloud job `csheetNpcFace` (`npm run cloud-asset-sync -- --job csheetNpcFace` after the file is on Steam Cloud)
- Inject: `npm run tts-save:inject-csheet-npc -- --saveName 230` (add `--replace` to refresh pose/size if already injected)

## Tests (no TTS)

```bash
npm run test:pc-as-npc
```

Covers fill engine fixtures, inject plan/apply, XML↔template id cross-check, selective-hide contract helpers, export `RP Notes` header fixtures.
