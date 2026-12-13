import { createRequire } from "node:module";
import { appendFile, readFile } from "node:fs/promises";
import path from "node:path";
import { clearPending, PENDING_FILE_NAME, readPending } from "../../src/server/npcStatsPending.ts";
import { NPC_TIERS, normalizeNpcStatsFile } from "../../src/shared/npcStats.ts";
import { disciplinePowerLookup, type SheetRecord } from "./sheet.ts";
import { planRowWrite } from "./sheetWrite.ts";
import { pingSheet, writeSheet, type SheetWriteRow } from "./sheetWriter.ts";

/**
 * npm run npc-stats:push — merges named and generic NPC stat edits made in the dashboard (data/npc-stats-pending.json) to the
 * Toronto Rising sheet's CHARACTERS and STAT PROFILES tabs, then clears them. Runs at build time, before `npc-stats:import`; it never
 * runs during play. With no pending edits it does nothing (no network). `--dry-run` shows the changes without
 * writing. Every written cell (with its old value) is appended to data/npc-stats-sheet-log.jsonl. An edit it cannot
 * write stays pending (the import keeps the dashboard's version) and fails the command.
 */

const dashboardDir = path.resolve(import.meta.dirname, "..", "..");
const dataDir = process.env.TR_DASHBOARD_DATA_DIR || path.join(dashboardDir, "data");
const pendingPath = path.join(dataDir, PENDING_FILE_NAME);
const logPath = path.join(dataDir, "npc-stats-sheet-log.jsonl");
const dryRun = process.argv.includes("--dry-run");

const short = (value: unknown): string => {
  const text = String(value);
  return text.length > 90 ? `${text.slice(0, 87)}...` : text;
};

const pending = await readPending(pendingPath);
const keys = Object.keys(pending).sort();
if (keys.length === 0) {
  console.log("npc-stats:push: no dashboard edits waiting for the sheet.");
  process.exit(0);
}

const { loadSnapshot, dataOf } = createRequire(import.meta.url)("../../../scripts/lib/sheet_exports.js") as {
  loadSnapshot: () => Promise<unknown>;
  dataOf: (snapshot: unknown, name: string) => SheetRecord[];
};
const snapshot = await loadSnapshot();
const disciplines = disciplinePowerLookup(dataOf(snapshot, "DISCIPLINES"));
const stats = normalizeNpcStatsFile(JSON.parse(await readFile(path.join(dataDir, "npc-stats.json"), "utf8")));
const named = dataOf(snapshot, "CHARACTERS_NAMED");
const generics = dataOf(snapshot, "CHARACTERS_GENERIC");
const writes: SheetWriteRow[] = [];
const problems: string[] = [];
for (const key of keys) {
  const pendingEdit = pending[key]!;
  const base = typeof pendingEdit === "string" ? undefined : pendingEdit.base;
  const generic = key.startsWith("generic:");
  const apiKey = generic ? key.slice("generic:".length) : key;
  const slots = generic ? NPC_TIERS : ["named"] as const;
  for (const slot of slots) {
    const block = stats[key]?.[slot];
    const before = base?.[slot];
    if (!block && !before) continue;
    const row = generic
      ? generics.find(r => r["API Key"] === apiKey && r.Tier?.toLowerCase() === slot)
      : named.find(r => r["API Key"] === apiKey);
    const label = key + "/" + slot;
    if (!block || !row || row["Is PC"] === "TRUE") {
      problems.push(label + ": cannot merge missing or protected row. Dashboard = " + JSON.stringify(block ?? null) + " | Sheet = " + JSON.stringify(row ?? null));
      continue;
    }
    const plan = planRowWrite(label, block, row, generic ? undefined : disciplines, before ?? null, !generic);
    problems.push(...plan.problems.map(problem => label + ": " + problem));
    if (Object.keys(plan.cells).length) {
      writes.push({ key: apiKey, ...(generic ? { tier: slot } : {}), cells: plan.cells, expected: plan.expected });
    }
  }
}

// A bad pending edit must stop the whole batch before the Apps Script sees any rows. That keeps a FULL build from
// partially updating the Sheet when an older dashboard edit no longer fits the current Sheet schema.
if (problems.length > 0) {
  throw new Error(`${problems.length} edit(s) could not be written and stay waiting (the import keeps the dashboard's version):\n  ${problems.join("\n  ")}`);
}

if (writes.length > 0) {
  if ((await pingSheet()).version !== 2) {
    throw new Error("NPC edits remain pending. Deploy scripts/npc-stats/apps-script/Code.gs as a new version of the existing web app before syncing.");
  }
  const reply = await writeSheet(writes, dryRun);
  if (!reply.ok || reply.dryRun !== dryRun || !Array.isArray(reply.changes)) throw new Error("NPC writer did not confirm the merge.");
  for (const change of reply.changes) {
    console.log(`  ${change.key} · ${change.column}: ${short(change.before)}  →  ${short(change.after)}`);
  }
  if (!dryRun) {
    const at = new Date().toISOString();
    const lines = reply.changes.map((change) => JSON.stringify({ at, ...change }));
    if (lines.length > 0) {
      await appendFile(logPath, `${lines.join("\n")}\n`, "utf8");
    }
  }
}
if (!dryRun) {
  await clearPending(pendingPath, pending);
}

const verb = dryRun ? "would write" : "wrote";
console.log(`npc-stats:push: ${verb} ${writes.length} NPC(s) to the sheet${dryRun ? " (dry run: nothing written)" : ""}.`);
