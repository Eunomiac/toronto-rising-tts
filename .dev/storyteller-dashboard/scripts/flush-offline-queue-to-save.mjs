#!/usr/bin/env node
/**
 * FULL-build step: merge the Dashboard offline queue's gameStateOverlay into
 * TS_Save_230.json Global LuaScriptState, then clear the queue.
 * No load-time pending ops — the save already holds the intended gameState.
 */
import { readFile, writeFile, rename, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dashboardRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(dashboardRoot, "..", "..");
const require = createRequire(import.meta.url);

const { resolveSavePath } = require(path.join(repoRoot, ".tools/tts-save/resolve-save-path.js"));

const isPlainObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

const deepMergeOverlay = (base, patch) => {
  if (patch === undefined) {
    return base;
  }
  if (patch === null) {
    return null;
  }
  if (Array.isArray(patch)) {
    return patch;
  }
  if (!isPlainObject(patch)) {
    return patch;
  }
  const baseRecord = isPlainObject(base) ? { ...base } : {};
  const out = { ...baseRecord };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      continue;
    }
    if (value === null) {
      delete out[key];
      continue;
    }
    out[key] = deepMergeOverlay(baseRecord[key], value);
  }
  return out;
};

const queuePath = path.join(dashboardRoot, "data", "tts-offline-queue.json");

const readJsonOrNull = async (filePath) => {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error && error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
};

const writeJsonAtomic = async (filePath, value) => {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(tmp, filePath);
};

const main = async () => {
  const queue = await readJsonOrNull(queuePath);
  const ops = Array.isArray(queue?.ops) ? queue.ops : [];
  const overlay = isPlainObject(queue?.gameStateOverlay) ? queue.gameStateOverlay : {};
  if (ops.length === 0 && Object.keys(overlay).length === 0) {
    console.log("[tts-offline] Queue empty; save unchanged.");
    return;
  }

  const found = require(path.join(repoRoot, ".tools/custom-ui-assets/lib/tts-assets-config.js")).findExistingConfig();
  const saveName = process.env.TR_SAVE_NAME || found?.config?.defaultSaveName || "230";
  const { savePath } = resolveSavePath(String(saveName), found?.config?.savesDir);
  const save = JSON.parse(await readFile(savePath, "utf8"));
  let state = {};
  if (typeof save.LuaScriptState === "string" && save.LuaScriptState.trim() !== "") {
    try {
      const parsed = JSON.parse(save.LuaScriptState);
      state = isPlainObject(parsed) ? parsed : {};
    } catch {
      state = {};
    }
  }
  const merged = deepMergeOverlay(state, overlay);
  save.LuaScriptState = JSON.stringify(merged);
  await writeJsonAtomic(savePath, save);
  await writeJsonAtomic(queuePath, {
    version: 1,
    updatedAt: new Date().toISOString(),
    ops: [],
    gameStateOverlay: {}
  });
  console.log(
    `[tts-offline] Merged overlay (${Object.keys(overlay).length} top-level keys, ${ops.length} ops) into ${savePath} and cleared the queue.`
  );
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
