import { describe, expect, it } from "vitest";
import { buildChronicleSnapshot, eligibleDomainClaims } from "./chronicleSnapshot.js";

describe("buildChronicleSnapshot", () => {
  it("publishes the current session and projects active Domain Control Conditions without changing base claims", () => {
    const domainControl = [
      { district: "Parkdale", tier: "minor", isSuspended: false },
      { district: "PATH", tier: "full", isSuspended: false },
    ];
    const personalCards = [
      { title: "Prolonged Absence", domainControl: { district: "Parkdale" } },
      { title: "Prolonged Absence", domainControl: { district: "PATH" } },
    ];
    const build = (cards: typeof personalCards | { domainControl: { all: true } }[]) => buildChronicleSnapshot({
      sessionCode: "tts-tr", source: "live", worldSessionNum: 5, projects: {},
      pcs: { sessionNum: 4, seats: [{ charKey: "aishe", domainControl, personalCards: cards }] },
      compulsions: {},
    });
    const affected = build(personalCards);
    expect(affected.sessionNum).toBe(5);
    expect(affected.pcs.aishe?.domainControl).toEqual([
      { district: "Parkdale", tier: "minor", isSuspended: true },
      { district: "PATH", tier: "major", isSuspended: false },
    ]);
    expect(eligibleDomainClaims(build([{ domainControl: { all: true } }]).pcs.aishe?.domainControl)).toEqual([]);
    expect(build([]).pcs.aishe?.domainControl).toEqual(domainControl);
  });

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
    // Projects-snapshot advantage remains when the seat has no sheet Backgrounds/Merits.
    expect(snapshot.advantages.aishe).toEqual([
      { name: "Status", focus: "", label: "Status", free: 2, category: "backgrounds" },
    ]);
  });

  it("derives advantages from PCS sheet stats when projects.advantages is empty", () => {
    const snapshot = buildChronicleSnapshot({
      sessionCode: "tts-tr",
      source: "live",
      projects: { ok: true, advantages: {}, sources: [], projects: [], increments: [] },
      pcs: {
        seats: [{
          charKey: "lordLucien",
          clan: "Ventrue",
          convictions: [],
          playerData: {
            stats: {
              backgrounds: [
                {
                  name: "Status",
                  focus: "Camarilla",
                  base: 3,
                  temp: 1,
                  disabled: 1,
                  blank: false,
                  sheetDisplay: false,
                },
                { name: "", focus: "", base: 0, blank: true },
              ],
              merits: [
                { name: "Luck of the Devil", focus: "", base: 4, temp: 0, disabled: 0 },
              ],
            },
          },
        }],
        coterieData: {
          coterieBackgrounds: [
            { name: "Allies", focus: "Court", base: 2, temp: 0, disabled: 0 },
          ],
          chasse: { base: 3, temp: 0, disabled: 1 },
        },
      },
      compulsions: {},
    });

    expect(snapshot.advantages.lordLucien).toEqual([
      {
        name: "Status",
        focus: "Camarilla",
        label: "Status (Camarilla)",
        free: 3,
        category: "backgrounds",
      },
      {
        name: "Luck of the Devil",
        focus: "",
        label: "Luck of the Devil",
        free: 4,
        category: "merits",
      },
    ]);
    expect(snapshot.advantages.coterie).toEqual(expect.arrayContaining([
      {
        name: "Allies",
        focus: "Court",
        label: "Allies (Court)",
        free: 2,
        category: "backgrounds",
      },
      { name: "Chasse", focus: "", label: "Chasse", free: 2, category: "backgrounds" },
    ]));
    expect(snapshot.sources.map((row) => row.key)).toEqual([
      "fomorach",
      "rashid",
      "lordLucien",
      "aishe",
      "blackCaesar",
      "coterie",
    ]);
  });

  it("prefers PCS sheet free over projects.advantages when both are present", () => {
    const snapshot = buildChronicleSnapshot({
      sessionCode: "tts-tr",
      source: "live",
      projects: {
        advantages: {
          aishe: [{ name: "Status", focus: "Camarilla", label: "Status (Camarilla)", free: 9 }],
        },
      },
      pcs: {
        seats: [{
          charKey: "aishe",
          clan: "Ravnos",
          convictions: [],
          playerData: {
            stats: {
              backgrounds: [
                { name: "Status", focus: "Camarilla", base: 2, temp: 0, disabled: 0 },
              ],
            },
          },
        }],
      },
      compulsions: {},
    });

    expect(snapshot.advantages.aishe).toEqual([
      {
        name: "Status",
        focus: "Camarilla",
        label: "Status (Camarilla)",
        free: 2,
        category: "backgrounds",
      },
    ]);
  });
});
