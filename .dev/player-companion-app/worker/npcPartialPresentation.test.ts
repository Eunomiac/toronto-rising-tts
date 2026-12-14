/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { emptyProjectDraft } from "./sessions";
import {
  buildNpcPartialPlayerUi,
  coerceNpcPartialPresentation,
  draftFromNpcPartialPresentation,
  emptyNpcPartialPresentation,
  seedNpcPartialFromDraft,
} from "./npcPartialPresentation";

describe("npcPartialPresentation", () => {
  it("coerces blankable numeric launch fields", () => {
    const coerced = coerceNpcPartialPresentation({
      startDateText: "Soon",
      endDateText: "",
      projectDieText: "Almost at Zero",
      scope: "",
      difficulty: 3,
      launchSkill: "Politics",
      launchModifier: null,
      resultText: "Looking Good",
      marginText: "",
      requiredText: "2",
      committedText: "",
      stakeRows: [{ source: "npc", name: "Influence", focus: "", qty: null, customLabel: "City Hall" }],
    });
    expect(coerced?.startDateText).toBe("Soon");
    expect(coerced?.scope).toBeNull();
    expect(coerced?.difficulty).toBe(3);
    expect(coerced?.launchModifier).toBeNull();
    expect(coerced?.stakeRows[0]?.qty).toBeNull();
  });

  it("builds player UI that hides blank duration dash and Project Die", () => {
    const presentation = {
      ...emptyNpcPartialPresentation(),
      startDateText: "Soon",
      endDateText: "",
      projectDieText: "",
      resultText: "Win-ish",
      marginText: "",
      requiredText: "3",
      committedText: "",
    };
    const ui = buildNpcPartialPlayerUi(presentation, emptyProjectDraft("T", null), "aishe");
    expect(ui?.hideDateDash).toBe(true);
    expect(ui?.hideProjectDie).toBe(true);
    expect(ui?.marginText).toBeNull();
    expect(ui?.requiredText).toBe("3");
    expect(ui?.committedText).toBeNull();
  });

  it("seeds from the real draft once, then keeps authored Partial overrides", () => {
    const draft = {
      ...emptyProjectDraft("Seed", null),
      launchSkill: "etiquette",
      launchModifier: 1,
      difficulty: 4,
      startDate: { year: 2026, month: 9, day: 22 },
    };
    const first = seedNpcPartialFromDraft(draft, {
      endLabel: "Nov. 6, 2026",
      resultLabel: "Win",
      margin: 2,
      required: 3,
      committed: 1,
    });
    expect(first.launchSkill).toBe("etiquette");
    expect(first.endDateText).toBe("Nov. 6, 2026");
    const kept = seedNpcPartialFromDraft(draft, {
      endLabel: "ignored",
      resultLabel: "ignored",
      margin: 0,
      required: 0,
      committed: 0,
      existing: { ...first, endDateText: "Soon", requiredOverride: true, requiredText: "??" },
    });
    expect(kept.endDateText).toBe("Soon");
    expect(kept.requiredText).toBe("??");
  });

  it("applies Partial presentation into a redacted draft", () => {
    const draft = {
      ...emptyProjectDraft("P", null),
      launchSkill: "politics",
      difficulty: 5,
      scope: 3,
    };
    const presentation = {
      ...emptyNpcPartialPresentation(),
      launchSkill: "Whispers",
      difficulty: null,
      scope: 2,
      specialty: true,
      resultText: "Mysterious Win",
      stakeRows: [{ source: "npc", name: "Ally", focus: "", qty: null, customLabel: "Someone" }],
    };
    const next = draftFromNpcPartialPresentation(draft, presentation, "rashid");
    expect(next.launchSkill).toBe("Whispers");
    expect(next.difficulty).toBeNull();
    expect(next.scope).toBe(2);
    expect(next.specialty).toBe(true);
    expect(next.stakeRows[0]?.qty).toBe(0);
    expect(next.stakeRows[0]?.customLabel).toBe("Someone");
  });
});
