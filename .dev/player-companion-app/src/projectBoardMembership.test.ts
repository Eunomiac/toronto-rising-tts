import { describe, expect, it } from "vitest";
import { emptyProjectDraft } from "../worker/sessions";
import { projectBelongsOnCharacterBoard } from "./projectBoardMembership";
import type { LibrarySession } from "./sessions";

function baseRow(overrides: Partial<LibrarySession> = {}): LibrarySession {
  return {
    id: "p1",
    charKey: "aishe",
    kind: "project-launch",
    stage: "draft",
    subject: {
      rollId: "",
      color: "Pink",
      rollType: "project",
      playerLabel: "Aishe",
      margin: 0,
    },
    status: "open",
    finalTotal: null,
    join: { role: "storyteller", token: "st" },
    draft: emptyProjectDraft("Draft", "aishe"),
    ...overrides,
  };
}

describe("projectBelongsOnCharacterBoard", () => {
  it("includes every owned project phase for that character", () => {
    for (const stage of [
      "draft",
      "returned",
      "submitted",
      "for-review",
      "ready",
      "outcome",
      "stake",
      "ongoing",
      "complications",
      "abandoned",
    ] as const) {
      const row = baseRow({
        stage,
        status: stage === "abandoned" ? "abandoned" : "open",
      });
      expect(projectBelongsOnCharacterBoard(row, "aishe")).toBe(true);
      expect(projectBelongsOnCharacterBoard(row, "rashid")).toBe(false);
    }
  });

  it("includes finished owned projects (complete)", () => {
    const row = baseRow({ stage: "ongoing", status: "finished" });
    expect(projectBelongsOnCharacterBoard(row, "aishe")).toBe(true);
  });

  it("includes stake/ongoing projects this character contributes to", () => {
    const stake = baseRow({
      charKey: "blackCaesar",
      stage: "stake",
      draft: {
        ...emptyProjectDraft("Stake Multi", "blackCaesar"),
        pcContributors: ["blackCaesar", "aishe"],
      },
    });
    expect(projectBelongsOnCharacterBoard(stake, "aishe")).toBe(true);
    expect(projectBelongsOnCharacterBoard(stake, "rashid")).toBe(false);

    const unlocked = baseRow({
      charKey: "blackCaesar",
      stage: "ongoing",
      draft: {
        ...emptyProjectDraft("Crisis Target", "blackCaesar"),
        rushUnlocks: [{ player: "rashid", modifier: 0, source: "Crisis Management" }],
      },
    });
    expect(projectBelongsOnCharacterBoard(unlocked, "rashid")).toBe(true);

    const draftOther = baseRow({
      charKey: "blackCaesar",
      stage: "draft",
      draft: {
        ...emptyProjectDraft("Other Draft", "blackCaesar"),
        pcContributors: ["blackCaesar", "aishe"],
      },
    });
    expect(projectBelongsOnCharacterBoard(draftOther, "aishe")).toBe(false);
  });

  it("includes NPC projects visible to that character and hides HIDDEN", () => {
    const visible = baseRow({
      charKey: "npc",
      ownerKind: "npc",
      stage: "ongoing",
      visibilityByPc: {
        aishe: "VISIBLE",
        blackCaesar: "HIDDEN",
        fomorach: "HIDDEN",
        lordLucien: "HIDDEN",
        rashid: "PARTIAL",
      },
    });
    expect(projectBelongsOnCharacterBoard(visible, "aishe")).toBe(true);
    expect(projectBelongsOnCharacterBoard(visible, "rashid")).toBe(true);
    expect(projectBelongsOnCharacterBoard(visible, "blackCaesar")).toBe(false);
  });
});
