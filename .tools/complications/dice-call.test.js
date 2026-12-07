"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

test("sheet Bestial Null still cancels dice through the complications dice helper", () => {
  const source = fs.readFileSync("core/dice.ttslua", "utf8");
  assert.match(source, /opts\.bestialNullBasic or opts\.bestialNullCrit/);
  assert.match(source, /require\('lib\.complications_dice'\)\.cancel/);
});
