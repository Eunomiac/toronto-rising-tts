import { spawnSync } from "node:child_process";
import { createReadStream, existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chronicleHealthInfo } from "./chronicleContext.js";
import {
  CHROME_DEVTOOLS_WORKSPACE_PATH,
  chromeDevtoolsWorkspaceCachePath,
  chromeDevtoolsWorkspacePayload,
  isLocalDashboardHost,
  readOrCreateWorkspaceUuid
} from "./chromeDevtoolsWorkspace.js";
import { getConfig } from "./config.js";
import { loadEnvFile } from "./loadEnv.js";
import { generateNpcImage, generateNpcs, rerollNpcField } from "./npcService.js";
import { loadGenericNpcCatalog, resolveGenericNpcImagePath } from "./genericNpcCatalog.js";
import { refreshSheetExports, exportRecords, characterDefinitions, figureFilename } from "./sheetExports.js";
import { loadMemoriamNpcCatalog } from "./memoriamNpcCatalog.js";
import { toMemoriamNpcView } from "../shared/memoriamNpc.js";
import { createHeadshotCropStore, HeadshotCropError, parseHeadshotCrop, requireHeadshotKey } from "./headshotCrops.js";
import { createNpcOverrideStore, NpcOverrideError, parseNpcOverrideBody, requireNpcOverrideKey } from "./npcOverrides.js";
import { createDataFileStore, resolveDashboardBackupDir, type DataFileStore } from "./dataFileStore.js";
import { parseSceneDeckPatch } from "../shared/sceneDeck.js";
import { normalizeNpcStatsFile, parseNpcStatsPatch, type NpcStatsFile } from "../shared/npcStats.js";
import { editedStatsKeys, markPending, PENDING_FILE_NAME } from "./npcStatsPending.js";
import { createSceneDeckStore } from "./sceneDeckStore.js";
import { parseNpcRoster, type NpcRoster } from "../shared/npcRoster.js";
import { normalizeSceneLibrary, parseSceneLibraryPatch, type SceneLibrary } from "../shared/sceneLibrary.js";
import { normalizeRollChronicle, parseRollChroniclePatch, type RollChronicle } from "../shared/rollChronicle.js";
import { createLabNoteStore, LabNoteError, parseLabNoteCreate, parseLabNotePatch } from "./labNotes.js";
import { createTermImageStore, MAX_TERM_IMAGE_BYTES, TERM_IMAGE_CONTENT_TYPES, TermImageError } from "./termImages.js";
import { dashboardTtsBridge } from "./ttsExecuteLua.js";
import { ttsEventHub } from "./ttsEvents.js";
import { createTtsOfflineStore } from "./ttsOfflineStore.js";
import type { OfflineOp } from "../shared/ttsOffline.js";
import { playerMapPinConfigFromEnv, startPlayerMapPinRelay } from "./playerMapPins.js";
import {
  chroniclePushConfigFromEnv,
  worldSessionNum,
  maybePushChronicleFromStore,
} from "./chronicleSnapshotPush.js";
import { parseGenerateImageRequest, parseGenerateNpcRequest, parseRerollFieldRequest } from "../shared/npc.js";
import { stripJsonComments } from "../shared/compulsionText.js";
import {
  createComplicationsRoom,
  fetchComplicationsRoomState,
  fetchComplicationsRoomResult,
  type ComplicationsTarget
} from "./complicationsWeb.js";
import { buildComplicationsApplyPayload } from "./complicationsApplyPayload.js";
import {
  acknowledgeAppliedDeck,
  checkFinishedDeckSessions,
  listFinishedDeckSessions,
  startComplicationsFeed,
} from "./complicationsFeed.js";
import { createProjectCollectStore } from "./projectCollectStore.js";
import {
  bindProjectCollectStore,
  flushProjectCollectQueue,
  listCollectedProjects,
  syncPendingProjectCollects,
} from "./projectCollectFeed.js";
import { listOpenProjectLaunches } from "./projectLaunchOpen.js";
import {
  bindProjectLaunchBroadcastPassive,
  broadcastSaveRecord,
  buildProjectLaunchBroadcastLuaPayload,
  fetchPendingProjectDeckBroadcasts,
  minorCommand,
  requestProjectLaunchBroadcastResync,
  isMontageRunning,
  setMontageRunning,
  noteBroadcastApplied,
  noteBroadcastDismissed,
  pendingBroadcastForApply,
  cachedPendingBroadcast,
  restoreBroadcastSaveRecord,
} from "./projectDeckBroadcastWeb.js";
import { fillPlayAsSheets, type PlayAsFillRequest } from "./pcAsNpcFill.js";

loadEnvFile();
const config = getConfig();
const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dashboardRoot = path.resolve(distDir, "..");
const repoRoot = path.resolve(dashboardRoot, "..", "..");
const genericNpcCatalogPath = path.join(dashboardRoot, "data", "generic-npcs.json");
const memoriamNpcCatalogPath = path.join(dashboardRoot, "data", "memoriam-npcs.json");
const figurineDir = path.join(repoRoot, "assets", "NPC Art", "Figurines");
const genericNpcImageDir = path.join(figurineDir, "Generic");
const sceneCatalogsPath = path.join(dashboardRoot, "data", "scene-catalogs.json");
const controlBoardSnapsPath = path.join(dashboardRoot, "data", "control-board-snaps.json");
const compulsionsPath = path.join(dashboardRoot, "data", "compulsions.jsonc");
const namedNpcImageDir = path.join(figurineDir, "Named");
const scenesAssetDir = path.join(dashboardRoot, "assets", "scenes");
const pcSheetAssetDir = path.join(dashboardRoot, "assets");
/** TTS sheet art (assets/CSheets, the Cloud mirror); a name on several pages resolves to the first folder here. */
const sheetArtRoot = path.join(repoRoot, "assets", "CSheets");
const sheetPortraitDir = path.join(repoRoot, "assets", "NPC Art", "Portraits");
const sheetArtDirs = [
  ...[
    "Page1",
    "Page1/Resonance",
    "Page2",
    "Page2/Conditions",
    "Page3",
    "Page4",
    "Page5",
    "Page6",
    "Shared"
  ].map((folder) => path.join(sheetArtRoot, folder)),
  sheetPortraitDir
];
const termImages = createTermImageStore(path.join(dashboardRoot, "data", "term-images"));
const labNotes = createLabNoteStore(path.join(dashboardRoot, "agent", "lab-notes.json"));
const headshotCrops = createHeadshotCropStore(path.join(dashboardRoot, "data", "headshot-crops.json"));
const npcOverrides = createNpcOverrideStore(path.join(dashboardRoot, "data", "npc-overrides.json"));
const dashboardBackupDir = resolveDashboardBackupDir(repoRoot).then((backupDir) => {
  if (!backupDir) {
    console.warn("tts-assets.config.json has no backupDir; scene deck, scene library and NPC stats backups are off.");
  }
  return backupDir;
});
const npcRoster = dashboardBackupDir.then((backupDir) => createDataFileStore<NpcRoster>({
  filePath: path.join(dashboardRoot, "data", "npc-roster.json"),
  backupDir,
  backupPrefix: "npc-roster",
  normalize: parseNpcRoster
}));
const sceneDeck = Promise.all([dashboardBackupDir, npcRoster]).then(([backupDir, rosterStore]) =>
  createSceneDeckStore({ dataDir: path.join(dashboardRoot, "data"), backupDir, rosterStore })
);
const sceneLibrary = dashboardBackupDir.then((backupDir) => createDataFileStore<SceneLibrary>({
  filePath: path.join(dashboardRoot, "data", "scene-library.json"),
  backupDir,
  backupPrefix: "scene-library",
  normalize: normalizeSceneLibrary
}));
const rollChronicle = dashboardBackupDir.then((backupDir) => createDataFileStore<RollChronicle>({
  filePath: path.join(dashboardRoot, "data", "roll-chronicle.json"),
  backupDir,
  backupPrefix: "roll-chronicle",
  normalize: normalizeRollChronicle
}));
const npcStats = dashboardBackupDir.then((backupDir) => createDataFileStore<NpcStatsFile>({
  filePath: path.join(dashboardRoot, "data", "npc-stats.json"),
  backupDir,
  backupPrefix: "npc-stats",
  normalize: normalizeNpcStatsFile
}));
const npcStatsPendingPath = path.join(dashboardRoot, "data", PENDING_FILE_NAME);
const ttsOffline = createTtsOfflineStore(path.join(dashboardRoot, "data"));
const projectCollect = createProjectCollectStore(path.join(dashboardRoot, "data"));
bindProjectCollectStore(projectCollect, ttsOffline);
bindProjectLaunchBroadcastPassive();
const chroniclePushConfig = chroniclePushConfigFromEnv();
let lastWorldSessionNum: number | undefined;
const publicDir = path.join(distDir, "public");
const isDev = process.argv.includes("--dev");

const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".otf": "font/otf",
  ".ttf": "font/ttf",
  ".woff": "font/woff"
};

const sendJson = (response: ServerResponse, statusCode: number, body: unknown): void => {
  response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
};

const sendError = (response: ServerResponse, error: unknown): void => {
  const raw = error instanceof Error ? error.message : "Unknown server error";
  const message = /Command failed:/i.test(raw)
    ? "Could not inspect or clear port 39998."
    : raw;
  sendJson(response, 500, { error: message });
};

const readRequestJson = async (request: IncomingMessage): Promise<unknown> => {
  const chunks: Uint8Array[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  const text = Buffer.concat(chunks).toString("utf8");
  return text.trim().length > 0 ? JSON.parse(text) as unknown : {};
};

const readRequestBuffer = async (request: IncomingMessage, maxBytes: number): Promise<Buffer> => {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > maxBytes) {
      throw new TermImageError("That image is larger than 15 MB.", 413);
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
};

const handleTermImages = async (request: IncomingMessage, response: ServerResponse, url: URL): Promise<void> => {
  try {
    const key = url.searchParams.get("key") ?? "";
    if (url.pathname === "/api/term-images/text") {
      if (request.method !== "PUT") {
        sendJson(response, 405, { error: "Method not allowed" });
        return;
      }
      const body = await readRequestJson(request);
      const text = typeof body === "object" && body !== null ? (body as { text?: unknown }).text : undefined;
      if (typeof text !== "string") {
        throw new TermImageError("Expected a JSON body with a text string.", 400);
      }
      sendJson(response, 200, await termImages.putText(key, text));
      return;
    }
    if (request.method === "GET") {
      sendJson(response, 200, await termImages.list());
      return;
    }
    if (request.method === "PUT") {
      const bytes = await readRequestBuffer(request, MAX_TERM_IMAGE_BYTES);
      sendJson(response, 200, await termImages.put(key, request.headers["content-type"] ?? "", bytes));
      return;
    }
    if (request.method === "DELETE") {
      sendJson(response, 200, await termImages.remove(key, url.searchParams.get("part") === "image" ? "image" : "all"));
      return;
    }
    sendJson(response, 405, { error: "Method not allowed" });
  } catch (error: unknown) {
    if (error instanceof TermImageError) {
      sendJson(response, error.status, { error: error.message });
      return;
    }
    throw error;
  }
};

const handleLabNotes = async (request: IncomingMessage, response: ServerResponse, url: URL): Promise<void> => {
  try {
    const id = Number(url.searchParams.get("id"));
    if (request.method === "GET") {
      sendJson(response, 200, await labNotes.list());
      return;
    }
    if (request.method === "POST") {
      sendJson(response, 200, await labNotes.add(parseLabNoteCreate(await readRequestJson(request))));
      return;
    }
    if (!Number.isInteger(id) || id <= 0) {
      throw new LabNoteError("Expected ?id=<note number>.", 400);
    }
    if (request.method === "PATCH") {
      sendJson(response, 200, await labNotes.update(id, parseLabNotePatch(await readRequestJson(request))));
      return;
    }
    if (request.method === "DELETE") {
      sendJson(response, 200, await labNotes.remove(id));
      return;
    }
    sendJson(response, 405, { error: "Method not allowed" });
  } catch (error: unknown) {
    if (error instanceof LabNoteError) {
      sendJson(response, error.status, { error: error.message });
      return;
    }
    throw error;
  }
};

const handleHeadshotCrops = async (request: IncomingMessage, response: ServerResponse, url: URL): Promise<void> => {
  try {
    if (request.method === "GET") {
      sendJson(response, 200, await headshotCrops.list());
      return;
    }
    const key = requireHeadshotKey(url.searchParams.get("key"));
    if (request.method === "PUT") {
      sendJson(response, 200, await headshotCrops.put(key, parseHeadshotCrop(await readRequestJson(request))));
      return;
    }
    if (request.method === "DELETE") {
      sendJson(response, 200, await headshotCrops.remove(key));
      return;
    }
    sendJson(response, 405, { error: "Method not allowed" });
  } catch (error: unknown) {
    if (error instanceof HeadshotCropError) {
      sendJson(response, error.status, { error: error.message });
      return;
    }
    throw error;
  }
};

const handleMemoriamNpcs = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
  if (request.method !== "GET") {
    sendJson(response, 405, { error: "Edit Memoriam NPC assignments in the chronicle spreadsheet." });
    return;
  }
  const catalog = await loadMemoriamNpcCatalog(memoriamNpcCatalogPath);
  sendJson(response, 200, { npcs: catalog.npcs.map(toMemoriamNpcView) });
};

const handleNpcOverrides = async (request: IncomingMessage, response: ServerResponse, url: URL): Promise<void> => {
  try {
    if (request.method === "GET") {
      sendJson(response, 200, await npcOverrides.list());
      return;
    }
    const key = requireNpcOverrideKey(url.searchParams.get("key"));
    if (request.method === "PUT") {
      sendJson(response, 200, await npcOverrides.put(key, parseNpcOverrideBody(await readRequestJson(request))));
      return;
    }
    sendJson(response, 405, { error: "Method not allowed" });
  } catch (error: unknown) {
    if (error instanceof NpcOverrideError) {
      sendJson(response, error.status, { error: error.message });
      return;
    }
    throw error;
  }
};

/** GET the whole file; PUT replaces the sections in the body. */
const handleDataFile = async <T extends object>(
  request: IncomingMessage,
  response: ServerResponse,
  store: DataFileStore<T>,
  parsePatch: (value: unknown) => Partial<T>,
  afterPatch?: (before: T, after: T, patch: Partial<T>) => Promise<void>
): Promise<void> => {
  if (request.method === "GET") {
    sendJson(response, 200, await store.get());
    return;
  }
  if (request.method === "PUT") {
    let patch: Partial<T>;
    try {
      patch = parsePatch(await readRequestJson(request));
    } catch (error: unknown) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : "Bad request body." });
      return;
    }
    const before = afterPatch ? await store.get() : undefined;
    const after = await store.patch(patch);
    if (afterPatch && before) {
      await afterPatch(before, after, patch);
    }
    sendJson(response, 200, after);
    return;
  }
  sendJson(response, 405, { error: "Method not allowed" });
};

const serveTermImage = async (response: ServerResponse, pathname: string): Promise<void> => {
  const file = decodeURIComponent(pathname.slice("/term-images/".length));
  const filePath = termImages.resolveFile(file);
  if (!filePath) {
    sendJson(response, 400, { error: "Invalid term image filename." });
    return;
  }
  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) {
      sendJson(response, 404, { error: "Term image not found." });
      return;
    }
    response.writeHead(200, {
      "Content-Type": TERM_IMAGE_CONTENT_TYPES[path.extname(filePath)] ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable"
    });
    createReadStream(filePath).pipe(response);
  } catch {
    sendJson(response, 404, { error: "Term image not found." });
  }
};

const serveFile = async (response: ServerResponse, requestPath: string): Promise<void> => {
  const safePath = requestPath === "/" ? "/index.html" : requestPath;
  const filePath = path.normalize(path.join(publicDir, safePath));

  if (!filePath.startsWith(publicDir)) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }

  try {
    const fileStat = await stat(filePath);
    if (fileStat.isFile()) {
      response.writeHead(200, { "Content-Type": contentTypes[path.extname(filePath)] ?? "application/octet-stream" });
      createReadStream(filePath).pipe(response);
      return;
    }
  } catch {
    // Serve the SPA shell when the path is not a built file.
  }

  try {
    const indexPath = path.join(publicDir, "index.html");
    response.writeHead(200, { "Content-Type": contentTypes[".html"] ?? "text/html; charset=utf-8" });
    createReadStream(indexPath).pipe(response);
  } catch {
    sendJson(response, 404, { error: "Not found" });
  }
};

/** Serves the first of `imageDirs` that holds `filename`. */
const serveSafeWebp = async (response: ServerResponse, imageDirs: readonly string[], filename: string, invalidMessage: string): Promise<void> => {
  for (const imageDir of imageDirs) {
    const filePath = resolveGenericNpcImagePath(imageDir, filename);
    if (!filePath) {
      sendJson(response, 400, { error: invalidMessage });
      return;
    }
    const fileStat = await stat(filePath).catch(() => null);
    if (fileStat?.isFile()) {
      response.writeHead(200, { "Content-Type": "image/webp" });
      createReadStream(filePath).pipe(response);
      return;
    }
  }
  sendJson(response, 404, { error: `Missing image: ${filename}` });
};

const servePcSheetAsset = async (response: ServerResponse, pathname: string): Promise<void> => {
  const relative = decodeURIComponent(pathname.slice("/pc-sheet-assets/".length));
  if (relative.length === 0 || relative.includes("\0") || /(^|[\\/])\.\.([\\/]|$)/.test(relative)) {
    sendJson(response, 400, { error: "Invalid PC sheet asset path." });
    return;
  }
  const assetRoot = path.resolve(pcSheetAssetDir);
  const filePath = path.resolve(assetRoot, relative);
  const fromRoot = path.relative(assetRoot, filePath);
  if (fromRoot.startsWith("..") || path.isAbsolute(fromRoot)) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }
  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) {
      sendJson(response, 404, { error: "Asset not found." });
      return;
    }
    response.writeHead(200, { "Content-Type": contentTypes[path.extname(filePath).toLowerCase()] ?? "application/octet-stream" });
    createReadStream(filePath).pipe(response);
  } catch {
    sendJson(response, 404, { error: "Asset not found." });
  }
};

const serveJsonFile = async (response: ServerResponse, filePath: string, missingMessage: string): Promise<void> => {
  try {
    const text = await readFile(filePath, "utf8");
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    response.end(text);
  } catch {
    sendJson(response, 500, { error: missingMessage });
  }
};

function projectBroadcastScript(payload: Record<string, unknown>): string {
  const json = JSON.stringify(payload);
  let delimiter = "===";
  while (json.includes("]" + delimiter + "]")) delimiter += "=";
  return "return GlobalDashboardProjectLaunchBroadcast([" + delimiter + "[" + json + "]" + delimiter + "])";
}

const handleApi = async (request: IncomingMessage, response: ServerResponse, pathname: string): Promise<void> => {
  if (request.method === "GET" && pathname === "/api/generic-npcs") {
    try {
      const catalog = await loadGenericNpcCatalog(genericNpcCatalogPath);
      sendJson(response, 200, catalog);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Could not load generic NPC catalog.";
      sendJson(response, 500, { error: message });
    }
    return;
  }

  if (request.method === "GET" && pathname === "/api/chronicle-exports") {
    sendJson(response, 200, {
      districts: exportRecords("LOCATIONS_DISTRICTS"),
      sites: exportRecords("LOCATIONS_SITES"),
      weather: exportRecords("WEATHER"),
      npcProjectEvents: exportRecords("NPC_PROJECT_EVENTS"),
      npcProjectOwners: exportRecords("CHARACTERS_NAMED").map((row) => ({
        key: row["API Key"],
        fullName: row.Name || row["API Key"],
        initials: row.Initials || row["API Key"]
      })),
      areasOfFocus: exportRecords("AREAS_OF_FOCUS").map((row) => ({
        label: row["Area of Focus"],
        key: row["Area of Focus Key"]
      }))
    });
    return;
  }

  if (request.method === "POST" && pathname === "/api/pc-as-npc/sheets") {
    try {
      const body = await readRequestJson(request) as { requests?: PlayAsFillRequest[] };
      const requests = Array.isArray(body.requests) ? body.requests.filter((row) => row && typeof row.key === "string" && row.key !== "") : [];
      sendJson(response, 200, { sheets: fillPlayAsSheets(requests, await (await npcStats).get()) });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Could not fill the NPC sheet.";
      sendJson(response, 500, { error: message });
    }
    return;
  }

  if (request.method === "GET" && pathname === "/api/disciplines") {
    const catalogPath = path.join(dashboardRoot, "data", "disciplines-catalog.json");
    try {
      const body = await readFile(catalogPath, "utf8");
      response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      response.end(body);
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        sendJson(response, 404, { error: "Disciplines catalog missing. Run npm run disciplines:import." });
        return;
      }
      throw error;
    }
    return;
  }

  if (request.method === "GET" && pathname === "/api/scene-catalogs") {
    const base = JSON.parse(await readFile(sceneCatalogsPath, "utf8")) as { namedNpcs: { characterKey: string; pickerGroups: string[] }[]; pcs: unknown[] };
    const byKey = new Map(base.namedNpcs.map(row => [row.characterKey, row]));
    const roster = await (await npcRoster).get();
    const characters = Object.entries(characterDefinitions()).map(([characterKey, row]) => ({
      characterKey,
      ...row,
      pickerGroups: roster.members[row.canonicalKey ?? characterKey]
        ?? roster.members[characterKey]
        ?? byKey.get(characterKey)?.pickerGroups
        ?? byKey.get(row.canonicalKey ?? "")?.pickerGroups
        ?? []
    }));
    sendJson(response, 200, { ...base, namedNpcs: characters.filter(row => !row.isPC), pcs: characters.filter(row => row.isPC) });
    return;
  }

  if (request.method === "PUT" && pathname === "/api/npc-roster/member") {
    const body = await readRequestJson(request);
    const characterKey = typeof body === "object" && body !== null ? (body as { characterKey?: unknown }).characterKey : undefined;
    const groupKey = typeof body === "object" && body !== null ? (body as { groupKey?: unknown }).groupKey : undefined;
    if (typeof characterKey !== "string" || characterKey.trim() === "" || typeof groupKey !== "string" || groupKey.trim() === "") {
      sendJson(response, 400, { error: "Roster assignment needs a character key and group key." });
      return;
    }
    const store = await npcRoster;
    const current = await store.get();
    const key = characterKey.trim();
    const group = groupKey.trim();
    const label = current.layout.groupLabels[group]?.trim() ?? "";
    const next = await store.patch({
      members: { ...current.members, [key]: [group] },
      ...(label !== "" ? { groupLabels: { ...current.groupLabels, [group]: label } } : {})
    });
    sendJson(response, 200, { characterKey: key, pickerGroups: next.members[key] });
    return;
  }

  if (request.method === "GET" && pathname === "/api/control-board-snaps") {
    await serveJsonFile(
      response,
      controlBoardSnapsPath,
      "control-board-snaps.json is missing. Run npm run dashboard:scene-catalogs from the repo root."
    );
    return;
  }

  if (request.method === "GET" && pathname === "/api/compulsions") {
    let text: string;
    try {
      text = await readFile(compulsionsPath, "utf8");
    } catch {
      sendJson(response, 500, { error: "data/compulsions.jsonc is missing from .dev/storyteller-dashboard." });
      return;
    }
    try {
      sendJson(response, 200, JSON.parse(stripJsonComments(text)) as unknown);
    } catch (error: unknown) {
      sendJson(response, 500, { error: `data/compulsions.jsonc is not valid JSON: ${error instanceof Error ? error.message : String(error)}` });
    }
    return;
  }

  if (request.method === "GET" && pathname === "/api/tts-bridge-status") {
    const status = await dashboardTtsBridge.getBridgeStatus();
    sendJson(response, 200, status);
    return;
  }

  if (request.method === "GET" && pathname === "/api/tts/events") {
    ttsEventHub.subscribe(response);
    // Auto-connect so TTS pushes reach this server even before any tab calls execute-lua.
    void dashboardTtsBridge.getBridgeStatus();
    return;
  }

  if (request.method === "GET" && pathname === "/api/tts/cache") {
    sendJson(response, 200, ttsEventHub.cached());
    return;
  }

  if (request.method === "GET" && pathname === "/api/tts-snapshots") {
    sendJson(response, 200, await ttsOffline.readSnapshots());
    return;
  }

  if (request.method === "PUT" && pathname === "/api/tts-snapshots/world") {
    const body = await readRequestJson(request);
    const world = typeof body === "object" && body !== null ? (body as { world?: unknown }).world : undefined;
    const bridgeMode = typeof body === "object" && body !== null && typeof (body as { bridgeMode?: unknown }).bridgeMode === "string"
      ? (body as { bridgeMode: string }).bridgeMode
      : undefined;
    if (world === undefined) {
      sendJson(response, 400, { error: "Request must include a world payload." });
      return;
    }
    const sessionNum = worldSessionNum(world);
    await ttsOffline.writeWorld(world, bridgeMode !== undefined ? { bridgeMode } : {});
    if (sessionNum !== undefined && sessionNum !== lastWorldSessionNum) {
      lastWorldSessionNum = sessionNum;
      void maybePushChronicleFromStore(ttsOffline, chroniclePushConfig, "live");
    }
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === "PUT" && pathname === "/api/tts-snapshots/pcs") {
    const body = await readRequestJson(request);
    const pcs = typeof body === "object" && body !== null ? (body as { pcs?: unknown }).pcs : undefined;
    const bridgeMode = typeof body === "object" && body !== null && typeof (body as { bridgeMode?: unknown }).bridgeMode === "string"
      ? (body as { bridgeMode: string }).bridgeMode
      : undefined;
    if (pcs === undefined) {
      sendJson(response, 400, { error: "Request must include a pcs payload." });
      return;
    }
    await ttsOffline.writePcs(pcs, bridgeMode !== undefined ? { bridgeMode } : {});
    void maybePushChronicleFromStore(ttsOffline, chroniclePushConfig, "live");
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === "PUT" && pathname === "/api/tts-snapshots/projects") {
    const body = await readRequestJson(request);
    const projects = typeof body === "object" && body !== null ? (body as { projects?: unknown }).projects : undefined;
    const bridgeMode = typeof body === "object" && body !== null && typeof (body as { bridgeMode?: unknown }).bridgeMode === "string"
      ? (body as { bridgeMode: string }).bridgeMode
      : undefined;
    if (projects === undefined) {
      sendJson(response, 400, { error: "Request must include a projects payload." });
      return;
    }
    await ttsOffline.writeProjects(projects, bridgeMode !== undefined ? { bridgeMode } : {});
    void maybePushChronicleFromStore(ttsOffline, chroniclePushConfig, "live");
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === "POST" && pathname === "/api/chronicle-snapshot/push") {
    if (!chroniclePushConfig) {
      sendJson(response, 503, {
        error: "Chronicle push is not configured (need COMPLICATIONS_API_URL or PLAYER_MAP_ENDPOINT, plus COMPLICATIONS_HOST_SECRET).",
      });
      return;
    }
    const body = await readRequestJson(request).catch(() => ({}));
    const source = typeof body === "object" && body !== null && (body as { source?: unknown }).source === "live"
      ? "live" as const
      : "offline" as const;
    await maybePushChronicleFromStore(ttsOffline, chroniclePushConfig, source);
    sendJson(response, 200, { ok: true });
    return;
  }

  if (pathname === "/api/tts-offline-queue") {
    if (request.method === "GET") {
      sendJson(response, 200, await ttsOffline.readQueue());
      return;
    }
    if (request.method === "DELETE") {
      sendJson(response, 200, await ttsOffline.clearQueue());
      return;
    }
    if (request.method === "POST") {
      const body = await readRequestJson(request);
      const opRaw = typeof body === "object" && body !== null ? (body as { op?: unknown }).op : undefined;
      const overlayPatch = typeof body === "object" && body !== null && typeof (body as { overlayPatch?: unknown }).overlayPatch === "object"
        && (body as { overlayPatch: unknown }).overlayPatch !== null
        && !Array.isArray((body as { overlayPatch: unknown }).overlayPatch)
        ? (body as { overlayPatch: Record<string, unknown> }).overlayPatch
        : {};
      if (typeof opRaw !== "object" || opRaw === null || Array.isArray(opRaw)) {
        sendJson(response, 400, { error: "Request must include an op object." });
        return;
      }
      const row = opRaw as Record<string, unknown>;
      if (typeof row.domain !== "string" || typeof row.op !== "string") {
        sendJson(response, 400, { error: "Op must include domain and op." });
        return;
      }
      if (row.domain !== "pc" && row.domain !== "scenes" && row.domain !== "projects") {
        sendJson(response, 400, { error: "Op domain must be pc, scenes, or projects." });
        return;
      }
      const op: OfflineOp = {
        id: typeof row.id === "string" ? row.id : `op-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        domain: row.domain,
        op: row.op,
        payload: row.payload,
        createdAt: typeof row.createdAt === "string" ? row.createdAt : new Date().toISOString()
      };
      sendJson(response, 200, await ttsOffline.enqueue(op, overlayPatch));
      return;
    }
    sendJson(response, 405, { error: "Method not allowed" });
    return;
  }

  if (request.method === "POST" && pathname === "/api/tts/release-editor-port") {
    const result = await dashboardTtsBridge.releasePort();
    sendJson(response, 200, result);
    return;
  }

  if (request.method === "POST" && pathname === "/api/tts/reclaim-editor-port") {
    try {
      const result = await dashboardTtsBridge.reclaimAndListen();
      sendJson(response, 200, result);
    } catch (error: unknown) {
      const raw = error instanceof Error ? error.message : "Could not clear port 39998.";
      sendJson(response, 200, {
        listening: false,
        killed: [],
        leftover: [],
        failed: [],
        message: /Command failed:/i.test(raw) ? "Could not inspect port 39998." : raw
      });
    }
    return;
  }

  if (request.method === "POST" && pathname === "/api/tts/execute-lua") {
    const body = await readRequestJson(request);
    const script = typeof body === "object" && body !== null && "script" in body ? (body as { script: unknown }).script : undefined;
    if (typeof script !== "string") {
      sendJson(response, 400, { error: "Request must include a script string." });
      return;
    }
    const result = await dashboardTtsBridge.executeLua(script);
    sendJson(response, 200, result);
    return;
  }

  if (request.method === "GET" && pathname === "/api/project-launches") {
    try {
      const sessions = await listOpenProjectLaunches();
      sendJson(response, 200, { sessions });
    } catch (error: unknown) {
      sendJson(response, 500, {
        error: error instanceof Error ? error.message : "Could not list Project Launches.",
      });
    }
    return;
  }

  if (request.method === "GET" && pathname === "/api/project-collect") {
    try {
      const queue = await listCollectedProjects();
      sendJson(response, 200, queue);
    } catch (error: unknown) {
      sendJson(response, 500, {
        error: error instanceof Error ? error.message : "Could not read the project collect queue.",
      });
    }
    return;
  }

  if (request.method === "POST" && pathname === "/api/project-collect/sync") {
    try {
      const result = await syncPendingProjectCollects({ tryLiveWrite: true });
      const queue = await listCollectedProjects();
      sendJson(response, 200, { ...result, queue });
    } catch (error: unknown) {
      sendJson(response, 500, {
        error: error instanceof Error ? error.message : "Could not sync collected projects.",
      });
    }
    return;
  }

  if (request.method === "POST" && pathname === "/api/project-collect/flush") {
    try {
      const result = await flushProjectCollectQueue();
      const queue = await listCollectedProjects();
      sendJson(response, 200, { ...result, queue });
    } catch (error: unknown) {
      sendJson(response, 500, {
        error: error instanceof Error ? error.message : "Could not write collected projects to TTS.",
      });
    }
    return;
  }

  if (
    request.method === "GET"
    && (pathname === "/api/project-deck-broadcast" || pathname === "/api/project-launch-broadcast")
  ) {
    try {
      // A manual Refresh can recover a missed end-of-montage console message.
      // Ordinary list loads and passive events never poll the table.
      if (isMontageRunning() && new URL(request.url ?? "/", "http://localhost").searchParams.has("resync")) {
        await requestProjectLaunchBroadcastResync(true);
      }
      const { sessions, activeOverlays, cards } = await fetchPendingProjectDeckBroadcasts();
      sendJson(response, 200, { sessions, activeOverlays, cards, montage: isMontageRunning() });
    } catch (error: unknown) {
      sendJson(response, 500, {
        error: error instanceof Error ? error.message : "Could not list pending Launch broadcasts.",
      });
    }
    return;
  }

  if (request.method === "POST" && pathname === "/api/project-launch-broadcast/bundle") {
    let started = false;
    try {
      const body = await readRequestJson(request) as { action?: unknown; keys?: unknown };
      if (body.action !== "play" && body.action !== "apply") throw new Error("Unknown bundle action.");
      if (isMontageRunning()) throw new Error("Wait for the Minor Project montage to finish.");
      const payload = minorCommand(body.action, body.keys);
      if (body.action === "play") {
        setMontageRunning(true);
        started = true;
      }
      const result = await dashboardTtsBridge.executeLua(projectBroadcastScript(payload), { bypassBroadcastHold: true });
      const status = typeof result.returnValue === "string" ? JSON.parse(result.returnValue) : result.returnValue;
      if (result.error || result.timedOut || !status?.ok) {
        throw new Error(result.error || status?.error || "No bundle confirmation from TTS. Check the table before retrying.");
      }
      sendJson(response, 200, { ok: true, montage: isMontageRunning() });
    } catch (error) {
      if (started) setMontageRunning(false);
      sendJson(response, 400, { error: error instanceof Error ? error.message : "Project bundle failed." });
    }
    return;
  }

  if (
    request.method === "POST"
    && (pathname === "/api/project-deck-broadcast/apply"
      || pathname === "/api/project-launch-broadcast/apply")
  ) {
    try {
      const body = (await readRequestJson(request)) as { sessionId?: string; cardId?: string } | null;
      const sessionId = typeof body?.cardId === "string" && body.cardId
        ? body.cardId
        : (typeof body?.sessionId === "string" ? body.sessionId : "");
      if (!sessionId) {
        sendJson(response, 400, { error: "sessionId is required." });
        return;
      }
      const pending = await pendingBroadcastForApply(sessionId);
      if (!pending) {
        sendJson(response, 404, { error: "That project is not waiting for a Launch broadcast." });
        return;
      }
      const prior = broadcastSaveRecord(sessionId);
      // Restyle from this click; TTS confirmation is not required for the Dashboard card.
      // Do not start Companion sheet-sync here — that catch-up waits for the FadeIn push.
      const payload = pending.broadcastType === "Minor"
        ? minorCommand("single", [sessionId])
        : buildProjectLaunchBroadcastLuaPayload(pending);
      const applyStarted = Date.now();
      const script = projectBroadcastScript(payload);
      noteBroadcastApplied(sessionId, pending.roomId, { notify: false });
      const result = await dashboardTtsBridge.executeLua(script, { bypassBroadcastHold: true }).catch((error: unknown) => {
        restoreBroadcastSaveRecord(sessionId, prior);
        throw error;
      });
      let applied: { ok?: boolean; error?: string | null; showing?: boolean } | undefined;
      if (typeof result.returnValue === "string") {
        try {
          applied = JSON.parse(result.returnValue) as {
            ok?: boolean;
            error?: string | null;
            showing?: boolean;
          };
        } catch {
          applied = undefined;
        }
      } else if (result.returnValue && typeof result.returnValue === "object") {
        applied = result.returnValue as { ok?: boolean; error?: string | null; showing?: boolean };
      }
      const appliedOk = applied?.ok;
      if (result.error || result.timedOut || appliedOk === false) {
        restoreBroadcastSaveRecord(sessionId, prior);
      }
      // The passive save push releases Companion sync after successful settlement.
      if (applied && (applied as { verbose?: boolean }).verbose) {
        console.log(
          "[dashboard] Project Broadcast apply returned from TTS.",
          {
            sessionId,
            startedAt: new Date(applyStarted).toISOString(),
            tookMs: Date.now() - applyStarted,
            timedOut: result.timedOut === true,
            error: result.error ?? applied.error ?? null,
          },
        );
      }
      sendJson(response, 200, {
        ...result,
        showing: true,
        returnValue: applied ?? result.returnValue,
        ...(appliedOk === false && applied?.error ? { error: applied.error } : {}),
      });
    } catch (error: unknown) {
      sendJson(response, 500, {
        error: error instanceof Error ? error.message : "Could not broadcast Launch results.",
      });
    }
    return;
  }

  if (
    request.method === "POST"
    && (pathname === "/api/project-deck-broadcast/dismiss"
      || pathname === "/api/project-launch-broadcast/dismiss")
  ) {
    try {
      const body = (await readRequestJson(request)) as {
        sessionId?: string;
        cardId?: string;
        kind?: string;
      } | null;
      const cardId = typeof body?.cardId === "string" && body.cardId
        ? body.cardId
        : (typeof body?.sessionId === "string" ? body.sessionId : "");
      if (!cardId) {
        sendJson(response, 400, { error: "sessionId is required." });
        return;
      }
      const kindFromBody = body?.kind === "completed"
        || body?.kind === "rushFailure"
        || body?.kind === "rushAdvance"
        || body?.kind === "rushCompleted"
        || body?.kind === "launch"
        ? body.kind
        : undefined;
      const cached = cachedPendingBroadcast(cardId);
      const pending = cached
        ?? (kindFromBody ? undefined : await pendingBroadcastForApply(cardId));
      const prior = broadcastSaveRecord(cardId);
      const payloadJson = JSON.stringify({
        dismiss: true,
        sessionId: pending?.sessionId
          ?? (typeof body?.sessionId === "string" && body.sessionId ? body.sessionId : cardId),
        cardId: pending?.cardId || cardId,
        kind: pending?.kind ?? (kindFromBody === "launch" ? undefined : kindFromBody),
      });
      let delimiter = "===";
      while (payloadJson.includes(`]${delimiter}]`)) delimiter += "=";
      const script = `return GlobalDashboardProjectLaunchBroadcast([${delimiter}[${payloadJson}]${delimiter}])`;
      const dismissStarted = Date.now();
      // Hide first. Marking dismissed before this queued sheet-mirror executeLua ahead of FadeOut.
      const result = await dashboardTtsBridge.executeLua(script, { bypassBroadcastHold: true });
      let applied: { ok?: boolean; error?: string | null } | undefined;
      if (typeof result.returnValue === "string") {
        try {
          applied = JSON.parse(result.returnValue) as { ok?: boolean; error?: string | null };
        } catch {
          applied = undefined;
        }
      } else if (result.returnValue && typeof result.returnValue === "object") {
        applied = result.returnValue as { ok?: boolean; error?: string | null };
      }
      const appliedOk = applied?.ok;
      if (result.error || result.timedOut || appliedOk === false) {
        restoreBroadcastSaveRecord(cardId, prior);
      } else {
        noteBroadcastDismissed(cardId, {
          notify: false,
          waitForFade: (applied as { waitForFade?: boolean } | undefined)?.waitForFade === true,
        });
      }
      if (applied && (applied as { verbose?: boolean }).verbose) {
        console.log(
          "[dashboard] Project Broadcast dismiss returned from TTS.",
          {
            cardId,
            startedAt: new Date(dismissStarted).toISOString(),
            tookMs: Date.now() - dismissStarted,
            timedOut: result.timedOut === true,
            error: result.error ?? applied.error ?? null,
          },
        );
      }
      sendJson(response, 200, {
        ...result,
        returnValue: applied ?? result.returnValue,
        ...(appliedOk === false && applied?.error ? { error: applied.error } : {}),
      });
    } catch (error: unknown) {
      sendJson(response, 500, {
        error: error instanceof Error ? error.message : "Could not dismiss Launch broadcast.",
      });
    }
    return;
  }

  if (request.method === "POST" && pathname === "/api/complications/create") {
    try {
      const body = await readRequestJson(request);
      const payload = body as { target?: ComplicationsTarget; charKey?: string; result?: string } | null;
      const target = payload?.target;
      if (
        !target ||
        typeof target.color !== "string" ||
        typeof target.rollId !== "string" ||
        typeof target.rollType !== "string" ||
        typeof target.playerLabel !== "string" ||
        typeof target.margin !== "number"
      ) {
        sendJson(response, 400, { error: "Request must include a complete target roll." });
        return;
      }
      if (!payload?.charKey) {
        sendJson(response, 400, { error: "That seat has no character." });
        return;
      }
      const created = await createComplicationsRoom(target, payload.charKey, payload.result);
      sendJson(response, 200, created);
    } catch (error: unknown) {
      sendJson(response, 500, {
        error: error instanceof Error ? error.message : "Could not create Complications room."
      });
    }
    return;
  }

  if (request.method === "GET" && pathname.startsWith("/api/complications/room/")) {
    const roomId = decodeURIComponent(pathname.slice("/api/complications/room/".length));
    if (!roomId) {
      sendJson(response, 400, { error: "Missing room id." });
      return;
    }
    try {
      const state = await fetchComplicationsRoomState(roomId);
      sendJson(response, 200, state);
    } catch (error: unknown) {
      sendJson(response, 500, {
        error: error instanceof Error ? error.message : "Could not read Complications room."
      });
    }
    return;
  }

  if (request.method === "POST" && pathname === "/api/complications/apply") {
    try {
      const body = (await readRequestJson(request)) as {
        roomId?: string;
        color?: string;
        rollId?: string;
        finalTotal?: number;
        margin?: number;
        rollType?: string;
        result?: string;
        playerLabel?: string;
      } | null;
      if (!body?.roomId || !body.color || !body.rollId || typeof body.finalTotal !== "number") {
        sendJson(response, 400, { error: "roomId, color, rollId, and finalTotal are required." });
        return;
      }
      const finished = await fetchComplicationsRoomResult(body.roomId);
      if (finished.target.color !== body.color || finished.target.rollId !== body.rollId ||
          finished.finalTotal !== body.finalTotal) {
        sendJson(response, 409, { error: "The finished game does not match this roll." });
        return;
      }
      // The browser never supplies effect data or invokes the Lua entry directly.
      const { payload, notices } = buildComplicationsApplyPayload(finished, body.roomId);
      const payloadJson = JSON.stringify(payload);
      let delimiter = "===";
      while (payloadJson.includes(`]${delimiter}]`)) delimiter += "=";
      const script = `return GlobalDashboardComplicationsApply([${delimiter}[${payloadJson}]${delimiter}])`;
      const result = await dashboardTtsBridge.executeLua(script);
      let applied: { ok?: boolean; error?: string | null } | undefined;
      if (typeof result.returnValue === "string") {
        try {
          applied = JSON.parse(result.returnValue) as { ok?: boolean; error?: string | null };
        } catch {
          applied = undefined;
        }
      } else if (result.returnValue && typeof result.returnValue === "object") {
        applied = result.returnValue as { ok?: boolean; error?: string | null };
      }
      const appliedOk = applied?.ok;
      // Always return a structured returnValue so the browser can read `.ok` / `.error`
      // (the TTS bridge delivers Global JSON as a string).
      const normalized = {
        ...result,
        notices,
        returnValue: applied ?? result.returnValue,
        ...(appliedOk === false && applied?.error
          ? { error: applied.error }
          : {}),
      };
      if (!result.error && !result.timedOut && appliedOk !== false && body.roomId) {
        try {
          await acknowledgeAppliedDeck(body.roomId);
        } catch (ackError: unknown) {
          sendJson(response, 200, {
            ...normalized,
            warning: ackError instanceof Error ? ackError.message : "Applied in Tabletop Simulator, but the companion still lists the game.",
          });
          return;
        }
      }
      sendJson(response, 200, normalized);
    } catch (error: unknown) {
      sendJson(response, 500, {
        error: error instanceof Error ? error.message : "Could not apply Complications result."
      });
    }
    return;
  }

  if (request.method === "GET" && pathname === "/api/complications/finished") {
    sendJson(response, 200, { sessions: listFinishedDeckSessions() });
    return;
  }

  if (request.method === "POST" && pathname === "/api/complications/check") {
    try {
      const sessions = await checkFinishedDeckSessions();
      sendJson(response, 200, { sessions });
    } catch (error: unknown) {
      sendJson(response, 500, {
        error: error instanceof Error ? error.message : "Could not check for finished games.",
      });
    }
    return;
  }

  if (request.method === "GET" && pathname === "/api/health") {
    sendJson(response, 200, {
      ok: true,
      hasOpenAiKey: Boolean(config.openAiApiKey),
      textModel: config.textModel,
      imageModel: config.imageModel,
      ...chronicleHealthInfo(config)
    });
    return;
  }

  if (request.method === "POST" && pathname === "/api/npcs/generate") {
    const parsed = parseGenerateNpcRequest(await readRequestJson(request));
    sendJson(response, 200, await generateNpcs(config, parsed));
    return;
  }

  if (request.method === "POST" && pathname === "/api/npcs/image") {
    const parsed = parseGenerateImageRequest(await readRequestJson(request));
    sendJson(response, 200, await generateNpcImage(config, parsed.npc));
    return;
  }

  if (request.method === "POST" && pathname === "/api/npcs/reroll-field") {
    const parsed = parseRerollFieldRequest(await readRequestJson(request));
    sendJson(response, 200, { npc: await rerollNpcField(config, parsed.npc, parsed.field, parsed.prompt, parsed.quickTags) });
    return;
  }

  sendJson(response, 404, { error: "API route not found" });
};

const tryHandleDedicatedRoutes = async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "127.0.0.1"}`);
  const pathname = url.pathname;

  if (isDev && request.method === "GET" && pathname === CHROME_DEVTOOLS_WORKSPACE_PATH) {
    if (!isLocalDashboardHost(request.headers.host)) {
      response.writeHead(403);
      response.end();
      return true;
    }
    const uuid = readOrCreateWorkspaceUuid(chromeDevtoolsWorkspaceCachePath(dashboardRoot));
    sendJson(response, 200, chromeDevtoolsWorkspacePayload(dashboardRoot, uuid));
    return true;
  }

  if (pathname === "/api/term-images" || pathname === "/api/term-images/text") {
    await handleTermImages(request, response, url);
    return true;
  }

  if (pathname === "/api/headshot-crops") {
    await handleHeadshotCrops(request, response, url);
    return true;
  }

  if (pathname === "/api/npc-overrides") {
    await handleNpcOverrides(request, response, url);
    return true;
  }

  if (pathname === "/api/memoriam-npcs") {
    await handleMemoriamNpcs(request, response);
    return true;
  }

  if (pathname === "/api/scene-deck") {
    await handleDataFile(request, response, await sceneDeck, parseSceneDeckPatch);
    return true;
  }

  if (pathname === "/api/npc-stats") {
    await handleDataFile(request, response, await npcStats, parseNpcStatsPatch, async (before, after, patch) => {
      const edited = editedStatsKeys(before, after, Object.keys(patch));
      if (edited.length > 0) {
        await markPending(npcStatsPendingPath, edited, new Date(), before);
      }
    });
    return true;
  }

  if (pathname === "/api/scene-library") {
    await handleDataFile(request, response, await sceneLibrary, parseSceneLibraryPatch);
    return true;
  }

  if (pathname === "/api/roll-chronicle") {
    await handleDataFile(request, response, await rollChronicle, parseRollChroniclePatch);
    return true;
  }

  if (pathname === "/api/lab-notes" && isDev) {
    await handleLabNotes(request, response, url);
    return true;
  }

  if (pathname.startsWith("/api/")) {
    await handleApi(request, response, pathname);
    return true;
  }

  if (request.method === "GET" && pathname.startsWith("/term-images/")) {
    await serveTermImage(response, pathname);
    return true;
  }

  if (request.method === "GET" && pathname.startsWith("/figurine-images/")) {
    const requested = decodeURIComponent(pathname.slice("/figurine-images/".length));
    const key = requested.replace(/\.webp$/, "");
    const filename = figureFilename(key) ?? `npc_${requested}`;
    await serveSafeWebp(response, [namedNpcImageDir, genericNpcImageDir], filename, "Invalid NPC figurine image filename.");
    return true;
  }

  if (request.method === "GET" && pathname.startsWith("/scenes-assets/")) {
    await serveSafeWebp(
      response,
      [scenesAssetDir],
      decodeURIComponent(pathname.slice("/scenes-assets/".length)),
      "Invalid scenes asset filename."
    );
    return true;
  }

  if (request.method === "GET" && pathname.startsWith("/sheet-art/")) {
    await serveSafeWebp(
      response,
      sheetArtDirs,
      `${decodeURIComponent(pathname.slice("/sheet-art/".length))}.webp`,
      "Invalid sheet art name."
    );
    return true;
  }

  if (request.method === "GET" && pathname.startsWith("/pc-sheet-assets/")) {
    await servePcSheetAsset(response, pathname);
    return true;
  }

  return false;
};

const attachRequestHandler = (httpServer: ReturnType<typeof createServer>, handleFallback: (request: IncomingMessage, response: ServerResponse) => void): void => {
  httpServer.on("request", (request, response) => {
    void (async () => {
      try {
        if (await tryHandleDedicatedRoutes(request, response)) {
          return;
        }
        handleFallback(request, response);
      } catch (error: unknown) {
        if (!response.headersSent) {
          sendError(response, error);
        }
      }
    })();
  });
};

void (async () => {
  await refreshSheetExports();
  const httpServer = createServer();

  if (isDev) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      configFile: path.join(dashboardRoot, "vite.config.ts"),
      server: { middlewareMode: true, hmr: { server: httpServer } },
      appType: "spa"
    });
    attachRequestHandler(httpServer, (request, response) => {
      vite.middlewares(request, response, () => {
        response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Not found");
      });
    });
  } else {
    attachRequestHandler(httpServer, (request, response) => {
      const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "127.0.0.1"}`);
      void serveFile(response, url.pathname);
    });
  }

  const playerMapPins = playerMapPinConfigFromEnv();
  if (playerMapPins) {
    startPlayerMapPinRelay(ttsEventHub, playerMapPins);
    console.log(`Player Map pin relay → ${playerMapPins.endpointBase} (session ${playerMapPins.sessionCode})`);
  }

  if (chroniclePushConfig) {
    console.log(
      `Companion chronicle push → ${chroniclePushConfig.endpointBase} (session ${chroniclePushConfig.sessionCode})`,
    );
    void maybePushChronicleFromStore(ttsOffline, chroniclePushConfig, "offline");
  }

  startComplicationsFeed();

  // Single-user machine: free 8788 (or PORT) if a prior Dashboard left it held.
  const claimScript = path.join(dashboardRoot, "..", "scripts", "claim-local-port.mjs");
  const claim = spawnSync(process.execPath, [claimScript, String(config.port)], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (claim.stderr) process.stderr.write(claim.stderr);
  if (claim.status !== 0) {
    throw new Error(
      claim.stderr?.trim()
        || claim.stdout?.trim()
        || `Could not claim port ${config.port} (claim-local-port exited ${claim.status ?? "null"}).`,
    );
  }

  httpServer.listen(config.port, "127.0.0.1", () => {
    console.log(`Storyteller dashboard listening on http://127.0.0.1:${config.port}`);
    console.log(chronicleHealthInfo(config).chronicleStatus);
    console.log(`Named NPC images: ${namedNpcImageDir}`);
    if (isDev) {
      console.log("Vite HMR is enabled (--dev).");
    }
    if (!existsSync(namedNpcImageDir)) {
      console.error("Named NPC image folder is missing.");
    }
  });
})().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
