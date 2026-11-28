#!/usr/bin/env node
"use strict";

const { parseArgs } = require("node:util");
const { clearReviewRows } = require("./review-sheet-write.js");

async function main() {
  const { values } = parseArgs({ options: { yes: { type: "boolean" }, "dry-run": { type: "boolean" } } });
  const dryRun = values.yes !== true || values["dry-run"] === true;
  if (dryRun && values["dry-run"] !== true) {
    console.log("This clears every saved decision in Integrated assets, columns AA:BI, below the header row. The inventory to the left of those columns stays.");
    console.log("The next full build then adds a blank row for each asset that is still in the save, so you can assign a new decision to each one.");
  }
  const result = await clearReviewRows({ dryRun });
  if (dryRun) {
    console.log(`Would clear ${result.cleared} saved decision row(s). Nothing was changed.`);
    if (values["dry-run"] !== true) console.log("Run npm run tts-save:clear-asset-decisions -- --yes to clear them.");
    return;
  }
  console.log(`Cleared ${result.cleared} saved decision row(s) from Integrated assets. The header row is still there.`);
  console.log("Run a full build next. It will add a blank row for each asset still in the save.");
}

if (require.main === module) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
