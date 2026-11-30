import { afterEach, describe, expect, it, vi } from "vitest";
import { listOpenProjectLaunches } from "./projectLaunchOpen.js";

describe("listOpenProjectLaunches", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.COMPLICATIONS_API_URL;
    delete process.env.COMPLICATIONS_HOST_SECRET;
  });

  it("returns companion stUrl rows for open project launches", async () => {
    process.env.COMPLICATIONS_API_URL = "http://companion.test";
    process.env.COMPLICATIONS_HOST_SECRET = "host-secret";
    const fetchMock = vi.fn(async () =>
      Response.json({
        sessions: [{
          id: "abc",
          charKey: "aishe",
          stage: "goal",
          draft: { goal: "Secure the haven", title: "" },
          stUrl: "http://127.0.0.1:5174/project/abc?role=storyteller&token=st",
        }],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const rows = await listOpenProjectLaunches();
    expect(fetchMock).toHaveBeenCalledWith(
      "http://companion.test/api/projects",
      { headers: { "x-host-secret": "host-secret" } },
    );
    expect(rows).toEqual([{
      sessionId: "abc",
      charKey: "aishe",
      stage: "goal",
      label: "Secure the haven",
      stUrl: "http://127.0.0.1:5174/project/abc?role=storyteller&token=st",
    }]);
  });
});
