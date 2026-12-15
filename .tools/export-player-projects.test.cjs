"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const {
  normalizeForCompare,
  listDaySnapshots,
  nextOutputPath,
  planWrite,
} = require("./export-player-projects.cjs");

function sample(day, note) {
  return [
    "# Player Projects",
    "",
    "**Player Companion** | Read 2026-12-15T18:00:00.000Z | Chronicle clock updated earlier.",
    "",
    "**In-game date** " + day + " | 1 player Projects",
    "",
    "## Note",
    "",
    "- **Notes** " + note,
    "",
  ].join("\n");
}

test("normalizeForCompare ignores the live Read stamp", () => {
  const a = sample("2026-10-02", "same");
  const b = a.replace("2026-12-15T18:00:00.000Z", "2026-12-15T19:00:00.000Z");
  assert.equal(normalizeForCompare(a), normalizeForCompare(b));
});

test("planWrite skips unchanged same-day data and letters changed repeats", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tr-projects-"));
  try {
    const day = "2026-10-02";
    const first = sample(day, "alpha");
    const plan1 = planWrite(dir, day, first);
    assert.equal(plan1.action, "write");
    assert.equal(plan1.path, path.join(dir, "Player-Projects-2026-10-02.md"));
    fs.writeFileSync(plan1.path, first);

    const planSkip = planWrite(dir, day, sample(day, "alpha").replace(
      "2026-12-15T18:00:00.000Z",
      "2099-01-01T00:00:00.000Z",
    ));
    assert.equal(planSkip.action, "skip");
    assert.equal(planSkip.path, plan1.path);

    const plan2 = planWrite(dir, day, sample(day, "beta"));
    assert.equal(plan2.action, "write");
    assert.equal(plan2.path, path.join(dir, "Player-Projects-2026-10-02-b.md"));
    fs.writeFileSync(plan2.path, sample(day, "beta"));

    assert.deepEqual(listDaySnapshots(dir, day), [plan1.path, plan2.path]);
    assert.equal(nextOutputPath(dir, day), path.join(dir, "Player-Projects-2026-10-02-c.md"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a new in-game date always plans a fresh base file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tr-projects-"));
  try {
    fs.writeFileSync(path.join(dir, "Player-Projects-2026-10-02.md"), sample("2026-10-02", "same"));
    const plan = planWrite(dir, "2026-10-03", sample("2026-10-03", "same"));
    assert.equal(plan.action, "write");
    assert.equal(plan.path, path.join(dir, "Player-Projects-2026-10-03.md"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
