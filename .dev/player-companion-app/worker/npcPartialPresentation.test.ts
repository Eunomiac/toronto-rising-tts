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
  resolvePartialEndDateText,
  seedNpcPartialFromDraft,
} from "./npcPartialPresentation";

describe("npcPartialPresentation", () => {
  it("coerces blankable numeric launch fields and pin-36 identity fields", () => {
    const coerced = coerceNpcPartialPresentation({
      title: "Cover Story",
      ownerLabel: "",
      goal: "Hidden goal",
      rewards: "",
      contributors: ["A Friend", ""],
      startDateText: "Soon",
      endDateText: "",
      projectDieText: "Almost at Zero",
      incrementUnitText: "months",
      incrementNum: 2,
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
    expect(coerced?.title).toBe("Cover Story");
    expect(coerced?.ownerLabel).toBe("");
    expect(coerced?.contributors).toEqual(["A Friend"]);
    expect(coerced?.incrementUnitText).toBe("months");
    expect(coerced?.incrementNum).toBe(2);
    expect(coerced?.startDateText).toBe("Soon");
    expect(coerced?.scope).toBeNull();
    expect(coerced?.difficulty).toBe(3);
    expect(coerced?.launchModifier).toBeNull();
    expect(coerced?.stakeRows[0]?.qty).toBeNull();
  });

  it("builds player UI that hides blank duration dash, Project Die, owner, rewards, and stake", () => {
    const presentation = {
      ...emptyNpcPartialPresentation(),
      title: "Mask",
      ownerLabel: "",
      goal: "",
      rewards: "",
      contributors: [],
      startDateText: "Soon",
      endDateText: "",
      projectDieText: "",
      resultText: "Win-ish",
      marginText: "",
      requiredText: "3",
      committedText: "",
    };
    const ui = buildNpcPartialPlayerUi(presentation, emptyProjectDraft("T", null), "aishe");
    expect(ui?.hideOwner).toBe(true);
    expect(ui?.hideRewards).toBe(true);
    expect(ui?.hideContributors).toBe(true);
    expect(ui?.hideDateDash).toBe(true);
    expect(ui?.hideProjectDie).toBe(true);
    expect(ui?.marginText).toBeNull();
    expect(ui?.requiredText).toBe("3");
    expect(ui?.committedText).toBeNull();
    expect(ui?.hideStakeHeader).toBe(false);
  });

  it("hides Rewards, Stake, and Contributors headers when Partial sections are empty (pin 37)", () => {
    const presentation = {
      ...emptyNpcPartialPresentation(),
      title: "Mask",
      rewards: "",
      contributors: [],
      requiredText: "",
      committedText: "",
      stakeRows: [],
    };
    const ui = buildNpcPartialPlayerUi(presentation, emptyProjectDraft("T", null), "aishe");
    expect(ui?.hideRewards).toBe(true);
    expect(ui?.hideStakeHeader).toBe(true);
    expect(ui?.hideContributors).toBe(true);
  });

  it("shows the Rewards heading to players only when the ST toggle is on (default off)", () => {
    const base = { ...emptyNpcPartialPresentation(), title: "Mask", rewards: "A boon" };
    const draft = emptyProjectDraft("T", null);
    expect(coerceNpcPartialPresentation({ rewards: "A boon" })?.showRewardsHeader).toBe(false);
    expect(buildNpcPartialPlayerUi(base, draft, "aishe")?.showRewardsHeader).toBe(false);
    const on = coerceNpcPartialPresentation({ ...base, showRewardsHeader: true });
    expect(buildNpcPartialPlayerUi(on, draft, "aishe")?.showRewardsHeader).toBe(true);
  });

  it("derives end date only when unit, num, and ISO start are all valid", () => {
    const draft = {
      ...emptyProjectDraft("T", null),
      projectDie: 1,
    };
    const presentation = {
      ...emptyNpcPartialPresentation(),
      startDateText: "2026-09-22",
      endDateText: "Soon",
      incrementUnitText: "months",
      incrementNum: 2,
      projectDieText: "1",
    };
    // One block of two months from Sept 22 → Nov 22.
    expect(resolvePartialEndDateText(presentation, draft)).toBe("Nov. 22, 2026");
    expect(resolvePartialEndDateText({
      ...presentation,
      startDateText: "Soon",
    }, draft)).toBe("Soon");
  });

  it("seeds from the real draft once, then keeps authored Partial overrides", () => {
    const draft = {
      ...emptyProjectDraft("Seed", null),
      launchSkill: "etiquette",
      launchModifier: 1,
      difficulty: 4,
      startDate: { year: 2026, month: 9, day: 22 },
      rewards: "A Favor",
      otherContributors: ["Mylène"],
    };
    const first = seedNpcPartialFromDraft(draft, {
      endLabel: "Nov. 6, 2026",
      resultLabel: "Win",
      margin: 2,
      required: 3,
      committed: 1,
      ownerLabel: "Prince",
    });
    expect(first.launchSkill).toBe("etiquette");
    expect(first.endDateText).toBe("Nov. 6, 2026");
    expect(first.title).toBe("Seed");
    expect(first.ownerLabel).toBe("Prince");
    expect(first.rewards).toBe("A Favor");
    expect(first.contributors).toContain("Mylène");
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

  it("applies Partial presentation into a redacted draft without writing real truth back", () => {
    const draft = {
      ...emptyProjectDraft("P", null),
      title: "Real Title",
      goal: "Real Goal",
      rewards: "Real Rewards",
      launchSkill: "politics",
      difficulty: 5,
      scope: 3,
      otherContributors: ["Secret Ally"],
    };
    const presentation = {
      ...emptyNpcPartialPresentation(),
      title: "Cover",
      ownerLabel: "A Face",
      goal: "Public Goal",
      rewards: "",
      contributors: ["Public Friend"],
      launchSkill: "Whispers",
      difficulty: null,
      scope: 2,
      specialty: true,
      resultText: "Mysterious Win",
      stakeRows: [{ source: "npc", name: "Ally", focus: "", qty: null, customLabel: "Someone" }],
    };
    const next = draftFromNpcPartialPresentation(draft, presentation, "rashid");
    expect(next.title).toBe("Cover");
    expect(next.goal).toBe("Public Goal");
    expect(next.rewards).toBe("");
    expect(next.otherContributors).toEqual(["Public Friend"]);
    expect(next.launchSkill).toBe("Whispers");
    expect(next.difficulty).toBeNull();
    expect(next.scope).toBe(2);
    expect(next.specialty).toBe(true);
    expect(next.stakeRows[0]?.qty).toBe(0);
    expect(next.stakeRows[0]?.customLabel).toBe("Someone");
    // Real session draft is not mutated.
    expect(draft.title).toBe("Real Title");
    expect(draft.otherContributors).toEqual(["Secret Ally"]);
  });
});
