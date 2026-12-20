"use strict";

// A build reads all twelve header-first ranges once. Never use gviz here: its
// majority-column typing discards mixed numbers, booleans, X, and ~.
const fs = require("node:fs");
const path = require("node:path");
const { parseCsv, escapeLuaString } = require("./skyboxes_sheet_csv.js");
const contract = require("../../Chronicle Data/Spreadsheet Export Contract.json");
const { writeAtomic: replaceAtomic } = require("./google_sheet_fetch.js");
function writeAtomic(file, contents) { fs.mkdirSync(path.dirname(file), { recursive: true }); replaceAtomic(file, contents); }
const root = path.resolve(__dirname, "../../..");
const defaultSnapshotPath = path.join(root, ".dev/storyteller-dashboard/data/sheet-exports.json");
const identifier = /^[A-Za-z_][A-Za-z0-9_]*$/;
const list = (text) => String(text || "").split(",").map(s => s.trim()).filter(Boolean);
const unusedMarker = (text) => {
  const value = String(text || "").trim();
  return value === "" || value === "~" || /^n\/a$/i.test(value);
};
const memoriamPeriods = row => list(row["Memoriam Periods"]).filter(period => !unusedMarker(period));
const portraitOwners = row => list(row["Has Portrait"]).filter(owner => !unusedMarker(owner));
const playerKeys = new Set(["lordLucien", "rashid", "aishe", "fomorach", "blackCaesar"]);
const portraitRecipients = new Set([...playerKeys, "coterie"]);
const bool = (text, label, blank = false) => {
  if (text === "" && blank) return false;
  if (!/^(TRUE|FALSE)$/i.test(text)) throw new Error(`${label}: expected TRUE or FALSE, got ${JSON.stringify(text)}`);
  return text.toUpperCase() === "TRUE";
};
const rowsOf = (snapshot, name) => snapshot.tables[`EXPORT_${name}`];
const records = (rows) => rows.slice(1).map(row => Object.fromEntries(rows[0].map((key, i) => [key, row[i] || ""]))).filter(row => {
  const identity = row["API Key"] || row.Key || row.Index || row["Compulsion Key"] || row.Discipline || row.Month || row["Project Key"] || "";
  return !/^n\/a$/i.test(String(identity).trim());
});
const dataOf = (snapshot, name) => records(rowsOf(snapshot, name));
const namedRows = snapshot => dataOf(snapshot, "CHARACTERS_NAMED").filter(row =>
  bool(row["Is PC"], row["API Key"]) || bool(row["In Catalog"], row["API Key"]) || memoriamPeriods(row).length > 0);
const csvOf = (snapshot, name) => rowsOf(snapshot, name).map(row => row.map(v => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n");

function parseExport(csv, spec) {
  if (/^\s*(?:<!doctype|<html|\)\]\}')/i.test(csv)) throw new Error(`${spec.name}: received HTML/login instead of CSV`);
  const rows = parseCsv(csv).filter(row => row.some(cell => {
    const value = cell.trim();
    return value !== "" && !/^n\/a$/i.test(value);
  }));
  if (JSON.stringify(rows[0]) !== JSON.stringify(spec.headers)) throw new Error(`${spec.name}: headers differ from Spreadsheet Export Contract.json`);
  if (rows.length < 2) throw new Error(`${spec.name}: no data rows`);
  for (const [i, row] of rows.entries()) {
    if (row.length !== spec.headers.length) throw new Error(`${spec.name}: row ${i + 1} has ${row.length} fields, expected ${spec.headers.length}`);
    for (const cell of row) if (/^#(?:REF!|N\/A|VALUE!|ERROR!|DIV\/0!|NAME\?|NUM!|SPILL!)/.test(cell.trim())) throw new Error(`${spec.name}: formula error at row ${i + 1}: ${cell}`);
  }
  return rows;
}

function validateSnapshot(snapshot, { includeComplications = true } = {}) {
  if (snapshot.version !== 1 || !snapshot.tables) throw new Error("Unsupported spreadsheet snapshot");
  const expected = new Set(contract.exports.map(spec => spec.name));
  for (const name of Object.keys(snapshot.tables)) {
    if (!expected.has(name)) throw new Error(`Unexpected export table ${name}`);
  }
  // Revalidate saved snapshots as strictly as downloads; never trust an old cache.
  for (const spec of contract.exports) {
    if (!includeComplications && spec.name === "EXPORT_COMPLICATIONS") continue;
    const rows = snapshot.tables[spec.name];
    if (!Array.isArray(rows)) throw new Error(`Snapshot missing ${spec.name}`);
    parseExport(rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"), spec);
  }
  const named = dataOf(snapshot, "CHARACTERS_NAMED");
  const generic = dataOf(snapshot, "CHARACTERS_GENERIC");
  const all = new Map();
  const addKey = (key, label, value) => {
    if (!identifier.test(key)) throw new Error(`${label}: invalid identifier ${key}`);
    if (all.has(key)) throw new Error(`${label}: duplicate identity ${key}`);
    all.set(key, value);
  };
  for (const row of named) {
    const key = row["API Key"];
    addKey(key, "Named characters", row);
    const isPC = bool(row["Is PC"], key);
    if (isPC && !playerKeys.has(key)) throw new Error(`${key}: unexpected PC key`);
    if (row.Type !== "Named NPC" || !row.Name) throw new Error(`${key}: invalid Type or missing Name`);
    bool(row["In Catalog"], key);
    if (bool(row["Has Figurine"], key) && row["Figurine Filename"] !== `npc_${key}.webp`) {
      throw new Error(`${key}: expected figurine filename npc_${key}.webp`);
    }
  }
  for (const row of named) {
    const key = row["API Key"], parentKey = row["Variant Of"];
    const parent = parentKey ? all.get(parentKey) : null;
    if (parentKey && (!parent || parent["Variant Of"] || !key.startsWith(parentKey + "_") || key.length === parentKey.length + 1 || bool(row["Is PC"], key))) {
      throw new Error(`${key}: variant must be an NPC named ${parentKey}_<distinction> with a non-variant parent`);
    }
    const owners = portraitOwners(row);
    if (owners.some(owner => !portraitRecipients.has(owner)) || new Set(owners).size !== owners.length) {
      throw new Error(`${key}: invalid or duplicate portrait recipient`);
    }
    if (owners.length && row["Portrait Filename"] !== `npcPortrait_${key}.webp` &&
        !(parent && portraitOwners(parent).length && row["Portrait Filename"] === parent["Portrait Filename"])) {
      throw new Error(`${key}: expected own or inherited portrait filename`);
    }
  }
  const figures = new Map(), pairs = new Set();
  const figureFields = ["Label", "In Catalog", "Years Active", "Locations Active", "Memoriam Periods", "Tags", "Has Figurine", "Figurine Filename"];
  for (const row of generic) {
    const key = row["API Key"], pair = `${key}/${row.Tier}`;
    if (pairs.has(pair)) throw new Error(`Generic characters: duplicate ${pair}`);
    pairs.add(pair);
    bool(row["In Catalog"], pair);
    const tiers = row.Kind === "Vampire" ? ["Average", "Gifted", "Deadly", "Superhuman"] : ["Weak", "Average", "Gifted", "Deadly"];
    if (!tiers.includes(row.Tier) || !row.Label) throw new Error(`${pair}: missing label or unsupported tier`);
    if (!/_\d{2}$/.test(key) || !bool(row["Has Figurine"], pair) || row["Figurine Filename"] !== `npc_${key}.webp`) {
      throw new Error(`${pair}: expected two-digit figure key and figurine filename npc_${key}.webp`);
    }
    const first = figures.get(key);
    if (first && figureFields.some(f => first[f] !== row[f])) throw new Error(`${pair}: inconsistent figure metadata across tiers`);
    if (!first) { addKey(key, "Generic characters", row); figures.set(key, row); }
  }
  for (const name of ["LOCATIONS_DISTRICTS", "LOCATIONS_SITES", "MEMORIAM", "SKYBOXES"]) {
    const seen = new Set();
    for (const row of dataOf(snapshot, name)) {
      if (!identifier.test(row.Key) || seen.has(row.Key)) throw new Error(`${name}: invalid or duplicate Key ${row.Key}`);
      seen.add(row.Key);
    }
  }
  for (const row of dataOf(snapshot, "SKYBOXES")) if (row.Filename !== `skybox_${row.Key}.jpg`) throw new Error(`${row.Key}: Filename must match the keyed cloud job (skybox_${row.Key}.jpg)`);
  const districts = new Set(dataOf(snapshot, "LOCATIONS_DISTRICTS").map(r => r.Key));
  const skyboxes = new Set(dataOf(snapshot, "SKYBOXES").map(r => r.Key));
  for (const row of dataOf(snapshot, "LOCATIONS_SITES")) {
    if (row.District && !districts.has(row.District)) throw new Error(`${row.Key}: unknown District ${row.District}`);
    if (row["Skybox Key"] && !skyboxes.has(row["Skybox Key"])) throw new Error(`${row.Key}: unknown Skybox Key`);
    for (const field of ["Is Outdoors", "Top Fog", "Unique?", "Is Silent?"]) bool(row[field], `${row.Key}/${field}`);
    if (row["Weather Ducking"] === "" || !(Number(row["Weather Ducking"]) >= 0 && Number(row["Weather Ducking"]) <= 1)) throw new Error(`${row.Key}: invalid Weather Ducking`);
  }
  // Applicability can include a source period which has not been approved for export.
  // Retain these assignments and report them; never invent a playable period.
  const periods = new Set(dataOf(snapshot, "MEMORIAM").map(r => r.Key));
  snapshot.warnings = [...new Set([...namedRows(snapshot), ...generic].flatMap(row => memoriamPeriods(row).filter(p => !periods.has(p)).map(p => `${row["API Key"]}: Memoriam period ${p} is not approved/exported; assignment retained`)))];
  compulsions(snapshot);
  npcProjectEvents(snapshot);
  areasOfFocus(snapshot);
  return snapshot;
}

function areasOfFocus(snapshot) {
  const seen = new Set();
  for (const row of dataOf(snapshot, "AREAS_OF_FOCUS")) {
    const label = String(row["Area of Focus"] || "").trim();
    const key = String(row["Area of Focus Key"] || "").trim();
    if (!label) throw new Error("Areas of Focus: missing Area of Focus label");
    if (!key) throw new Error(`Areas of Focus: missing key for ${JSON.stringify(label)}`);
    if (seen.has(key)) throw new Error(`Areas of Focus: duplicate key ${JSON.stringify(key)}`);
    seen.add(key);
  }
  return seen;
}

const chronicleMonths = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function parseChronicleDate(text, label) {
  const match = String(text || "").trim().match(/^([A-Za-z]+)\.?\s+(\d{1,2}),\s+(\d{4})$/);
  const month = match ? chronicleMonths[match[1].slice(0, 3).toLowerCase()] : 0;
  const day = match ? Number(match[2]) : 0;
  const year = match ? Number(match[3]) : 0;
  if (!month || day < 1 || day > 31 || year < 1) throw new Error(`${label}: expected a chronicle date like "Aug. 31, 2026", got ${JSON.stringify(text)}`);
  return { year, month, day };
}
const npcProjectSharedFields = ["Owner Key", "Project Goal", "Ambition Served", "Rewards for Looting", "Means of Hijacking", "After Completion", "Project Notes", "Start Date", "End Date", "Increment Num", "Increment Unit"];
function npcProjectEvents(snapshot) {
  const named = new Set(dataOf(snapshot, "CHARACTERS_NAMED").map(row => row["API Key"]));
  const byProject = new Map();
  for (const row of dataOf(snapshot, "NPC_PROJECT_EVENTS")) {
    const project = row["Project Key"];
    const eventNum = Number(row["Event Num"]);
    if (!identifier.test(project)) throw new Error(`NPC project events: invalid Project Key ${JSON.stringify(project)}`);
    if (!Number.isInteger(eventNum) || eventNum < 1 || eventNum > 4) throw new Error(`${project}: Event Num must be 1–4, got ${JSON.stringify(row["Event Num"])}`);
    if (!named.has(row["Owner Key"])) throw new Error(`${project}: unknown Owner Key ${JSON.stringify(row["Owner Key"])}`);
    parseChronicleDate(row["Event Date"], `${project}/${eventNum} Event Date`);
    parseChronicleDate(row["Start Date"], `${project} Start Date`);
    parseChronicleDate(row["End Date"], `${project} End Date`);
    if (!row["Event Summary"] || !row["Event Description"] || !row["The Lead"] || !row["Project Goal"]) {
      throw new Error(`${project}/${eventNum}: missing event or project text`);
    }
    if (!byProject.has(project)) byProject.set(project, []);
    const events = byProject.get(project);
    if (events.some(existing => Number(existing["Event Num"]) === eventNum)) throw new Error(`${project}: duplicate Event Num ${eventNum}`);
    const first = events[0];
    if (first && npcProjectSharedFields.some(field => first[field] !== row[field])) {
      throw new Error(`${project}: shared project fields differ across events`);
    }
    events.push(row);
  }
  for (const [project, events] of byProject) {
    if (events.length !== 4) throw new Error(`${project}: needs events 1–4`);
  }
  return byProject;
}

function exportUrl(name) {
  return `https://docs.google.com/spreadsheets/d/${contract.spreadsheetId}/export?format=csv&gid=${contract.sheetId}&range=${encodeURIComponent(name)}`;
}
async function fetchSnapshot(options = {}) {
  await require("./locations_soundscape_map.js").loadSoundscapeLabelMap();
  const exports = contract.exports.filter(spec => options.includeComplications !== false || spec.name !== "EXPORT_COMPLICATIONS");
  const entries = await Promise.all(exports.map(async spec => {
    let csv;
    if (process.env.TR_EXPORT_CSV_DIR) csv = fs.readFileSync(path.join(process.env.TR_EXPORT_CSV_DIR, `${spec.name}.csv`), "utf8");
    else {
      const response = await fetch(exportUrl(spec.name), { cache: "no-store", signal: AbortSignal.timeout(60000), redirect: "follow" });
      if (!response.ok) throw new Error(`${spec.name}: HTTP ${response.status}`);
      csv = await response.text();
    }
    return [spec.name, parseExport(csv, spec)];
  }));
  const snapshot = validateSnapshot({ version: 1, fetchedAt: new Date().toISOString(), spreadsheetId: contract.spreadsheetId, tables: Object.fromEntries(entries) }, options);
  require("./validate_export_data.js").validateExportData(snapshot, options);
  return snapshot;
}
const pendingSnapshots = new Map();
function loadSnapshot() {
  return loadExportSnapshot(true);
}

function loadDashboardSnapshot() {
  return loadExportSnapshot(false);
}

function loadExportSnapshot(includeComplications) {
  const existing = pendingSnapshots.get(includeComplications);
  if (existing) return existing;
  const options = { includeComplications };
  const pending = (async () => {
    await require("./locations_soundscape_map.js").loadSoundscapeLabelMap();
    if (process.env.TR_EXPORT_SNAPSHOT) {
      const snapshot = validateSnapshot(JSON.parse(fs.readFileSync(process.env.TR_EXPORT_SNAPSHOT, "utf8")), options);
      require("./validate_export_data.js").validateExportData(snapshot, options);
      return snapshot;
    }
    return fetchSnapshot(options);
  })();
  pendingSnapshots.set(includeComplications, pending);
  return pending;
}
const q = value => `"${escapeLuaString(String(value))}"`;
function uniqueCharacters(snapshot) {
  const out = {};
  for (const row of namedRows(snapshot)) {
    const key = row["API Key"];
    out[key] = {
      name: key, fullName: row.Name, isPC: bool(row["Is PC"], key), catalog: bool(row["In Catalog"], key),
      werewolf: row.Kind === "Werewolf", filename: bool(row["Has Figurine"], key) ? row["Figurine Filename"] : "",
      portraitAsset: portraitOwners(row).length ? row["Portrait Filename"].replace(/\.webp$/, "") : "",
      variantOfUnique: row["Variant Of"],
    };
  }
  return out;
}
function renderUniqueLua(snapshot) {
  const lines = ["-- Generated by npm run characters:import from EXPORT_CHARACTERS_NAMED. DO NOT EDIT.", "local Characters = {"];
  for (const [key, value] of Object.entries(uniqueCharacters(snapshot)).sort(([a], [b]) => a.localeCompare(b))) lines.push(`  ${key} = { ${Object.entries(value).map(([k, v]) => `${k} = ${typeof v === "boolean" ? v : q(v)}`).join(", ")} },`);
  return lines.concat("}", "return Characters", "").join("\n");
}
function renderPortraitLua(snapshot) {
  const lines = ["-- Generated from EXPORT_CHARACTERS_NAMED. DO NOT EDIT.", "return {"];
  for (const row of dataOf(snapshot, "CHARACTERS_NAMED")) {
    const owners = portraitOwners(row);
    if (!owners.length) continue;
    const name = row["Portrait Filename"].replace(/\.webp$/, "");
    lines.push(`  [${q(row["API Key"])}] = { ${owners.map(owner => `[${q(owner)}] = ${q(name)}`).join(", ")} },`);
  }
  return lines.concat("}", "").join("\n");
}
function genericFigures(snapshot) {
  const figures = new Map();
  for (const row of dataOf(snapshot, "CHARACTERS_GENERIC")) {
    const key = row["API Key"];
    if (!figures.has(key)) figures.set(key, {
      key, label: row.Label, tags: row.Tags, filename: row["Figurine Filename"], catalog: bool(row["In Catalog"], key),
      location: row["Locations Active"], year: row["Years Active"], periods: memoriamPeriods(row), tiers: [],
    });
    figures.get(key).tiers.push(row.Tier.toLowerCase());
  }
  return [...figures.values()];
}
function renderGenericLua(snapshot) {
  const lines = ["-- Generated by npm run characters:import from EXPORT_CHARACTERS_GENERIC. DO NOT EDIT.", "local Generics = {"];
  for (const row of genericFigures(snapshot).sort((a,b) => a.key.localeCompare(b.key))) lines.push(`  ${row.key} = { label = ${q(row.label)}, filename = ${q(row.filename)}, catalog = ${row.catalog} },`);
  return lines.concat("}", "return Generics", "").join("\n");
}
function memoriamFigures(snapshot) {
  const named = namedRows(snapshot).filter(row => !bool(row["Is PC"], row["API Key"]) && memoriamPeriods(row).length).map(row => ({
    filename: bool(row["Has Figurine"], row["API Key"]) ? row["Figurine Filename"] : "",
    key: row["API Key"], label: row.Name, location: row["Locations Active"], year: row["Years Active"],
    variantOfUnique: row["Variant Of"], isGeneric: false, tags: "", periods: memoriamPeriods(row), catalog: bool(row["In Catalog"], row["API Key"]),
  }));
  const generic = genericFigures(snapshot).filter(row => row.periods.length).map(row => ({
    filename: row.filename, key: row.key, label: row.label, location: row.location, year: row.year,
    variantOfUnique: "", isGeneric: true, tags: row.tags, periods: row.periods, catalog: row.catalog,
  }));
  return [...named, ...generic];
}
function compulsions(snapshot) {
  const out = {}, clans = new Set();
  for (const row of dataOf(snapshot, "COMPULSIONS")) {
    const key = row["Compulsion Key"], card = Number(row.Card);
    if (!identifier.test(key) || !row.Name || !Number.isInteger(card) || card < 1 || card > 4) throw new Error(`Invalid Compulsion ${key}/${row.Card}`);
    const influence = { title: row["Influence Title"], description: row["Influence Description"] };
    if (!out[key]) {
      if (row.Clan && clans.has(row.Clan)) throw new Error(`Duplicate Compulsion clan ${row.Clan}`);
      if (row.Clan) clans.add(row.Clan);
      out[key] = { ...(row.Clan ? { clan: row.Clan } : {}), influence, variants: [] };
    }
    if ((out[key].clan || "") !== row.Clan || JSON.stringify(out[key].influence) !== JSON.stringify(influence)) throw new Error(`${key}: inconsistent Compulsion shared fields`);
    if (out[key].variants.some(v => v.card === card)) throw new Error(`${key}: duplicate card ${card}`);
    for (const field of ["Influence Title", "Influence Description", "Burden Title", "Burden Flavor", "Burden Description", "Catharsis Title", "Catharsis Description"]) if (!row[field]) throw new Error(`${key}/${card}: missing ${field}`);
    out[key].variants.push({ card, burden: { title: row["Burden Title"], flavor: row["Burden Flavor"], description: row["Burden Description"] }, catharsis: { title: row["Catharsis Title"], description: row["Catharsis Description"] } });
  }
  for (const [key, value] of Object.entries(out)) { if (value.variants.length !== 4) throw new Error(`${key}: needs cards 1–4`); value.variants.sort((a,b) => a.card-b.card); }
  return out;
}
module.exports = { contract, root, defaultSnapshotPath, list, bool, namedRows, portraitOwners, rowsOf, dataOf, csvOf, parseExport, parseChronicleDate, validateSnapshot, fetchSnapshot, loadSnapshot, loadDashboardSnapshot, exportUrl, uniqueCharacters, renderUniqueLua, renderGenericLua, renderPortraitLua, genericFigures, memoriamFigures, compulsions, npcProjectEvents, writeAtomic };
