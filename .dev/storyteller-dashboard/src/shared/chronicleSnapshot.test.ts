import { describe, expect, it } from "vitest";
import { buildChronicleSnapshot, eligibleDomainClaims } from "./chronicleSnapshot.js";

describe("buildChronicleSnapshot", () => {
  it("builds from projects + pcs fixtures and marks suspended domain claims", () => {
    const snapshot = buildChronicleSnapshot({
      sessionCode: "tts-tr",
      source: "offline",
      updatedAt: "2026-11-30T00:00:00.000Z",
      projects: {
        ok: true,
        presentDay: { year: 2026, month: 11, day: 30 },
        sources: [{ key: "aishe", label: "Aishe", color: "Pink" }, { key: "coterie", label: "Coterie" }],
        advantages: {
          aishe: [{ name: "Status", focus: "", label: "Status", free: 2 }],
        },
        projects: [{
          id: "p1",
          owner: "aishe",
          goal: "Secure the haven",
          phase: "setup",
          scope: 3,
          increment: "week",
          stakeRows: [],
          derived: { die: 5, endDate: null },
        }],
      },
      pcs: {
        ok: true,
        seats: [{
          charKey: "aishe",
          clan: "Ravnos",
          convictions: ["Protect the pack"],
          skills: { awareness: { base: 2, temp: 1 } },
          personalCards: [
            { id: "b1", title: "Beast", displayType: "theBeast" },
            { id: "x", title: "Other", displayType: "other" },
          ],
          relationships: [
            { key: "enzo", entry: { headerLeft: "Enzo", pcLinks: { aishe: "touchstone" } } },
          ],
          playerData: {
            stats: {
              disciplines: {
                animalism: {
                  base: 2,
                  powers: [{ name: "Bond Famulus", level: 1 }],
                  rituals: [],
                  ceremonies: [],
                },
              },
            },
            domainControl: [{ district: "PATH", tier: "minor", isSuspended: true }],
          },
        }],
        coterieData: {
          domainControl: [
            { district: "BayStFinancial", tier: "full", isSuspended: false },
            { district: "Waterfront", tier: "major", isSuspended: true },
          ],
        },
        chronicleTenets: {
          torontoMustRise: { title: "Toronto Must Rise", description: "Restore the city." },
        },
      },
      compulsions: { cards: {}, names: { deceit: "Deceit" }, clans: { ravnos: "Deceit" } },
    });

    expect(snapshot.schemaVersion).toBe(1);
    expect(snapshot.presentDay).toEqual({ year: 2026, month: 11, day: 30 });
    expect(snapshot.pcs.aishe?.skills.awareness).toBe(3);
    expect(snapshot.pcs.aishe?.beastDebilitation).toEqual([
      { id: "b1", title: "Beast", displayType: "theBeast" },
    ]);
    expect(snapshot.pcs.aishe?.touchstones).toEqual([{ key: "enzo", name: "Enzo" }]);
    expect(snapshot.pcs.aishe?.domainControl[0]?.isSuspended).toBe(true);
    expect(eligibleDomainClaims(snapshot.coterie.domainControl).map((c) => c.district)).toEqual([
      "BayStFinancial",
    ]);
    expect(snapshot.chronicleTenets.torontoMustRise?.title).toBe("Toronto Must Rise");
    expect(snapshot.projects[0]?.die).toBe(5);
  });
});
