import type { CompanionCollectPayload } from "../shared/projectCollect.js";

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `${name} is not set. Add it to .dev/storyteller-dashboard/.env to collect Project Launches.`,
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
  const body = (await response.json()) as { sessions?: CompanionCollectPayload[]; error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Could not list projects waiting for TTS (${response.status})`);
  }
  return (body.sessions ?? []).filter((row) => row && typeof row.sessionId === "string" && row.fields);
}

export async function acknowledgeCollectedProject(sessionId: string): Promise<void> {
  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const hostSecret = requireEnv("COMPLICATIONS_HOST_SECRET");
  const response = await fetch(
    `${apiBase}/api/projects/${encodeURIComponent(sessionId)}/ack-collected`,
    {
      method: "POST",
      headers: { "x-host-secret": hostSecret },
    },
  );
  const body = (await response.json()) as { error?: string };
  if (!response.ok) {
    throw new Error(body.error || `Could not acknowledge collected project (${response.status})`);
  }
}
