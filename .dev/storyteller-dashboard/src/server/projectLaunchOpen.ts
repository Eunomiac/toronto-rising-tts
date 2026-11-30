/**
 * Open companion Project Dashboard hubs for Submitted / Ready projects.
 * Uses the same COMPLICATIONS_API_URL + COMPLICATIONS_HOST_SECRET triad as chronicle push.
 */

export type OpenProjectLaunch = {
  readonly sessionId: string;
  readonly charKey: string;
  readonly stage: string;
  readonly label: string;
  readonly stUrl: string;
};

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
    .filter((row) => {
      const stage = row.stage ?? "";
      return stage === "submitted" || stage === "ready" || stage === "goal" || stage === "open";
    })
    .map((row) => ({
      sessionId: row.id!,
      charKey: row.charKey ?? "",
      stage: row.stage === "goal" || row.stage === "open" ? "submitted" : (row.stage ?? "submitted"),
      label: (row.draft?.title?.trim() || row.draft?.goal?.trim() || row.subject?.playerLabel || "Project").trim(),
      stUrl: row.stUrl!,
    }));
}
