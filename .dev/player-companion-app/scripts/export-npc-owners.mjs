/**
 * Export Dashboard Roster named NPCs (catalog === true) for Companion Admin Owner lookup.
 * Source: ../storyteller-dashboard/data/scene-catalogs.json → public/data/npc-owners.json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const srcPath = path.resolve(root, "../storyteller-dashboard/data/scene-catalogs.json");
const outPath = path.join(root, "public/data/npc-owners.json");

const src = JSON.parse(fs.readFileSync(srcPath, "utf8"));
const owners = (src.namedNpcs ?? [])
  .filter((npc) => npc.catalog === true)
  .map((npc) => ({
    key: npc.characterKey,
    fullName: npc.fullName || npc.characterKey,
  }));

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(
  outPath,
  `${JSON.stringify({ generatedBy: "scene-catalogs.namedNpcs", owners }, null, 2)}\n`,
);
console.log(`Wrote ${owners.length} NPC owners → ${path.relative(root, outPath)}`);
