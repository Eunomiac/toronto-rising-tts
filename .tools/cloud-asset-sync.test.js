"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const { distinguishingLiteral, derivePurgePatterns, validateConfig, renderLuaModule, parseCli, collectJobRows } = require("./cloud-asset-sync.js");

test("portrait jobs route shared and inherited art independently to Global and PC object assets", () => {
  const { collectPortraitAssignments, stripJsonc } = require("./cloud-asset-sync.js");
  const fs = require("node:fs");
  const path = require("node:path");
  const jobs = validateConfig(JSON.parse(stripJsonc(fs.readFileSync(path.join(__dirname, "cloud-asset-sync.jsonc"), "utf8"))));
  const globalJob = jobs.find(job => job.id === "coteriePortraits");
  const pcJob = jobs.find(job => job.id === "csheetPage4Portraits");
  const pcPage3Job = jobs.find(job => job.id === "csheetPage3Portraits");
  const rows = [
    { "Has Portrait": "coterie", "Portrait Filename": "npcPortrait_courtOnly.webp" },
    { "Has Portrait": "rashid", "Portrait Filename": "npcPortrait_pcOnly.webp" },
    { "Has Portrait": "coterie, rashid", "Portrait Filename": "npcPortrait_shared.webp" },
    { "Has Portrait": "coterie, fomorach", "Portrait Filename": "npcPortrait_shared.webp" },
    { "Has Portrait": "~", "Portrait Filename": "" },
  ];
  const court = collectPortraitAssignments(globalJob, rows);
  const pc = collectPortraitAssignments(pcJob, rows);
  const page3 = collectPortraitAssignments(pcPage3Job, rows);
  assert.deepEqual([...court.files], ["npcPortrait_courtOnly.webp", "npcPortrait_shared.webp"]);
  assert.deepEqual([...court.targets.get("npcPortrait_shared")], ["global"]);
  assert.deepEqual([...pc.files], ["npcPortrait_pcOnly.webp", "npcPortrait_shared.webp"]);
  assert.deepEqual(new Set(pc.targets.get("npcPortrait_shared")), new Set([pcJob.targets[1], pcJob.targets[0]]));
  assert.equal(pc.targets.has("npcPortrait_courtOnly"), false);
  assert.equal(court.targets.has("npcPortrait_pcOnly"), false);
  assert.deepEqual(page3.files, pc.files);
  assert.deepEqual(new Set(page3.targets.get("npcPortrait_shared")), new Set([pcPage3Job.targets[1], pcPage3Job.targets[0]]));
  assert.throws(() => validateConfig({ jobs: [{ id: "badPortrait", folder: "Portraits", output: "GlobalCustomUIAssets",
    portraitOwners: ["rashid"], filenameToNameSearchPattern: "^npcPortrait_(.*)\\.webp$", filenameToNameReplacePattern: "npcPortrait_$1" }] }), /Global portrait recipient must be coterie/);
});

test("changed local art cannot publish a new hash paired with a stale Cloud URL when push is skipped", () => {
  const job = validateConfig({ jobs: [{ id: "sheets", folder: "Decks", output: "Manifest",
    filenameToNameSearchPattern: "^sheet_(.*)\\.png$", filenameToNameReplacePattern: "$1" }] })[0];
  const file = { folder: "Decks", name: "sheet_test.png", relPath: "Decks/sheet_test.png", sha1: "NEW", key: "NEW_sheet_test.png", size: 123 };
  const ledger = { files: { [file.relPath]: { key: "OLD_sheet_test.png", url: "https://example.test/old" } } };
  assert.deepEqual(collectJobRows(job, [file], ledger), { pending: [file.name], rows: [] });
  assert.deepEqual(collectJobRows(job, [file], { files: {} }), { pending: [file.name], rows: [] });
  ledger.files[file.relPath] = { key: file.key, url: "https://example.test/new" };
  assert.deepEqual(collectJobRows(job, [file], ledger), { pending: [], rows: [{ name: "test", filename: file.name,
    path: file.relPath, sha1: "NEW", url: "https://example.test/new", size: 123 }] });
});

test("distinguishingLiteral accepts prefixes and suffixes outside capture groups", () => {
  assert.equal(distinguishingLiteral("^token_(.*)\\.webp$"), "token_");
  assert.equal(distinguishingLiteral("^(.*)_panel\\.jpg$"), "_panel");
  assert.equal(distinguishingLiteral("^memoriamPanel_([A-Za-z][A-Za-z0-9]*[0-9]+_[a-dA-D])\\.[^.]+$"), "memoriamPanel_");
  assert.equal(distinguishingLiteral("^scatter(.*)\\.webp$"), "scatter");
});

test("distinguishingLiteral rejects patterns that match every file of a type", () => {
  assert.equal(distinguishingLiteral("^(.*)\\.webp$"), "");
  assert.equal(distinguishingLiteral("^(.*)\\.[^.]+$"), "");
  assert.equal(distinguishingLiteral("^([^.]+)\\.[^.]+$"), "");
  assert.equal(distinguishingLiteral("^(navigate.*)\\.[^.]+$"), "");
  assert.equal(distinguishingLiteral("^[a-z]+\\.webp$"), "");
  assert.equal(distinguishingLiteral("^x?(.*)\\.webp$"), "");
});

test("derivePurgePatterns narrows on the replace literal", () => {
  assert.deepEqual(derivePurgePatterns("siteCard_$1"), ["^siteCard_(.*)$"]);
  assert.equal(derivePurgePatterns("$1"), null);
});

test("validateConfig refuses save-row jobs that cannot purge", () => {
  const base = { id: "a", folder: "X", output: "GlobalCustomUIAssets", filenameToNameSearchPattern: "^x_(.*)\\.webp$" };
  assert.throws(() => validateConfig({ jobs: [{ ...base, filenameToNameReplacePattern: "$1" }] }), /no purge family/);
  assert.throws(() => validateConfig({ jobs: [{ ...base, filenameToNameReplacePattern: "x_$1", purgePatterns: [] }] }), /not allowed/);
  assert.equal(validateConfig({ jobs: [{ ...base, filenameToNameReplacePattern: "x_$1" }] })[0].literal, "x_");
});

test("validateConfig resolves target groups and module paths", () => {
  const jobs = validateConfig({
    targetGroups: { pages: ["aaaaaa", "bbbbbb"] },
    jobs: [
      { id: "o", folder: "P", output: "ObjectCustomUIAssets", targets: "pages", filenameToNameSearchPattern: "^box_(.*)\\.webp$", filenameToNameReplacePattern: "box_$1" },
      { id: "l", folder: "M", output: "LuaModule", module: "lib/cloud_test.ttslua", filenameToNameSearchPattern: "^m_(.*)\\.jpg$", filenameToNameReplacePattern: "$1" },
      {
        id: "i",
        folder: "S",
        output: "ObjectImage",
        field: "CustomImage.ImageURL",
        objects: { back: "pages", one: "cccccc", two: ["dddddd", "eeeeee"] },
        filenameToNameSearchPattern: "^fig_(.*)\\.png$",
        filenameToNameReplacePattern: "$1",
      },
      { id: "mix", folder: "Q", output: "ObjectCustomUIAssets", targets: ["pages", "ffffff"], ownsAllRows: true, filenameToNameSearchPattern: "^dot_(.*)\\.webp$", filenameToNameReplacePattern: "dot_$1" },
    ],
  });
  assert.deepEqual(jobs[0].targets, ["aaaaaa", "bbbbbb"]);
  assert.deepEqual(jobs[2].objects, { back: ["aaaaaa", "bbbbbb"], one: ["cccccc"], two: ["dddddd", "eeeeee"] });
  assert.deepEqual(jobs[3].targets, ["aaaaaa", "bbbbbb", "ffffff"]);
  assert.throws(
    () =>
      validateConfig({
        jobs: [{ id: "bad", folder: "M", output: "LuaModule", module: "lib/other.ttslua", filenameToNameSearchPattern: "^m_(.*)\\.jpg$", filenameToNameReplacePattern: "$1" }],
      }),
    /lib\/cloud_/,
  );
});

test("renderLuaModule returns a sorted table keyed by name", () => {
  const lua = renderLuaModule({ id: "j", folder: "F" }, [
    { name: "b_1", filename: "m_b_1.jpg", url: "https://x/2/" },
    { name: "a_1", filename: "m_a_1.jpg", url: "https://x/1/" },
  ]);
  assert.match(lua, /^-- AUTO-GENERATED/);
  assert.ok(lua.indexOf("a_1 =") < lua.indexOf("b_1 ="));
  assert.match(lua, /return \{/);
});

test("character sheet condition and resonance jobs register the filename without its extension", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const { stripJsonc } = require("./cloud-asset-sync.js");
  const jobs = validateConfig(JSON.parse(stripJsonc(fs.readFileSync(path.join(__dirname, "cloud-asset-sync.jsonc"), "utf8"))));
  const page1 = ["21d213", "553538", "f10182", "c4abec", "0bdb4a"];
  const page2 = ["c80132", "e2c921", "8a59a9", "c0f4b5", "7ac353"];
  const job = (id) => {
    const found = jobs.find((entry) => entry.id === id);
    assert.ok(found, id);
    return found;
  };
  const backgrounds = job("csheetPage1ConditionBackgrounds");
  const resonance = job("csheetPage1Resonance");
  const conditions = job("csheetPage2Conditions");
  assert.equal(backgrounds.folder, "CSheets/Page1/Resonance");
  assert.equal(resonance.folder, "CSheets/Page1/Resonance");
  assert.equal(conditions.folder, "CSheets/Page2/Conditions");
  assert.equal(backgrounds.searchPattern, "^bg_condition_(.*)\\.webp$");
  assert.equal(resonance.searchPattern, "^resonance_(.*)\\.webp$");
  assert.equal(conditions.searchPattern, "^bg_condition_(.*)\\.webp$");
  assert.deepEqual(backgrounds.targets, page1);
  assert.deepEqual(resonance.targets, page1);
  assert.deepEqual(conditions.targets, page2);

  const registeredName = (entry, filename) => {
    const file = {
      folder: entry.folder,
      name: filename,
      relPath: `${entry.folder}/${filename}`,
      sha1: "abc",
      key: `abc_${filename}`,
      size: 1,
    };
    const ledger = { files: { [file.relPath]: { key: file.key, url: "https://example.test/x" } } };
    return collectJobRows(entry, [file], ledger).rows.map((row) => row.name);
  };
  assert.deepEqual(registeredName(backgrounds, "bg_condition_dyscrasia.webp"), ["bg_condition_dyscrasia"]);
  assert.deepEqual(registeredName(resonance, "resonance_acutelyCholeric.webp"), ["resonance_acutelyCholeric"]);
  assert.deepEqual(registeredName(conditions, "bg_condition_theBeast.webp"), ["bg_condition_theBeast"]);
  assert.deepEqual(registeredName(resonance, "bg_condition_dyscrasia.webp"), []);
  assert.deepEqual(registeredName(backgrounds, "resonance_acutelyCholeric.webp"), []);
});

test("a Full build can record missing save objects and report them after script injection", () => {
  const { formatMissingSaveObjects, clearDeferredMissingObjects, writeDeferredMissingObjects, readDeferredMissingObjects } = require("./cloud-asset-sync.js");
  clearDeferredMissingObjects();
  try {
    assert.deepEqual(readDeferredMissingObjects(), []);
    writeDeferredMissingObjects([{ job: "soundscapeBundles", guid: "9fb097" }]);
    assert.equal(formatMissingSaveObjects(readDeferredMissingObjects()), 'Job "soundscapeBundles": object 9fb097 is not in the save.');
  } finally {
    clearDeferredMissingObjects();
  }
});

test("objects created during onboarding are named, and a finished save does not excuse them", () => {
  const { onboardingSpawnGuidsFromSave } = require("./tts-save/onboarding-state.js");
  const { formatOnboardingSpawnSkip } = require("./cloud-asset-sync.js");
  const unfinished = {
    LuaScriptState: JSON.stringify({
      connectionControls: {
        sessionStartJoin: true,
        joinColdPoolsActive: true,
        joinColdPoolsBackup: {
          version: 1,
          entries: [
            { kind: "soundscape_emitter", guid: "9fb097" },
            { kind: "soundscape_emitter", guid: "9DBBBD" },
          ],
        },
      },
    }),
  };
  const spawned = onboardingSpawnGuidsFromSave(unfinished);
  assert.equal(spawned.has("9fb097"), true);
  assert.equal(spawned.has("9dbbbd"), true);
  assert.equal(spawned.has("e7a41c"), false);
  assert.equal(onboardingSpawnGuidsFromSave({
    LuaScriptState: JSON.stringify({
      connectionControls: { generatedSessionStart: true, deferSetXml: true, sessionStartJoin: false },
    }),
  }).size, 0);
  assert.equal(onboardingSpawnGuidsFromSave({ LuaScriptState: "{" }).size, 0);
  assert.equal(
    formatOnboardingSpawnSkip([{ job: "soundscapeBundles", guid: "9fb097" }]),
    "1 object is created during onboarding and is not in this save yet: 9fb097 (soundscapeBundles). The build will continue. Its cloud link is written the next time that object is already in the save.",
  );
});

test("parseCli accepts job lists and push flags", () => {
  const cli = parseCli(["--job", "a,b", "--dry-run", "--no-push"]);
  assert.deepEqual(cli.jobFilter, ["a", "b"]);
  assert.equal(cli.dryRun, true);
  assert.equal(cli.noPush, true);
});
