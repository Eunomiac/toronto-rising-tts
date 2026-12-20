import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  chromeDevtoolsWorkspacePayload,
  isLocalDashboardHost,
  readOrCreateWorkspaceUuid
} from "./chromeDevtoolsWorkspace";

describe("Chrome DevTools workspace discovery", () => {
  let dir: string;
  let cacheFile: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "chrome-workspace-"));
    cacheFile = path.join(dir, "cache", "chrome-devtools-workspace-uuid");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("accepts localhost dashboard hosts and rejects others", () => {
    expect(isLocalDashboardHost("127.0.0.1:8788")).toBe(true);
    expect(isLocalDashboardHost("localhost:8788")).toBe(true);
    expect(isLocalDashboardHost("[::1]:8788")).toBe(true);
    expect(isLocalDashboardHost("example.com:8788")).toBe(false);
    expect(isLocalDashboardHost(undefined)).toBe(false);
  });

  it("reuses a stored UUID and replaces an invalid cache value", async () => {
    const first = readOrCreateWorkspaceUuid(cacheFile);
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(readOrCreateWorkspaceUuid(cacheFile)).toBe(first);
    expect((await readFile(cacheFile, "utf8")).trim()).toBe(first);

    await writeFile(cacheFile, "not-a-uuid\n", "utf8");
    const replaced = readOrCreateWorkspaceUuid(cacheFile);
    expect(replaced).not.toBe("not-a-uuid");
    expect(replaced).not.toBe(first);
  });

  it("reports the dashboard folder as the workspace root", () => {
    expect(chromeDevtoolsWorkspacePayload("D:\\dash", "6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b")).toEqual({
      workspace: {
        root: "D:\\dash",
        uuid: "6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b"
      }
    });
  });
});
