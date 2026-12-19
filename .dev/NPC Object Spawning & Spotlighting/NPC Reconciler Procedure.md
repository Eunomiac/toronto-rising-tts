# NPC Reconciler Procedure

## Agent Routing

Read this when:
- changing `NPCS.reconcileAllFromState`, NPC stage/table movement, spawn/despawn, or seat assignment reconciliation
- debugging conflicts between `sessionScene.npcWorld.placements`, `sessionScene.seatSlots`, and `seatLayout.occupiedNPCSlots`

Source of truth:
- `core/npcs.ttslua`
- `core/npc_stage_apply.ttslua` (Dashboard stage edits), `core/npc_gameboard.ttslua` (u,v maths)
- `core/state.ttslua`
- `lib/rotational-seat-layout.ttslua`

Verification:
- `npm run build`
- Scenes tab stage edits from the Storyteller Dashboard ([Scenes-E2E](../E2E%20Playbooks/Scenes-E2E.md))
- relevant NPC step-by-step playbooks in `.dev/Step-By-Step Playbooks/`

This document defines the **control flow** for reconciling NPC figurines in two locations: the **stage** in front of the table, and **NPC seats** around the table. NPCs with neither are not in the world — figurines and stage lights spawn on demand and are destroyed when no longer targeted. It describes intended outcomes (where each NPC should end up, and what state should record), not the low-level mechanism for hiding objects or applying light modes — those may continue to use existing helpers as long as the outcomes match.

Related: [`Reconciler Contract.md`](../Sychronizing%20Game%20Functionality/Reconciler%20Contract.md), [`NPC Object Overview.md`](NPC%20Object%20Overview.md), [`Scene Import Guide.md`](../Storyteller%20Dashboard%20Docs/Scene%20Import%20Guide.md).

---

## State authority

Authoring and runtime fields below are **inputs** to reconcile. Fields on `npcs.instances` (`areaKey`, `slotIndex`, `seatedSeatKey`) are **derived** — updated by reconcile, not used to skip steps when they disagree with authoring.

| Source | Field(s) | Role |
| --- | --- | --- |
| Scene / library | `sessionScene.npcWorld.placements` | Who should appear at which **STAGE_BOARD** u,v (legacy `byArea` is dropped with a console line, not converted) |
| Scene / library | `sessionScene.seatSlots[NPCn]` | Seat assignment intent (`characterKey`, `slotEmpty`, `isPresent`) |
| Validated merge | `seatLayout.occupiedNPCSlots` | Runtime map of `NPC1`–`NPC4` → character key or `false`; updated from `seatSlots` in `normalizeLiveSessionSceneSeatSlots` |
| Table config | `seatLayout.currentTableKey`, `C.Tables[*].playerToPositionMap` | Which NPC slots exist at the active table |
| Scene | `sessionScene.seatPresent`, `seatSlots[*].isPresent` | Narrative **presence** (visible/active vs assigned-but-absent) |
| Engine pool | `npcs.instances` | Spawn records (figurine/light GUIDs); placement fields are outputs |

**Precedence (when sources conflict):**

1. **`placements` trumps table seating** for the same character. An NPC listed in `placements` must not be physically seated after reconcile completes (Step Three skips them; Step Five places them on STAGE_BOARD).
2. **Seat assignment in state** may outlive the physical seat when the table has no slot for that seat key (Step Two, case 3) — assignment is retained, world is not seated.
3. **Narrative absence** (`isPresent` / `seatPresent`) does **not** unassign a seat; it only affects Step Four visibility/lights.

---

## Step Zero: Resolve placement intent

Before any world mutations, build a **resolved intent** for each spawned NPC and each NPC seat slot.

### Inputs

Read the current authoring snapshot:

- `sessionScene.npcWorld.placements` (characterKey → `{ u, v, yaw?, npcLightMode?, groundLevel? }`)
- `sessionScene.seatSlots` for `NPC1`–`NPC4`
- `seatLayout.occupiedNPCSlots` (after state validation)
- Active table: `seatLayout.currentTableKey` → `C.Tables[key].playerToPositionMap`
- Presence: `sessionScene.seatPresent` and/or `seatSlots[seatKey].isPresent`

### Per-NPC resolved location

For each character key that appears anywhere in the above (or that currently has an instance record), assign exactly one **placement target** for this reconcile pass:

| Priority | Condition | Target |
| --- | --- | --- |
| 1 | Character appears in `placements` | **Stage** — u, v, yaw on STAGE_BOARD |
| 2 | Else, seat slot names character and table includes that seat key | **Seat** — `NPCn` |
| 3 | Else | **None** — not in the world (figurine + light destroyed) |

Characters with target **Stage** are **stage-bound**: Steps Three must not seat them. Characters with target **Seat** are **seat-bound**: Step Five does not apply a stage placement for them.

While `currentPhase` is Spotlight or End, Step Zero skips stage and Scatter targets. Those NPCs resolve to **None** even if a placement row is still in state. Step Five does not run Scatter world layout in those phases.

### Per-seat resolved flags

For each `NPC1`–`NPC4`:

| Flag | Meaning |
| --- | --- |
| `assigned` | `occupiedNPCSlots[NPCn]` is a non-empty character key |
| `tableHasSlot` | Active table's `playerToPositionMap` includes `NPCn` |
| `present` | Narrative presence for this seat is not explicitly false |
| `physicalSeatAllowed` | `assigned` and `tableHasSlot` and assigned character is **not** area-bound |

### Outputs

The rest of this procedure consumes only **resolved intent**, not raw competing sources. If implementation reads `npcs.instances[].seatedSeatKey` or `areaKey` to decide whether to skip work, that is a bug relative to this contract.

---

## Procedure overview

Steps run in this order:

| Step | Purpose |
| --- | --- |
| **Zero** | Resolve intent (above) |
| **One** | Remove NPCs that should not remain on the stage or in Scatter |
| **Two** | Remove NPCs that should not remain physically at the table |
| **Three** | Seat NPCs that are seat-bound |
| **Layout commit A** | One table layout pass (`RSL.SyncTable` → figurine-offset occupant rigs) |
| **Four** | Apply narrative presence (visibility / seat lights) on **assigned** seats |
| **Five** | (a) Stage placements; (b) despawn NPCs whose target is None |

**Layout commits:** Rotational seating is table-wide. Do not treat Step Three as N independent moves. After Step Three finishes all tag/instance updates for seat-bound NPCs, run **one** layout sync for the active table (seat objects placed from `C.SeatRoleOffsets` relative to each occupant figurine). Step Five moves figurines out of seats onto the stage; if any seat-bound NPC was incorrectly left at the table, do not run a second full layout unless Step Three runs again.

**When layout commit A forces the layout (TOR-668):** `commitNpcSeatLayout` calls `RSL.SyncTable({ force = true })` only when one of these holds — the orchestrator was called with `force`; Step Two cleared a seat or Step Three assigned one this pass (`npcSeatWorkThisPass`); the commit key changed (table key + occupied NPC seats + per-seat `physicalSeatAllowed` + per-seat narrative `present` + `FSL.occupancyFingerprint()`); or `RSL.isLayoutSyncCurrent()` is false. Presence is in the key because a present NPC's workshop seat lights stay in hidden storage until they are taken out. Layout asks for them at the chair pose. Step Four calls `FSL.bringOutNpcSeatLights` for a present, physically seated NPC so the two lights leave the bag even when the layout pass did not, then sets the light mode once the objects are in the world. A light still inside the bag cannot be turned on. Otherwise (for example a stage-only Apply) it skips the layout and runs only the layout's tail: `L.reconcileAllPlayers({ skipNpcSeats = true, skipStageBoundNpcSeats = true })` and `HO.syncAll()`. Trace Sync reports the decision as `NPCS.commitNpcSeatLayout` (`outcome = layout | skipped`).

**Presence (Step Four)** runs after **Layout commit A** so seated pose exists before deactivation. It does not change assignment.

---

## Step One: Remove absent NPCs from the stage

Compare resolved intent to NPCs currently on the **stage** or in **Scatter** groups. Any NPC who:

1. Has no stage row in resolved intent (target is **Seat** or **None**), or
2. Was in a slot that resolved intent assigns to a **different** character

is despawned when the target is **None** (figurine + light destroyed, record dropped), or left live for Step Three when the target is **Seat**.

**Stage reposition (TOR-173):** When resolved target remains **Stage** but u/v/yaw changed, Step One leaves the figurine and light in place — Step Five moves them in place (lerp on Apply, or instant snap). Same deferral pattern as seat-bound stage drops (case 4).

---

## Step Two: Remove absent NPCs from table seats

Compare resolved intent to NPCs **physically at the table** (tagged `NPC<#>Object`, chair/lights active). Remove the figurine from the seat and hide seat props (normal procedures) when:

### Cases 1–2 — Unassign (physical **and** state)

1. **Unoccupied seat** — resolved intent has no assignment for that slot (`assigned` false).
2. **Different occupant** — resolved intent assigns a different character to that slot.

Also clear seat assignment in state (`occupiedNPCSlots[NPCn] = false` and matching `seatSlots` row if authoritative for this reconcile).

### Case 3 — Physical off, assignment retained

The active table's `playerToPositionMap` does **not** include this seat key (e.g. Table B1 only has `NPC1`), but resolved intent still assigns a character to `NPC2`.

- **Physical:** Remove from table (same hide/untag process as below); the figurine is despawned in Step Five (b) because its target is None.
- **State:** **Keep** assignment in `occupiedNPCSlots` / `seatSlots` so a later switch to a larger table can run Step Three without re-authoring.

Do **not** use the case 1–2 state clear for case 3.

### Case 4 — Stage-bound, physical seat off, assignment retained

The assigned character has a row in `sessionScene.npcWorld.placements` (stage-bound) but is still listed in `occupiedNPCSlots` for a table seat.

- **Physical:** Remove figurine from the seat (untag `NPC<#>Object`, hide seat spotlight pairing) — same as case 3 physical off.
- **State:** **Keep** `occupiedNPCSlots` / `seatSlots` so **Clear** or empty `placements` returns the NPC to that seat (Step Three).
- **Step One:** When stage intent drops and resolved target is **Seat**, the figurine stays live for Step Three to seat. Seating destroys the stage light (`dropNpcLightForSeat`); seated NPCs carry no light.

### Narrative absence — do not unseat

If the seat is assigned and `present` is false, **do not** run Step Two for that slot. Assignment stands; Step Four deactivates presentation.

### Removing NPCs from table seats (physical process)

For any Step Two removal (cases 1–3):

1. Hide all objects tagged `NPC<#>Object` for that slot:
   - `G.GUIDS.SEAT_CHAIR_NPC<#>` — normal hide procedures
   - `G.GUIDS.SEAT_LIGHT_1_NPC<#>` and `G.GUIDS.SEAT_LIGHT_2_NPC<#>` — normal hide procedures
   - Figurine — untagged here; destroyed in Step Five (b) when its target is None
2. Remove `NPC<#>Object` from the figurine; restore `npc_figurine`
3. Deactivate table `components` (`C.Tables`) whose `usedBy` matches that slot (when slot is not physically used)

---

## Step Three: Move NPCs into newly occupied table seats

For each seat where `physicalSeatAllowed` is true, ensure the assigned character is physically seated. Skip seats that are unchanged **and verified** (see below).

Skip entirely any character whose resolved target is **Area** (Step Zero).

### When a seat is "unchanged" (may skip Step Three body)

Skip only if **all** of the following hold:

- Resolved assignment for this seat is the same character as last successful reconcile (or same as current `occupiedNPCSlots`)
- Figurine has `NPC<#>Object` tag (not merely `npc_figurine`)
- Instance record `seatedSeatKey` matches this seat
- Figurine is not on the stage, in Scatter, or freshly spawned (`__spawnPark__`) — i.e. it is seat-placed
- Layout commit A has already run for the current table key since the last seat assignment change

If any check fails, treat the seat as **needs placement** even when assignment did not change.

### Placement process (per seat that needs placement)

1. Confirm `tableHasSlot` for this seat. If false, stop (case 3 should have run in Step Two; do not seat).
2. `ensureLiveNpcInstance(name, { forSeat = true })` — reuse the live figurine (from the stage or a previous seat) or spawn a hidden one with seat ImageScalar and no light.
3. Remove `npc_figurine`; add `NPC<#>Object`.
4. Include figurine, `G.GUIDS.SEAT_CHAIR_NPC<#>`, `G.GUIDS.SEAT_LIGHT_1_NPC<#>`, and `G.GUIDS.SEAT_LIGHT_2_NPC<#>` in the next **Layout commit A** — each seat object is placed from its `C.SeatRoleOffsets` row relative to the occupant figurine at that numbered table slot.
5. Show chair and figurine to all players (normal visibility procedures).
6. Destroy any stage light the NPC carried (`dropNpcLightForSeat`); workshop seat lights follow lighting mode after Step Four.

After all seats for this pass are prepared, run **Layout commit A** once.

---

## Step Four: Activate/deactivate occupied seats by narrative presence

Runs after **Layout commit A**. Applies only to seats where `assigned` is true (PC and NPC). Does **not** change assignment or stage placement.

Seat slots can be **assigned but inactive** when `present` is false.

### Deactivate (assigned, not present)

**PC slot:**

1. Objects tagged `<Color>Object` listed in `C.HiddenObjects` — buried at y = −200 via `O.hideObject` (invisible to all viewers, including Storyteller)
2. Seat lights 1 and 2 off (not 3)

**NPC slot:**

1. Chair, figurine, and seat lights tagged `NPC<#>Object` are parked at y = −200 via `O.hideObject`
2. The seat assignment and `tableSlot` stay, so the table does not reshuffle
3. Seat lights 1 and 2 off

### Activate (assigned, present)

Reverse the above: PC catalog entries restored via `O.restoreObject` (or active `C.HiddenObjects` visibility when already on-table); seated NPC chair, figurine, and lights restored to the table; seat lights 1 and 2 per lighting mode.

*Implementation note:* PC and NPC paths may use different existing helpers as long as the outcomes above are met. **Off-table Y bury** (absent PC catalog entries, absent piles, inactive NPC seat objects, gameboard stashes) must use `O.hideObject` / `O.restoreObject` — see [`docs/solutions/lua-hide-restore-policy.md`](../../docs/solutions/lua-hide-restore-policy.md). PC absent/present catalog sync: `O.reconcilePcSeatHiddenObjectsFromState` / `O.applyPcSeatHiddenObjectPresence`. Also: `L.reconcileForPlayer`, NPC tag visibility in `core/npcs.ttslua`. `NPCS.reconcileAllFromState` Step Four applies PC hide/restore and parks an out-of-scene NPC chair, figurine, and seat lights after layout commit A.

**Stage-bound homeland seats (TOR-178 / TOR-250):** Step Four runs `L.reconcileForPlayer` for **every** assigned NPC seat (including stage-bound homelands). Priority derives OFF for `isPresent === false` and for stage-bound occupants (`NPCS.isNpcSeatOccupantStageBound`). RSL layout sync (`enforceNPCSeatObjectVisibility`) adjusts chair visibility only — it does **not** eager-write homeland workshop lights (TOR-265). Fingerprint-gated `reconcileNpcHomelandSeatSpotlightsWhenStageBound` runs on orchestrator fingerprint skip and RSL tail when the orchestrator is inactive.

---

## Step Five: Populate world from resolved intent

Step Five runs two passes (implementation order):

| Pass | Target | Action |
| --- | --- | --- |
| **(a) Stage** | `sessionScene.npcWorld.placements` (gameboard u/v) | **Instant:** `moveNpcToStagePlacement` (spawns via `ensureLiveNpcInstance` when needed, then `ensureNpcLight`) for new spawns, seat→stage, load, blindfold, Clear, non-Apply sync. **Lerp (TOR-173):** when `Sync.npcs` passes `reason = stage_apply` + `animateStageMoves` and `NPCStageLerp.evaluateCandidate` passes — commit state first, then one `GlobalStageLerpOrchestrator` batch (area-grouped, center-out). A fresh spawn is not lerp-eligible (`not_already_on_stage`) and snaps into place. |
| **(b) Despawn** | Step Zero target **None** | `reconcileStepFiveDespawnUntargeted` — destroy figurine + light, drop the record. Skips NPCs held by `NPCS.prewarmNpcs` (mid-scene spawn waiting for its image). |

**Stage lerp eligibility (Dashboard stage edits only):** figurine already on `STAGE_BOARD`; no blindfold/transition; start or end light involves `STANDARD` (or `SPOTLIGHT` when held); position/yaw and/or mode change. Same-snap mode-only changes animate light (G/H timing) with frozen position. Escape hatch: blindfold or re-Apply mid-flight → snap all to committed state. Large batches stay on the lerp path; `staggerCandidateScale` / `staggerScaleMax` stretch **between-family** delays only. **Grouping:** anchor-family `familyId` (same as anchor spread / `tryAnchorFamilyGroupSpread`); leader (`familyK == 0`) moves first, siblings follow in `orderFamilySnapsForAnchorSpread` center-out order with even `withinFamilyStaggerSec`. Multiple families order center-out on destination anchor distance (tie-break: anchor travel). Tunables: `lib/npc_gameboard_data.ttslua` → `D.STAGE_PLACEMENT_LERP`.

**Existing-stage fast path:** A Dashboard edit that only moves or changes the light mode of NPCs already on the stage calls Step Five for the changed character keys only. It does not repeat seat removal, table layout, narrative presence, or unrelated stage placement work. Adding, removing, clearing, or replacing stage membership deliberately keeps the complete Steps One–Five pass.

Characters with active **placements** rows are never despawned; they leave the world only after Clear / empty `placements`. Spotlight tokens on the Stage Control board mirror `placements` in `StageTokens.reconcileFromState`.

### Stage-bound characters who were seated or tagged for a seat

When Step Zero marks a character **stage-bound** but they still have seat tags or a prior seat assignment, pass (a) clears the seat identity and moves the same figurine to u,v (spawning a stage light).

Stage placement runs **after** Step Three and Layout commit A so seat-bound and stage-bound targets are not applied in the same pass for the same character.

---

## Orchestration (implementation target)

A single entry point (e.g. `NPCS.reconcileAllFromState`) should run Steps Zero → Five in order, delegating to existing helpers (`moveNpcToStagePlacement`, `assignNpcToSeat`, `clearNpcSeat`, `RSL.SyncTable`, `L.reconcileAllPlayers`, …).

### Implementation status

`Sync.full` calls **`NPCS.reconcileAllFromState`** once after seat presentation. The orchestrator runs Steps Zero → Five in order and is the only NPC world entry point. Unified fingerprint: `lastNpcReconcileFingerprint` (placements + occupied seats + table key + NPC presence + PC occupancy `tableSlot` / Absent — TOR-513).

---

## Quick reference: precedence examples

| Scene data | Resolved target | After reconcile |
| --- | --- | --- |
| `placements` has A; `seatSlots.NPC1` = A | Stage | A on STAGE_BOARD at u,v; not at table |
| `seatSlots.NPC1` = A; no `placements` for A | Seat | A at NPC1 if table has slot |
| `seatSlots.NPC2` = B; table B1 (NPC1 only) | Seat intent retained, `physicalSeatAllowed` false | B not in the world (despawned); `occupiedNPCSlots.NPC2` still B |
| `seatSlots.NPC1` = A, `isPresent` false | Seat + inactive | A stays assigned; layout and Step Four park the chair, figurine, and lights |
| `seatSlots.NPC1` empty | None | No figurine at NPC1; state false |
