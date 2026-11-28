#!/usr/bin/env node
"use strict";

const { parseArgs } = require("node:util");
const { clearReviewRows } = require("./review-sheet-write.js");

async function main() {
  const { values } = parseArgs({ options: { yes: { type: "boolean" } } });
  if (values.yes !== true) {
    console.error("Refusing to clear saved decisions without --yes.");
    process.exitCode = 1;
    return;
  }
  const result = await clearReviewRows({ dryRun: false });
  console.log(`Cleared ${result.cleared} saved decision row(s) from Integrated assets. The header row is still there.`);
  console.log("Run a full build next. It will add a blank row for each asset still in the save.");
}

if (require.main === module) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
