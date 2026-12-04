/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import {
  approveComplete,
  compareProjectDates,
  endDateFrom,
  isProjectDue,
  requiredStake,
  stakeNeedsAttention,
  stakeRequirementsMet,
} from "./sessions";
import {
  buildDebugProjectFixtures,
  configuredDraft,
  DEBUG_COMPLICATIONS_TITLE,
  DEBUG_PRESENT_DAY,
  outcomeCrit,
  outcomeWin,
  replaceProjectSessions,
} from "./projectDebugFixtures";

function tokens() {
  let n = 0;
  return {
    stToken: "st-debug",
    nextId: () => `id${++n}`,
    nextPlayerToken: () => `p${n}`,
    nextObserverToken: () => `o${n}`,
    now: 1_700_000_000_000,
  };
}

describe("project debug fixtures", () => {
  it("covers distinct live stages with unique titles", () => {
    const fixtures = buildDebugProjectFixtures(tokens());
    const titles = fixtures.map((row) => row.draft?.title);
    expect(new Set(titles).size).toBe(titles.length);
    expect(fixtures.every((row) => row.stToken === "st-debug")).toBe(true);
    expect(fixtures.every((row) => row.kind === "project-launch")).toBe(true);

    const byTitle = Object.fromEntries(
      fixtures.map((row) => [row.draft?.title ?? "", row]),
    );
    expect(byTitle["Empty Draft"]?.stage).toBe("draft");
    expect(byTitle["Submitted OK"] && approveComplete(byTitle["Submitted OK"].draft!)).toBe(true);
    expect(byTitle["Submitted OK"]?.draft?.launchAdvantage).toBe("Status|Camarilla");
    expect(byTitle["For Review"]?.charKey).toBe("blackCaesar");
    expect(byTitle["For Review"]?.draft?.launchAdvantage).toBe("Influence|Docks");
    expect(byTitle["Submitted Bare"] && approveComplete(byTitle["Submitted Bare"].draft!)).toBe(false);
    expect(byTitle["Ready +2"]?.draft?.retryDifficultyBonus).toBe(2);
    expect(byTitle["Outcome Win"]?.draft?.launchOutcome?.label).toBe("Win");
    expect(byTitle["Outcome Crit"]?.draft?.launchOutcome?.label).toBe("Critical Win");
    expect(byTitle["Complete"]?.status).toBe("finished");
    expect(byTitle["Abandoned"]?.status).toBe("abandoned");
    expect(byTitle["Backdated"]?.stage).toBe("ongoing");
    expect(byTitle["Zero Duration"]?.stage).toBe("ongoing");
    expect(byTitle["Zero Duration"]?.draft?.projectDie).toBe(0);
    expect(byTitle["Zero Duration"]?.draft?.startDate).toEqual(DEBUG_PRESENT_DAY);
    expect(byTitle[DEBUG_COMPLICATIONS_TITLE]?.stage).toBe("complications");
    expect(byTitle[DEBUG_COMPLICATIONS_TITLE]?.deckRoomId).toBeUndefined();
    // Watch / deckHref authorize with session.stToken — must stay the shared library token
    // (seed wires GameRoom with the same stToken; do not invent a divergent room ST token).
    expect(byTitle[DEBUG_COMPLICATIONS_TITLE]?.stToken).toBe("st-debug");
  });

  it("never starts a debug project after the chronicle present day", () => {
    const fixtures = buildDebugProjectFixtures(tokens());
    for (const row of fixtures) {
      const start = row.draft?.startDate;
      if (!start) continue;
      expect(
        compareProjectDates(start, DEBUG_PRESENT_DAY),
        `${row.draft?.title} start ${JSON.stringify(start)}`,
      ).toBeLessThanOrEqual(0);
    }
  });

  it("keeps configured end dates in the future except Backdated and Zero Duration", () => {
    const fixtures = buildDebugProjectFixtures(tokens());
    const pastOrToday = new Set(["Backdated", "Zero Duration"]);
    for (const row of fixtures) {
      const draft = row.draft;
      if (!draft?.startDate || !draft.incrementUnit) continue;
      const end = endDateFrom(draft);
      expect(end, row.draft?.title).not.toBeNull();
      const title = draft.title;
      if (pastOrToday.has(title)) {
        expect(isProjectDue(draft, DEBUG_PRESENT_DAY), title).toBe(true);
      } else {
        expect(compareProjectDates(DEBUG_PRESENT_DAY, end!), title).toBeLessThan(0);
      }
    }
    const zero = fixtures.find((row) => row.draft?.title === "Zero Duration")!;
    expect(endDateFrom(zero.draft!)).toEqual(DEBUG_PRESENT_DAY);
    const backdated = fixtures.find((row) => row.draft?.title === "Backdated")!;
    expect(compareProjectDates(endDateFrom(backdated.draft!)!, DEBUG_PRESENT_DAY)).toBeLessThan(0);
  });

  it("matches stake helpers for Solo vs Met", () => {
    const fixtures = buildDebugProjectFixtures(tokens());
    const solo = fixtures.find((row) => row.draft?.title === "Stake Solo")!;
    const met = fixtures.find((row) => row.draft?.title === "Stake Met")!;
    expect(stakeRequirementsMet(solo.draft!, solo.finalTotal ?? 0)).toBe(false);
    expect(stakeNeedsAttention(solo, "aishe")).toBe(true);
    expect(stakeRequirementsMet(met.draft!, met.finalTotal ?? 0)).toBe(true);
    expect(requiredStake(met.draft!, 1)).toBeLessThanOrEqual(4);
  });

  it("keeps table-rolls when replacing projects", () => {
    const tableRoll = {
      id: "t1",
      charKey: "aishe" as const,
      kind: "table-roll" as const,
      stage: "complications" as const,
      subject: {
        rollId: "r",
        color: "Pink",
        rollType: "table",
        playerLabel: "Aishe",
        margin: 0,
      },
      playerToken: "p",
      observerToken: "o",
      stToken: "s",
      status: "open" as const,
      finalTotal: null,
      createdAt: 1,
    };
    const projects = buildDebugProjectFixtures(tokens());
    const next = replaceProjectSessions([tableRoll, {
      ...tableRoll,
      id: "old-project",
      kind: "project-launch",
      stage: "draft",
      draft: configuredDraft("Old", "aishe", "gone"),
    }], projects);
    expect(next.some((row) => row.id === "t1")).toBe(true);
    expect(next.some((row) => row.id === "old-project")).toBe(false);
    expect(next.filter((row) => row.kind === "project-launch")).toHaveLength(projects.length);
  });

  it("builds valid launch outcomes for coerce paths", () => {
    expect(outcomeWin().margin).toBe(1);
    expect(outcomeCrit().hasCriticalPair).toBe(true);
  });
});
