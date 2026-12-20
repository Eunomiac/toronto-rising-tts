import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Chrome asks localhost dev servers for this file to offer an automatic Workspace connection. */
export const CHROME_DEVTOOLS_WORKSPACE_PATH = "/.well-known/appspecific/com.chrome.devtools.json";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type ChromeDevtoolsWorkspacePayload = {
  workspace: {
    root: string;
    uuid: string;
  };
};

export const isLocalDashboardHost = (hostHeader: string | undefined): boolean => {
  if (!hostHeader) {
    return false;
  }

  const hostname = hostHeader.startsWith("[")
    ? hostHeader.slice(1, hostHeader.indexOf("]")).toLowerCase()
    : (hostHeader.split(":")[0] ?? "").toLowerCase();

  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1";
};

export const chromeDevtoolsWorkspaceCachePath = (dashboardRoot: string): string =>
  path.join(dashboardRoot, "node_modules", ".cache", "chrome-devtools-workspace-uuid");

export const readOrCreateWorkspaceUuid = (cacheFile: string): string => {
  if (existsSync(cacheFile)) {
    const existing = readFileSync(cacheFile, "utf8").trim();
    if (UUID_V4.test(existing)) {
      return existing;
    }
  }

  mkdirSync(path.dirname(cacheFile), { recursive: true });
  const uuid = randomUUID();
  writeFileSync(cacheFile, `${uuid}\n`, "utf8");
  return uuid;
};

export const chromeDevtoolsWorkspacePayload = (
  root: string,
  uuid: string
): ChromeDevtoolsWorkspacePayload => ({
  workspace: {
    root,
    uuid
  }
});
