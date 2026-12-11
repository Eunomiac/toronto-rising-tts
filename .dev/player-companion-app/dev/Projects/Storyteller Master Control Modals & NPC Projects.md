# Storyteller Master Control Modals
The Storyteller requires more control over Projects at all phases of their life cycle. To facilitate this, two distinct pathways will be created to enable full Storyteller control over Project data:

1. **Storyteller Admin Modal:** This modal is a fully-styled UI modal similar to the other Project modals, albeit with more input fields and options for control.
2. **Storyteller Data Editor Modal:** When the Storyteller clicks the "Open Data Editor" button in the Storyteller Admin Modal (see below), the Project Data Editor replaces the Storyteller Admin Modal. The Project Data Editor serves as an administrative master control of all Project values, allowing the Storyteller to view and modify any of the Project's data.

## Storyteller Admin Modal
The Storyteller Admin Modal will serve two purposes: It will allow the Storyteller to modify any values of a PC Project at any point in its life cycle, _and_ it will be the modal the Storyteller uses to create NPC Projects on the fly, with all necessary values to create an 'ongoing' or 'completed'-phase NPC Project for the players to then interact with (see the "NPC Projects" section below for more details on this).

### Storyteller Admin Modal: PC Projects
Please review the `.dev\player-companion-app\dev\Projects\Storyteller Admin Modal - Player Project.png` image for a mock-up of how the modal should appear whenever the Storyteller clicks on a Player Project. Each section is described below:

* **Header** -- Contains the Project Title and Goal, both as fully-editable text fields. It also contains the "X-to-Close" button, as well as the owner subheader.
  - **Owner Subheader** -- For PC Projects, the owner subheader should be displayed in small font directly beneath the Project Title UNLESS the user viewing the Project modal is the PC owner of the Project (in which case it should be omitted).
* **Duration Row** -- Unchanged, though for the Storyteller Admin Modal, all values (except the End Date and Project Die) should be directly editable.
* **Launch Row** -- Unchanged, except as above, all values should remain editable by the Storyteller regardless of where the Project is in its life cycle.
* **Result & Margin** -- Once the Project Launch roll has been resolved, the results should be populated into the Result dropdown (Win/Critical Win/Failure/Total Failure) and Margin (which can be positive or negative). In both cases, the Storyteller should be able to change these values freely.
* **Contributors Row** -- Standard Storyteller controls for adding "locked-in" contributors (i.e. those who are required to spend at least one dot, represented by a red circle). The Project owner should be colored red (i.e. locked in) automatically. When the Storyteller unfocuses the "Other Contributors" text field, entries should be parsed immediately, cleared from the "Other Contributors" field, and transferred to the "Contributors" section beneath the Stake, as a locked-in contributor with a one-dot stake requirement.
* **Rewards** -- Identical to the standard Rewards field in the Storyteller "Submitted Project" modal, and completely editable.
* **Required & Committed Stake** -- Derived as usual; not editable.
* **Project Owner Stake Section** -- Immediately beneath the "Required"/"Committed" stake header. Behaves like the standard Stake section for a Player owner viewing their own Project.
* **Contributors Section** -- This section contains several parts:
  a. All PC Contributors should first appear with a "required" field, where the Storyteller can modify required _additional_ stake, above the "Required" amount. This should behave exactly like the "In a Bind" or "In the Red" Complication Card effects. The PC Owner should default to zero required stake, while locked-in contributors should default to 1 required stake. If the PC Owner's required stake is zero, they should not appear in the Contributors list when viewed by players. If a NON-PC Owner is added as a contributor and their required stake is set to zero, they should be treated like a non-locked in contributor (i.e. the Project should appear on their dashboard, giving them the option of staking dots, but none are required).
  b. Then, the standard controls for adding NPC stakes to a PC Project should appear beneath.
* **Deck of Complications Effects Queue** -- If a Deck of Complications game was played, a list of all queued effects should appear here, with an "X" to the left of each one allowing the Storyteller to cancel or remove queued effects.
* **Buttons**
  1. **`X`-to-Close**: In the same place and with the same appearance as in every modal. As in every modal, no data loss occurs when closing the modal via this button: The modal should be restored to the same state when it is reopened.
  2. **Save**: Identical to "X-to-Close", in that it saves the current state of the modal so it can be restored when reopened.
  3. **Open Data Editor**: Clicking this button switches the modal to the Storyteller Data Editor Modal, described in the section below.
  4. **Revert**: When the Storyteller Admin Modal is opened, a snapshot of the Project at that moment should be saved as a backup. The "Revert" button is a hold-to-fill/confirm button that, when triggered, reverts all changed data to how the Project was when the Storyteller first opened the modal, undoing all changes.
  5. **Step Back**: Another hold-to-fill/confirm button that, when triggered, moves the Project _backwards_ a step in its life cycle -- to the previous project phase.
  6. **Delete**: A hold-to-fill/confirm red button that, when triggered, deletes the Project.

### Storyteller Data Editor Modal
When opened via the "Open Data Editor" button in the Storyteller Admin Modal, the Storyteller Data Editor Modal displays a a single large, scrollable, editable text field populated with the project's complete data in JSON format. A compact (i.e. narrow) monospace font should be used, colored `#DDDDDD` against a `#141414` fill.

- The Storyteller should be able to edit any values within that JSON data.
- When the Storyteller blurs/unfocuses the element, a validation check is immediately run:
  - A diff is run against the previous JSON data and the new JSON data.
  - If there have been no changes, immediately stop further validation.
  - If validation of the JSON code itself fails, all text in the modal should change to red (`#FF3E48`) and the JSON error should be printed to an error display panel underneath.
  - If the JSON is valid, but validation of the _changed values in the diff_ fails, all text in the modal should change to orange (`#FFAE3E`) and the validation issue should be displayed in the error display panel.
  - If the JSON is valid and the edited Project data is valid, but derived or related values to the edited values are now incorrect (e.g. edited `incrementNum` value is okay -> `endDate` will now be incorrect), all text in the modal should change to pale blue (`#3E85FF`) IF the derived/related values can be corrected automatically through a sync operation (see "Buttons" below), or yellow (`#FFEC3E`) if related values are now incorrect and must be changed manually. In the latter case, a clear list of the values that must be changed manually should be presented in the error display panel.
  - Otherwise, all text in the modal should change to a pale green (`#79F3B8`) indicating that there are changes that have not been applied.

* **Buttons:**
  1. **`X`-to-Close**: In the same place and with the same appearance as in every modal. As in every modal, no data loss occurs when closing the modal via this button: Unapplied changes in the JSON editor should be preserved and restored when the modal is opened again.
  2. **Sync**: Disabled unless the JSON data is in its "pale blue"/"can and must run a sync" state. Clicking this button treats those values that were edited as gospel, and updates any other values that are now inconsistent but can be dynamically re-derived (things like required stake, end date, etc.)
  3. **Apply**: Disabled unless the JSON data is in its "pale green"/"ready to apply" state. Clicking this locks in the new JSON data and applies it to the project, returning the data editor to its `#DDDDDD` base state.
  4. **Revert**: A hold-to-fill-to-confirm button that, when triggered, resets the editor to the original project data (and restores it to its base `#DDDDDD` state).
  5. **Return**: A gold simple click button that is disabled unless the JSON data is in its `#DDDDDD` base state. When clicked, it transitions the modal back to the Storyteller Admin Modal.

# NPC Projects
The current system has implemented the majority of PC Project mechanics, but has not contemplated NPC Projects.

The NPC Project creation system is intended to give the Storyteller maximum control in defining how an NPC Project will be presented to the players. NPC Projects only become player-relevant when they have been successfully Launched. As such, the NPC Project creation modal will allow the Storyteller to define all necessary data to represent a Project with a completed Launch roll.
- If the required stake has been met, including by all PC and NPC contributors, then the Project will be created in either the "ongoing" or "completed" phase, depending on the end date and the date on the present-day in-game clock.
- If the required stake has NOT been met, the Project will be created in the assign stake phase -- but it will only appear in the Dashboards of contributing PCs if the Visibility settings allow it (see below for more on Visibility)

NPC Projects are created by the Storyteller on their Dashboard via a new "New NPC Project" button. This button brings up the Storyteller Admin Modal, described above, but with several changes specific to configuring NPC Projects.

### Storyteller Admin Modal: NPC Projects
Please review the `.dev\player-companion-app\dev\Projects\Storyteller Admin Modal - NPC Project.png` image for a mock-up of how the modal should appear whenever the Storyteller (A) creates _OR_ (B) opens an already-existing NPC Project. Much of the content is identical to the modal for PC Projects, with changes described below:

* **Owner Field** -- To the left of the (editable) Project Title field, an input field should be presented for the Storyteller to enter in the NPC owner of the Project. This value can be the key of an NPC in the NPC catalog (e.g. `myleneHamelin`), or it can be a simple string that will be used as the display name for the Project owner (basically, if the value entered into this field does not match the key of a catalogued NPC, then it should be used as-entered as the display name of the NPC Project owner).
* **Launch Row** -- Instead of dropdowns populated with a PC's Skills and Advantages, an NPC Launch Roll is entirely customizable with text fields to enter both the display names of the Skill and the Advantage, and a corresponding number input field to enter the value.
* **Result Row** -- NPCs will never roll to Launch projects. The Storyteller will configure the results here, with a dropdown and margin entry field that function exactly as they do for a PC Project. Required Stake should be calculated as normal.
* **PC Contributor Row** -- As with the PC Project modal, any PC selected here should appear in the Contributors section with a default required stake of 1. If this value is reduced to zero, they should be treated as 'voluntary' contributors without a required stake, as described above in the Player Project version of this modal.
* **Project Owner Stake Section** -- These are the stakes committed by the NPC Project Owner ("`myleneHamelin`" in the mockup image). Stakes are entered by filling in two fields: The display string for the stake, and the number of dots committed. Once both of these values are filled in and the input fields are unfocused, the entry should immediately be added to the list, and the entry fields should be cleared in preparation for adding another row of committed stakes.
* **Contributors Section** -- Identical behavior to the Player Project version of this modal.
* **Visibility Section** -- Beneath the "Rewards" entry field, in place of the Effect Queue, is a row of dropdowns with which the Storyteller can configure how visible this NPC Project is to the other players, on a per-player basis (i.e. one dropdown per player). When created, an NPC Project should default to "HIDDEN" for all players. More details on the three visibility modes is described below.
* **Buttons** -- Identical in every way to the buttons on the PC Project version of the modal, with one exception: An NPC Project can never be in a life cycle phase earlier than "stake". Put another way, all NPC Projects must have a Result and a Margin before they can be created, and they cannot be stepped back to a point before the Launch roll results were assigned.

### NPC Project Visibility
For each PC, an NPC Project will be in one of three states, set by the dropdowns beneath each PC's name in the "Visibility" section of the NPC Project modal:

- `"HIDDEN"`: Project does not appear on that player's Dashboard.
- `"PARTIAL"`: The Project appears on the player dashboard, but does NOT reveal the following information:
  - each stake entry beyond the first, EXCEPT stake required of the user viewing the Project (i.e. if they're a Contributor, and have PARTIAL visibility, they can see how much Stake they are required to commit, and they will be able to commit that stake as normal)
  - the dot value of the one stake entry shown
  - the start date
  - the end date
  - the value of the Project die
  - the launch roll dice pool
  - the launch roll result
- `"VISIBLE"`: The Project appears, and all information is revealed except the launch roll dice pool.