"use strict";

const assert = require("node:assert/strict");
const fs = require("fs");
const luaparse = require("luaparse");
const path = require("path");
const test = require("node:test");

const repoRoot = path.resolve(__dirname, "..", "..");

function readRepoFile(relativePath) {
  return fs.readFileSync(path.join(repoRoot, relativePath), "utf8");
}

test("soundscape site none playlist suppresses background music without defaulting to main", () => {
  const source = readRepoFile("core/soundscape.ttslua");

  [
    "backgroundMusicSuppressed",
    "local function suppressBackgroundMusic()",
    'if out.locationMusic == "none" or out.musicMood == "none" then',
    "ctx.locationMusic = bg.playlist",
    'if sn.backgroundMusic == "none" then',
    "out.locationMusic = \"none\"",
    "state.backgroundMusicSuppressed == true",
    "Background music suppressed for this site",
  ].forEach((needle) => {
    assert.ok(source.includes(needle), `missing site none BGM support: ${needle}`);
  });

  assert.equal(
    source.includes("clearNoneBackgroundMusicKeys"),
    false,
    "clearNoneBackgroundMusicKeys should be removed; explicit none must not fall through to main",
  );

  const reconcileStart = source.indexOf("local function applySoundscapeReconcileFromStateSnapshot");
  assert.ok(reconcileStart >= 0, "missing applySoundscapeReconcileFromStateSnapshot");
  const reconcileEnd = source.indexOf("\nlocal function ", reconcileStart + 1);
  const reconcileBody =
    reconcileEnd >= 0 ? source.slice(reconcileStart, reconcileEnd) : source.slice(reconcileStart);
  const suppressedIdx = reconcileBody.indexOf("state.backgroundMusicSuppressed == true");
  const enabledIdx = reconcileBody.indexOf("state.backgroundMusicEnabled == true");
  assert.ok(suppressedIdx >= 0 && enabledIdx >= 0, "reconcile should branch on suppressed and enabled");
  assert.ok(
    suppressedIdx < enabledIdx,
    "backgroundMusicSuppressed must be checked before backgroundMusicEnabled in reconcile",
  );
  assert.equal(
    reconcileBody.includes("backgroundMusicSuppressed == true then\n        if state.backgroundMusicEnabled == true"),
    false,
    "reconcile must not nest enabled check inside suppressed branch",
  );

  const applyStart = source.indexOf("function Soundscape.applyContext(context)");
  assert.ok(applyStart >= 0, "missing Soundscape.applyContext");
  const applyEnd = source.indexOf("\nfunction Soundscape.", applyStart + 1);
  const applyBody = applyEnd >= 0 ? source.slice(applyStart, applyEnd) : source.slice(applyStart);
  assert.ok(
    applyBody.includes('if locMusKey == "none" or moodKey == "none" then'),
    "applyContext must suppress BGM when locationMusic or musicMood is explicit none",
  );
  assert.equal(
    applyBody.includes("if moodKey ~= nil and locMusKey ~= nil then"),
    false,
    "applyContext must not let leftover musicMood win over site playlist none",
  );
});

test("soundscape reconcileFromState guards duplicate deferred apply", () => {
  const source = readRepoFile("core/soundscape.ttslua");

  [
    "pendingSoundscapeReconcileFingerprint",
    "soundscapeReconcileGeneration",
    "myGeneration ~= soundscapeReconcileGeneration",
    "pendingSoundscapeReconcileFingerprint == desiredFingerprint",
    "function Soundscape.consumeReconcileFadeStepsScheduled()",
  ].forEach((needle) => {
    assert.ok(source.includes(needle), `missing deferred reconcile guard: ${needle}`);
  });
});

test("soundscape runtime module exposes the planned API", () => {
  const source = readRepoFile("core/soundscape.ttslua");

  [
    "function Soundscape.reconcileFromState(opts)",
    "function Soundscape.invalidateReconcileCache()",
    "function Soundscape.markReconciledToCurrentState()",
    "function Soundscape.commitEagerSteadyState(ok)",
    "function Soundscape.applyContext(context)",
    "function Soundscape.contextFromSite(site, siteKey)",
    "function Soundscape.mergeSessionSceneNarrativeIntoContext(sessionScene, base)",
    "function Soundscape.applySessionSceneNarrativeOverrides(sessionScene)",
    "function Soundscape.setMusicMood(moodKey)",
    "function Soundscape.setLocationMusic(playlistKey)",
    "function Soundscape.playFeaturedMusic(featureKey, opts)",
    "function Soundscape.stopFeaturedMusic(opts)",
    "function Soundscape.playSessionIntro(trackKey, opts)",
    "function Soundscape.stopSessionIntro(opts)",
    "function Soundscape.finishSessionIntro()",
    "function Soundscape.describeSessionIntro()",
    "function Soundscape.resumeBackgroundMusic()",
    "function Soundscape.setWeatherCondition(weatherKey)",
    "function Soundscape.setRainLayer(rainKey)",
    "function Soundscape.setWindLayer(windKey)",
    "function Soundscape.setThunderEnabled(isEnabled)",
    "function Soundscape.triggerThunder(hitKey)",
    "function Soundscape.setLocationAudio(locationKey)",
    "function Soundscape.setIndoors(isIndoors)",
    "function Soundscape.stopAll()",
    "function Soundscape.inspectEmitters()",
    "function Soundscape.validateEmitterHealth()",
    "function Soundscape.testLayeredPlayback()",
    "function Soundscape.playDebugTrack(categoryKey, trackKey)",
    "function Soundscape.setDebugTrackVolume(categoryKey, trackKey, volume)",
    "function Soundscape.getDebugPlayingTracks()",
  ].forEach((signature) => {
    assert.ok(source.includes(signature), `missing ${signature}`);
  });
});

test("Storyteller Dashboard sound ops prime eager reconcile fingerprint", () => {
  const source = readRepoFile("dashboard/scenes.ttslua");

  const helperStart = source.indexOf("local function soundResult");
  assert.ok(helperStart >= 0, "missing soundResult helper");
  const helperEnd = source.indexOf("\nend", helperStart);
  assert.ok(
    source.slice(helperStart, helperEnd).includes("commitEagerSteadyState"),
    "soundResult should call SS.commitEagerSteadyState after steady-state mutation",
  );

  const opBody = (op) => {
    const start = source.indexOf(`if op == "${op}" then`);
    assert.ok(start >= 0, `missing ${op} op`);
    const end = source.indexOf("\n  end", start);
    return source.slice(start, end);
  };

  for (const op of ["musicMood", "locationMusic", "stopAll"]) {
    assert.ok(opBody(op).includes("soundResult("), `${op} should route through soundResult`);
  }

  const featured = opBody("featuredPlay");
  assert.equal(
    featured.includes("soundResult(") || featured.includes("commitEagerSteadyState"),
    false,
    "featured one-shots should not prime steady-state reconcile fingerprint",
  );
});

test("soundscape catalog defines generated playlists, channels, and context defaults", () => {
  const source = readRepoFile("lib/soundscape_catalog.ttslua");

  [
    "Catalog.CHANNELS",
    "Catalog.SILENT_EFFECT",
    "Catalog.TRACKS",
    "Catalog.PLAYLISTS",
    "Catalog.PLAYMODES",
    "function Catalog.getBackgroundPlaylist(playlistKey)",
    "function Catalog.getLocationTrack(trackKey)",
    "function Catalog.getFeaturedTrack(trackKey)",
    "function Catalog.getSessionIntroTrack(trackKey)",
    "function Catalog.getWeatherTrack(layerKey, trackKey)",
    "function Catalog.getDebugCategories()",
    "Catalog.WEATHER_CONDITIONS",
    "SOUNDSCAPE_MUSIC_A_1",
    "SOUNDSCAPE_MUSIC_B_1",
    "SOUNDSCAPE_MUSIC_C_1",
    "SOUNDSCAPE_SESSIONSTARTERS",
    "SOUNDSCAPE_LOCATION_A_1",
    "SOUNDSCAPE_LOCATION_B_1",
    "SOUNDSCAPE_WEATHER_RAIN",
    "SOUNDSCAPE_WEATHER_WIND",
    "SOUNDSCAPE_WEATHER_THUNDER",
    "emitterBank",
    "location2",
    "musicA",
    "musicB",
    "musicC",
    "main",
    "casaLoma",
    "weatherDucking",
    "indoorMultiplier",
    "airport",
    "gioCatacombs",
    "channelKey = \"theme\"",
    "TR_Loop",
    "TR_SessionStart",
    "Session Starter",
    "thunder1",
  ].forEach((needle) => {
    assert.ok(source.includes(needle), `missing ${needle}`);
  });

  [
    "Catalog.MUSIC_MOODS",
    "Catalog.LOCATION_MUSIC",
    "Catalog.FEATURED_MUSIC",
    "Catalog.LOCATIONS",
    "Catalog.WEATHER_RAIN",
    "Catalog.WEATHER_WIND",
    "Catalog.WEATHER_THUNDER",
    "Catalog.WEATHER_PRESETS",
    "function Catalog.getMusicMood",
    "function Catalog.getLocationMusic",
    "function Catalog.getFeaturedMusic",
    "function Catalog.getLocation(",
    "function Catalog.getRain",
    "function Catalog.getWind",
    "function Catalog.getThunder",
    "function Catalog.getWeatherPreset",
  ].forEach((needle) => {
    assert.equal(source.includes(needle), false, `stale catalog surface remains: ${needle}`);
  });
});

test("every site location track exists in the soundscape catalog", () => {
  const catalog = readRepoFile("lib/soundscape_catalog.ttslua");
  const tracksStart = catalog.indexOf("Catalog.TRACKS = {");
  const tracksEnd = catalog.indexOf("\nCatalog.PLAYMODES", tracksStart);
  assert.ok(tracksStart >= 0 && tracksEnd > tracksStart, "missing Catalog.TRACKS block");
  const locationKeys = new Set();
  for (const entry of catalog.slice(tracksStart, tracksEnd).matchAll(/\{([^{}]*)\}/g)) {
    const key = /\bkey = "([^"]+)"/.exec(entry[1]);
    if (key && /\btype = "location"/.test(entry[1])) {
      locationKeys.add(key[1]);
    }
  }
  assert.ok(locationKeys.size > 0, "no location tracks parsed from Catalog.TRACKS");

  const locations = readRepoFile("lib/locations_catalog.ttslua");
  const used = [...locations.matchAll(/location = \{[^}]*\btrack = "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(used.length > 0, "no site location tracks parsed from lib/locations_catalog.ttslua");
  const unknown = [...new Set(used.filter((track) => !locationKeys.has(track)))];
  assert.deepEqual(unknown, [], `C.Sites names location tracks the catalog does not have: ${unknown.join(", ")}`);
});

test("soundscape Unity guide documents setup and live verification steps", () => {
  const source = readRepoFile(".dev/Soundscape & Audio/SOUNDSCAPE_UNITY_SETUP.md");

  [
    "Unity 6000.0.62f1",
    "spatialBlend = 0",
    "silent",
    "inspectSoundscapeAudio",
    "Debug Soundscape",
  ].forEach((needle) => {
    assert.ok(source.includes(needle), `missing ${needle}`);
  });
});

test("soundscape runtime resolves GUID emitters and trigger effects", () => {
  const source = readRepoFile("core/soundscape.ttslua");

  [
    "require(\"lib.guids\")",
    "G.getObject",
    "guidKey",
    "getTriggerEffects",
    "playTriggerEffect",
    "triggerEffects",
    "musicGeneration",
    "featuredGeneration",
    "sessionIntroGeneration",
    "weatherGeneration",
  ].forEach((needle) => {
    assert.ok(source.includes(needle), `missing ${needle}`);
  });

  [
    "Catalog.getMusicMood",
    "Catalog.getLocationMusic",
    "Catalog.getFeaturedMusic",
    "Catalog.getLocation(",
    "Catalog.getRain",
    "Catalog.getWind",
    "Catalog.getThunder",
    "Catalog.getWeatherPreset",
  ].forEach((needle) => {
    assert.equal(source.includes(needle), false, `runtime still calls stale catalog API: ${needle}`);
  });
});

test("soundscape debug helpers expose expanded lane controls", () => {
  const source = readRepoFile("core/debug.ttslua");

  [
    "function DEBUG.soundscapeRain(rainKey)",
    "function DEBUG.soundscapeWind(windKey)",
    "function DEBUG.soundscapeThunder(mode, hitKey)",
    "function DEBUG.soundscapeFeatured(featureKey)",
    "function DEBUG.inspectSessionIntro()",
    "function DEBUG.soundscapeSessionIntro(trackKey)",
    "function DEBUG.soundscapeStopSessionIntro()",
    "function DEBUG.soundscapeStopFeatured()",
    "function DEBUG.soundscapeResumeBackground()",
    "soundscapeRain = DEBUG.soundscapeRain",
    "soundscapeWind = DEBUG.soundscapeWind",
    "soundscapeThunder = DEBUG.soundscapeThunder",
    "soundscapeFeatured = DEBUG.soundscapeFeatured",
    "inspectSessionIntro = DEBUG.inspectSessionIntro",
    "soundscapeSessionIntro = DEBUG.soundscapeSessionIntro",
  ].forEach((needle) => {
    assert.ok(source.includes(needle), `missing ${needle}`);
  });
});

test("soundscape test bed exposes a site-change simulation helper", () => {
  const source = readRepoFile(".dev/testbed/TEST BED.ttslua");

  [
    "local function SoundscapeSiteTest(site)",
    "C.Sites[site]",
    "siteData.soundscape.backgroundMusic",
    "siteData.soundscape.location",
    "Soundscape.applyContext(context)",
    "-- SoundscapeSiteTest(\"CLVestibule\")",
    "local SOUNDSCAPE_TEST_MOOD = \"main\"",
    "local SOUNDSCAPE_TEST_LOCATION = \"softIndoor\"",
    "local SOUNDSCAPE_TEST_LOCATION_MUSIC = \"casaLoma\"",
    "local SOUNDSCAPE_TEST_RAIN = \"rainHeavy\"",
    "local SOUNDSCAPE_TEST_WIND = \"windMed\"",
  ].forEach((needle) => {
    assert.ok(source.includes(needle), `missing ${needle}`);
  });
});

test("soundscape GUID registry contains all runtime emitters", () => {
  const source = readRepoFile("lib/guids.ttslua");

  [
    "SOUNDSCAPE_MUSIC_A_1",
    "SOUNDSCAPE_MUSIC_A_2",
    "SOUNDSCAPE_MUSIC_B_1",
    "SOUNDSCAPE_MUSIC_B_2",
    "SOUNDSCAPE_MUSIC_C_1",
    "SOUNDSCAPE_MUSIC_C_2",
    "SOUNDSCAPE_SESSIONSTARTERS",
    "SOUNDSCAPE_LOCATION_A_1",
    "SOUNDSCAPE_LOCATION_A_2",
    "SOUNDSCAPE_LOCATION_B_1",
    "SOUNDSCAPE_LOCATION_B_2",
    "SOUNDSCAPE_WEATHER_RAIN",
    "SOUNDSCAPE_WEATHER_WIND",
    "SOUNDSCAPE_WEATHER_THUNDER",
    "SOUNDSCAPE_MUSIC_THEME",
  ].forEach((needle) => {
    assert.ok(source.includes(needle), `missing ${needle}`);
  });
});

test("soundscape Lua files parse as Lua 5.1", () => {
  [
    "lib/soundscape_catalog.ttslua",
    "core/soundscape.ttslua",
    "core/phases.ttslua",
    "core/session_explode.ttslua",
    "core/state.ttslua",
    "core/scenes.ttslua",
    "core/global_script.ttslua",
    "core/debug.ttslua",
    "core/storyteller_panel_ui.ttslua",
    ".dev/testbed/TEST BED.ttslua",
  ].forEach((relativePath) => {
    assert.doesNotThrow(() => {
      luaparse.parse(readRepoFile(relativePath), { luaVersion: "5.1" });
    }, `${relativePath} should parse`);
  });
});

test("soundscape runtime guards crossfade timers and reload restoration", () => {
  const source = readRepoFile("core/soundscape.ttslua");

  assert.ok(source.includes("local thisGeneration = musicGeneration"), "music generation should be captured per scheduled track");
  assert.ok(source.includes("thisGeneration == musicGeneration"), "music callbacks should check generation before playing");
  assert.ok(source.includes("local thisFeaturedGeneration = featuredGeneration") || source.includes("generation ~= featuredGeneration"), "featured generation should be captured per scheduled transition");
  assert.ok(source.includes("thisFeaturedGeneration == featuredGeneration") || source.includes("generation ~= featuredGeneration"), "featured callbacks should check generation before playing");
  assert.ok(source.includes("local thisWeatherGeneration = weatherGeneration"), "weather generation should be captured per thunder schedule");
  assert.ok(source.includes("thisWeatherGeneration == weatherGeneration"), "weather callbacks should check generation before playing thunder");
  assert.ok(source.includes("state.backgroundMusicEnabled == true"), "onLoad restore should only restart background music when it was enabled");
});

test("soundscape featured and location lanes use paired emitters", () => {
  const catalog = readRepoFile("lib/soundscape_catalog.ttslua");
  const runtime = readRepoFile("core/soundscape.ttslua");
  const state = readRepoFile("core/state.ttslua");
  const guids = readRepoFile("lib/guids.ttslua");

  [
    "featuredA",
    "featuredB",
    "locationA",
    "locationB",
    "location2A",
    "location2B",
    "SOUNDSCAPE_MUSIC_A_1",
    "SOUNDSCAPE_MUSIC_A_2",
    "SOUNDSCAPE_LOCATION_A_1",
    "SOUNDSCAPE_LOCATION_A_2",
    "SOUNDSCAPE_LOCATION_B_1",
    "SOUNDSCAPE_LOCATION_B_2",
  ].forEach((needle) => {
    assert.ok(catalog.includes(needle) || guids.includes(needle) || runtime.includes(needle) || state.includes(needle), `missing paired emitter support: ${needle}`);
  });

  assert.ok(runtime.includes("activeFeaturedChannel"), "featured lane should track the active featured emitter");
  assert.ok(runtime.includes("activeLocationChannel"), "location lane should track the active location emitter");
  assert.ok(runtime.includes("locationBankForTrack"), "location playback should choose Location 1 vs Location 2 from catalog emitterBank");
  assert.ok(runtime.includes("playFeaturedEntry"), "featured playback should use paired emitter handoff helper");
  assert.ok(runtime.includes("playLocationEntry"), "location playback should use paired emitter crossfade helper");
  assert.ok(runtime.includes("silenceAllLocationChannels"), "location silence should cover both Location packs");
  const oldDelayKey = ["featuredLoop", "HandoffDelaySeconds"].join("");
  const oldFeaturedGuidKey = ["guidKey = \"SOUNDSCAPE", "FEATURED\""].join("_");
  const oldLocationGuidKey = ["guidKey = \"SOUNDSCAPE", "LOCATION\""].join("_");

  assert.equal(catalog.includes(oldDelayKey), false, "featured loop delay should be removed now that paired emitters prevent collisions");
  assert.equal(runtime.includes(oldDelayKey), false, "runtime should not apply the old featured loop handoff delay");
  assert.equal(catalog.includes(oldFeaturedGuidKey), false, "catalog should not reference the old single featured GUID");
  assert.equal(catalog.includes(oldLocationGuidKey), false, "catalog should not reference the old single location GUID");
});

test("soundscape music exclusivity uses generic featured sequencing", () => {
  const runtime = readRepoFile("core/soundscape.ttslua");

  [
    "findFeaturedSequence(trackKey)",
    "scheduleNextFeaturedTrack",
    "pauseBackgroundForFeatured",
    "pauseLocationForFeatured",
    "opts.outgoingFadeSeconds",
    "resumeBackgroundAfterFeatured",
    "resumeAmbientAfterFeatured",
    "stopFeaturedMusicInternal",
    "playFeaturedTrack(feature, playlist, trackIndex, options)",
    "state.backgroundPausedForFeatured",
    "state.locationPausedForFeatured",
    "state.featuredCompletionExpected",
    "playFeaturedEntry(feature, targetChannel, crossFadeSeconds, fromVolume)",
  ].forEach((needle) => {
    assert.ok(runtime.includes(needle), `missing music exclusivity support: ${needle}`);
  });

  assert.equal(runtime.includes("featureKey == \"TR_Intro\""), false, "featured sequencing should not special-case the Toronto Rising intro");
  assert.equal(runtime.includes("Catalog.getFeaturedTrack(\"TR_Loop\")"), false, "featured sequencing should not hardcode the Toronto Rising loop");
});

test("soundscape uses standard lane behavior by emitter count", () => {
  const runtime = readRepoFile("core/soundscape.ttslua");

  [
    "playPairedEmitterEntry(entry, options)",
    "playSingleEmitterFadeOutIn(channelKey, entry, volume, fadeSeconds)",
    "incomingFadeSeconds",
    "resolveActiveMusicChannel(state)",
    "resolveActiveFeaturedChannel(state)",
    "resolveActiveLocationChannel(state)",
    "singleEmitterTransitionGeneration[channelKey]",
    "fadeSeconds / 2",
  ].forEach((needle) => {
    assert.ok(runtime.includes(needle), `missing standard emitter-count behavior: ${needle}`);
  });

  assert.ok(runtime.includes("incomingFadeSeconds = 0"), "featured music should explicitly skip incoming fade-in");
  assert.ok(
    /playSingleEmitterFadeOutIn\([\s\S]*?"weatherRain"/.test(runtime),
    "rain should use same-emitter fade-out/fade-in"
  );
  assert.ok(
    /playSingleEmitterFadeOutIn\([\s\S]*?"weatherWind"/.test(runtime),
    "wind should use same-emitter fade-out/fade-in"
  );
  assert.ok(runtime.includes("playCatalogEntry(\"weatherThunder\", thunder, weatherVolume(naturalVol), 0)"), "thunder should play immediately at ducked volume without fade-out/fade-in");
  assert.equal(runtime.includes("playSingleEmitterFadeOutIn(\"weatherThunder\""), false, "thunder should never use same-emitter fade-out/fade-in");
});

test("session-start overture uses Music C and holds Main until the sting ends", () => {
  const runtime = readRepoFile("core/soundscape.ttslua");
  const catalog = readRepoFile("lib/soundscape_catalog.ttslua");
  const phases = readRepoFile("core/phases.ttslua");
  const constants = readRepoFile("lib/constants.ttslua");

  assert.equal(
    catalog.includes("local function getTracks(type,"),
    false,
    "getTracks first arg must not be named type (that shadows Lua type() and catalog load fails)",
  );
  assert.ok(
    catalog.includes("local function getTracks(trackType,"),
    "getTracks should take trackType so type() remains the builtin",
  );

  [
    "guidKey = \"SOUNDSCAPE_SESSIONSTARTERS\"",
    "kind = \"sessionIntro\"",
    "TR_SessionStart1",
    "effect = \"Session Starter 1\"",
    "effectIndex = 1",
    "function Catalog.getSessionIntroTrack(trackKey)",
    "function Catalog.sessionIntroKeyForSession(sessionNum)",
  ].forEach((needle) => {
    assert.ok(catalog.includes(needle), `missing catalog session intro: ${needle}`);
  });

  [
    'playCatalogEntry("musicC", track, volume, fadeSec',
    "function Soundscape.describeSessionIntro()",
    "state.sessionIntroActive = true",
    "or state.sessionIntroActive == true",
    'for _, channelKey in ipairs({ "musicC", "featuredA", "featuredB"',
  ].forEach((needle) => {
    assert.ok(runtime.includes(needle), `missing runtime session intro: ${needle}`);
  });

  [
    "C.SessionStartBlindfoldLeadSec = 2",
    "C.SessionStartPlayEnterSettleSec = 2",
  ].forEach((needle) => {
    assert.ok(constants.includes(needle), `missing session intro constant: ${needle}`);
  });
  [
    "C.SessionStartIntroKey",
    "C.SessionStartIntroDurationSec",
    "C.SessionStartAnimationData",
    "C.SessionStartBaseDuration",
  ].forEach((needle) => {
    assert.equal(
      constants.includes(needle),
      false,
      `session intro timing now comes from the sound catalog, not ${needle}`,
    );
  });

  [
    "function Phases.armPlayHudBehindCover(_ctx)",
    "function Phases.startPlayMainAfterSessionIntro(_ctx)",
    "function Phases.applyPlayEnterNoSceneLights(_ctx)",
    "function Phases.beginIntermissionThemeHandoff(_ctx",
    "function Phases.beginEndIntermissionAmbientFadeOut(",
    "outgoingFadeSeconds = fadeOutgoing and fadeSec or 0",
    "SE.playAttribute()",
    "UI.getCustomAssets",
    "overlay_sessionEndSplash_1",
    "rgba(0, 0, 0, 0)",
  ].forEach((needle) => {
    assert.ok(phases.includes(needle), `missing phase session intro: ${needle}`);
  });

  const playEnterStart = phases.indexOf("Phases.onEnter[C.Phases.PLAY]");
  const playEnterEnd = phases.indexOf("Phases.onExit[C.Phases.PLAY]");
  assert.ok(playEnterStart >= 0 && playEnterEnd > playEnterStart, "missing Play enter steps");
  const playEnter = phases.slice(playEnterStart, playEnterEnd);
  assert.ok(playEnter.includes("SE.playAttribute()"), "Play enter should start the catalog-timed splash");
  const explodeKick = playEnter.indexOf("SE.playAttribute()");
  const lightsKick = playEnter.indexOf("Phases.applyPlayEnterNoSceneLights");
  assert.ok(
    lightsKick >= 0 && explodeKick > lightsKick,
    "Play enter should apply OutdoorDim behind the cover before the splash",
  );
  assert.ok(
    playEnter.includes("return C.SessionStartPlayEnterSettleSec"),
    "Play enter should wait SessionStartPlayEnterSettleSec after lights before the splash",
  );
  assert.ok(
    playEnter.includes("Phases.armPlayHudBehindCover"),
    "Play enter should arm HUD behind the cover before the explode hide",
  );
  assert.equal(
    playEnter.includes("Phases.hideGlobalBlindfold"),
    false,
    "Play enter should not FadeOut the whole cover; SessionExplode hides the panel near sting end",
  );
  assert.equal(
    playEnter.includes("applyNoSceneDefault") || playEnter.includes("applyDefaultNoSceneEnvironment"),
    false,
    "Play enter should not reshuffle the table during the overture",
  );

  const explode = readRepoFile("core/session_explode.ttslua");
  [
    "function SessionExplode.playAttribute(songDuration)",
    "function SessionExplode.resolveAnimationData()",
    "Catalog.sessionIntroKeyForSession",
    "Catalog.getSessionIntroTrack",
    "math.random",
    "resumeBackground = false",
  ].forEach((needle) => {
    assert.ok(explode.includes(needle), `missing session explode: ${needle}`);
  });
  assert.equal(
    phases.includes("INTERMISSION_TO_PLAY_CROSSFADE_SEC"),
    false,
    "old 5s Loop↔Main crossfade constant should be gone",
  );

  const playLightsStart = phases.indexOf("function Phases.applyPlayEnterNoSceneLights");
  const playLightsEnd = phases.indexOf("function Phases.startPlayMainAfterSessionIntro");
  assert.ok(
    playLightsStart >= 0 && playLightsEnd > playLightsStart,
    "missing applyPlayEnterNoSceneLights body",
  );
  const playLights = phases.slice(playLightsStart, playLightsEnd);
  const sceneLightIdx = playLights.indexOf("Scenes.reconcileFromState");
  const seatLightIdx = playLights.indexOf("L.reconcileAllPlayers");
  assert.ok(
    sceneLightIdx >= 0 && seatLightIdx > sceneLightIdx,
    "Play enter lights should apply OutdoorDim then reconcile player seat lights (TOR-504)",
  );
  assert.ok(
    playLights.includes("transitionTime = 0"),
    "Play enter seat lights should snap instantly behind the cover (TOR-536)",
  );

  const intermissionEnterStart = phases.indexOf("Phases.onEnter[C.Phases.INTERMISSION]");
  const intermissionEnterEnd = phases.indexOf("Phases.onEnter[C.Phases.PLAY]");
  assert.ok(
    intermissionEnterStart >= 0 && intermissionEnterEnd > intermissionEnterStart,
    "missing Intermission enter steps",
  );
  const intermissionEnter = phases.slice(intermissionEnterStart, intermissionEnterEnd);
  const blackoutShowIdx = intermissionEnter.indexOf("UI.show(END_INTERMISSION_BLACKOUT_ID)");
  const ambientFadeIdx = intermissionEnter.indexOf("Phases.beginEndIntermissionAmbientFadeOut");
  const themeIdx = intermissionEnter.indexOf("Phases.beginIntermissionThemeHandoff");
  const prepIdx = intermissionEnter.indexOf("Phases.applyNoSceneDefault");
  const darkIdx = intermissionEnter.indexOf("Phases.applyAllLightsDark");
  assert.ok(
    blackoutShowIdx >= 0
      && ambientFadeIdx > blackoutShowIdx
      && themeIdx > ambientFadeIdx
      && prepIdx > themeIdx
      && darkIdx > prepIdx,
    "Intermission enter should FadeIn blackout + fade ambient, then TR_Loop with FadeOut, then no-scene prep, then AdminDark",
  );
  assert.ok(
    intermissionEnter.includes("fadeOutgoing = false"),
    "TR_Loop handoff should not re-fade ambient already silenced during blackout FadeIn",
  );
  assert.equal(
    intermissionEnter.includes("Phases.fadeOutAllEmitters")
      || intermissionEnter.includes("Phases.startIntermissionThemePlaylistLoop"),
    false,
    "Intermission enter must not fade/start theme after table prep",
  );
});

test("outdoor rain particles map live weather to 0-based looping indexes (TOR-498)", () => {
  const catalog = readRepoFile("lib/soundscape_catalog.ttslua");
  const soundscape = readRepoFile("core/soundscape.ttslua");

  [
    "function Catalog.resolveRainParticleLoopingIndex(opts)",
    "Catalog.RAIN_PARTICLE_NONE_INDEX = 0",
    "windWinterLow = 1",
    "windWinterMax = 3",
    "return 9 + band",
    "return 5 + band",
    "return 1 + band",
  ].forEach((needle) => {
    assert.ok(catalog.includes(needle), `missing rain particle catalog map: ${needle}`);
  });

  [
    "local function applyRainParticlesFromState()",
    "local function finishWeatherLayer(ok, message)",
    "G.GUIDS.PARTICLE_EMITTER",
    "ab.getLoopingEffectIndex",
    "ab.playLoopingEffect(desired)",
    "return finishWeatherLayer(okRain, message)",
    "return finishWeatherLayer(okWind, message)",
    'return finishWeatherLayer(true, "Thunder enabled: " .. tostring(isEnabled))',
    "playRainParticleLoopingIndex(Catalog.RAIN_PARTICLE_NONE_INDEX, \"bootstrap silence\")",
    "if reason ~= \"bootstrap silence\" then",
  ].forEach((needle) => {
    assert.ok(soundscape.includes(needle), `missing rain particle runtime hook: ${needle}`);
  });

  const setIndoorsStart = soundscape.indexOf("function Soundscape.setIndoors(isIndoors)");
  assert.ok(setIndoorsStart >= 0, "missing Soundscape.setIndoors");
  const setIndoorsEnd = soundscape.indexOf("\nfunction Soundscape.stopAll()", setIndoorsStart);
  const setIndoors = setIndoorsEnd >= 0 ? soundscape.slice(setIndoorsStart, setIndoorsEnd) : soundscape.slice(setIndoorsStart);
  assert.ok(setIndoors.includes("applyRainParticlesFromState()"), "setIndoors should apply rain particles");

  const silentStart = soundscape.indexOf("local function applySilentSiteAmbient()");
  assert.ok(silentStart >= 0, "missing applySilentSiteAmbient");
  const silentEnd = soundscape.indexOf("\n-- ============================================================================\n-- PUBLIC API", silentStart);
  const silent = silentEnd >= 0 ? soundscape.slice(silentStart, silentEnd) : soundscape.slice(silentStart);
  assert.ok(silent.includes("applyRainParticlesFromState()"), "silent site should clear rain particles");

  const stopAllStart = soundscape.indexOf("function Soundscape.stopAll()");
  assert.ok(stopAllStart >= 0, "missing Soundscape.stopAll");
  const stopAllEnd = soundscape.indexOf("\nfunction Soundscape.inspectEmitters()", stopAllStart);
  const stopAll = stopAllEnd >= 0 ? soundscape.slice(stopAllStart, stopAllEnd) : soundscape.slice(stopAllStart);
  assert.ok(stopAll.includes("applyRainParticlesFromState()"), "stopAll should clear rain particles");

  // Keep in sync with Catalog.resolveRainParticleLoopingIndex.
  const WIND_BAND = {
    none: 0,
    windLow: 1,
    windWinterLow: 1,
    windMed: 2,
    windWinterMed: 2,
    windMax: 3,
    windWinterMax: 3,
  };
  function resolveRainParticleLoopingIndex(opts) {
    const o = opts || {};
    if (o.isIndoors === true || o.siteSilent === true) {
      return 0;
    }
    const rain = o.rain;
    if (rain !== "rainLight" && rain !== "rainHeavy") {
      return 0;
    }
    let band = WIND_BAND[o.wind];
    if (typeof band !== "number") {
      band = 0;
    }
    if (o.thunderEnabled === true && rain === "rainHeavy") {
      return 9 + band;
    }
    if (rain === "rainHeavy") {
      return 5 + band;
    }
    return 1 + band;
  }

  const cases = [
    [{}, 0],
    [{ rain: "none", wind: "windMax", thunderEnabled: true }, 0],
    [{ isIndoors: true, rain: "rainHeavy", wind: "windMax", thunderEnabled: true }, 0],
    [{ siteSilent: true, rain: "rainLight" }, 0],
    [{ rain: "rainLight" }, 1],
    [{ rain: "rainLight", wind: "none" }, 1],
    [{ rain: "rainLight", wind: "windLow" }, 2],
    [{ rain: "rainLight", wind: "windWinterLow" }, 2],
    [{ rain: "rainLight", wind: "windMed" }, 3],
    [{ rain: "rainLight", wind: "windWinterMed" }, 3],
    [{ rain: "rainLight", wind: "windMax" }, 4],
    [{ rain: "rainLight", wind: "windWinterMax" }, 4],
    [{ rain: "rainLight", thunderEnabled: true, wind: "windMax" }, 4],
    [{ rain: "rainHeavy" }, 5],
    [{ rain: "rainHeavy", wind: "windLow" }, 6],
    [{ rain: "rainHeavy", wind: "windMed" }, 7],
    [{ rain: "rainHeavy", wind: "windMax" }, 8],
    [{ rain: "rainHeavy", thunderEnabled: true }, 9],
    [{ rain: "rainHeavy", thunderEnabled: true, wind: "windLow" }, 10],
    [{ rain: "rainHeavy", thunderEnabled: true, wind: "windWinterMed" }, 11],
    [{ rain: "rainHeavy", thunderEnabled: true, wind: "windWinterMax" }, 12],
  ];
  for (const [opts, expected] of cases) {
    assert.equal(
      resolveRainParticleLoopingIndex(opts),
      expected,
      `rain particle index for ${JSON.stringify(opts)}`,
    );
  }
});
