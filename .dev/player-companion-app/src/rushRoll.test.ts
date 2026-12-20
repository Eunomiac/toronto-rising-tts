import { describe, expect, it } from "vitest";
import { emptyProjectDraft } from "../worker/sessions";
import {
  applyRushSuccess,
  canRushProject,
  countGoalSuccesses,
  resolveRushKind,
  rollGoalDice,
  rollProjectDie,
  applyRushDieBonus,
  rushButtonLabel,
  rushDieBonus,
  rushPoolSize,
} from "./rushRoll";

describe("Rush contest math", () => {
  it("counts Goal 10s as one success and ignores critical pairs", () => {
    expect(countGoalSuccesses([
      { value: 10, face: "crit" },
      { value: 10, face: "crit" },
      { value: 6, face: "success" },
      { value: 3, face: "blank" },
    ])).toEqual({ successes: 3, tens: 2 });
  });

  it("lets the Project Die count critical pairs", () => {
    const rolled = rollProjectDie(2, () => 0.99);
    expect(rolled.successes).toBeGreaterThanOrEqual(4);
    expect(rolled.pairedCrit.every(Boolean)).toBe(true);
  });

  it("adds a Crisis Management modifier to the Launch pool", () => {
    expect(rushPoolSize(5, 0)).toBe(5);
    expect(rushPoolSize(5, 2)).toBe(7);
    expect(rushPoolSize(1, -4)).toBe(0);
  });

  it("classifies tie, failure, advance, and completion", () => {
    expect(resolveRushKind(0, false, 3)).toBe("tie");
    expect(resolveRushKind(-2, true, 3)).toBe("failCritical");
    expect(resolveRushKind(-2, false, 3)).toBe("failWin");
    expect(resolveRushKind(2, false, 1)).toBe("advance");
    expect(resolveRushKind(2, false, 0)).toBe("complete");
  });

  it("lowers the Project Die only far enough to reach zero and writes today's end date", () => {
    const draft = {
      ...emptyProjectDraft("Haven", "aishe"),
      startDate: { year: 2026, month: 11, day: 1 },
      incrementUnit: "weeks" as const,
      incrementNum: 1,
      projectDie: 3,
      projectDieModifier: -1,
    };
    const presentDay = { year: 2026, month: 11, day: 1 };
    const advanced = applyRushSuccess(draft, 1, presentDay);
    expect(advanced.completed).toBe(false);
    expect(advanced.newDie).toBe(advanced.originalDie - 1);
    const finished = applyRushSuccess(draft, 9, presentDay);
    expect(finished.completed).toBe(true);
    expect(finished.newDie).toBe(0);
    expect(finished.draft.endDateOverride).toEqual(presentDay);
  });

  it("lets the owner Rush, and a Crisis Management rusher only when unlocked", () => {
    const draft = emptyProjectDraft("Haven", "aishe");
    expect(canRushProject(draft, "aishe", "aishe")).toBe(true);
    expect(canRushProject(draft, "aishe", "rashid")).toBe(false);
    expect(canRushProject({
      ...draft,
      rushUnlocks: [{ player: "rashid", modifier: 0, source: "Crisis Management" }],
    }, "aishe", "rashid")).toBe(true);
  });

  it("adds stored automatic successes to the Project Die and labels the Rush button", () => {
    const rolled = rollProjectDie(1, () => 0.1);
    expect(applyRushDieBonus(rolled, 2).successes).toBe(rolled.successes + 2);
    expect(rushDieBonus({ rushDieBonus: 3 })).toBe(3);
    expect(rushButtonLabel(0)).toBe("Rush");
    expect(rushButtonLabel(2)).toBe("Rush +2");
  });

  it("rolls a Goal pool without marking paired criticals", () => {
    const rolled = rollGoalDice(2, () => 0.99);
    expect(rolled.pairedCrit).toEqual([false, false]);
    expect(rolled.successes).toBe(2);
  });
});
