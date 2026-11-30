# Deck of Complications Game Fixes & Enhancements

## Bugs

- [ ] When a card is discarded by the Storyteller, it must be immediately replaced by a new card from the deck. Under no circumstances should one of the ten primary slots be without a card.
- [ ] On load, cards occasionally are not fully dealt or appear invisible, likely because their GSAP animations are being interrupted or otherwise interfered with. Using `fromTo` animations should be favored in these sensitive cases, and checks should be made to ensure there is no conflicting CSS (as GSAP guidelines warn against combining GSAP with direct CSS manipulation -- if an element is being animated by GSAP, its attributes should not be changed by anything other than GSAP animations and GSAP `set` commands.)

## Temporary Slots

Certain card effects require that a player flip a certain number of cards as part of the card's effect. If such a card is among the last cards flipped, there may not be enough face-down cards remaining to satisfy the effect. In such a case, enough cards to satisfy the effect must be dealt to four temporary slots that 'float' just off the left and right edges of the board. They should bob slightly in the air, and the camera should zoom out just enough to ensure all cards remain in view.

## Card Randomization Effect

When the Storyteller triggers a random card selection, the "lights" over the Deck of Complications board should dim, and all eligible cards should be lit as if under a spotlight.

In a series of accelerated staggered animations, one card after another should be elimiated by having their spotlight effect flicker and die, like an electric lightbulb, until only one remains.

Then, the spotlight over the one remaining card should brighten, keeping it clearly indicated, while a duplicate spotlight expands from the same area to illuminate the rest of the board.
