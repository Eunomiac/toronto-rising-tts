# Project Actions: Rushing, Advamcing, Delaying, Hijacking & Looting
Five unique actions can be taken with Projects as their target, and systems will need to be implemented for all five.

## NPC Projects
The current system has implemented the majority of PC Project mechanics, but has not contemplated NPC Projects.

The NPC Project creation system is intended to give the Storyteller maximum control in defining how an NPC Project will be presented to the players. As such, the Storyteller defines all necessary data to represent a Project in its "ongoing" or "completed" phase at the time of the Project's creation.

NPC Projects are created by the Storyteller on their Dashboard via a new "New NPC Project" button. This button brings up a modal similar to the Storyteller's "Submitted Projects" button, but without the player review fields, and with the addition of a few more fields:
- `npcOwner`: string // Either a key matching a catalogued NPC or, if a matching key is not found, the display string for the Project owner
- `rollStats`: Record // A map connecting the values entered in for the launch roll traits to numbers.
- `rollResult`: "win" | "criticalWin" // The result the NPC got on their launch roll
- `stake`: Record[] // An array of stakes, each defining the display string and the number of dots.

Once created, all NPC Projects are handled just like PC Projects immediately after a successful Launch: They move to either "ongoing" or "completed", depending on their end date and the present day clock.

### NPC Project Visibility
After creation, clicking on an NPC Project opens a Project Control modal for the Storyteller. Here they can change the projectModifierDie, make any other edits to the project's values, and set the visibility of the project.  Project visibility is set via a selection dropdown with the following values:

- `"HIDDEN"`: Project does not appear on the dashboards of any players.
- `"PARTIAL"`: The Project appears in player dashboards, and displays all details except:
  - each stake entry beyond the first
  - the dot value of the one stake entry shown
  - the start date
  - the end date
  - the value of the Project die
  - the launch roll dice pool
  - the launch roll result
- `"FULL"`: The Project appears, and all information is revealed except the launch roll dice pool.

## Project Actions Overview

* **Rushing:** The Project owner can attempt to decrement the Project die by making a Goal roll.
* **Advancing** & **Delaying:** Another character can attempt to increase or decrease the Project die.
* **Looting:** A rival can attempt to steal some of the Project's assets.
* **Hijacking:** A rival can attempt to gain control of a Project and turn its benefits to their ends.

**Rushing** a Project can only be done with PC Projects as the target. As such, it is fit for early implementation, as NPC Projects are not a prerequisite. The other four Project Actions can target either a PC Project or an NPC Project.