#!/usr/bin/env node
/**
 * One-off backfill: record the pre-Deck Launch roll (`launchBeforeDeck`) on Companion projects whose
 * Deck of Complications already finished before the Companion started saving it.
 *
 * The Deck room keeps its game after it ends, so the original roll is read from the room's
 * `host-result` (target, final total, adjusted margin) and written to the project via the
 * host-authorized `/replace` action. Nothing else on the project is changed.
 *
 * Usage (from .dev/player-companion-app):
 *   node scripts/backfill-launch-before-deck.mjs            # dry run: prints what it would write
 *   node scripts/backfill-launch-before-deck.mjs --apply    # writes launchBeforeDeck
 *
 * Reads COMPLICATIONS_API_URL and COMPLICATIONS_HOST_SECRET from
 * .dev/storyteller-dashboard/.env (never printed).
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const apply = process.argv.includes("--apply");
const here = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(here, "../../storyteller-dashboard/.env");

function readEnv(path) {
  const out = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    out[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

const env = readEnv(envPath);
const base = (env.COMPLICATIONS_API_URL || "").replace(/\/$/, "");
const secret = env.COMPLICATIONS_HOST_SECRET || "";
if (!base || !secret) {
  console.error("COMPLICATIONS_API_URL / COMPLICATIONS_HOST_SECRET missing from the Dashboard .env.");
  process.exit(1);
}

async function getJson(url, headers = {}) {
  const response = await fetch(url, { headers });
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch { /* leave null */ }
  return { ok: response.ok, status: response.status, body, text };
}

const listed = await getJson(`${base}/api/sessions?as=storyteller`, { "x-host-secret": secret });
if (!listed.ok) {
  console.error(`Could not list sessions (${listed.status}): ${listed.text.slice(0, 200)}`);
  process.exit(1);
}

const candidates = (listed.body?.sessions ?? []).filter((session) => (
  session.kind === "project-launch"
  && session.finalizedDeckQueue
  && typeof session.finalizedDeckQueue.roomId === "string"
  && session.finalizedDeckQueue.roomId
));
console.log(`${apply ? "APPLY" : "DRY RUN"}: ${candidates.length} project(s) with a finished Deck.\n`);

let written = 0;
for (const session of candidates) {
  const title = session.draft?.title || session.subject?.playerLabel || session.id;
  const roomId = session.finalizedDeckQueue.roomId;
  const room = await getJson(
    `${base}/parties/game-room/${encodeURIComponent(roomId)}/host-result`,
    { "x-host-secret": secret },
  );
  console.log(`- ${title} [${session.id}] stage=${session.stage} room=${roomId}`);
  if (!room.ok || !room.body?.target) {
    console.log(`    SKIP: could not read the Deck room (${room.status}): ${room.text.slice(0, 120)}\n`);
    continue;
  }
  const { target, adjustedMargin, finalTotal } = room.body;
  if (typeof target.margin !== "number") {
    console.log("    SKIP: the Deck room has no numeric target margin.\n");
    continue;
  }
  const launchBeforeDeck = {
    margin: Math.floor(target.margin),
    label: typeof target.result === "string" && target.result ? target.result : (target.margin < 0 ? "Failure" : "Win"),
  };
  const deckScore = Math.floor(adjustedMargin) - launchBeforeDeck.margin;
  console.log(`    project now : ${session.subject?.result ?? "?"} ${session.subject?.margin ?? "?"}, finalTotal ${session.finalTotal}`);
  console.log(`    Deck room   : target ${launchBeforeDeck.label} ${launchBeforeDeck.margin} -> adjusted ${adjustedMargin} (deck finalTotal ${finalTotal})`);
  console.log(`    broadcast   : initial ${launchBeforeDeck.label} ${launchBeforeDeck.margin}, Final Score ${deckScore >= 0 ? "+" : ""}${deckScore}`);
  if (typeof session.finalTotal === "number" && Math.floor(session.finalTotal) !== Math.floor(adjustedMargin)) {
    console.log(`    NOTE: project finalTotal (${session.finalTotal}) differs from the Deck's adjusted margin (${adjustedMargin}); the Storyteller may have edited it. Broadcast will use the project's value.`);
  }
  if (!apply) { console.log(""); continue; }

  const result = await fetch(`${base}/api/projects/${encodeURIComponent(session.id)}/replace`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-host-secret": secret },
    body: JSON.stringify({ launchBeforeDeck }),
  });
  if (result.ok) {
    written += 1;
    console.log("    WROTE launchBeforeDeck\n");
  } else {
    console.log(`    FAILED (${result.status}): ${(await result.text()).slice(0, 160)}\n`);
  }
}
if (apply) console.log(`Wrote ${written} of ${candidates.length}.`);
else console.log("Dry run only. Re-run with --apply to write.");
