/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import {
  addSession,
  finishedSessions,
  finishSession,
  publicSessions,
  removeSession,
  type SessionRecord,
} from "./sessions";

function session(id: string, charKey: SessionRecord["charKey"], status: SessionRecord["status"] = "open"): SessionRecord {
  return {
    id,
    charKey,
    kind: "table-roll",
    stage: "complications",
    subject: {
      rollId: `roll-${id}`,
      color: "Red",
      rollType: "standard",
      playerLabel: charKey,
      margin: -1,
      result: "failure",
    },
    deckRoomId: id,
    playerToken: `player-${id}`,
    observerToken: `watch-${id}`,
    stToken: `st-${id}`,
    status,
    finalTotal: status === "finished" ? 3 : null,
    createdAt: 1,
  };
}

describe("session registry", () => {
  it("keeps a second game beside the first", () => {
    const list = addSession(addSession([], session("a", "aishe")), session("b", "aishe"));
    expect(list.map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("does not drop an idle open game", () => {
    const list = [session("a", "aishe")];
    expect(publicSessions(list, "aishe").map((row) => row.id)).toEqual(["a"]);
  });

  it("gives the owner the player token and everyone else the watcher token", () => {
    const rows = publicSessions([session("a", "aishe")], "rashid");
    expect(rows[0]?.join).toEqual({ role: "observer", token: "watch-a" });
    const own = publicSessions([session("a", "aishe")], "aishe");
    expect(own[0]?.join.role).toBe("player");
  });

  it("hides a finished game from watchers and keeps it for the owner until it is removed", () => {
    const list = finishSession([session("a", "aishe")], "a", 4);
    expect(publicSessions(list, "rashid")).toEqual([]);
    expect(publicSessions(list, "aishe")[0]?.status).toBe("finished");
    expect(finishedSessions(list)[0]?.finalTotal).toBe(4);
    expect(removeSession(list, "a")).toEqual([]);
  });

  it("lists every game for the Storyteller with the storyteller token", () => {
    const list = [
      session("a", "aishe"),
      finishSession([session("b", "rashid")], "b", 2)[0]!,
    ];
    const rows = publicSessions(list, "storyteller");
    expect(rows.map((row) => row.id)).toEqual(["a", "b"]);
    expect(rows.every((row) => row.join.role === "storyteller")).toBe(true);
    expect(rows[0]?.join.token).toBe("st-a");
  });
});
