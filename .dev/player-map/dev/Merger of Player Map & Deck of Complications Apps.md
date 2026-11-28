---
title: Player Companion - Plan
type: feat
date: 2026-11-28
artifact_contract: ce-unified-plan/v1
product_contract_source: legacy-requirements
execution: code
---

# Player Companion - Plan

## Goal Capsule

- **Objective:** A player opens one phone site, chooses their character, and uses the map. A token at the top right opens a library of their unfinished projects, their deck games, and other players' decks they can watch. They can leave any of those and come back on a later night. The storyteller reads finished deck games. A project reaches Tabletop Simulator only after Lock & Begin, and it can wait there if the table is closed.
- **Means:** One app at `.dev/player-companion-app` holds the map, every live session, and the project draft. The Storyteller Dashboard reads that app and keeps the last character stats it saw. Implementation is two phases. Phase 1's session list is already the list Phase 2's projects join. (KTD1, KTD4, KTD6)
- **Authority:** This plan, then `.dev/player-map/data/public-data-policy.json` for what the map may show, then the current deck rules in `.dev/deck-of-complications/README.md` for how a card plays, then the current project fields in `.dev/storyteller-dashboard/src/client/pcSheet/projects.ts` and `core/projects.ttslua`.
- **Execution:** Code, in the phase order below. Build a phase when implementation of that phase is asked for. The author checks it on a phone and on the dashboard.
- **Stop:** Do not add passwords. Do not redesign the map or the playmat. Do not let the public site call the dashboard or Tabletop Simulator. Do not delete a game on a timer. Do not draw deck games on the map. Do not cap a character at one session. Do not build the project form or the dice screen during Phase 1. Do not build a storyteller-only project form that the player-goal flow would replace.

---

## Product Contract

### Summary

The Player Map and the Deck of Complications become one phone site, the Player Companion, at `.dev/player-companion-app`. A player picks one of the five characters, or arrives already named in the address. The map is home. A token at the top right is always there. It opens a library. The library lists that character's unfinished Project Launches, then that character's Deck of Complications games, then other characters' in-progress decks to watch. The Storyteller Dashboard stays on the storyteller's computer. It starts ordinary deck games, fills project fields, reads results, and is the only door into Tabletop Simulator.

### Problem Frame

Players already have a public map and a separate deck page. A deck game is tied to a private link, and the room deletes itself after an hour of silence, or fifteen minutes after it ends. The table needs one phone address, games that can sit unfinished between sessions, and a Project Launch the player can start with a goal, roll, and sometimes repair with a deck, before anything is written into Tabletop Simulator. The table itself may be closed while that launch is finished.

### Key Decisions

- **New app folder.** The companion lives at `.dev/player-companion-app`. Governs R1.
- **No automatic expiry.** (session-settled: user-directed — chosen over the current one-hour idle deletion and the fifteen-minute deletion after the game ends: a game has to still be there on a later night.) Governs R4.
- **Character dropdown, not a password.** (session-settled: user-directed — chosen over private player links and accounts: a wrong name is sorted out in chat.) Governs R2, R3.
- **Many live sessions per character.** (session-settled: user-directed — chosen over one deck game per character: a player may have several rolls and deck games at once.) Governs R5, R8.
- **The library is always one tap away.** (session-settled: user-directed — the map token is always visible and opens the library, including projects that are waiting on the Storyteller. Deck games are on that same page.) Governs R8, R9.
- **The dashboard reads. The companion stores.** (session-settled: user-directed — chosen over the companion calling the dashboard: the dashboard only runs on the storyteller's computer.) Governs R10, R11, R12, R13, R19, R22.
- **Keep the current screens and the current publishing rule.** (session-settled: user-approved — passwords stay off, the map and the playmat are not redesigned, map facts stay inside the public-data policy, a deck game is not drawn on the map, tests move with each piece, and the dashboard remains the only door into Tabletop Simulator.) Governs R6, R14.
- **A deck starts in two ways.** (session-settled: user-directed — the Dashboard sends a roll that already has a result and a margin, or the player chooses Deck of Complications after a failed launch. The phone has no other start control.) Governs R16, R23.
- **The player writes the goal. The Storyteller fills the rest.** (session-settled: user-directed — this is the only project flow. The player starts it from the library. There is no earlier version where the Storyteller types the goal.) Governs R17, R20, R25.
- **The project form lives on the companion.** (session-settled: user-directed — chosen over keeping the editor only on the Dashboard. The Storyteller opens it from the Dashboard.) Governs R17, R20.
- **Lock & Begin is the first write into Tabletop Simulator.** (session-settled: user-directed — chosen over saving the draft into the table while it is still being filled. If the table is closed, the dashboard holds the project until the table is connected.) Governs R19, R22.
- **A critical is a pair of 10s, and it can still fail.** (session-settled: user-directed — a die showing 6 or higher is one success. A pair of 10s is four successes. The label comes from the launch roll. A negative margin still offers the failure choices. The deck does not change the label. The project stores the margin either way.) Governs R21, R24.
- **The library shows the goal until the title exists, and Open Roll locks the title.** (session-settled: user-directed) Governs R8, R20.
- **After a deck, the player still presses the button.** (session-settled: user-directed — a repaired margin asks for Confirm. A margin still below zero asks for Accept Failure.) Governs R24.

### Requirements

#### Identity

- R1. The Player Companion is a new app at `.dev/player-companion-app`.
- R2. The first screen is a dropdown of the five player characters, unless the address already names one of them. The `user` value is the character key: `aishe`, `blackCaesar`, `fomorach`, `lordLucien`, or `rashid`. The labels are Aishe, Black Caesar, Fomorach, Lord Lucien, and Rashid. Example: `?session=tts-tr&user=aishe`. A valid `user` skips the dropdown. The phone remembers the last character and the last `session` value. `session` continues to select map pins the way `.dev/player-map/src/sessionPins.ts` does now.
- R3. The chosen character is a label. There is no password. The player can open the dropdown again and pick a different character. The Storyteller is not a sixth name on this list.

#### Sessions

- R4. An open session stays stored until it is applied, locked and begun and collected by the dashboard, or discarded. No timer deletes it.
- R5. A character may have many open sessions at once. A second deck game does not replace the first. A Project Launch does not replace a deck game.
- R6. In a deck game, the owning character flips cards and chooses to stop, which is the player role in `.dev/deck-of-complications/web/worker/room.ts`. Other signed-in characters watch and cannot flip, stop, or use storyteller controls. Storyteller confirm and card adjustments stay on the storyteller board. A deck inside a Project Launch uses those same card rules. When the deck is waiting on the Storyteller, the player waits. When the Storyteller passes control back, the player chooses the next card.

#### Navigation

- R7. After the character is chosen, the screen is the Player Map.
- R8. The map token sits at the top right and is always visible. It opens the library. The library lists, in this order: this character's unfinished Project Launches, including ones waiting on the Storyteller and ones waiting for the dashboard to collect them; this character's table-roll deck games; other characters' in-progress deck games, to watch. A project row shows its title. Until the Storyteller has entered one, the row shows the goal. Choosing a row opens that session at its current phase. New Project is on this page from Phase 2. The token flashes when this character can act: a launch roll is waiting on them, a result is waiting on their Confirm or failure choice, or a deck card is waiting on them. Waiting on the Storyteller does not flash it. When the phone asks for reduced motion, a token that would flash stays highlighted and does not flash.
- R9. On a deck screen, one token returns to the map. Under it, a column lists the other rows from R8, with this character's own sessions first and highlighted. Choosing one opens it. Leaving a session does not discard it.

#### Dashboard and the table

- R10. The companion stores the sessions. The dashboard reads them. The companion does not call the dashboard or Tabletop Simulator.
- R11. When the dashboard starts, it loads every finished deck game that has not been applied, and every Project Launch that has been locked and begun and not yet collected. It offers the existing apply step for each finished deck.
- R12. While the dashboard is running, a deck game that finishes shows up for that same apply step without a click. A locked-and-begun project shows up for the project queue the same way. A Check for finished games control loads both lists again.
- R13. After a deck result is applied to Tabletop Simulator, that deck session leaves the open list. Discard does the same without sending a result. A deck that is a stage inside a Project Launch follows R24 instead of leaving on apply.
- R14. Districts, sites, layers, and player pins keep their current behavior. The public map still publishes only what `.dev/player-map/data/public-data-policy.json` allows. The playmat, card art, and card rules stay as they are. Phone layouts stay as convenient as the current map and the current deck. Each moved behavior keeps unit tests, and the phone paths in R2, R8, and R9 gain Playwright coverage.

#### How a deck game starts

- R16. A Deck of Complications game starts in two ways. The Dashboard sends a roll that already has a result and a margin, and the companion opens the deck immediately with that margin. Or, under R23, the player chooses Deck of Complications after a failed launch. The phone has no other start control. Create from the Dashboard still requires the host secret. New Project does not start a deck.

#### Project Launch

- R17. A player starts a Project Launch from New Project on the library. The only field is Goal. The session belongs to that character. The player can edit the goal until the Storyteller presses Open Roll, including while the other fields are being filled. After Open Roll, the goal is locked. The Storyteller opens the form from the Dashboard. The form is the current project modal, on the companion. There is no storyteller name on the phone's character list.
- R18. The companion keeps the last stats snapshot the dashboard pushed: the character's skills and advantages, the coterie advantages the sheet can already stake, and the chronicle present day. The dashboard pushes a new snapshot when Tabletop Simulator is connected. Dropdowns and the default start date use that snapshot. If the dashboard has never seen the table, the lists are empty and the start date is blank until the Storyteller fills them.
- R19. The draft is stored on the session. Tabletop Simulator receives nothing until Lock & Begin, and that write happens from the dashboard's queue when the table is connected.
- R20. After the goal is saved, the Storyteller fills project title, increment, scope, start date, launch skill, launch advantage, difficulty, and contributors. The title is a short text name for the goal. The player does not edit it. The start date defaults to the snapshot's present day. Difficulty starts as scope plus two until someone changes it. Contributors default to 1. When those eight fields are filled, Open Roll lights. Open Roll locks the title with the goal. Open Roll is what lets the player roll. The owner is the character. The title is stored on the session and written onto the project at Lock & Begin. Later card effects that name other projects use this title. Those effects are not part of this plan.
- R21. The roll phase asks the player for a dice count, once, before the first roll. There are no hunger dice. A reroll uses that same count, and the player cannot add or remove dice. Each die showing 6 or higher is one success. A pair of 10s counts as four successes. Margin is successes minus difficulty. Margin zero or higher is a success. Margin below zero is a failure. The result label is Critical Win when that attempt has a pair of 10s, and Win otherwise. The label is stored even when the margin is negative. A reroll is a new attempt: new faces, the updated difficulty, and a new label and margin. The dice screen is part of this design and is built after the branch screens. Those screens consume an outcome with a label, a margin, and the dice count.
- R22. On a success, the player presses Confirm. The Storyteller then fills the project die modifier, which defaults to zero, and the stakes. Stake requirements and dropdowns match the dashboard modal and use the snapshot from R18. Result and margin are already filled. Lock & Begin lights when those fields are filled. Lock & Begin is the same step the sheet uses today to make the project active. The sheet's later Complete action, for a project that is already in progress, stays that later action. The write includes the project title from R20. The sheet has no title field today, so this write adds one on the project record. After Lock & Begin the library row remains, marked finished, until the dashboard has collected it. The dashboard then holds it in a local queue and writes it onto the character sheet the next time Tabletop Simulator is connected. Collection is what removes the row.
- R23. On a failure, the player chooses one of three. Reroll at +1 Difficulty raises the current difficulty by one, leaves scope unchanged, stacks across attempts, and starts a fresh roll with the same locked dice count. Accept Failure deletes the session and writes nothing to Tabletop Simulator. Deck of Complications starts a deck inside this same session with the failed margin preloaded.
- R24. When that deck ends, a margin of zero or more shows Confirm, and Confirm follows R22. The result label stays the label from the launch attempt that entered the deck. A margin still below zero shows only Accept Failure, and the player presses it. The deck does not award or remove a Critical Win.
- R25. This player-goal flow is the only project flow. Phase 1 does not build it. Phase 2 builds it whole. There is no intermediate flow where the Storyteller types the goal, and no third phase that adds the library later. The library in R8 is the library.

### Actors

- A1. Player — the signed-in character.
- A2. Watcher — a signed-in character looking at someone else's deck.
- A3. Storyteller — fills the project from the Dashboard, confirms a deck, and presses Lock & Begin. The Storyteller does this on the companion form, opened from the Dashboard.
- A4. Player Companion — the public phone site.
- A5. Storyteller Dashboard — the local app at `http://127.0.0.1:8788`. It opens companion sessions, stores the last stats snapshot, and holds the project queue. It does not host the project form.
- A6. Tabletop Simulator — receives an applied deck total, and a project after the dashboard's queue is written. It is the source of live map pins and of the stats in R18. It may be closed during a launch.

### Key Flows

- F1. Character entry
  - **Trigger:** A player opens the companion.
  - **Actors:** A1, A4
  - **Steps:** A valid `user` key, or a remembered key, skips the dropdown. Otherwise the player picks a character. The map opens. The token is visible.
  - **Covered by:** R2, R3, R7, R8

- F2. Start a deck from the Dashboard
  - **Trigger:** The storyteller sends a roll that already has a result and a margin.
  - **Actors:** A3, A5, A4, A1
  - **Steps:** The companion opens a deck session for that character with the margin preloaded. The phone cannot do this by itself. The owner's library then includes that session.
  - **Covered by:** R5, R6, R8, R16

- F3. Finish a deck while the dashboard is open
  - **Trigger:** The storyteller confirms the end of a table-roll deck.
  - **Actors:** A3, A5, A4, A6
  - **Steps:** The companion tells the dashboard's open connection that the game has finished. The dashboard offers the apply step. Apply sends the total into Tabletop Simulator and clears that session.
  - **Covered by:** R6, R10, R12, R13

- F4. Finish a deck while the dashboard is closed
  - **Trigger:** A table-roll deck ends, and the dashboard is not running.
  - **Actors:** A5, A4, A6
  - **Steps:** The companion keeps the finished game. The next time the dashboard starts, it loads that game and offers the apply step.
  - **Covered by:** R4, R11, R13

- F5. Library
  - **Trigger:** The player taps the map token.
  - **Actors:** A1, A2, A4
  - **Steps:** The library opens with the rows in R8. Choosing a row opens that session. From a deck screen, the column in R9 switches among the others.
  - **Covered by:** R8, R9

- F6. New project
  - **Trigger:** The player presses New Project and submits a goal.
  - **Actors:** A1, A3, A5, A4
  - **Steps:** The session appears in the library under the goal. The player can still edit the goal. The token does not flash. The Storyteller opens the companion form from the Dashboard, fills R20, including the title, and presses Open Roll. The library row then shows the title. The goal and the title lock. The token flashes because the player can roll.
  - **Covered by:** R17, R18, R19, R20, R8

- F7. Launch roll succeeds
  - **Trigger:** The player rolls, and the margin is zero or higher.
  - **Actors:** A1, A3, A4, A5, A6
  - **Steps:** The player presses Confirm. The Storyteller fills the project die modifier and the stakes, then presses Lock & Begin. The row stays until the dashboard collects it. The dashboard writes it the next time Tabletop Simulator is connected.
  - **Covered by:** R21, R22

- F8. Launch roll fails
  - **Trigger:** The launch margin is below zero, including a Critical Win whose margin is below zero.
  - **Actors:** A1, A4
  - **Steps:** The player chooses Reroll at +1 Difficulty, Accept Failure, or Deck of Complications. A reroll keeps the dice count locked. A deck that ends at zero or above asks for Confirm, then follows F7. The result label stays the launch attempt's label. A deck that ends still below zero offers only Accept Failure.
  - **Covered by:** R21, R23, R24

### Acceptance Examples

- AE1. Address login
  - **Covers:** R2, R7, R8
  - **Given:** The phone has no remembered character.
  - **When:** The player opens `?session=tts-tr&user=aishe`.
  - **Then:** The map opens as Aishe, pins for `tts-tr` load, and the token is visible.

- AE2. Two of Aishe's games
  - **Covers:** R5, R8
  - **Given:** Aishe has two open deck games.
  - **When:** Aishe taps the token.
  - **Then:** The library lists those two games, and neither game was replaced.

- AE3. One other game
  - **Covers:** R8
  - **Given:** Rashid has no session of his own, and only Lord Lucien's deck is in progress.
  - **When:** Rashid taps the token and chooses that row.
  - **Then:** Lord Lucien's game opens, and Rashid is a watcher.

- AE4. Several other games
  - **Covers:** R8, R9
  - **Given:** Rashid has no session of his own, and Aishe and Lord Lucien both have decks in progress.
  - **When:** Rashid opens the library, then switches from the column.
  - **Then:** The library offers those two games, and the column on the deck screen switches between them.

- AE5. Later night
  - **Covers:** R4, R11
  - **Given:** Aishe's deck was left unfinished, and the dashboard was closed overnight.
  - **When:** Aishe opens the companion the next day, and the storyteller later opens the dashboard.
  - **Then:** Aishe's game is still in the library. The dashboard does not treat it as finished until it has actually ended.

- AE6. A second deck is kept
  - **Covers:** R5, R16
  - **Given:** Aishe already has an open deck.
  - **When:** The storyteller sends another roll for Aishe that already has a result and a margin.
  - **Then:** Both decks stay in the library, and the new one starts with that margin.

- AE7. Watcher cannot play
  - **Covers:** R6
  - **Given:** Rashid is watching Aishe's in-progress deck.
  - **When:** Rashid tries to flip or stop.
  - **Then:** The game does not change.

- AE8. Finish reaches the table
  - **Covers:** R12, R13
  - **Given:** The dashboard is open and one of Aishe's table-roll decks has not ended.
  - **When:** The storyteller confirms the end.
  - **Then:** The apply step appears without using Check for finished games. After apply, that deck is gone from the library. Her other sessions stay.

- AE9. Nothing to play
  - **Covers:** R8, R16
  - **Given:** No deck is open, and Aishe has no project.
  - **When:** Aishe opens the map.
  - **Then:** The token is visible and does not flash. The library has no sessions. The phone offers no way to start a deck.

- AE10. Goal, then wait
  - **Covers:** R17, R20, R8
  - **Given:** Aishe has submitted a goal, and the Storyteller has not pressed Open Roll.
  - **When:** Aishe opens the library.
  - **Then:** The project is listed under her goal. The token does not flash. She can still edit the goal. She cannot roll.

- AE11. Open Roll
  - **Covers:** R8, R20
  - **Given:** The Storyteller has pressed Open Roll on Aishe's project, and she also has an open deck.
  - **When:** Aishe opens the library.
  - **Then:** The library lists the launch under the title the Storyteller entered, and lists the deck. The token flashes because she can roll. She cannot edit the goal or the title.

- AE12. Reroll stacks, and the pool stays put
  - **Covers:** R21, R23
  - **Given:** A launch failed at difficulty 5 with a pool of 4 dice.
  - **When:** The player chooses Reroll at +1 Difficulty twice.
  - **Then:** The next roll is at difficulty 7, the scope is unchanged, the pool is still 4, and the player cannot add or remove dice.

- AE13. Accept Failure
  - **Covers:** R23, R19
  - **Given:** A launch has failed.
  - **When:** The player chooses Accept Failure.
  - **Then:** The session is gone from the library, and Tabletop Simulator has no new project.

- AE14. Deck repairs the margin
  - **Covers:** R23, R24, R22
  - **Given:** A launch failed, the player chose Deck of Complications, and the deck ends at a margin of zero or more.
  - **When:** The deck ends.
  - **Then:** The player is asked to press Confirm. The result label is still the label from the launch attempt. After Confirm, the Storyteller fills the last fields. Lock & Begin is what marks the project for the table.

- AE15. Deck still short
  - **Covers:** R24
  - **Given:** The deck inside a failed launch ends below zero.
  - **When:** The player looks at the choices.
  - **Then:** The only choice is Accept Failure, and the project stays until they press it.

- AE16. A critical can fail
  - **Covers:** R21, R24
  - **Given:** The launch roll has a pair of 10s and a margin below zero.
  - **When:** The player takes the deck, and the deck ends at a margin of zero or more.
  - **Then:** The stored result is Critical Win, the stored margin is the deck's margin, and the player still presses Confirm.

- AE17. The table is closed
  - **Covers:** R18, R22
  - **Given:** The Storyteller presses Lock & Begin while Tabletop Simulator is closed, and the dashboard is also closed.
  - **When:** The storyteller later opens the dashboard, and after that connects Tabletop Simulator.
  - **Then:** The library row remains until the dashboard collects it. The dashboard holds the project until the table is connected, then writes it onto the sheet. The form's skill list is whatever snapshot was saved last.

- AE18. Goal locks
  - **Covers:** R17
  - **Given:** The Storyteller has pressed Open Roll.
  - **When:** The player opens the project and tries to edit the goal.
  - **Then:** The goal does not change.

### Scope Boundaries

- Phase 1 builds the map, login, deck sessions, the always-visible token, the library for deck rows, and the dashboard bridge. It does not build New Project, the project form, or the roll screen.
- Phase 2 builds R17 through R25, on the library from Phase 1. The dice screen is the last slice inside Phase 2. Tests may feed the branch screens a finished outcome until that slice exists.
- There is no Phase 3. The player-goal flow is the project flow.
- The old folders `.dev/player-map` and `.dev/deck-of-complications` stay in the repo through Phase 1. U6 stops treating them as the published player address.
- Deck card rules, rarity, and art do not change. The launch roll does not use hunger dice, messy criticals, or bestial failures. Card effects that name another project by its title are later work. Phase 2 stores the title so that work has a name to use.
- The storyteller does not become a sixth character login. Storyteller deck controls stay on the storyteller board. The project form is a storyteller view on the companion, opened from the Dashboard.
- Map pins stay an allowlist of those same five characters.
- Debug notes stay on the local map server and stay out of the published site.
- The outline in `.dev/player-map/dev/Full-Resolution Implementation Plan.md` is the source of the project-flow wording. This plan is the one to implement.

### Sources

- Player Map app, pin API, and the five character keys: `.dev/player-map/worker/index.js`, `.dev/player-map/src/sessionPins.ts`
- Current room lifetime: `IDLE_MS` and `ENDED_MS` in `.dev/deck-of-complications/web/worker/room.ts`
- Player intents are `flip` and `stop`; confirm and adjustments are storyteller-only: `applyIntent` in that same file
- Dashboard create, read, and apply: `.dev/storyteller-dashboard/src/server/complicationsWeb.ts`, `.dev/storyteller-dashboard/src/client/scenesPanel/rolls/complicationsWebClient.ts`
- Project fields, stakes, and Lock & Begin: `.dev/storyteller-dashboard/src/client/pcSheet/ProjectEditor.tsx`, `.dev/storyteller-dashboard/src/client/pcSheet/projects.ts`
- Launch fields and the current Critical Win rule, which this plan changes so a critical keeps a margin: `setupFieldsComplete` and `computeAutoPhase` in `core/projects.ttslua`
- Chronicle present day: the dashboard clock's present day, pushed as part of the stats snapshot
- Pin publish from the dashboard: `.dev/storyteller-dashboard/src/server/playerMapPins.ts`
- Project-flow outline: `.dev/player-map/dev/Full-Resolution Implementation Plan.md`

---

## Planning Contract

### Key Technical Decisions

- KTD1. **One Worker serves the map, the pins, and the sessions.** Copy the Player Map app into `.dev/player-companion-app`, then add the deck's PartyServer worker beside the existing pin routes. The pin path stays `/api/session/:sessionCode/pins`. The map's `SESSION_PINS` binding and `PLAYER_MAP_PUSH_SECRET` stay. The deck's `HOST_SECRET` stays for create, discard, apply acknowledgement, Lock & Begin collection, and the finished-session feed.
- KTD2. **Remove the deletion alarm.** Delete the `onAlarm` path that calls `deleteAll` in the game room. Do not replace it with a longer timer. A session ends only when R13, R22, R23, or R24 says it ends.
- KTD3. **The browser claims its character. The host secret still guards the table.** Login state lives in `localStorage` and in `user` and `session`. The game socket accepts `role=player` only when the claimed key owns that room, and `role=observer` for any other signed-in key. `role=storyteller` still requires the storyteller token. Create, discard, acknowledgement, the project form, the stats push, and the finished-session feed still require `x-host-secret`. A stranger who types `user=aishe` can play Aishe's open game. They cannot create a deck from the host API or write into Tabletop Simulator. New Project is the player's own action and creates only a goal draft for the claimed character. (session-settled: user-directed — chosen over a secret player link: the table accepts that risk.)
- KTD4. **The dashboard opens the alert connection.** The companion cannot call `127.0.0.1`. The dashboard process opens a WebSocket to the companion's host channel and keeps it while the dashboard runs. When a table-roll deck ends, or Lock & Begin is pressed, the companion sends one notice down that socket: session id, character key, kind, and the payload that step needs. Connecting, and Check for finished games, both also `GET` the list so a dropped socket does not hide one. Startup uses that same GET. Collecting a project acknowledges it, which is what removes the library row.
- KTD5. **Create carries the character key from the seat, and does not collapse sessions.** `PcRoll` has `color` and `name`, not a character key. The dashboard looks up the seated character for that color and sends the key. If that seat has no character, create fails with an error on the roll. A character who already has a session gets another session.
- KTD6. **The registry is a list of sessions. The card engine stays a deck.** Each session has `id`, `charKey`, `kind` (`table-roll` or `project-launch`), `stage`, `subject`, an optional `deckRoomId`, and, for a project, the draft. The draft includes `title`, `diceCount`, `resultLabel`, and `margin`. Phase 1 writes only `kind: "table-roll"` and `stage: "complications"`. Card state stays on the deck room. The game engine does not import Project or dice types. A Project Launch that chooses the deck stores that deck on the same session, so the library shows one row. (session-settled: user-directed — many sessions per player, and the project path has to fit this list without a second model.)
- KTD7. **Two waiting places, both on the storyteller's computer side of the door.** The companion holds a locked-and-begun project until the dashboard collects it. The dashboard holds a local queue until Tabletop Simulator accepts the write. The dashboard also stores the last stats snapshot and present day, and pushes them to the companion when the table is connected. The phone never opens that queue and never talks to the table. (session-settled: user-directed — launches have to be possible between sessions, while the table is closed.)

### High-Level Design

```mermaid
flowchart TB
  phone[Player phone]
  companion[Player Companion]
  dash[Storyteller Dashboard]
  tts[Tabletop Simulator]
  phone --> companion
  dash -->|open the form, push stats, read, acknowledge| companion
  dash -->|apply a deck total, or write the project queue| tts
  tts -->|live scene pins and character stats| dash
```

The phone talks only to the companion. The dashboard talks to the companion and to Tabletop Simulator.

A Project Launch moves through `goal`, `open`, `roll`, `outcome`, then either `storyteller-finish` or `complications`. `complications` returns to `outcome`. Confirm moves a success to `storyteller-finish`. Lock & Begin moves that to `collected-pending`. The dashboard's acknowledgement removes the session. `goal` is in the library and does not flash the token. `open` means Open Roll has been pressed. From `roll` onward, the token flashes while the session is waiting on the player.

### Sequencing

Phase 1 is U1 through U6. Phase 2 is U7, then U8, then U9. Do not build Phase 2's screens during Phase 1. U3's registry is already the list in KTD6, so Phase 2 adds a `kind` rather than replacing the store. U4's library is already the page Phase 2 adds projects to.

The project flow is not split into a storyteller-typed-goal release and a later player-goal release. Phase 2 is the player-goal flow. The dice screen is last inside that phase so the branch screens can be tested with a supplied outcome. (session-settled: user-directed for the final flow. The phase split is the implementation choice that avoids building a form Phase 2 would throw away.)

### Assumptions

- The five character keys in `.dev/player-map/worker/index.js` are the full login list.
- The storyteller's computer is the only place the dashboard runs. The project queue and the stats snapshot live there, in the dashboard's own storage.
- Durable Object storage holds the open sessions. There is no numeric cap.
- The existing apply call in `.dev/storyteller-dashboard/src/server/index.ts` stays the way a deck total enters Tabletop Simulator. The project queue is a second dashboard write, not a second door from the phone.
- Messy critical and bestial failure belong to hunger rolls. The launch roll has no hunger dice, so they do not apply. Scoring is the locked rule in R21.

### Risks

- The map worker is plain JavaScript and the deck worker is a TypeScript PartyServer worker. U3 has to combine those request paths in one worker without dropping `/api/health`, the pin routes, or `/parties/game-room`.
- Copying the map tree means two data builds exist until U6. Change map geometry in the companion copy only after U1, and do not patch the same rule in both apps.
- A seat color with no character key cannot start a table-roll session. The roll UI has to say so, or the storyteller will see a blank failure.
- `computeAutoPhase` in `core/projects.ttslua` treats Critical Win as success with no margin. Phase 2 has to store a margin on a Critical Win, including one that failed and was later repaired. That is a sheet change, and it ships with the project write, not before.

---

## Implementation Units

### U1. Stand up the companion from the Player Map

- **Goal:** `.dev/player-companion-app` serves the current map, including pins and the local debug-notes server.
- **Requirements:** R1, R14
- **Files:** `.dev/player-companion-app/**` copied from `.dev/player-map/**`; root `package.json` scripts `player-companion:dev`, `player-companion:check`, `player-companion:deploy`
- **Approach:** Copy the map app. Rename the Worker service to the companion. Keep data build, Vitest, and Playwright scripts equivalent to the map's `npm run check`. Leave `.dev/player-map` in place.
- **Test scenarios:** The copied pin and geometry tests pass. A phone-sized Playwright load still opens the map.
- **Verification:** `npm --prefix .dev/player-companion-app run check`
- **Dependencies:** None

### U2. Character entry

- **Goal:** The map is reached only after a character is chosen, or named in the address.
- **Requirements:** R2, R3, R7
- **Files:** `.dev/player-companion-app/src/identity.ts`, a login view beside the map shell, `sessionPins.ts` only where the remembered `session` must still reach `sessionCodeFromUrl`
- **Approach:** Accept only the five keys. Persist `user` and `session` in `localStorage`. A valid `user` query skips the dropdown and replaces the remembered character. Offer a way back to the dropdown from the map. Do not send the character to a login server.
- **Test scenarios:** AE1. An unknown `user` value shows the dropdown. A second visit without a query uses the remembered character. Choosing a different character replaces the remembered one.
- **Verification:** `npm --prefix .dev/player-companion-app test` and the new Playwright login spec
- **Dependencies:** U1

### U3. Deck rooms with no timer

- **Goal:** The companion runs the current deck, keeps each session until apply or discard, and allows many sessions per character.
- **Requirements:** R4, R5, R6, R14, R16
- **Files:** `.dev/player-companion-app/worker/**` combining `.dev/player-map/worker/index.js` with `.dev/deck-of-complications/web/worker/**`; `.dev/player-companion-app/src/engine/**` and deck UI from `.dev/deck-of-complications/web/src`; catalog and asset scripts from `.dev/deck-of-complications/web/scripts`
- **Approach:** Move the deck engine, PartyServer room, catalog, and assets into the companion. Remove `IDLE_MS`, `ENDED_MS`, and the deleting alarm. Add the registry in KTD6. Phase 1 creates `table-roll` sessions only. Create requires `x-host-secret`, a character key, a result, and a margin, and opens the deck immediately. A second create adds a session. The phone UI does not call create. Keep player and storyteller intent rules on the deck room. Do not import `projects.ts` or add a dice roller.
- **Test scenarios:** A session left idle is still present on the next read. AE6. A player `flip` and `stop` still work. A storyteller-only intent from the player role is rejected. Ending the deck does not delete the session. The stored session has `kind: "table-roll"` and `stage: "complications"`, and the card state is on `deckRoomId`. The game engine module does not import Project types. A create request without the host secret is refused.
- **Verification:** Companion Vitest, including the moved `.dev/deck-of-complications/web/src/engine/game.test.ts` coverage
- **Dependencies:** U1

### U4. Map token and library

- **Goal:** The token is always on the map and opens a library of deck sessions. The player can get back to the map.
- **Requirements:** R8, R9, R6
- **Files:** Companion map shell, library view, deck route, `.dev/player-companion-app/worker/room.ts` observer branch
- **Approach:** Add `observer` as a third role that receives deck state and cannot send intents. The library reads the registry list. Phase 1 shows table-roll rows only: this character's decks, then other in-progress decks. The same page is what Project Launches join at the top in Phase 2. There is no New Project button in Phase 1. The token does not open a session on its own. It flashes when a deck card is waiting on this character. Leaving a session does not discard it. There is no deck-start control on the phone.
- **Test scenarios:** AE2, AE3, AE4, AE7, AE9. Reduced motion leaves an active token highlighted and still.
- **Verification:** Companion Vitest for the library order and the flash rule, plus Playwright on a phone-sized viewport for the library and the column
- **Dependencies:** U2, U3

### U5. Dashboard startup, live notice, and apply

- **Goal:** Finished table-roll decks reach the existing apply step when the dashboard starts, when a game ends while it is open, and when the storyteller presses Check for finished games.
- **Requirements:** R10, R11, R12, R13, R16
- **Files:** `.dev/storyteller-dashboard/src/server/complicationsWeb.ts`, `.dev/storyteller-dashboard/src/server/index.ts`, `.dev/storyteller-dashboard/src/client/scenesPanel/rolls/complicationsWebClient.ts`, `.dev/storyteller-dashboard/src/client/scenesPanel/rolls/RollsCell.tsx`
- **Approach:** Point create and read at the companion. Send the seated character key, the result, and the margin. On process start, open the host WebSocket and GET finished sessions. Push a finished notice into the rolls UI. Check for finished games repeats the GET. Apply stays the current `/api/complications/apply` path, then completes that session only. Another open session for the same character stays. Keep the storyteller board link for confirm and adjustments. Leave the project queue for U8. The finished-session feed should already accept a project payload without Phase 1 having one to send.
- **Test scenarios:** AE8. A finished game found at startup is offered for apply. Check for finished games finds a game that ended while the socket was down. Apply clears that session and leaves a second session in place.
- **Verification:** `npm --prefix .dev/storyteller-dashboard test` and `npm --prefix .dev/storyteller-dashboard run test:complications:browser`
- **Dependencies:** U3

### U6. Point pins and the published address at the companion

- **Goal:** Phones and the dashboard use the companion for the map, pins, and deck games.
- **Requirements:** R1, R14, R10
- **Files:** root `package.json` `player-map:*` and `complications:web:*` script targets; `.dev/storyteller-dashboard/src/server/playerMapPins.ts` only if the path changed, which KTD1 forbids; companion README for `PLAYER_MAP_ENDPOINT`, `PLAYER_MAP_SESSION_CODE`, `PLAYER_MAP_PUSH_SECRET`, `COMPLICATIONS_API_URL`, `COMPLICATIONS_HOST_SECRET`
- **Approach:** Root scripts for the published player site run the companion. Document the env vars the dashboard already uses, aimed at the companion origin. Do not delete `.dev/player-map` or `.dev/deck-of-complications`.
- **Test scenarios:** A pin snapshot posted with the push secret is readable at `/api/session/tts-tr/pins` on the companion. The dashboard pin relay test still accepts the same payload shape.
- **Verification:** Companion `npm run check`, dashboard `npm test`
- **Dependencies:** U4, U5

### U7. Project library, goal, and Open Roll

- **Goal:** A player can start a project with a goal, see it in the library, and wait while the Storyteller fills the pre-roll fields. Nothing is written to Tabletop Simulator.
- **Requirements:** R17, R18, R19, R20, R25
- **Files:** Companion library project section, goal form, storyteller project form, session registry, dashboard action that opens the companion storyteller view, stats snapshot push
- **Approach:** Add `kind: "project-launch"` on the same registry. New Project creates `stage: "goal"`. The player can edit the goal until Open Roll. The Storyteller's form has the eight R20 fields, including the title. The library row shows the goal until a title is saved, then shows the title. Open Roll sets `stage: "open"` and locks the goal and the title. Stats and present day ride a dashboard push, the same direction as pins. The dashboard stores the last snapshot locally so a later launch can use it while the table is closed. Project rows sit above deck rows. A goal-stage row does not flash the token.
- **Test scenarios:** AE10, AE11, AE18. A saved goal is still there the next day. Lock & Begin is not available yet, and Tabletop Simulator has no new project. An empty snapshot leaves the skill list empty.
- **Verification:** Companion Vitest for the stage change, plus a Playwright pass on New Project and the library
- **Dependencies:** U3, U4, U5

### U8. Success, failure, and the deck inside a launch

- **Goal:** A recorded roll outcome drives Confirm, the three failure choices, the Storyteller's finish step, and the queue into Tabletop Simulator.
- **Requirements:** R21, R22, R23, R24
- **Files:** Companion outcome screens, deck stage on the project session, dashboard project queue, sheet write when Tabletop Simulator connects
- **Approach:** Accept an outcome with `resultLabel`, `margin`, and `diceCount` before the dice screen exists. Tests supply that outcome. A negative margin on a Critical Win uses the failure choices. Reroll updates difficulty, keeps `diceCount`, and returns to `roll`. Accept Failure deletes the session. Deck of Complications sets `deckRoomId` on this session and moves to `complications`. When that deck ends, show Confirm or only Accept Failure. Do not advance either path on its own. Lock & Begin sets `collected-pending` and keeps the library row. The dashboard's acknowledgement deletes the session and appends the local queue. When Tabletop Simulator connects, the dashboard writes the queue and clears each item that the table accepted. The sheet write stores the project title, and the margin for a Critical Win.
- **Test scenarios:** AE12, AE13, AE14, AE15, AE16, AE17. A Win with Confirm reaches Lock & Begin. A Critical Win with a negative margin does not.
- **Verification:** Companion Vitest for the branch table, and a dashboard test that the queue survives a closed table and writes once the table is connected
- **Dependencies:** U7

### U9. Launch roll dice

- **Goal:** The roll phase produces the R21 outcome from a roll the player makes on the phone.
- **Requirements:** R21
- **Files:** Companion roll screen
- **Approach:** Build the dice screen after U8. The first visit lets the player set `diceCount`. There are no hunger dice. The roll scores 6 and higher as one success, and a pair of 10s as four. A reroll shows that count and does not let them change it. The screen replaces the test-supplied outcome. It does not change the branch screens.
- **Test scenarios:** A produced Win, a Critical Win with margin zero or higher, and a Critical Win with margin below zero each enter the U8 branch that outcome already has. A reroll keeps the count.
- **Verification:** Companion Vitest for the outcome mapping, plus one Playwright roll on a phone-sized viewport
- **Dependencies:** U8

---

## Verification Contract

| Check | Command | Proves |
| --- | --- | --- |
| Companion unit, type, and browser | `npm --prefix .dev/player-companion-app run check` | R2, R4, R5, R8, R9, R14, and the phase's new cases |
| Dashboard unit | `npm --prefix .dev/storyteller-dashboard test` | R11, R12, R13, R22 |
| Dashboard deck browser | `npm --prefix .dev/storyteller-dashboard run test:complications:browser` | F2, F3 |

Run the companion check from U1 onward. Run the dashboard commands once U5 has changed those files. Phase 2 adds its cases to the same commands. It does not add a second test runner.

## Definition of Done

Phase 1 is done when:

- A phone can enter as `aishe` from the address, see the map, and return to an unfinished deck on a later day.
- The token is on the map even when the library is empty. Aishe's two open decks are both listed, and sending another roll does not erase the first.
- A watcher picks a deck from the library and cannot flip. One other game does not skip the library.
- With the dashboard open, confirming the end offers apply without a manual check. Apply removes that deck and leaves her other sessions. Check for finished games still loads a missed result.
- With the dashboard closed, the finished deck is still offered the next time the dashboard starts.
- Map pins for `session=tts-tr` still appear. The published map facts are unchanged.
- The playmat and the map chrome are the current ones, carried over.
- The phone cannot start a deck. The registry is a list of sessions. The card engine has no Project or dice imports. No project form, New Project button, or roll screen was added.

Phase 2 is done when:

- Aishe can start a project from a goal, see that goal in the library, and edit the goal until Open Roll. The token does not flash while she is waiting.
- Open Roll uses the eight Storyteller fields, including the title. After that, the library row shows the title. The dice screen produces Win and Critical Win, including a critical whose margin is below zero.
- A reroll raises difficulty by one, keeps the same dice count, and does not let her change that count.
- Confirm, the three failure choices, and the deck's Confirm or Accept Failure button all behave as in AE12 through AE16.
- Lock & Begin leaves the row until the dashboard collects it. If the table is closed, the project is on the sheet the next time the table is connected, and it is not written before that.
- The sheet stores the project title, and a margin on a Critical Win.
