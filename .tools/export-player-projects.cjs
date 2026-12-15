"use strict";

/**
 * Refresh a private Storyteller Markdown snapshot of player Projects from the
 * live Player Companion. FULL runs this after Companion publish.
 *
 * Output directory (first match wins):
 *   1. TR_PROJECTS_DIR
 *   2. git config --local torontoRising.projectsDir (toronto-rising-tts repo)
 *   3. ChatGPT local project "Player Project Status" folder
 *
 * Writes Player-Projects-<in-game-date>.md (never overwrites). Same-day repeats
 * with unchanged project data are skipped; changed data uses -b, -c, … Soft-fails
 * with --after-publish so a FULL build that already published is not failed by a
 * transient Companion fetch.
 */

const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { spawnSync } = require("node:child_process");
const vm = require("node:vm");

const REPO_ROOT = path.resolve(__dirname, "..");
const DEFAULT_COMPANION_APP = path.join(REPO_ROOT, ".dev", "player-companion-app");
const DEFAULT_PROJECTS_DIR = path.join(
  process.env.USERPROFILE || process.env.HOME || "",
  ".codex",
  ".chatgpt-projects",
  "g-p-694b45ce5bd48191b72374ca7d2cdda7",
  "chronicle_index",
  "projects",
  "Player Project Status",
);
const SITE = "https://toronto-rising.player-companion-app.workers.dev";
const PROJECTS_DIR_GIT_KEY = "torontoRising.projectsDir";
const LETTER_SUFFIXES = "bcdefghijklmnopqrstuvwxyz";

const names = {
  aishe: "Aishe Tache",
  blackCaesar: "Black Caesar",
  fomorach: "Fomórach",
  lordLucien: "Lord Lucien",
  rashid: "Rashid Abdulrahman",
};

const clean = (v) =>
  String(v ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\|/g, "&#124;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

function iso(d) {
  if (!d) return "";
  const date = new Date(Date.UTC(d.year, d.month - 1, d.day));
  if (
    date.getUTCFullYear() !== d.year ||
    date.getUTCMonth() + 1 !== d.month ||
    date.getUTCDate() !== d.day
  ) {
    throw Error("Invalid in-game date");
  }
  return date.toISOString().slice(0, 10);
}

function timing(app) {
  // Use the Companion's own calendar, including short months and die modifiers.
  const req = createRequire(path.join(app, "package.json"));
  const build = req("esbuild").buildSync({
    entryPoints: [path.join(app, "worker/sessions.ts")],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
  });
  const mod = { exports: {} };
  vm.compileFunction(build.outputFiles[0].text, ["module", "exports", "require"])(
    mod,
    mod.exports,
    req,
  );
  return mod.exports;
}

function liveRows(body, clock, api) {
  if (!Array.isArray(body.sessions) || !iso(clock.presentDay)) {
    throw Error("Incomplete Companion response");
  }
  const rows = [];
  for (const s of body.sessions) {
    if (!s?.kind) throw Error("Invalid session");
    if (s.kind !== "project-launch" || s.ownerKind === "npc" || s.charKey === "npc") continue;
    const d = s.draft;
    if (!Object.hasOwn(names, s.charKey) || !s.stage || !s.status || !d || !(d.title || d.goal)) {
      throw Error("Incomplete player Project");
    }
    const active = s.stage === "ongoing" && s.status === "open";
    if (
      active &&
      (!Number.isInteger(d.projectDie) ||
        Math.abs(d.projectDie) > 1000 ||
        !d.startDate ||
        !d.incrementUnit)
    ) {
      throw Error("Incomplete ongoing Project timing");
    }
    const outcome = d.launchOutcome || d.reviewLaunchOutcome;
    rows.push({
      owner: s.charKey,
      title: d.title || d.goal,
      stage: s.status + " / " + s.stage,
      end: active ? iso(api.endDateFrom(d)) : "",
      die: active ? api.remainingProjectDie(d, clock.presentDay) : null,
      goal: d.goal,
      scope: d.scope,
      start: iso(d.startDate),
      increment: d.incrementUnit ? [d.incrementNum, d.incrementUnit].join(" ") : "",
      result: outcome?.label,
      margin: outcome?.margin,
      skill: d.launchSkill,
      adv: d.launchAdvantage,
      difficulty: d.difficulty,
      stakes: d.stakeRows,
      details: {
        Notes: d.notes,
        "Proposed stake": d.proposedStake,
        "Proposed traits": d.proposedTraits,
        "Proposed rewards": d.proposedRewards,
        Rewards: d.rewards,
        Review: d.reviewNotes,
        "For review": d.forReview,
        "Launch notes": d.launchNotes,
        Contributors: [...(d.pcContributors || []), ...(d.otherContributors || [])].join(", "),
      },
    });
  }
  return rows;
}

function localRows(snapshot) {
  return snapshot.projects
    .filter((p) => Object.hasOwn(names, p.owner))
    .map((p) => ({
      owner: p.owner,
      title: p.goal,
      stage: p.phase,
      end: iso(p.derived.endDate),
      die: p.derived.die,
      scope: p.scope,
      start: iso(p.startDate),
      increment: p.increment,
      result: p.launchRollResult,
      margin: p.launchRollMargin,
      skill: p.launchRollSkill,
      adv: p.launchRollAdvantage,
      difficulty: p.launchRollDifficulty,
      stakes: p.stakeRows,
    }));
}

function render(rows, day, source) {
  const rank = (r) => (!r.end ? 2 : r.end < day ? 1 : 0);
  rows.sort(
    (a, b) =>
      rank(a) - rank(b) || a.end.localeCompare(b.end) || a.title.localeCompare(b.title),
  );
  const lines = [
    "# Player Projects",
    "",
    source,
    "",
    "**In-game date** " + day + " | " + rows.length + " player Projects",
    "",
    "Dates are scheduled checks. Confirm outcomes against play before applying rewards or releasing stakes. Launch results are separate from final results.",
    "",
    "| Scheduled | Owner | Project | Stage | Die |",
    "|---|---|---|---|---|",
  ];
  for (const r of rows) {
    lines.push(
      "| " +
        [
          r.end
            ? r.end +
              (r.end < day ? " (past, verify)" : r.end === day ? " (today)" : "")
            : "-",
          names[r.owner],
          r.title,
          r.stage,
          r.die ?? "-",
        ]
          .map(clean)
          .join(" | ") +
        " |",
    );
  }
  for (const r of rows) {
    lines.push("", "## " + names[r.owner] + " - " + clean(r.title), "");
    const stake = (r.stakes || [])
      .map((a) =>
        [a.coterie ? "Coterie" : names[a.source] || a.source, a.customLabel || a.name, a.focus, "x" + a.qty]
          .filter(Boolean)
          .join(" "),
      )
      .join(", ");
    const fields = {
      Goal: r.goal !== r.title ? r.goal : "",
      Start: r.start,
      Increment: r.increment,
      Scope: r.scope,
      Launch: [r.skill, r.adv].filter(Boolean).join(" + "),
      Difficulty: r.difficulty,
      "Launch result": r.result,
      Margin: r.margin,
      "Recorded stakes": stake || "None recorded",
      ...r.details,
    };
    for (const [k, v] of Object.entries(fields)) {
      if (clean(v)) lines.push("- **" + k + "** " + clean(v));
    }
  }
  return lines.join("\n") + "\n";
}

function resolveProjectsDir() {
  const fromEnv = (process.env.TR_PROJECTS_DIR || "").trim();
  if (fromEnv) return path.resolve(fromEnv);

  const git = spawnSync("git", ["config", "--local", "--get", PROJECTS_DIR_GIT_KEY], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  const fromGit = (git.stdout || "").trim();
  if (fromGit) return path.resolve(fromGit);

  return DEFAULT_PROJECTS_DIR;
}

function resolveCompanionApp() {
  return path.resolve(process.env.TR_COMPANION_APP || DEFAULT_COMPANION_APP);
}

/** Strip the live fetch stamp so two exports of the same Projects compare equal. */
function normalizeForCompare(md) {
  return String(md)
    .replace(/\r\n/g, "\n")
    .replace(/(\*\*Player Companion\*\* \| Read )\S+( \|)/, "$1<read>$2");
}

function dayStem(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw Error("Invalid snapshot day " + day);
  return "Player-Projects-" + day;
}

function snapshotLetter(name, stem) {
  if (name === stem + ".md") return "";
  const match = name.match(new RegExp("^" + stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "-([b-z])\\.md$"));
  return match ? match[1] : null;
}

/** Existing snapshots for one in-game date, oldest (base) → newest (-z). */
function listDaySnapshots(dir, day) {
  if (!fs.existsSync(dir)) return [];
  const stem = dayStem(day);
  return fs
    .readdirSync(dir)
    .map((name) => ({ name, letter: snapshotLetter(name, stem) }))
    .filter((entry) => entry.letter !== null)
    .sort((a, b) => a.letter.localeCompare(b.letter))
    .map((entry) => path.join(dir, entry.name));
}

function nextOutputPath(dir, day) {
  const stem = dayStem(day);
  const base = path.join(dir, stem + ".md");
  if (!fs.existsSync(base)) return base;
  for (const letter of LETTER_SUFFIXES) {
    const candidate = path.join(dir, stem + "-" + letter + ".md");
    if (!fs.existsSync(candidate)) return candidate;
  }
  throw Error("Too many Player Projects snapshots for " + day);
}

/**
 * Decide whether to write, and where. Same in-game date with unchanged project
 * data (ignoring the fetch stamp) is skipped; a new date always gets a new file.
 */
function planWrite(dir, day, md) {
  const existing = listDaySnapshots(dir, day);
  if (existing.length) {
    const latest = fs.readFileSync(existing[existing.length - 1], "utf8");
    if (normalizeForCompare(latest) === normalizeForCompare(md)) {
      return { action: "skip", path: existing[existing.length - 1] };
    }
  }
  return { action: "write", path: nextOutputPath(dir, day) };
}

function writeAtomic(out, md) {
  const tmp = out + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, md, { flag: "wx" });
  try {
    fs.renameSync(tmp, out);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

async function refresh(app, dir, get = fetch) {
  async function read(route) {
    const res = await get(SITE + route, {
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw Error("Companion returned HTTP " + res.status);
    return res.json();
  }

  const [body, clock] = await Promise.all([
    read("/api/sessions?as=storyteller"),
    read("/api/session/tts-tr/chronicle"),
  ]);
  const day = iso(clock.presentDay);
  const rows = liveRows(body, clock, timing(app));
  if (!rows.length) throw Error("Empty player registry. Check before replacing the last snapshot.");

  const md = render(
    rows,
    day,
    "**Player Companion** | Read " +
      new Date().toISOString() +
      " | Chronicle clock updated " +
      clean(clock.updatedAt || "unknown") +
      ". Private ST copy. Refresh after new submissions.",
  );

  fs.mkdirSync(dir, { recursive: true });
  const plan = planWrite(dir, day, md);
  if (plan.action === "skip") {
    console.log("Player Projects unchanged for " + day + "; kept " + plan.path);
    return plan.path;
  }
  writeAtomic(plan.path, md);
  console.log("Wrote " + plan.path);
  return plan.path;
}

module.exports = {
  timing,
  localRows,
  liveRows,
  render,
  refresh,
  iso,
  resolveProjectsDir,
  resolveCompanionApp,
  normalizeForCompare,
  listDaySnapshots,
  nextOutputPath,
  planWrite,
  dayStem,
  REPO_ROOT,
  DEFAULT_PROJECTS_DIR,
  SITE,
};

if (require.main === module) {
  const afterPublish = process.argv.includes("--after-publish");
  const app = resolveCompanionApp();
  const dir = resolveProjectsDir();

  if (!fs.existsSync(path.join(app, "package.json"))) {
    console.error("Player Projects NOT refreshed. Companion app missing at " + app);
    process.exitCode = afterPublish ? 0 : 1;
  } else {
    refresh(app, dir).catch((e) => {
      console.error(
        "Player Projects NOT refreshed. Previous file retained. " + (e.cause?.code || e.message),
      );
      if (!afterPublish) process.exitCode = 1;
    });
  }
}
