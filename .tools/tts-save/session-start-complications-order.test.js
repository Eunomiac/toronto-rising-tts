"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");

test("startup clears a saved tabletop game before roll panels and restores Clan Compulsions after", () => {
  const source = fs.readFileSync(path.join(root, "core/global_script.ttslua"), "utf8");
  const hud = fs.readFileSync(path.join(root, "ui/storyteller/hud_storyteller.xml"), "utf8");
  const clearAt = source.indexOf("startup-ready-clear-tabletop-complications");
  const syncAt = source.indexOf("startup-ready-final-sync-full");
  const clanAt = source.indexOf("startup-ready-restore-clan-compulsions");
  assert.ok(clearAt >= 0 && syncAt > clearAt && clanAt > syncAt);
  assert.equal(source.includes("HUD_toggleComplications"), false);
  assert.equal(source.includes("HUD_sortMasterDecks"), false);
  assert.equal(source.includes("onComplicationButtonClick"), false);
  assert.equal(source.includes('require("core.complications")'), false);
  assert.equal(hud.includes("HUD_toggleComplications"), false);
  assert.equal(hud.includes("HUD_sortMasterDecks"), false);
});
