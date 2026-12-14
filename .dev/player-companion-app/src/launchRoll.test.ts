import { describe, expect, it } from "vitest";
import {
  buildLaunchPoolSize,
  countLaunchSuccesses,
  domainControlLaunchModifier,
  effectiveLaunchModifier,
  faceForValue,
  formatLaunchPoolSummary,
  formatLaunchResultHeadline,
  markPairedCriticalDice,
  performLaunchRoll,
  projectLaunchPool,
  rollLaunchDice,
  scoreLaunchRoll,
  type LaunchDieResult,
} from "./launchRoll";
import { emptyProjectDraft, type LibrarySession } from "./sessions";
import { mapAdvantagesWithLibraryFree } from "./projectAdvantageSelect";
import type { OpenProjectStakeSession } from "../worker/sessions";

function die(value: number): LaunchDieResult {
  return { value, face: faceForValue(value) };
}

describe("buildLaunchPoolSize", () => {
  it("sums skill, specialty, advantage, and modifier", () => {
    expect(
      buildLaunchPoolSize({
        skillDots: 3,
        specialty: true,
        advantageDots: 2,
        launchModifier: 1,
      }),
    ).toBe(7);
  });

  it("clamps at zero when the modifier shrinks the pool", () => {
    expect(
      buildLaunchPoolSize({
        skillDots: 1,
        specialty: false,
        advantageDots: 0,
        launchModifier: -5,
      }),
    ).toBe(0);
  });
});

describe("formatLaunchPoolSummary", () => {
  it("matches the Ready Launch readout shape", () => {
    expect(
      formatLaunchPoolSummary({
        skillName: "Etiquette",
        skillDots: 2,
        specialty: true,
        advLabel: "Influence: Muslim Community",
        advDots: 3,
        launchModifier: 4,
        difficulty: 6,
      }),
    ).toBe("Etiquette (2+) + Influence: Muslim Community (3) + 4 vs Difficulty 6");
  });
});

describe("faceForValue", () => {
  it("maps blank / success / crit bands", () => {
    expect(faceForValue(1)).toBe("blank");
    expect(faceForValue(5)).toBe("blank");
    expect(faceForValue(6)).toBe("success");
    expect(faceForValue(9)).toBe("success");
    expect(faceForValue(10)).toBe("crit");
  });
});

describe("countLaunchSuccesses", () => {
  it("counts 6–9 as one success each", () => {
    expect(countLaunchSuccesses([die(6), die(9), die(3)]).successes).toBe(2);
  });

  it("treats a pair of 10s as four successes", () => {
    expect(countLaunchSuccesses([die(10), die(10)]).successes).toBe(4);
    expect(countLaunchSuccesses([die(10), die(10)]).hasCriticalPair).toBe(true);
  });

  it("adds leftover tens after pairs", () => {
    expect(countLaunchSuccesses([die(10), die(10), die(10)]).successes).toBe(5);
  });
});

describe("markPairedCriticalDice", () => {
  it("marks only complete pairs", () => {
    expect(markPairedCriticalDice([die(10), die(6), die(10), die(10)])).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });
});

describe("scoreLaunchRoll", () => {
  it("labels Failure when margin is negative even with a pair of 10s", () => {
    const outcome = scoreLaunchRoll([die(10), die(10)], 6);
    expect(outcome.successes).toBe(4);
    expect(outcome.margin).toBe(-2);
    expect(outcome.hasCriticalPair).toBe(true);
    expect(outcome.label).toBe("Failure");
    expect(formatLaunchResultHeadline(outcome)).toBe("FAILURE (−2)");
  });

  it("labels Critical Win when a pair of 10s meets or beats difficulty", () => {
    const outcome = scoreLaunchRoll([die(10), die(10)], 3);
    expect(outcome.successes).toBe(4);
    expect(outcome.margin).toBe(1);
    expect(outcome.label).toBe("Critical Win");
    expect(formatLaunchResultHeadline(outcome)).toBe("CRITICAL WIN +1");
  });

  it("labels Win when margin is non-negative without a critical pair", () => {
    const outcome = scoreLaunchRoll([die(8), die(7), die(6)], 2);
    expect(outcome.label).toBe("Win");
    expect(formatLaunchResultHeadline(outcome)).toBe("WIN +1");
  });

  it("labels Failure when margin is negative without a critical pair", () => {
    const outcome = scoreLaunchRoll([die(8), die(2)], 3);
    expect(outcome.label).toBe("Failure");
    expect(formatLaunchResultHeadline(outcome)).toBe("FAILURE (−2)");
  });

  it("labels Total Failure when there are no successes", () => {
    const outcome = scoreLaunchRoll([die(1), die(2), die(5)], 3);
    expect(outcome.label).toBe("Total Failure");
    expect(formatLaunchResultHeadline(outcome)).toBe("TOTAL FAILURE");
  });
});

describe("domainControlLaunchModifier", () => {
  it("adds +2 for Politics or Etiquette and nothing else", () => {
    expect(domainControlLaunchModifier("Politics")).toBe(2);
    expect(domainControlLaunchModifier("etiquette")).toBe(2);
    expect(domainControlLaunchModifier("Investigation")).toBe(0);
    expect(domainControlLaunchModifier("")).toBe(0);
  });

  it("stacks Domain Control on top of the ST launchModifier without mutating draft storage", () => {
    expect(effectiveLaunchModifier({ launchSkill: "Politics", launchModifier: 1 })).toBe(3);
    expect(effectiveLaunchModifier({ launchSkill: "Streetwise", launchModifier: 1 })).toBe(1);
  });

  it("folds Domain Control into projectLaunchPool", () => {
    const snapshot = {
      pcs: { aishe: { skills: { politics: 2, investigation: 3 } } },
      advantages: { aishe: [] },
    };
    const politics = projectLaunchPool(
      { ...emptyProjectDraft("P", "aishe"), launchSkill: "politics", launchModifier: 0 },
      "aishe",
      snapshot,
    );
    const investigation = projectLaunchPool(
      { ...emptyProjectDraft("I", "aishe"), launchSkill: "investigation", launchModifier: 0 },
      "aishe",
      snapshot,
    );
    expect(politics.launchModifier).toBe(2);
    expect(buildLaunchPoolSize({ ...politics, advantageDots: politics.advDots })).toBe(4);
    expect(investigation.launchModifier).toBe(0);
  });
});

describe("projectLaunchPool library stake reservation", () => {
  it("reduces Advantage dots from other open Companion projects without a sheet sync", () => {
    const snapshot = {
      pcs: { aishe: { skills: { investigation: 3 } } },
      advantages: {
        aishe: [{ name: "Resources", focus: "", label: "Resources", free: 4 }],
      },
    };
    const sessions: OpenProjectStakeSession[] = [
      {
        id: "project-a",
        kind: "project-launch",
        status: "open",
        charKey: "aishe",
        draft: {
          ...emptyProjectDraft("A", "aishe"),
          stakeRows: [{ source: "aishe", name: "Resources", focus: "", qty: 2 }],
        },
      },
      {
        id: "project-b",
        kind: "project-launch",
        status: "open",
        charKey: "aishe",
        draft: {
          ...emptyProjectDraft("B", "aishe"),
          launchSkill: "investigation",
          launchAdvantage: "Resources",
          specialty: false,
          launchModifier: 0,
        },
      },
    ];
    const librarySessions = sessions as unknown as LibrarySession[];
    const pool = projectLaunchPool(sessions[1]!.draft!, "aishe", snapshot, {
      sessions,
      excludeSessionId: "project-b",
    });
    expect(pool.skillDots).toBe(3);
    expect(pool.advDots).toBe(2);
    expect(mapAdvantagesWithLibraryFree(snapshot.advantages.aishe, {
      librarySessions,
      stakerKey: "aishe",
      coterie: false,
      excludeSessionId: "project-b",
    })[0]?.free).toBe(2);
  });
});

describe("performLaunchRoll", () => {
  it("rolls a deterministic pool from a seeded random", () => {
    const values = [0.05, 0.55, 0.95]; // → 1, 6, 10
    let i = 0;
    const random = () => values[i++] ?? 0;
    const outcome = performLaunchRoll(
      {
        skillDots: 2,
        specialty: true,
        advantageDots: 0,
        launchModifier: 0,
        difficulty: 2,
      },
      random,
    );
    expect(outcome.poolSize).toBe(3);
    expect(outcome.dice.map((d) => d.value)).toEqual([1, 6, 10]);
    expect(outcome.successes).toBe(2);
    expect(outcome.margin).toBe(0);
    expect(outcome.label).toBe("Win");
  });

  it("returns an empty outcome for a zero pool", () => {
    expect(rollLaunchDice(0)).toEqual([]);
    const outcome = scoreLaunchRoll([], 3);
    expect(outcome.poolSize).toBe(0);
    expect(outcome.successes).toBe(0);
    expect(outcome.margin).toBe(-3);
    expect(outcome.label).toBe("Total Failure");
  });
});
