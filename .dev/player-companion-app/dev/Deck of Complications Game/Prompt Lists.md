# Complication prompt lists

## Agent Routing

Read this when:
- a queued Complication asks for a button row, a dropdown, or a Storyteller choice

Source of truth:
- `[CPL] Cards` columns AA–AD on Toronto Rising Decks
- The project snapshot the Storyteller Dashboard already loads for the project editor

Verification:
- Compare a row below with the current card text in columns AA–AD before treating the list as closed

Status:
- current (2026-11-29) — Response decisions applied; companion store scope is Merger R18 / U7a

The queued lines on the Complications sheet ask for these lists. “Available” means the Storyteller Dashboard can already read it from the live project snapshot or the character sheet. A sheet tab that has not been imported does not count as available.

**Companion Phase 2 (U7a):** Everything in “What the project editor already has,” “Lists the project snapshot can fill,” “Lists on the character sheet,” plus **domain control** and **chronicle tenets** from [Prompt Lists Response.md](Prompt%20Lists%20Response.md), rides the Dashboard → companion chronicle snapshot. Named NPCs, prey classes, boons, and NPC projects are **not** companion-stored pickers (Response: typed or Storyteller-managed). See Merger R18 / R30 / U7a.

## What the project editor already has

The project popup reads one snapshot: every player and the coterie, every project, and the advantages each of them can still stake.

Each advantage row is a name, an optional focus, a label, and a count of **free dots**. Free dots are the filled dots, minus dots that are disabled, minus dots already staked on other projects. Backgrounds and merits are included. Flaws are not. For the coterie, the same list also includes Chasse, Lien, Portillon, and Haven.

Each project row has an owner, a goal, a scope, an increment, a die modifier, a derived die, a start date, an end date, and a phase (setup, pre-launch, post-launch, in progress, or complete). There is no separate title. The goal is the name the snapshot has.

The source list is the five player characters, each with a name and a seat color, plus the coterie. The other four coterie-mates are that list with the current player removed.

“Active player projects” is not its own list. It is this project list filtered by phase. In progress is the clear case. Post-launch projects are in the same snapshot if a card should see them too.

## Lists the project snapshot can fill

| What the card asks for | Where it is | Cards |
| --- | --- | --- |
| Available Advantages, one or two | Free dots on the player’s backgrounds and merits | In the Red |
| Active player projects | Every project on the snapshot, filtered by phase. The enhanced Crisis Management card picks from the same list at random | Breakthrough, Crisis Management |
| Another player’s project, chosen at random, or this project if no other exists | Same project list | At Cross Purposes |
| The other player characters, one or two | The source list, minus the current player | Heavy Lies the Crown, Under the Bus |
| Status advantages, including the highest and a tie | Status is a background, so it is on the advantage list with its dots. The highest, and a tie for highest, can be read from those dots | Guilt By Association |
| The coterie’s Chasse, Lien, Portillon, and Haven | Coterie rows on the same advantage list | Not the same thing as a Domain Control benefit. See below |

A project’s owner, goal, end date, scope, increment, and die are on the same row. Cards that announce an old end date and a new one can read the current end date here. The new end date is the result of the change, not a stored field.

## Lists on the character sheet, not in the project popup

The seat snapshot the dashboard already keeps for the character sheet has these. They are not part of the project snapshot. **Phase 2 U7a:** include these in the same Dashboard → companion chronicle push as the project snapshot fields (Merger R18).

| What the card asks for | Where it is | Cards |
| --- | --- | --- |
| The player’s Convictions | A list of strings on the seat | Immortal Clay, base |
| The player’s Disciplines, and the Powers, Rituals, and Ceremonies on each | The page 2 discipline block inside the seat’s character data | Mental Block |
| Beast and Debilitation effects already on the player | Sheet conditions on the seat (title and display type). The picker wants the ones whose style is Beast or Debilitation | Absolution |
| Touchstones | Relationships on the seat whose link is a touchstone, with a name | Collateral Damage. The note names one. Nothing in the line says how that one is chosen |
| The player’s clan, and from it the clan Compulsion | Clan is on the seat. Compulsion names, including which Compulsion belongs to which clan, are in the dashboard’s Compulsion catalog | Blood Rush, base |
| Every Compulsion, for a Storyteller to pick one | That same Compulsion catalog | Blood Rush, enhanced |

## Written down — Response decisions

Author Response: [Prompt Lists Response.md](Prompt%20Lists%20Response.md). Only **domain control** becomes stored gameState + companion snapshot data; the other two stay typed answers.

| What the card asks for | Decision | Cards |
| --- | --- | --- |
| Domain Control benefits over a district, and the tier (minor, major, full) | **Store** coterie and personal `{ district, tier, isSuspended }` in gameState; Dashboard/TTS write; companion replicates in U7a. Display via `EXPORT_LOCATIONS_DISTRICTS`. Suspended claims are not Deck-picker eligible | Prolonged Absence |
| Named NPCs, with a tier such as Ancilla or Elder | **Do not store** as a companion picker — typed when the card prompts (Response: Unnecessary) | Friction, Tangled Webs |
| Prey classes | **Do not store** as a companion picker — typed when the card prompts (Response: Unnecessary) | The Beast Despotic |

## Not found as data — Response decisions

| What the card asks for | Decision | Cards |
| --- | --- | --- |
| Minor Boons and Major Boons the player holds | **Do not store** — Favors does not need advance boon knowledge (Response: Unnecessary) | Favors |
| Chronicle Tenets, as names that can be discarded | **Store** named `chronicleTenets` map (`title` + `description`) in gameState per Response; companion replicates in U7a | Immortal Clay, enhanced |
| NPC projects, including undiscovered ones and ones a player knows about | **Do not store** — Storyteller-managed; not required to process those cards (Response: Unnecessary) | Fan the Flames, Silent Beneficiary, Loose Lips, Irresistible Opportunity, Espionage |
| Which NPC does not yet know a project | **Do not store** — same as NPC projects (Response: Unnecessary) | Loose Lips |

## Typed answers

These do not need a list. Someone types them when the result is applied.

| What is typed | Who types | Cards |
| --- | --- | --- |
| An NPC or an NPC coterie to confront | The player on the base card, the Storyteller when enhanced | Cathexis |
| A short description of the project just discovered | Storyteller | Espionage, base |
| The project’s revised rewards, after the scope changes | Storyteller. The scope number itself can be read from the project row | Pyrrhic Victory |
