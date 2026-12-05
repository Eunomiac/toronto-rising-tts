# Player Companion debug pin resolution plan

Resolve the 16 open pins numbered 35 through 50. The Project Dashboard and debug-widget changes can proceed independently. On the deck, settle how a card press is interpreted and how a finished game returns to Projects before wiring the revised CCLib helpers into those flows.

Reproduce the project pins in the Stake, Draft, and Ready to Launch modals. Reproduce the deck pins with a local game that has several queued effects and at least one face-up card with an overlay. Start with the desktop layouts where the pins were placed, then check phone portrait and landscape. Use local fixtures for game links and project records. [Debug notes guide](../agent/Debug%20Notes.md)

## 1. Project Dashboard forms and stakes

| Pin | Change | Acceptance check |
| --- | --- | --- |
| 35 | Split the Stake meter row into separate `__min-label`, `__min-value`, `__committed-label`, and `__committed-value` spans. Keep the values bound to the required and committed totals. | Both numbers update correctly when a stake changes. Each label stays with its value on a narrow screen. |
| 36 | In Stake, identify an Advantage by source, name, and focus. Disable already-added choices and guard the add handler, including rows with zero committed dots. Enforce the same rule in the Stake update endpoint across owner, contributor, and Storyteller paths. Preserve existing quantities when an older record contains duplicates and allow players to clear or remove those rows. | Personal and coterie Advantages with the same name can each be added. Distinct focuses can each be added. Repeated selection and a duplicate update sent directly to the endpoint cannot add a second copy. Removing a row re-enables its option. |
| 37 | Set the goal paragraph's bottom margin to zero in Ready to Launch. Scope the change to that modal because Stake uses the same goal class. | Ready loses the extra gap below the goal. The Stake layout keeps its own spacing. |
| 38 | Style scrollbars on the companion's scrollable text-entry controls, starting with the Draft textareas. Use a thin black track, a bright gold thumb, and hide scrollbar buttons where the browser exposes them. | Long Draft text can still be scrolled with a mouse, keyboard, and touch. Page and modal scrollbars keep their existing treatment. |
| 39 | Give the Draft Goal label and input a brighter gold treatment than optional fields. Keep the existing empty-goal validation and focus feedback. | Goal reads as required in both empty and filled states, and the existing submission rules still apply. |
| 40 | Place the conditional contributor warning in the Contributors heading row. Use Bebas Neue and align it to the right, with room to wrap on narrow screens. | The warning appears beside the heading while a contributor owes a stake and disappears when everyone has staked. |
| 41 | Add a preview to each stake row's `×` for hover and keyboard focus. Fade filled dots for a nonzero row. Strike through an empty row in red. Keep the existing click behavior that clears the quantity first and removes an empty row. | Moving away clears the preview without saving. Both click actions still work on touch. |
| 42 | Use the Ready to Launch Rewards heading's centered label and gold rules for the Stake heading. | The rules balance on both sides of the title at desktop and phone widths. |

Start with the existing Stake editor, Advantage options, and Project Dashboard styles. Use the same identity rules in the UI and at the shared Stake write boundary. Check that a rejected save restores the displayed rows to the saved state. [Project Dashboard](../src/ProjectDashboard.tsx) · [Project styles](../src/styles/_project-dashboard.scss) · [Project endpoint](../worker/companion.ts) · [Project draft normalization](../worker/sessions.ts)

## 2. Debug controls and queue panel

| Pin | Change | Acceptance check |
| --- | --- | --- |
| 43 | At rest, use opacity `0.15`, scale `0.5`, a top-left origin, and the requested half-second transition on the debug controls. Restore full size and opacity for hover, keyboard focus, and an open control panel. Keep a usable touch target. | The controls are easy to reveal across the map, Projects, and Deck. Add-note mode and existing pins still work. |
| 44 | Clear the queue's top offset and dock it near the lower left at `bottom: 5%`. Collapse it to a `0.5rem` rail with a `5px` white left border, and expand it to `18rem` on hover with the requested half-second motion. Apply Bebas Neue and line height `1` to single-line entries. Add focus and tap access and keep the expanded panel within the viewport. | A nonempty queue opens on mouse, keyboard, and touch. Existing enhanced and negated treatments remain readable. An empty queue stays hidden. |

The debug widget and the gameplay queue have separate surfaces. Check the widget on all three screens and the queue with a real list of effects. [Debug styles](../src/debug/debug-notes.scss) · [QueuePanel](../src/deck/components/QueuePanel.tsx) · [Board styles](../src/deck/styles/_board.scss)

## 3. Card gestures, inspection, and the playmat banner

| Pin | Change | Acceptance check |
| --- | --- | --- |
| 45 | Remove card hover lift and hover-to-inspect. For a face-down card, use a press-and-hold lift that eases into the flip height. Releasing early or cancelling the gesture returns the card to rest. At the top, send one reveal request and rotate and drop from the raised position when the game room confirms the reveal. Use a face-up tap for inspection during ordinary play and for choosing a card during a selection prompt. | Short presses, cancelled gestures, and extra clicks leave the card unrevealed. A completed hold flips one card. Mouse, touch, and keyboard each have a usable path. Selection prompts accept an eligible tap without starting a flip or opening the inspection view. |
| 46 | Replace the inspection zoom's single-image clone with the rendered face and its revalue and negate layers. Zoom them together and animate the negate layer to about `0.5` opacity while enlarged. | With both overlays present, their alignment follows the card into and out of zoom, and the negated ability is readable. |
| 47 | Add a `.playmat-banner` immediately after `.table-stage` inside `.playmat-wrap`, with a stable ID. Center it at `top: 10%` and `z-index: 20`, with the pin's 20px depth offset, `3rem` Penumbra Flare, gold-to-white neon, and a blurred rounded backing with a 90% black fill. Keep card gestures accessible beneath it. | Test long and short text on the rocking board in both phone orientations and at desktop width. The banner stays readable during spotlights and its backing fades into the board. |

Use one action at a time per card. A hold owns the lift through the reveal response, with a return-to-rest path for a rejected reveal or a room change. The game room supplies the revealed art. The banner's mount and animation lifecycle become the basis for `SetBanner`, `ShowBanner`, and `HideBanner`. `PromptSelectCard` uses the same card activation path with a set of eligible slots and a cancellable wait. Clear temporary selection locks, spotlights, and banners when that wait ends. [Board](../src/deck/components/Board.tsx) · [CardSlot](../src/deck/components/CardSlot.tsx) · [Card motion](../src/deck/motion/index.ts) · [CCLib](../src/deck/CCLib.jsx)

## 4. End Game and return to Projects

| Pin | Change | Acceptance check |
| --- | --- | --- |
| 49 | Rename **Stop** to **End Game** and apply the pin's centered Penumbra Flare treatment. A click or keyboard activation starts the fill and sends one end request when the fill completes. Disable activation while the action is locked or the request is in progress. Route the existing Space shortcut through the same check. | Click, tap, and keyboard produce one request. Locked, active-fill, and sealed states block another request. |
| 48 | On a sealed player game, keep the board mounted and open a results dialog with the final margin and the full queued effect list, including entries that were hidden in the compact queue. Use the public effect text and status to label those entries. **View Board** dismisses the dialog and shows **Continue**, which brings it back. **Confirm** runs the one-second fade to black and returns to the Project Dashboard with an explicit result-opening intent. Use the recorded launch roll and the room's final result in the Project roll results presentation. | Cover a manually ended and automatically ended deck, **View Board** → **Continue** → **Confirm**, and project results leading to Stake, Ongoing, or Failure. Repeated clicks and reconnection produce one handoff. Watchers can remain on the sealed board. |
| 50 | Route the close button on an unfinished deck to the Project Dashboard without result-opening intent or a `focus` parameter that opens a modal. Keep the session available to resume. Preserve existing Project deep links that deliberately open a project. | Closing an unfinished game returns to the dashboard with no open modal. Opening the same game again resumes it. An explicit completed-game confirmation still opens the roll results. |

The current deck routes away as soon as it receives `ended`, and the dashboard interprets `focus` by opening a stage modal. Separate the room's seal from the player's acknowledgement of the results. Keep the existing room-to-registry completion so the dashboard sees the settled result before opening it. For decks launched outside a Project, use the same deck summary and return to the dashboard without a Project roll result. [Deck screen](../src/deck/DeckScreen.tsx) · [GameView](../src/deck/components/GameView.tsx) · [Floating HUD](../src/deck/components/FloatingHud.tsx) · [Project Dashboard](../src/ProjectDashboard.tsx) · [Game room](../worker/room.ts) · [Registry](../worker/registry.ts)

## CCLib decisions to review

- Treat an ordinary face-up tap as inspection and an eligible tap during `PromptSelectCard` as selection. Return a slot number or `null`, consistent with `SelectRandomCard`. The first implementation can use the same main-board slots 1–10. Confirm whether temporary slots and explicitly supplied face-down cards should also be eligible.
- Let CCLib hold temporary input locks while it animates or waits for a choice. Enforce actual game-rule locks in the game room. Release only the locks a helper acquired, even when its animation is interrupted. `EndGame` controls the unsealed button and its Space shortcut. **Continue** and **Confirm** belong to the sealed results flow.
- Share lock and cleanup handling between `SelectRandomCard` and `PromptSelectCard`. The random sequence pulses the winner before clearing the lights. The prompt sequence uses the mounted playmat banner and waits for an eligible activation.
- Treat **End Game** click-to-fill as one activation that starts the fill, and **Confirm** as acknowledgement of a result the room has already sealed. Review those assumptions together with pins 48 and 49.
- Keep the general `Defer` and `Undefer` queue as a game-room change. Decide whether the tenth-card auto-end waits for queued deferred effects before applying that helper to live game rules.

## Verification and pin cleanup

1. Run `npm run typecheck`, `npm run test`, and the companion production build, including its debug-notes exclusion check.
2. Exercise the project changes through the current launch fixtures and add focused coverage for duplicate stake updates and the two deck return paths. Check the ready, draft, and stake surfaces in Playwright.
3. Exercise a real local companion room with a synthetic deck. Cover pointer cancellation, the confirmed flip, inspection overlays, selection locks, and the completed-game handoff. Check desktop, phone portrait and landscape, keyboard activation, and reduced motion. Verify that the deck makes one reveal or end request per completed action.
4. Use `npm run test:debug-notes:browser` for the debug widget and pin behavior. That suite uses its own notes file. Inspect browser exceptions and verify each pin's acceptance check before clearing that pin. [Project browser tests](../tests/project-launch.spec.ts) · [Debug notes browser tests](../tests/debug-notes.spec.ts) · [Debug notes test configuration](../playwright.debug.config.ts)
