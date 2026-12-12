import {
  normalizeCompanionCollectPayload,
  type CompanionCollectPayload,
} from "../shared/projectCollect.js";

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `${name} is not set. Add it to .dev/storyteller-dashboard/.env to sync Projects to TTS.`,
    );
  }
  return value;
}

export async function fetchPendingProjectCollects(): Promise<readonly CompanionCollectPayload[]> {
  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const hostSecret = requireEnv("COMPLICATIONS_HOST_SECRET");
  const response = await fetch(`${apiBase}/api/projects/pending-collect`, {
    headers: { "x-host-secret": hostSecret },
  });
  const body = (await response.json()) as { sessions?: unknown[]; error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Could not list sheet-sync projects (${response.status})`);
  }
  return (body.sessions ?? []).flatMap((row) => {
    const payload = normalizeCompanionCollectPayload(
      row && typeof row === "object" && !("action" in (row as object))
        ? { ...(row as object), action: "upsert" }
        : row,
    );
    return payload ? [payload] : [];
  });
}

export async function acknowledgeCollectedProject(
  sessionId: string,
  revision?: string,
): Promise<void> {
  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const hostSecret = requireEnv("COMPLICATIONS_HOST_SECRET");
  const response = await fetch(
    `${apiBase}/api/projects/${encodeURIComponent(sessionId)}/ack-collected`,
    {
      method: "POST",
      headers: {
        "x-host-secret": hostSecret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ revision }),
    },
  );
  const body = (await response.json()) as { error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Could not acknowledge sheet sync (${response.status})`);
  }
}
