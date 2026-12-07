---
title: Remove the tabletop Deck of Complications - Plan
type: refactor
date: 2026-12-06
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# Remove the tabletop Deck of Complications - Plan

## Goal Capsule

- Objective: A storyteller starts a Deck of Complications only on the phone, applies the finished game from the Dashboard, and never deals or flips a tabletop game. The physical board and both master decks stay packed in the hidden-storage bag.
- Means: Delete the tabletop game and the build step that rebuilds its decks, and leave the phone-apply path and the bagged objects in place (KTD1, KTD2).
- Authority: This plan, then the current code. A saved in-progress tabletop game is not resumed.
- Execution: Code change across Tabletop Simulator scripts, the Storyteller Dashboard command that used to start the tabletop game, the phone catalog, and the full build. The author confirms the tabletop game is gone in Tabletop Simulator after it ships.
- Stop if: The Dashboard can no longer apply a finished phone game, the bagged board or master decks are deleted or placed on the table at startup, or the cloud upload of the eight deck images is removed.

## Product Contract

### Summary

Remove the tabletop Deck of Complications. Keep the phone game, the Dashboard action that writes a finished phone game onto a roll, and the board and both master decks inside the hidden-storage bag. Keep the cloud upload of the deck images. Stop rebuilding those decks during the full build. Drop the two pause flags that only served the tabletop board.

### Problem Frame

The phone Deck of Complications is far enough along that the tabletop board is in the way. That board still deals, flips, pauses, and runs storyteller controls, and startup, sync, and the full build still set it up. The pause flags exist for that board. The phone game and the Dashboard apply path are the ones that should remain.

### Key Decisions

- Keep the Dashboard connection that applies a finished phone game. (session-settled: user-directed — chosen over removing it with the board: the phone game still has to land on the table.) Governs R1.
- Leave the board and both master decks in the hidden-storage bag. (session-settled: user-directed — chosen over deleting them or changing how startup places objects: they are already packed and not placed.) Governs R2.
- Keep the cloud upload of the deck images, and take the deck-rebuild step out of the build. (session-settled: user-directed — chosen over removing every build step that mentions the decks: the images stay in the game.) Governs R4.
- Drop `requiresPause` and `dashboardPrompt` with the tabletop board, including from the phone catalog. (session-settled: user-directed — chosen over keeping the flags for the phone: they only existed for the tabletop board, and the phone no longer stops play for them.) Governs R5.

### Requirements

**Phone results on the table**

- R1. From the Dashboard, a finished phone game still writes its total onto the captured roll, then applies the queued effects and spoken lines. The tabletop board is not part of that path.

**What stays on the table**

- R2. After a session-start load, the complications board and both master decks are still inside the hidden-storage bag. Startup does not place them, and no remaining control takes them out to play.

**Tabletop play is gone**

- R3. The storyteller cannot start, hide, flip, automate, or sort a tabletop Deck of Complications game from the Dashboard, the storyteller HUD, a hotkey, a debug button, or a button on the board.

**Images and the build**

- R4. The eight deck images stay in the cloud asset sync. The full build no longer rebuilds the master decks from those images. The decks already in the bag keep the faces they have.

**Flags**

- R5. The tabletop catalog and the phone catalog no longer carry `requiresPause` or `dashboardPrompt`. A phone game does not pause because a catalog flag said so.

**What the board was borrowing**

- R6. Startup still restores Clan Compulsion source cards. A save made during a tabletop Complications game does not resume that game, does not leave that seat's roll controls hidden, and does not leave the compulsion deck locked unless a Clan Compulsion restored at startup needs it locked.
- R7. A sheet condition that asks for Bestial Null dice cancellation still cancels those dice. A phone queue that starts a Clan Compulsion still starts it.

### Scope Boundaries

- The phone app, project-embedded deck games, and the Dashboard button that opens a phone game stay.
- Clan Compulsions stay. They are a separate deck the tabletop game only borrowed.
- The new resolution columns on the complications export are not turned into gameplay here.
- Do not destroy loose cards that a half-finished tabletop game left on the table. End that game and save before loading this change. A sweeper that deletes every complications card would also be able to hit the master decks.
- Outstanding verification notes that only ask you to play the tabletop board are superseded by this removal. Notes that ask you to apply a phone game stay.

### Key Flows

- F1. Apply a phone game
  - **Trigger:** The storyteller finishes a phone game and chooses Apply on the Dashboard.
  - **Steps:** The host captures the roll, writes the new total, applies the queue, and syncs that player.
  - **Outcome:** The roll and the queued sheet changes match the phone game. The bagged board never moves.
  - **Covered by:** R1, R7
- F2. Load a session
  - **Trigger:** The host loads the session-start save.
  - **Steps:** Startup clears any saved tabletop game and unlocks that seat's compulsion deck before roll panels refresh. Clan Compulsion source restore runs after that and may lock the deck again. The place-stored step leaves the board and both master decks in the bag.
  - **Outcome:** No tabletop game is running, and the three objects are still packed.
  - **Covered by:** R2, R6

### Acceptance Examples

- AE1. Apply after the board code is gone. Covers R1.
  - **Given:** A phone game has finished for a PC roll, and the board and both decks are in the hidden-storage bag.
  - **When:** The storyteller applies that result from the Dashboard.
  - **Then:** The roll total and the queued effects land, and the board and decks are still in the bag.
- AE2. A save from the middle of a tabletop game. Covers R6.
  - **Given:** `gameState` still has a tabletop Complications game for one seat, and that seat's compulsion deck was locked for it.
  - **When:** The host loads.
  - **Then:** The tabletop game is not restored. That seat's roll controls are visible. The compulsion deck can be grabbed when no Clan Compulsion is in progress, and it stays locked when startup is resuming one.

### Success Criteria

The storyteller can play a phone game and apply it, and cannot find a control that deals the tabletop deck. A session-start load does not warn that the complications decks are missing, and it does not put them on the table.

### Sources

- Phone apply enters at `GlobalDashboardComplicationsApply` in `core/global_script.ttslua` and uses `core/complications_rolls.ttslua` plus `core/complications_queue_apply.ttslua`. The Dashboard button in `RollsCell.tsx` already starts the phone game. The leftover tabletop start is the `complications` op in `dashboard/rolls.ttslua`.
- Startup calls `core/complications.ttslua` `restore`, which is also what calls `Compulsions.restoreClanSources` and locks the compulsion deck while a tabletop game is saved.
- Save 9001 stores the board `8f6e58` and master decks `11e747` and `2d57f2` inside bag `1c0050`, each with `wasHidden` true and `releaseHidden` false. `C.StagedObjects` lists all three as `false`.
- `npm run complications:decks` is a separate step after `cloud-asset-sync` in `build:tooling-after-exports`. The images are the `complicationsDeckSheets` job in `.tools/cloud-asset-sync.jsonc`.
- `lib/complications_dice.ttslua` is still called from `core/dice.ttslua` when a roll carries `bestialNullBasic` or `bestialNullCrit`. Those features live on sheet conditions in `lib/condition_defs.ttslua`.
- The phone catalog generator in `.dev/player-companion-app/scripts/generate-catalog.mjs` treats a missing `requiresPause` as true.
- Bag behavior for these objects is described in `docs/solutions/lua-hide-restore-policy.md`.

## Planning Contract

### Key Technical Decisions

- KTD1. Keep the three objects on `C.StagedObjects` and do not add a new hide or show for them. (session-settled: user-directed — chosen over deleting them or changing how startup places objects: they are already packed and not placed.) Governs R2.
- KTD2. Remove `complications:decks` from the full-build chain and retire the assembler. Leave the `complicationsDeckSheets` cloud job in place. The challenge to "remove it from every build script" is that the upload and the deck rebuild are different steps. Removing the rebuild leaves the published images and the faces already on the bagged decks. (session-settled: user-directed — chosen over removing every build step that mentions the decks: the images stay in the game.) Governs R4.
- KTD3. Clear a saved tabletop game and the master-sort job before the startup sync that refreshes roll panels, and unlock that seat's compulsion deck at the same time. Call `Compulsions.restoreClanSources` afterward, from the step that used to call board `restore`, so a Clan Compulsion being restored can lock the deck again. If the roll-panel refresh already ran, refresh that seat's panel after the clear. Do not resume the tabletop game. Governs R6.
- KTD4. Keep `eligible` and `adjustResult` on `lib/complications_model.ttslua`, and delete the rest of that file's tabletop rules. Keep `lib/complications_dice.ttslua`. The dice helper is the roll-time half of sheet conditions, not the board. Governs R1, R7.
- KTD5. Stop writing `requiresPause` and `dashboardPrompt` from the importer. Update the phone generator in the same change so a missing flag is not treated as pause. The phone flip path stops reading the flag. (session-settled: user-directed — chosen over keeping the flags for the phone: they only existed for the tabletop board.) Governs R5.
- KTD6. Edit the storyteller HUD source and regenerate the embedded Global UI. Do not hand-edit only `.tts/objects/Global.xml`.

### High-Level Technical Design

```mermaid
flowchart TD
  phone[Phone game] --> apply[Dashboard Apply]
  apply --> rolls[Capture the roll and write the total]
  apply --> queue[Apply the queue]
  queue --> sheet[Sheet conditions, trackers, Clan Compulsion]
  load[Session load] --> clan[Restore Clan Compulsion sources]
  load --> clear[Clear a saved tabletop game and unlock its compulsion deck]
  bag[Hidden-storage bag] --- objects[Board and both master decks stay packed]
  cloud[Cloud image upload] --- images[Eight deck images]
```

The tabletop modules (`core/complications.ttslua`, the deck, effects, personal-apply, and automation modules, and the board XML) are deleted. They are not on this path.

### Risks

- A save made in the middle of a tabletop game can still contain disposable card copies on the table. This plan does not delete them. End that game and save first, per the scope boundary.
- Startup today hides Clan Compulsion restore inside the board restore, and the roll-panel refresh hides a seat while a tabletop game is still saved. KTD3 moves the clear earlier and leaves source restore where it can lock a live compulsion again.
- Dropping `requiresPause` from the Lua catalog before updating the phone generator would mark every card as pausing. KTD5 keeps those edits together.

### Sequencing

U1 and U2 remove the tabletop runtime. U3 removes the leftover start command. U4 drops the flags. U5 takes the rebuild out of the build. U6 updates the docs those edits would otherwise leave behind. U4 can land beside U2. U5 does not depend on the Lua deletion, but it should land in the same change set so a full build cannot rebuild decks the game no longer plays.

## Implementation Units

### U1. Stop starting and restoring the tabletop game

- **Goal:** Load no longer restores a tabletop game, and nothing in Global still calls into the board module.
- **Requirements:** R2, R3, R6
- **Dependencies:** None
- **Files:** `core/global_script.ttslua`, `ui/storyteller/hud_storyteller.xml`, `dashboard/pc_sheet.ttslua`, `core/debug.ttslua`, `.dev/Sychronizing Game Functionality/Event Listener Policy.md`, `.tools/tts-save/session-start-runtime.test.lua`
- **Approach:**
  - Clear `complications` and `complicationsMasterSort` before the startup sync that refreshes roll panels, and unlock the seat named on the cleared game at that point. Keep `Compulsions.restoreClanSources` on the later step that used to call board `restore` (KTD3).
  - Remove the complications branch of the spotlight hotkey, `onComplicationButtonClick`, `HUD_toggleComplications`, `HUD_sortMasterDecks`, and the player-action gate.
  - Remove the Hide cards toggle and the Sort Master Decks button from `ui/storyteller/hud_storyteller.xml`, and regenerate the embedded Global UI (KTD6).
  - Remove the character-sheet hooks that refresh the tabletop game when a complication prompt changes.
- **Patterns to follow:** The existing startup chain in `core/global_script.ttslua`. `Compulsions.restoreClanSources` in `core/compulsions.ttslua`.
- **Test scenarios:**
  - Load with no saved tabletop game: Clan Compulsion sources restore, and the board and both decks stay in the bag.
  - Load with a saved tabletop game whose target seat had its compulsion deck locked, and no Clan Compulsion in progress: the game state is cleared before roll panels refresh, that seat's roll controls are visible, and the deck is interactable.
  - Load with a saved tabletop game and a Clan Compulsion that startup restores on the same seat: the tabletop game is cleared, and the compulsion deck stays locked after source restore.
  - Load with a saved master-sort job: the job is cleared and no sort runs.
  - A storyteller hotkey on a complications card does not start a flip. The spotlight hotkey still reaches the NPC board.
- **Verification:** The session-start runtime test passes with the clear happening before the roll-panel refresh, and with Clan Compulsion restore still able to lock a deck afterward. The HUD source has neither the complications toggle nor Sort Master Decks. The board module itself is deleted in U2.

### U2. Delete the tabletop modules and keep the shared rules

- **Goal:** The board, its decks, its automations, and its personal-condition apply are gone. Roll eligibility, margin adjustment, dice cancellation, and the phone queue remain.
- **Requirements:** R1, R3, R7
- **Dependencies:** U1
- **Files:** `core/complications.ttslua`, `core/complications_decks.ttslua`, `core/complications_effects.ttslua`, `core/complications_personal.ttslua`, `lib/complications_automations.ttslua`, `ui/shared/complications_board.xml`, `lib/complications_model.ttslua`, `lib/complications_dice.ttslua`, `core/complications_rolls.ttslua`, `core/complications_queue_apply.ttslua`, `.tools/complications/model.test.lua`, `.tools/complications/world.test.lua`, `.tools/complications/effects.test.lua`, `.tools/complications/broadcast.test.lua`, `.tools/complications/compulsions.test.lua`, `package.json`
- **Approach:**
  - Delete the board module, deck module, effects, personal apply, automations, and board XML.
  - Slim `lib/complications_model.ttslua` to `eligible` and `adjustResult` (KTD4). Leave `lib/complications_dice.ttslua` and the queue and roll modules.
  - Rewrite `model.test.lua` around those two functions. Remove the fengari tests that only load the deleted modules, and drop them from `complications:test`. Keep `compulsions.test.lua`.
- **Patterns to follow:** `core/complications_rolls.ttslua` for eligibility. `core/dice.ttslua` for the Bestial Null call.
- **Test scenarios:**
  - A Launch, Goal, Standard, Willpower, or Discipline roll with a numeric margin is eligible. A roll with no margin is not.
  - `adjustResult` adds the delta to the margin and to `complicationsDelta`, and classifies a win, a failure, a messy critical, and a bestial failure the way it does now.
  - A queue item with helper `clanCompulsion` still starts a Clan Compulsion. A `queueTracker` item still changes the named tracker.
  - Classifying a roll with `bestialNullBasic` still cancels through `lib/complications_dice.ttslua`.
  - Requiring any deleted module fails the test run, so a leftover `require` is visible.
- **Verification:** `npm run complications:test` passes and no longer loads the deleted files. A search for `require("core.complications")` and `require("lib.complications_automations")` finds nothing.

### U3. Leave the Dashboard on the phone game

- **Goal:** The Dashboard can start and apply a phone game, and it can no longer ask the host to start the tabletop board.
- **Requirements:** R1, R3
- **Dependencies:** U2
- **Files:** `dashboard/rolls.ttslua`, `dashboard/world_snapshot.ttslua`, `.dev/storyteller-dashboard/src/client/scenesPanel/rolls/RollsCell.tsx`, `.dev/storyteller-dashboard/src/client/scenesPanel/rolls/complicationsWebClient.ts`
- **Approach:**
  - Delete the `complications` op that calls the tabletop `start`. Leave the phone start and apply in the rolls cell.
  - Keep the snapshot flag that says a roll can start Complications, since that flag is what shows the phone button.
- **Patterns to follow:** `complicationsWebClient.ts` and `GlobalDashboardComplicationsApply`.
- **Test scenarios:**
  - A dashboard command `{ op: "complications" }` returns an unknown-op error and does not require the deleted module.
  - An eligible PC roll still offers Play Deck of Complications, and that action calls the phone start rather than a tabletop op.
  - Apply still sends color, roll id, total, and room id to `GlobalDashboardComplicationsApply`.
- **Verification:** The Dashboard complications browser smoke still finds the Play button and does not report a host error from a missing tabletop module.

### U4. Drop the pause flags from both catalogs

- **Goal:** Neither catalog carries the two tabletop flags, and the phone does not invent a pause when the field is absent.
- **Requirements:** R5
- **Dependencies:** U2
- **Files:** `.dev/scripts/import_complications_from_sheet.js`, `.dev/scripts/import_complications_from_sheet.test.js`, `lib/complications_catalog.ttslua`, `.dev/player-companion-app/scripts/generate-catalog.mjs`, `.dev/player-companion-app/src/deck/engine/types.ts`, `.dev/player-companion-app/src/deck/engine/game.ts`, `.dev/player-companion-app/src/deck/engine/game.test.ts`, `.dev/player-companion-app/src/deck/engine/effects.test.ts`, `.dev/player-companion-app/worker/sessions.test.ts`, `.dev/player-companion-app/public/data/catalog.json`, `.dev/Chronicle Data/Spreadsheet Exports.md`
- **Approach:**
  - Stop reading and writing `requiresPause` and `dashboardPrompt` in the importer, including the lookup that copies old flags out of the current catalog (KTD5).
  - Regenerate `lib/complications_catalog.ttslua` and the phone `catalog.json` from that importer output.
  - Remove the field from the phone types and from the flip check. Do not default a missing field to pause.
- **Patterns to follow:** The current importer test in `.dev/scripts/import_complications_from_sheet.test.js`.
- **Test scenarios:**
  - A resolution-export row renders a card with name, category, rarity, value, and roll flags, and the render contains neither pause flag.
  - The phone generator, given a catalog row with no pause field, emits a card without `requiresPause`.
  - Flipping a card whose definition used to pause does not change the phone game out of its normal stop mode.
- **Verification:** The importer test and the phone deck unit tests pass. `catalog.json` has no `requiresPause` or `dashboardPrompt`.

### U5. Take deck rebuild out of the full build

- **Goal:** A full build still uploads the eight deck images and does not rewrite the bagged decks. The existing staged-object list keeps the board and both master decks packed. The build does not gain a new packing step.
- **Requirements:** R2, R4
- **Dependencies:** None
- **Files:** `package.json`, `.tools/complications/decks/build-decks.js`, `.tools/complications/decks/build-decks.test.js`, `.tools/complications/decks/README.md`, `.tools/cloud-asset-sync.jsonc`, `lib/constants.ttslua`, `lib/guids.ttslua`, `.tools/tts-save/stage-hidden-storage.test.js`, `docs/solutions/lua-hide-restore-policy.md`
- **Approach:**
  - Remove `npm run complications:decks` from `build:tooling-after-exports` (KTD2).
  - Retire the assembler, its test, and its script entry. Update the pipeline test that asserts the old order.
  - Leave the `complicationsDeckSheets` job and the three `C.StagedObjects` entries in place (KTD1).
  - Update the hide/restore note that says startup checks the complications decks and that the offline build rewrites them.
- **Patterns to follow:** `stage-hidden-storage.test.js`, which already expects both deck GUIDs in the staged map.
- **Test scenarios:**
  - The full-build script string contains `cloud-asset-sync` and does not contain `complications:decks`.
  - The staged-object map still marks `11e747` and `2d57f2` as `false`.
  - The cloud job still lists the eight `Deck of Complications` image paths.
- **Verification:** `npm run complications:decks:test` is gone or reduced to the pipeline assertion above. `node --test .tools/tts-save/stage-hidden-storage.test.js` passes. Asset ownership still accepts the eight images because the cloud job references them.

### U6. Retire the tabletop docs

- **Goal:** The docs that tell an agent to build or play the tabletop board now say that path is gone and point at the phone game and the Dashboard apply.
- **Requirements:** R1, R3, R4
- **Dependencies:** U1, U2, U3, U5
- **Files:** `.dev/Deck of Complications/Deck of Complications Overview.md`, `.dev/DOCS_INDEX.md`, `.dev/TTS_BUNDLING_SETUP.md`, `.tools/tts-save/README.md`
- **Approach:**
  - Replace the overview's tabletop behavior with a short note that the board and master decks stay in the bag, the phone game is the deck, and the Dashboard apply is the tabletop consequence.
  - Point the index and the build notes at the cloud image job, not at `complications:decks`.
- **Test scenarios:**
  - Test expectation: none -- documentation only. A search of these files should not instruct anyone to run `complications:decks` or to start a tabletop game.
- **Verification:** The index route for complications no longer names the deck assembler as a build step.

## Verification Contract

| Check | Command or action | Proves |
| --- | --- | --- |
| Shared rules and compulsions | `npm run complications:test` | U2 |
| Importer flags | `node --test .dev/scripts/import_complications_from_sheet.test.js` | U4 |
| Hidden-storage list | `node --test .tools/tts-save/stage-hidden-storage.test.js` | U5 |
| Phone deck | `npm --prefix .dev/player-companion-app run test` | U4 |
| Dashboard phone button | `npm --prefix .dev/storyteller-dashboard run test:complications:browser` | U3 |
| Export contract | `npm run exports:build -- --check` | U4 catalog still imports |
| In the game | Save & Play, load the session-start save, apply one finished phone game | R1, R2, R6 |

Do not run a full publish build as the proof that the assembler is gone. The script-string check in U5 is enough for the pipeline. The in-game check is the author's, after the change ships.

## Definition of Done

- R1 through R7 hold, and AE1 and AE2 match the loaded game.
- No runtime `require` remains for the deleted modules.
- `build:tooling-after-exports` uploads cloud assets and does not run `complications:decks`.
- The board and both master decks are still listed as staged objects and are still in the bag in the session-start save this change was built from.
- Abandoned experiments and unused compatibility shims from the removal are not left in the diff.
- Because this is visible in Tabletop Simulator, the shipping session adds an Outstanding row to `.dev/PENDING AUTHOR VERIFICATION.md` and sets the Linear issue to Awaiting Author Review. The how-to-verify is: load the session-start save, confirm the board and decks stay in the bag and no Hide cards button appears, then apply one finished phone game and confirm the roll changes.
