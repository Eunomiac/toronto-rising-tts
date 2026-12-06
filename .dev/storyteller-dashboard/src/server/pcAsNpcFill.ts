import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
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
  readonly roleplayNotes?: string;
};

const rowsNamed = (name: string): Record<string, string>[] => exportRecords(name);

/** Run the existing fill engine for each character key. Missing keys are omitted. */
export const fillPlayAsSheets = (
  requests: readonly PlayAsFillRequest[]
): Record<string, Record<string, { text?: string; active?: boolean; image?: string; tooltip?: string }>> => {
  const byKey = new Map<string, Record<string, string>>();
  for (const row of [...rowsNamed("EXPORT_CHARACTERS_NAMED"), ...rowsNamed("EXPORT_CHARACTERS_GENERIC")]) {
    const key = row["API Key"];
    if (key && !byKey.has(key)) {
      byKey.set(key, row);
    }
  }
  const sheets: Record<string, Record<string, { text?: string; active?: boolean; image?: string; tooltip?: string }>> = {};
  for (const request of requests) {
    const row = byKey.get(request.key);
    if (!row || sheets[request.key]) {
      continue;
    }
    const notes = request.roleplayNotes?.trim();
    sheets[request.key] = fillNpcSheet(row, notes ? { tracker: { roleplayNotes: notes } } : {}).elements;
  }
  return sheets;
};
