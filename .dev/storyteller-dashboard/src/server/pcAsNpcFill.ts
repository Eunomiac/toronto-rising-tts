import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { configuredTiers, genericStatsKey, statBlockFor, type NpcStatsFile, type NpcTier } from "../shared/npcStats.js";
import { normalizeNpcNotes } from "../shared/npcNotes.js";
import { exportRecords } from "./sheetExports.js";

const require = createRequire(import.meta.url);
// src/server and dist/server are the same depth under the repo.
const fillPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../.tools/pc-as-npc/fill.js");
const { fillNpcSheet } = require(fillPath) as {
  fillNpcSheet: (
    row: Record<string, string>,
    opts?: { tracker?: { roleplayNotes?: string } }
  ) => { elements: Record<string, { text?: string; active?: boolean; image?: string; tooltip?: string }> };
};

export type PlayAsFillRequest = {
  readonly key: string;
  readonly roleplayNotesTemp?: string;
  readonly tier?: NpcTier;
  readonly keptId?: string;
};

/** Blank line between each non-empty note line (Unity Text shows paragraphs that way). */
const doubleBreakLines = (value: string): string =>
  value
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join("\n\n");

/** Convert the editor's paragraphs and emphasis to the single Unity text field. */
export const assignmentNotes = (permanent = "", temporary = ""): string => {
  const text = normalizeNpcNotes(permanent)
    .replace(/<p><br><\/p>/g, "\n")
    .replace(/<p>/g, "").replace(/<\/p>|<br>/g, "\n")
    .replace(/<(\/?)strong>/g, "<$1b>").replace(/<(\/?)em>/g, "<$1i>")
    .replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
  return doubleBreakLines([text.trim(), temporary.trim()].filter(Boolean).join("\n"));
};

/** Resolve the current stats at play time, including when reopening a prepared scene. */
export const fillPlayAsSheets = (
  requests: readonly PlayAsFillRequest[],
  stats: NpcStatsFile
): Record<string, ReturnType<typeof fillNpcSheet>["elements"]> => {
  const named = exportRecords("CHARACTERS_NAMED");
  const generics = exportRecords("CHARACTERS_GENERIC");
  const sheets: Record<string, ReturnType<typeof fillNpcSheet>["elements"]> = {};
  for (const request of requests) {
    const { key, keptId } = request;
    const tier = request.tier ?? configuredTiers(stats[genericStatsKey(key)])[0];
    const row = named.find((r) => r["API Key"] === key) ??
      generics.find((r) => r["API Key"] === key && (!tier || r.Tier?.toLowerCase() === tier));
    if (!row) continue;
    const block = statBlockFor(stats, { characterKey: key, generic: !!tier, tier, keptId });
    const seed = row["RP Notes"]?.trim();
    const permanent = block || keptId ? block?.roleplayNotes : !seed || seed === "~" || /^n\/a$/i.test(seed) ? "" : seed;
    const roleplayNotes = assignmentNotes(permanent, request.roleplayNotesTemp);
    sheets[key] = fillNpcSheet(row, { tracker: { roleplayNotes } }).elements;
  }
  return sheets;
};
