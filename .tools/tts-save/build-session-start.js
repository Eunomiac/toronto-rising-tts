#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { parseArgs } = require("node:util");
const { bundleString } = require("luabundle");
const { loadCloudConfig, assertTtsClosed } = require("../tts-cloud/lib/cloud_config.js");
const { backupSaveBeforeWrite, findExistingConfig, writeAtomic } = require("../custom-ui-assets/lib/custom-ui-assets-save.js");
const { expandXmlFile } = require("../../.dev/scripts/embed_ui_global_xml_docs.js");
const { escapeLuaString } = require("../../.dev/scripts/lib/skyboxes_sheet_csv.js");
const { planSessionStart, assertReviewResolved, scanAssetUrls } = require("./session-start-assets.js");
const { loadReview } = require("./session-start-review.js");
const { inventory } = require("./export-join-assets.js");
const { selectPendingReviewRows, buildReviewRow } = require("./review-sheet-rows.js");
const { appendReviewRows } = require("./review-sheet-write.js");
const { ugcMatchKey } = require("../tts-cloud/lib/cloud_index.js");
const { readManifest } = require("../cloud-asset-sync.js");
const { assertStageBlock } = require("./stage-geometry.js");
const { packStagedObjects } = require("./stage-hidden-storage.js");

const root = path.resolve(__dirname, "../..");

function hasIncompleteOnboarding(state) {
  const controls = state.connectionControls ?? {};
  return Boolean(controls.sessionStartJoin || controls.joinXmlArmed || controls.joinColdPoolsActive ||
    controls.joinColdPoolsBackup || controls.joinXmlCustomAssetsBackup);
}

function readSourceState(save) {
  const state = JSON.parse(save.LuaScriptState);
  if (state.currentPhase !== "Intermission") throw new Error("Save the source in Intermission before building a session-start copy.");
  if (hasIncompleteOnboarding(state)) {
    throw new Error("Use a full save with all join stages completed as the source.");
  }
  return state;
}

function createSessionStart(save, plan, lua, xml) {
  const state = readSourceState(save);
  save = plan.source;
  state.connectionControls = {
    ...state.connectionControls,
    generatedSessionStart: true,
    sessionStartJoin: true,
    deferSetXml: true,
    deferConnectByColor: {},
    deferAutoSeatByColor: {},
    joinColdPoolsActive: true,
    joinColdPoolsBackup: {
      version: 1,
      entries: plan.objects.map(object => ({
        kind: object.GMNotes?.startsWith("SOUNDSCAPE_") ? "soundscape_emitter" : "asset_bundle",
        guid: object.GUID,
      })),
    },
  };
  state.debug = { ...state.debug, assumeConnected: false };
  state.closingIntermission = false;
  // A new session has no scene yet, so nobody is carried over as out of the scene.
  // Connection (absentFromSession) and an empty NPC chair stay as they were.
  const slots = state.sessionScene?.seatSlots;
  if (slots && typeof slots === "object") {
    for (const row of Object.values(slots)) {
      if (!row || typeof row !== "object" || row.absentFromSession === true || row.slotEmpty === true) continue;
      row.isPresent = true;
    }
    const mirrored = state.sessionScene.seatPresent;
    if (mirrored && typeof mirrored === "object") {
      for (const [key, row] of Object.entries(slots)) {
        if (!row || typeof row !== "object" || row.absentFromSession === true || row.slotEmpty === true) continue;
        if (Object.prototype.hasOwnProperty.call(mirrored, key)) mirrored[key] = true;
      }
    }
  }
  const packed = packStagedObjects(plan.retained);
  state.stagedObjects = packed.stagedObjects;
  state.connectionControls.sessionStartJoinStagedReady = false;
  return {
    ...save,
    SaveName: `${save.SaveName || "Toronto Rising"} — Session Start`,
    ObjectStates: packed.objectStates,
    LuaScript: lua,
    XmlUI: xml,
    LuaScriptState: JSON.stringify(state),
  };
}

function assertSessionStartSlot(source, output) {
  if (path.resolve(source).toLowerCase() === path.resolve(output).toLowerCase()) {
    throw new Error("The session-start slot must be separate from the main save.");
  }
  const stat = fs.lstatSync(output, { throwIfNoEntry: false });
  if (!stat) return;
  if (stat.isFile()) {
    const save = JSON.parse(fs.readFileSync(output, "utf8"));
    const controls = JSON.parse(save.LuaScriptState || "{}").connectionControls;
    if (controls?.generatedSessionStart === true) return;
  }
  throw new Error(`The session-start slot is occupied by an unrelated file. Move it before running FULL: ${output}`);
}

function writeJson(file, data, replace = false) {
  const dest = path.resolve(file);
  const tmp = path.join(path.dirname(dest), `.session-start-${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
    if (replace) fs.renameSync(tmp, dest);
    else fs.linkSync(tmp, dest);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

function renderRestoreProvider(objects) {
  const scripts = new Map();
  const quote = (value) => `"${escapeLuaString(value).replace(/[\x00-\x1f\x7f]/g, char => `\\${String(char.charCodeAt(0)).padStart(3, "0")}`)}"`;
  const records = objects.map((object) => {
    const data = { ...object };
    const fields = [];
    for (const field of ["LuaScript", "LuaScriptState", "XmlUI"]) {
      if (typeof data[field] !== "string") continue;
      if (!scripts.has(data[field])) scripts.set(data[field], scripts.size + 1);
      fields.push(`${field} = ${scripts.get(data[field])}`);
      delete data[field];
    }
    return `  [${quote(object.GUID)}] = { ${quote(JSON.stringify(data))}, { ${fields.join(", ")} } },`;
  });
  return [
    "do", "local scripts = {",
    ...[...scripts.keys()].map(script => `  ${quote(script)},`),
    "}", "local records = {", ...records, "}",
    "function GlobalSessionStartRestoreData(guid)",
    "  local record = assert(records[guid], 'Missing deferred object data for ' .. tostring(guid))",
    "  local data = JSON.decode(record[1])",
    "  for field, index in pairs(record[2]) do data[field] = scripts[index] end",
    "  return data",
    "end", "end", "",
  ].join("\n");
}

function bundleGlobal(objects) {
  const resolveModule = (name) => ["ttslua", "lua"]
    .map(ext => path.join(root, `${name.replaceAll(".", "/")}.${ext}`)).find(file => fs.existsSync(file)) ?? null;
  const entry = renderRestoreProvider(objects) + 'require("core.global_script")\n';
  // Keep the luabundle metadata comment. Without it, tools cannot tell this script is
  // already a bundle and will treat the whole payload as Global's source.
  return bundleString(entry, { rootModuleName: "__root", resolveModule });
}

const urlKey = (url) => ugcMatchKey(url) ?? url;

async function publishPendingReview(plan, review, dryRun) {
  const { assetsDir } = loadCloudConfig();
  const ledgerPath = path.join(assetsDir, ".cloud-ledger.json");
  const ledger = fs.existsSync(ledgerPath) ? JSON.parse(fs.readFileSync(ledgerPath, "utf8")) : { files: {} };
  const rows = inventory(plan.source, readManifest(), ledger, (file) => fs.existsSync(path.join(assetsDir, file)));
  const skyKey = plan.report.retainedSkybox ? urlKey(plan.report.retainedSkybox) : null;
  const skyRefs = skyKey ? (scanAssetUrls(plan.source).get(skyKey) ?? []) : [];
  const skip = plan.report.inheritedDecisions.map((item) => urlKey(item.url));
  if (skyKey && skyRefs.every((ref) => ref.path.length === 1 && ref.path[0] === "SkyURL")) skip.push(skyKey);
  const pending = selectPendingReviewRows(rows, review.csv, skip);
  // Unreviewed URLs can already have blank Manual-decision rows on the sheet.
  // Pending means "no row yet" — it is normally a subset of unreviewed, not equal.
  if (pending.length > plan.report.unreviewedUrls) {
    throw new Error(
      `Review sheet selection found ${pending.length} assets to append, but the session-start report only has ${plan.report.unreviewedUrls} without a decision.`
    );
  }
  if (pending.length < plan.report.unreviewedUrls) {
    console.log(
      `${plan.report.unreviewedUrls - pending.length} current asset URL(s) already have Integrated assets rows with a blank Manual decision; ${pending.length} still need a new row.`
    );
  }
  if (!pending.length) {
    console.log("Every current asset URL already has a review row.");
    return;
  }
  const names = pending.map((row) => row[12] || row[0]);
  if (dryRun) {
    console.log(`Would add ${pending.length} assets that need a decision to Integrated assets.`);
    return;
  }
  const result = await appendReviewRows(pending.map(buildReviewRow));
  if (!result.configured) {
    console.warn(`[session-start] ${pending.length} assets need a decision and were not added to Integrated assets. Deploy .tools/tts-save/asset-review-apps-script/Code.gs and set ASSET_REVIEW_WRITE_URL and ASSET_REVIEW_WRITE_SECRET in .dev/storyteller-dashboard/.env.`);
    for (const name of names.slice(0, 8)) console.warn(`  ${name}`);
    if (names.length > 8) console.warn(`  … and ${names.length - 8} more`);
    return;
  }
  console.log(`Added ${result.appended} assets that need a decision to Integrated assets, starting at row ${result.startRow}.`);
}

function pendingReviewPlan(save) {
  const urls = scanAssetUrls(save);
  const sky = typeof save.SkyURL === "string" ? save.SkyURL : "";
  let unreviewedUrls = 0;
  for (const [, references] of urls) {
    if (references.some((ref) => !(ref.path.length === 1 && ref.path[0] === "SkyURL"))) unreviewedUrls++;
  }
  return {
    source: save,
    report: { retainedSkybox: sky || null, inheritedDecisions: [], unreviewedUrls },
  };
}

function fullOptions() {
  const { saveFile: source, savesDir } = loadCloudConfig();
  const output = path.join(savesDir, "TS_Save_9001.json");
  return { source, output, report: path.join(root, ".dev", "build-logs", "session-start-report.json") };
}

async function main() {
  let { values } = parseArgs({ options: {
    decisions: { type: "string" }, source: { type: "string" }, output: { type: "string" },
    report: { type: "string" }, "dry-run": { type: "boolean" },
    full: { type: "boolean" }, "full-preflight": { type: "boolean" },
  } });
  const replace = values.full === true;
  const preflight = values["full-preflight"] === true;
  if (replace || preflight) {
    if (Object.keys(values).length !== 1) throw new Error("Pass the FULL session-start mode by itself.");
    values = fullOptions();
  }
  if (values["dry-run"] ? values.output : !values.output) {
    throw new Error("Usage: npm run tts-save:session-start -- (--dry-run | --output <new-save.json>) [--source <save.json>] [--report <new-report.json>] [--decisions <explicit-offline-review.csv>]");
  }
  const source = path.resolve(values.source ?? loadCloudConfig().saveFile);
  const sourceText = fs.readFileSync(source, "utf8");
  const save = JSON.parse(sourceText);
  const review = await loadReview({ decisionsFile: values.decisions,
    snapshotFile: replace || preflight ? process.env.TR_SESSION_START_REVIEW_SNAPSHOT : undefined, preflight });
  const { decisions } = review;
  assertReviewResolved(decisions);
  console.log(`Loaded ${decisions.size} reviewed asset decisions from ${review.fetchedAt ? "Integrated assets (Google Sheets)" : review.source}.`);
  if ((replace || preflight) && hasIncompleteOnboarding(JSON.parse(save.LuaScriptState))) {
    const reason = "The source save has unfinished onboarding; complete it or restore a full source before generating a session-start copy.";
    console.warn(`[session-start] SKIP ${preflight ? "session-start preflight" : "session-start generation"}: ${reason} ${preflight ? "FULL imports and asset tooling will continue." : "TS_Save_9001.json was not refreshed."}`);
    if (replace) {
      fs.mkdirSync(path.dirname(values.report), { recursive: true });
      writeJson(values.report, { status: "skipped", reason, source, reviewSource: review.source, reviewFetchedAt: review.fetchedAt }, true);
    }
    return;
  }
  if (replace || preflight) assertSessionStartSlot(source, values.output);
  const stageGuid = fs.readFileSync(path.join(root, "lib", "guids.ttslua"), "utf8").match(/STAGE_BOARD\s*=\s*"([0-9a-f]{6})"/i)?.[1];
  if (!stageGuid) throw new Error("Missing G.GUIDS.STAGE_BOARD.");
  assertStageBlock(save.ObjectStates.find(object => object.GUID === stageGuid));
  if (preflight) {
    readSourceState(save);
    return;
  }
  if (decisions.size === 0) {
    console.log("Integrated assets has no saved decisions, so the session-start copy was left unchanged.");
    if (!values.decisions && review.fetchedAt) {
      await publishPendingReview(pendingReviewPlan(save), review, values["dry-run"] === true);
    }
    return;
  }
  const plan = planSessionStart(save, decisions, readManifest());
  if (plan.objects.some(object => object.GMNotes === "SOUNDSCAPE_MUSIC_THEME")) {
    throw new Error("The theme loop emitter must stay in the session-start save. Leave tr_soundscape_music_theme unmarked, or set its review decision to Keep. Do not mark it Prune.");
  }
  const { report } = plan;
  const reportData = { source, reviewSource: review.source, reviewFetchedAt: review.fetchedAt,
    ...report, restoredObjects: plan.objects.map(({ GUID, Nickname }) => ({ guid: GUID, name: Nickname })) };
  const copy = values.output && createSessionStart(save, plan, bundleGlobal(plan.objects),
    expandXmlFile(root, path.join(root, "ui", "Global.xml"), new Set()));
  if (replace && report.forcePurgedReferences) {
    assertTtsClosed("applying ForcePurge to the main save");
    if (fs.readFileSync(source, "utf8") !== sourceText) throw new Error("The main save changed during generation. Run FULL again.");
    backupSaveBeforeWrite(source, { ...findExistingConfig().config, backupBeforeWrite: true });
    writeAtomic(source, JSON.stringify(plan.source, null, 2) + "\n");
    console.log(`ForcePurge removed ${report.forcePurgedReferences} URL references and ${report.forcePurgedRegistrations} registrations from the main save.`);
  }
  if (values.report) {
    if (replace) fs.mkdirSync(path.dirname(values.report), { recursive: true });
    writeJson(values.report, reportData, replace);
  }
  if (copy) {
    if (replace) assertSessionStartSlot(source, values.output);
    writeJson(values.output, copy, replace);
    console.log(`Wrote session-start copy to ${path.resolve(values.output)}.`);
  }
  console.log(`Asset URLs ${report.distinctAssetUrls.before} → ${report.distinctAssetUrls.after}; top-level objects ${report.topLevelObjects.before} → ${report.topLevelObjects.after}.`);
  console.log(`${values["dry-run"] ? "Would remove" : "Removed"} ${report.pruned.length} reviewed bundle URLs from the session-start save (${plan.objects.length} objects); these will load during staged onboarding.`);
  if (report.stalePrune?.length) {
    console.log(`Skipped ${report.stalePrune.length} historical Prune row(s) no longer present as live ObjectStates CustomAssetbundle URLs: ${report.stalePrune.map(row => row.label || row.url).join(" | ")}`);
  }
  console.log(`Known download size of those bundles: ${report.deferredKnownBytes.toLocaleString("en-CA")} bytes; ${report.deferredUnknownSizes} URLs have an unknown size.`);
  if (!replace && report.forcePurgedReferences) console.log(`ForcePurge ${values["dry-run"] ? "would remove" : "removed"} ${report.forcePurgedReferences} URL references and ${report.forcePurgedRegistrations} registrations${values["dry-run"] ? "" : " from the output copy"}.`);
  if (!preflight && !values.decisions && review.fetchedAt) await publishPendingReview(plan, review, values["dry-run"] === true);
  if (report.retainedSkybox) console.log("Kept the active skybox automatically (SkyURL).");
  if (report.inheritedDecisions.length) console.log(`Reused existing decisions for ${report.inheritedDecisions.length} replaced Cloud asset(s) at the same job paths.`);
  console.log(`Left ${report.purge.length} Purge and ${report.investigate.length} Investigate decisions for dependency review, plus ${report.unreviewedUrls} current URLs without a decision.`);
}

if (require.main === module) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { assertSessionStartSlot, createSessionStart, renderRestoreProvider, writeJson, hasIncompleteOnboarding, pendingReviewPlan };
