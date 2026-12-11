/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { emptyProjectDraft } from "../worker/sessions";
import { sessionEditorPayload, validateProjectJson } from "./StorytellerDataEditor";
import type { LibrarySession } from "./sessions";

const baseline: LibrarySession = {
  id: "p1",
  charKey: "aishe",
  kind: "project-launch",
  stage: "stake",
  subject: {
    rollId: "",
    color: "",
    rollType: "project-launch",
    playerLabel: "Aishe",
    margin: 1,
  },
  draft: {
    ...emptyProjectDraft("Watch", "aishe"),
    startDate: { year: 2026, month: 1, day: 1 },
    incrementUnit: "weeks",
    incrementNum: 2,
  },
  status: "open",
  finalTotal: 1,
  join: { role: "storyteller", token: "st" },
};

describe("validateProjectJson", () => {
  it("marks identical text as base", () => {
    const text = JSON.stringify(sessionEditorPayload(baseline), null, 2);
    expect(validateProjectJson(text, baseline).tint).toBe("base");
  });

  it("marks invalid JSON red", () => {
    expect(validateProjectJson("{nope", baseline).tint).toBe("red");
  });

  it("marks ready edits green", () => {
    const payload = structuredClone(sessionEditorPayload(baseline));
    (payload.draft as { title: string }).title = "Renamed";
    const text = JSON.stringify(payload, null, 2);
    expect(validateProjectJson(text, baseline).tint).toBe("green");
  });
});
