# Deck of Complications Game Fixes & Enhancements

## New Features & Behaviors

### Card IDs

All cards should be assigned a random alphanumeric ID code when they are flipped face-up. This is because some effects make defining cards by slot number or Complication card name ambiguous (e.g. effects that _duplicate_ existing Complication card effects, requiring registration of a duplicated card sharing the same slot to the queue). Cards should then be referenced and registered by their IDs, not their names or slot numbers.

A registration map might be helpful to quickly map card IDs to slots, names, enhancement/negation statuses, values, etc. But primary references should be by ID.

### Temporary Slots

Certain card effects require that a player flip a certain number of cards as part of the card's effect. If such a card is among the last cards flipped, there may not be enough face-down cards remaining to satisfy the effect. In such a case, enough cards to satisfy the effect must be dealt to four temporary slots that 'float' just off the left and right edges of the board. They should bob slightly in the air, and the camera should zoom out just enough to ensure all cards remain in view.

### Card Randomization Effect

When the Storyteller triggers a random card selection, the "lights" over the Deck of Complications board should dim, and all eligible cards should be lit as if under a spotlight.

In a series of accelerated staggered animations, one card after another should be elimiated by having their spotlight effect flicker and die, like an electric lightbulb, until only one remains.

Then, the spotlight over the one remaining card should brighten, keeping it clearly indicated, while a duplicate spotlight expands from the same area to illuminate the rest of the board.

### Types of Effects:  "Queued", "Queued Project" and "Instant"

When a Complication card is "resolved", its effect doesn't necessarily take place immediately. There are three broad types of Complication card effect:

* "Instant Effect" -- Reserved for Complication Cards that affect the Deck of Complications game directly, by e.g. enhancing, negating, discarding, or otherwise affecting other cards on the board, or elements of the game itself. These must apply immediately for obvious reasons.
* "Queued Effect" -- Upon resolution, these cards add their effect(s) to a queue that is only resolved once the Deck of Complications game has concluded AND all resolution data has been passed through the Storyteller Dashboard and into TTS for broadcast. During the Deck of Complications game itself, these effects only ever exist as items in a list -- and so things like enhancements, negations, duplications and other instant-application effects only operate on this list (i.e. we no longer need to worry about 'reversing' a base effect before applying an enhanced effect: We simply replace the base version of the card's queued effect with the enhanced version).
* "Queued Project Effect" -- Like Queued Effects, these also add themselves to the same queue list. But these Complications affect other PC Projects -- such as changing the increment, modifying the Project Die, or demanding additional stakes. As such, their effects are applied when the Deck of Complication game ends, but _without_ waiting for broadcast into TTS. They still add a line of text to the TTS broadcast message, but their mechanical effect on the Project they are targeting takes place entirely within the Player Companion app and its library of PC Projects.

#### Registering a Queued Effect

When a Complication Card with a queued effect resolves[1], it should register itself into the queue with the following data:

```ts
type QueuedItemStyle = "base" | "enhanced" | "negated" | "benefit" | "duplicateEffect";

interface QueuedComplicationEffect {
  id: string; // The unique card ID that added this effect.
  isProjectEffect: boolean; // 'true' for Queued Project Effects, 'false' for other Queued Effects.
  styles: QueuedItemStyle[]; // A list of classes used to apply styles to the queued effects, e.g. `["enhanced", "benefit"]`
  listDisplay: string; // The text to display for this item in the queue list, e.g. `"A Matter of Pride (Enhanced): Aggravated WP Damage"`
  broadcastMsg?: string; // The text this effect will add to the broadcast in TTS when the effects of this Deck of Complications game are ultimately applied, e.g. `"A Matter of Pride (Enhanced): Lord Lucien suffers two points of aggravated Willpower damage."`
  effectData?: Record<string, any>; // The data required by the function associated with the Complication card to apply its effect.
}
```

[1] A note on card resolution: In general, a Complication card "resolves" immediately upon being flipped over. For most Complication cards, this resolution leads to a queued effect. Complication cards that affect the Deck of Complications game directly (e.g. by enhancing another card), however, are "Instant Effects" and as such their resolution will _also_ apply their effect at the same time (i.e. when the card is flipped over). That being said, some Instant Effects _defer_ resolution of cards flipped afterwards until some event or trigger is met, at which point all deferred card resolutions that are still on the board are resolved. For example, Complication Card 38, "Options", reads: "Flip two Complications. Choose one to discard." Its Instant Effect applies a defer to the next two Complications flipped, triggers a player prompt to choose one of the flipped Complications, discards that Complication, and then releases the deferral -- which results in the remaining Complications being resolved as normal.

#### Maintaining the Queued Effect List

- When cards are enhanced (or un-enhanced), the `QueuedComplicationEffect` item in the registry should be replaced with the new version. (This shouldn't be a remove-then-push operation; the order should remain unchanged.)
- When cards are negated, their `broadcastMsg` and `effectData` values should be cleared and the `"negated"` class added to their `styles`
- When cards are discarded, they should be unregistered and cleared from queued effects.
- When cards are duplicated, the new card should be registered to the queue with its own unique id, so it can be tracked and handled separately moving forward. Duplicated _cards_ do not get the `"duplicateEffect"` class.
- When an _effect_ is duplicated (e.g. "Choose a card. Resolve its effect again"), the queued effect should be duplicated (with the _same_ card id, since later removal of this card will also remove the duplicated effect), and `"duplicateEffect"` added to its `styles`.

#### Displaying the Queued Effect List

A collapsible side panel on the left should open to reveal the list of all currently-queued effects from flipped Condition Cards.  When the Deck of Complications game ends, the queued effect list should appear in the central modal containing the display of the final game results.