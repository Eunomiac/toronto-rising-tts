/** Browser regression checks against the running Vite dashboard.
 * TTS snapshots and command replies are intercepted in this browser only.
 * No game connection or private save/artwork is required.
 */
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const catalogs = JSON.parse(
  fs.readFileSync(new URL("../data/scene-catalogs.json", import.meta.url)),
);
const genericCatalog = JSON.parse(
  fs.readFileSync(new URL("../data/generic-npcs.json", import.meta.url)),
);
const keptFigurine = genericCatalog.npcs.find((entry) => entry.catalog === true);
assert(keptFigurine, "The fixture needs a catalog generic for kept-character deletion");
const npc = catalogs.namedNpcs.find((n) => n.pickerGroups.length).characterKey;
const pc =
  catalogs.pcs.find((n) => n.characterKey === "aishe") ?? catalogs.pcs[0];
const dt = { year: 2010, month: 10, day: 17, hour: 22, minute: 0 };
const world = {
  ok: true,
  phase: {
    phase: "Play",
    subPhase: "Scene",
    sessionName: "Browser verification",
    sessionStartDowntime: false,
    memoriamActive: false,
  },
  scene: {
    liveKey: "browser-scene",
    liveTitle: "Browser verification",
    liveLinked: false,
    districtKey: catalogs.districts[0].key,
    siteKey: catalogs.sites[0].key,
    tableKey: "Table A",
    placementMode: "STANDARD",
    topFog: false,
    weather: { thunder: false, indoors: false },
  },
  clock: {
    running: false,
    activeClock: "scene",
    scene: dt,
    presentDay: dt,
    datetime: dt,
  },
  soundscape: {
    lanes: [],
    musicEnabled: false,
    musicSuppressed: false,
    siteSilent: true,
    featuredActive: false,
    sessionIntroActive: false,
  },
  seats: {
    seats: [
      {
        seat: "Pink",
        kind: "pc",
        tableSlot: 1,
        isPresent: true,
        charKey: pc.characterKey,
        absentFromSession: false,
      },
      {
        seat: "Orange",
        kind: "pc",
        tableSlot: 2,
        isPresent: false,
        charKey: "rashid",
        absentFromSession: false,
      },
      {
        seat: "NPC1",
        kind: "npc",
        tableSlot: 6,
        isPresent: true,
        characterKey: npc,
      },
    ],
    stage: [{ characterKey: npc, u: 0.5, v: 0.65, lightMode: "STANDARD" }],
    generics: [],
    scatter: [],
    spotlightOrder: [],
    spotlightFrontIndex: 1,
    trackers: {},
  },
  rolls: {
    pcs: [
      {
        color: "Pink",
        name: "Aishe",
        rollId: "pc-test",
        rollType: "standard",
        phase: "preRoll",
        wpReroll: false,
        done: false,
        pool: { normal: 4 },
        dice: [],
        conditions: "",
        canModifyPool: true,
      },
    ],
    storyteller: {
      canInitiate: true,
      slots: [],
      live: {
        rollId: "npc-test",
        rollType: "standard",
        label: "Test NPC",
        npcCharacterKey: npc,
        phase: "preRoll",
        hint: "Ready",
        wpReroll: false,
        pool: { normal: 4 },
        dice: [],
        secret: false,
        quiet: false,
        bloodSurge: false,
        actions: {
          roll: true,
          rollEnabled: true,
          half: true,
          halfEnabled: true,
          wp: false,
          recalc: false,
          reroll: false,
          confirm: false,
          oblivChoice: false,
          brutalChoice: false,
        },
      },
    },
    werewolves: [],
    oblivionSeats: [],
  },
};
const preloadScene = {
  key: "preload_verification",
  title: "Preload verification",
  placementMode: "standard",
  linked: false,
  status: "new",
  sessionScene: {
    clock: dt,
    npcWorld: {
      placements: {
        [npc]: { u: 0.5, v: 0.65, npcLightMode: "STANDARD" },
      },
    },
  },
};
const greenScene = { ...preloadScene, key: "departing_verification", title: "Departing verification", status: "ongoing" };
const offstageNpc = catalogs.namedNpcs.find((entry) => entry.characterKey !== npc && entry.filename);
assert(offstageNpc, "The fixture needs a second NPC with figurine art");
const catalogNpcByKey = new Map(catalogs.namedNpcs.map((entry) => [entry.characterKey, entry]));
const ungroupedNpc = catalogs.namedNpcs.find((entry) => entry.catalog === true
  && (catalogNpcByKey.get(entry.variantOfUnique) ?? entry).pickerGroups.length === 0);
assert(ungroupedNpc, "The fixture needs an ungrouped catalog NPC");
world.seats.preloaded = [offstageNpc.characterKey];
world.scene.departedKey = greenScene.key;
const output = path.join(os.tmpdir(), "toronto-rising-dnd-smoke");
fs.mkdirSync(output, { recursive: true });
const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ??
  (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
const browser = await chromium.launch({
  executablePath,
  headless: true,
  env: { ...process.env, XDG_CONFIG_HOME: output, XDG_CACHE_HOME: output },
});
setTimeout(() => {
  console.error("browser check timed out");
  process.exit(2);
}, 90000).unref();
try {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });

  const commands = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Keep all test persistence in this browser; do not add the fixture scene to the author's deck.
  const roster = JSON.parse(
    fs.readFileSync(new URL("../data/npc-roster.json", import.meta.url)),
  ).layout;
  await page.route("**/api/tts-bridge-status", (route) => route.fulfill({ json: { usable: true, message: "Browser fixture" } }));
  await page.route("**/api/tts-snapshots*", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/tts-snapshots/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/roll-chronicle", (route) => route.fulfill({ json: { entries: [], permanent: {} } }));
  await page.route("**/api/tts/events", (route) => route.fulfill({ contentType: "text/event-stream", body: ": browser fixture\n\n" }));
  let deckFile = { deck: [], previews: [], notes: {}, roster, seeded: true };
  let libraryFile = { scenes: [preloadScene, greenScene], seeded: true };
  await page.route("**/api/scene-deck", (route) => {
    if (route.request().method() === "PUT") deckFile = { ...deckFile, ...route.request().postDataJSON() };
    return route.fulfill({ json: deckFile });
  });
  await page.route("**/api/scene-library", (route) => {
    if (route.request().method() === "PUT") libraryFile = { ...libraryFile, ...route.request().postDataJSON() };
    return route.fulfill({ json: libraryFile });
  });
  let releaseWriteBack;
  const waitForHold = new Promise((resolve) => { releaseWriteBack = resolve; });
  let returnedStaleRow = false;
  let keptDeleteBody = null;
  let statsFile = {
        [npc]: {
          named: {
            kind: "mortal",
            difficultyStrong: 3,
            difficultyWeak: 5,
            health: 5,
            willpower: 5,
            physical: 3,
            social: 3,
            mental: 3,
            exceptional: [],
            attacks: [],
            powers: [],
            notes: "",
          },
        },
        "kept:browsersmoke": {
          kept: { name: "Browser Kept", figurineKey: keptFigurine.key, label: keptFigurine.label },
          named: {
            kind: "mortal", difficultyStrong: 3, difficultyWeak: 5, health: 5, willpower: 5,
            physical: 3, social: 3, mental: 3, exceptional: [], attacks: [], powers: [], notes: ""
          }
        }
  };
  await page.route("**/api/npc-stats", (route) => {
    if (route.request().method() === "PUT") {
      const patch = route.request().postDataJSON();
      if (patch["kept:browsersmoke"] !== undefined) keptDeleteBody = patch["kept:browsersmoke"];
      statsFile = { ...statsFile, ...patch };
    }
    return route.fulfill({ json: statsFile });
  });
  let rosterAssignment = null;
  await page.route("**/api/npc-roster/member", (route) => {
    rosterAssignment = route.request().postDataJSON();
    return route.fulfill({ json: { ...rosterAssignment, pickerGroups: [rosterAssignment.groupKey] } });
  });
  await page.route("**/api/tts/execute-lua", async (route) => {
    const { script } = route.request().postDataJSON();
    commands.push(script);
    let value = script.includes("GlobalDashboardWorldSnapshot")
      ? world
      : script.includes("GlobalDashboardPcSheetSnapshot")
        ? { ok: true, seats: [] }
        : { ok: true };
    if (!returnedStaleRow && script.includes("GlobalDashboardSceneLibrarySnapshot") && script.includes(greenScene.key)) {
      await waitForHold;
      returnedStaleRow = true;
      value = { ok: true, order: [greenScene.key], scenes: { [greenScene.key]: greenScene } };
    }
    await route.fulfill({
      json: { prints: [], returnValue: JSON.stringify(value) },
    });
  });
  await page.goto(`${process.env.DASHBOARD_URL ?? "http://127.0.0.1:8788"}/`, {
    waitUntil: "domcontentloaded",
  });
  await page.locator('.lab-seat-slot[data-seat-key="Pink"]').waitFor();
  console.log("page loaded", errors);
  await page.screenshot({
    path: path.join(output, "dnd-before-interactions.png"),
  });
  console.log(
    "stage tokens",
    await page.locator(".lab-stage-layer .lab-token").count(),
    "rolls",
    await page.locator("[data-tr-dnd-roll]").count(),
  );

  // Play as NPC stacks the NPC trackers under Broadcast. Health / Willpower must open the damage
  // ring on the Scenes canvas; a ring left inside the transformed seat stack is clipped and unusable.
  {
    const ringPage = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const ringErrors = [];
    const ringCommands = [];
    ringPage.on("pageerror", (e) => ringErrors.push(e.message));
    const ringWorld = {
      ...world,
      seats: {
        ...world.seats,
        seats: world.seats.seats.map((row) => row.seat === "Pink"
          ? { ...row, playingNpcKey: npc }
          : row),
        trackers: {
          [npc]: { healthSup: 0, healthAgg: 0, wpSup: 0, wpAgg: 0, hunger: 1, rage: 0 }
        }
      }
    };
    await ringPage.route("**/api/tts-bridge-status", (route) => route.fulfill({ json: { usable: true, message: "Browser fixture" } }));
    await ringPage.route("**/api/tts-snapshots*", (route) => route.fulfill({ json: {} }));
    await ringPage.route("**/api/tts-snapshots/**", (route) => route.fulfill({ json: {} }));
    await ringPage.route("**/api/roll-chronicle", (route) => route.fulfill({ json: { entries: [], permanent: {} } }));
    await ringPage.route("**/api/tts/events", (route) => route.fulfill({ contentType: "text/event-stream", body: ": browser fixture\n\n" }));
    await ringPage.route("**/api/scene-deck", (route) => route.fulfill({ json: { deck: [], previews: [], notes: {}, roster, seeded: true } }));
    await ringPage.route("**/api/scene-library", (route) => route.fulfill({ json: { scenes: [preloadScene, greenScene], seeded: true } }));
    await ringPage.route("**/api/npc-stats", (route) => route.fulfill({ json: statsFile }));
    await ringPage.route("**/api/tts/execute-lua", async (route) => {
      const { script } = route.request().postDataJSON();
      ringCommands.push(script);
      const value = script.includes("GlobalDashboardWorldSnapshot")
        ? ringWorld
        : script.includes("GlobalDashboardPcSheetSnapshot")
          ? { ok: true, seats: [{ color: "Pink", charKey: pc.characterKey, charName: "Aishe", connected: true }] }
          : { ok: true };
      await route.fulfill({ json: { prints: [], returnValue: JSON.stringify(value) } });
    });
    await ringPage.goto(`${process.env.DASHBOARD_URL ?? "http://127.0.0.1:8788"}/`, { waitUntil: "domcontentloaded" });
    const playSeat = ringPage.locator('.lab-seat-slot[data-seat-key="Pink"]');
    await playSeat.waitFor();
    await playSeat.click();
    const npcTrackers = ringPage.getByRole("dialog", { name: /trackers$/ });
    await npcTrackers.waitFor();
    await npcTrackers.locator(".lab-track").filter({ has: ringPage.locator(".lab-track-icon.health") }).click();
    const superficial = ringPage.getByRole("menuitem", { name: "Superficial", exact: true });
    await superficial.waitFor();
    const ringBox = await superficial.boundingBox();
    assert(ringBox && ringBox.width > 20 && ringBox.height > 20, "Play-as-NPC Health ring did not appear on the canvas");
    assert.equal(await superficial.isVisible(), true);
    assert.equal(await ringPage.locator(".lab-canvas .lab-trait-ring-host .pc-ring-layer").count(), 1);
    assert.equal(await ringPage.locator(".lab-seat-stack .pc-ring-layer").count(), 0);
    const assigned = ringPage.waitForRequest((request) =>
      request.url().endsWith("/api/tts/execute-lua")
      && request.postDataJSON().script.includes('"op":"npcTracker"')
      && request.postDataJSON().script.includes('"which":"health"')
      && request.postDataJSON().script.includes('"mode":"addSuper"'));
    await ringPage.getByRole("menuitem", { name: "Superficial", exact: true }).click();
    await assigned;
    await ringPage.screenshot({ path: path.join(output, "play-as-npc-health-ring.png") });
    assert.deepEqual(ringErrors, []);
    await ringPage.close();
    console.log("PASS Play-as-NPC Health click opens the damage ring on the Scenes canvas");
  }

  const greenChip = page.locator(`[data-tr-dnd-deck="${greenScene.key}"][data-tr-dnd-deck-status="ongoing"]`);
  await greenChip.hover();
  await page.mouse.down();
  await greenChip.waitFor({ state: "hidden" });
  await page.mouse.up();
  const writeBackAck = page.waitForResponse((response) => response.url().endsWith("/api/tts/execute-lua")
    && response.request().postDataJSON().script.includes('"op":"ackSceneWriteBack"')
    && response.request().postDataJSON().script.includes(greenScene.key));
  releaseWriteBack();
  await writeBackAck;
  assert.equal(await greenChip.count(), 0, "a delayed write-back reopened the ended scene");
  console.log("PASS holding a green scene ends it even when an ongoing snapshot arrives afterwards");

  await page.getByRole("button", { name: "Scene ▸", exact: true }).click();
  const preloadRow = page.locator(".lab-advance-list li").filter({ hasText: preloadScene.title });
  await page.screenshot({ path: path.join(output, "scene-preload-control.png") });
  await preloadRow.getByRole("button", { name: "Preload", exact: true }).click();
  await page.waitForTimeout(150);
  assert(commands.some((script) => script.includes('"op":"preloadScene"') && script.includes(preloadScene.key)));
  console.log("PASS scene library Preload sends the complete scene command");
  await preloadRow.getByRole("button", { name: "Edit", exact: true }).click();
  const offstage = page.getByRole("region", { name: "Offstage preload" });
  await offstage.getByRole("textbox", { name: "Search offstage NPCs" }).fill(offstageNpc.characterKey);
  await offstage.getByRole("button", { name: "Add", exact: true }).click();
  const removeOffstage = offstage.getByRole("button", { name: `Remove ${offstageNpc.fullName} from offstage preload` });
  await removeOffstage.click();
  await removeOffstage.waitFor({ state: "hidden" });
  const preview = page.locator(".lab-gpreview");
  await preview.getByRole("button", { name: "NPC Roster" }).click();
  await preview.locator('.lab-group[draggable="true"]').first().click();
  const rosterToken = preview.locator(".lab-group.open [data-tr-dnd-roster]").first();
  const rosterKey = await rosterToken.getAttribute("data-tr-dnd-roster");
  const rosterNpc = catalogs.namedNpcs.find((entry) => entry.characterKey === rosterKey);
  assert(rosterNpc?.filename);
  await rosterToken.dragTo(offstage, { targetPosition: { x: 40, y: 120 } });
  await offstage.getByRole("button", { name: `Remove ${rosterNpc.fullName} from offstage preload` }).click();
  await preview.getByRole("button", { name: "NPC Roster" }).click();
  await offstage.getByRole("button", { name: "Add", exact: true }).click();
  await removeOffstage.waitFor();
  const sentOffstage = page.waitForResponse((response) =>
    response.url().endsWith("/api/tts/execute-lua")
    && response.request().postDataJSON().script.includes(`"preloadNpcKeys":["${offstageNpc.characterKey}"]`));
  await offstage.getByRole("button", { name: "Preload now" }).click();
  const preloadRequest = await sentOffstage;
  const preloadScript = preloadRequest.request().postDataJSON().script;
  assert(preloadScript.includes('"op":"preloadScene"'));
  assert(preloadScript.includes(`"placements":{"${npc}":`));
  assert(!preloadScript.includes(`"${offstageNpc.characterKey}":`));
  await page.screenshot({ path: path.join(output, "offstage-preload-editor.png") });
  const forkSaved = page.waitForResponse((response) => {
    if (!response.url().endsWith("/api/scene-deck") || response.request().method() !== "PUT") {
      return false;
    }
    const previews = response.request().postDataJSON().previews ?? [];
    return previews.some((row) => row.title === `${preloadScene.title} copy` && row.key !== preloadScene.key && row.status === "new" && row.linked === false);
  });
  await page.locator(".lab-gpreview").getByRole("button", { name: "Fork", exact: true }).click();
  const forkBody = (await forkSaved).request().postDataJSON();
  const copy = forkBody.previews.find((row) => row.title === `${preloadScene.title} copy`);
  const originDraft = forkBody.previews.find((row) => row.key === preloadScene.key);
  assert(copy && originDraft, "fork did not keep both the copy and the original preview");
  assert.notEqual(copy.key, originDraft.key);
  assert.deepEqual(copy.sessionScene, originDraft.sessionScene);
  assert.equal(libraryFile.scenes.find((row) => row.key === preloadScene.key).title, preloadScene.title);
  console.log("PASS forking a preview opens a separate new scene");
  const luaBeforePlayAs = commands.length;
  const previewSeat = page.locator('.lab-gpreview .lab-seat-slot[data-seat-key="Pink"]');
  await previewSeat.waitFor();
  await preview.getByRole("button", { name: "NPC Roster" }).click();
  const openRoster = preview.locator(".lab-group.open [data-tr-dnd-roster]");
  if ((await openRoster.count()) === 0) {
    await preview.locator('.lab-group[draggable="true"]').first().click();
  }
  const playToken = openRoster.first();
  const playKey = await playToken.getAttribute("data-tr-dnd-roster");
  assert(playKey, "the preview roster has no NPC to assign");
  await playToken.click({ button: "right" });
  await page.getByRole("button", { name: "Stats", exact: true }).click();
  const permanent = page.getByRole("textbox", { name: "Roleplay Notes", exact: true });
  await permanent.click();
  await page.keyboard.press("Control+b");
  await page.keyboard.type("Speak softly.");
  await page.keyboard.press("Control+b");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Pause.");
  const statsSaved = page.waitForResponse(response => response.url().endsWith("/api/npc-stats") && response.request().method() === "PUT");
  await page.keyboard.press("Escape");
  await statsSaved;
  await page.locator(".npc-stats").waitFor({ state: "detached" });
  await page.locator(".lab-scrim").filter({ has: page.locator(".lab-npc-config") }).click({ position: { x: 4, y: 4 } });
  assert.match(statsFile[playKey].named.roleplayNotes, /<strong>Speak softly.<\/strong>/);
  const playAsSaved = page.waitForResponse((response) => {
    if (!response.url().endsWith("/api/scene-deck") || response.request().method() !== "PUT") return false;
    const row = (response.request().postDataJSON().previews ?? []).find((entry) => entry.title === `${preloadScene.title} copy`);
    const slot = row?.sessionScene?.seatSlots?.Pink;
    return slot?.isPlayingNPC === true && slot?.npcCharacterKey === playKey;
  });
  await playToken.dragTo(previewSeat);
  await permanent.waitFor();
  assert.match(await permanent.innerText(), /Pause/);
  const temporary = page.getByRole("textbox", { name: "Temporary Roleplay Notes" });
  assert.equal(await temporary.inputValue(), "");
  await permanent.fill("Speak slowly.");
  await temporary.fill("Tonight only.");
  await page.getByRole("dialog", { name: "Assign Play as NPC" }).getByRole("button", { name: "Confirm", exact: true }).click();
  const savedAssignment = (await playAsSaved).request().postDataJSON().previews.find((row) => row.key === copy.key);
  assert.equal(savedAssignment.sessionScene.seatSlots.Pink.playAsRoleplayNotesTemp, "Tonight only.");
  assert.match(statsFile[playKey].named.roleplayNotes, /Speak slowly\./);
  assert(!statsFile[playKey].named.roleplayNotes.includes("Tonight"));
  assert.deepEqual(errors, []);
  console.log("PASS rich Roleplay Notes shared across Stats and assignment, with separate temporary notes");
  assert.equal(commands.length, luaBeforePlayAs, "assigning in a preview must not talk to Tabletop Simulator");
  console.log("PASS preview Play as NPC is stored on the draft and does not reach the table");
  await page.locator(".lab-gpreview").getByRole("button", { name: preloadScene.title, exact: true }).click();
  const savedDraft = page.waitForResponse((response) => response.url().endsWith("/api/scene-library")
    && response.request().method() === "PUT"
    && response.request().postDataJSON().scenes.some((row) => row.key === preloadScene.key && row.preloadNpcKeys?.includes(offstageNpc.characterKey)));
  await page.locator(".lab-gpreview").getByRole("button", { name: "Save", exact: true }).click();
  await savedDraft;
  assert.deepEqual(libraryFile.scenes.find((row) => row.key === preloadScene.key).sessionScene, preloadScene.sessionScene);
  assert.equal(libraryFile.scenes.find((row) => row.key === greenScene.key).status, "ended");
  console.log("PASS scene editor saves and preloads offstage NPCs without changing placements");
  await page.keyboard.press("Escape");
  await page.locator(".lab-gpreview").waitFor({ state: "detached" });
  await page.keyboard.press("Escape");

  await page.locator('.lab-conditions-head').first().click();
  const conditionModal = page.locator('.lab-conditions-modal');
  for (const id of ['WPRerollLimit:2', 'WPRerollLimit:1', 'WPRefresh:low', 'WPRefresh:1', 'BestialNullBasicSuccess', 'BestialNullCrit', 'NoMessyReroll', 'ExpensiveMessyReroll', 'NoDisciplineBonus']) {
    const condition = catalogs.mechanics.find((row) => row.id === id);
    assert(condition, `missing condition ${id}`);
    await conditionModal.getByRole('button', { name: condition.displayName, exact: true }).waitFor();
  }
  await conditionModal.getByRole('button', { name: 'Willpower Reroll Limit: 1', exact: true }).click();
  await conditionModal.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.waitForTimeout(150);
  assert(commands.some((script) => script.includes('WPRerollLimit:1') && script.includes('mechanics')));
  console.log('PASS nine Complications conditions are available and selecting one sends its exact id');

  if (!process.argv.includes("--complications-only")) {
  const position = async (locator) => {
    const b = await locator.boundingBox();
    assert(b, "missing element");
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const start = async (locator) => {
    const p = await position(locator);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 8, p.y - 25, { steps: 8 });
    await page.locator(".tr-dnd-chrome.is-active").waitFor();
    await page.locator(".tr-dnd-ghost").waitFor({ state: "attached" });
  };
  const finish = async (locator) => {
    await locator.scrollIntoViewIfNeeded();
    const p = await position(locator);
    await page.mouse.move(p.x, p.y, { steps: 18 });
    await page.mouse.move(p.x + 1, p.y + 1);
    await page.mouse.up();
    await page.waitForTimeout(150);
    assert.equal(await page.locator(".tr-dnd-chrome.is-active").count(), 0);
  };
  const rollsBefore = () =>
    commands.filter((c) => c.includes("RollsApply")).length;
  await start(page.locator('.lab-seat-slot[data-seat-key="Pink"]').first());
  const secondary = page.locator('[data-tr-dnd-panel="B"]');
  await secondary.scrollIntoViewIfNeeded();
  const secondaryBox = await secondary.boundingBox();
  const aspectsBox = await page.locator('.lab-aspects-box').first().boundingBox();
  const seatBox = await page.locator('.lab-seat-slot[data-seat-key="Pink"]').first().boundingBox();
  assert(secondaryBox && aspectsBox && seatBox);
  assert(Math.abs(secondaryBox.x - aspectsBox.x) < 1, 'secondary panel must align with aspects');
  assert(Math.abs(secondaryBox.y - aspectsBox.y) < 1, 'secondary panel must cover the aspects row');
  assert(secondaryBox.y + secondaryBox.height <= aspectsBox.y + aspectsBox.height + 1, 'secondary panel must fit inside the aspects row');
  assert(secondaryBox.y + secondaryBox.height < seatBox.y, 'secondary panel obscures seats');
  const seatHit = await page.evaluate(({x,y}) => document.elementFromPoint(x,y)?.closest('[data-chair]')?.getAttribute('data-seat-key'), {x: seatBox.x + seatBox.width / 2, y: seatBox.y + seatBox.height / 2});
  assert.equal(seatHit, 'Pink', 'seat must remain an actual pointer target during a drag');
  console.log('PASS secondary panel covers aspects and leaves seats reachable');
  await page.screenshot({ path: path.join(output, "dnd-seat-drag.png") });
  await finish(page.locator('[data-tr-dnd-bin="std"]').first());
  assert(
    commands.some(
      (c) => c.includes('"op":"initiate"') && c.includes('"color":"Pink"'),
    ),
  );
  assert.equal(
    commands.filter(
      (c) => c.includes('"op":"initiate"') && c.includes('"color":"Pink"'),
    ).length,
    1,
    "drop committed more than once",
  );
  console.log("PASS present PC → roll bin");
  await start(page.locator('.lab-seat-slot[data-seat-key="Orange"]').first());
  await finish(page.locator('[data-tr-dnd-bin="disc"]').first());
  assert(
    commands.some(
      (c) => c.includes('"op":"initiate"') && c.includes('"color":"Orange"'),
    ),
  );
  console.log("PASS absent PC → roll bin");
  await start(page.locator('[data-tr-dnd-roll="pcRollPreroll"] .roll-name').first());
  await finish(page.locator('.lab-seat-slot[data-seat-key="Orange"]').first());
  assert(commands.some((c) => c.includes('"op":"duplicateRoll"') && c.includes('"toColor":"Orange"')));
  console.log('PASS roll → seat while secondary panel is open');

  await start(
    page.locator('[data-tr-dnd-roll="npcRollPreroll"] .roll-name').first(),
  );
  await finish(page.locator('[data-tr-dnd-bin="secret"]').first());
  assert(commands.some((c) => c.includes('"op":"npcRoll","secret":true')));
  console.log("PASS NPC roll ghost → secret bin");
  const stageToken = page
    .locator(".lab-stage-layer [data-tr-dnd-staged] .lab-token-head")
    .first();
  await start(stageToken);
  const rollCard = page.locator('[data-tr-dnd-roll="pcRollPreroll"]').first();
  const rc = await position(rollCard);
  await page.mouse.move(rc.x, rc.y, { steps: 20 });
  const ghost = await page.locator(".tr-dnd-ghost").boundingBox();
  assert(ghost && ghost.x > 1600, "stage ghost clipped");
  await page.screenshot({ path: path.join(output, "dnd-stage-over-roll.png") });
  await page.mouse.up();
  await page.waitForTimeout(150);
  assert(
    commands.some((c) => c.includes('"op":"retargetRoll"') && c.includes(npc)),
  );
  console.log("PASS stage → roll, ghost outside stage");
  await start(stageToken);
  await finish(page.locator('[data-tr-dnd-bin="std"]').first());
  assert(
    commands.some((c) => c.includes('"op":"npcInitiate"') && c.includes(npc) && c.includes(catalogs.namedNpcs.find((n) => n.characterKey === npc).fullName)),
  );
  console.log("PASS stage → bin");
  await start(
    page.locator('[data-tr-dnd-roll="pcRollPreroll"] .roll-name').first(),
  );
  const tokenPoint = await position(stageToken);
  await page.mouse.move(tokenPoint.x, tokenPoint.y, { steps: 20 });
  await page.mouse.move(tokenPoint.x + 1, tokenPoint.y + 1);
  await page.locator('[data-tr-dnd-hover-bin="diffLow"]').waitFor();
  await finish(page.locator('[data-tr-dnd-hover-bin="diffLow"]'));
  assert(
    commands.some(
      (c) => c.includes('"op":"difficulty"') && c.includes('"value":3'),
    ),
  );
  console.log("PASS PC roll ghost → anchored difficulty ring");
  await start(
    page.locator('[data-tr-dnd-roll="pcRollPreroll"] .roll-name').first(),
  );
  await finish(page.locator('[data-tr-dnd-bin="pool"]').first());
  await page.locator(".dice-ring-btn").first().waitFor();
  await page.keyboard.press("Escape");
  console.log("PASS roll → existing pool editor");

  await start(stageToken);
  await finish(page.locator('[data-tr-dnd-bin="edit"]').first());
  await page.locator(".lab-scrim input").first().waitFor();
  await page.keyboard.press("Escape");
  console.log("PASS NPC → existing editor");
  const countBefore = rollsBefore();
  await start(stageToken);
  await page.keyboard.press("Escape");
  await page.mouse.move(1300, 500, { steps: 8 });
  await page.mouse.up();
  assert.equal(await page.locator(".tr-dnd-chrome.is-active").count(), 0);
  assert.equal(rollsBefore(), countBefore);
  console.log("PASS Escape cancels captured stage gesture");
  await page.locator(".lab-dock-rail").click();

  assert.equal(await page.locator(".lab-group.open").count(), 0, "a roster group started open");
  const preloadedBox = page.locator(".lab-preloaded");
  await preloadedBox.getByText("Preloaded offstage").waitFor();
  assert.equal(await preloadedBox.locator(`[data-tr-dnd-roster="${offstageNpc.characterKey}"]`).count(), 1, "preloaded offstage NPC was not shown");
  console.log("PASS roster starts closed and shows preloaded offstage NPCs above every catalog tab");

  const ungroupedGroup = page.locator(`.lab-group[title*="${ungroupedNpc.fullName}"]`).first();
  await ungroupedGroup.click();
  const ungroupedToken = page.locator(`.lab-group.open [data-tr-dnd-roster="${ungroupedNpc.characterKey}"]`);
  await ungroupedToken.waitFor();
  const assignmentTarget = page.locator('.lab-group[draggable="true"]:not(.open)').first();
  const assignmentGroupLabel = (await assignmentTarget.locator(".lab-group-label").textContent()).trim();
  const assignmentResponse = page.waitForResponse((response) => response.url().endsWith("/api/npc-roster/member"));
  await assignmentTarget.evaluate((target, characterKey) => {
    const transfer = new DataTransfer();
    transfer.setData("application/x-tr-npc", characterKey);
    target.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, ungroupedNpc.characterKey);
  await assignmentResponse;
  const canonicalUngrouped = ungroupedNpc.variantOfUnique?.trim() || ungroupedNpc.characterKey;
  assert.equal(rosterAssignment?.characterKey, canonicalUngrouped, "roster assignment used the wrong NPC key");
  assert.equal(typeof rosterAssignment?.groupKey, "string");
  assert.notEqual(rosterAssignment.groupKey, "catalogUngrouped");
  console.log(`PASS dropping an ungrouped NPC into ${assignmentGroupLabel} saves one exclusive roster membership`);

  await page.getByTitle("New category").click();
  await page.getByPlaceholder("Category name").fill("Pin Filing");
  const categorySave = page.waitForRequest((request) => request.url().endsWith("/api/scene-deck") && request.method() === "PUT");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await categorySave;
  const categoryHead = page.locator("[data-tr-roster-category]").filter({ hasText: "Pin Filing" });
  await categoryHead.waitFor();
  const filingGroup = page.locator('.lab-group[draggable="true"]').first();
  // The roster scrolls during drag. Check the label of the group Chromium actually picked up.
  await page.evaluate(() => document.addEventListener("dragstart", event => {
    window.draggedLabel = event.target.closest(".lab-group")?.querySelector(".lab-group-label")?.textContent.trim();
  }, { capture: true, once: true }));
  const filingSave = page.waitForRequest((request) => request.url().endsWith("/api/scene-deck") && request.method() === "PUT");
  await filingGroup.locator(".lab-group-label").dragTo(categoryHead);
  const filingBody = (await filingSave).postDataJSON();
  const filedSection = page.locator(".lab-cat").filter({ has: page.locator(".lab-cat-name", { hasText: "Pin Filing" }) });
  const filingLabel = await page.evaluate(() => window.draggedLabel);
  assert(filingLabel, "no roster group drag started");
  await filedSection.locator(".lab-group-label", { hasText: filingLabel }).waitFor();
  assert(Object.values(filingBody.roster.assigned).length > 0, "filing a group did not write a category assignment");
  console.log(`PASS dragging ${filingLabel} onto a Catalog category files that group there`);

  await page.getByRole("button", { name: "Generic", exact: true }).click();
  const keptToken = page.getByText("Browser Kept", { exact: true }).locator("..");
  await keptToken.click({ button: "right" });
  const deleteKept = page.getByRole("button", { name: "Delete kept character" });
  await deleteKept.click();
  await page.getByRole("button", { name: "Click again: permanently delete" }).click();
  await page.waitForFunction(() => document.querySelector(".lab-modal.npc-stats") === null);
  assert.deepEqual(keptDeleteBody, {}, "kept-character deletion did not erase the full saved record");
  console.log("PASS deleting a kept generic requires confirmation and erases its custom stats");
  await page.getByRole("button", { name: "Catalog", exact: true }).click();

  // Roster browsing: the open group is foregrounded, its compact tokens wrap instead of overflowing.
  const rosterGroups = page.locator('.lab-group[draggable="true"]');
  let largestGroup = rosterGroups.first();
  let largestCount = 0;
  for (let index = 0; index < await rosterGroups.count(); index += 1) {
    const candidate = rosterGroups.nth(index);
    const count = await candidate.locator(".lab-group-head").count();
    if (count > largestCount) {
      largestCount = count;
      largestGroup = candidate;
    }
  }
  assert(largestCount > 1, "roster fixture needs a multi-member group");
  await largestGroup.click();
  const openGroup = page.locator(".lab-group.open");
  await openGroup.locator(".lab-group-token").first().waitFor();
  // The current catalog tops out at seven members. Clone its rendered tokens to exercise the >7 layout
  // without changing the author's roster data or application state.
  const rosterMetrics = await openGroup.evaluate((node) => {
    const tokens = [...node.querySelectorAll(".lab-group-token")];
    while (node.querySelectorAll(".lab-group-token").length < 9) {
      const clone = tokens[node.querySelectorAll(".lab-group-token").length % tokens.length].cloneNode(true);
      clone.dataset.smokeClone = "true";
      node.querySelector(".lab-group-tokens").append(clone);
    }
    const container = node.querySelector(".lab-group-tokens");
    const rendered = [...container.querySelectorAll(".lab-group-token")];
    const rects = rendered.map((token) => token.getBoundingClientRect());
    const firstRow = rects.filter((rect) => Math.abs(rect.top - rects[0].top) < 1);
    return {
      flexWrap: getComputedStyle(container).flexWrap,
      columnGap: parseFloat(getComputedStyle(container).columnGap),
      rows: new Set(rects.map((rect) => Math.round(rect.top))).size,
      overflow: Math.max(...rects.map((rect) => rect.right)) - container.getBoundingClientRect().right,
      firstRowGap: firstRow.length > 1 ? firstRow[1].left - firstRow[0].right : null,
      openBackground: getComputedStyle(node).backgroundColor,
    };
  });
  const mutedGroup = page.locator(".lab-mroster-body .lab-group:not(.open)").first();
  const mutedStyle = await mutedGroup.evaluate((node) => ({
    opacity: parseFloat(getComputedStyle(node).opacity),
    filter: getComputedStyle(node).filter,
    background: getComputedStyle(node).backgroundColor,
  }));
  assert.equal(rosterMetrics.flexWrap, "wrap");
  assert(rosterMetrics.rows > 1, "nine open roster tokens should wrap onto another row");
  assert(rosterMetrics.overflow <= 1, "open roster tokens overflowed their group");
  assert((rosterMetrics.firstRowGap ?? 99) <= 1, "open roster token horizontal spacing is not compact");
  assert.equal(rosterMetrics.columnGap, 0);
  assert(mutedStyle.opacity <= 0.5, "closed roster groups were not dimmed behind the open group");
  assert.notEqual(mutedStyle.filter, "none", "closed roster groups were not visually subdued");
  assert.notEqual(rosterMetrics.openBackground, mutedStyle.background, "open roster group did not gain foreground contrast");
  await page.screenshot({ path: path.join(output, "dnd-roster-open.png") });
  await openGroup.locator("[data-smoke-clone]").evaluateAll(clones => clones.forEach(el => el.remove()));
  await openGroup.locator(".lab-group-label").click();
  console.log("PASS open roster group wraps compactly and subdues the closed groups");

  const group = page
    .locator('.lab-group[draggable="true"]')
    .filter({ has: page.locator(".lab-group-cluster") })
    .first();
  await group.waitFor();
  await group.evaluate(el => el.scrollIntoView({ block: "center" }));
  await page.evaluate(() => document.addEventListener("dragstart", event => {
    const tokens = event.target.closest(".lab-group").querySelectorAll(".headshot > img");
    window.draggedKeys = Array.from(tokens, img => decodeURIComponent(img.src.split("/").at(-1).replace(/\.webp$/, "")));
  }, { capture: true, once: true }));
  await start(group.locator(".lab-group-label"));
  const keys = await page.evaluate(() => window.draggedKeys);
  assert(keys.length > 1, "test group must have several members");
  assert.equal(
    await page.locator("[data-tr-dnd-bin]").count(),
    0,
    "group opened character bins",
  );
  assert.equal(await page.locator(".tr-dnd-ghost-count").textContent(), keys.length + " characters");
  const layer = page.locator(".lab-stage-layer").first(),
    lb = await layer.boundingBox();
  await page.mouse.move(lb.x + lb.width * 0.3, lb.y + lb.height * 0.4, {
    steps: 18,
  });
  await page.mouse.up();
  await page.waitForTimeout(150);

  for (const key of keys)
    assert.equal(
      await page
        .locator('.lab-stage-layer [data-tr-dnd-staged="' + key + '"]')
        .count(),
      1,
      "group member missing " + key,
    );
  console.log("PASS roster group → family, all members placed");
  const beforeInvalid = rollsBefore();
  await start(group.locator(".lab-group-label"));
  await finish(rollCard);
  assert.equal(rollsBefore(), beforeInvalid);
  console.log("PASS roster group → roll rejected");
  // The bottom strip remains draggable even when there is no active scene.
  world.phase.phase = "Downtime";
  world.clock.activeClock = "present";
  delete world.scene.liveKey;
  delete world.scene.liveTitle;
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator('.lab-seat-slot[data-seat-key="Pink"]').waitFor();
  assert.equal(await page.locator(".lab-stage-layer").count(), 0);
  const idleBefore = rollsBefore();
  await start(page.locator('.lab-seat-slot[data-seat-key="Pink"]').first());
  await finish(page.locator('[data-tr-dnd-bin="std"]').first());
  assert.equal(rollsBefore(), idleBefore + 1);
  console.log("PASS downtime PC → roll bin");

  world.phase.phase = "Play";
  world.clock.activeClock = "scene";
  world.scene.liveKey = "browser-scene";
  world.scene.liveTitle = "Browser verification";
  world.scene.tableKey = "Scatter";
  world.scene.placementMode = "scatter";
  world.seats.stage = [];
  world.seats.scatter = [
    {
      group: 1,
      pcs: [{ characterKey: pc.characterKey }],
      npcs: [{ characterKey: npc }],
    },
  ];
  await page.reload({ waitUntil: "domcontentloaded" });
  const scatterToken = page
    .locator(".lab-stage-layer [data-tr-dnd-staged] .lab-token-head")
    .first();
  await scatterToken.waitFor();
  const scatterBefore = rollsBefore();
  await start(scatterToken);
  await finish(page.locator('[data-tr-dnd-bin="std"]').first());
  assert.equal(rollsBefore(), scatterBefore + 1);
  console.log("PASS Scatter token → roll bin");

  // Persisted seat folds must not collapse newly loaded rolls.
  await page.evaluate(() => localStorage.setItem("tr-dashboard:roll-folds", JSON.stringify("Pink,npc")));
  world.rolls.pcs[0].phase = "resolved";
  world.rolls.pcs[0].done = true;
  world.rolls.pcs[0].result = { text: "WIN +3", margin: 3 };
  await page.reload({ waitUntil: "domcontentloaded" });
  const completed = page.locator('[data-tr-dnd-roll="pcRollPostroll"]');
  await completed.waitFor();
  assert.equal(await completed.evaluate((node) => node.classList.contains("collapsed")), false);
  assert.equal(await page.locator('[data-tr-dnd-roll="npcRollPreroll"]').evaluate((node) => node.classList.contains("collapsed")), false);
  const beforeMargin = commands.length;
  await start(completed.locator(".roll-name"));
  await finish(page.locator('[data-tr-dnd-roll="npcRollPreroll"]'));
  assert(commands.slice(beforeMargin).some((c) => c.includes('"op":"npcDifficulty"') && c.includes('"value":3')));
  console.log("PASS new rolls open despite saved folds; completed PC margin → NPC difficulty");

  }

  // Keep Complications inside the fixture and avoid touching the system clipboard.
  await page.route("**/api/complications/create", route => route.fulfill({
    json: { roomId: "fixture", stUrl: "/fixture/st", playerUrl: "/fixture/player" }
  }));
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => {} } }));
  // Complications starts the exact displayed roll, including already-confirmed results.
  for (const [index, rollType] of ["launch", "goal", "standard", "willpowerRoll", "discipline"].entries()) {
    const target = world.rolls.pcs[0];
    target.rollId = `complications-${rollType}`;
    target.rollType = rollType;
    target.phase = index % 2 ? "postRoll" : "resolved";
    target.done = index % 2 === 0;
    target.result = { text: "FAILURE -2", margin: -2 };
    target.canStartComplications = true;
    await page.reload({ waitUntil: "domcontentloaded" });
    const creation = page.waitForRequest("**/api/complications/create");
    await page.getByRole("button", { name: "Play Deck of Complications", exact: true }).click();
    const submitted = (await creation).postDataJSON().target;
    assert.equal(submitted.color, "Pink");
    assert.equal(submitted.rollType, rollType);
    assert.equal(submitted.rollId, target.rollId);
  }
  world.rolls.pcs[0].canStartComplications = false;
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator('[data-tr-dnd-roll="pcRollPostroll"]').waitFor();
  assert.equal(await page.getByRole("button", { name: "Play Deck of Complications", exact: true }).count(), 0);
  console.log("PASS Complications start for five eligible roll types, confirmed/unconfirmed targets, and unavailable state");

  await page.screenshot({ path: path.join(output, "dnd-final.png") });
  assert.deepEqual(errors, []);
  console.log("PASS no browser exceptions");
} finally {
  await browser.close();
}
