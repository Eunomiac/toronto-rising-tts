import { afterEach, describe, expect, it, vi } from "vitest";
import { listOpenProjectLaunches } from "./projectLaunchOpen.js";

describe("listOpenProjectLaunches", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.COMPLICATIONS_API_URL;
    delete process.env.COMPLICATIONS_HOST_SECRET;
  });

  it("returns Submitted / For Review hubs and skips Ready / draft stages", async () => {
    process.env.COMPLICATIONS_API_URL = "http://companion.test";
    process.env.COMPLICATIONS_HOST_SECRET = "host-secret";
    const fetchMock = vi.fn(async () =>
      Response.json({
        sessions: [
          {
            id: "abc",
            charKey: "aishe",
            stage: "submitted",
            draft: { goal: "Secure the haven", title: "" },
            stUrl: "http://127.0.0.1:5174/project/abc?role=storyteller&token=st",
          },
          {
            id: "rev",
            charKey: "aishe",
            stage: "for-review",
            draft: { title: "Review me" },
            stUrl: "http://127.0.0.1:5174/project/rev?role=storyteller&token=st",
          },
          {
            id: "ready",
            charKey: "aishe",
            stage: "ready",
            draft: { title: "Player roll" },
            stUrl: "http://127.0.0.1:5174/project/ready?role=storyteller&token=st",
          },
          {
            id: "goal",
            charKey: "aishe",
            stage: "goal",
            draft: { goal: "Still drafting" },
            stUrl: "http://127.0.0.1:5174/project/goal?role=storyteller&token=st",
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const rows = await listOpenProjectLaunches();
    expect(fetchMock).toHaveBeenCalledWith(
      "http://companion.test/api/projects",
      { headers: { "x-host-secret": "host-secret" } },
    );
    expect(rows).toEqual([
      {
        sessionId: "abc",
        charKey: "aishe",
        stage: "submitted",
        label: "Secure the haven",
        stUrl: "http://127.0.0.1:5174/project/abc?role=storyteller&token=st",
      },
      {
        sessionId: "rev",
        charKey: "aishe",
        stage: "for-review",
        label: "Review me",
        stUrl: "http://127.0.0.1:5174/project/rev?role=storyteller&token=st",
      },
    ]);
  });
});
