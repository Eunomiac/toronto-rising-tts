/**
 * Toronto Rising — NPC stat write-back for the Storyteller Dashboard.
 *
 * Bound to the Toronto Rising sheet (Extensions → Apps Script) and deployed as a web app. The dashboard's build
 * POSTs only changed cells, with the expected Sheet contents. Generic figures share profile rows.
 *
 * Setup: Project Settings → Script properties → SECRET = the NPC_SHEET_WRITE_SECRET value in
 * .dev/storyteller-dashboard/.env. Source: .dev/storyteller-dashboard/scripts/npc-stats/apps-script/Code.gs.
 *
 * Request body (JSON):
 *   { "secret": "…", "action": "ping" }
 *   { "secret": "…", "action": "merge", "dryRun": false,
 *     "rows": [ { "key": "<API key>", "expected": { "<header>": "<old value>" }, "cells": { "<header>": "<value>" | <number> } } ] }
 * Reply (JSON): { "ok": true, … } or { "ok": false, "error": "…" }.
 */

var TAB = "CHARACTERS";
var KEY_HEADER = "API Key";
var WRITABLE = [
  "Kind", "Clan", "Generation", "Rank", "Blood Potency", "Humanity", "Difficulty", "Health", "Willpower",
  "Phy", "Soc", "Men", "Pow", "Exceptional Pools", "Attacks", "Powers", "Advantages", "RP Notes"
];

function doGet() {
  return reply({ ok: false, error: "POST only." });
}

function doPost(e) {
  try {
    var body = JSON.parse(e && e.postData ? e.postData.contents : "{}");
    var secret = PropertiesService.getScriptProperties().getProperty("SECRET");
    if (!secret) {
      return reply({ ok: false, error: "The SECRET script property is not set." });
    }
    if (body.secret !== secret) {
      return reply({ ok: false, error: "Wrong secret." });
    }
    if (body.action === "ping") {
      return reply(ping());
    }
    if (body.action === "merge") {
      var lock = LockService.getScriptLock();
      lock.waitLock(30000);
      try {
        return reply(write(body.rows || [], body.dryRun === true));
      } finally {
        lock.releaseLock();
      }
    }
    return reply({ ok: false, error: "Unknown action: " + body.action });
  } catch (error) {
    return reply({ ok: false, error: String(error && error.stack ? error.stack : error) });
  }
}

function reply(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

function headerName(cell) {
  return String(cell).replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

// Use the authoring tabs, never a formula output. All indexes are rebuilt under the script lock.
function layout(tab, fields, keyOf) {
  var sheet = SpreadsheetApp.getActive().getSheetByName(tab);
  if (!sheet) throw new Error("No tab named " + tab);
  var data = sheet.getDataRange().getDisplayValues();
  var headers = data[0].map(headerName);
  var columns = Object.create(null);
  fields.forEach(function(label) {
    var i = headers.indexOf(headerName(label));
    if (i < 0) throw new Error(tab + " is missing " + label);
    columns[label] = i;
  });
  var rows = Object.create(null);
  for (var i = 1; i < data.length; ++i) {
    var key = keyOf(data[i], columns);
    if (!key) continue;
    if (rows[key]) throw new Error(tab + " duplicate key " + key);
    rows[key] = i + 1;
  }
  return { sheet: sheet, data: data, columns: columns, rows: rows };
}

function layouts() {
  function api(row, cols) { return row[cols[KEY_HEADER]].trim(); }
  var genericFields = WRITABLE.filter(function(h) { return h !== "Generation" && h !== "Advantages"; });
  return {
    named: layout(TAB, [KEY_HEADER, "Variant Of", "Is PC"].concat(WRITABLE), api),
    figures: layout("GENERICS", [KEY_HEADER, "Stat Profile"], api),
    profiles: layout("STAT PROFILES", ["Profile Key", "Tier"].concat(genericFields), function(row, cols) {
      var profile = row[cols["Profile Key"]].trim();
      return profile && profile + "/" + row[cols.Tier].trim().toLowerCase();
    })
  };
}

function ping() {
  return { ok: true, version: 2, tab: TAB, keys: Object.keys(layouts().named.rows).length, missingHeaders: [] };
}

function write(updates, dryRun) {
  var tabs = layouts();
  var planned = Object.create(null);
  var changes = [];
  updates.forEach(function(update) {
    var found = tabs.named;
    var key = update.key;
    if (update.tier) {
      var figure = tabs.figures.rows[key];
      if (!figure) throw new Error("Unknown generic figure " + key);
      key = tabs.figures.data[figure - 1][tabs.figures.columns["Stat Profile"]].trim() + "/" + update.tier;
      found = tabs.profiles;
    }
    var row = found.rows[key];
    if (!row) throw new Error("No authoring row for " + key);
    if (!update.tier && found.data[row - 1][found.columns["Is PC"]] === "TRUE") throw new Error("Cannot edit a PC");
    Object.keys(update.cells).forEach(function(label) {
      var col = found.columns[label];
      var after = update.cells[label];
      if (WRITABLE.indexOf(label) < 0 || col === undefined || !["number", "string"].includes(typeof after)) {
        throw new Error(key + ": invalid field " + label);
      }
      if (typeof after === "string" && after.startsWith("=")) throw new Error("Unexpected formula in " + label);
      var cell = found.sheet.getRange(row, col + 1);
      var before = cell.getDisplayValue();
      var effective = before;
      if (!update.tier && !before) {
        var parent = found.rows[found.data[row - 1][found.columns["Variant Of"]]];
        if (parent) effective = found.sheet.getRange(parent, col + 1).getDisplayValue();
      }
      var id = (update.tier ? "STAT PROFILES" : TAB) + "/" + key + "/" + label;
      if (id in planned && planned[id].after !== after) {
        throw new Error(id + ": two Dashboard edits to one profile. " + JSON.stringify([planned[id].after, after]) + " | Sheet = " + JSON.stringify(effective));
      }
      if (String(after) === effective) return;
      if (cell.getFormula() || effective !== update.expected[label]) {
        throw new Error(id + " conflict. Dashboard = " + JSON.stringify(after) + " | Sheet = " + JSON.stringify(effective));
      }
      planned[id] = { cell: cell, key: key, column: label, before: before, after: after };
    });
  });
  // Validate every target before the first mutation, including aliases of shared profiles.
  Object.keys(planned).forEach(function(id) {
    var edit = planned[id];
    var cell = edit.cell;
    delete edit.cell;
    changes.push(edit);
    if (dryRun) return;
    if (typeof edit.after === "string") cell.setNumberFormat("@");
    cell.setValue(edit.after);
  });
  if (!dryRun) SpreadsheetApp.flush();
  return { ok: true, dryRun: dryRun, changes: changes };
}
