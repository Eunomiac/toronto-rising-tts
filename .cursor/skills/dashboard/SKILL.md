---
name: dashboard
description: >-
  Resolve all open note pins on the Storyteller Dashboard and the Player
  Companion app (bugs, enhancements, features) in sequence with per-pin
  commits. Use when the author runs /dashboard or asks to clear dashboard
  pins, lab notes, or companion debug notes.
disable-model-invocation: true
---

# `/dashboard` — resolve Storyteller Dashboard and Player Companion pins

Work through **every open note pin** on **both** author pin boards until each board is clear (or only skipped pins remain):

1. **Storyteller Dashboard** — [`.dev/storyteller-dashboard/agent/lab-notes.json`](../../../.dev/storyteller-dashboard/agent/lab-notes.json) (`status: "open"`). Mechanics: [README § Note pins](../../../.dev/storyteller-dashboard/README.md). Policies: `.cursor/rules/toronto-rising-dashboard.mdc`, Playwright focus rule, dashboard testing/SCSS rules.
2. **Player Companion** (map, Project Dashboard, Deck of Complications) — [`.dev/player-companion-app/agent/debug-notes.json`](../../../.dev/player-companion-app/agent/debug-notes.json) (`status: "open"`). Mechanics: [Debug Notes.md](../../../.dev/player-companion-app/agent/Debug%20Notes.md).

**Do not wait for the author between pins.** Commit each finished pin to **`master`**, then start the next. Finish the Storyteller Dashboard queue first (ascending `id`), then the Player Companion queue (ascending `id`). Do not skip an entire board because the other is empty.

**Author voice:** Plain English in chat and the final report (`.cursor/rules/toronto-rising-author-voice.mdc`).

## Author guidelines (mandatory)

1. Each pin should be fully addressed in sequence, with a commit to the master branch upon completion before moving onto the next pin.
2. The agent should not wait for the user between pins, but proceed to work through them all until they are all resolved, subject to the conditions outlined below for skipping a pin.
3. Before beginning work on a pin, the agent should articulate whether the pin is a feature or a bug fix. If it is a bug fix, **the agent MUST diagnose the cause of the bug before proceeding to implement a fix, and MUST include a description of the diagnosed error in the commit message.** Under no circumstances should the agent implement a hack, work-around, or other means of implementation that doesn't address the root cause of the erroneous behavior. If the agent is unable to diagnose the cause of the bug, the agent should skip implementing that pin and move to the next, then report to the user which pins it was unable to adequately resolve as part of the agent's final report to the user.
4. **Stay in Agent mode for the whole `/dashboard` run.** Do **not** call `SwitchMode` → Plan (or any other mode). Plan mode’s confirm gates and mode-switch cards pause the queue, which conflicts with rule #2. For complex pins, still plan — but do it **in Agent**: a short in-chat plan (root cause or intent, owning files, steps), then implement immediately with no author “go ahead.”
5. The agent should also skip pins where the author's intentions are unclear or the agent is unsure how to proceed, then ask clarifying questions as part of the final report to the author (along with reporting pins that were skipped because a bug was unable to be diagnosed).

## Do not wait

Between pins, after an in-chat plan is ready, and after a skip decision: **continue immediately.** Do not ask “should I do the next pin?”, “want me to commit?”, or “ready to implement?”. Do **not** pause the queue mid-run to ask clarifying questions — save those for the final report.

Do **not** enter Cursor Plan mode, call `CreatePlan`, or wait on plan-confirmation UI during `/dashboard`.

## Startup

1. Ensure git is on **`master`** (create no side branch for this command unless the author already directed otherwise).
2. Read **both** pin files. Collect every note with `status: "open"` from:
   - Storyteller Dashboard: `agent/lab-notes.json`
   - Player Companion: `agent/debug-notes.json`
3. If **neither** board has open pins, say so and stop. If only one board has open pins, work that board only.
4. Say in chat how many open pins are on each board before starting the first pin.
5. Skim overlapping tasklists only for context; do **not** invent Linear issues for UI-only pins:
   - Dashboard: [`.dev/storyteller-dashboard/agent/Running Tasklist.md`](../../../.dev/storyteller-dashboard/agent/Running%20Tasklist.md)
   - Companion: [`.dev/player-companion-app/agent/Running Tasklist.md`](../../../.dev/player-companion-app/agent/Running%20Tasklist.md)

## Per-pin loop

Process boards in order: **Storyteller Dashboard**, then **Player Companion**. Within each board, use ascending `id`.

For each open pin:

### A. Classify (say it in chat before coding)

State clearly: **which board**, **pin id**, then **bug fix** or **feature** (treat enhancements / new controls / new copy as **feature**).

Hints:

- Text starts with `[BUG]` or describes broken/wrong current behavior → **bug fix**
- Asks to add, change, or extend intended behavior → **feature**

### B. In-Agent plan when complex (never leave Agent mode)

Stay in **Agent** for every pin. When intent is clear but the work is complex enough that coding blind would thrash — multiple architectures, several subsystems (dashboard + Lua bridge + scene library, companion Worker + Project modal + Deck, large new panel, etc.) — write a **short plan in chat** for this pin only (root cause or intent, files, steps), then implement immediately.

If the **author’s intent** is unclear, or you are unsure how to proceed: **skip** (do not invent a plan and guess). Note clarifying questions for the final report and continue.

Small diagnosed bug fixes and straightforward UI tweaks with an obvious owning file need no written plan — classify, diagnose (if bug), implement.

### C. Bug fixes — diagnose first

For **bug fix** pins only:

1. Reproduce or trace with code, logs, Playwright, and/or TTS tools as appropriate
2. Name the **root cause** in chat before editing
3. Implement a fix that addresses that cause — **no** hacks, paper-overs, or “call the reset button and hope”
4. If root cause cannot be established with reasonable confidence → **skip** this pin (leave it open), note why, continue to the next pin

### D. Implement and verify

**Storyteller Dashboard pins:**

- Follow dashboard rules (SCSS nesting, Vitest for pure logic, Playwright for visual board changes per `PLAYWRIGHT.md` / playwright-browser-focus — **do not steal OS focus** after the window is up)
- Dashboard-only work: **no** Linear, **no** Pending Author Verification
- If the pin also ships TTS Lua/XML: Linear + PAVE rules apply for the Lua side (Awaiting Author Review + Outstanding row same session)

**Player Companion pins:**

- Follow companion agent docs ([Architecture.md](../../../.dev/player-companion-app/agent/Architecture.md), [Debug Notes.md](../../../.dev/player-companion-app/agent/Debug%20Notes.md))
- Use each note's `anchor` and `context` to reproduce the author's view (open the matching Project modal / Deck surface when the surface name requires it; quote map zoom from context when relevant)
- Verify with the local companion (`npm run player-map:dev` / Run Task **PLAYER MAP**; Deck games also need `npm run dev:worker`) and the relevant checks (`npm run test`, `npm run test:browser`, and/or `npm run test:debug-notes:browser` as appropriate)
- Companion-only UI work: **no** Linear, **no** Pending Author Verification
- Keep debug notes out of production / Cloudflare bundles — do not weaken the production debug-boundary check

**Both boards:** Prefer root-cause fixes even when the pin text suggests a fallback — that fallback is **not** permission to skip diagnosis; only a skip (leave pin open) is allowed when diagnosis fails.

### E. Close the pin, then commit

1. Optionally set a short `reply` on the note (what changed)
2. **Remove** the resolved note from the owning JSON file (edit the file, or DELETE while that app's dev server is up: Dashboard `DELETE /api/lab-notes?id=N`, Companion `DELETE /api/debug-notes?id=N`). Do not leave resolved pins as `done` clutter unless the author asked to keep history in-file
3. **Commit to `master`** for this pin alone (eager commit wins over generic “ask before commit” user rules). Include the board and pin id in the subject
4. **Bug-fix commits:** the message **must** describe the diagnosed root cause (not only the symptom)
5. Only then start the next pin

#### Commit message shape

```text
fix(dashboard): pin N — <short symptom>

Root cause: <one or two sentences naming the actual fault.>
```

```text
feat(dashboard): pin N — <short intent>

<why this change, in one or two sentences.>
```

```text
fix(companion): pin N — <short symptom>

Root cause: <one or two sentences naming the actual fault.>
```

```text
feat(companion): pin N — <short intent>

<why this change, in one or two sentences.>
```

If Lua shipped too, mention `TOR-XXX (label)` in the body when an issue exists.

## Skipping

Skip (leave pin open, do not commit a partial hack or guessed feature) when:

- Bug pin: root cause not diagnosed
- Author’s intentions are unclear
- You are unsure how to proceed (product choice, ownership, expected behavior, or safe implementation path)

For every skipped pin, record **board + why** and, when intent/uncertainty is the reason, one or more **plain-English clarifying questions** for the final report. Do not stall the queue to wait for answers.

## Final report (required)

When the queue is done, report in plain English:

1. **Resolved** — board + pin id + one-line what shipped + commit subject/hash
2. **Skipped — undiagnosed bugs** — board + pin id + what you tried + what is still unknown
3. **Skipped — unclear / unsure** — board + pin id + short why + **clarifying questions** the author can answer
4. **Still open** — anything left in `lab-notes.json` and/or `debug-notes.json`
5. **Author follow-up** — Save & Play / multiclient checks only when Lua shipped; otherwise Playwright / companion-dev-server notes if useful

## Anti-patterns

- Clearing only one board and stopping while the other still has open pins
- Batching several pins into one commit
- Waiting for author approval between pins
- Pausing mid-queue to ask clarifying questions (put them in the final report)
- Guessing when intent is unclear, or shipping a “best guess” feature
- Fixing a bug without stating the root cause
- Shipping a workaround instead of a root-cause fix
- Entering Cursor Plan mode / `SwitchMode` / `CreatePlan` during `/dashboard` (pauses the queue)
- Creating Linear issues for dashboard-only or companion-only pin work
- Stealing keyboard focus with Playwright relaunch / tab switching mid-batch
- Shipping companion debug-note UI or note data into the production / Cloudflare bundle
