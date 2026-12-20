# Projects

## Agent Routing

Read this when:
- implementing or changing companion Project Launch UI through Ready for Launch / Launch
- updating Merger Phase 2 project units after U7a

Source of truth:
- this document (player/ST project dashboard through Launch)
- mockup: [`Rough Mockup (Player Screen).jpg`](Rough%20Mockup%20(Player%20Screen).jpg)
- chronicle lists / present day: Merger R18 / U7a companion store

Status:
- **Hub visual convert shipped:** portrait project cards (no `mockup-` prefix); Draft + merged Submitted band (submitted / ready / own complications); In Progress + RESOLVED; map-back control; ST character strip (active tab top rail uses that PC’s seat color); **Storyteller** strip tab = flat All Projects board (owner-colored card outlines, Storyteller-action first, no section headers); player Logged In As dropdown; WATCH token stack. **Launch roll + Stake shipped:** 2D theater, result branches, Stake modal (PC/coterie + ST freeform), Launch → Ongoing card. **Storyteller Admin Modal + NPC Projects shipped:** ST left-click on stake / ongoing / complete / abandoned opens Admin (autosave + open-time Revert, Step Back, Delete, Data Editor); earlier phases keep stage modals with **Open Admin**; New NPC Project on the Storyteller board with per-PC HIDDEN/PARTIAL/VISIBLE; Deck queue X undoes applied project effects. Authoring notes: [`Storyteller Master Control Modals & NPC Projects.md`](Storyteller%20Master%20Control%20Modals%20%26%20NPC%20Projects.md). **Companion lasting SoT for TTS sheets (2026-12-12):** Lock & Begin keeps the Companion row as `ongoing`; Dashboard/TTS mirror ongoing projects the PC owns or has staked into (stake rows → Page 3 dots); Complete/Abandon/edits stay on Companion; Dashboard Page 5 is read-only. **Does not** replace U7a. **Next:** Ongoing mechanics + Deck of Complications polish for project-sourced rooms.

### Storyteller Admin & NPC Projects

- **Default open:** ST opens Admin for `stake`, `ongoing`, completed, and `abandoned` (and all NPC-owned projects). Draft / returned / submitted / for-review / ready keep today’s modals and gain **Open Admin**. Launch Roll overlay is unchanged.
- **Persistence:** field edits auto-save; **Save** / **X** flush then close; hold **Revert** restores the open-time server snapshot.
- **Step Back:** completed|ongoing → stake → ready (clears Launch + Deck room + `finalizedDeckQueue`) → submitted → draft. NPC projects cannot step before `stake`.
- **Data Editor:** Admin-only monospace JSON editor (Sync / Apply / Revert / Return).
- **NPC create:** **NEW NPC PROJECT** on the Storyteller overview; Owner matches Dashboard catalog keys from `public/data/npc-owners.json` (`npm run npc-owners`); Result + Margin required; visibility defaults HIDDEN per PC.
- **Queue undo:** ST Admin lists `finalizedDeckQueue` with × that removes the entry and inverse-applies `postGame.project` (addStake / timing ops).

### Debug project library (Storyteller)

Bottom-right **Load debug projects** on the Storyteller project dashboard wipes **every** `project-launch` session in the live registry and reseeds a fixture matrix (one card per live lifecycle fork: drafts through stake/ongoing, all Launch outcomes, Complete, Abandoned). The **Complications** fixture starts a real Deck room so the card opens playable. Table-roll sessions are left alone. Confirm before wipe; the URL picks up a fresh shared Storyteller token afterward.

## Where this UI lives

### One entry: Project Dashboard token

The companion map’s top-right winged control (today labeled **Games**) is **rechristened the Project Dashboard token**. Clicking it opens this character’s **Project Dashboard** (e.g. “Caesar’s Conspiracies”)—the central hub for project work **and** related deck activity. There is **not** a separate “projects-only” icon vs “games-only” screen.

That dashboard is where the player reaches:

1. **Their projects** as portrait cards in **Draft Projects**, a merged **Submitted Projects** band (submitted + ready/roll + own complications decks), **In Progress**, and **RESOLVED** (complete then abandoned).
2. **Own open Deck of Complications** sessions as complications-style cards in the Submitted band (not a separate “Your decks” list).
3. **Other players’ live decks** as the top-right **WATCH** token stack (collapsed offset → expand on hover).
4. Chrome: circular **Back to map** left of the title; player **Logged In As** dropdown (absolute, top-right); Storyteller **character strip** along the top of the viewport (Storyteller + seats; Storyteller tab is an actionable-only flat board with owner-colored borders; each PC tab mirrors that player’s full dashboard — every owned phase, contributor stake/ongoing, visible NPC projects, and complications decks — so the Storyteller can open Admin on them).

Clicking a **project card** opens that project’s modal. Clicking a **complications card** or **watch token** opens that deck session.

The short-lived U7 prototype that treated `/library` as a flat “Games” list with New Project bolted on is superseded by this hub.

Each character’s dashboard uses a fixed header title:

| Character | Header |
| --- | --- |
| Lord Lucien | Lucien’s Levers |
| Aishe | Aishe’s Ambitions |
| Fomorach | Fomórach’s Fixations |
| Black Caesar | Caesar’s Conspiracies |
| Rashid | Rashid’s Resolutions |

The Storyteller uses the same companion project dashboards (for example with tabs to switch whose board they are viewing). The **Storyteller Dashboard** app (the local browser tool used during play) stays lean: only essentials there—not a full second project editor. Exact essentials for that app are still TBD.

## Project Dashboard token flash

The **Project Dashboard token** on the map:

- Uses **awaiting-action** flash only when **this viewer’s Project Dashboard would show an attention-flashing project card**, or when **this player** has a live unfinished Deck of Complications game waiting on them. The Storyteller never flashes for player-owned decks.
- Uses milder **observer** flash when another player has a live deck in progress (those decks also appear as the top-right Watch token row on the dashboard).

(When more than one applies, prefer awaiting-action over observer.)

## Project Lifecycle

### 1. New Project Button

Player clicks the **New Project** button (`assets/icons/projects/project-new.svg`). A leather **New Project** modal overlays the darkened/blurred dashboard (see `MODAL STYLE.png`) and asks for a **`title`** (**Begin** / **Cancel**). Then the Project appears in the **Draft Projects** section. The same modal chrome styles every project input modal.

### 2. Draft Projects Section

All Projects that the player has not submitted to the Storyteller for approval exist in this section.

Each Project in this section is represented by a tile comprising the `assets/icons/projects/project-draft.svg` icon and the chosen `title` as a caption immediately beneath.

Upon clicking a Project in this section, a modal pops up with the following fields:

- `title` — the chosen title of the Project, which the player can edit
- `notes` — a larger rich-text notes section where the player can write anything they wish (private to the player; the Storyteller never sees this field)
- `goal` — a two-line input field with a bold font and stronger colors, where the player can enter their final goal for the project

Then, in three columns, three more multi-line text fields are available, where the player can propose other details relating to their project:

- `proposedStake` — the player can describe how they plan to meet any required stake
- `proposedTraits` — the player can suggest which Advantage + Skill combination they should roll
- `proposedRewards` — if the player has ideas on specific mechanical rewards that the goal will be translated into, they can enter them here

Then, one more full-width field at the bottom:

- `launchNotes` — here, the player can specify things like whether they plan to launch this Project as part of a Memoriam, whether they are launching this Project in a Site or District that may have Aspects with special rules for Launching Projects, or if they are using any special powers or abilities relating to Projects on this Launch roll. **This is also where the player may declare whether any other players (or NPCs) are contributing.** That declaration is **advisory only**; the Storyteller sets the real contributor lists later and is not required to match the player’s text.

If the Storyteller has sent the Project back for revision, the stage is `returned` (still listed under **Draft Projects**). The card banner reads **RETURNED** and pulses like a Ready card; the map Project Dashboard token flashes for that player. `reviewNotes` appear in a black box with a red border directly under the modal title.

At the very bottom is a horizontal row of buttons:

- **Save** — saves the Project as an incomplete draft and closes it
- **Submit** — greyed out until a `goal` is entered; when clicked, it saves the Project, closes it, and moves it into the **Submitted Projects** section
- **Delete** — a click-and-hold-to-fill-the-button control that, when filled, deletes the project in full
- **Cancel** — closes the Project window without saving any changes. If changes have been made to the Project, the player is asked to confirm

### 3. Submitted Projects Section

All Projects that have been submitted to the Storyteller and are awaiting approval exist in this section.

Each Project in this section is represented by a tile comprising the `assets/icons/projects/project-submitted.svg` icon and the chosen `title` as a caption immediately beneath.

Players can open and view any of their Projects, but they cannot edit any of the fields. In the player view, only two buttons exist at the bottom of the Project:

- **Withdraw** — the Project is returned to the **Draft Projects** section as an unsubmitted draft for the player to edit (or subsequently delete)
- **Cancel** — simply closes the modal

The Storyteller can visit each player’s project dashboard (for example via tabs). When the Storyteller opens a Submitted Project, they see all fields entered by the player **except** `notes` (i.e. `title`, `goal`, `proposedStake`, `proposedTraits`, `proposedRewards`, and `launchNotes`).

If this Project was previously in **Ready for Launch** and the player used **Return** with `forReview` filled in, the stage is `for-review` (still listed under **Submitted Projects**). The card banner reads **REVIEW** and pulses like a Ready card; the map token flashes for the Storyteller. `forReview` appears in a black box with a red border directly under the modal title. On a first-time Submit, `forReview` is absent or empty.

- `title` and `goal` are editable for the Storyteller; the other player-authored proposal fields are not

Below are the Storyteller controls for configuring the Project and preparing it for launch:

#### Project Duration

- `incrementUnit` — a dropdown containing "Days", "Weeks", "Fortnights", "Months", "Seasons", "Years", and "Decades"
  - a "week" is precisely equal to seven "days"
  - a "fortnight" is precisely equal to fourteen "days"
  - a "month" comprises the period from the start date until the same date in the following month. Projects with an incrementUnit of "months" will always end on the same date that they started (for a single month step; with `incrementNum` > 1, advance that many months)
  - a "season" is precisely three "months"
  - a "year" comprises the period from the start date until the same date and month in the following year. Projects with an incrementUnit of "years" will always end on the same date and month that they started (for a single year step; with `incrementNum` > 1, advance that many years)
  - a "decade" is precisely ten "years"
- `incrementNum` — a multiplier applied to the `incrementUnit` to enable Projects with increments of, e.g., "4 days" or "2 weeks". Defaults to `1`
- `startDate` — a calendar selector to choose the day on which the Project will begin. Defaults to the present-day in-game clock from the U7a chronicle snapshot
- `projectDie` — starts at **10**. After each full `incrementNum × incrementUnit` of in-world time elapses, it decreases by 1 (10 → 9 → …). It **may go negative**: the project resolves when `projectDie + projectDieModifier` equals **0**, so a positive modifier means the raw die can pass below zero before that sum hits zero. At Approve / end-date preview before the project is underway, `projectDie` is **10**.
- `projectDieModifier` — an integer that defaults to `0` and may be positive or negative. It is a **persistent** modifier added whenever the effective Project Die is retrieved (not a one-time bump). At launch, backdating is usually handled by changing `startDate`; the field is still available here so the Storyteller can set it before Approve when needed (and later when complications or other effects change a live project’s die)
- `endDate` — a non-editable field showing when the Project will resolve. Calculation:
  1. Take `projectDie`
  2. Add `projectDieModifier`
  3. Add that many blocks of (`incrementNum` × `incrementUnit`) of time to `startDate`
  4. That calendar result is `endDate`

#### Project Launch

- `scope` — an integer field for entering the scope of the Project
- `difficulty` — the difficulty of the launch roll; defaults to `scope + 2`. **Whenever `scope` changes, difficulty is always overwritten with `scope + 2`**, even if the Storyteller had previously typed a custom difficulty
- `launchSkill` — a dropdown list of every Skill in the game, with the player's value in that skill shown beside it in parentheses (from the U7a store; empty store ⇒ empty list)
- `specialty` — a checkbox that, if toggled on, indicates that the player has a relevant Specialty for this Launch roll (+1 die when building the Launch pool)
- `launchAdvantage` — a dropdown list of every non-Flaw Advantage the player has on their character, with the value of the Advantage (_not including_ staked or disabled dots, but _including_ temp dots). **Required for Approve** — may not be left empty
- `launchModifier` — an integer field for the ST to enter a modifier to the Launch roll

#### Project Contributors

- `pcContributors` — an array of PC keys defining which _other_ PCs are contributing to the Project. Presented to the ST as a row of five buttons, displaying the names of each of the five PCs, with the project submitter's button force-toggled on. The Storyteller may toggle on the buttons of other players who will contribute to the Project, adding them to the stored array.

- `otherContributors` — an array of strings defining other contributors to the project. Presented to the ST as a one-line text field where the Storyteller can enter a comma-delimited list of NPCs (or other parties) that will also count as contributors. When unfocused, this list is parsed and its entries are added to the array.

The section label shows the total count with pluralization (for example **1 Contributor** / **2 Contributors**).

#### Project Rewards

- `rewards` — a rich-text field for the Storyteller to describe the _mechanical_ rewards the Project will provide when it resolves.

#### Project Life Cycle Controls

- `reviewNotes` — a multiline text field where the Storyteller can write instructions to the player on how to revise the project, before sending it back to the Draft Projects section for revision. **Not required for Approve.**
- `isFinalDecision` — a checkbox that, if toggled on, will disable the player's ability to return the project for review (see the next section)—they will have to choose to withdraw the project, or proceed with the Launch roll. **Not required for Approve** (defaults off).

#### Bottom Button Row

Beneath the above fields is a row of buttons:

- **Save** — saves the Project as still a Submitted Project, without moving it to Ready for Launch
- **Approve** — greyed out until the **configuration** fields required to launch are filled: Project Duration (`incrementUnit`, `incrementNum`, `startDate`; `projectDieModifier` may remain `0`), Project Launch (`scope`, `difficulty`, `launchSkill`, `specialty` as boolean, **`launchAdvantage` chosen**, `launchModifier` may be `0`), Project Contributors (at least the owner), and Project Rewards (**`rewards` non-empty** — blank rewards are not allowed). **`reviewNotes` and `isFinalDecision` are not part of this gate.** When clicked, moves the Project into that player’s **Ready for Launch** section (see §4). It does **not** auto-open the Launch dice UI; the player opens the tile and presses **Launch** when ready.
- **Return** — greyed out unless `reviewNotes` is filled in; sets stage to `returned` and keeps the Project in the player’s **Draft Projects** section (pulsing **RETURNED** card) for revision
- **Cancel** — closes the Project window without saving any changes. If changes have been made to the Project, the ST is asked to confirm

### 4. Ready for Launch Section

A player's Projects that are ready for a Launch roll appear in this section. **Note:** This _includes_ Projects that the player has previously attempted to Launch but failed their roll and chose to roll again.

Each Project in this section is represented by a tile comprising the `assets/icons/projects/project-roll.svg` icon and the chosen `title` as a caption immediately beneath. If this Project suffers from increased difficulty due to a repeat attempt after a failure, a red `+X` badge appears over it, where `X` is `retryDifficultyBonus` (see §5).

The Storyteller can open and view any Projects in this section, though they may not make any edits to the Project. Instead, they can choose to **Withdraw** the Project (as with players viewing Submitted Projects), or **Cancel** their way out of the modal.

Players can open and view any of these Projects, but they cannot edit any existing fields. Layout reference: [`READY TO LAUNCH PLAYER MODAL.jpg`](READY%20TO%20LAUNCH%20PLAYER%20MODAL.jpg) (desired half). Body rows: Goal (ellipsis + hover tip) | Scope (0Adsans on gold); Start / Increment / End (short dates; End on gold); Rewards (multiline as authored); Launch Roll (gold banner: skill dots, specialty `+`, Advantage: Focus free dots, optional modifier, vs Difficulty); centered **Launch**; thin section break matching the title rule; then `forReview` unless `isFinalDecision`.

- `forReview` — multiline review notes. Placeholder explains Return / Withdraw / Abandon. **Return** stays disabled until this is filled (and stays unavailable when `isFinalDecision`).

Controls:

- **Launch** — centered in the body (not the footer). Opens the dice-roller stub with pool/difficulty from `launchSkill`, `specialty` (+1 if true), `launchAdvantage` (available/free dots only), `launchModifier`, and `difficulty` (+ `retryDifficultyBonus` when that applies).
- Footer (centered): **Return** / **Withdraw** / **Abandon** (hold-to-fill). Close is the red **X** only (no Cancel).
- **Return** — Greyed out unless `forReview` has been filled in (which cannot be done if `isFinalDecision` is `true`). When clicked, sets stage to `for-review` and keeps the Project in **Submitted Projects** (pulsing **REVIEW** card) for the Storyteller to reconsider. The Storyteller form then opens with **prior Storyteller configuration values intact** (duration, launch, contributors, rewards, `projectDieModifier`, etc.).
- **Withdraw** — the Project is returned to the **Draft Projects** section as a plain `draft` (not `returned`) for the player to edit (or subsequently delete). All values entered by the Storyteller are retained, though they will not be displayed to the player while the project is in Draft Projects (that display does not show those fields). When the player Submits again, the Storyteller form reopens with those Storyteller values still filled in.
- **Abandon** — A click-and-hold-to-fill button that, when full, moves the project to the **Abandoned Projects** section.

### 5. Project Launch Roll

#### Display (v1 — 2D theater)

**Launch** opens a full-viewport leather overlay (`LaunchRollOverlay`). The tray and result panel start **black and empty** with a single gold **Roll** button. Clicking **Roll** runs the **2D GSAP theater** (dice cascade into the tray; Roll fades out; result copy then result buttons fade in). Not 3D physics. `prefers-reduced-motion` skips the tumble and reveals settled faces + summary + buttons immediately.

Faces (normal dice only; no hunger) — body + stacked glyph:

| Asset | Values | Role |
| --- | --- | --- |
| `standard-die-body.svg` | 1–5 (alone) | Shared d10 body |
| `standard-die-glyph-success.svg` | 6–9 | Ankh stacked on body |
| `standard-die-glyph-crit.svg` | 10 | Ankh + stars stacked on body |

Assets live under `public/assets/icons/dice/standard/`. Glyphs can be styled (glow, color) independently of the body.

#### Pool and scoring

Pool size is **computed** from the Ready Launch fields (not a separate “pick dice count” prompt; Merger U9’s diceCount UI does not apply here):

`skillDots + (specialty ? 1 : 0) + advantageFreeDots + launchModifier` (clamped ≥ 0).

Effective difficulty: `difficulty + retryDifficultyBonus`.

Scoring (Merger R21):

- Each die `6–9` → 1 success; each `10` → 1 success plus **+2 per pair of 10s** (a pair totals four).
- `margin = successes − effectiveDifficulty`.
- **Total Failure** when `successes ≤ 0`.
- Else **Failure** when `margin < 0` (pairs of 10s do **not** override a miss).
- Else **Critical Win** when the attempt has at least one pair of 10s; else **Win**.

#### Result summary

Pool line (Caudex): `Etiquette (2+) + Influence: Muslim Community (3) + 4 • vs Difficulty 6`.

Result box:

| Outcome | Headline | Chrome |
| --- | --- | --- |
| Win | `N successes` + `WIN +X` | White text & border |
| Critical Win | `N successes` + `CRITICAL WIN +X` | White text & border; headline uses the Ready neon glow |
| Failure | `N successes` + `FAILURE (−X)` | Red text & border |
| Total Failure | `TOTAL FAILURE` only (fills the box) | Red fill, black-on-red text |

Dice glyphs: success faces are a shade darker than white; critical faces are white. Only dice that complete a critical **pair** get the Ready neon glow on the glyph.

Footer buttons use the shared top-level `.project-modal__btn` Penumbra Flare styles (same as other project modals).

| Outcome | Buttons |
| --- | --- |
| Win / Critical Win | **Confirm** (gold) |
| Failure | **Retry +1** (gold text, red `+1`, red border); **Abandon** (hold-to-fill red); **Complicate** (red text, gold border) |
| Total Failure | **Abandon** only |

#### Post-roll branches

- **Confirm** after a **Critical Win** → **Ongoing** (`stage: ongoing`, skips Stake).
- **Confirm** after a **Win** → **Stake** (`stage: stake`, In Progress card with draft icon + red **STAKE** banner).
- **Retry +1** → `retryDifficultyBonus += 1`, return to **Ready for Launch**, red `+X` badge on the tile. No cap on retries.
- **Abandon** → Abandoned (same hold-to-fill control as elsewhere).
- **Complicate** → `stage: complications`, opens a Deck of Complications room seeded with margin, player seat, and Project context.

#### Stake phase

- Required stake = `max(scope + 1 − margin, contributorCount)` (same floor as the Storyteller Dashboard / Lua).
- Every PC in `pcContributors` and every `otherContributors` string must stake at least **1** dot (may overpay).
- PC modal: stake from **own** Advantages or **coterie** Advantages (advantage dropdowns elsewhere also list coterie after a divider).
- Storyteller modal: freeform text + qty per comma-delimited other contributor (spoofed NPC advantages).
- Visible on every contributing PC’s dashboard (and to the Storyteller when other contributors exist / on overview).
- Attention glow: owner unless only other contributors’ mandatory dots remain and the margin minimum is already met; each unpaid contributor (and ST for unpaid others) glows.
- When requirements are met, **Launch** appears for any viewer → `stage: ongoing` (card only for now; end-date banner does not wrap).

### 6. Deck of Complications Section

(Yet to be designed/implemented. The player mockup nests a **Complications…** band under Ready to Launch; treat that layout cue as intent for later, not as a finished §6 contract.)

### 7. Project Resolution Section

In Progress holds **Stake**, **Ongoing**, and post-Complications **Failure** cards. Complete / Abandoned remain under Resolved.

When a project-embedded Deck of Complications ends:

| Adjusted margin | Launch had a pair of 10s? | Next stage |
| --- | --- | --- |
| Negative | (either) | **Failure** modal — Abandon only (no Retry / Complicate) |
| ≥ 0 | Yes | **Critical Win** → skip Stake → Ongoing (or Complete if end date is due) |
| ≥ 0 | No | **Stake** (required stake floored at 1) |

The Deck of Complications is **Companion-only** (after a failed Project Launch elects to play there). There is no playable in-game tabletop deck.

**Rush** uses the original Launch pool. The owner may Rush an ongoing Project. Crisis Management also lets its player Rush the selected Project once. The Goal roll counts each ten once. The current Project Die counts critical pairs and adds one automatic success per previous confirmed Rush. Both rolls pause to show their results. Confirm keeps the result on the Project, consumes the guest permission and raises the bonus unless the Project collapsed. An unfinished Rush resumes when reopened.

- A tie produces no notice or Broadcast.
- A win reduces the die modifier. An advance clears a manual end date and adds a separate Storyteller notice if one was cleared. Reaching zero cancels the full base die with the modifier and sets the end date to today.
- A loss divides damage equally across contributors, including the owner and the rusher once each. Extra dots go to the rusher, then a distinct owner, then randomly to different remaining contributors. Coterie Stake belongs to the person who committed it. Where damage exhausts a person's Stake or they staked just one Advantage, the Companion subtracts the dots and removes wiped-out non-owners. Otherwise the Storyteller handles the choice. The notice and Broadcast record each share, lost dots and any excess. The Storyteller applies Background rating changes manually.
- Losing the last Stake immediately moves the Project to Abandoned. A Critical Win protects against collapse only. Unstaked contributors still share damage, and a guest rusher joins the split for this attempt only.

**End-date override:** Storyteller Admin can set or clear an end-date override. When it is set, that date replaces the calculated end date everywhere, including completion. Rushing a Project to completion writes today into this field.

**Completion and Rush Broadcasts:** When a Project’s end date is due, the Rolls strip lists a completion card until the TTS save records that Broadcast (`gameState.projectCompletionBroadcasts`). Rush failure (including Critical Win Launches), Rush advance, and Rush-to-completion also appear as their own cards. A Rush-to-completion Broadcast also writes the completion flag so the later clock card does not repeat. Loading an older save can show those messages again.

**Project Launch Broadcast (Dashboard Rolls strip):** After a Launch roll settles to ongoing, abandoned, or already-due completion, the strip shows a **Broadcast** toggle. The first click shows the all-player overlay (`panel_overlay_project_result_broadcast.xml`). TTS writes the Broadcast save record, then `UI.show`s. After FadeIn finishes, TTS applies any queued Deck automations and — for a launched Project — writes the first sheet mirror (Page 5 + stake dots), then pushes the Dashboard map. Dismiss `UI.hide`s immediately and pushes after FadeOut. The Dashboard restyles the card as soon as you click; it does not wait for TTS to confirm, and it does not re-query Companion on that click. Use **Refresh** on the Launch list to discover newly settled projects. The button stays lit until the Storyteller clicks again to dismiss (no auto-timeout). Companion **Launch** / Confirm / Abandon do **not** put the Project on sheets and do not auto-broadcast. **Source of truth for whether a Launch was Broadcast** is the TTS JSON save (`gameState.projectLaunchBroadcasts`). Companion only supplies the settlement payload; it does not decide completion. After Broadcast, Companion remains lasting SoT and later Companion edits sync to TTS. The Storyteller Dashboard mirrors the Broadcast map from passive `<@DASHBOARD@>` pushes (and its own Broadcast/Dismiss clicks) — it must never poll TTS with executeLua to read completion.

**DEBUG fixtures:** After Save & Play, run `DEBUG.testProjectBroadcast()` (or `testProjectBroadcast()`) to clear any visible Project Launch broadcast and list fixture keys. Run `DEBUG.testProjectBroadcast("deckRescue")` (or another key) to show that overlay through the same path as the Dashboard Broadcast button. If a broadcast is already up, the next key clears it, waits a few seconds, then shows the new one — overlays never auto-hide. Optional second argument: `{ color = "Pink", playerLabel = "Aishe" }`. Dismiss with `DEBUG.testProjectBroadcast("dismiss", "deckRescue")`. Keys with real Deck helpers change that seat (Hunger / Conditions / XP / Willpower). TEST BED has one selectable call line per key under `project-launch-broadcast-fixtures`.

### 8. Abandoned Projects Section

(Yet to be implemented. Mockup shows Abandoned with a distinct icon treatment.)
