# Pending Author Verification

Your TTS checklist for shipped work that still needs Save & Play / in-game confirmation. Issues listed here should be **Awaiting Author Review** in Linear.

**Marks** (prefix the `####` header):

| Mark | Who | Meaning |
| --- | --- | --- |
| **✅** | Author | Confirmed in TTS — agents remove on next inbox |
| **❌** | Author | Still broken (+ **Author Comment:**) |
| **⚠️** | Author | Bad expectations (+ **Author Comment:**) |
| **⏰** | Agent | Not ready to verify yet — fix is open in Linear / Focus; **do not** Save & Play for this row until the watch is cleared |
| **🚫** | Author | Irrelevant or obsolete - feature being tested is to be replaced by the Storyteller Dashboard; follow-up validation of this issue can be discarded (see **Author Comment**s for more details on how to handle the Linear issue) |

**Agent-assessment marks** (these follow any Author mark on the `####` header):

| Mark | Meaning |
| --- | --- |
| **🟢** | An agent can definitely validate this through deterministic gateway, state, object, UI-attribute, trace, or output checks. |
| **🔵** | An agent can test this well enough for this private hobby project and validate it with practical confidence, though the evidence is not absolute. |
| **🟡** | An agent can reduce the uncertainty, but an important human sensory or real-client check remains; the note under the header says exactly what you still need to validate. |
| **🔴** | The check is entirely human; the note under the header explains why and what you need to do. |

Unmarked = shipped (or verification gate) and waiting for your first pass. Agents add a new unmarked row and set Linear to **Awaiting Author Review** whenever they ship in-game code. They process your **✅** / **❌** / **⚠️** marks on the next inbox. A **✅** moves the Linear issue to **Fully Complete** by default, or **Complete (KEEP)** when its Linear history should be retained. Agent policy: [PENDING AUTHOR VERIFICATION.agent.md](PENDING AUTHOR VERIFICATION.agent.md).

Agents can now collect structured evidence with the opt-in harness in [PAV_AGENT_VERIFICATION.md](PAV_AGENT_VERIFICATION.md). It is inactive during ordinary play and only installs temporary trace wrappers between an explicit start and finish/stop.

Some rows cover two or three issues that are tested together (the header lists every id). Mark such a row **✅** only when every step passes; otherwise mark it **❌** and say which step failed.

---

## Outstanding

#### 🟡 Minor Project montage and manual effects

Linear is at its issue limit. Related to TOR-37.

> **Agent assessment** - Browser and Lua tests cover classification, card order, timing and duplicate effects. Check the reading pace and fades with players on a live table.

1. Use the updated Companion and Dashboard with a test save after Save & Play. Mark two PC Projects Minor and leave a third as Spotlight. Refresh Scenes and expand Minor Projects. Only the first two should be inside.
2. Broadcast the package. Check that longer cards stay up longer, that the last card fades away, and that the sheets stay unchanged. Try an individual Minor replay as well.
3. Click Apply effects. Check the Complications and Page 5 entries. Save and reload, then replay a card if available. No effect should be awarded twice.
4. With fresh Projects, apply effects first. Both cards should still be queued and play normally. Spotlight and Cornerstone should still work individually.

#### 🟡 Project Broadcast timing and early Dismiss

Linear could not open a new issue because the workspace is at its issue limit. Related to TOR-37.

> **Agent assessment** - Automated checks cover a slow first frame, pending commands, early Dismiss and failed writes. Only a live table can confirm whether players see a smooth fade.

Restart the Dashboard and use Save & Play on a test save. On Scenes, Broadcast a Launch with a Deck effect and a Page 5 entry. Check that the whole fade finishes before the sheet changes. Dismiss once the sheet settles and watch the fade out. Repeat with an early Dismiss and verify the effect applies once. Try a Rush or completion followed by a Launch and check for leftover text.

#### 🟡 TOR-95 — Play as NPC can switch NPCs without restoring the PC

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Players & Connection: “Play as NPC switch keeps the PC hidden and Discipline cards in storage.” Related to TOR-95 (Play as NPC). From Storyteller Dashboard pin 7.

> **Agent-assessment note:** Assigning a second NPC used to run the full Unassign restore, which put the PC figurine, sheets, and Discipline cards back before hiding them again. After Save & Play you still need to watch the table during that switch.

**How to verify:** Save & Play. Assign a seated player to an NPC, then assign that same player a different NPC without clicking Themselves or Unassign. The PC figurine and PC sheets should stay off the table, and that player's Discipline cards should stay in storage. The NPC sheet and figurine should change to the new NPC. Only Unassign or Themselves should bring the PC and cards back.

#### 🟡 TOR-37 — Private note window sits below the time overlay

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under UI & HUD: “Private note window sits off the top of the screen.” Related to TOR-37 (UI and HUD panels). From Storyteller Dashboard pin 6.

> **Agent-assessment note:** The live Orange note window was open with offset 0 190, which Tabletop Simulator treats as 190 pixels up. After Save & Play you still need to click the box and type, because keyboard focus is a human check.

**How to verify:** Save & Play. Sit as a player and click the time and location overlay at the top of the screen. The note window should open fully on screen, below that overlay. Click the text box, type a few letters, and paste a short line. The letters should appear in the box, and WASD should not pan the camera while the box is focused. Confirm should then send the note as before.

#### 🟡 TOR-95 — NPC sheet Standard and Exceptional pools group in fives

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets: “NPC sheet Standard and Exceptional pools group in fives.” Related to TOR-95 (Play as NPC). From Storyteller Dashboard pin 5.

> **Agent-assessment note:** Fill tests now paint an Exceptional pool of eight as eight sequential dots, and they hide unused five-dot groups on Standard and Exceptional lines. After Save & Play you still need to look at those pool lines on the table. Health and Willpower stay one run of boxes.

**How to verify:** Save & Play. Play as an NPC with Difficulty 4, so each Exceptional pool is eight dice, and with a Standard pool of eight. Each of those lines should show five dots, a gap, then three dots. A Standard or Exceptional pool of six should show five, a gap, then one. Health and Willpower at the bottom of the left page should stay one run of boxes, with no gap after the fifth box.

#### 🟡 TOR-95 — NPC sheet notes and rules box fit, with no Ancilla hover

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets: “NPC sheet Roleplay Notes and Discipline rules box fit, drop blank lines, and drop the Ancilla hover.” Related to TOR-95 (Play as NPC). From Storyteller Dashboard pin 4.

> **Agent-assessment note:** Fill tests confirm power names no longer carry hover text, and Ancilla rules now sit on a hidden sheet field. After Save & Play you still need to look at the right pane, click a long power, and hover an Ancilla name.

**How to verify:** Save & Play. Play as an NPC with a long Roleplay Notes block, a long Discipline power, and an Ancilla power. The notes on the right should shrink to fit the remaining page instead of spilling or cutting off at a large font. Click a power whose rules used to show blank lines between paragraphs. The rules box should keep a single line break between sections, and the text should shrink so Description, System, and Duration all stay inside the box. Hover the Ancilla power name: no rules tooltip should appear. Click that same name: the box should still show that NPC’s own Ancilla rules in System.

#### 🟡 TOR-835 — Seat sync no longer raises every signal fire

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Table Objects: “Seat presence sync raises every signal fire.” Related to TOR-835 (Signal flame jumps the second time it is lit). From Storyteller Dashboard pin 3.

> **Agent-assessment note:** Live TTS reproduced the fault: `O.reconcilePcSeatHiddenObjectsFromState` restored every parked flame to y 7.85 from the hide snapshot. After Save & Play you still need to watch the flames on the table.

**How to verify:** Save & Play. Make sure every signal flame is down. Then do something that resyncs the seats, such as changing a player's present/absent toggle or applying a scene. Every flame should stay down. Click one player's candle: only that flame should rise.

#### 🟡 TOR-782 — Project Broadcast timing logs follow Verbose Logging

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under UI & HUD: “Project Broadcast Verbose Logging timestamps.” Related to TOR-782 (Verbose Logging). From Storyteller Dashboard pin 2.

> **Agent-assessment note:** Unit tests confirm the Broadcast flow stays quiet with Verbose Logging off and prints `[ProjectBroadcast]` blocks when it is on. After Save & Play you still need to Broadcast and Dismiss a Project result and read the TTS console.

**How to verify:** Save & Play. Leave **Verbose Logging** off, Broadcast a Project result from the Dashboard Rolls strip, then Dismiss it. The TTS console should stay free of `[ProjectBroadcast]` lines. Turn **Verbose Logging** on in the Storyteller Debug panel, Broadcast again, wait for the overlay to finish fading in, then Dismiss. The console should show timestamped blocks for the show, the FadeIn follow-up (including any `Sync.player` or sheet mirror), the Dismiss, and the FadeOut Dashboard push. Each line should say how long that step took.

#### 🟡 TOR-95 — NPC sheet Duration sits at the bottom of the rules box

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets: “NPC sheet Duration line stays on the bottom of the rules box.” Related to TOR-95 (Play as NPC). From Storyteller Dashboard pin 14.

> **Agent-assessment note:** Duration was a child of the rules-box vertical list, with the same reserved height as System, so it landed mid-box. After Save & Play you still need to click a power on the table and look at where Duration sits.

**How to verify:** Save & Play. Play as an NPC who has Discipline powers. Click a power whose rules include a Duration line, especially one with a longer System paragraph. The Duration line should sit on the bottom edge of the black rules box. It should not sit in the middle of the box, and it should not overlap the System text.

#### 🟡 TOR-95 — Play as NPC overlays follow the NPC’s Hunger and Conditions

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Players & Connection: “Play as NPC keeps Hunger, impairment, frenzy, and stain overlays, keyed to the NPC.” Related to TOR-95 (Play as NPC). From Storyteller Dashboard pin 13.

> **Agent-assessment note:** Overlay reconcile now reads the portrayed NPC’s trackers and conditions, and the Dashboard hunger droplet uses that NPC’s Hunger. After Save & Play you still need to watch the player’s screen overlays and hunger smoke.

**How to verify:** Save & Play, then restart the Storyteller Dashboard. Seat a player and Play as NPC with a vampire whose Hunger is 4. That player’s Hunger overlay and hunger smoke should match the NPC, not the player’s own Hunger. On the Dashboard, that seat should show the same Hunger 4 frenzy droplet a PC at Hunger 4 would show. Raise the NPC’s Health damage until Health is full, or add a stain, or turn Frenzy on for that NPC: the matching impaired, stain, or frenzy overlay should appear for that player. Then put the player back to Themselves. The overlays and smoke should return to the player’s own Hunger and Conditions.

#### 🟡 Willpower Refresh says “1 point”

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under UI & HUD: “Willpower Refresh overlay says 1 points.” From Storyteller Dashboard pin 10.

> **Agent-assessment note:** The overlay now chooses “point” or “points” from the heal amount. After Save & Play you still need to watch a session-start refresh where someone heals exactly 1.

**How to verify:** Save & Play. Advance into a new session so the Willpower Refresh overlay appears. If a character heals exactly 1, that line should read “heals 1 point of superficial Willpower damage.” A heal of 2 or more should still say “points.”

#### 🟡 Private notes to the Storyteller

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under UI & HUD: “Private player notes to the Storyteller.” From Storyteller Dashboard pin 9.

> **Agent-assessment note:** The per-seat HUD window, save-backed note list, Dashboard pulse, hold-to-dismiss, and Open Log panel are in place. After Save & Play you still need to send a note from a player seat and watch it on the Dashboard.

**How to verify:** Save & Play, then restart the Storyteller Dashboard. Sit as a player and click the time and location overlay at the top of the screen. A note window should open near the top. Clear and Confirm should stay grey until you type. Cancel should close the window and keep the typed text if you open it again. Confirm should clear the box, show a green “The Storyteller has received your message” line, then hide the window after a couple of seconds. On the Dashboard Scenes tab, that player's portrait should show a pulsing box in their color with the note. Hold the dismiss button until it fills; the box should go away. Right-click that seat, choose Open Log: a list of that player's notes should appear to the left of the Broadcast panel, newest first.

#### 🟡 Signal fire acknowledge

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Table Objects: “Signal fire two-step Storyteller acknowledge.” From Storyteller Dashboard pin 7.

> **Agent-assessment note:** The flame hide/restore path, owner-only visibility catalog, and Dashboard green icon are in place. After Save & Play you still need to watch the flame on the table and the Dashboard icon.

**How to verify:** Save & Play. Sit as a player and click that seat’s signal candle. The flame should rise, and only the Storyteller and that player should see it. On the Dashboard Scenes tab, click the flame over that seat once: the flame should drop to just under the table surface, and the Dashboard icon should turn green. Click the green icon again, or have the player click the candle again: the flame should disappear as it used to when a signal was put out.

#### 🟡 Desire field styling after character sheet refresh

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets: “Desire field styling after character sheet refresh.” Related to TOR-97 (Desires on page 1). From Storyteller Dashboard pin 1.

> **Agent-assessment note:** The sheet script now writes the saved Desire text, then restyles from whether that text is empty. After Save & Play you still need to look at the Desire box on a player sheet.

**How to verify:** Save & Play. Open a player sheet whose Desire already has words. The Desire box should show cream bold text on black. Clear that Desire and click out of the box: the empty italic grey look on dark red should return. Change something else on that sheet so the page refreshes, such as a Health box, and confirm the Desire box still matches whether it has text.

#### 🟡 Project Broadcast smoothing: snapshot push, fade hold, Dismiss

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under UI & HUD: “Project Broadcast lag: push Projects snapshot and keep fade hold.”

> **Agent-assessment note:** Unit tests cover the snapshot payload, the fade hold for completion and Rush overlays, and Dismiss without a Companion lookup. After Save & Play you still need to watch a real Broadcast fade in TTS.

**How to verify:** Restart the Storyteller Dashboard, then Save & Play. Open the Scenes tab. Broadcast a Project result, wait for the overlay to finish fading in, then Dismiss. The overlay should appear and leave without a long stall from the Dashboard asking Tabletop Simulator for the project list again. After a project change, Page 5 on the PCs tab should still show the current list. Do not Broadcast a real pending completion card just to test this if you would rather save those for the table.

#### 🟡 Condition sheet text keeps a leading minus without a stray character

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets: “Condition sheet text shows a stray character before a leading minus.” Related to TOR-785 (Complications pins: enhance re-prompt, leading minus, discard/negate clears conditions). From Storyteller Dashboard pin 1.

> **Agent-assessment note:** Unit tests confirm the sheet text no longer adds a hidden prefix. After Save & Play you still need to read the Condition on the character sheet.

**How to verify:** Save & Play. Broadcast a Project whose Complication applied **The Beast Insatiable**, or otherwise put that Condition on a seated player. Open that player's character sheet, page 2. The description should start with **-1 Hunger slaked**, with no extra character in front of the minus. You do not need to change the Google Sheet.

#### 🟡 Project Rush, completion Broadcasts, and end-date override

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets / Scenes: “Project Rush lifecycle, completion Broadcasts, and end-date override.”

> **Agent-assessment note**  The Companion, Dashboard and Lua checks cover the results and the save records. Save & Play is still needed to check text fit, red dots and save reloads at the table.

**How to verify**

1. In the local Companion, Rush an ongoing Project. The red dice tray should fade in before rolling. Each result should stay visible for about three seconds. Confirm should retain the roll. A tie should increase the next opposition bonus without a notice or Broadcast.
2. Try a Rush on someone else's Project. A failure should reduce single-Advantage and exhausted Stake automatically. You decide how to split smaller losses across multiple Advantages and apply all Background rating changes manually. Losing the last Stake should move the Project to Abandoned unless the Launch was a Critical Win.
3. Advance a Project with a manual end date. Check that you receive a separate notice when it clears. A Rush that reaches zero should complete the Project today and free its Stake.
4. After Save & Play, refresh the Dashboard Rolls strip. Broadcast the failure. Check the owner's portrait, the rusher's name, each damage share and red lost dots. Check both dates on an advance. Check the completion date and all Rewards, including blank lines, for both kinds of completion. The next Launch should show its usual Complications fields.
5. Dismiss the completion, save, reload and refresh. It should stay cleared. Loading an older save from before the Broadcast should make the card available again.

#### 🟡 TOR-808 — Onboarding bar can finish every remaining step at once

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under UI & HUD: “Onboarding bar Load remaining finishes every leftover step.” Related to TOR-808 (Intermission stays put until onboarding is finished). From Storyteller Dashboard pin 4.

> **Agent-assessment note:** The button is on the host onboarding bar. After Save & Play you still need to click it and watch the table finish loading.

**How to verify:** Save & Play. Load a session-start save so the onboarding bar is in the center of the host screen. Click **Load remaining** at the end of the second row. The remaining soundtrack packs should load, stored objects should come out, the HUD should refresh, and players should be seated, without clicking steps 1 through 9 one at a time. The bar should then disappear. If you already finished some packs, **Load remaining** should only do what is still left.

#### 🟡 TOR-95 — NPC sheet power names open a rules box

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets: “NPC sheet power, ritual, and ceremony names open a scrollable rules box.” Related to TOR-95 (Play as NPC). From Storyteller Dashboard pin 3.

> **Agent-assessment note:** Live sheet attributes already held the rules text while the box looked empty, so this pass is a layout check. After Save & Play you still need to click a name on the table and read the box.

**How to verify:** Save & Play. Play as an NPC who has Discipline powers, and if you can, one who also has Rituals or Ceremonies, plus an Ancilla power. Click a power name. A black box with a gold border should appear at the bottom right of the NPC sheet, under Roleplay Notes, sitting a little higher than the sheet’s bottom edge. It should show the power name in gold, the rouse number in red, the italic description, then System and Duration. Rituals and Ceremonies should also show Ingredients and Process. An Ancilla power should put that NPC's own rules text in System. The box itself should not act like a button. Hovering Exceptional Pools, Advantages, or other sheet labels should not show a power name or open the rules box. Only the power, ritual, and ceremony names should do that. Duration’s place on the bottom of the box is covered by the newer Duration check above.

#### 🟡 TOR-95 — Debug panel can force-repaint a seat's character sheet

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets: “Debug panel seat buttons force-repaint the active PC sheets or the NPC sheet.” Related to TOR-95 (Play as NPC). From Storyteller Dashboard pin 2.

> **Agent-assessment note:** The Debug panel now has a five-button row under Assume Connected. After Save & Play you still need to click a seat and confirm the sheet redraws.

**How to verify:** Save & Play. Open the Storyteller Debug panel. Under the Assume Connected seat buttons there should be a second row of the same five colors. Click one seated player's button. That player's character-sheet pages that are on the table should redraw. Then Play as NPC for that seat and click the same button. The NPC sheet should redraw. If that NPC sheet was never filled this session (for example after a fresh load), the game should say the fill is missing instead of painting a blank sheet.

#### 🟡 TOR-95 — Play as NPC parks Discipline cards and hides PC trait overlays

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Players & Connection: “Play as NPC keeps Discipline cards in storage and hides the PC’s Hunger, impaired, stain, and frenzy overlays.” Related to TOR-95 (Play as NPC). From Storyteller Dashboard pin 1.

> **Agent-assessment note:** Assign already stashed cards once, but a later seat-layout hand move dealt them back into the hand, and overlay reconcile never looked at Play as NPC. After Save & Play you still need to watch the cards and the player’s screen overlays.

**How to verify:** Save & Play. Seat a player whose Discipline cards are in hand. On the Storyteller Dashboard, Play as NPC for that seat. That player’s Discipline cards should go into their storage container and stay there, including after you change the table or otherwise refresh the seats. Then Unassign or choose Themselves. The cards should return to the hand. Overlay behavior while portraying an NPC is covered by the newer Play as NPC overlay check above.

#### 🟡 TOR-95 — Play as NPC takes the sheet out of storage, then paints it

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Players & Connection: “Play as NPC leaves the sheet in storage until first reveal, then paints after it is in the world.” Related to TOR-95 (Play as NPC).

> **Agent-assessment note:** The Brown failure left the NPC sheet in the bag, so paint had nothing to fill. Assign now still finds the seat when the PC pages are already parked, and it can take the NPC sheet out even if that player is not connected. After Save & Play, you still need to look at the filled NPC sheet and the restored PC sheet.

**How to verify:** Save & Play. On the Storyteller Dashboard, drag an NPC onto a seated player and confirm Play as NPC. The NPC sheet should come out of hidden storage, appear on that seat, and fill in. The console should not say the sheet never accepted paint. Then Unassign or choose Themselves. The player’s own sheets should come back with their usual text and dots, not a blank sheet. Unused NPC sheets for other seats should still be waiting in hidden storage until those seats are assigned.

#### 🟡 TOR-95 — NPC sheet uses yellow dots and the player-sheet layout

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets: “NPC sheet uses yellow dots, two-pool rows, and Kind power headers.” Related to TOR-95 (Play as NPC). From Storyteller Dashboard Scenes pin 8.

> **Agent-assessment note:** Fill tests now check yellow dots, two-column exceptional pools, Kind headers, and attack lines such as `Fists +0 (PHY)`. After Save & Play, you still need to look at a filled NPC sheet at the table.

**How to verify:** Save & Play. If Tabletop Simulator still has the old sheet, reload the save so the NPC tiles pick up the yellow dots. On the Storyteller Dashboard, Play as a Kindred NPC. The sheet should show yellow dots instead of bullet characters, Physical and Social on one row, Mental and Power on the next, Exceptional pools in two columns, and a **Disciplines** header with three power boxes to a row. Attacks should read like `Fists +0 (PHY)`. A werewolf sheet should say **Gifts**. A mortal sheet should say **Powers**.

#### 🟡 TOR-95 — NPC sheet Status, pools, and Trackers layout

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets: “NPC sheet Status labels, pool gaps, Kind power label, and Trackers at the bottom.” Related to TOR-95 (Play as NPC).

> **Agent-assessment note:** Fill tests now check the Kind power label and the XML layout ids. After Save & Play, you still need to look at a filled NPC sheet and confirm the Status names, pool gaps, inline exceptional dots, and Trackers at the bottom.

**How to verify:** Save & Play. If the NPC sheet still looks like the old layout, reload the save. On the Storyteller Dashboard, Play as a Kindred NPC such as Priest. The Status names should read in full, for example **Sabbat Status** on the left and **Nosferatu Status** on the right, with the two rows balanced about the page center. Standard Pools and Exceptional Pools should leave a gap after every fifth yellow dot. The fourth Standard Pool should say **DISCIPLINES**, matching the Disciplines header below. Exceptional Pool dots should sit on the same line as names such as **Stealth**. Trackers should sit at the bottom of the left page, under Special Abilities.

#### 🟡 TOR-95 — NPC sheet trackers follow the Dashboard

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets: “NPC sheet Hunger, Health, and Willpower follow live Dashboard trackers.” Related to TOR-95 (Play as NPC).

> **Agent-assessment note:** Live Orange was playing Lorenza Giovanni with Hunger 3 on the Dashboard, while the NPC sheet still showed one Hunger. Fill tests cannot paint the live sheet. After Save & Play, you still need to click the NPC trackers and look at the sheet.

**How to verify:** Save & Play. On the Storyteller Dashboard, Play as a Kindred NPC whose Hunger is not 1, such as Lorenza Giovanni if her Hunger is 2 or 3. The NPC sheet Hunger dots should match the Dashboard. Click Hunger, Health, or Willpower on that NPC’s Dashboard tracker. The NPC sheet should change with those clicks.

#### 🟡 TOR-95 — NPC sheet shows long Discipline, Ritual, and Ceremony lists

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets: “NPC sheet power cells stop at six names.” Related to TOR-95 (Play as NPC).

> **Agent-assessment note:** Fill tests now show seven Discipline names and eight Ceremony names, including Bind the Spirit and Ex Nihilo. After Save & Play, you still need to look at Lorenza Giovanni’s Ceremonies on the NPC sheet.

**How to verify:** Save & Play. Play as Lorenza Giovanni. Her Ceremonies block should list all eight powers, including **Bind the Spirit** and **Ex Nihilo**, in two columns. A Discipline with seven powers should show all seven names.

#### 🟡 TOR-95 — NPC sheet UI is private to Black and the owning seat

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets: “NPC sheet UI visible only to Black and the owning seat.” Related to TOR-95 (Play as NPC). Host was left out so you can test visibility by changing color.

> **Agent-assessment note:** The visibility string is set in the NPC sheet script and again when the sheet is painted. After Save & Play, you still need to change your color and confirm which sheets you can read.

**How to verify:** Save & Play. Assign Play as NPC to a seated player. Sit as Black: you should see that NPC sheet. Change to that player’s color: you should still see it. Change to a different player color: the NPC sheet text should disappear.

#### 🟡 TOR-95 — Play as NPC no longer errors while the sheet leaves storage

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Players & Connection: “Play as NPC logs a null-reference error while the sheet leaves storage.” Related to TOR-95 (Play as NPC).

> **Agent-assessment note:** Live probes showed the error when paint ran as soon as storage released the sheet. After Save & Play, an agent can assign again and watch the console; you still need to confirm the filled sheet looks right at the table.

**How to verify:** Save & Play. On the Storyteller Dashboard, drag an NPC onto a seated player and confirm Play as NPC. The console should **not** show `Object reference not set to an instance of an object` after that seat’s discipline cards are stashed. The NPC sheet should still appear filled, and Unassign / Themselves should still put the player back.

#### 🟡 Play as NPC hides N/A sheet fields and can show a Discipline attack bonus

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Foundation & Tooling: “Treat sheet N/A as an inapplicable cell, and allow attack bonuses to name a pool or Discipline.” Related to TOR-95 (Play as NPC).

**How to verify:** Save & Play. On the Storyteller Dashboard, Play as NPC with a mortal whose sheet uses `N/A` for Powers and elder notes, such as Abbas Faruk. The NPC sheet should hide Powers and those notes instead of printing `N/A`. Then Play as an NPC whose Powers include Potence and whose attack is written like `Fists (Prowess)=Brawl+Potence`. That attack should show the Potence dots as its bonus. Fourteen catalogued NPCs currently have a Prowess attack but no Potence on the row, so the Full build warns and uses a bonus of 0 until those Powers are filled in.

#### 🟡 TTS 2.0 session intro - character captions, session number and title

**How to verify**

1. Save & Play on this branch. From Intermission, turn off Quick Transition and advance to Play for Session 6. The first portrait should appear as the intro music starts. All five captions should fade in and move in order.
2. Watch the last two shots. The number and title should each grow as they appear, with their backgrounds already moving. The background grow now starts one second later than before, so each background should look less far along when its image fades in. Check for hitches or drift against the song. The screen should fade to black at the end of the song, then reveal the table and restore the Storyteller controls.
3. Return to Intermission and repeat with Quick Transition on. Only the blackout should play. No portraits, title or intro music should appear later.

#### 🟡 Project Launch Broadcast shows the real pre-Deck roll and Deck score, with Complications under Adjusted Outcome

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under UI & HUD / TOR-796: “Project Launch Broadcast: initial result and Deck score wrong after a Deck.” Related to the Dashboard Project Launch Result Broadcast row below.

**How to verify:** Redeploy the Companion worker, restart the Storyteller Dashboard, then Save & Play. On the Companion, fail a Launch roll, press **Complicate**, finish the Deck of Complications, and settle the project (Launch, or Critical Win). On the Dashboard Rolls strip click **Broadcast**. The overlay should show the original roll (for example FAILURE −2) on the main result line, then “invoked the Deck of Complications”, a Final Score equal to the Deck’s points (for example +2), and an Adjusted Outcome that differs from the original. Directly under Adjusted Outcome you should see a centered gold italic “Complications:” header (same look as the “invoked the Deck…” line) followed by the queued effects, and “Project Launched!” with the dates should come after them. A project that never used the Deck should show no Complications block and no Deck section. Projects whose Deck finished before this fix may fall back to the Deck’s saved target; if one still shows matching numbers, re-run that Launch.

#### 🟡 Onboarding soundtrack packs skip to Other Bundles while emitters are cold

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Soundscape & Audio: “Onboarding soundtrack packs skip to Other Bundles while emitters are cold.” Related to TOR-811 (session-start stored objects) and the soundtrack pack split on the onboarding bar.

**How to verify:** Save & Play, then load a fresh session-start save (9001). Connect a player. The first lit onboarding button should be **1 · Location A**, not **6 · Other Bundles**. Click through **1**–**6** one pack at a time; only the next pack should light up. After **6 · Other Bundles**, the Dashboard should not show the “Soundscape emitters restored incompletely” notice, and the TTS console health line should not list a wall of `tag missing` problems.

#### 🟡 TTS Project end dates ignore incrementNum, and a reloaded older save keeps stale Projects

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets / TOR-38: “TTS Project end dates ignore incrementNum; Dashboard re-sends Project mirrors an older save rolled back.”

The live game was repaired on Dec 19 (Iron Praxis now ends Oct. 14, Solidify control Jan. 13, 2027). That repair is only in memory until you save the game. The lasting fix makes the Dashboard compare every Companion Project with the copy in TTS each time it connects or a game loads, and re-send any that differ.

**How to verify:** Save the game once so the repaired dates are kept. Redeploy the Companion worker (the FULL build does this), restart the Storyteller Dashboard, then Save & Play. On character sheet Page 5 and in the Dashboard's due-dates list, check that “Investigate the Iron Praxis Alarm” ends about Oct. 14, 2026 and “Solidify control over the criminal underworld” about Jan. 13, 2027. “Find Deep Six's Haven” (already past its end date on the Companion) should leave Page 5. Then test the repair itself: load an older save from before Dec. 19 with File → Load, wait a few seconds for the Dashboard to notice the load, and confirm those two end dates come back correct without touching the Companion. Finally, jump the present-day clock forward by one of a Project's steps and confirm its Project Die drops by one.

#### 🟡 Player roll dialogue green outline when ready to roll

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Dice & Rolls: “Player roll panel bright green outline when ST sets difficulty.”

**How to verify:** Save & Play. On the Storyteller Dashboard, open a Standard roll for a PC and leave difficulty unset — that player's roll dialogue should look normal (black outline). Set a difficulty — the dialogue should gain a bright green outline while they can still roll. After they toss (or the roll leaves the ready-to-roll phase), the green outline should go away.

#### 🟡 Page 3 load spam — “resources owned by different scripts”

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets / TOR-38: “Page 3 sheet spam: resources owned by different scripts on load.” Related to TOR-830 (StatMod on page 3).

**How to verify:** Get Objects has run and Page 3 stubs are on disk (`Lord Lucien - p.3.d405a8.lua` → `require("ui.ui_csheet_page3")`; `fix-stubs` already OK). **Save & Play once** while the TTS Objects panel stays populated. Confirm Lucien Page 3’s live script mentions `JSON.decode` / bare `playerID` (not `listsFromGlobal(stats, mechanics)`). File → Load a fresh 9001 save: no `resources owned by different scripts` spam on Page 3; Backgrounds / Merits / Flaws still fill the columns.

Reload the TTS Tools extension (or reinstall from the latest tts-tools build) so Save & Play always runs Get Objects first — that stops the empty-panel miss from happening again.

#### 🟡 Companion lasting SoT — ongoing Projects on sheet Page 5 + stake dots

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets / TOR-38: “Companion lasting SoT for Projects sheet mirror” (and “Sheet Page 5 projects appear only after Launch Broadcast”).

**How to verify:** Redeploy / restart the Companion worker and restart the Storyteller Dashboard, then Save & Play. On the Companion, press **Launch** after stakes (or Critical Win Confirm with no extra stake) for a PC project with Advantage stakes — Page 5 and coterie stake dots must still be empty. On the Dashboard Rolls strip, click **Broadcast**, then dismiss. That PC’s sheet Page 5 should now show the project, and Page 3 / the coterie page should show the stake dots. Change the project on Companion Admin (title or stakes) — after Dashboard sync, the sheet should update. Complete or Abandon on Companion — the Page 5 card and stake dots should clear. An NPC project only revealed to a PC (no stake from them) must stay off their Page 5. Dashboard Page 5 stays view-only.

#### 🟡 Project Launch Result Broadcast (overlay + Deck automations + DEBUG fixtures)

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under UI & HUD / TOR-796: “Dashboard Project Launch Result Broadcast,” and under Foundation & Tooling / TOR-30: “DEBUG.testProjectBroadcast fixtures.”

**How to verify:** Restart the Companion worker and the Storyteller Dashboard, then Save & Play so Global UI includes the project overlay and the passive Broadcast push. Confirm session start no longer stutters while the Dashboard is open (the Rolls strip must not executeLua on a timer to read Broadcast completion). Fast overlay/layout check (no Companion needed): in the TTS console run `DEBUG.testProjectBroadcast()` to list fixture keys, then e.g. `DEBUG.testProjectBroadcast("criticalWin")`, `DEBUG.testProjectBroadcast("abandoned")`, `DEBUG.testProjectBroadcast("deckEmpty")`, `DEBUG.testProjectBroadcast("deckRescue")` — each should show the all-player overlay as if you pressed Broadcast. Dismiss with `DEBUG.testProjectBroadcast("dismiss", "deckRescue")` (or the key you just ran). Keys with real Deck helpers change that seat (Hunger / Conditions / XP / Willpower). Full Companion path: settle a Launch each of these ways and confirm the Dashboard Rolls strip lists it under “Project Launch ready to broadcast” (Companion Launch / Confirm / Abandon alone must not show the overlay, apply Deck helpers, or put the project on Page 5): (1) Critical Win Confirm with no stake → Launched (or “Project completed on …” if the end date is already past); (2) Win → stake → Launch; (3) Fail → Abandon → Collapsed; (4) Fail → Deck → Win → Launch (post-launch Deck section + effects list); (5) Fail → Deck → Abandon with queue effects still pending. Click **Broadcast** — the overlay stays up for everyone, any Deck Conditions / Hunger / trackers / XP apply then, and a launched Project appears on that PC’s Page 5 (and coterie dots if coterie stake was used). The button stays lit until you click **Dismiss broadcast**, which hides the overlay and clears the strip row. Save after Broadcast/Dismiss, then load an **older** save from before that Broadcast — the strip should offer Broadcast again, because the TTS JSON save (`gameState.projectLaunchBroadcasts`) is the only completion authority (Companion cannot override it; the Dashboard only mirrors that map from passive console tags).

#### 🟡 Character sheet pages stay locked while clickable

Linear could not open a new issue for this. The workspace is at its issue cap. After Fully Complete issues are cleared, this check can get its own number. It follows the Character Sheets epic (TOR-38) and is related to TOR-774 (sheets clickable while locked).

**How to verify:** Save & Play. At the Brown seat, open several character sheet pages and try to pick them up — they should stay locked in place while the page-turn edge clicks still work. Turn pages away and back, then try to pick them up again. Spot-check one other seat the same way.

#### 🟡 CSHEET display panel broadcast from seat stack

Linear could not open a new issue for this. The workspace is at its issue cap. After Fully Complete issues are cleared, create under Character Sheets / TOR-38: “CSHEET display panel solid fills + Broadcast when playing as NPC.”

**How to verify:** Save & Play so the object XmlUI changes load. On the Storyteller Dashboard Scenes tab, left-click a seated PC portrait — a Broadcast form should sit above the usual tracker controls. Type a title and/or body, click BROADCAST — that player should see the text on their character-sheet controls display panel in TTS on a solid red then black background (no textured bg images), and their camera should snap to the default seat view. Click HIDE (or have the player click the panel) and it should disappear. SAVE a message, pick it from the dropdown, then DELETE it — the list should update. CANCEL only closes the seat stack and does not write to TTS. Separately: assign a PC to play as an NPC, then left-click that seat — the Broadcast form for that player should open (with the NPC trackers overlay), not only the NPC trackers.

#### 🟡 Hunger Sensitivity mechanic + seat hunger-frenzy cues

Linear could not open a new issue for this. The workspace is at its issue cap. After Fully Complete issues are cleared, this check can get its own number. It follows the Character Sheets epic (TOR-38).

**How to verify:** Save & Play so the HungerSensitivity mechanic is registered. On the Storyteller Dashboard Scenes seat strip, set a PC's Hunger to 4 — a red droplet with a white **4** should sit on that seat portrait, the three wound/smell/taste lines should show permanently above Desire (same size as Desire text), and the portrait should have a pulsing red inner glow. Raise Hunger to 5 (or set Hunger to 4 and turn on HungerSensitivity for that PC) — the four-line list that also includes Fail a Rouse Check should appear, and the glow should match Hunger 5. At Hunger 3 with HungerSensitivity on, the three-line list and Hunger-4 intensity glow should appear; without that mechanic at Hunger 3, the cues and high glow should stay off.

#### 🟡 Rewrite character sheets on Seat Players, not after the intro

Linear could not open a new issue for this. The workspace is at its issue cap. After Fully Complete issues are cleared, this check can get its own number. It follows TOR-38 (character sheets).

> **Agent-assessment note:** The move is in the scripts. You still need to feel whether the table keeps moving when the intro ends, and to look at the sheet dots.

**How to verify:** Save & Play a session-start save. Run Load Bundles, Place Stored, and Refresh HUD, then click **4 · Seat Players** and wait until the bar goes away. The open sheets should show their dots. Start the session and let the intro finish. The table should continue into the willpower notice without freezing. A character who had superficial Willpower damage should show that damage healed. The gold Daysleep Refresh button should still heal Willpower, and it should not rewrite every sheet.

#### 🟡 TOR-95 · Permanent and temporary Roleplay Notes

> **Agent-assessment note** Browser and sheet-fill tests cover both fields. The player sheet still needs a visual check in TTS.

**How to verify** Restart the Dashboard. In Scenes, right-click a named NPC, open Stats, and save two lines under Roleplay Notes. Drag that NPC onto a seated player. Edit the permanent text, add a temporary instruction and confirm. The player sheet should show the edited text first and the instruction below. Assign the NPC again and check that only the permanent text returns. Repeat with a generic NPC and switch tiers before confirming.

#### 🟡 Assigning an NPC puts their sheet in front of the player

Linear could not open a new issue for this. The workspace is at its issue cap. After Fully Complete issues are cleared, this check can get its own number. It follows TOR-95 (Play as NPC).

> **Agent-assessment note:** Live cold-bag assign on Brown left the sheet blank before this fix; warm Pink painted. The retry path is in scripts. You still need Save & Play, then a first assign of the session on a seat whose NPC sheet was still in the bag.

**How to verify:** Restart the Storyteller Dashboard, then Save & Play so the NPC sheets start in the storage bag. Assign an NPC to a connected player and type roleplay notes in the confirm dialog. The "could not be filled" notice should stay away. That seat's wide NPC sheet should appear with the character's name, pools, and your notes — not the blank template. Put them back to Themselves and the NPC sheet should leave.

#### 🟡 Disconnected player's objects stay in the storage bag

Linear could not open a new issue for this. The workspace is at its issue cap. After Fully Complete issues are cleared, this check can get its own number. It follows TOR-811 (objects stored in the hidden-storage bag).

**How to verify:** Save & Play with at least one player disconnected and Assume Connected off. Let the startup sequence finish, including Place the stored objects if that bar is up. The console line should say it left that seat's objects in the bag, not "Left 0". That player's character sheet, and the rest of their seat objects, should stay in the storage bag. A connected player's open sheet should come out. When the disconnected player connects, their sheet should come out then.

#### 🟡 Pink tarot deck drops onto the drawer

Linear could not open a new issue for this. The workspace is at its issue cap. After Fully Complete issues are cleared, this check can get its own number. It is related to TOR-790 (right-click consult).

You need to watch the deck fall. The height is not something the dashboard shows.

**How to verify:** Save & Play. On the Pink seat, show the tarot drawer and wait for it to finish sliding out. The deck should start above the drawer and drop onto it. Right-click the tarot control so the top card is revealed. The deck should drop the same way, and the card should start higher and drop onto the deck.

#### 🟡 TOR-835 — Signal flame jumps the second time it is lit

You need to see the flame. The remembered position is not something the dashboard shows.

**How to verify:** Save & Play. Click a player's signal candle so the flame appears. Note where it sits. Click again to put it out, then click a third time to light it. The flame should come back to the same place.

#### 🟡 TOR-834 — Present NPC seat lights stay in storage

An agent can read `DEBUG.npcSeatLights()` if you paste it. You still need to see the beams beside the chair.

**How to verify:** Save & Play. Seat an NPC at the current table and mark them present. Both of that seat's lights should leave the storage bag, appear beside the chair, and turn on. Mark them out of the scene and the seat should go dark. In the host console, `lua DEBUG.npcSeatLights()` should show those lights as in the world and not contained while the NPC is present.

#### 🟡 TOR-833 — Player Standard rolls can be thrown before a difficulty

**How to verify:** Save & Play. As a player, click the Normal dice bag to start a Standard roll before the Storyteller picks a difficulty. Add dice, turn on Blood Surge if you want, add a Rouse check, and roll. Take Half should stay grey until a difficulty is set, and it should stay off entirely while Blood Surge is on. The big result announcement should not appear. On the Storyteller Dashboard, set a difficulty for that roll. If the dice are already down, the win or failure should be scored against that number. If Willpower reroll is still available, the announcement waits until you confirm or finish the reroll. If nothing is left to decide, the announcement should come up on its own. Start another Standard roll, set the difficulty before throwing, and confirm Take Half is usable as long as Blood Surge is off.

#### 🟡 TOR-832 — Apply the web Deck of Complications queue in TTS

> **Agent-assessment note:** The local Worker and Dashboard passed the finished-game handoff. The Lua test applied Willpower damage and XP once, even when a partially applied result was retried.

**How to verify:** Once the updated Companion is running, restart the Storyteller Dashboard and use Save & Play. Finish a game with **A Matter of Pride** in the queue. Click **Apply** for that game on the Dashboard. Confirm the roll margin changes and the PC's sheet shows one point of Aggravated Willpower damage for Base or two for Enhanced. Check the Tabletop Simulator console for the matching broadcast. For **Ennui**, check that the Humanity track shrinks for the duration of the Condition.

After updating the Companion and restarting the Storyteller Dashboard, use Save & Play. Finish a web Deck of Complications game with Prolonged Absence targeting a Minor benefit. Apply it from the Dashboard. Confirm that the Condition gives the numbered expiry Session and that the benefit is unavailable while the Condition is active. Remove the Condition or reach its expiry and confirm that the benefit returns. Apply a game that delays or advances a PC Project and check that the Tabletop Simulator broadcast gives both end dates.

#### 🔴 TOR-831 — Chronicle snapshot sends Background/Merit category and skill specialties

**How to verify:** Save & Play so the projects snapshot includes advantage `category`. Restart or refresh the Storyteller Dashboard so it can push a live chronicle snapshot. On the companion Project Dashboard, open a Submitted project as Storyteller. In the Skill dropdown, a skill that has specialties should list them after the rating (for example Investigation (2) (Dead-Reckoning)). In the Advantage dropdown, Backgrounds should sort above Merits, and Merits should look italic and a bit dimmer.

#### 🟡 TOR-830 — StatMod, a Willpower reroll link, and No Resonance

An agent can check the id parsing. You still need to see the sheet dots, the resonance tag, and a Willpower reroll in TTS.

**How to verify:** Save & Play, then load the chronicle save you already have. On the Storyteller Dashboard, open a seat that has a resonance and add a Condition whose mechanic is No Resonance. The resonance tag and any dyscrasia should leave the character sheet. The resonance grid should still show the stored resonance, with a note that it is not on the sheet. Remove that Condition and the tag should come back. Add a Condition with the custom mechanic `StatMod:Awareness:-2`. Two Awareness dots should show as disabled and should not count, and they should return to normal when you remove the Condition. A bonus such as `StatMod:politics:2` should add two white temporary Politics dots. `StatMod:resolve:half` should disable half of Resolve, counting temporary dots and rounding up, and Willpower should drop by that same amount. `StatMod:stamina:zero` should disable every Stamina dot and drop Health by that same amount. Launch rolls at the Discovery District should gain 2 dice from `RollMod:launch:2`. A Willpower reroll limit of 2 is now `WPRerollLimit:2`, and a session-start refresh of 1 is `WPRefresh:1`. For a character with more than one Status, `StatMod:Status:Camarilla:+1` should move only the Camarilla Status dots. Add `WPRerollLink:` plus another character's key, such as `WPRerollLink:aishe`, then spend Willpower to reroll. The named character should take one superficial Willpower damage. The mechanic list should no longer offer Major Claim: West Queen West, Major Claim: Dupont by the Castle, Oracular Static, or a separate Blood Potency +1 entry. Those are now `StatMod:politics:2`, `StatMod:etiquette:2`, `StatMod:awareness:-2`, and `StatMod:bloodPotency:1`. Take the table to Dupont by the Castle. A character who has Blood Potency should gain one dot from the district. A character with no Blood Potency rating should not gain a tracker.

#### 🟡 TOR-829 — Mechanic map is no longer called a list of Conditions

An agent can confirm the saved names after a load. You still need to see the live seats and the dashboard labels.

**How to verify:** Save & Play, then load the chronicle save you already have. Seats that had frenzy, a blindfold, torpor, or a location effect should still have them. On the Storyteller Dashboard Scenes tab, the scene list is labeled Mechanics, and a district or site that carries an effect still shows it. Open roll options during a roll: the toggles are labeled Roll mechanics, and Apply still changes that roll. Add a sheet Condition that names a mechanic, remove the card, and confirm that mechanic turns off only when the card owned it.

#### 🔴 TOR-828 — Companion always uses tts-tr (no session= in the address)

**How to verify:** Publish the companion (FULL or `player-map:publish`) and restart the Storyteller Dashboard so the hard-coded push is live. In a fresh browser with no site data, open the companion with no query string, pick a character, and confirm the address gets `user=` but not `session=`. Open Project Dashboard and a project as Storyteller: skills / advantages / present day should still load after a chronicle push. Dashboard “open project” links should work the same without `session=` in the URL.

#### 🔴 TOR-826 — Dashboard Apply for web Deck of Complications

**How to verify:** Save & Play so the Global apply command (and the companion-snapshot fallback) is loaded, then restart the Storyteller Dashboard so the Apply API fix is live. For the finished Black Caesar game already on the Rolls panel, click Apply. Success: you either see a clear error dialog, or the total lands in TTS (margin/broadcast) and the finished line disappears. If Apply used to seem to do nothing, that silent path is what this pass is checking.

#### 🔴 TOR-827 — Companion Storyteller login for Games

**How to verify:** Open the player companion, choose Storyteller on the login screen (or use `?user=storyteller`), open Games from the top-right control. If any decks are open or finished, they should all be listed. Opening one should put you on the Storyteller board for that game (enhance / negate / Confirm End controls), not as a watcher.

#### 🟡 TOR-824 — Theme loop stays in the session-start save

> **Agent-assessment note:** The object is in save 230 and the catalog points TR_Loop at it. You still need to hear the loop through onboarding, because the bundle link is empty until the full build uploads it.

**How to verify:** Close Tabletop Simulator. If it asks to save the open table, choose no. Saving the open table would overwrite the theme emitter that was written into save 230 on disk. Run a full build. When the asset review sheet adds a row for the new theme bundle, leave it blank or set Keep. Do not mark it Prune. Load the new session-start save. The theme loop should already be playing on the four onboarding buttons, and it should keep playing through Load Bundles and Seat Players without stopping and starting again. A later session start should play Session Starter 1 through 15. There is no Session Starter 16. The theme bundle needs a looping effect named silent in the first slot, and a looping effect named exactly TR_Loop.

#### 🔴 TOR-823 — Double-click a character sheet to look closer

> **Agent-assessment note:** Whether the second click looks down onto the page from the lower point is something you have to see. The script keeps the sheet camera's distance and only lowers the height it looks at.

**How to verify:** Save & Play, then open a character sheet so two pages sit side by side. Left-click once in the middle, where the pages meet. The view should move to that seat's usual sheet camera. Left-click that same middle twice, quickly. The view should drop down to look at the sheet from near table height, still the same distance out as the usual sheet camera. One click after that should return to the usual sheet view. Right-click in the middle should still go to that seat's roll view.

#### 🟡 TOR-822 — Onboarding splash stays off the Storyteller until the HUD refresh

> **Agent-assessment note:** The splash is hidden from the Black seat until step 3. Reloading the interface left that hide in place, so step 3 now writes Black and the host back onto the splash. You still need to see your own view, and a connected player still needs to confirm the splash stays up for them.

**How to verify:** Save & Play a session-start save that shows the four onboarding buttons. Sit as the Storyteller on Black. The splash should not cover your view, and the four buttons should still be in the middle of the screen. A connected player should still see the splash. Click 3 · Refresh HUD. After that reload finishes, the splash should cover your view again.

#### 🟡 TOR-821 — Spotlight phase leaves the first player's light off

> **Agent-assessment note:** The apply path now waits for the lamp's light component, and it writes the on/off state after the lamp moves. You still need to see the beam.

**How to verify:** Save & Play. From Play, advance into Spotlight. The player at the front should be lit as soon as the blindfold lifts, without switching to someone else first. Switch forward and back once. Each player at the front should light, and the others should dim as before.

#### 🟡 TOR-820 — Replaced pictures show on the next full build

> **Agent-assessment note:** The save rewrite is covered by the cloud-asset tests. You still need to look at the cards and the companion tiles after the build, because the picture itself is the check.

**How to verify:** Close Tabletop Simulator. Run a full build. Load the new 9001 save. The discipline cards, including the ones in players' hands, should show the new front and back immediately. The companion tiles for Robin, Jean-Francois, and Sylvain should show the new pictures immediately, without toggling them. The build review should no longer warn that those eight files are still referenced by save 230.

#### 🟡 TOR-819 — Roll panel lists projects ending within seven days

> **Agent-assessment note:** The list reads the end date the table now sends with each project. Until Save & Play, that date is missing and the list stays empty.

**How to verify:** Save & Play. Open the roll panel. Under Recent rolls, any project ending within seven days of the present-day clock should appear, soonest first, in that player's color, with the whole goal and the whole end date.

#### 🟡 TOR-818 — Opening Intermission and the Intermission after End

> **Agent-assessment note:** The table now remembers whether this Intermission came from leaving End. The dashboard reminders follow that.

**How to verify:** Save & Play. Load a session-start save. The empty stage should ask for a session title and for onboarding, and should not ask you to save. Advance through the night to End, then into Intermission. The empty stage should ask you to save the game, and should not ask for a title or for onboarding.

#### 🟡 TOR-817 — Connected players stay present when no scene is playing

> **Agent-assessment note:** The empty-stage seat bar now paints them present and asks the table to record it. You still need to see the portrait and the seat light with no scene on the table.

**How to verify:** Save & Play. End the scene, or load a save that is sitting with no scene (Intermission is fine). On the Storyteller Dashboard seat bar, every connected player should look present. There should be no Out mark and no right-click choice to take them out of the scene. In the game's Scenes panel, the Seat Activation buttons for the players should not switch anyone to absent. Open a scene preview: marking someone out of that scene should still work, and their Scatter token should go dark.

#### 🟡 TOR-816 — Volume bars show the saved track level

> **Agent-assessment note:** The saved level was already used the next time a clip started. The bars were still showing the catalog number while the channel was silent. You still need to hear a clip come back at the level you set.

**How to verify:** Save & Play, and open the Storyteller Dashboard. Set one location ambience, such as the church, to a level you will recognize, then switch the ambience to a different place. The new place should keep its own level, and switching back should show the church at the level you set. Music, featured music, rain, and wind are different: the level you set applies to every clip in that playlist. Set the music slider, then let another song from the same playlist start. It should come in at that same level. A scene preview whose channel is silent should show that saved level, not the catalog number.

#### 🟡 TOR-815 — NPC spotlight tokens removed

> **Agent-assessment note:** The token cleanup is in the NPC sync. You still need to look at the Stage Control board and confirm the figurine lights are unchanged.

**How to verify:** Save & Play. Spotlight tokens on the Stage Control board should disappear, including tokens for preloaded NPCs. Each NPC's normal light should still come on with the scene. Seat lights should be unchanged. Holding the old spotlight key over the board should not spotlight a figurine. Preloading an NPC should not add a token or a second light. There was no separate spotlight-only light on the stage; the hotkey was reusing the NPC's normal light. The build no longer draws those token images, and the local copies are gone. The Dashboard roster still draws its own picture from the figurine. Steam still has the old files until the next cloud sync with TTS closed, after a save that no longer contains the tokens.

#### 🟡 TOR-814 — Compulsion removal offered at the end of the next session

> **Agent-assessment note:** The row is built from the session recorded when the card is chosen. You still need to play through two session ends to see the timing.

**How to verify:** Save & Play. Choose a Compulsion during this session. At the end of this same session, the condition list should not offer to remove it. Play through the next session and reach its end: the same list should name that Compulsion. Remove it should clear the card and its light. Not yet should hide the row until the end of the session after that. A Compulsion that was already out before this change has no recorded session, so it will not appear until it is chosen again.

#### 🟡 TOR-813 — Compulsion cards and camera follow the seat

> **Agent-assessment note:** The camera choice and the anchor snap are in the transition. You still need to draw the cards and move the table while they are out.

**How to verify:** Save & Play. Draw from a compulsion deck and wait until the four choices are locked in place. Advance the phase or change the table while the blindfold is up. When it lifts, the drawn card and the four choices should still sit with that seat, and that player's camera should still be looking at those cards.

#### 🟡 TOR-812 — End to Intermission theme

> **Agent-assessment note:** The log said TR Loop had started, but the speaker had been put back on a silent clip. That silence is what this pass stops.

**How to verify:** Save & Play. Advance from End into Intermission. TR Loop should fade in as the blackout lifts and still be playing once the table is back. The console line after the table settles should say `loop=TR_Loop`. If it says `loop=silent`, the theme was lost again.

#### 🟡 TOR-811 — Joining players skip stored objects until onboarding asks for them

> **Agent-assessment note:** The bag list and the new button are in the files. You still need a fresh session-start save, then a real join, to see that the stored objects stay out of the first download and come back at the right step.

**How to verify:** With Tabletop Simulator closed, run a full build so save 9001 is written again. Load that save from the main menu. Load should get past the seat-light wait even though the NPC seat lights are still in the bag. It should not list the packed sheets, tables, chairs, or signal fires as missing locked objects, and it should not warn that the complications decks are missing. The host bar should show soundtrack pack buttons (Location A/B, Music C/B/A, Other Bundles) plus Place Stored, Refresh HUD, and Seat Players. Connect a player, then click through **1 · Location A** through **6 · Other Bundles** (only the next pack lights up). The table pieces that were packed away should still be missing until Place Stored. Click **7 · Place Stored**. Anything that was out in the world when the copy was built should come back where it was. Pages 1 and 2 of each player's sheet should be on the table. Pages 3 and later, and the signal fires, should be in their usual hidden places, not still in the bag. Click **8 · Refresh HUD**. The console should say it reapplied page 4 for each player. Open page 4: the character portraits should be pictures, not white boxes. Then click **9 · Seat Players** and advance into Play. After the session intro, every player's page 1 should show stat dots and trackers, including players who had no willpower damage to heal. The bar should close. Advance into Spotlight: the stand-in figurines and their lights should come out of the bag onto the stage, and the dashboard should not say they are missing from the save. Later, showing a packed object that was hidden (an unused table, the complications board, an NPC chair) should take it out of the bag and put it where it belongs.

#### 🟡 TOR-810 — In-game coteries menu removed

> **Agent-assessment note:** The missing Coteries button is in the HUD files. You still need to confirm it in the game, and that Prince's Court still opens.

**How to verify:** Save & Play. If the save was already open, load save 230 again so it picks up the updated picture list. The right sidebar should have no Coteries button, and the coterie grid should not open. Prince's Court should still open, and its pages should still show advantages, domain, and haven.

#### 🟡 TOR-809 — In-game map removed

> **Agent-assessment note:** The missing Map button is in the HUD files. You still need to confirm it in the game, and that district and site cards and the player-map pins still behave.

**How to verify:** Save & Play. If the save was already open, load save 230 again so it picks up the updated picture list. The right sidebar should have no Map button, and the map should not open. Load a scene in a district and confirm the district and site cards still show. On the player map, pins should still move when the scene location changes. In a solo game, `DEBUG.listHiddenObjects()` should write a numbered list to `.dev/.debug/hidden-objects.txt`, including GM Notes and the `G.GUIDS` key when the object has one. The first try crashed because the list asked for a nickname field Tabletop Simulator does not have; Save & Play, then run it again. Storing into the bag waits until you paste the bag GUID into `HIDDEN_STORAGE` and Save & Play again.

#### 🟡 TOR-808 — Intermission stays put until onboarding is finished

> **Agent-assessment note:** The button state can be checked on the dashboard. You still need to confirm the in-game phase button also refuses, and that finishing the third onboarding step unlocks Play.

**How to verify:** Save & Play. On the dashboard, the Play button should stay disabled and tell you to run onboarding. Click Prepare Onboarding and finish all three steps on the bar in the center of the host's screen. Play should then be available, as long as the session has a title. Trying to advance before those three steps, from the dashboard or the in-game phase button, should leave the table in Intermission.

#### 🟡 TOR-807 — Scatter strip: a gap between the group name and the NPC list

> **Agent-assessment note:** The spacer is in the panel layout. You still need to look at the open strip and judge whether the gap is enough.

**How to verify:** Save & Play, set the table to Scatter, and open a player's group strip. Each column should show the group name, then a small gap, then the NPC names. The names should not sit flush against the group name.

#### 🟡 TOR-806 — Play as NPC crashed because the seat write had its arguments backwards

> **Agent-assessment note:** The crash is the path and the value being swapped in `setStateVal`. A live drop is still the check that the assignment sticks.

**How to verify:** Save & Play. On the Storyteller Dashboard, drop an NPC onto a seated player and confirm Play as NPC. That player should be marked as portraying the NPC, and the console should not show the concat error. Clear the assignment and confirm that works too.

#### 🟡 TOR-805 — Switching scenes kept the old place under the new scene's name

> **Agent-assessment note:** The title was being copied before the departing scene was frozen. A live switch is still the check that the table and the phase bar stay on the same scene.

**How to verify:** Save & Play. Play one scene, then another, then the first one again. Each time, the name in the phase bar and the place on the table should be that same scene. The scene you left should still have its own name in the scene list. If a scene was already renamed by the old bug, correct its name in the library first; this fix does not rename those by itself.

#### 🟡 TOR-804 — Public Player Map live pins via Dashboard scene mapPins

> **Agent-assessment note:** Worker and Dashboard relay unit tests pass; live Save & Play plus Worker secret + session URL still need a real table check.

**How to verify:** Save & Play. In the Storyteller Dashboard `.env`, set `PLAYER_MAP_ENDPOINT`, `PLAYER_MAP_SESSION_CODE` (at least 6 characters), and `PLAYER_MAP_PUSH_SECRET` to match the Worker secret. Apply a live scene with a PC present. Open the Player Map with `?session=` set to that same code. Success: that character’s pin art appears centered on their site (hub rooms use the hub marker). Ending the scene or clearing the pin in-game should clear or hide it on the public map within about ten seconds.

#### 🟡 TOR-803 — NPC sheets twice as wide as two PC pages (scaleX double-count)

> **Agent-assessment note:** Inject unit tests expect PAGE_1 scaleX (not ×2). Live width after re-inject still needs File → Load.

**How to verify:** Close TTS (or switch save slot). Run `npm run tts-save:inject-csheet-npc -- --saveName 230 --replace`, then File → Load. Each NPC sheet should be about as wide as that seat’s page 1 and page 2 together — not twice that span.

#### 🟡 TOR-801 — Scatter PC HUD: group title above NPC list with spacing

> **Agent-assessment note:** Template/Lua set title above the NPC list with a blank-line spacer. Live strip layout still needs Save & Play.

**How to verify:** Save & Play. In Scatter, give one group a title on the Dashboard and leave another blank. On a PC seat, open the Scatter strip — the title should sit above that group's NPC names, and blank groups should still leave a gap so the names line up across columns.

#### 🟡 TOR-802 — Scatter stage title inputs drop library summaries on live seats push

> **Agent-assessment note:** Vitest covers summary preservation on seats push. Live stage fields after entering a titled Scatter scene still need a Dashboard check (Save & Play not required for this slice).

**How to verify:** Restart the Storyteller Dashboard. Enter a Scatter scene that already has group titles saved. The stage Group title fields should show those titles right away.

#### 🟡 TOR-798 — NPC sheets visible under table despite HiddenObject park

> **Agent-assessment note:** Inject now writes InvisibleTo; startup re-runs hide on tagged NPC sheets. Live under-table invisibility still needs Save & Play.

**How to verify:** Save & Play (you do not need to re-inject for this check). Look under the table at the five NPC sheets — they should be invisible to every seat, including yours as Storyteller. Optional later: re-inject with `--replace` so the save JSON also stores InvisibleTo.

#### 🟡 TOR-797 — Clear session title on End→Intermission; gate Play until titled

> **Agent-assessment note:** Dashboard Vitest covers the blank-title reminder. Live End→Intermission clear of `sessionName` and the greyed Play button still need Save & Play.

**How to verify:** Save & Play. From End, advance into Intermission. The session number should go up and the session title field should be empty. On the empty stage you should see a reminder to enter a session title. The **Play ▸** button should stay greyed out until you type a title and commit it; after that, Play should advance normally.

#### 🟡 TOR-95 — Play as NPC swaps the figurine and sheet on the table

> **Agent-assessment note:** Cold-bag assign left a blank sheet before the paint-retry fix; fill API and warm-sheet paint worked in a live probe. Memoriam drag-onto-a-name and the map-pin last-seen stamp are not in this pass.

**How to verify:** Restart the Storyteller Dashboard, then Save & Play. On Scenes, drag an NPC onto a seated player, add roleplay notes, and confirm. That seat's own figurine and character-sheet pages should leave. The NPC figurine should stand at the chair, and the wide NPC sheet should sit between that seat's page 1 and page 2, filled with that NPC's name, pools, and your notes — without the player's Blood Potency or plus-sign decals from their own page 1. On the Dashboard, click that seat — the pop-up should be the NPC's Health / Willpower / Hunger trackers, and damage there should change the NPC (not the PC sheet). A **Themselves** button on that seat (or Unassign on the NPC tracker) puts the player's own figurine back and shows only pages 1 and 2 again — pages 3–8 stay parked, and hunger smoke only appears if that PC's Hunger is 4 or higher. The player's real character does not change. Ending the scene should put them back as well.

**Check the sheet layout** with a vampire who has several powers and a few lines of notes. At the usual sheet camera distance, compare each half with one page of a nearby player sheet. Check that the dots and boxes are distinct, the pool labels and power names fit, and hovering a power still shows its rules. On the right, the notes should start just below the Advantages and wrap inside the page. Try a mortal too and check that the remaining trackers line up when Hunger disappears.

#### 🟡 TOR-796 — Deck of Complications public web app

> **Agent-assessment note:** The revised card rules passed automated Companion checks. The local Worker kept private effect data out of the player and observer views. The Dashboard sent the finished effect to a test Tabletop Simulator bridge. Applying a roll and its effects in a live save still needs confirmation.

**How to verify:** Once the updated Companion is running, restart the Storyteller Dashboard and use Save & Play in Tabletop Simulator. Start the Deck of Complications from an eligible PC roll and open the player link. In a game where **A Matter of Pride** stays in the queue, finish the game and click **Apply Complications result** on the Dashboard. Check that the roll margin updates and the right amount of Aggravated Willpower damage appears on that PC's sheet. One point is Base and two points is Enhanced. In a second game, check that an Enhanced **Tunnel Vision** zeroes a random face-up card and then the highest-value face-up card. **Reverie** should discard itself as soon as its effect resolves.

#### 🟡 TOR-795 — END / INTERMISSION stage XP award controls

> **Agent-assessment note:** Typecheck passed for the IdleBoard panel. Live XP log writes and disconnected greying need Save & Play. Feedback XP now appears on the first Downtime of a session (not Intermission).

**How to verify:** Restart the Storyteller Dashboard, then Save & Play. With no scene on the table in End, the XP panel should sit in the stage centre with reminders on the left. Try Session attendance, End of Story, and a greyed-out disconnected seat on Promoted Team Play. Enter Play, then Downtime with no scene — award Provided Feedback to a seat (including a disconnected one). A later Downtime in the same session number should not show Feedback again.

#### 🟡 TOR-794 — Scatter group title field on Dashboard and player HUD strip

> **Agent-assessment note:** Vitest covers draft summary storage. Live HUD text and scene persistence need Save & Play.

**How to verify:** Restart the Storyteller Dashboard, then Save & Play. In a Scatter scene, type a short title under a group circle and press Enter (or leave the field). Open the player Scatter strip — that group's column should show the title under the NPC list. Save the scene, reload it later, and confirm the title is still there.

#### 🟡 TOR-792 — Roll stays up after a manual drop, then either click tosses the sitting dice

> **Agent-assessment note:** Host can confirm the button stays active in ROLLING until the first toss; the live tray toss and hide still need Save & Play.

**How to verify:** Save & Play. Start a PC roll and left-click Roll. The dice should drop onto the tray and Roll should stay on the popup. Throw the dice by hand, or left-click or right-click Roll again — they should tumble, and Roll should disappear so they cannot be thrown a second time. A right-click on the first Roll (before the dice drop) should still toss them by itself and then hide the button.

#### 🟡 TOR-791 — Scatter Clear Stage leaves NPC figurines in the world

> **Agent-assessment note:** Host can confirm Sync.npcs after scatter clear and that GUIDs leave the object list; visual clear still needs Save & Play.

**How to verify:** Save & Play. In a Scatter scene with several NPCs on stage, use Clear Stage (confirm if asked). Their figurines and lights should leave the table; any NPCs you leave in a group should stay posed.

#### 🟡 TOR-790 — Pink Tarot right-click consult: shuffle, draw, flip face-up

> **Agent-assessment note:** Host can confirm Global consult logs and that a loose card drops from +1Y onto the deck; face-up orientation and feel still need Save & Play.

**How to verify:** Save & Play. As Pink (or Host as Black): left-click still shows/hides the Tarot set, and hide returns loose cards to the deck. Right-click while hidden should reveal, shuffle, and drop one face-up card from about one unit above the deck. Right-click again while shown should scoop, reshuffle, and draw a new face-up card the same way.

#### 🟡 TOR-789 — Scene transitions scramble Discipline hands across seats

> **Agent-assessment note:** Host can confirm stash/deal traces and hand membership tags; live multi-seat Apply with distinct hands still needs a human check when the cover lifts.

**How to verify:** Save & Play. Give each connected PC a distinct Discipline hand. Apply a different scene or table (or Advance through a transition that reseats). When the cover lifts, each player should still hold only their own cards — without using Reset Discipline Hands.

#### 🟡 TOR-788 — Intermission→Play leaves clients on the wrong default camera

> **Agent-assessment note:** Host can confirm the snap call and seat `cameraAngles` after Play enter; connected-client lookAt still needs a live multiplayer check.

**How to verify:** Save & Play. With at least two connected clients on a random-seating table, Advance from Intermission into Play. When the splash finishes and the cover lifts, each player's view should already match their own seat — without clicking the camera icon. Clicking the bottom-right camera icon afterward should not jump them to a different spot.

#### 🟡 TOR-785 — Complications pins: enhance re-prompt, leading minus, discard/negate clears conditions

> **Agent-assessment note:** Import unit tests cover minus normalization. Enhance / discard / negate need Save & Play on a live Complications board.

**How to verify:** Save & Play. Start a Complications game for a seated PC.

1. Flip or Automate a **Dashboard Prompt** card (for example Mental Block or Heavy Lies the Crown). Confirm the condition on the Storyteller Dashboard. Then click **Enhance** on that card — the Dashboard Conditions form should open again with the enhanced text, and the old condition should leave the sheet until you confirm. Un-enhance should prompt for the base text the same way.
2. Flip a no-pause card whose condition starts with a minus (for example Obsessed). On character sheet page 2, the description should still begin with **-2** (not `2 to all Social rolls`).
3. After a condition is on the sheet, **Negate** that card — the personal condition should disappear from the sheet. Discard another card that applied a condition — that condition should clear too.

#### 🟡 TOR-786 — Site hub overview fills screen height while held

> **Agent-assessment note:** Defaults and embedded Global XmlUI updated in tooling. Hold presentation needs Save & Play (and Refresh UI if the HUD was already mounted).

**How to verify:** Save & Play (or Refresh UI after load). Put the table at a hub site such as Casa Loma Great Hall. Hover the lower-left location icon for District + Site cards, then click and hold — the hub overview should fill the height of the screen. Release to return to the cards.

#### 🟡 TOR-784 — Location icon hold shows site hub overview

> **Agent-assessment note:** Cloud push and Custom UI registration succeeded in tooling. Hover/hold presentation and hub art look need Save & Play in TTS.

**How to verify:** Reload the save (Cloud sync rewrote it), then Save & Play. Put the table at a hub site such as Casa Loma Great Hall or Union Station Concourse. Hover the lower-left location icon — you should still see the District and Site cards. Click and hold that same icon — the cards should swap to the site hub overview image. Release — the District and Site cards should return while you stay hovered. Move to a non-hub site (for example a street or café) and hold the icon again — nothing should change; hover cards only.

#### 🟡 TOR-783 — Live location change: seating ask, fork scene, keep left-behind map pins

> **Agent-assessment note:** Unit tests cover fork helpers and seating carry-over. Playwright confirmed the Scenes tab loads; full relocate needs a live scene in TTS.

**How to verify:** With a live scene and at least two present PCs who have map pins at the current site, click the location card on the Scenes tab and pick a different District/Site. The same seating popup as a scene switch should open. Leave one PC out, then Continue. A new forked ongoing scene should start at the new site; present PCs’ pins should move there, and the left-behind PC’s pin should stay at the prior site while the scene clock is still after their stamp.

#### 🔵 TOR-782 — SceneLoad and DashPushSlow only print with Verbose Logging on

> **Agent-assessment note:** Unit tests cover the SceneLoad print gate. Confirming quiet ordinary play and Verbose Logging on still needs Save & Play in TTS.

**How to verify:** Save & Play with **Verbose Logging** off. Play a library scene (or move a Scatter player group). The game console should stay free of `[SceneLoad]` blocks and `[DashPushSlow]` lines. Turn **Verbose Logging** on, play another scene (or wait for a slow dashboard seats flush), and confirm those lines appear. Optionally run `lua DEBUG.sceneLoadReport()` — it should still reprint recent timing even if Verbose Logging was off during the earlier scene.

#### 🟡 TOR-781 — Scenes pins: Prepare Onboarding, Memoriam calendar/location/conditions, Force Select, scale, TR theme, discipline decks

> **Agent-assessment note:** Dashboard Memoriam/seating/tooltip pieces are unit-tested. Prepare Onboarding, TR theme, Force Select, discipline decks, live scale, and Memoriam world apply need Save & Play and listen/look checks in TTS.

**How to verify:** Save & Play, then:

1. Mid-Play with a live scene, click **Prepare Onboarding** (Storyteller Debug, above Refresh UI). The table should go quiet in Downtime with that scene still ongoing; run Load Bundles → Place Stored → Refresh HUD → Seat Players; then Play the parked scene yourself.
2. Change a staged NPC’s card scale in the roster — the stage figurine should resize without regenerating art.
3. Drop Discipline cards into a table deck, then **Reset Discipline Hands** — the deck should clear and cards redeal.
4. During Complications **Stop**, **Force Select** should appear and put the board into Storyteller Select control.
5. Advance **End → Intermission** and confirm the Toronto Rising theme loop plays.
6. Start a Memoriam: use **Cal** for a near-present day; optionally pick a Toronto location (skybox and location overlay like a normal scene). Conditions and Resonance should leave PC sheets during Memoriam and come back when you leave.

#### 🟡 TOR-780 — Complications: Requires Pause, personal conditions, Automate hide, Dashboard Prompt

> **Agent-assessment note:** Catalog import and unit tests cover the sheet columns. Flip handoff, Automate hide/show, personal-card apply/swap, and the Dashboard prompt need Save & Play plus a live Dashboard window.

**How to verify:** Save & Play after a Full build (or at least after `npm run complications:import`). Start a Complications draw for a PC with the Dashboard open on Scenes.

1. Flip **Ennui** (no pause) — you should be able to flip another card immediately, and the PC’s sheet should gain the ENNUI personal condition without Automate.
2. Flip **Cognitive Dissonance** (pause + Function Calls + condition) — control should pass to you; Automate should be visible. Click Automate — the Function Call and the personal condition should both apply. Reverse should undo both.
3. Flip **Guilt By Association** (pause + Dashboard Prompt) — Automate should open that PC’s Conditions form on the Dashboard, already filled in. Confirm adds the card; Dismiss leaves no personal condition. Enhance a card that already applied a condition and check the sheet text swaps to the enhanced description (and back on un-enhance).
4. On a card with neither Function Calls nor condition data, Automate should be hidden.

#### 🟡 TOR-778 — Split soundscape packs: new dual emitters + Main music catalog

> **Agent-assessment note:** GUID wiring, channel banks, and save injection are checked in code. You still need a listen pass in TTS for Main crossfades, site music on Music A, featured, session starters, location packs, and weather.

**How to verify:** Quit TTS if it is open, then load save 230 from the main menu (or Save & Play after a Full build). There should be no loud music blast while the table loads. From the Storyteller sound controls, start Main mood music — you should hear the new Main tracks, crossfading across the Music B and Music C emitter pairs. Play a Casa Loma or Giovanni location-music playlist — that should come from the Music A emitters. Play a featured theme (TR Intro/Loop or Scarlett) on the same Music A pair; Main should duck or stop first. Start a Session Starter from the single Session Starters emitter. Switch a Location 1 ambience (for example airport) and a Location 2 ambience (for example fireplace) — each pack on its own pair, without two beds left audible. Toggle rain/wind and trigger thunder once.

#### 🟡 TOR-777 — Scenes pins: Court packing, y-level Delta, preload notices, hunt resonance

> **Agent-assessment note:** Resonance parsing and Court blank packing are covered by unit checks / rebuild. You still need Save & Play for Court layout and figurine Y delta, and a dashboard pass for Group / Delta fields, red preload text, clearing notices, and Intermission reminders.

**How to verify:** Save & Play after a Full or Court XML rebuild. Open the Prince's Court reference: Coterie Backgrounds and Haven Merits should fill across the three columns instead of stacking on the far right. In the Storyteller Dashboard roster, open a named NPC token: set **Group** and **y-level Delta**, click off to save, run `npm run npc-art` (or your usual override draw), Save & Play, and place that NPC — their figurine should sit higher/lower by the delta. Put a scene on the deck without preloading: its title should be red until Preload finishes; both preload banners should clear when TTS finishes. In Intermission with no scene, dismiss the two pulsing reminders. On Hunt, pick Wychwood + Dining Hall and confirm Ischemic appears in the odds bar.

#### 🟡 TOR-776 — Clear Complications board texts on load; seat circle two units farther out

> **Agent-assessment note:** Empty XML defaults and the no-game refresh path are covered in code. You still need Save & Play to confirm the board texts stay blank on a fresh load and that wood-table seats sit two units farther from the centre.

**How to verify:** Save & Play on a save with no live Deck of Complications game. The three numbers on the Complications board (original margin, complications total, adjusted margin) should be blank, not leftover sample values. Switch to a wood table such as Table A and check that player figurines and their seat piles sit about two units farther from the table centre than before. Scatter seating should look unchanged.

#### 🟡 TOR-774 — Debug disconnect parks seats; sheets clickable; discipline facing; Compulsion deck lock

> **Agent-assessment note:** Connection checkpoint wiring and ClickableSeatControls order are covered in code. You still need Save & Play to confirm pile hide, sheet clicks, card facing, and Compulsion deck lock in TTS.

**How to verify:** Save & Play. In Storyteller Debug, turn **Assume Connected** off (or flip a per-color connection button off). That seat's objects should hide under the table and hand cards should stash; turn it back on and they should reseat. Move a seated PC to another table or chair and check their discipline cards face the new hand (hand-zone yaw + 180°). After load, character sheet pages should accept clicks while staying locked in place. Start a Deck of Complications game for one PC: their Compulsion deck should refuse grabs until the game ends, then become grabable again.

#### 🟡 TOR-773 — First live multiplayer session recovery

> **Agent-assessment note:** The dashboard behaviors, Lua syntax, safety gates, and the state changes are covered by automated checks. The important remaining evidence is real connected-client input, Tabletop Simulator's physical hand behavior, and listening to the Unity audio transition.

**How to verify:** Save & Play. Connect Orange, Brown, Pink, and Purple, leaving Red disconnected, and start Play from Intermission. Each connected player should receive their own default camera after the session-start animation. Purple's Jean Ducheski-Francois companion control should be face-up, with its scripted click layer above rather than below the tile, and respond for Purple.

Before Pink tests her Tarot button, turn on **Verbose Logging** in the Storyteller debug panel. Pink's click should work and the console should show `TarotButton | click-received`, followed by its route and result. If the button does nothing, preserve the console output: the presence or absence of `click-received` tells us whether TTS delivered Pink's click to the object script at all. Black being able to use the same button is not treated as evidence that Pink's route is healthy.

With an active player roll, click **Reboot Interactions**. It should cancel active player rolls, clear pending dice-bag work and staged dice, rebuild all player bag buttons, rebuild the Tarot and companion button layers, and preserve the current Tarot and companion on/off choices. Afterwards, Pink, Purple, and each connected player's dice bags should respond normally. Turn **Verbose Logging** off after the check.

Connect Red late, and also repeat the Intermission-to-Play start once with Red already present. The Rolls reference image should not remain visible for Red. Hold the Rolls reference button to show it, then release to hide it. Sidebar reference images should stay above the map and all other HUD panels while held, and disappear on release.

Enter Scatter. PC figurines should stand on the Scatter floor rather than level with their character sheets. Red's Prince signet, border, and curtain should remain hidden, including after you move Red between Scatter groups.

The connected-hand, repeated dice-click, Refresh UI, and Casa Loma listening checks are folded into TOR-763, TOR-761, TOR-757, and TOR-760 below so those existing verification rows stay authoritative.

#### 🟡 TOR-772 — Phase and skybox blindfolds no longer stutter at the end of the drop

> **Agent-assessment note:** The schedule now matches scene Apply’s 4-second lead-in in code and the TOR-760 cover-timing assertion. Only Save & Play shows whether the last frames of the SlideIn stay smooth in TTS.

**How to verify:** Save & Play. From Play, Advance into Spotlight and watch the blindfold come down — it should finish the slide smoothly, without hitching in the last moment before it is fully covering the table. Advance from Spotlight to End and check the same. Optionally apply a skybox-only change from the Scenes location controls: that cover should also finish dropping cleanly before the sky changes.

#### 🟡 TOR-771 — Personal conditions on the character sheet

> **Agent-assessment note:** The removal rules and the Scenes-tab buttons were checked outside the table. Only Save & Play shows the cards on the sheet and hears the removal prompts from a live scene, Hunger change, or the clock.

**How to verify:** Save & Play, and leave the Storyteller Dashboard open on the Scenes tab. Click a player at the table. **Resonance**, to the right of Hunger, opens the grid. Pick one. It replaces any resonance already there, and picking the same one again clears it. An acute choice asks for a dyscrasia title and description. Cancel leaves the resonance up and the dyscrasia panel off.

**Condition**, at the top of the same popup, adds another condition. Conditions already on that player are listed at the top of the form, each with Remove. Reload the Storyteller Dashboard if that list is empty after you already added some. Show on the sheet can be on for eight of them. A ninth is refused. Text color is White, Gold, or Red, and it colors the title and subtitle. Change of Blood is refused while that player's Hunger is already 5. The duration line starts as “The end of the current scene.”, “The end of Session N.”, “Nightfall on Sept 4th, 2026.”, or “Until you Feed or Starve.” A Manual duration stays blank until you type one. Open a character sheet. Page 1 keeps the dyscrasia picture and the resonance banner hidden until that player has them. An acute resonance with no dyscrasia shows the banner only. Page 2 shows a condition only where one has been added. The card's class includes condition_slot_1, condition_slot_2, and so on, and it sits in the position you set for that slot, with its picture, words, and text color. Slots with no condition are not on the sheet.

Nothing comes off the sheet until you confirm it. A resonance, and its dyscrasia if it has one, are asked about together when Hunger drops or Hunger reaches 5. That ending cannot be changed. Not yet waits for the next Hunger change. When a scene ends for that player (they leave the scene, you switch to a scene they are in, or you advance from Play to Spotlight), or Hunger drops, or Hunger reaches 5, or the End phase arrives on the session you stored, or the present-day clock passes dusk on the date you stored, the Scenes tab lists that card. Remove it, change the ending, or choose Not yet. Not yet on a scene or Hunger waits for the next time. Not yet on a session or a date makes the ending Manual. After you remove it, the sheet slot goes away, and a mechanic turns off only if this card was what turned it on.

#### 🟡 TOR-769 — Heavy scene transitions no longer stall on dashboard seats rebuilds

> **Agent-assessment note:** The code and automated checks prove that ordinary play no longer calls `sendExternalMessage`, that live seats pushes use a thin NPC-condition view, that world flushes wait out the blindfold, and that Scatter/scene Apply no longer double-runs NPC condition reconcile under the cover. Only a live Tabletop Simulator session can confirm the old multi-second seats build and joined-player disconnections are gone.

**How to verify:** Save & Play, then restart the Storyteller Dashboard. Run `SceneStallProbe("dashboard_profile_seats")` first and confirm the TOTAL stays well under a second (it was about 38 seconds before). Then run `SceneStallProbe("dashboard_build_seats")` and `SceneStallProbe("dashboard_emit_seats")`. The game should remain responsive, each probe should reach both heartbeat lines without the familiar freeze, and the dashboard should continue updating. Then play a Scatter-mode library scene (for example Dupont / Great Hall). When the cover finishes, check the `[SceneLoad]` block: `sync npc conditions skipped` should appear after Scatter layout, `hosted conditions` should be one pass, and the fade-in hold should stay near its scheduled two seconds instead of tens of seconds. When you can repeat that heavy transition with joined players, confirm that none of them disconnect.

#### 🟡 TOR-770 — Scene and Scatter stall probes identify the operation before the freeze

> **Agent-assessment note:** Automated checks cover probe routing, scheduler-drift bookkeeping, and single-owner Scatter entry. Only the live TTS engine can show which heartbeat is delayed by the familiar hang.

**How to verify:** Save & Play. Open `.dev/testbed/TEST BED.ttslua`, select the complete `SceneStallProbe` function, and run **Execute Code** once. Follow [Scene and Scatter Stall Isolation](E2E%20Playbooks/Scene-Stall-Isolation.md), running one commented example at a time. The first pass identified `dashboard`; after the transport fix, seats **BUILD** was the remaining cost. Run `dashboard_profile_seats`, then the `dashboard_build_*` / `dashboard_encode_*` / `dashboard_emit_*` actions in the guide. Each action should print `START`, `RETURN`, `HEARTBEAT 0`, and `HEARTBEAT 250`. Encode and emit both rebuild first, so use the profile probe to see which subsection owns a slow build.

#### 🟡 TOR-768 — Assume Connected shows the players at the table on the dashboard

> **Agent-assessment note:** The code now sends the seat list after a connection change. You still need to watch the dashboard, because only the live screen shows whether the players appear without a restart.

**How to verify:** Save & Play, and leave the Storyteller Dashboard server running. On the debug panel, click **Assume Connected**. The players should show up at the table on the dashboard (the scene board, and their Scatter groups if Scatter is on) without you stopping and restarting the dashboard.

#### ⏰ 🟡 TOR-767 — Moving one player between Scatter groups leaves the NPCs where they are

> **Agent-assessment note:** The move now touches only that player, but the locking follow-up did not stop the freeze. This check is paused while TOR-769 isolates the engine work that happens after the Lua timing lines.

**How to verify after the watch is cleared:** Save & Play. Enter Scatter mode with several NPCs and at least two groups. Note where the NPC figurines and the other players are standing. Move one player to another group, from that player's group strip or from the Storyteller Dashboard. That player's figurine, hand, bags, and sheet should move to the new group. The other players and the NPC figurines should stay where they were. Moving an NPC between groups should still shift the NPCs, because their spacing depends on how many are in the group.

#### 🟡 TOR-766 — Preload, scene cover, and Scatter group moves print a timing report

> **Agent-assessment note:** The report's bookkeeping is covered by a script test. You still need to run it in the game, because only Tabletop Simulator shows the real waits.

**How to verify:** Save & Play. On the scene library, click **Preload** for a scene, then play that scene, then in Scatter mode move one player to another group. Each of those three actions should print one `[SceneLoad]` block in the game console when it finishes. Automatic report file writes no longer happen during play. In a solo debug session, `lua DEBUG.sceneLoadReport()` should reprint the recent blocks and explicitly export them to `.dev/.debug/scene-load-report.txt`. The scene block should list the cover's scheduled waits separately from the world work, and it should say how many NPC figurines were reused, spawned, still loading, or reloaded. This report does not by itself mean the scene cover is fast; it is there so the next slow transition can be read. The NPC preload itself is still **TOR-760**.

#### 🟡 TOR-765 — Character sheet Experience Log follows a dashboard JSON edit

> **Agent-assessment note:** The sheet still cannot invent rows the last bake did not create. You need to look at page 6, because only the table shows whether the rewritten lines land in the right session.

**How to verify:** Save & Play. On the Storyteller Dashboard PCs tab, open a character whose sheet is on the table and click **JSON**. Change the description of an older session's Experience Log line (not the current session) and click **Apply**. That player's character sheet page 6 should show the new wording, and the totals for that session should match. Change a line in the current session the same way and confirm page 6 updates that one too. If you add a brand-new session, or more lines than that session already has on the sheet, those extras stay in the JSON but do not appear on the sheet, and you should see one warning. Baking the sheet again is still how those new lines get a place to sit.

#### 🟡 TOR-764 — Advantages can be rated up to six dots

> **Agent-assessment note:** The add dialog and the dot-count rules are covered by tests. You still need to look at the character sheet, because only the table shows whether the sixth circle sits cleanly in the title bar.

**How to verify:** Save & Play, then restart the Storyteller Dashboard if it was already open. On the PCs tab, open a character and go to the advantages page. Click **+ Background**, name it Allies, and click the **Dots** plus button until it reads 6. The circle count beside it should rise to 6 as well. Click **Add**. The new box on the dashboard and on that player's character sheet in the game should show six filled circles. Open an existing advantage that already has five dots and raise **Dots** to 6 the same way; after you save, that box should gain the sixth circle too. An advantage you have capped below five should still refuse to go higher when you click its dots.

#### 🟡 TOR-763 — Disconnected player's hand is stored safely while the seat is hidden

> **Agent-assessment note:** Absorb-then-park and deal-on-any-table-height restore are covered in code. You still need to watch real TTS hand and container physics on cold load and when flipping Assume Connected.

**How to verify:** Save & Play, then load a fresh copy of save 9001 (or any save where every PC is disconnected and discipline cards were in hand), with **Assume Connected** off and no clients. After the readiness gate finishes, the console should not show “Hand park aborted … still loose after stash”. Each seat's discipline cards should be inside that seat's personal storage with `HeldCard`, and the empty hand zones should park with the pile. Then turn **Assume Connected** on: seat piles return and `HeldCard` cards should deal back into each hand (tag removed). Turn Assume Connected off again and confirm they stash and park cleanly without abort spam.

With at least one seat connected, open the Storyteller debug panel and click **Reset Discipline Hands** (directly under **Sort Master Decks**). Loose discipline cards should move into the owning containers with `HeldCard`, then only connected seats should be redealt those cards (tag removed) sitting at hand-zone rotation + 180° yaw. Disconnected seats should keep `HeldCard` cards in storage.

Mid-session: put several discipline cards in every player's hand, plus one unrelated card in Red's personal storage container. Disconnect Red, then apply a scene or change tables. Red's hand cards should receive `HeldCard` and move into Red's storage before the empty hand zone, container, chair, sheet, and bags are hidden. Reconnect Red: only `HeldCard` cards deal back and lose that tag; the unrelated stored card stays in the container.

#### 🟡 TOR-762 — Preload NPCs for a later entrance

**How to verify:** Save & Play, then add an NPC to the scene editor's Offstage list and click **Preload now**. Their token should appear on the right of the Stage Control board with “(Offstage)” in its tooltip. Play the scene and check that the figurine stays hidden. Hold **Spotlight NPC (hold)** over a stage token, then move the pointer to the offstage token. The preview should clear and the offstage NPC should stay dark. Place the offstage NPC from the roster and check that the figurine appears, the same token moves into the stage rows, and the hotkey works there. Remove the NPC from the stage and check that the token returns to the right.

The browser check covers saving the list, picking and dragging NPCs, and the command sent to TTS. The Lua check covers token reuse and the Spotlight guard. The live check confirms the layout and how the figurine and lights look during the transition.

#### 🟡 TOR-761 — Dice bags and signal candle accept clicks after seating

**How to verify:** After Save & Play, have Rashid toggle the signal candle before the first scene change. During a Standard roll, have him click the Standard bag repeatedly and quickly, past his Hunger rating, both before and after you Open the roll. Each accepted click should be queued until the Infinite Bag finishes its previous clone and should add exactly one die. The bag should not become intermittently unresponsive after three or four dice. Repeat after a scene change and with at least one other connected player. While no roll is active, right-click each player's Rouse bag; each should start the one-die quick Rouse check.

Automated checks cover click access after repeated parking, burst-queue ordering, and the spawn positions for Standard and Hunger dice across all five seats. They do not reproduce the long live stall. If a bag still misses clicks, turn on **Verbose Logging**, repeat several clicks, and leave the console untouched until the failure has lasted long enough to match the live-session symptom. The log distinguishes a click that never reached the bag from a rejected route, a queued request, a started Infinite Bag clone, and a missing or completed clone callback. **Verbose Logging** also enables the existing Sync Trace while it is on.

While the bag is still stuck, click **Reboot Interactions**. It should cancel active player rolls, invalidate pending or in-flight bag work, remove their staged dice, rebuild every player bag's button, and return the visible bags to their idle rules. Start a fresh roll and confirm all connected players can add dice again.

#### 🟢 TOR-759 — Opt-in agent verification harness stays dormant and cleans up after itself

**How to verify:** Save & Play, then run `lua log(DEBUG.verifyPav("TOR-758"))` in the TTS console. The returned report should say `status = pass` and list the Rouse-policy assertions. Next run `lua log(DEBUG.verifyPavStart("TOR-757"))`, click **Refresh UI** once in the Storyteller debug toolbar, wait for the UI to return, and run `lua log(DEBUG.verifyPavFinish())`. That report should pass the full-remount and loading-settled checks. Finally, run `lua log(DEBUG.verifyPavStop())`; it should safely report that the harness is idle. Continue using the table normally and confirm that no PAV capture or Sync Trace output appears unless you explicitly start one.

#### 🟢 TOR-755 — Dashboard stage edits respond without a full NPC reconcile

> **Agent-assessment note:** The new harness can run the pure narrowing contract and capture one real Dashboard edit, proving that the broad NPC reconciler did not run and exactly one staged-NPC move occurred. Explicit object probes can compare any other staged figurines or occupied chairs before and after.

**How to verify:** Save & Play, start a scene, and place several NPCs on the stage. In the Dashboard, move one NPC to another stage location and click **Send**. Then change only that NPC's light mode and send again. Each change should begin promptly instead of waiting for every seat, every staged NPC, and the table layout to reconcile. Confirm that moving an NPC already on stage does not disturb any other staged NPC or occupied chair. Finally, add a new NPC and remove one; those membership changes should still seat, light, or clear the affected NPC correctly.

#### 🔵 TOR-760 — Faster scene and Spotlight transitions with recoverable audio

> **Agent-assessment note:** The agent checks cover schedules, bounded preload behavior, fallback, emitter health, Dashboard commands, and browser behavior. Your timed pass in the real save remains valuable because TTS asset-download speed and whether the music sounds continuous are environmental.

**How to verify:** Save & Play, then run `lua log(DEBUG.verifyPav("TOR-760"))` in the TTS console. Its report should pass both short Spotlight schedules, the bounded preload grid, and all 12 configured soundscape emitters. Start on the Casa Loma Estate Grounds scene. In the Dashboard scene library, click **Preload** on Grand Audience and wait for the notice that its NPC packages are ready. Apply Grand Audience at the CLGreatHall site. Listen from the instant the transition begins: there should be no full-volume Casa Loma burst before the intended fade-in. The cover should still show its destination cards, the transition should no longer spend several minutes creating NPCs, and the music should return before the cover lifts. Next advance from Play into Spotlight: its cover should last roughly six seconds plus the table update, not tens of seconds. Advance from Spotlight into End: that cover should last roughly three seconds plus the table update, with Main music continuing. If a preload ever reports a failure, apply that scene anyway and confirm ordinary on-demand spawning still completes it.

#### 🔵 TOR-756 — Page 3 Advantages with no portrait have no white image box

**Context:** The first portrait fix exposed a template-engine limitation and could leave Page 3 XML unbalanced when an entry had no portrait. The follow-up uses separate portrait/no-portrait body branches and now checks the complete XML tag stack for Backgrounds, Merits, Flaws, and Lord Lucien's current Page 3 data.

**How to verify:** Save & Play, open a player's in-game character sheet to Page 3, and inspect Backgrounds, Merits, and Flaws whose Dashboard setting is **No portrait**. Their text should use the full trait box with no empty white rectangle. Then assign a portrait to one entry and confirm that its image appears; switch it back to **No portrait** and confirm that the image disappears and the text expands again.

#### 🔵 TOR-757 — Storyteller Refresh UI performs a complete UI rewrite

**How to verify:** Save & Play with a connected player and enter an indoor scene. Open the Storyteller debug toolbar and click **Refresh UI**. The complete Global UI should disappear and rebuild, then return with the correct time, location, panels, overlays, and per-colour visibility. Repeat outdoors and confirm the current weather returns too. If Red's Rolls reference image remains stuck after joining or session start, **Refresh UI** should clear it without reloading the save and restore the normal hold-to-show, release-to-hide behavior.

#### 🟢 TOR-758 — Blood Surge Rouse is independent from manual and Oblivion Rouse

**How to verify:** Save & Play and start a standard player roll at Hunger 4. Add a normal Rouse die, then activate Blood Surge from the Hunger bag; both checks should remain in the live roll. Clear and repeat in the opposite order: activate Blood Surge first, then add a normal Rouse die. Repeat once with an Oblivion Rouse die instead of the normal Rouse die. Blood Surge should not block either kind. Manual Rouse and Oblivion Rouse should still block each other, and Hunger 5 should still prevent voluntary Blood Surge and Rouse-family bag actions.

#### 🟡 TOR-754 — Location 2 ambience pack plays catalog tracks

> **Agent-assessment note:** The gateway can prove which track and bundle each emitter receives, measure the crossfade state, and confirm that Stop silences both packs. You still need to listen for the intended ambience, a smooth crossfade, and the absence of two audible beds.

For the replacement bundle, load the main save from disk after a FULL build. Start `fieldHospital` from the sound controls and confirm the new loop plays through the Location 2 emitters.

**How to verify:** Save & Play so the new emitters and catalog load. From the Storyteller sound controls or by applying a site, start a Location 2 track such as `fireplace`, `office`, `bar`, or `distantBattle`. You should hear that bed from the Location 2 emitters. Switch to a primary-pack track such as `airport` or `diveBar` and confirm it still plays on the original Location A/B pair. Switching between a Location 1 bed and a Location 2 bed should crossfade without leaving both packs audible. Stop location audio and confirm both packs go quiet.

#### 🟡 TOR-753 — Autoshop and computer-lab ambience match the AssetBundle

> **Agent-assessment note:** The gateway can confirm the applied sites select the corrected track ids and that the expected emitters are active. You still need to listen and confirm that the loops are the intended autoshop and computer-lab recordings rather than merely valid audio clips.

**How to verify:** Save & Play so the updated catalogs load. Apply **Auto Mechanic** or **Junkyard** and listen for the autoshop ambience loop. Apply **The St. Regis Toronto: Room 101** or **Union Station: Security Office** and listen for the computer-lab ambience loop. Neither should stay silent or fall back to a different bed because of a misspelled track name.

#### 🔵 TOR-751 — NPC portraits in The Court

**How to verify:** Run FULL with TTS closed, then load the updated save and scripts. In the Dashboard, open **PCs → III · IV → The Court**. Add or edit an Advantage, choose **The Aristocrat** in **Portrait**, and save. Check the image beside its text in the Dashboard and in TTS's Court sidebar. Clear the portrait and check that the text fills the available width again. Repeat on **Character Advantages** using a portrait assigned to that PC. Check creating, editing, and deleting a Court entry, including changing its category and dot slots. Existing portraits should reopen selected in the editor. No Advantage has been assigned to The Aristocrat by this change.

#### 🟡 Reduced session-start save

> **Agent-assessment note:** An agent can run the build and Cloud audits, inspect the generated saves, verify GUIDs and purge results, and exercise the staged state machine through the gateway. You still need to load the copy as a real host, connect a player, judge the visible onboarding sequence, and confirm the soundscape, fog, particles, dice, and art render normally.

**Native stage and interrupted builds:** Run FULL on the repaired main save and load it. The stage floor should be black with no missing image prompt. Place an NPC in a center and a far stage group from the Dashboard; check its position and lighting, then enter and leave Scatter to check that the stage returns home. The replacement block retains stage GUID 3d2aef. FULL on an unfinished onboarding save should still run its imports and asset tooling, but clearly report that the session-start copy was not refreshed. It must preserve the unfinished source and the existing copy.

**Cloud version cleanup:** Run FULL, then `npm run cloud:strays`. There should be no unused Cloud versions from the obsolete token names or superseded token/deck images. Check that current Enzo and Lexi tokens, the Complications decks, and the control board front still render normally. The board front now comes from the stageControlBoard job in assets/Objects/Stage, with its existing image URL preserved.

**ForcePurge and build wording:** With TTS closed, run FULL using the current review sheet. Check that the main save no longer contains the removed music-library entries or debug UI registrations, and that the session-start copy also omits them. Its summary should explicitly say that five bundle URLs (18 objects) were removed from the session-start save for staged onboarding. Load the copy and check the stage board, control board, roll-broadcast images, and both normal and Hunger dice. A remaining Resolve decision should stop preflight with a clear message.

**Live review import:** Change a decision in the static review area of Integrated assets, then run FULL. Preflight should report loading the decisions from Google Sheets without asking for a CSV. The session-start report should include the review source and fetch time. If the sheet cannot be read, FULL should stop during preflight before modifying the save or Cloud assets.

**Skybox retention:** Save the main game with any chosen skybox, then run FULL. The report should say the active skybox was kept automatically, even if that image has no review decision. Load the generated session-start copy and check that it uses that skybox. Other uses of the image still require a review decision.

**How to verify:** Load the session-start copy from the TTS main menu. Check that only the host sees the centered onboarding bar. Once the host table is ready, connect a player. Check that their assigned color appears while their chair, camera, and HUD update wait. Click through **1 · Location A** … **6 · Other Bundles**, then **7 · Place Stored**, **8 · Refresh HUD**, and **9 · Seat Players**, checking that each button becomes available after the previous one finishes. Place Stored puts back anything that was out on the table. Player sheet pages 1 and 2 are placed on the table, and pages 3 and later are parked under the table, along with the signal fires. The bar should disappear and the player's chair, camera, and HUD should be ready. Check the soundscape, table fog, weather particles, and Hunger smoke. Connect again after finishing and check that seating works without rebuilding the Global HUD.

#### 🔵 Global blindfold during scene and table changes

**How to verify:** With only the Storyteller in TTS and **Assume Players Connected** on, start a scene from Downtime, play a different scene, switch tables, and end the scene from the Dashboard. For each change, check that the blindfold stays down while the table updates and lifts afterward.

#### 🔵 Character-sheet overlays after seating

**How to verify:** Generate and load a fresh session-start save with **Assume Players Connected** off. Complete onboarding, turn it on, then switch from Intermission to Play. Check that all five opening spreads show their dots and page controls. Turn a spread forward and back. If a player is available, check that their sheet also returns when they reconnect with **Assume Players Connected** off.

#### 🟡 TOR-750 — Consolidated spreadsheet imports and runtime catalogs

> **Agent-assessment note:** An agent can run the migration and FULL build, compare catalog data, and query the resulting Lua state and objects. You still need to recognize the intended portraits and figurine art in TTS and visually confirm that entries without portraits lay out correctly.

**How to verify:** After the cutover is merged, run `node .dev/scripts/migrate_npc_roster_keys.js` to preview the eight roster key changes. Run it with `--apply` to update the local roster and make a backup. Close TTS and run FULL on a copy of the save. In TTS, check Laleh's portrait on Rashid's Page 4, check one Named and one Generic figurine, and apply then reverse a Complication. In the Dashboard, check the Catalog and the two Memoriam panels, then open a Generic figurine's tier picker. Verify the live save only after the copy passes.

After FULL, use Save & Play to install the updated Lua. Check Enzo's portrait on Fomórach's Page 4 and confirm that a relationship with no assigned portrait still shows its text.


#### 🟢 Complications discard pile stays unlocked — direct author request

**How to verify:** Build and Save & Play with the existing discard pile present; it should unlock and settle onto the board. Reveal a categorized card, discard a selected card, and hide/show the board: the discard pile should remain unlocked when visible, including after it merges or is replaced. Category-removal consistency is still under investigation; this change fixes the discard lock only.

#### 🟡 Complications card GUIDs and player roll controls — direct author request

> **Agent-assessment note:** The gateway can audit unique GUIDs, locks, saved operations, and per-colour UI attributes. You still need a real targeted player and another connected player to confirm that the first loses the controls while the second never does, including after reload.

**How to verify:** Build and Save & Play, then start a fresh Complications game from a save before the broken setup. The old empty-GUID game has overwritten card records and cannot be safely resumed. All ten dealt cards should have distinct nonempty GUIDs, unlock, and respond to flips. The targeted player’s roll controls should hide when the game starts and remain hidden if the board is temporarily hidden or the game is reloaded. Other players and different roll IDs should retain normal controls. Ending the game should restore normal roll-panel behavior. Check Impending Doom copies and save/reload during dealing too.

#### 🟢 Complications stored pile GUIDs — direct author request

**How to verify:** Build and Save & Play with the one-card game still saved. The remaining nine cards should deal and unlock. In a fresh game, move the gameplay deck away from its snap; dealing, category transfers and replacements should continue using that same deck. Check a nearly exhausted deck through its final two cards, then stop the game. Both masters should remain unchanged.

#### 🟢 Complications fixed staggered dealing — direct author request

**How to verify:** Build and Save & Play, then start a game. Ten face-down cards should deal to randomized slots at fixed short intervals, with no per-card readiness wait. After the last deal, cards should unlock and flips should select them. Save & Play with the previously stalled game: the remaining nine should deal without duplicating the first. This replaces the readiness checks and card-loading timeout expectations in the earlier setup entries below.

#### 🟢 Complications first-card readiness timeout — direct author request

**How to verify:** Build and Save & Play, then start Complications. All ten cards should deal even while custom images are loading; each card should be held locked until setup finishes. Confirm the cards unlock afterward and a flip selects the card. Retry the saved stalled game too. If it still times out, copy the complete warning: it now includes the card GUID and spawning/loading flags, or says the card is missing from the world.

#### 🟢 Complications setup lag and first-card stall — direct author request

**How to verify:** Build and Save & Play, then start Complications with the full master decks. The board and disposable deck should move into position, and all ten cards should deal with short gaps, without the previous long freezes. Once dealing finishes, face-down cards should unlock; flipping one should select and resolve it as usual. Save & Play during a deal (or with the previously stalled game still saved): the remaining cards should deal without duplicating the first card. If an object fails to load for 30 seconds, a Storyteller warning should name the unfinished operation and slot instead of leaving the game silently stuck. Save & Play retries that saved operation. Also check a category replacement and Impending Doom redeal, then end the game; both masters should remain unchanged.

#### 🔵 Complications staging, broadcast Difficulty and enhancement highlighting — direct author request

**How to verify:** Enhance a selected card on the board and a manually selected external card. Cyan should move immediately to the enhanced representation, leaving the buried original unhighlighted; unenhancing should restore cyan to the original. A negated card should retain red only on its visible representation. Exercise Impending Doom and card replacement: temporary cards should appear outside the board’s snap area, never above its centre. Resolve a roll with 3 successes against Difficulty 7, then earn +4 from Complications: the final broadcast should show 3 successes vs. Difficulty 7 and WIN +0. Rebroadcast that roll and check the same values.

#### 🟢 Complications master decks and fast transfers — direct author request

**How to verify:** Finish any older Complications game before updating the save. Run Full build and reload the save from TTS’s Games menu to load the two masterDeck tags and sorted decks; alternatively add masterDeck to each source Deck and use Debug → Sort Master Decks. On loading, a missing/duplicate master or descending index among its first five cards should warn only the Storyteller. Sorting should preserve both masters’ GUIDs, positions and card counts, with duplicate indices adjacent.

Start a game and verify that both masters remain unchanged. A disposable ordinary deck should appear two units above its board snap, shuffle, then deal ten cards from its top in brief steps. Unchecked card types must be absent from that copy. Reveal a categorized card: matching cards already in piles should transfer together, while face-down board cards move in steps; shuffle before replacements. Disable category restrictions and apply/reverse Impending Doom to check that all face-down cards are returned and redealt. Save/reload during setup and a category transfer, then finish: all disposable decks and loose tagged cards should disappear immediately and the board should return home, preserving both masters and the final roll result. External manually drawn Complications are intentionally included in cleanup.

#### 🟡 Complications camera and card unlocking — direct author request

> **Agent-assessment note:** The gateway can prove the camera commands, target colour, card lock states, and continuation after reload. You still need connected players to confirm that the resulting camera composition is comfortable and actually points where intended on their clients.

**How to verify:** Start Complications with another player connected. Everyone should look toward the participating player’s dice tray, shifted toward the board. Once dealing finishes, face-down cards should unlock without a SetLock error. Reveal a card, then right-click Select: the remaining face-down cards should unlock while the revealed card stays locked. Repeat after saving and reloading an unfinished game.

#### 🟡 Deck of Complications base system — direct author request

> **Agent-assessment note:** An agent can automate the deck/state arithmetic, card identities, conditions, cleanup, persistence, and final roll mutation. You still need to judge the live board interaction, highlight colours, camera framing, and the feel of the reveal/select/enhance flow as a player would experience it.

**Context:** Implemented on `feat/deck-of-complications`; the ten reviewed automation requirements are now implemented. Automate toggles the recorded application; enhancing the card first still reverses its previous variant on the next click. Linear could not be updated because the connector requires reauthentication.

**How to verify:** After checking out this branch, restart the dashboard and Save & Play using the supplied save. Start Complications from an eligible PC roll, once before confirmation and once after it. Verify ten face-down cards appear; reveal one and wait for its flip to finish. It should lock, select itself, update the total, and remove matching-category cards immediately. Right-click Select to allow the next reveal.

Try Enhance, Negate, Random, Adjust, category restoration, and right-click Negate to discard. Negation must not change value; discarding must remove the original contribution and replace the slot. Enhanced copies must never enter the discard pile. Hide and show the game with the new HUD button; save/reload both visible and hidden games and continue playing. Finally use Stop and Confirm: the original target roll should receive the additive margin change and become confirmed, with no repeated Hunger, Stains, or Willpower consequences. Verify each game excludes cards unchecked for its roll type in the Sheet, and that all ten revealed cards or an exhausted eligible deck still allow Stop.


**Automation checks:** Apply Cognitive Dissonance, enhance it, and click Automate twice: the first click must remove the original two-die limit, and the second must apply the one-die limit. Verify the WP refresh variants, Messy Critical reroll block/cost, Blood Surge block and omitted Discipline Bonus; clear these Conditions manually afterward. With both Beast Ascendant Conditions active, a Hunger 1 must cancel one 6–9 and a separate normal 10, never changing physical die faces.

For Blood Rush, reverse once while the four choices are visible and once after choosing the Clan Compulsion. Repeat after saving/reloading during the choice; another Compulsion must never be removed. For Impending Doom, reveal one of its copies before reversal: it must remain, while other copies disappear and face-down holes refill. Reverse the base application before applying enhanced; retained copies count toward the four-per-original limit. At Cross Purposes must affect another PC's active Project and reverse that same change. Buzzkill's displayed capped margin must match the final roll result. Select an external face-up Complication with the Spotlight hotkey and Enhance it; its value must not enter the total.


### Storyteller Dashboard pins from 2026-10-21

#### 🟡 NPC unseating, roll guidance and cleanup, and the Intermission theme — direct author request

> **Agent-assessment note:** An agent can verify unseating, roll-card text, cleanup, track identity, and stored volume values. You still need a connected player to read the guidance on their actual surface and to listen for the Intermission track at half volume before reload and full volume afterward.

**How to verify:** Restart the Storyteller Dashboard, reload the Toronto Rising save, then Save & Play.

1. Seat an NPC, then drag that seated NPC off the dashboard board. Their chair should become empty and the NPC should return to the roster; they should not merely become dark or remain attached to the chair.
2. Start a Project Launch roll. Its open card should name the two configured traits and calculated Difficulty near the top. At a location with **Reroll All Dice with Willpower**, the card should warn about that rule while **Spend WP** is available, then tell the player that all eligible dice must be rerolled before confirming.
3. Finish a player roll and a Storyteller roll, then change scene or phase. The completed cards should clear. A live unfinished roll should remain.
4. Move from End into Intermission. The TR Loop should start at half of its normal volume. Save while in Intermission, reload that save as the start of a fresh session, and confirm the same track restores at its normal full volume.

### NPC Sheet stats, Superhuman and token badges

#### 🔵 NPC Sheet stats, Superhuman and token badges — direct author request

**Context:** The 14 obsolete local edits were cleared, the Sheet values now load cleanly, and the redeployed writer recognizes every required column. Generated TTS token art now has one lit/dark pair per NPC, without badges; 4,140 obsolete tier variants were removed locally and from Steam Cloud. The 3,289 current owned Cloud assets are in sync, apart from the same 14 unrelated files intentionally protected by the current save. This row is ready for live verification below.

**How to verify:** Restart the Storyteller Dashboard, reload the Toronto Rising save in TTS, then Save & Play.

1. Open several named, generic, named Memoriam and generic Memoriam stat windows. Confirm that Sheet pools, attacks, powers, Advantages and notes are present. Exceptional pools should have twice their listed exceptional Difficulty: for example, Difficulty 5 makes a 10-die pool. Advantages should be editable but should not appear as roll choices. In Notes, Ctrl+B / Cmd+B and Ctrl+I / Cmd+I should bold and italicize selected text without showing a formatting toolbar.
2. Add a generic NPC and select each available tier, including Superhuman where the Sheet provides it. The stage token and its drag image should show the tier badge. An unconfigured generic in the roster should have no tier badge.
3. Open the Memoriam roster. Every named and generic Memoriam token should show its year badge. After selecting a tier for a generic Memoriam NPC, it should show both badges, arranged from the top-right toward the left.
4. In TTS, spotlight a Memoriam NPC and a tiered generic NPC. Their generated spotlight token images should not contain year or tier badges. Change the generic's tier and confirm its Dashboard badge changes while the TTS spotlight token keeps the same image.

### Memoriam NPCs on the roster

#### 🔵 TOR-746 — Memoriam tab lists the sheet NPCs, and a dragged token can spawn

**How to verify:** Restart the Storyteller Dashboard, then Save & Play.

1. Open the Scenes tab and the NPC Roster. Click **Memoriam**. You should see year buttons (Modern, 1900s, 1800s, 1700s) and a row of location buttons. Unique NPCs sit in coloured groups titled Memoriam Present, Memoriam 1900s, Memoriam 1800s, and Memoriam 1700s. Crowd NPCs sit in grey groups. Click a year, then a location: the list shows only NPCs that match both. Click the same button again to clear it.
2. Start a Memoriam on a real period (not Just Smoke) and Advance. The top of the Memoriam roster should say **This Memoriam** and list NPCs for that period. Just Smoke, and any phase that is not Memoriam, should hide that section.
3. Drag one unique Memoriam NPC onto the stage. It should appear as a figurine. Click a crowd group (for example a Servant), pick a tier if it asks, and it should queue the same way other generic NPCs do.
4. Right-click a Memoriam token and set Year to something like `1800s, 1900s`, then close the window. Restart the dashboard (or let it refresh the sheet). That year should still be what you typed.

### Location Aspect conditions

#### 🟢 Location condition implementation — direct author request

The 20 missing location conditions now use the shared registry and scene-presence system.
After building and using Save & Play, follow [the location condition checks](PC%20Data%20%26%20Tracking/Location%20Aspect%20Conditions.md#in-game-verification).
In particular, check that conditions disappear on absence or scene changes, that Dupont requires
all dice on a Willpower reroll, and that the Cemetery prevents Oblivion Stains.
The Storyteller still chooses narrative Ambitions and Desires and decides whether a Distillery
Launch concerns a criminal Background.

Local tests pass; in-game confirmation is outstanding. Linear could not be updated because
this session has no Linear connector.

Dashboard follow-up: open Roll Options on a Launch in the Distillery District, enable
**Launch increases a criminal Background (+2)**, save, and reopen it. The choice and bonus
should persist. Other roll types and locations should not offer that checkbox. Active
stat conditions such as **Resolve Halved** should also be listed, and reopening options
must not increase the available Willpower rerolls.

#### 🟢 NPC conditions — direct author request

Restart the dashboard, build and Save & Play. Follow the [NPC condition checks](PC%20Data%20%26%20Tracking/Location%20Aspect%20Conditions.md#npc-verification-in-tts).
Start with two vampire NPCs at Casa Loma: both present NPCs should receive the Blood Potency
increase, while an absent NPC should not. Then check Redemption House: the NPC equivalent
reduces Willpower by one quarter, rounding the remaining capacity down (8 becomes 6; 7 becomes 5).
Resolve itself is halved: a Resolve 5 + Survival 2 pool becomes 2 + 2 = 4 dice. Configure reads
an individual Resolve pool when present; otherwise enter the attribute rating and check
**The chosen pool uses Resolve** for a broad or differently named pool. Unrelated Mental pools
and saved ratings stay unchanged. Leaving restores capacity and preserves damage.

Check the special Willpower and Rouse rules on the NPC's own roll, plus a generic NPC that is
later kept. Costs, Stains and queued checks must stay with the right NPC and never affect Black.
Compulsions, Ambitions, Desires and unknown Drowning pools are Storyteller choices.
Local behavior tests and build checks pass; these live-game checks are still outstanding.
This session has no Linear connector, so no Linear issue could be created or updated.

#### 🟢 NPC custom roll traits and difficulty rules — separate author request

Restart the dashboard, build and Save & Play for the bridge changes.

1. Edit the name of an Exceptional roll, Attack and Power in NPC Stats. The Pools bar should
   slide above the row and Difficulties below it. Move into those controls: they should stay
   open until focus leaves the row. Close/reopen Stats and confirm the values remain.
2. Give an 8-die custom pool **Resolve + Composure**. At Redemption House it should plan 6 dice.
   With Resolve alone it should plan 4. An associated Skill with a +2 condition should add two
   dice. A linked Attack/Power should inherit these settings or use its own override, once.
3. Set difficulty **3**: choosing that custom roll should set 3 automatically. Set **2-5**:
   only those four values should appear. Set **4+**: lower values should disappear while **–**
   remains. Choose a different unconfigured roll and confirm the filter clears.
4. Repeat an Attack and Power pick and confirm the planned pool, damage bonus, Rouse checks
   and chosen difficulty reach the correct live NPC roll. Making the NPC absent or leaving
   the location should remove the condition's pool modifier.

Automated editor, planner, import-preservation, browser-layout and Lua controller checks run
locally; live TTS verification is outstanding. This session has no Linear connector.

### Memoriam NPC list moved off the skybox sheet

#### 🟢 TOR-745 — Memoriam periods still load after NPC columns leave the skybox sheet

**How to verify:** Save & Play. Open Memoriam on the Storyteller Dashboard for a character who has periods, such as Lucien. The period bar, years, locations, and panel names should still be there. The popup still does not list that period's NPCs. The new figurine files are not in Steam yet; they upload on the next full build with TTS closed.

### ✅ Later Downtime session title

#### ✅ 🟡 TOR-744 — Session title on the location line during Downtime

> **Agent-assessment note:** The gateway can verify the correct text, phase gating, colours, font attributes, and element positions. You still need to judge the rendered letter spacing, word gaps, relative size, and one-line fit on the actual TTS overlay.

**How to verify:** Save & Play. You need a session title set (the one that already shows in gold during Prologue, such as THE DEVILS YOU KNOW).

1. Start the session so the overlay says **PROLOGUE**. The session title should still be the gold line above the word PROLOGUE, and the date should not be there.
2. Apply a scene, then end it so the overlay says **DOWNTIME** and shows the date (Monday, September 21st, 2026, or whatever the Downtime clock says). Between the session number and that date, the session title should appear in the same gold, bold and italic, with a space between each letter and a wider gap between words. It should be smaller than the Prologue title, about the size of a district name, so the whole title fits on one line. The date and the word DOWNTIME stay where they are.
3. Apply a scene again. The gold title should leave, and the district and site should come back in white with the red diamond.

### High — NPC roll preliminary pools

#### 🟢 TOR-743 — NPC Dashboard rolls match PC Willpower / Frenzy / Discipline pools

**How to verify:** Restart the dashboard (`npm run dev` from `.dev/storyteller-dashboard`). You do not need Save & Play for this one — it is dashboard planning that already talks to the live roll bridge. Use a vampire NPC with Stats filled in (Willpower, Humanity, Blood Potency) and some Willpower damage on their tracker if you can.

1. Start a **Willpower** roll for that NPC (drag onto Willpower, or the roll ring). The pool should show dice equal to their empty Willpower boxes (max minus superficial and aggravated). Hunger dice should not appear.
2. Start a **Frenzy** roll. The pool should be those same undamaged Willpower dice, plus one third of their Humanity rounded down (for example Willpower 4 with no damage and Humanity 5 → 4 + 1 = 5 dice).
3. Start a **Discipline** roll, then open **Roll from the NPC's stats** and pick a pool such as Physical. That pool's dice should include their Blood Potency Discipline Bonus on top (and Hunger can take from the total as usual). A power pick should still get that bonus as well.

### ✅ Dashboard owns the libraries; the table keeps the live scene

#### ✅ 🟢 TOR-739 — Dashboard owns saved scenes and Storyteller setup; TTS keeps the live table

**How to verify:** Restart the dashboard (`npm run dev` from `.dev/storyteller-dashboard`), then Save & Play. You do not need a full build.

1. With the dashboard open, play two different saved scenes. Switching should work, and it should not matter whether the save still has an old copy of the library.
2. On the scene that is linked to the dashboard, change the clock. Save the game, load that save, and confirm the table comes back as that scene and the dashboard still shows the new clock.
3. Close the dashboard. A player should still be able to start a roll from their dice bag and confirm it.
4. Open the dashboard again and run a Storyteller roll. The dice should land and the broadcast should show. Reload the save. That finished roll should be in Recent rolls on the dashboard. The old in-game Storyteller roll panels should be gone.
5. Open the Storyteller HUD. Scenes, Stats, and Projects should be gone. Phases should still be there. Change the clock or a character stat from the dashboard and confirm the table updates.

### ✅ Staged NPC walks up for a Storyteller roll

#### ✅ 🔵 TOR-738 — Staged NPC steps to the Storyteller dice tray

**How to verify:** Save & Play. You do not need a full build. Be in a normal scene (not Scatter) with at least one NPC standing on the stage, not sitting in a chair.

1. From the Storyteller Dashboard, start a roll for that staged NPC and click Roll so the Storyteller dice tray rises.
2. As the tray comes up, the figurine should glide forward to line up with that tray, a bit in front of the Center spot, and drop (or rise) to the height they would stand at in the Center group — the same height as an NPC already standing there. They should face rotation 0, with the bright spotlight on them, and stay there while the tray is on the table, including after the dice settle.
3. Clear that roll so the tray and dice go away. The figurine should glide back to the spot, height, facing, and light they had before the roll.
4. Roll for an NPC who is sitting at the table, and roll once in Scatter Mode. Those should look the same as they do today: the seated NPC stays in their chair, and Scatter does not pull anyone to the Center spot.

### ✅ High — Debug Light button

#### ✅ 🔵 TOR-736 — Restore Debug Light on the Storyteller debug panel

**How to verify:** Save & Play so the Storyteller HUD XML reloads (a full build is not required for this one).

1. Open the Host **== DEBUG ==** column on the Storyteller toolbar.
2. You should see **Debug Light** again, just above **Debug Camera**.
3. Click it: a grid of in-world spotlights should appear. Click one to open the Cartesian / spherical sliders (the same tuner as before).

### ✅ High — Downtime has no stage

#### ✅ 🟢 TOR-735 — No stage during Downtime (stuck Mara / Mylène)

**How to verify:** Save & Play so the new Lua loads. You do not need to restart the dashboard for this check.

1. With no scene on the table (End Scene, or Intermission), open the Scenes tab. The stage area should stay **(No Active Scene)** with seats only — no Mara, Mylène, or other NPC tokens on the board.
2. Try putting an NPC on the stage from the roster while still in Downtime (or with no scene). TTS should refuse with a clear message that there is no stage, and nothing should appear in the world.
3. Start a normal scene, place one NPC on the stage, then End Scene. That NPC should leave the stage. File → Save, quit to the main menu, reload the save: they should still be gone (not stuck from the old Scatter leftovers).
4. Optional: start a Memoriam from Downtime — Memoriam may still use the stage; leaving it for Downtime should clear stage NPCs again.

### High — Scenes drag-and-drop

#### 🟢 TOR-733 — Scenes DnD rolls bridge (secret-safe, reveal, duplicate)

**How to verify:** Restart the Storyteller Dashboard (`npm run dev`), then Save & Play so `dashboard.rolls` reloads.

1. On the Scenes tab, right-click a seated PC or a staged NPC. Edge slide-out panels should animate in on the left / bottom / right. Drop (or click) **Standard Roll** on Panel A and confirm a roll starts in TTS.
2. Run an NPC roll as secret. On Panel A, try **SECRET-SAFE: Broadcast** — players should not see dice faces. Then **Reveal & Broadcast** (or Reveal Quietly) and confirm the outcome becomes visible as intended.
3. Finish a PC roll, then drag that roll card onto the stage board. It should broadcast to the table.
4. Optional: drag a staged NPC onto an empty chair — they should seat (lit), not leave a duplicate on the stage.

### ✅ High — Cloud assets (local `assets/` → Steam Cloud)

These four rows share one build. Close TTS, run `npm run build:full` with Steam running, reload the save, then Save & Play. Mark each row only after its own steps pass.

#### ✅ 🟡 TOR-728 — NPC art from Steam Cloud (figurines, tokens, roll banners)

> **Agent-assessment note:** An agent can audit every URL, hash, ownership record, and missing-image flag. You still need to recognize that each figurine, token, and banner shows the correct character artwork and looks acceptable in TTS.

**How to verify:** After the build and Save & Play above:

1. Put Benedict Kincaid (or another catalogued NPC) on the stage. The figurine and its spotlight token should look normal.
2. Start a roll for that NPC. The roll banner should show their figure (the Custom UI name is now `rollFigure_<key>`, not the bare character key).
3. Seat a PC. Their seat figurine should match the character.
4. On the Storyteller Dashboard roster, open an NPC: the headshot and token should still appear (they are served from `assets/NPC Art/` on disk).

#### ✅ 🟡 TOR-729 — Dice faces, companion toggle and Blood Potency marks

> **Agent-assessment note:** An agent can inspect the CustomObject data, face URLs, toggle state, and mark assignments. You still need to visually recognize the dice faces and confirm that the companion and Blood Potency marks are legible and correctly oriented.

**How to verify:** After the same build and Save & Play:

1. Draw a normal die and a Hunger die from a player's bag. Both faces should look as before.
2. Flip a companion toggle on the table. Its faces should still change.
3. On a character sheet, change Blood Potency (or look at the Page 1 / Page 2 Blood Potency marks). The surge / mending / discipline marks should still show the right art.

#### ✅ 🟡 TOR-732 — Site cards, district cards and skyboxes

> **Agent-assessment note:** An agent can audit asset URLs, hashes, object assignments, and missing-image errors. You still need to look at the cards and skyboxes in TTS and confirm that the right artwork is readable, correctly oriented, and free of visual defects.

**How to verify:** After the same build and Save & Play:

1. On the location overlay, open a known site card (for example a downtown site). The card art should appear.
2. Open one of the seven cards that were new to TTS: Hockey Hall of Fame, Underground Med Clinic, or any of the five Warrens sites. Those should now show Cloud art instead of a blank or GitHub fallback.
3. Switch the skybox from the Scenes tools to a few named skies and to Generic. The sky should change; named skies should match the sheet keys.

#### ✅ 🟡 TOR-730 — HUD art, character sheet faces and Global panels

> **Agent-assessment note:** An agent can verify asset references, UI image attributes, and panel visibility for each colour. You still need to inspect the rendered HUD, sheets, and panels for the intended artwork, scale, cropping, and readability.

**How to verify:** After the same build and Save & Play:

1. Open the map, the right sidebar and a couple of reference panels (Coteries, Prince's Court, Frenzy). Icons and panels should look as before.
2. Advance a session far enough to show a blindfold overlay. Blindfolds 1–32 (including 8, which was missing from the mirror) should all work.
3. Open each PC's character sheet pages. The front and back faces should match that character; Page 5 project dice and the Prince's Court large yellow dots should still look right.
4. Known gap: Color Blitz has toggle buttons but no reference panel image yet. Clicking that coterie popup will show a blank until you drop `refPanel_Coteries_colorBlitz.webp` into `assets/HUD/CorePanel_Center/Coterie References/` and rebuild.

### High — session / join

#### ⏰ 🟡 TOR-439 — Join-stress re-verify after Global HUD remount weight cut

> **Agent-assessment note:** An agent can collect sync traces, remount counts, durations, and final per-colour UI state under scripted seat changes. You still need multiple real clients to join and reconnect while you judge pauses, missing HUDs, and whether interaction remains responsive.

**Status:** Linear **In Progress** (verification gate; code already shipped). Needs other people at the table — not a solo Save & Play.

**How to verify:** Run the multiclient playbook in [TOR-439-join-xml-spike-verify.md](Step-By-Step Playbooks/TOR-439-join-xml-spike-verify.md). On the Host, arm the minimal join XML, have the struggling client connect, then restore in stages. Watch **step 2 (HUD / Refresh UI)** especially: after the TOR-444 remount-weight cut, does that client stay connected through the full Global HUD remount? Optionally also try a normal (unarmed) join to see whether the Arm pipeline is still needed at all.

### High — dashboard pins from 2026-10-13

These four rows have no Linear issue yet: the Linear connection was down when they shipped. An agent will file them and add the ids here.

#### 🔵 Scatter Mode fixes — trays, groups, Compulsion cards

**How to verify:** Save & Play, start the Play phase, and switch to Scatter.

1. **Seating on entry:** before switching, seat two or three NPCs between PCs on a wood table. After the switch, all five PCs should be in five different groups, and the seated NPCs should stand on the NPC arcs around the groups, not in PC spots.
2. **Trays:** start Storyteller NPC rolls for NPCs in two different groups. Each tray should rise level, turned only to face its group. Clear one roll from the dashboard: that tray should drop out of sight and its light should go off. Start another roll for that group: the tray should come back level.
3. **Dashboard follows the player:** open a player's in-game group strip and click a different group. Within about a second, the dashboard's Scenes tab should show that PC in the new group.
4. **Compulsion card:** give a player a chosen Compulsion, then move them to another group. The card should travel with their sheet and bags.

#### 🟢 Table chairs are drawn once per session

**How to verify:** Save & Play.

1. From Intermission, advance to Play. Under the cover, the PCs should land in a newly shuffled order on Table B.
2. Play two or three library scenes on Table B, then End Scene. Every PC should keep the same chair each time, with any NPCs seated after the PCs (chairs 6 and up).
3. Advance through Spotlight and End back to Intermission: the chairs should still match. Advance to Play again: only now should the PCs get a new order.
4. Disconnect a PC and reconnect them on Table B: they should return to their own chair.
5. On Table B, drag a PC onto another PC's chair in the dashboard seat row: they should swap. Play another scene or End Scene: both should keep their new chairs. Dragging a PC past chair 5 (or an NPC into chairs 1–5) should be refused with a short message.

#### 🟢 NPC token names and stage token order

**How to verify:** with Steam running and TTS closed, run `npm run build:full` from the repo root (it redraws every token, uploads the art to Steam Cloud and updates the links), then Save & Play.

1. Put Benedict Kincaid, Severin Koslov and a Guard Ghoul on the stage. Their Stage Control tokens should show full names on both sides.
2. Clear the stage and add several NPCs. From the Storyteller seat, the first token should appear in the top-left corner of the board, then fill to the right, then down.

#### ✅ 🟢 Project launch rolls open for the player

**How to verify:** Save & Play with the dashboard running. On the PCs tab, open a player's Projects and add a project. The fields still needed glow gold; fill them in until **Roll** lights up, then click it. The roll should appear in the dashboard Rolls column with its difficulty set **and** open on that player's screen, without re-picking the difficulty.

### High — NPC Stats (pin 19)

These rows have no Linear issue yet: the Linear connection is down. An agent will file them and add the ids here.

#### ✅ 🟢 Generic NPCs get a stat tier

**Context:** Each generic type (every "Police" figurine, say) now has up to four stat blocks: Weak, Average, Gifted and Deadly. A generic added to a scene remembers which one it uses, and shows it as a small badge.

**How to verify:** restart the dashboard (`npm run dev`), then Save & Play.

1. In the Scenes tab roster, open **Generic**, right-click any Police token and click **Stats**. Fill in at least the Health box on the **Average** and **Deadly** tabs (any numbers), then click off to save.
2. Click a Police token in the roster. A small "which tier?" window should open with Average and Deadly. Pick Deadly. The token goes into the Send queue (its line should say "Deadly") and onto the stage with a Deadly badge at its top-left. Send.
3. In TTS nothing looks different, but on the dashboard the stage token and its "In this scene" token should both show the Deadly badge. Seat it in an empty chair: the seat should show the badge right of the chair number.
4. Right-click the in-scene token, change **Tier** to Average, click off, and Send. The badges should switch to Average.
5. Save & Play again: the badge should still be there (the tier is saved with the scene).
6. Give a different generic type only one tier block, then click one of its tokens: it should go straight onto the stage with that tier, no picker.

#### ✅ 🟢 NPC trackers: Health, Willpower, Hunger and Rage on the dashboard

**Context:** Every NPC on the table now has trackers that TTS keeps, like a PC's: Health and Willpower damage, plus Hunger (vampires) or Rage (werewolves), which start at 1 or 2. Named NPCs keep theirs for the rest of the night (a new night starts them fresh); a generic NPC keeps its own with the scene it is in.

**How to verify:** restart the dashboard (`npm run dev`), then Save & Play.

1. Give a named vampire NPC a stat block (right-click it in the roster, **Stats**: kind Vampire, Health 5, Willpower 4). Put that NPC on the stage and Send.
2. Click the NPC's stage token once, without dragging. A small trackers window should open by the token, showing 5 Health boxes, 4 Willpower boxes and a row of five Hunger dots with 1 or 2 filled. Double-clicking the token should still light or darken it, without opening the window.
3. Click the Health row. The damage ring opens: left-click **Superficial** twice and **Aggravated** once. The boxes should fill to match within a second or so. Right-click **Superficial** to take one away.
4. Left-click the Hunger row until it reaches 3. A small red droplet with a "3" should appear at the top-right of the stage token. Seat the NPC: the droplet should show at the top-right of the seat too, and clicking the seat should open the same trackers window.
5. Do the same with a werewolf NPC (kind Werewolf in Stats): the window should show a Rage row instead of Hunger, with an orange droplet at 3 or more.
6. Add a generic NPC, damage it, then play a different scene and come back to the first one: the generic's damage should still be there. Advance the clock past the next dusk: the named NPC's trackers should start fresh (no damage, Hunger 1 or 2) the next time it appears.
7. Play a scene whose clock is set to present day and repeat step 2. The trackers window should work, and the TTS console should show no "[NpcTrackers] Could not resolve tonight's dusk" error.

#### 🟢 NPCs roll from their stat blocks

**Context:** An NPC with a stat block can now roll straight from it: pick a pool, attack or power and the dashboard builds the dice (Hunger or Rage dice included, discipline bonus, every rouse check). Blood Surge is a live on/off droplet on the roll card, and a Storyteller roll will not roll until a difficulty (or **–** for none) is picked. A failed rouse check raises the NPC's own Hunger, not the Storyteller's. The broadcast shows one line such as "Marcus attacks with Brawl (Claws)". Spending Willpower on a reroll costs the NPC 1 superficial Willpower, and vampires get a **Mend** button on their Health.

**How to verify:** restart the dashboard (`npm run dev`), then Save & Play.

1. Give a named vampire NPC a stat block: kind Vampire, Blood Potency 2 (their Hunger comes from the trackers window). Add a pool (for example Brawl 6), an attack using it with a +2 bonus, and a Potence power at level 1 with 1 rouse check and the Brawl pool. Also add an Oblivion power with 1 rouse check and no pool (passive).
2. Put the NPC on the stage, right-click its stage token and start a roll. On the NPC roll card, click the new **Roll from the NPC's stats** icon. A window should list the pool, the attack and the powers, each showing the dice it would roll; hovering one explains the breakdown. Notes from the stat block show at the bottom.
3. Click the attack. The dice should appear in TTS with as many red Hunger dice as the NPC's Hunger. Roll. If it wins, the broadcast should read "<name> attacks with Brawl (<attack name>)", ending with the attack name and "+2".
4. Start another roll and pick the Potence power. The roll should include one rouse die. If that rouse die fails (1–5), the NPC's Hunger in their trackers window should go up by one, and the Storyteller seat's Hunger should **not** change.
5. Pick the passive Oblivion power: it should roll only the rouse check (an Oblivion rouse die), finish by itself, and broadcast "<name> activates …".
6. Blood Surge is now an on/off switch, like a player's surge bag. Start a Standard or Discipline roll for the vampire NPC and pick a pool. On the roll card's icon column there is a hollow blood droplet: click it. It should turn solid red and glow, and the pool should gain the Blood Potency's surge dice (red Hunger dice first, up to the NPC's Hunger) plus one rouse die, without picking the pool again. Click it again: those dice should come back out and the droplet goes hollow. The **Blood Surge** button in the "roll from stats" window does the same thing and stays in step with the droplet; with Blood Surge on, picking a different pool or power keeps it on. Roll with it on: if the surge's rouse die fails, the NPC's Hunger goes up by one.
7. After a roll, pick some dice on the NPC roll card and click **Reroll the picked dice**: the NPC's Willpower should take 1 superficial damage in the trackers window, once per reroll. (Every picked-dice reroll on an NPC roll now counts as their Willpower reroll; rerolls of a player's dice charge nobody.)
8. Open the vampire's trackers window, click Health and pick **Mend**: a rouse check rolls by itself and the NPC heals the Blood Potency's mend amount of superficial damage.
9. Roll a power with rouse checks with the difficulty set to **–** (no difficulty), and confirm it. Every failed rouse check should still raise the NPC's Hunger (this used to be skipped when a roll had no difficulty: Mara's Arms of Ahriman rolls on 2026-10-13 failed three checks and her Hunger stayed at 1).
10. Start a new NPC roll and pick a pool, but do not pick a difficulty. The Roll and Take Half icons should be greyed out, and hovering Roll should say "Pick a difficulty first (– for none)". The difficulty strip's first cell now reads **–** instead of 0. Click **–**: the strip folds to "vs. –", Roll lights up, and the roll comes out as a plain count of successes. Picking a power that changes the roll type (for example a Discipline power on a Standard roll) should keep the difficulty you already chose.

#### 🟢 Keep a generic NPC as a character

**Context:** A generic NPC who turns out to matter (say "Officer Bradley", a Police figurine) can now be kept as a character. They get their own stat block (copied from their tier), keep their name, and can be brought back into later scenes from the roster. Their trackers carry from scene to scene for the rest of the night. TTS keeps no list of kept characters; the dashboard does.

**How to verify:** restart the dashboard (`npm run dev`), then Save & Play.

1. Add a Police generic to the scene with a tier (as in "Generic NPCs get a stat tier"), name it, Send, and give it some Health damage in its trackers window.
2. Right-click its "In this scene" token in the roster. Click **Keep as a character**: the button should turn to "Kept as a character", the Tier select disappears, and **Stats** now opens a single stat block (not four tabs) with the tier's values already filled in. The damage should still be there.
3. Play a different scene. In the roster's **Generic** view, a **Kept** list should show the character by name. Click them: they go into the Send queue on their figurine, then Send. They should appear on the stage with the same name, and their trackers window should still show the damage from step 1.
4. Right-click them in "In this scene", click **Kept as a character** once (it turns red, "Click again: delete their stats") and once more. They become a plain generic again and disappear from the Kept list.

### High — NPCs and dice no longer wait under the table

#### ✅ 🟢 TOR-707 — NPC figurines and spotlights spawn when a scene needs them

**Context:** The ~90 NPC figurines and spotlights that used to sit in a hidden grid under the table are gone. An NPC now exists only while it is on the stage, in a seat, or in Scatter: it is created when a scene brings it in and destroyed when it leaves. Seated NPCs no longer carry a stage spotlight. The **4 Figurines** join-restore button on the Phases panel was removed (restore is now 1 Assets, 2 HUD, 3 Emitters).

**How to verify:**

1. Save & Play. Type `lua DEBUG.retirePreloadPools()` once in the Host console. It prints one line counting the old preload NPC records, figurines and lights, the parked dice, and the old board's `CB_` pieces it removed (expect 13 board pieces; the record count may be 0 because the first load already cleared those NPCs). Then **File → Save** and load again: running the command a second time should report 0 for everything, and the load should feel no slower than before.
2. Play a library scene that has several NPCs on the stage and at least one NPC in a seat. Behind the blindfold, the stage NPCs should appear in place showing their pictures (not blank white cards) with their spotlights; the seated NPC should appear in the chair with its seat lights and no extra spotlight hovering over it.
3. Play a different scene with a different cast. NPCs who are not in the new scene should disappear, and the new scene's NPCs should appear in place.
4. Mid-scene, from the dashboard, add an NPC who is not in the scene onto the stage and Send. Expect a short pause (a second or two) and then the NPC appears already in place, picture loaded, with its spotlight. Moving an NPC who is already on the stage should still glide immediately, as before.
5. Seat an NPC from the dashboard, and in Scatter move an NPC into a group: both should work with the same short pause the first time that NPC enters the world.
6. Add a generic NPC from the dashboard roster, put it on the stage and Send: it should appear after a short pause with the name you typed. Save & Play: it should still be on the stage with that name.
7. Advance into the Spotlight phase: stage NPCs should disappear. Go back to play the scene: they should come back.

#### ✅ 🟢 TOR-708 — Dice are taken from the bags when you roll

**Context:** The parked dice under each bag are gone. When a roll stages, each die is taken out of the bag; when the roll is cleaned up, the dice are destroyed.

**How to verify:**

1. The parked dice are cleared by the same one-time `lua DEBUG.retirePreloadPools()` command in step 1 of the NPC check above; nothing extra to run here.
2. At a player seat, roll a normal pool: the dice should appear at the bag and tray exactly as before, roll, and show the result. Watch the moment the dice come out of the bag: note whether you see a brief flash of a blank or wrong-looking die (the old parked dice existed to hide that flash). When the roll is cleared, the dice should disappear.
3. Start a roll and cancel it before rolling: the staged dice should disappear.
4. Roll, then use a Willpower reroll: the highlighted dice should be grabbable, and after the reroll finishes no die should keep a blue glow.
5. Left-click the Rouse bag and roll: same as before. Roll a pool with Hunger dice: the red dice should come out of the Hunger bag as before.
6. After several rolls, nothing should pile up under the table, and no console errors should appear.

#### ✅ 🟡 TOR-709 — Every NPC's figurine and spotlight token now comes from the repo

> **Agent-assessment note:** An agent can prove that every NPC resolves to an owned repo asset and that all spawned objects have valid URLs and hashes. You still need to recognize the portraits and confirm that figurines and spotlight tokens show the correct art in TTS.

**Context:** Every NPC (named, generic and Memoriam) now gets its figurine picture, one shared figurine back, and a newly drawn spotlight token from GitHub instead of Steam Cloud. Each token shows the NPC's head (using your dashboard crop when you set one), the NPC's name in Bebas Neue, and a ring in the NPC's roster colour. The face-down side is a black silhouette with a black ring. The hand-made tokens are gone. The per-NPC back and token images were removed from the save's Custom UI assets (a backup copy of the save is in your backup saves folder). The images the roll result banner uses (one per PC, named NPC and Memoriam figure, named after the character) are now written by the same build step and point at the repo figurines; when a figurine is removed from the repo, its banner image is removed from the save too. Figurines that are in no catalog get no token or banner image, and the end of the Full build lists them along with catalogued NPCs that have no figurine yet.

**How to verify:**

1. Load the save fresh from the main menu (**File → Load**) before saving anything, so TTS does not write the removed images back into the save from memory. Then Save & Play. There should be no console errors. If the console lists generic NPCs with no art, those are catalogue rows that have no figurine image yet.
2. Play a library scene with named NPCs on the stage. Their figurines should show their pictures, and the back of each figurine should show the shared back image. On the Stage Control board, each NPC should have a round token with its name and a coloured ring. Flip one face down: it should show a black silhouette with a black ring and the name.
3. From the dashboard, add a generic NPC, put it on the stage and Send. Its figurine and token should appear, with the catalogue name on the token.
4. Enter a Memoriam that features one of the figures that has art (for example Prince Doran). Its figurine should show its picture and the shared back.
5. Roll for a named NPC from the dashboard, and roll at a player seat: each result banner should show that character's picture. (Generic NPCs show no picture on the banner.)
6. Run `npm run build:full`: the very last thing it prints should be a boxed list of NPC art discrepancies (five figurines in no catalog and seven Memoriam figures with no image, at the moment).
7. Once the above passes, tidy Steam Cloud in Cloud Manager: delete the **Vampire the Masquerade 5E/NPC Cutouts** and **Toronto Rising/NPCs** folders. Nothing uses them any more.

#### 🟢 TOR-710 — NPC name tooltips follow the light; token tooltips; PC figurines use Minimal Collider

**Context:** Hovering a stage or Scatter NPC figurine now shows its full name only while that NPC is lit (standard light, spotlight, or held spotlight). When its light is off, hovering shows nothing. Since your 2026-10-11 pin, this works by switching the figurine's **interactable** setting with its light, with the tooltip left on all the time, because TTS only shows tooltips on interactable objects. Figurines stay locked, so players can right-click a lit one but cannot select or drag it. Seated NPCs keep their tooltip as before (and stay non-interactable). Stage tokens always show the NPC's full name on hover, including a name you changed on the dashboard. The five player seat figurines now have **Minimal Collider** turned on; that was changed directly in the save file (a backup copy is in your backup saves folder).

**How to verify:**

1. Load the save fresh from the main menu (**File → Load**) before saving anything, then Save & Play. Right-click a player seat figurine: under its custom settings, **Minimal Collider** should be ticked. Check one NPC figurine: it should be unticked.
2. Put two named NPCs on the stage, one lit and one with its light off. Hover each: the lit one shows its full name, the dark one shows nothing.
3. Toggle the dark NPC's light on: hovering now shows its name. Turn it off again: the name goes away.
4. Hold the spotlight hotkey on a dark NPC's token: while held, hovering the figurine shows its name; after release it goes back to showing nothing.
5. Move a lit stage NPC into a chair: hovering it there still shows its name.
6. Hover a token on the Stage Control board: it shows the NPC's full name. Rename a generic NPC on the dashboard and Send: its token's hover name should change to the new name.

#### 🟢 TOR-712 / TOR-713 / TOR-714 — Table B scene change, stage NPC stays dark, NPC reroll not pushed

**Context:** Three fixes from your 2026-10-11 dashboard pins. Switching to a Table B scene was sized from the scene leaving the table instead of the one arriving, so an NPC in chair 6 was refused (TOR-712). Dragging a lit seated NPC onto the stage left its figurine dark in TTS, because the spotlight step kept waiting on the figurine object from before its size change (TOR-713). An NPC reroll could get stuck waiting on one die and never update the dashboard (TOR-714).

**How to verify:**

1. Save & Play. With a scene on the table that seats only the five PCs, use the dashboard's Play a Scene window to switch to a library scene on Table B with an NPC in chair 6. It should play on the six-chair table, with no refusal banner.
2. Seat an NPC at the table, light their seat (double-click it on the dashboard), then drag the seat onto the stage. Within a second or two the figurine on the stage should stand lit under its spotlight.
3. Roll for an NPC from the dashboard, pick two or three dice and click Reroll. When the dice land, the dashboard's dice and result should update by themselves, without clicking Recalculate.

#### ✅ 🟡 TOR-715 — Secret Storyteller rolls keep the pool hidden

> **Agent-assessment note:** The gateway can audit the roll state and per-colour UI visibility attributes without exposing the secret in logs. You still need a separate connected player to confirm that no pool information leaks through their actual UI, objects, or camera view.

**Context:** From your 2026-10-11 pins. A secret roll's dice are now hidden from players from the moment they appear and are never revealed. Players glimpse a random handful as the first throw is made, and every rerolled die while it tumbles. The result banner shows only the dice the result gives away.

**How to verify:** You need a second client or a hotseat player seat to watch, because the Storyteller always sees the dice.

1. Save & Play. Start a Storyteller roll of about 10 dice and right-click **Roll**.
2. From the player seat: no dice should be visible on the drawer tray before the throw. As they are thrown, a few (roughly 3 to 8) should flash into view and vanish before they land. The Storyteller sees all 10 throughout.
3. Pick two dice and reroll them: from the player seat, both should be visible while they tumble, then vanish.
4. Confirm with a left-click so the banner shows. The player should see only the successes (6 and up). On a messy critical they all show as Hunger dice; on a bestial failure, the successes show as normal dice plus the Hunger 1s; on a total failure, no dice.
5. Clear the slot: the dice disappear for the Storyteller and never appear for the player.

#### 🟢 TOR-716 — Stage Control tokens in rows by stage area

**Context:** From your 2026-10-11 pin. The Stage Control board's spotlight tokens now spawn in rows grouped by stage area instead of at each NPC's stage spot. They are bigger (1.5 scale) and upright from your seat. After spawning, a token never moves; light changes only flip it.

**How to verify:**

1. Save & Play. Load a scene with NPCs in two or three different stage areas.
2. On the Stage Control board, the tokens should be large and upright from the Storyteller's seat. They should sit in rows across the board, grouped by area, with a slightly wider gap between areas.
3. Move an NPC to another stage area on the dashboard and Send: its token should stay where it is.
4. Turn an NPC's light off and on from the dashboard: its token flips face down and face up without moving.
5. Hold the spotlight hotkey over a token: the NPC is spotlit as before.

#### ✅ 🔵 TOR-717 — NPC token settings window (name, colour, crop, card scale, seated height)

**Context:** From your 2026-10-11 pin. Right-clicking a roster token in the dashboard opens a settings window for that NPC. The name and colour change the dashboard and the spotlight token art. The name, card scale and seated height reach TTS through a generated file. Seated figurines still use card scale 53, so card scale only changes the figurine on the stage.

**How to verify:**

1. Restart the Storyteller Dashboard task, because its server has a new save endpoint. In the Scenes tab, open the roster and right-click an NPC token. The settings window opens with the NPC's current name and default values shown in grey.
2. Type a new name, pick a colour, set Scale to 65 and Seat Y to -52, then click off the window. The roster token shows the new name and ring colour straight away.
3. Close TTS and run `npm run build:full` with Steam running, then Save & Play.
4. Place that NPC on the stage. Its figurine is bigger and carries the new name, and its spotlight token shows the new name and ring colour.
5. Seat the NPC at the table. The figurine sits at the new height.
6. Right-click the token again, clear every field and click off. Regenerate and Save & Play: everything is back to the defaults.

#### ✅ 🟢 TOR-711 — Compulsion badge on the dashboard seats

**Context:** From your 2026-10-11 pin. A PC with a selected Compulsion card now shows a red tag on their dashboard seat naming the Compulsion. Hovering the tag shows the card's real Influence, Burden and Catharsis text, read from your `compulsions.jsonc` file (the 36 cards you extracted and numbered).

**How to verify:**

1. Restart the Storyteller Dashboard task, because its server has a new endpoint. Save & Play.
2. Have a PC draw a Compulsion and pick one of the four cards. Within a second their seat on the dashboard's Scenes tab shows a red tag with the Compulsion's name. A clan card shows the clan's Compulsion (for example Judgment for the Banu Haqim PC), not "Clan".
3. Hover the tag. A box opens above the seat with the name and card number, then the Influence, Burden (with its italic flavour line) and Catharsis, each with its title. Compare it with the card the player picked: the text should match that card, not one of the other three.
4. Draw the selected card back into the player's hand. The tag disappears.

### High — startup, table and hunger (eye checks only; your traces already confirmed the speed-ups)

#### 🟢 TOR-670 / TOR-671 — Startup does one full sync and lifts the cover once

**How to verify:** Load an **Intermission** save from the main menu: the table should come up dark with the Intermission theme playing. Then load a **Play-phase** save from the main menu: the session-start cover should stay down for the whole load and lift only once, after the table is fully laid out (no flash of a half-built table). When it lifts, chairs, NPCs, seat lights and overlays should look right, hunger bags should be hidden, every dice drawer (players' and Storyteller's) should be closed, and nobody's seat should be stuck in the bright rolling light, even if the save was made mid-roll. No console errors.

#### ✅ 🟢 TOR-667 / TOR-669 — Table changes and no-change syncs leave the right things alone

**How to verify:** Change tables once from the dashboard's table drop-down: chairs, NPC seat objects and each PC's selected Compulsion card should all land in the right places. Then send a couple of ordinary stage moves from the dashboard and watch the rest of the table: NPCs you did not move should not blink, and no preload NPCs or preload dice bags should appear on the table. Finally switch the table to Scatter and back: hidden preload NPCs should stay hidden throughout.

#### ✅ 🔵 TOR-672 / TOR-681 — Hunger overlay updates once, on one seat, and never flickers

**How to verify:** Play a scene with a PC whose Hunger is above zero and turn on the real-time clock (any speed). Watch that player's hunger overlay for two or three minutes: it should stay perfectly still. Then change that PC's Hunger up and then down (Storyteller PCs panel or the dashboard sheet): their overlay and hunger smoke should switch straight away each time, and no other seat should change. If a PC has a project in progress, open sheet page 5 and move present day forward a whole day: the project's countdown die should still update.

### High — character sheets, Storyteller panels and live dashboard updates

**Trace setup:** two of these rows still owe one trace each. Make sure **Trace Sync** (Debug panel button) is **grey** while you set up, click it **yellow**, do the Trace Actions, click it grey again, and paste the console into `.dev/Performance Audits/Trace Sync/Refinement Pass 3/` under the file name given.

#### 🟢 TOR-677 — One refresh per seat change; character sheets skip pages that didn't change

**Context:** Trace 1 (Hunger and Health from the PCs panel) passed. Trace 2 refreshed one page too many; that is fixed, so only Trace 2 needs re-running.

**Trace 2 — a trait edit from the dashboard** (save as `TOR-677 Trace 2.txt`)

* **Initial Conditions:** the dashboard's **PCs** tab shows Pink on pages **III · IV**, and Pink has at least one Merit or Background.
* **Trace Actions:** On page III, click the dots beside Pink's first Merit (or Background) to open the ring. **Left-click Temp** once, then **right-click Temp** once, then click empty space to close the ring.

  Each Temp click should show one `Sync.player` block whose `PCST.refreshCharacterSheetsForColor` line lists `pages=3` only.

**By eye:** use each button on one player's row in the Storyteller PCs panel (Health and Willpower damage, Humanity stain and base, Hunger, Frenzy, Blind, Desire clear, Torpor clear): the row and that player's sheet should both update. From that player's seat, make rolls that cause a Rouse stain, a Remorse check, a failed Frenzy and a Willpower reroll: the sheet should follow every one. Move a project stake on a Background or Merit: page 3 should show it. Change the session number on the Phases panel: page 6 (Experience Log) should follow.

**Note (TOR-721):** the in-game PCs panel and the Phases panel's session number field are gone. Make the PCs-panel changes from the dashboard's **PCs** tab instead, and change the session number from the dashboard.

#### 🟢 TOR-678 — Backup Storyteller panels only refresh while they're open

**Context:** Trace 1 (everything closed) passed. Trace 2 showed the open/close logic backwards; that is fixed.

**Note (TOR-721):** the in-game **PCs** panel this trace relies on has been removed (the dashboard's PCs tab replaces it), so Trace 2 can no longer be run as written. The **By eye** check still applies to Scenes, Stats and Projects. You may want to mark this row 🚫.

**Trace 2 — toolbar hotkey and closing a tab** (save as `TOR-678 Trace 2.txt`)

* **Initial Conditions:** the Storyteller **PCs** panel is open, the **Storyteller toolbar (toggle)** hotkey is bound (Options → Game Keys), the Debug panel is open, and the dashboard's **PCs** tab shows Pink on pages **I · II**.
* **Trace Actions:**
  1. Press the toolbar hotkey. The toolbar disappears.
  2. On dashboard page I, click Pink's **Health** tracker, **left-click Superficial** once, then click empty space.
  3. Press the hotkey again. The toolbar comes back, and Pink's PCs row should already show the new damage.
  4. Open the Health ring again, **right-click Superficial** once, close the ring. The PCs row should update live.
  5. Click the lit **PCs** tab to close the panel.

  Step 2 should show `PCST.refreshRow skipped reason=hidden`, step 3 `PCST.refreshAllRows ran`, step 4 `PCST.refreshRow ran`, and step 5 no `PCST.refreshAllRows` after the close.

**By eye:** open each panel (PCs, Scenes, Stats, Projects) by clicking its tab: each should show current values the moment it opens.

#### 🟢 TOR-676 — TTS pushes seat changes to the dashboard

**Context:** Your trace confirmed the TTS side. The dashboard missed the pushes because TTS silently drops nested tables in external messages; they now travel as a JSON string. No trace needed.

**How to verify:** Open the dashboard's **PCs** tab. In TTS, change a player in ways the dashboard didn't cause: damage from the in-game PCs panel, a Rouse stain from a roll, and a new Desire typed on the sheet (it updates when you click out of the field). The dashboard should follow each within about a second without a page refresh. Edit a project in TTS: dashboard page 5 should refresh. Reload the save: the dashboard should refresh once on its own. Last, stop the dashboard server and play for a few minutes: TTS should not stutter.

**Note (TOR-721):** the in-game PCs panel is gone. For the "damage the dashboard didn't cause" step, use a roll (a Rouse stain) or a Desire typed on the sheet instead.

#### 🟢 TOR-720 / TOR-721 — In-game Storyteller panels the dashboard replaced are gone

**Context:** The Storyteller Dashboard is now the only place for these controls. The in-game PCs panel, XP log popup, Memoriam set-up popup, Sound tab and Spotlight colour strip were removed. The Phases tab was cut down to Quick Transition and the join controls. Old unused scene buttons, admin lighting buttons and the Debug Scatter panel were removed too. A few debug-only tools moved into the Debug column rather than disappearing.

**How to verify:** Save & Play with the dashboard running.

1. Open the Storyteller toolbar. The tabs should be **Scenes, Phases, Stats, Projects** only (no PCs, no Sound). The console should show no errors on load.
2. Open **Phases**. It should show only the **Quick Transition** toggle and the join controls (Defer setXML, Arm Join XML, 1 Assets / 2 HUD / 3 Emitters, Refresh XML). There should be no Advance button, no Main / Downtime buttons and no session number or title boxes.
3. In Intermission, change the session number on the dashboard. The Intermission cover art and character-sheet page 6 should follow. Change the session title too.
4. Turn on **Quick Transition**, then advance to Play from the dashboard (click the next-phase button twice). The transition should run without the session song. Advance on to Spotlight: there should be **no** row of colour chips at the bottom of the screen, and the dashboard's rotate / bring-to-front controls should turn the carousel. Advance to End and back to Intermission as usual.
5. Open the Debug column. Under the Debug Camera button there should be a new row with **Silence for save** and **Inspect sound**. Inspect sound should print emitter details in the console. Silence for save should silence the emitters.
6. Still in the Debug column, switch connection mode to **Assume Connected**. A row of five seat buttons should appear. Clicking one should turn it red or green and disconnect or connect that seat as a simulation.
7. On the dashboard, change music mood, a lane volume, and play then stop a featured track. TTS should follow each change and the dashboard's sound display should update. Also apply a scene and a clock change from the dashboard and check the sound display refreshes.
8. On the dashboard's PCs tab, change a player's damage and add an XP log entry. The character sheet should follow. Open the dashboard's Memoriam popup once to confirm it still enters Memoriam.
9. Apply a scene from the dashboard. The table lighting should match that scene's lighting preset. End the scene and the lighting should return to the default. The Debug column should have no Debug Scatter button.

### High — the dashboard's Scenes tab: scene controls

#### ✅ 🟢 TOR-679 / TOR-680 / TOR-691 — The Scenes tab follows TTS and drives it

**Context:** TOR-679 is the plumbing (TTS pushes phase, scene, clock, sound and seat changes); if the Scenes tab follows TTS changes without a page refresh, it works. TOR-680 lets the tab send commands back. TOR-691 limits the real-time clock to Play's Main subphase and Memoriam.

**How to verify:** Sit at the Storyteller seat with a live scene and open the **Scenes** tab.

1. **Sound:** drag the Music slider: TTS's music volume should follow, and the slider should not jump back while you drag. Pick **Main** in the music list, then **Casa Loma** (under Location): TTS should switch each time and the list should stay on your choice. Play a featured track with ▶ and stop it with ■. Change the ambient loop.
2. **Clock:** click the clock button at the top right of the date-and-time panel: real time should start in TTS at 2×. Right-click it and pick 5×, then click it again to stop. Drag the moon to another time tonight and press ▶: the TTS clock should animate there. The dusk and dawn times in the bottom corners should look right for the date.
3. **Real time only in Main and Memoriam:** end the scene so the game is in Downtime. The clock button should disappear and the clock should stop. In the in-game Scenes panel, the real-time toggle should say real time only runs during Main and Memoriam.
4. **Seats:** right-click a seated PC on the dashboard and choose **Out of the scene**: the seat should go dark in TTS. Right-click again and choose **Into the scene**.
5. **Phase:** during Intermission, change the session number or title in the phase bar and press Enter: TTS's session number and title should match. Use **Advance ▸** to move to Play. In the Spotlight phase, click › and then a headshot: the TTS spotlight carousel should turn each time.
6. **Pushes:** while doing the above, change something from TTS itself (move the clock or switch the subphase on the in-game panels): the dashboard should follow within about a second.
7. **In TTS itself:** click a seat's presence toggle and the real-time toggle in the in-game Scenes panel once each. Both should work as before.

#### 🟡 TOR-683 — Location, fog, sky, lighting, table, conditions, weather, Memoriam and thunder from the dashboard

> **Agent-assessment note:** An agent can send every dashboard command and verify the resulting state, object transforms, component values, and condition registry. You still need to judge the visible fog, sky, lighting, weather and Memoriam presentation, and listen for thunder or ambience where the check depends on sound.

**How to verify:** In a live scene with at least one NPC on the stage:

1. **Stage positions:** each NPC token on the stage drawing should sit right on a small snap circle, in the same pack as in TTS.
2. **Thunder:** turn on a thunderstorm. Drag the dashboard's thunder slider low: the next clap should be quieter, and the in-game Thunder slider (Sound panel, under Wind) should show the same level.
3. **Location:** click the location card and pick another District and Site: TTS should move the scene there (site card, sky, ambience). On a scene that is not linked to its library row, **Release override** appears in the card's corner; pressing it should put the library's location back.
4. **Top fog:** the **≋ Fog** button on the location card should roll the fog in and clear it again.
5. **Sky, lighting and table:** with the three drop-downs above the stage, switch Generic sky and Site sky, the Dark / Standard / Bright lighting, and the table: TTS should follow each. Right-click empty stage and choose **Placement** to switch to Scatter and back.
6. **Conditions:** add a condition with **+ condition**: it should appear on the in-game scene. Remove it with its ×. District and Site conditions show greyed and cannot be removed.
7. **Weather until dawn:** click the weather panel's rain or wind icon and pick something off-schedule: TTS should switch, and **Release override** should appear. Move the clock past the next dawn: the schedule should come back by itself. Pick a weather again and release it instead: the schedule should come back at once.
8. **Memoriam:** open the **Advance ▸** ring, choose **Memoriam…**, pick a character, year, panel (or Just Smoke) and who is present, and press **Advance**. TTS should enter the Memoriam as the in-game modal does. Then choose **Main ▸** from the ring: TTS should restore the interrupted scene.

#### ✅ 🟢 TOR-682 — A scene less than fifteen minutes behind present day runs on present day

**How to verify:** Note the present-day time on the game-state overlay. Set a live scene's clock to ten minutes before present day: it should jump straight to present day. Set it to an hour before: it should stay an hour behind. With real time on and the scene catching up at ×5, it should land exactly on present day and then follow it, never stopping a few minutes short.

#### ✅ 🟡 TOR-690 — Sound volume changes stick to the track, in every scene

> **Agent-assessment note:** The gateway can confirm the selected track retains the expected numeric volume through scene changes and reloads. You still need to listen for the perceived level and confirm that no other emitter or stale track makes it sound wrong.

**How to verify:** Start a scene whose music you know and drag the **Music** slider to about a quarter. Play a scene with different music, then go back: the first music should come back at your quarter level. The Location slider should behave the same way for an ambience. Thunder is unchanged: its slider still scales every clap.

#### ✅ 🟡 TOR-702 — End → Intermission keeps the TR Loop playing

> **Agent-assessment note:** The gateway can verify the TR Loop remains the active track and that its emitter state and volume do not reset. You still need to listen through the transition and confirm there is no audible stop, restart, overlap, or unwanted fade.

**How to verify:** Go from **End** to **Intermission**. The TR Loop should fade in after the blackout and keep playing for at least a minute without Main cutting in. Then advance to Play: the session intro should play and Main should come back afterwards.

### High — scene library and switching scenes

#### ✅ 🟢 TOR-684 — The dashboard keeps the scene library and sends scenes to TTS when you play them

**Context:** The dashboard holds the master copy of the scene library (in its own file, not in the public repo). Playing a scene sends it to TTS first. A linked scene on the table is written back to the dashboard as you change it.

**How to verify:**

1. **Library:** during Play, press **Scene ▸** on the phase bar to open the Play a Scene window. Every in-game library scene should be listed with its District and Site, and the search box should narrow the list.
2. **Prepare a new scene:** press **+ Prepare a new scene…** and pick a location. A blue Preview opens named after the District and Site. Change its weather, sky or conditions: nothing should change in TTS. Press **Play Scene** and pick a time (TOR-697 below): TTS should play it with those settings, and it should appear in the in-game library too.
3. **Edit and Discard:** press **Edit** on a scene, change something, and press **Discard** twice. The scene should be unchanged when you open it again.
4. **Deck:** **On deck** in a preview adds the scene to the phase bar without switching to it. Right-click a deck scene: its preview should open straight away.
5. **Unlink and Fork:** click the table's scene title on the phase bar and choose **Unlink from the library**: an **unlinked** tag should appear, and the in-game row should show unlinked. Choose **Fork…**, name both scenes and press **Fork**: the phase bar should show the new name, and the in-game library should list both.
6. **Delete:** press **Delete** twice on a scene that is not on the table. It should leave both the dashboard list and the in-game library.

#### ✅ 🟢 TOR-697 — The scene timing menu: Scene Time + and Now + rows, ×2 or ×5 to Now

**How to verify:** Click a gold (new) scene on deck in the phase bar, or **Play** on a new scene in the Play a Scene window. Ongoing scenes (green) no longer open this menu; see TOR-705 below.

1. The menu shows the scene's time and date on top (only when the scene was given a time of its own), Now below, a row of coloured buttons under each, and a Real time row with ×2 and ×5 to Now.
2. Hover the top row from left to right: the scene time should move on by 0, 15, 30 and 45 minutes, then 1 h, 1 h 30, 2, 3 and 4 hours. The Now block always shows present day, with a small "moves to …" tag if the preview passes it.
3. With a scene earlier tonight than Now, ×5 to Now should be lit. Click the leftmost top button: the scene plays at its own time and the clock runs fast until it reaches Now, then at ×2.
4. Switch again and click the third button on the Now row (+30 min): the scene should start 30 minutes after Now, Now should move on by 30 minutes, and the clock should run at ×2.

#### ✅ 🟢 TOR-693 — Scene edits stay when you switch to another scene and back

**How to verify:** Play scene A. Move two or three NPCs on the stage and **Send**, change the music, and change the sky or lighting. Play scene B, then play A again: the NPCs, music and sky or lighting should be as you left them. Then move an NPC, press **End Scene**, and play A again: that move should still be there. Opening A's preview (**Edit**) while it is on the table should also show your latest changes. The weather override is not part of this: it covers the whole table until dawn.

#### 🟢 TOR-704 — Library scenes no longer pick up seat changes from the table after they stop playing

**Context:** "Grand Audience" refused to play with `NPC1.tableSlot: 3 is already used by Brown`. Copying a scene between the library and the table only copied the outer list of seats, so later changes on the table (a player reconnecting, a Table B chair shuffle) quietly rewrote the stored scene until the next reload. Copies are now independent. Grand Audience was repaired on 2026-10-10 in both TTS and the dashboard: Mylène moved from chair 3 to chair 6 (Table A).

**How to verify:** Play Grand Audience: it should load with Mylène on chair 6 and no error. Then play a library scene on Table B, and End it or play a different scene. Change the table's seating (the Debug panel's simulated disconnect and connect for one PC, or switch tables so Table B reshuffles). Preview the first scene in the dashboard: its seats should be exactly as they were when it left the table. Play it again: no "already used by" message.

#### ✅ 🟢 TOR-705 — Scenes are new, ongoing, ended or templates, and the scene controls are simpler

**Context:** Every library scene now has a status. Playing a scene makes it **ongoing**, and it stays ongoing when you switch away; only **End Scene** makes it **ended**. Templates are reusable set-ups (Elysium, the council chamber) that always play as a fresh dated copy. The Advance ring is gone. Restart the dashboard and Save & Play first.

**How to verify:**

1. **Phase bar:** during Play the right-hand button reads **Spotlight ▸** (click twice to advance), and a **Scene ▸** button beside it opens the Play a Scene window. Its header has **Memoriam…** and **End Scene**.
2. **Ongoing scenes:** play scene A at any time, then play scene B. A should stay on the phase bar in bright green. Click A: it should switch straight back with no clock menu, at A's own time, with the clock running fast (×5) until it catches up to Now. In the Play a Scene window, A should be at the top with a green star.
3. **New scenes and the deck:** in the Play a Scene window, click the empty star beside a new scene: it turns gold and the scene appears in gold on the phase bar. Clicking it there opens the clock menu as before. Click the star again to take it off.
4. **End Scene:** right-click green A on the phase bar and choose **End Scene** (twice): A leaves the phase bar and the main list. Press **Archive (1)** at the bottom of the window: A is there with a status picker and no Play button. Change it to **Ongoing**: A comes back to the phase bar. In TTS, the in-game Scenes panel should not list ended scenes.
5. **End Scene from the window:** with B on the table, open the window and press **End Scene** (twice): TTS goes to Downtime and B moves to the archive.
6. **Templates:** open a scene's preview (**Edit**), change its picker from **New scene** to **Template** and **Save**. It shows in [square brackets] everywhere, and disappears from the in-game Scenes panel. Press **Play** on it and pick a time: TTS should play a new scene called, for example, "Elysium (Oct 12)" (the night's date), and the template itself stays unchanged in the list.
7. **Memoriam:** with a scene on the table, open the window and start a **Memoriam…**. The phase bar's button should read **Return ▸**; click it twice and TTS should go back to that scene. Start a Memoriam from Downtime instead (End Scene first): the button should read **Downtime ▸** and leave you in Downtime with no scene.

#### ✅ 🟢 TOR-718 — The in-game scene library only plays scenes; the dashboard is the only place to edit them

**Context:** Saved scenes are now created, edited, forked and deleted only on the dashboard, so TTS can no longer drift from the dashboard's copy. The in-game Import Scene window, the New Scene (fork) window and the Delete button are gone. The in-game Scenes panel still plays saved scenes and still changes the scene on the table. The Scenes panel's layout changed, so run the full build before Save & Play.

**How to verify:**

1. **Buttons:** open the in-game **Scenes** panel. The library column should show the scene list, the Apply buttons (Scene Time, ×5 to Now, SET Now, NOW and the NOW + rows), **Unlink** and **End Scene**, and no Import, New Scene or Delete buttons.
2. **Preview is read-only:** click a library scene that is not on the table, so it turns blue. Its table, seats, location and time show on the left. Try a table button, a seat, **Browse districts…** and the day or time boxes: nothing should change, and either the control is greyed out or a message says the scene is not on the table yet and to edit it on the Storyteller Dashboard or Apply it first.
3. **Playing still works:** with that blue scene selected, press **Scene Time** (or **NOW**). The scene should play under the blindfold exactly as before.
4. **The live scene is still editable:** with the scene on the table selected (green), change a seat's presence, the location (Browse, pick, then Apply location) and the clock. The table should change as before, and the dashboard should show the same changes.
5. **Dashboard play:** play a scene from the dashboard's Play a Scene window. It should play normally. If the dashboard ever shows a message starting `upsertScene:`, TTS refused a scene it could not play (a broken time, lighting preset or chair numbers) and nothing changed on the table.
6. **Test scenes stay out of the dashboard:** run the Scenes playbook (Scenes-E2E). Afterwards, the dashboard's Play a Scene window should not list any scene starting with "E2E".

### High — the dashboard's Scenes tab: stage, seats and NPCs

#### 🔵 TOR-685 / TOR-687 — Arranging the stage from the dashboard; the Stage Control board only holds spotlight tokens

**Context:** The dashboard's stage drawing is now the only place to arrange NPCs. Stage edits wait in a small queue at the bottom left until you press **Send**, then arrive in TTS together. The in-game Stage Control board lost its Apply / Load / Clear buttons, THERE preview, palette, PC tokens and generic import box; each NPC on the stage gets one large token there, placed by script, for the "Spotlight NPC (hold)" hotkey.

**Before you test (TOR-687):** if not done already, delete the token palette board and everything on it, any PC tokens, the old NPC control tokens and any minimap markers left on the Stage Control board, then Save & Play.

**How to verify:** In a live scene with NPCs on the stage:

1. **Move:** drag an NPC token and press **Send**: the figurine should glide there. Dropping right on a slot circle snaps onto it; dropping on someone else's slot swaps the two.
2. **Light:** double-click a token: its halo and the figurine's light go out. Double-click again to light it.
3. **Off the stage:** drag a token off the drawing: the NPC leaves the stage in TTS.
4. **Group spread:** drag a whole group from the roster onto a pack. The leader takes the pack's middle slot and the rest spread beside them; anyone already there steps over, unlit, to the nearest free spots.
5. **Pack move:** grab the empty space around a pack's slot circles (a dashed outline shows) and drop it on another pack: everyone moves across together.
6. **Queue:** move three or four tokens and press **Send**: all figurines should glide at once. Queue a couple more and press **Clear**: the tokens go back and the queue closes.
7. **Clear and Reset:** right-click empty stage. **Clear Stage** (twice) takes everyone off and removes generic NPCs. **Reset to Library** restores the library row's stage.
8. **Scatter:** switch Placement to Scatter. Drag a PC or NPC between group circles: they should move in TTS. Drag an NPC out of every circle: they leave the stage. Switch back afterwards.
9. **Spotlight tokens:** each stage NPC should have exactly one large token on the Stage Control board (face down if unlit) that follows their dashboard moves and disappears when they leave the stage. Hover one and hold the "Spotlight NPC (hold)" key: that figurine should be spotlit until you let go. Tell me if the tokens are the wrong size.
10. **Werewolves:** right-click a Werewolf NPC on the stage: the roll ring should offer the Werewolf roll.
11. **Fallbacks:** with **In-game ST Rolls** (debug row of the Storyteller HUD) off, the in-game Storyteller roll dashboard and roll panel stay hidden even during an NPC roll; turn it on and they work as before. In the in-game Scenes panel, applying a scene and closing the panel should still work, with no THERE button.

#### 🟢 TOR-703 / TOR-668 — Drag characters between seats and the stage

**Context:** The seat row is drag and drop on the live table, except while Scatter is on. Scene previews now allow it too, except on the Table B family (which shuffles every chair when the scene plays). Whenever an NPC leaves the stage, their seat lights up again. Seat drags are refused while dice are on the table. TOR-668 (NPC changes skip the full seat layout when no seat changed) was confirmed by trace; its remaining eye checks, seating an NPC and moving a seated NPC to the stage, are steps 3–5 below now that the Gameboard Apply is gone.

**How to verify:** Load a scene with at least one NPC seated and one empty chair.

1. Drag a PC's seat onto another PC's seat: they swap chairs in TTS (figurine, sheet, hand and lights move together) and on the dashboard.
2. Drag a PC onto an empty chair: they move there and their old chair empties.
3. Drag an NPC from the roster onto an empty chair: they sit there, lit.
4. Drag a seated NPC onto the stage: their seat goes dark at once, and after **Send** they stand on the stage in TTS.
5. Drag that NPC's stage token back onto a chair: they sit down there, lit, and leave the stage.
6. Put a seated NPC on the stage, darken them with a double-click, **Send**, then take them off the stage: their seat should light up again.

#### 🟢 TOR-692 — Add generic NPCs in a batch and rename them from their stage token

**How to verify:**

1. In the roster, press **Generic**, open a group and click two or three figurines. Each leaves the roster and appears on the stage near the top-left corner, queued. Nothing spawns in TTS yet.
2. Right-click one of those tokens, choose **Rename…**, type a name and press **Rename**: the token and queue line show the new name.
3. Press **Send**: the figurines spawn in TTS at their spots, and the renamed one carries its name (hover it).
4. Rename a spawned generic and **Send**: its name in TTS and its Stage Control token should both change.
5. Click a generic again, then press the × on its queue line: it leaves the stage drawing and returns to the roster.
6. In a scene preview, click a generic: it appears on the preview's stage only, and spawns in TTS when you **Play Scene**.

#### 🔵 TOR-699 — New default figurine heights on the inner stage rings

**How to verify:** Drag an NPC onto the Center spot and **Send**: the figurine should stand lower than before (-60). Do the same on Mid Center (a little higher, -57). Move an NPC who was already on the stage onto one of those spots: it takes the new height too.

#### 🟢 TOR-723 — NPC data has one home: generic NPC list, roster groups and figurine sizes

**Context:** NPC data was kept in several hand-copied places. Now each piece has one owner. The generic NPC list in TTS comes from the same art table the dashboard uses. Each NPC's figurine size comes from the **Card scale** in the dashboard's NPC token settings, and NPCs without a setting use 53. Roster groups and each group's default leader now live in one dashboard file. Leftovers from the old Stage Control palette are gone (token sizes, yaw settings and the scatter drawing data), and so is the unused NPC Scale column in the Memoriam catalog. Old saves that still hold stage NPCs in the retired per-area format no longer convert them: the Host console prints which NPCs were dropped so you can place them again. Nothing should look different on the table.

**How to verify:**

1. Restart the dashboard server once, then reload the dashboard tab. Open the roster: the same categories, groups and group leaders as before should be there, with nobody missing.
2. Save & Play. The game should load with no red errors in the Host console. If the console prints "dropped legacy npcWorld.byArea stage rows", place the NPCs it lists on the stage again and tell me which save it came from.
3. Put three or four named NPCs you know well on the stage and **Send**. Their figurines should be the same size as before, and they should face the same way as before. Include one whose card scale you changed in the NPC token settings, if you have one.
4. In the roster, press **Generic**, add one generic NPC and **Send**: it should spawn with its usual name and art.
5. Start a Memoriam scene that has NPCs: they should spawn with their usual art and size.

### High — dice and rolls

#### 🟡 TOR-686 — Run every Storyteller roll from the dashboard

> **Agent-assessment note:** Browser and Lua checks cover the hunt data, delayed result FadeIn timing, auto-hide hold, sheet resonance on broadcast, and the Acute dyscrasia modal. The layout, sliding markers and fade still need a look in TTS.

**Context:** The Rolls column does what the in-game Storyteller roll dashboard did. A card's frame shows its state: a red glow is waiting for your approval, steady gold is ready, pulsing gold is rolling (blue during a Willpower reroll), dark red is rolled. A Storyteller result the table has not seen yet has a dashed, pulsing orange frame; a finished, broadcast roll has no frame.

**How to verify:**

1. Right-click a PC's seat and pick **Standard**: a card with a red glow appears, and TTS waits for you.
2. Click a difficulty number: the frame turns gold and the player's roll opens in TTS.
3. Click the gear: the options pop-up matches the TTS options window. Change one and press **Apply**: TTS should show it.
4. Have the player roll: the card pulses while the dice tumble, then turns dark red with coffin-face dice and the result. Click the diamonds and use the small dice ring (left-click the white die to add, right-click to remove): the pool in TTS follows. Try **Override…**.
5. Start an NPC roll and build its pool by clicking the dice ring several times quickly: every click should count at once, and TTS should end with the same pool.
6. Have a player spend Willpower on a rolled roll: the card turns blue and pulses during the reroll.
7. **Hunt** after restarting the Dashboard and using Save & Play. Choose a hunt location, click a flavor, pick the hunting PC, then roll and press the loudspeaker. The hunt panel should reset. In TTS, check that the hunter, outcome, signed margin, location and resonance match the Dashboard. Negative modifiers should be red. The two white markers should slide in one after the other; the intensity and flavor lines should FadeIn only after those markers finish (about half a second later). The whole hunt panel should fade away on its own after a few seconds (~3s once the result text is up). The hunting PC’s sheet resonance decal should match the broadcast (for example Intense Choleric) and should stay on — it must not clear itself a moment later. Queue a regular roll too and check that only it uses the dice banner.
8. Broadcast an **Acute** hunt: the Dashboard should open a dyscrasia form for that PC. Save a title (and optional description), or Cancel. Cancel must leave the acute resonance on the sheet with no dyscrasia text. After Save, the dyscrasia title should show on the sheet under the acute resonance.
9. To inspect the layout at your own pace, use `DEBUG.showBroadcast("hunt")` and then `DEBUG.hideBroadcast()`. That preview leaves the PC’s resonance unchanged.

#### ✅ 🔵 TOR-688 / TOR-698 — Storyteller dice spawn on the drawer tray, and the drawers are visible

**Context:** The Storyteller no longer has dice bags; dice are created on the drawer tray. The 72 spare Storyteller dice are removed on first load. Drawers used to rise invisibly, and a seated NPC's dice spawned under the tray. You can delete any leftover Storyteller dice bags from the save.

**How to verify:**

1. Loading shows no console errors. (Optional: `print(#getObjectsWithTag("d10Preload"))` in Execute Code prints 192, not 264.)
2. Right-click a stage NPC, pick **Standard**, add normal and hunger dice, set a difficulty and press the dice icon. The drawer rises into view, the tray light comes on, and the dice appear on the tray and tumble. The result matches the dice.
3. Pick one or two dice and press **Reroll**: they toss properly, not just wiggle.
4. Repeat with a Rouse roll, and a Werewolf roll on a Werewolf NPC: each dice kind looks right.
5. Seat an NPC and roll for them (right-click their seat): the drawer rises in front of that seat, the dice sit on its red tray (not the table), and Roll and Reroll both tumble them.
6. Cancel or confirm: the dice disappear and the drawer sinks out of sight.

#### 🟢 TOR-700 — Storyteller reroll picks stay on the dashboard until Reroll

**How to verify:** After a Storyteller roll settles, click two dice: they highlight at once, with no "Sending to TTS" line and no change on the in-game roll panel. Click one again to unpick it. Press **Reroll**: only the picked dice toss, and afterwards nothing is picked.

#### 🟢 TOR-689 / TOR-694 — Finished rolls stay on the dashboard as cards

**How to verify:**

1. Have a player make an ordinary roll and confirm it. Their card stays with the result (for example "WIN +2"), difficulty and dice, and has no frame once broadcast. A Rouse check shows only its diamonds and outcome.
2. Confirm an NPC roll: the drawer becomes a full card with the NPC's name, a "Drawer N" tag, pool, difficulty, result and dice. It stays after the broadcast.
3. Click a card's name: it folds to one line with the result; click again to unfold. A folded card should stay folded when you switch tabs or reload the dashboard.
4. The broadcast icon shows the result banner in TTS again.
5. Roll another NPC and right-click Confirm to hold the result: the card shows a "Held" tag and a dashed pulsing frame, and its broadcast icon reads "Broadcast to the table". Broadcast it: the banner shows in TTS and the frame disappears.
6. Hover a card and click its X: the card goes away, and for a Storyteller card that drawer clears in TTS.

#### 🟢 TOR-701 / TOR-695 — Switching scenes clears finished rolls, and explains a refusal

**Context:** Switching scenes or tables used to refuse whenever dice were on the table. Now finished, broadcast rolls are cleared and the switch goes ahead. It still refuses while a roll is in progress, while a Storyteller drawer holds a result back, or for loose dice that belong to no roll, and the dashboard shows why in a red **Not done in TTS** banner over the stage.

**How to verify:**

1. Roll a Storyteller roll and Confirm normally. While its card is showing, play another scene: the switch goes ahead and the drawer sinks away.
2. Start a Storyteller roll and leave it unconfirmed. Play another scene: it refuses, and the red **Not done in TTS** banner explains why. Click **OK** to close it.
3. Roll and right-click Confirm (hold). Play another scene: it still refuses. Broadcast the held result and try again: it goes ahead and clears the drawer.
4. Have a player finish a roll and, while their result banner is up, play another scene: it goes ahead and their dice disappear.

#### ✅ 🟢 TOR-674 — Rouse checks open without waiting, and the result is as short as a quick Rouse

**How to verify:** At a player seat with no roll in progress, left-click the Rouse bag. The roll panel appears straight away with **Roll** usable (no "Awaiting Storyteller"). Roll it: the result stays fully visible for about a second, then fades, like a right-click quick Rouse. Do the same with the Oblivion Rouse bag. A normal roll (left-click the Normal bag) should still wait for the Storyteller, and its result should still last about six seconds.

#### ✅ 🟢 TOR-696 — A lit signal fire shows on the dashboard, and the dashboard can put it out

**Context:** Your later pin made this gentler: no banner, edge glow or chime any more. The player's seat glows and a flame floats above it.

**How to verify:** In TTS, click a player's signal candle to light their fire. Within a second their seat on the dashboard's Scenes tab should glow with a flame above it. Click the flame: the fire in TTS goes out and the glow disappears. Light it again, then put it out from TTS by clicking the candle: the dashboard glow should clear too.

### ✅ Medium — Prince's Court sheet

#### ✅ 🔵 TOR-663 — Refresh XML keeps The Court on the people who had it open

**How to verify:** Open The Court on its second spread so your Haven Merits show. On the Storyteller Phases panel, press **Refresh XML**. The Court should stay open on the same spread with the same merits, dots and text, and only the people who had it open should see it. Then close The Court and press Refresh XML again: it stays closed for everyone, and opening it afterwards still shows the current merits.

### ✅ Medium — soundscape

#### ✅ 🟢 TOR-706 — The build puts every sound emitter on silence in the save, so loading doesn't burst a track

**Context:** When TTS saves, each sound emitter remembers the track it was playing, and on load it starts that track at full volume before the mod can mute it. The Main, XML and Full builds now switch every emitter back to the silent track in the save file. This only helps when you load the save from the main menu (File → Load). Save & Play replays the save TTS last loaded or saved itself, not the patched file on disk.

**How to verify:**

1. In TTS, play a scene with featured music (or any music) so an emitter is mid-track, then save over save 230.
2. In Cursor, run **BUILD PIPELINE (Main)**. The terminal should show a `[tts-save:silence-emitters] Set SOUNDSCAPE_…` line for each emitter that was playing, then a backup path and `Wrote … TS_Save_230.json`.
3. Go back to the TTS main menu and load save 230. There should be no blast of music while the table loads. The soundscape should start the normal way, fading in once the mod takes over.
4. Run the build a second time: it should say `All 10 emitters already on silent.`

### ✅ Medium — locations

#### ✅ 🟡 TOR-719 — Site fog follows the sheet; four sites get their location sound back; Yonge & Bloor spelling

> **Agent-assessment note:** An agent can compare the sheet data, applied fog flags, track ids, and displayed spelling. You still need to see that the fog looks right and listen to the four restored site soundscapes.

**Context:** Every site carried the "Top Fog" value from your Districts & Sites workbook, but the game never read it, so every indoor site had fog off and every outdoor site had fog on. 37 sites are authored differently in the sheet and now follow it. Separately, eight sites asked for location sounds that do not exist under those names, so their location layer stayed silent.

**How to verify:**

1. Save & Play. From the dashboard (or the in-game location picker), go to **Sewer Tunnel**, an indoor site whose sheet value is fog on: the top fog should come on. Then go to **Taxi**, an outdoor site set to fog off: the top fog should stay off. A normal outdoor site such as **Back Alley** should still have fog, and a normal indoor one such as **Anarch Dive Bar** should not.
2. Go to **Auto Mechanic**, then **Bier Markt**, then **The St. Regis Toronto: Room 101**, then **The Nosferatu Warrens: Palis'**. Each should play a location sound (auto shop, dive bar, computer lab, and the Warrens ambience). The Host console should not print "Unknown location audio".
3. Open the district picker: the museum district should read **The Yonge & Bloor Museum District**.

#### ✅ 🟢 TOR-722 — Sites, districts and the weather schedule now come straight from your sheets

**Context:** The game's list of districts and sites, and the hour-by-hour weather schedule, used to be hand-kept copies in the code. They are now generated from your Districts & Sites workbook and the WEATHER tab of the Toronto Rising sheet (`npm run locations:import`, `npm run weather:import`). Almost everything is identical. The visible differences come from your sheet: **Dupont by the Castle** is now spelled with lower-case "by the"; **Deer Park** now carries the **bestialNull** condition and **Riverdale** the **noHungerDice** condition (both are in the sheet's Condition column but were never in the game before); and five Warrens rooms (Antechamber, Drake's, Labyrinth, Spawning Pool, Tunnel Junction) asked for a "nosWarrens" music playlist that does not exist, so they now fall back to the default mood music instead of silently keeping whatever was playing before.

**How to verify:**

1. Save & Play. The game should load with no red errors in the Host console.
2. From the dashboard (or the in-game location picker), go to three or four sites you know well, for example **Anarch Dive Bar**, **Back Alley** and **Casa Loma: Great Hall**. Each should show its usual sky, location sound, fog and site card (on the location overlay and behind the blindfold), and its map pin should sit where it always has.
3. Open the district picker: the Casa Loma district should read **Dupont by the Castle**.
4. Go to **Deer Park** and then **Riverdale**. Their conditions (Deer Park: **Bestial Null**; Riverdale: **No Hunger Dice**) should now show as active location conditions. Tell me if either of those is a sheet entry you did not mean to turn on.
5. Go to **The Nosferatu Warrens: Labyrinth**. The background music should switch to the default mood music. If you want a dedicated Warrens playlist instead, that needs adding to the soundscape catalog.
6. Advance or set the in-game time across a few hours: the weather should change exactly as it did before (the schedule data itself did not change).

### ✅ Debug Light — turn a spotlight on while you test it

#### ✅ 🔵 TOR-742 — Enable button on the Debug Light tuner

**How to verify:** Save & Play. You do not need a full build.

1. Open the Host **== DEBUG ==** column and click **Debug Light**.
2. Pick a spotlight whose button is gray (that light is off). The tuner opens.
3. At the bottom of the left column, level with **Done**, click the green **ENABLE** button. The beam should come on, and the button should turn gold and read **ENABLED**.
4. Move a slider, such as Intensity or Spot Angle. You should see that change in the beam. The other sliders should stay where you put them.
5. Click **ENABLED**. The beam should turn off, and the slider changes from step 4 should stay.
6. Click **Discard**. The light, including whether it is on or off, should go back to how it was when you selected it.

#### 🟡 TOR-747 — Spotlight figurines use the same portraits as the seat figurines

> **Agent-assessment note:** An agent can compare the seat and spotlight asset URLs and hashes for every character. You still need to recognize the portraits in TTS and confirm that both forms crop and render the same character correctly.

**How to verify:** Tabletop Simulator was closed while this was applied, and save 230 was rewritten on disk. A backup of the previous save was taken first. Load **TS_Save_230** from the main menu (do not save over it from a copy that was already open).

1. Look at the five spotlight figurines (Aishe, Black Caesar, Fomorach, Lucien, and Rashid). Each front should still be that player, and each back should be the shared figurine back.
2. The next full build should no longer print the five "KEPT … deleted locally" warnings for `Aishe.png`, `Black Caesar.png`, `Fomorach.png`, `Lucien.png`, and `Rashid.png`.

Older Toronto Rising saves and autosaves still point at those deleted Cloud files, so the spotlight portraits in those older files will be missing. Save 230 is the one that was updated.

#### 🟡 TOR-748 — Shared Memoriam panels and token backs

> **Agent-assessment note:** An agent can verify shared asset references, object assignments, hashes, and missing-image state. You still need to inspect the panels and token backs in TTS for the intended art, orientation, scale, and readability.

**How to verify:** Tabletop Simulator was open, so nothing was changed on Steam Cloud. Save 230 was rewritten on disk, and a backup of the previous save was taken first. Do not save from the session that is already open, because that would put the old links back. Load **TS_Save_230** from the main menu, then Save & Play.

1. Open Rashid's Memoriam period 12. Its four pictures should match period 7.
2. The token backs should match for Bertrice and Bertrice 1900, for child girl 01 and 03, and for homeless 02 and 04. Their fronts stay different.
3. Blood Potency icons, and the Sylvain and Robin companion toggles, should look the same as before.

The extra copies are still on Cloud until the next full build with Tabletop Simulator closed. Older saves may still point at those copies.

#### 🟢 Complications deck assembly during Full build — direct author request

**Context:** Implemented on `feat/complications-deck-build`. The eight private PNGs were installed under `assets/Deck of Complications/` in the implementation checkout; the sidecars are checked in under `.tools/complications/decks/settings/`. The image ZIP can be extracted at your build checkout's root if these files are not already present. Automated checks also used the actual Drive save and all eight real PNGs, with isolated test URLs. The live save and Steam Cloud were not changed in this environment. Automatic approval review rejected the required Linear issue creation because sending implementation details to Linear lacked explicit authorization; no Linear issue was created.

**How to verify:** Finish any active Complications game, return loose Complications cards to their source decks, and save in TTS. Close TTS, leave Steam running, and run `npm run build:full` on this branch. The build should upload eight sheets and report 257 Standard cards and 66 Enhanced cards. Load the patched save from TTS's Games menu; Save & Play alone does not reload the disk objects.

1. Check that both decks remain at their original positions and sizes, with the existing shared card back. Standard should contain twelve Powderkegs, six of each Common card, three of each Uncommon card, and one of each Rare card. Enhanced should contain one of each of the 66 identities.
2. Inspect a Powderkeg and cards from each other rarity. Their faces must match their GM Notes; Standard uses `<index>:<name>`, and Enhanced adds `:Enhanced`. Both variants carry `deckOfComplications`; Enhanced also carries `enhancedComplication`.
3. Start a Complications game and enhance a revealed card. Its Enhanced clone should show the matching artwork and still work with the existing game controls. Finish the game and save.
4. Close TTS and repeat the Full build without changing images or sidecars. The deck step should report unchanged inputs and leave the decks alone. A changed image must wait for its new Cloud upload before rebuilding; changed inputs during an active saved game must produce a clear error instead of replacing cards.

#### 🟢 TOR-752 — Roster-only vampire NPC receives nightly Hunger on its first dashboard roll

**How to verify:** Restart the Storyteller Dashboard, then use Save & Play so TTS loads the updated Lua.

1. Choose a vampire NPC who is only in the roster and has not appeared or rolled this night.
2. Start a standard roll for that NPC. Its Hunger tracker should be created at 1 or 2, and the roll should contain that many Hunger dice, capped by the pool size.
3. Cancel and start another roll for the same NPC. Its Hunger should stay unchanged.
4. Add a different vampire NPC to a scene before rolling. Its tracker should still be created on that first scene addition, and its later roll should use that same value.

#### 🔵 TOR-38 — Completed projects leave character sheets and sit last on the Companion overview

**How to verify**

1. Save & Play so TTS loads the updated project list code. Restart the Player Companion worker so due projects can be taken off the sheets.
2. Open Fomórach's character sheet and turn to the Projects page. With present day at Oct. 2, 2026, **Find Deep Six's Haven** (ended Sept. 23) and **Solidify control over the criminal underworld** (ended Jan. 13, 2017) should be gone. **Investigate the Iron Praxis Alarm** should still be there if its end date is still ahead of today.
3. On the Player Companion, sign in as Storyteller and open All Projects. In **Ongoing PC Projects**, any project whose end date has already arrived should sit at the end of that row, after the projects that are still running.

Linear could not open a new issue because the workspace is at its issue cap. This check is noted on **TOR-38** (character sheets).

#### 🟡 Launch Broadcast and Dismiss restyle at once; overlay FadeIn finishes before Deck and sheet work

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under UI & HUD / TOR-37: “Launch Broadcast and Dismiss wait too long on Dashboard and TTS.”

**How to verify**

1. Restart the Storyteller Dashboard so it loads the new Broadcast path, then Save & Play so TTS loads the overlay timing change.
2. On the Dashboard Scenes tab, look at **Project Launch broadcasts**. Click **Refresh** if you need to pick up a newly settled Launch. Click a ready card. The card should switch to the broadcasting look immediately. The table overlay should FadeIn over about a second. Hunger, Conditions, and Page 5 should stay unchanged until that fade has finished.
3. After the overlay is fully visible, Deck effects and the launched project’s sheet may update. Click the broadcasting card to dismiss. The Dashboard should switch to the dismissed look immediately. The overlay should start fading out at once, not sit still and then snap off.
4. Click **Refresh** again. A Launch that settled after the list first opened should appear.

#### 🟡 NPCs out of the scene hide their chairs and figurines

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under NPC & Spotlight / TOR-35: “Hide seated NPCs who are out of the scene.” From Storyteller Dashboard Scenes pin 2.

> **Agent-assessment note:** After Save & Play, an agent can read whether the NPC chair and figurine are parked under the table. You still need to confirm the table looks right from the Storyteller seat.

**How to verify:** Save & Play. Open a scene that seats at least one NPC, then mark that NPC out of the scene (the In/Out control on their seat). After the cover lifts, that NPC’s chair and figurine should be gone from the table, not sitting there with the lights off. The other seated people should stay in their chairs. Mark the NPC present again: the chair and figurine should return to the same seat.

#### 🟡 Launch Broadcast and Dismiss fade in and out instead of snapping

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under UI & HUD / TOR-37: “Launch Broadcast overlay still skips FadeIn and FadeOut.” From Storyteller Dashboard Scenes pin 3.

> **Agent-assessment note:** Show now waits for FadeIn before Deck, sheet, and Dashboard sheet-sync. Dismiss hides first and waits for FadeOut before the Dashboard push. After Save & Play, you need to watch the overlay: FadeIn and FadeOut are visual.

**How to verify:** Save & Play, then restart the Storyteller Dashboard. On the Rolls strip, click a ready Launch Broadcast card, including a Project with no Deck effects. The table overlay should fade in over about a second, not pop on. After it is fully visible, the sheet may update. Click the same card to dismiss. The overlay should fade out over about a second, not pause and then vanish.

#### 🟡 Deck queued Conditions use the Condition description, not the broadcast

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets / TOR-38: “Deck queued Conditions use broadcast text instead of Condition descriptions.” Related to TOR-832 (Apply the web Deck of Complications queue in TTS). From Storyteller Dashboard Scenes pin 4.

> **Agent-assessment note:** Lord Lucien’s stored Project queue and Red’s Exhausted card now use the Condition Base Description. Companion tests check that a new Exhausted queues that same text. After the Companion worker is redeployed, you still need to Apply a new Exhausted and read the sheet.

**How to verify:** Open Lord Lucien’s character sheet, page 2, and look at Exhausted. It should read “Your Willpower refresh equals the LOWEST of your Resolve or Composure.” It should not say that his Willpower refresh equals the lower of Resolve or Composure until the end of Session Eight. Then redeploy the Player Companion so a new Deck uses the new queue text, Save & Play, play a Deck that leaves Exhausted on a player, and Apply it from the Storyteller Dashboard. That new Exhausted should use the same Condition text.

#### 🟡 Project date line is wider for the increment count

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under Character Sheets / TOR-38: “Widen Project date line for increment count.” From Storyteller Dashboard Scenes pin 5.

> **Agent-assessment note:** The date box is now 688 wide instead of 550, and it is still pinned to the lower right, so the extra room is on the left. After Save & Play, you still need to look at the sheet and confirm the longer increment label fits.

**How to verify:** Save & Play. Open a character sheet to page 5 and look at a Project whose increment is more than one unit, such as every 2 days. The start date, end date, and increment label should all fit on one line. Then open the coterie sheet in the global HUD and check the same date line there.

#### 🟡 Project completion Broadcast heading and rewards order

Linear could not open a new issue (workspace issue cap). After Fully Complete issues are cleared, create under UI & HUD: “Project completion Broadcast header and rewards order.” From Storyteller Dashboard pin 7.

> **Agent-assessment note:** A debug completion overlay already hid the player name in the live save. The rewards title and body now use their own overlay lines. After Save & Play you still need to read the table overlay.

**How to verify:** Save & Play. On the Storyteller Dashboard Rolls strip, Broadcast a completed Project. The table overlay heading should read **A Project Completes!** with no player name in front of it. **Project Rewards:** should sit above the reward lines. Then Broadcast a Launch and confirm the usual Complications fields still appear.

## Cleared

_Remove confirmed entries from Outstanding. In Linear, set **Fully Complete** by default; use **Complete (KEEP)** sparingly when the issue contains lasting information that should remain._
