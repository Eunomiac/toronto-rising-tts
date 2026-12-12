# Projects: Style & Layout Pass 1

## General
- at the bottom center of every dashboard page, show the current in-game date beneath a very small header, both centered, all in gold Penumbra Flare, e.g.
```
    In-Game Date:     // (very small, with very little space between it and the following line)
September 22nd, 2026  // (long-form month, no day-of-week, ordinalized date, full year, no time)
```
- convert the X-to-close button into a red X on a black background with no border
- the gold-styled button includes a bottom bevel/border that none of the other button styles do; remove this bottom to align the button styles _(see `dev/Projects/Inconsistent Button Styles.jpg` for an illustration)_
- the "Withdraw" button (in all modals that have it) should be converted into a click-to-fill button, except gold (instead of red), following all behaviors we've implemented for other click-to-fill buttons, including the "failed use" feedback animation on a tap without holding
- "Submitted Projects" returned by the Storyteller for player review should not be ordered to appear before the New Project card, which should always be the first card in the "Draft Projects" section of the Player Dashboard.
- there should never be the need for error messages like "Can only do <X> to Projects in <Y> phase(s)" -- the buttons that permitted these erroneous lifecycle flows should be removed from modals where they do not present valid actions

### Modal Styling
Use the Player's "Ready to Launch" modal as the template standard for formatting various fields and elements within all other modals. You'll see this policy in effect below, under "Player Modal: 'Submitted Project'", where I ask you to style that modal's "Goal" element the same way it is styled in the Player's "Ready to Launch" modal.

## Player Modal: "Draft Project"
- Change placeholder text in the Private Notes field to "Use this section to draft ideas or incomplete plans, anything you like. (The Storyteller is not shown with these.) You can "SAVE" this Project at any time; it will remain in your "Draft Projects" section, where you can return to it later."
- Change placeholder text in the Goal field to "REQUIRED: What is the Goal of this Project?"
- Switch the order of the "Proposed Traits" and "Proposed Stake" columns
- Change placeholder text in the Proposed Traits section to "(Optional) Suggest which Skill + Advantage should form the Launch roll."
- Change placeholder text in the Proposed Stake section to "(Optional) Describe other Advantages you (or the coterie) possesses that might be used to meet the required stake, if the Launch roll Advantage is insufficient."
- Change placeholder text in the Proposed Rewards section to "(Optional) Suggest how the Project Goal might be translated into mechanical benefits, such as new Advantages."
- Change placeholder text in the Launch Notes section to:
```
Describe anything that might affect the Launch roll or Project stake:
• Whether you intend to start this Project during a Memoriam.
• If you are taking advantage of any relevant Site or District Aspects.
• If others (PCs or NPCs) have agreed to assist you with this Project.
• Any other relevant details the Storyteller should know about.
```
- Instead of disabling the "SUBMIT" button when the Goal line is empty, allow the player to click it, at which point the (empty) Goal input field should pulse once, brightly.
- If this Project has been returned with Storyteller Review notes, the red box at the top containing those notes should pulse with a red glow.

## Player Modal: "Submitted Project"
- Remove the "GOAL:" label. Center the goal content in Caudex bold white, add a one-line margin to the bottom to separate it from the rest of the content, and add `padding: 0 2rem; text-wrap: balance;`, just like the Player's "Ready to Roll" modal.

## Storyteller Modal: "Submitted Project"
- If this Project has been returned to the Storyteller with player review notes, the red box at the top containing those notes should pulse with a red glow.
- Remove the "GOAL:" label. Center the goal content in Caudex bold white, add a one-line margin to the bottom to separate it from the rest of the content, and add `padding: 0 2rem; text-wrap: balance;`, just like the Player's "Ready to Roll" modal.
- Change the entire Start Date input field such that clicking upon it does not allow inputting text but instead always brings up the calendar widget to select a date that way.
- Change the display format of both Start Date and End Date to the standard text format, e.g. "Sep. 30, 2026"
- Add scroll-wheel listeners to ALL number input fields: scrolling up over them increments, scrolling down over them decrements. Where such input fields start with no value, it should behave as if the value were zero.
- The "Other Contributors" input field currently doesn't permit spaces or commas -- it should have no restrictions on what text can be entered.
- In the "Rewards" field, automatically prepend each new line (including the first) with a bullet and a space, i.e. "• ", after any content has been added to it

### Drop-Down Selection: Skills
- Sort by Skill value, with the highest-value Skills appearing at top.
- Skills with values of 4-5 above should be #FFFFFF and uppercase
- Skills with values of 3 should be #FFFFFF
- Skills with values of 1-2 should be #AAAAAA
- Skills with values of 0 should be italicized and #777777
- If a Skill has one or more Specialties, they should appear in the dropdown after the rating (e.g. "Academics (3) (Dead-Reckoning)")

### Drop-Down Selection: Advantages
- Sort first by category, then alphabetically by name. Categories are:
	- Player-owned Backgrounds (colored white)
	- Coterie-owned Backgrounds (colored gold)
	- Player-owned Merits (italicized, colored slightly dimmer white)
	- Coterie-owned Merits (italicized, colored slightly dimmer gold)

## Player Modal: "Ready to Launch"
- Reduce the maximum width to `min(40rem, 100vw - 1.5rem)`
- Add `padding: 0 2rem; text-wrap: balance;` to the Goal text display

### Display Contributors
IFF other PCs or NPCs are contributing to this project, add a new element below `.project-ready-scope` with the following layout:
```html
<div class="project-ready-contributors">
	<span class="project-ready-tiny-label">Contributing:</span>
	<span class="contributor contributor-pc">Lord Lucien</span>
	<span class="contributor-divider">◆</span>
	<span class="contributor contributor-pc">Rashid</span>
	<span class="contributor-divider">◆</span>
	<span class="contributor contributor-npc">Mylene Hamelin</span>
</div>
```
And the following styles:
```scss
.project-ready-contributors {
    display: flex;
    justify-content: flex-start;
    align-items: center;
    gap: 0.5rem;
    margin-top: -0.25rem;

	.contributor {
		font-family: "Penumbra Flare";
		text-align: center;

		&.contributor-npc {
		  font-variant: small-caps;
		  color: #AAAAAA;
		}
	}

	.contributor-divider {
		transform: scale(0.5);
		color: var(--modal-gold);
	}
}
```

## Storyteller Modal: "Ready to Launch"
- Should match the player's "Ready to Launch" modal exactly, with the following exceptions:
	1. The Launch roll button should lose its border radius, get a black fill, gold text, and not act as a button
	2. The review notes field should be removed
	3. Only the "WITHDRAW" button should be present at the bottom.

## Player Roll Modal
- Change the font of the roll summary to Penumbra Flare, add/change CSS to `font-variant: small-caps; font-size: 1rem; color: #FFFFFF`.
- Remove the dot (or diamond?) character inserted before "vs Difficulty" from the roll summary
- Remove the "ROLL" button (but retain the height of its parent container so the addition of later control buttons don't affect the vertical layout), add "ROLL" in very large gold Penumbra Flare font, centered, to the filled-black dice rolling window. The player should click that window to initiate the roll, at which point the "ROLL" text fades out along with the black fill, revealing the animated red background and the animated dice.

## Storyteller Roll Modal
This is displayed when a Storyteller clicks on a Project after the player has clicked its launch button, but before they have resolved the roll.
- If the player has not yet rolled the dice, this modal should be identical to the Storyteller's "Ready to Launch" modal (described above). (The Storyteller should not be presented with a Roll modal that would let them roll the dice.)
- If the player _has_ rolled the dice (but has not clicked one of the subsequent buttons), this modal should be identical to the player's Roll Modal at that stage, with the buttons at the bottom replaced by the following:
  - `"+/− DIE"` -- Left-clicking this adds a die to the rolled pool, by randomly selecting its face, adding it to the pool of dice rolled, then recalculating the result. _Right_-clicking this randomly selects a die in the pool, removes it from the pool, then recalculates the result accordingly.
  - `"RESET"` -- Clicking this cancels the roll entirely and returns the project to its "Ready to Launch" phase, with any previous difficulty modifier intact (but without incrementing it further)
  - `"+/− DIFF"` -- Left-clicking this _increases_ the difficulty of the pool by one, while right-clicking this _decreases_ the difficulty of the pool by one.
    - In both cases, the result should be recalculated after the change of difficulty.
    - When decreasing the difficulty, any difficulty modifier added by retried rolls should be removed first, followed by direct reduction of the recorded difficulty value. The initial difficulty modifier value should be stored, for use with the increase-difficulty behavior described below:
    - When increasing the difficulty, the recorded difficulty value should be increased directly _UNLESS_ the Storyteller has previously decreased the difficulty using this button _AND_ that difficulty decrease resulted in decrementing the difficulty modifier instead of the direct difficulty. In this case, the difficulty modifier should be incremented, until it has been fully restored, and only then should further difficulty increases apply to the difficulty value directly.

## Display of "+X Difficulty" Retried Project Cards
- The "+1" should not be added to the top banner. Instead, it should appear within a horizontal capsule with a red fill, white text and border, offset downwards slightly from the center of the project card icon, with a pulsing red glow (which should be applied in addition to the overall 'active card' animation glow) _(see `dev/Projects/Increased Difficulty Display.jpg` for an illustration)_.

## Deck of Complications Game

### Bugs

- [ ] The "Watch" game presented at the top right in the Storyteller dashboard page (after "Load Debug Projects") returns "Invalid join link for this room".
	- This occurs in multiple places throughout the various debugging projects, including the Project titled "Complications"
- [ ] When a card is discarded by the Storyteller, it must be immediately replaced by a new card from the deck. Under no circumstances should one of the ten primary slots be without a card.
- [ ] On load, cards occasionally are not fully dealt or appear invisible, likely because their GSAP animations are being interrupted or otherwise interfered with. Using `fromTo` animations should be favored in these sensitive cases, and checks should be made to ensure there is no conflicting CSS (as GSAP guidelines warn against combining GSAP with direct CSS manipulation -- if an element is being animated by GSAP, its attributes should not be changed by anything other than GSAP animations and GSAP `set` commands.)

### Style & Layout Changes

- Remove the `.atmosphere-particles` element (we won't display an animated background here)
- Remove the `.mute-toggle` and `.companion-column` elements completely.
- Replace the `companion-back` button with a white `font-family: 0Adsans;` "X" button, no background, that transitions to red when hovered over (i.e. "closing" the Deck of Complications game returns players to their Dashboard)
- Remove all Storyteller interaction buttons and all ability for the Storyteller to gain, be given, or seize control of a Deck of Complications game: The game will be fully automated and fully playable by the player without Storyteller involvement.

#### `.float-score` Elements
- Signed negative numbers should use the minus character (`−`) and not a hyphen
- Move all three `.float-score` elements to the top center, spaced apart but still clustered towards the horizontal center (i.e. where `.float-score.complications` is now)
- Apply the following styles to ALL `.float-score` elements:

```css
.float-score {
  --color-neg: rgb(255, 0, 0);
  --color-pos: rgb(255, 232, 132);

  font-family: "Penumbra Flare";
  font-size: 6rem;
  text-shadow:
    0px 0px 0.5rem #000000,
    0px 0px 1rem #000000,
    0px 0px 1.5rem #000000,
    0px 0px 2rem #000000;
}

.pos { /** Apply whenever the value of the float-score element is >= 0. */
  --neon-glow: var(--color-pos);
  color: var(--color-pos);
}

.neg { /** Apply whenever the value of the float-score element is < 0. */
  --neon-glow: var(--color-neg);
  color: var(--color-neg);
}


.neon { /** Apply as follows:
  `.float-score.original` -- Apply if negative AND .float-score.adjusted is ALSO negative
  `.float-score.complications` -- Never apply.
  `.float-score.adjusted` -- Apply if >= 0 AND > .float-score.original.
  */
  animation: neonGlow 2s infinite alternate cubic-bezier(0.455, 0.030, 0.515, 0.955);
}

@keyframes neonGlow {
  0%, 100% {
    --neon-glow-bright: oklch(from var(--neon-glow, #FFFFFF) clamp(0.88, calc(l + 0.35), 0.96) calc(c * 0.6) h);
  }
  0% {
    color: #FFFFFF;
    text-shadow: 0 0 0.625rem alpha(from var(--neon-glow-bright) / 0.8),
                 0 0 1.25rem alpha(from var(--neon-glow-bright) / 0.8),
                 0 0 1.375rem alpha(from var(--neon-glow-bright) / 0.8),
                 0 0 2.5rem alpha(from var(--neon-glow) / 0.8),
                 0 0 3.75rem alpha(from var(--neon-glow) / 0.8),
                 0 0 5rem alpha(from var(--neon-glow) / 0.5),
                 0 0 6.25rem alpha(from var(--neon-glow) / 0.5),
                 0 0 8.75rem alpha(from var(--neon-glow) / 0.5),
                 0 0 12.5rem alpha(from var(--neon-glow) / 0.5);
  }
  100% {
    color: var(--neon-glow-bright);
     text-shadow: 0 0 0.125rem alpha(from var(--neon-glow-bright) / 0.8),
                0 0 0.5rem alpha(from var(--neon-glow-bright) / 0.8),
                0 0 0.625rem alpha(from var(--neon-glow-bright) / 0.8),
                0 0 1.25rem alpha(from var(--neon-glow) / 0.8),
                0 0 1.875rem alpha(from var(--neon-glow) / 0.8),
                0 0 2.5rem alpha(from var(--neon-glow) / 0.8),
                0 0 3.125rem alpha(from var(--neon-glow) / 0.5),
                0 0 5rem alpha(from var(--neon-glow) / 0.5);
  }
}
```

#### `.playmat` element
- Remove the `border-radius` and `background` properties, as well as the `.playmat::before` pseudoelement
- Add `background-image: url(/assets/playmat.webp); background-size: cover; background-position: center;`

## Player Stake Modal
Please review the graphical guide I've created at `dev/Projects/Stake Modal.jpg`, then ask any clarifying questions you need to.
