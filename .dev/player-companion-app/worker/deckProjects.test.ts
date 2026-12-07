/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { deckProjectsForRoom, projectSnap } from "./deckProjects";
import { emptyProjectDraft, type SessionRecord } from "./sessions";

function project(id: string, stage: SessionRecord["stage"], title: string): SessionRecord {
  return {
    id,
    charKey: "rashid",
    kind: "project-launch",
    stage,
    subject: { rollId: id, color: "Red", rollType: "project-launch", playerLabel: "Rashid", margin: -2 },
    draft: { ...emptyProjectDraft(title, "rashid"), projectDie: 8, scope: 3 },
    playerToken: "p",
    observerToken: "o",
    stToken: "s",
    status: "open",
    finalTotal: null,
    createdAt: 0,
  };
}

describe("deck project list", () => {
  it("marks the launch session as the current project before that session is Ongoing", () => {
    const complications = project("comp", "complications", "Complications");
    const ongoing = project("live", "ongoing", "Ongoing");
    const snaps = deckProjectsForRoom([complications, ongoing], { sessionId: "comp", rollType: "launch" });
    expect(snaps.map((row) => [row.id, row.current])).toEqual([["comp", true], ["live", false]]);
    expect(snaps[0]).toMatchObject({ title: "Complications", ownerKey: "rashid" });
  });

  it("keeps the supplied current project when the registry list does not have it yet", () => {
    const snaps = deckProjectsForRoom([], {
      sessionId: "comp",
      rollType: "launch",
      current: projectSnap(project("comp", "complications", "Complications"), true),
    });
    expect(snaps).toMatchObject([{ id: "comp", title: "Complications", current: true }]);
  });

  it("does not treat a complications project as current for a different roll", () => {
    const snaps = deckProjectsForRoom([project("comp", "complications", "Complications")], {
      sessionId: "comp",
      rollType: "goal",
    });
    expect(snaps).toEqual([]);
  });
});
