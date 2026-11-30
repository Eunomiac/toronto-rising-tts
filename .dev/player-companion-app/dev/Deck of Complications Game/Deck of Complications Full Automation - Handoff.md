# Deck of Complications — handoff for the Player Companion

## Agent Routing

Read this when:
- a Player Companion change needs to know what a finished deck is supposed to carry besides its total
- a card effect, a player prompt, or a Storyteller note is about to be built

Source of truth:
- Card rules: [README.md](README.md)
- How the phone, the library, and the dashboard meet: [`.dev/player-companion-app/dev/Merger of Player Map & Deck of Complications Apps.md`](../player-companion-app/dev/Merger%20of%20Player%20Map%20%26%20Deck%20of%20Complications%20Apps.md)
- The queued lines themselves: Toronto Rising Decks, `[CPL] Cards`, columns AA–AD
- Which lists those lines ask for, and where the data lives today: [Prompt Lists.md](Prompt%20Lists.md), [Prompt Lists Response.md](Prompt%20Lists%20Response.md)

Status:
- current (2026-11-29)

This note is the card-effect plan. The merger plan is the session and library plan. They meet at the finished game: the companion keeps the game, and the Storyteller Dashboard is the only door into Tabletop Simulator.

## What we planned

A failed roll can be repaired by a Deck of Complications game on the phone. The player flips cards. Each card adds its value. The player may stop. The total is added to the roll’s margin.

Two kinds of effect were written onto the sheet, starting at column X.

**Immediate** effects change the deck game while it is being played: enhance a card, negate a card, force a flip, remove a category, change a value. The author filled those. They are not rewritten from the queued columns.

**Queued** effects reach outside the game: a condition, damage, a project’s dates, a stake, and similar. They wait in a list the player can see. They are applied only after the game has ended and that result is sent toward the table.

Each queued cell is one finished sentence, in this shape:

`"<Card name>: <short label>" | <what to do when the result is applied>.`

The words before the pipe are the list label. The words after the pipe are the instruction. A separate broadcast column is the one public line the players hear. A Storyteller note belongs in the queued instruction. It does not belong in the broadcast.

A few rules settle how those lines combine:

- Enhancing a card replaces its base queued line with the enhanced line. The enhanced line describes the face that is now showing, including both effects when the enhanced text does not start with “Instead.”
- Negating a card removes its queued line. The value still counts.
- If the card always produces one line, that line is the cell. If it can produce different lines, or no line, the cell is an if-block in the same style as Absolution.
- The player gets a button row or a dropdown when the card says the player chooses. The Storyteller gets a prompt when the card says the Storyteller chooses. “At random” and “your highest” need no prompt.
- A card that changes a project’s increment or die announces the old end date and the new end date. The date change is the public line. The die or increment change stays in the instruction.
- There are always four other coterie-mates. Empty-coterie checks were removed. Empty-project and empty-advantage checks stay.
- Some choices are deliberately left until after the public line is read: who a boon is owed to, which NPC project is hijacked or looted, and the redesigned conviction or tenet. The prompt that does exist on those cards is only the part the player picks first (which boon, which conviction, which tenet).

The tokens inside those cells (`<PC>`, `<PROJECT TITLE>`, `<DROPDOWN: …>`, `<BUTTON-ROW: …>`, `<ST NOTE>`, and the rest) are placeholders. Nothing fills them yet.

[Prompt Lists.md](Prompt%20Lists.md) is the inventory of every button row, dropdown, typed field, and Storyteller-note list, and whether the dashboard can already read that list. [Prompt Lists Response.md](Prompt%20Lists%20Response.md) completes the reference, filling in all missing data required to process card mechanics automatically.

## What has been implemented

The Player Companion at `.dev/player-companion-app` is the published phone site. A player picks one of the five characters, sees the map, and opens a library of deck games. The Storyteller Dashboard creates a game from a roll that already has a result and a margin. The phone cannot start a deck on its own. A game stays until the dashboard applies it or discards it. Watchers can open someone else’s game and cannot flip or stop.

The deck engine in the companion plays the minigame. It deals ten cards, flips, stops, removes a category, pauses on cards marked `requiresPause`, conserves an enhancement, and totals the value. The Storyteller board can enhance, negate, discard, revalue, and pick at random. Those are manual controls. The engine does not read a card’s text and carry out “flip another card and enhance it” by itself.

When the Storyteller confirms the end, the companion marks that session finished and keeps the total. The dashboard hears that on its open connection, and it can also ask for the finished list. Apply sends four things into Tabletop Simulator: the room, the seat color, the roll id, and the total. The table adds that total to the roll. The companion then drops that session.

The sheet columns for queued instructions and broadcasts are filled for the cards whose design is finished. A few cards were left blank on purpose. The importer that builds `lib/complications_catalog.ttslua` does not read columns AA–AD. The companion catalog is generated from that Lua file, so the phone catalog has the name, category, rarity, value, pause flag, roll types, and art. It does not have the queued line or the broadcast.

The project editor on the dashboard already has the lists named in the first half of [Prompt Lists.md](Prompt%20Lists.md): free advantage dots, player and coterie projects, and the five characters. The character sheet already has convictions, disciplines and powers, conditions, touchstones, and clan. The Compulsion catalog already has compulsion names. Domain control and chronicle tenets are specified in [Prompt Lists Response.md](Prompt%20Lists%20Response.md); named NPCs, prey, boons, and NPC projects are not companion pickers. Merger Phase 2 **U7a** pushes that full chronicle snapshot Dashboard → companion; Phase 3 only wires prompt UI to that store. Together, these two documents plus Merger R18 are the reference for list supply.

Project Launch on the phone is specified in [From Project Start to Roll](../From%20Project%20Start%20to%20Roll/From%20Project%20Start%20to%20Roll.md) (supersedes Merger U7 goal → Open Roll). Launch dice / Lock & Begin remain later sections. U7a still supplies chronicle lists.

## What remains

1. Carry columns AA–AD into the catalog the phone already builds, through the sheet importer and `lib/complications_catalog.ttslua`.
2. While a card is face up, keep its queued line on the session. Replace it when the card is enhanced. Drop it when the card is negated. Show that list to the player.
3. Fill the placeholders that can be filled from the roll and the project: the player’s name, the project title, the old end date, the session number.
4. Show a player button row or dropdown where the card asks the player to choose, and a Storyteller prompt where the card asks the Storyteller. Leave the “after the broadcast” choices as notes.
5. Send the finished list with the total. Apply today sends only the number. The dashboard is the place that turns the after-the-pipe instruction into a condition, a wound, a project change, or a public line on the table.
6. Consume the lists already stored on the companion from Merger Phase 2 U7a ([Prompt Lists.md](Prompt%20Lists.md) + [Prompt Lists Response.md](Prompt%20Lists%20Response.md)). Do not invent a second Dashboard fetch. Free dots, projects, sheet fields, domain control, and tenets ride that snapshot; typed/ST-managed fields stay out of the store.

The merger plan’s Phase 2 also builds Project Launch (after U7a) and stores project titles so a later card can name one. It does not implement these card effects. Phase 3 is the queued / apply / prompt-UI path.

## How the three apps meet

```mermaid
flowchart TB
  phone[Player phone]
  companion[Player Companion]
  dash[Storyteller Dashboard]
  tts[Tabletop Simulator]
  phone --> companion
  dash -->|create a deck, push lists, read the finished game| companion
  dash -->|add the total, then apply the queued lines| tts
  tts -->|character stats and projects| dash
```

The phone talks only to the companion. The companion does not call the dashboard or the table.

| Piece | Owns |
| --- | --- |
| Player Companion | The live deck, the player-visible queue, player prompts, and the finished session until the dashboard takes it |
| Storyteller Dashboard | Creating a table-roll game, Storyteller prompts, the lists the cards need, and every write into the table |
| Tabletop Simulator | The roll, the character sheet, and the projects. It receives the total today. It should later receive the resolved queued instructions from the dashboard |

A player dropdown on the phone needs the list in the companion. The dashboard already holds the useful lists, and the merger plan already has the dashboard push a stats snapshot toward the phone for the project form. Card prompts should use that same direction. The phone should not fetch the dashboard.

A Storyteller note, and any choice the sheet leaves until after the public line, stays with the dashboard at apply time. The public broadcast is the line the table hears. The queued instruction is the reminder and the mechanical step.

A deck that happens inside a future Project Launch is still this same deck. It should collect the same queue. The merger plan already says that deck does not leave the session on apply. The launch’s own Confirm or Accept Failure comes first. The queued lines still wait for the dashboard, because that is the only write into the table.
