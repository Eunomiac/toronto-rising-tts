"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { DEFAULT_GUIDS } = require("../tts-save/inject-csheet-npc-sheets.js");

const root = path.join(__dirname, "../..");

test("G.GUIDS.CSHEET_NPC_* match inject defaults", () => {
  const guids = fs.readFileSync(path.join(root, "lib/guids.ttslua"), "utf8");
  for (const [color, guid] of Object.entries(DEFAULT_GUIDS)) {
    const re = new RegExp(`CSHEET_NPC_${color}\\s*=\\s*"${guid}"`);
    assert.match(guids, re, `CSHEET_NPC_${color}`);
  }
});

test("constants register CSHEET_NPC in LockedObjects, TableSourceObjects, ObjectPositions", () => {
  const constants = fs.readFileSync(path.join(root, "lib/constants.ttslua"), "utf8");
  assert.match(constants, /G\.GUIDS\.CSHEET_NPC_BROWN/);
  assert.match(constants, /"CSHEET_NPC"/);
  assert.match(constants, /CSHEET_NPC\s*=\s*\{/);
  assert.match(constants, /ClickableSeatControls\[G\.GUIDS\["CSHEET_NPC_/);
});

test("pc_as_npc.lua role lists match selective-hide.json", () => {
  const spec = JSON.parse(fs.readFileSync(path.join(__dirname, "selective-hide.json"), "utf8"));
  const lua = fs.readFileSync(path.join(root, "core/pc_as_npc.ttslua"), "utf8");
  const block = (name) => {
    const match = lua.match(new RegExp(`local ${name} = \\{([\\s\\S]*?)\\n\\}`));
    assert.ok(match, name);
    return [...match[1].matchAll(/"([^"]+)"/g)].map((hit) => hit[1]);
  };
  assert.deepEqual(block("KEEP_ROLE_PREFIXES"), spec.keepRolePrefixes);
  assert.deepEqual(block("HIDE_ROLE_PREFIXES"), spec.hideRolePrefixes);
  assert.deepEqual(block("SHOW_WHILE_ASSIGNED"), spec.showWhileAssigned);
});

test("pc_as_npc waits until the NPC sheet has left storage before painting", () => {
  const lua = fs.readFileSync(path.join(root, "core/pc_as_npc.ttslua"), "utf8");
  const objects = fs.readFileSync(path.join(root, "core/objects.ttslua"), "utf8");
  assert.match(objects, /function O\.isShowGuidPending/);
  assert.match(lua, /O\.isShowGuidPending\(guid\)/);
  assert.match(lua, /staged_objects"\)\.isContained\(guid\)/);
  assert.match(lua, /npcSheetReadyToPaint\(color\)/);
  assert.match(lua, /sheetTableY/);
  assert.match(objects, /role ~= "CSHEET_NPC"/);
});

test("ui_csheet_npc bans core.* and lib.constants requires", () => {
  const lua = fs.readFileSync(path.join(root, "ui/ui_csheet_npc.ttslua"), "utf8");
  assert.doesNotMatch(lua, /require\s*\(\s*["']core\./);
  assert.doesNotMatch(lua, /require\s*\(\s*["']lib\.constants["']/);
  assert.doesNotMatch(lua, /require\s*\(\s*["']dashboard\./);
});

test("NPC sheet paint overlays live npcTrackers and refreshes after tracker writes", () => {
  const paintLua = fs.readFileSync(path.join(root, "core/pc_as_npc.ttslua"), "utf8");
  const trackerLua = fs.readFileSync(path.join(root, "core/npc_trackers.ttslua"), "utf8");
  assert.match(paintLua, /overlayLiveTrackers/);
  assert.match(paintLua, /require\("core\.npc_trackers"\)\.get\(key\)/);
  assert.match(paintLua, /function PcAsNpc\.refreshPlayingTrackers/);
  assert.match(trackerLua, /require\("core\.pc_as_npc"\)\.refreshPlayingTrackers\(\)/);
});

test("NPC sheet UI is visible only to Black and the owning seat color", () => {
  const objectLua = fs.readFileSync(path.join(root, "ui/ui_csheet_npc.ttslua"), "utf8");
  const globalLua = fs.readFileSync(path.join(root, "core/pc_as_npc.ttslua"), "utf8");
  assert.match(objectLua, /"Black\|" \.\. color/);
  assert.doesNotMatch(objectLua, /Black\|Host\|/);
  assert.match(objectLua, /npc_sheet_root/);
  assert.match(globalLua, /"Black\|" \.\. seatColorName\(color\)/);
  assert.doesNotMatch(globalLua, /Black\|Host\|/);
  assert.match(globalLua, /applyNpcSheetUiVisibility/);
});

test("export contract includes RP Notes on named and generic", () => {
  const contract = JSON.parse(
    fs.readFileSync(path.join(root, ".dev/Chronicle Data/Spreadsheet Export Contract.json"), "utf8")
  );
  const named = contract.exports.find((e) => e.name === "EXPORT_CHARACTERS_NAMED");
  const generic = contract.exports.find((e) => e.name === "EXPORT_CHARACTERS_GENERIC");
  assert.ok(named.headers.includes("RP Notes"));
  assert.ok(generic.headers.includes("RP Notes"));
});

test(".tts stubs exist for all five NPC sheets", () => {
  const objects = path.join(root, ".tts/objects");
  for (const [color, guid] of Object.entries(DEFAULT_GUIDS)) {
    const nick = `NPC Sheet - ${color.charAt(0)}${color.slice(1).toLowerCase()}`;
    const stem = `${nick}.${guid}`;
    assert.ok(fs.existsSync(path.join(objects, `${stem}.data.json`)), stem);
    assert.ok(fs.existsSync(path.join(objects, `${stem}.lua`)), `${stem}.lua`);
    assert.ok(fs.existsSync(path.join(objects, `${stem}.xml`)), `${stem}.xml`);
  }
});
