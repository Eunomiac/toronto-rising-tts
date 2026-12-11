/** Shared gate for debug-seed and NPC project create (host secret, ST token, or empty library). */
export function authorizeStorytellerMutation(opts: {
  hostOk: boolean;
  role: string;
  token: string;
  projectStTokens: readonly string[];
}): boolean {
  if (opts.hostOk) return true;
  // Storyteller is claim-based (no password). Reject only an explicit non-ST role.
  if (opts.role && opts.role !== "storyteller") return false;
  // Empty library: allow Storyteller bootstrap so the first NPC project / debug seed works
  // even when the phone has no project token in the URL yet.
  if (opts.projectStTokens.length === 0) return true;
  if (!opts.token) return false;
  return opts.projectStTokens.includes(opts.token);
}
