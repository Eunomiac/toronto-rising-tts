/**
 * Open companion Project Dashboard hubs waiting for Storyteller action
 * (Submitted / For Review). Uses COMPLICATIONS_API_URL + COMPLICATIONS_HOST_SECRET.
 */

export type OpenProjectLaunch = {
  readonly sessionId: string;
  readonly charKey: string;
  readonly stage: string;
  readonly label: string;
  readonly stUrl: string;
};

/** Stages where the Storyteller must open the hub (Approve / Return / Save). */
export const STORYTELLER_ACTION_PROJECT_STAGES = new Set([
  "submitted",
  "for-review",
]);

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `${name} is not set. Add it to .dev/storyteller-dashboard/.env to open Project Launch forms.`,
    );
  }
  return value;
}

export async function listOpenProjectLaunches(): Promise<readonly OpenProjectLaunch[]> {
  const apiBase = requireEnv("COMPLICATIONS_API_URL").replace(/\/$/, "");
  const hostSecret = requireEnv("COMPLICATIONS_HOST_SECRET");
  const response = await fetch(`${apiBase}/api/projects`, {
    headers: { "x-host-secret": hostSecret },
  });
  const body = (await response.json()) as {
    sessions?: Array<{
      id?: string;
      charKey?: string;
      stage?: string;
      draft?: { title?: string; goal?: string };
      subject?: { playerLabel?: string };
      stUrl?: string;
    }>;
    error?: string;
  };
  if (!response.ok) {
    throw new Error(body.error || `Could not list projects (${response.status})`);
  }
  return (body.sessions ?? [])
    .filter((row) => row.id && row.stUrl)
    .filter((row) => STORYTELLER_ACTION_PROJECT_STAGES.has(row.stage ?? ""))
    .map((row) => ({
      sessionId: row.id!,
      charKey: row.charKey ?? "",
      stage: row.stage ?? "submitted",
      label: (row.draft?.title?.trim() || row.draft?.goal?.trim() || row.subject?.playerLabel || "Project").trim(),
      stUrl: row.stUrl!,
    }));
}
