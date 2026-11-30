# Full Resolution Implementation Plan

Folded into [`.dev/player-companion-app/dev/Merger of Player Map & Deck of Complications Apps.md`](../../player-companion-app/dev/Merger%20of%20Player%20Map%20%26%20Deck%20of%20Complications%20Apps.md) on 2026-11-28 (stub left here 2026-11-29). That companion plan is the one to implement. This note stays as the outline those decisions came from.

## Overview

The full Project loop shall be decoupled from TTS, allowing all aspects of the Project system to be handled independent of a live TTS session (e.g. during the midweek break between session), via a mobile-friendly web interface accessible from the already-implemented player app.

1. Players will be able to log in to their own Project Library, where they will be able to create a manage Projects from sketching preliminary ideas through proposing a Project Goal.
2. Launch rolls, advantages, teamwork and modifiers will all be managed from persistent server-side client sessions with logins.
3. Launch rolls will be resolved, transitioned into the Deck of Complications minigame (on player request), through to completion and transmission back to TTS through the Storyteller Dashboard when completed.
4. The Deck of Complications game will be as automated as possible, allowing players to resolve Project launches on their own time without having to wait for repeated Storyteller intervention.
5. Players will be able to observe ongoing Projects of other players at all stages, including as spectators to ongoing Deck of Complications minigames, from their own client sessions.
6. Players will be able to assign and change Focus points directly on the player map.

## From the Map
A single navigation token at the top right is always visible. Clicking this token brings the player into a Project Library landing page, which displays all incomplete Project Launch sessions and allows the player to select whichever one they wish to work on, bringing that player to whichever phase that session is in.

Additionally, a "New Project" button should allow the player to initiate a new Project.

## Session Phases

### 1. New Project
Upon selecting "New Project", the player is presented with a single "Goal" field, where they can write the goal they are trying to achieve. Upon submitting the Goal, the player cannot proceed until the Storyteller logs in and fills in the remaining fields required to move to the next phase, as outlined below.  The player _can_ edit their goal at any time before the Storyteller fills in those remaining fields and progresses the session to the roll itself.

#### Storyteller Action
Once the player submits a new project with a goal, the Storyteller can access that Project, and fill in the following fields:

1. Increment
2. Scope
3. Start Date (defaults to the present-day clock, which can be derived from the Storyteller Dashboard)
4. Launch Skill
5. Launch Advantage
6. Difficulty (pre-populated as Scope + 2)
7. Contributors (defaults to 1)
8. Project Title (a short name for the goal)
9. Rewards (the mechanical rewards for finishing the project)

Once all nine of the above fields are properly filled in, the "Open Roll" button should activate. Upon clicking it, the session should advance to the roll phase. Rewards is plain text. The player can read it and cannot edit it. Later Complication cards will use that text. Those cards are not part of this build.

The Project Library shows the Project Title so the player can tell projects apart. Until the title is filled in, that row shows the goal. The title is kept with the project. Later card effects that name other projects use it. Those effects are not part of this build.

### 2. Roll Phase
In the Roll Phase, the player should be able to add dice to their pool, then click 'roll' to roll those dice. A result and margin should be automatically calculated from the dice rolled and the difficulty.

* **On a Success:** The player should be presented with a "Confirm" button that, when clicked, completes the project launch, but full project completion still depends on the Storyteller filling in the rest of the fields as outlined below.
* **On a Failure:** The player should be presented with "Reroll (+1 Difficulty)", "Accept Failure", and "Deck of Complications" buttons.
  * **Reroll (+1 Difficulty)** The player is immediately returned to the start of the Roll Phase, with the dice pool automatically populated with the same number of dice, and the player able to roll again with the Difficulty increased by one.
  * **Accept Failure** The project is cancelled and removed from the player's library of projects: It is erased, all records cleared.
  * **Deck of Complications** The session proceeds automatically to a Deck of Complications game, which the player may begin playing immediately and may continue playing until control is passed to the Storyteller (per the standard card mechanics), at which point the player will have to wait until the Storyteller passes control back to them for another card selection. Once the Deck of Complications game is ended, if the adjusted margin is 0 or higher, the "On a Success" path is followed. If it is -1 or lower, the "Accept Failure" path is followed, both automatically.

#### Storyteller Action
Once a result and (positive) margin have been resolved (either from the initial roll or from a concluded Deck of Complications game), the Storyteller must fill in the remaining fields to finish the launch sequence:

1. Result (filled in automatically: Either 'win' or 'critical win', depending on the result of the initial launch roll (a "Critical Win" can still fail, and thus still lead to a Deck of Complications game, but regardless the "win" or "critical win" result depends exclusively on the results of the launch roll)
2. Margin (filled in automatically, either by the result of a successful launch roll, or the adjusted margin of a completed Deck of Complications game)
3. Project Die Modifier (if any, defaults to zero)
4. Stakes (requirements calculated as they are now on the Dashboard, with dropdowns for available stakes determined from player stats, exactly as they are now in the Dashboard)

Once all values are filled in, the "Complete" button lights up for the Storyteller, and clicking that finalizes the session, clears it from the player's library, and presents it to the Storyteller Dashboard for transmission to TTS the next time the Dashboard connects to TTS.

## Re: Storyteller Dashboard & TTS Connection

Because Projects will be launchable between sessions, TTS need not be open to initiate a launch session on the Dashboard. This will require modifying the Dashboard to store a snapshot of player stats from the last time TTS was connected, and to save a 'queue' of any completed projects, so that they can be communicated to TTS for display on the in-game character sheets the next time TTS is connected.