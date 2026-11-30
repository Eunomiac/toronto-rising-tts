# Prompt List Response

This is an author-written response to [Prompt Lists.md](Prompt%20Lists.md), detailing where certain data can be sourced and (in the case of data yet-to-be-stored, instructions on where it should be stored and kept in sync).

**Companion scope:** Domain control and chronicle tenets below are part of Merger Phase 2 **U7a** (Dashboard → companion chronicle snapshot). Named NPCs, prey, boons, and NPC projects marked Unnecessary stay out of that store.

## Written down, but not a live picker

### Domain Control benefits over a district, and the tier (minor, major, full)

Domains can be held by individual PCs or by the coterie as a whole, and such information should be stored in the appropriate place within the game state data. This data must be cross-referenced with `EXPORT_LOCATIONS_DISTRICTS` where the full details are required.

Where this information is used in broadcasts or to populate controls, convert the data into appropriately readable content via the above export range (e.g. `"Full Control: The Bay St. Financial District"`).

**Note:** For the purpose of the Deck of Complications, a suspended claim is not eligible to be chosen as the benefit for the card that references them.

#### Coterie Domain Control
```jsonc
{
  "domainControl": [
    {
      "district": "BayStFinancial",
      "tier": "full", // One of "full", "major", or "minor", corresponding to the three levels of Domain Control Bonus. Tiers are cumulative: A party with "full" control over a District enjoys the benefits of full, major, and minor control bonuses.
      "isSuspended": false // If the domain claim is contested in-narrative, all domain control benefits are suspended until the conflict is resolved, and the value of this field will be 'true'. If 'false', the domain control benefit are live.
    },
    {
      "district": "DupontByTheCastle",
      "tier": "major",
      "isSuspended": false
    },
    {
      "district": "Waterfront",
      "tier": "major",
      "isSuspended": true
    },
    {
      "district": "WestQueenWest",
      "tier": "major",
      "isSuspended": false
    }
  ]
}
```

#### Personal Domain Control: Fomórach
```jsonc
{
  "domainControl": [
    {
      "district": "PATH",
      "tier": "minor",
      "isSuspended": true
    }
  ]
}
```

### Named NPCs, with a tier such as Ancilla or Elder

Unnecessary: This information will be written as text by the Storyteller or player when prompted in accordance with the card instructions (i.e. the functionality description describes an input text field, not a dropdown or button row that needs to be populated).

### Prey classes

Unnecessary: This information will be written as text by the Storyteller or player when prompted in accordance with the card instructions (i.e. the functionality description describes an input text field, not a dropdown or button row that needs to be populated).

## Not found as data

### Minor Boons and Major Boons the player holds

Unnecessary: The 'Favors' Complication Card does not require advance knowledge of boons to process.

### Chronicle Tenets

Chronicle Tenets should be stored by name within the game state data as follows:

```jsonc
{
  "chronicleTenets": {
    "theTraditions": {
      "title": "The Traditions Must Be Upheld",
      "description": "**I — Masquerade**\n\n*Thou shall not reveal thy nature to those not of the Blood. Doing so shall renounce thy claim to the Blood.*\n\nRecognizing the need for the Masquerade during the Burning Times of the First Inquisition was the main reason the Camarilla was founded, and remains its most important pillar. Masquerade violations are among the most serious crimes a Kindred can commit.\n\n**II — Domain**\n\n*Thy domain is thine own concern. All others owe thee respect while in it. None may challenge thy word while in thy domain.*\n\nWith respect to the Second Tradition, the entire city of Toronto is your domain. You are responsible for enforcing the Traditions and any other laws you impose on the city – by force, if necessary, so be cautious of the pronouncements you make.\n\n**III — Progeny**\n\n*Thou shall sire another only with the permission of thine elder. If thou createst another without thine elder's leave, both thee and thy progeny shall be slain.*\n\nThe Camarilla has long recognized \"elder\" to mean \"prince\" in this context. In the wake of the Second Inquisition, many domains have extended the Third Tradition to apply to the creation of ghouls, as well.\n\n**IV — Accounting**\n\n*Those thou create are thine own childer. Until thy progeny shall be released, thou shall command them in all things. Their sins are thine to endure.*\n\nThe \"release\" of a fledgling is usually a formal affair, though not always. Releasing progeny is a double-edged sword: on one hand, you are no longer responsible for their sins; on the other, you can no longer punish them if they reflect poorly upon you.\n\n**V — Hospitality**\n\n*Honor one another's domain. When thou comest to a foreign city, thou shall present thyself to the one who ruleth there. Without the word of acceptance, thou art nothing.*\n\nThis means *all* Kindred, not just Camarilla Kindred. It is up to you what constitutes adequate presentation. In some domains, a formal meeting with the prince is required, while in others, a phone call or simple note suffice.\n\n**VI — Destruction**\n\n*Thou art forbidden to destroy another of thy kind. The right of destruction belongeth only to thine elder. Only the eldest among thee shall call the blood hunt.*\n\nIt is generally accepted that a sire has the right to destroy their childe before they are released per the Tradition of Accounting. But the rest is up to the prince. Does it apply to Anarchs? Hecata? The thin-blooded? Or are even Caitiff exempted from its protection?"
    },
    "respectThePrince": {
      "title": "The Prince Must Be Respected",
      "description": "You cannot countenance the prince becoming a laughingstock or a figurehead for other Kindred: You are the Prince's Court, and your right to hold Praxis over Toronto should not only be recognized, but given all the respect it is due. This is especially true during formal audiences, where even elders should not be permitted to make light of your status.\n\nThough only the prince is referenced directly, this extends to the rest of you as his chosen court: Disrespecting one of the prince's trusted inner council is tantamount to disrespecting the prince himself.\n\nThis Tenet also serves a second, more \"meta\" purpose: The Storyteller is required to let you know if something you're about to do might incur Stains. With this Tenet in play, you won't have to worry about accidentally saying or doing something unworthy of your station, or letting the wrong comment from another Kindred slide—I'll tell you if you're about to harm the prince's stature or allow a disrespectful slight to go unchallenged."
    },
    "torontoMustRise": {
      "title": "Toronto Must Rise",
      "description": "Beyond the politicking, beyond the ambition, beyond the power, for whatever reason, Toronto is the city you have chosen. Its fate and future will reflect on you: If it withers, it will be your indictment; if it thrives, it will be your legacy.\n\nToronto has fallen far from its glorious history as a beacon of Camarilla strength in the north. The legacy of the Iron Prince, Maximillian Steele, is remembered as one of strength and prosperity when Toronto was besieged on all sides by the Sabbat strongholds of Windsor, Detroit and, especially, Montreal. It is a legacy that no one has yet been able to match: not the weakling Prince Osborne Lowell, and certainly not the tyrant-prince Frederik Scheer. Even the five-year reign of Prince Locke Ulrich did little more than tread water, preventing further decline but never doing more than maintaining Toronto as a shadow of its past eminence.\n\nThat is going to change, for one simple reason: All five of you know that you have what it takes to restore the city to its rightful place as a symbol of Camarilla strength—a city to rival even the great Camarilla stronghold of Chicago.\n\nYou will unite the Kindred under your leadership, whether by honeyed words or an iron fist. You will ensure the kine—and through them, the city—flourish, unmolested by the savage depredations of monsters run amok. You will shape the city to your vision, whatever that vision may be."
    }
  }
}
```

### NPC projects

Unnecessary. All NPC Projects will be managed by the Storyteller, and knowledge of them is not required to process the relevant cards.

### Which NPC does not yet know a project

Unnecessary. All NPC Projects will be managed by the Storyteller, and knowledge of them is not required to process the relevant cards.