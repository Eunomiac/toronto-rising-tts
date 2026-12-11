import { describe, expect, it } from "vitest";
import { resolveBroadcastSession, sessionName } from "./broadcastText";

describe("resolveBroadcastSession", () => {
  it("names Session +2 and Session +1 from the current session number", () => {
    expect(sessionName(4)).toBe("Session Four");
    expect(
      resolveBroadcastSession(
        "Status drops until the end of the Session after next.",
        2,
      ),
    ).toBe("Status drops until the end of Session Four.");
    expect(
      resolveBroadcastSession(
        "Linked until the end of the next Session.",
        3,
      ),
    ).toBe("Linked until the end of Session Four.");
  });

  it("leaves relative wording when the session number is unknown", () => {
    expect(
      resolveBroadcastSession("until the end of the Session after next."),
    ).toBe("until the end of the Session after next.");
  });
});
