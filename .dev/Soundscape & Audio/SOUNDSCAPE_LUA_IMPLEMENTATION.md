# Soundscape Lua Implementation Guide

## Agent Routing

Read this when:
- changing Lua soundscape runtime, emitter channels, catalog keys, or scene/location/weather audio behavior
- editing `gameState.soundscape`
- debugging duplicate fades, load silence, or AssetBundle emitter control

Source of truth:
- `core/soundscape.ttslua`
- `lib/soundscape_catalog.ttslua`
- `lib/guids.ttslua`
- `.dev/Soundscape & Audio/Audio Tracks.md`
- `.dev/Soundscape & Audio/SOUNDSCAPE_UNITY_SETUP.md`

Verification:
- `npm run build`
- `node .dev/scripts/soundscape_contract.test.js`
- in-TTS soundscape smoke from `.dev/TESTING.md`

Status: current Lua runtime guide; verify channel names and catalog entries against source.

This guide describes the Lua runtime that expands the original soundscape scaffold
to match the full audio inventory in `Audio Tracks.md`.

The Unity AssetBundle can be authored with the full catalog first. Lua support can
then evolve without rebuilding the AssetBundle every time, as long as effect names
remain stable.

## Current Runtime Shape

The implemented Lua runtime uses twelve GUID-registered AssetBundle emitters:

- `musicA` / `musicB`: alternating background music lanes for trigger-based mood or location-music playlists.
- `musicC`: dedicated session-start overture lane (one-shot trigger; not a third Main ping-pong).
- `featuredA` / `featuredB`: alternating featured music lanes for one-off songs and catalog-driven sequence handoffs.
- `locationA` / `locationB`: alternating sustained site ambience loops on the primary soundscape pack.
- `location2A` / `location2B`: alternating site ambience loops on the overflow pack (`tr_soundscape_c`). Catalog location tracks with `emitterBank = "location2"` route here.
- `weatherRain`: sustained rain loops.
- `weatherWind`: sustained wind loops.
- `weatherThunder`: one-shot thunder Trigger Effects.

Emitter lookup is GUID-first through `lib/guids.ttslua`, with tags retained for inspection and human validation. Direct `AssetBundle` calls remain isolated in `core/soundscape.ttslua`.

## Current Runtime Baseline

The current Lua implementation includes:

- `core/soundscape.ttslua` owns emitter lookup, looping effect playback, volume
  control probes, trigger dispatch, background scheduling, featured music, session-start
  overture (`playSessionIntro` on `musicC`), indoor
  weather ducking, thunder scheduling, state restoration, inspection, and live smoke tests.
- `lib/soundscape_catalog.ttslua` is the source of truth for static audio keys,
  effect names, tags, default volumes, fade durations, and playlists.
- `core/state.ttslua` persists the `soundscape` state across saves.
- Storyteller music controls live on the Storyteller Dashboard (`dashboard/scenes.ttslua` sound ops). `core/global_script.ttslua` exposes **`Soundscape.prepareEmittersForSave()`** via the Storyteller debug column **Silence for save** button (`HUD_soundscapePrepareSave`): calls **`bootstrapSilenceStrayEmitterLoops`** (physical silent stub + zero gain only) and **`invalidateReconcileCache`** — does **not** call `stopAll` or `reconcileFromState`, so `gameState.soundscape` keeps scene/site audio intent for load reconcile. **Load branch** (active scene restore vs Main-only when no scene) is **TOR-152**, not silence-for-save. The startup gate `Sync.full` (`onLoad_startup_gate`) is the only startup full sync and the single soundscape apply on load (TOR-269, TOR-671).
- After **`Soundscape.applyContext`** drives emitters to match persisted `gameState.soundscape`, callers that immediately run **`Sync.full`** should invoke **`Soundscape.markReconciledToCurrentState()`** so incremental `Soundscape.reconcileFromState` does not queue a duplicate fade (scene / library apply used to stack three fades: site context, narrative context, reconcile snapshot). On library **Apply active scene**, defer **`markReconciledToCurrentState`** until after chronicle weather / final **`applyContext`** so the fingerprint matches post-weather emitters (see `StorytellerScenesPanel.sceneLibraryApply`).
- **Looping clip swaps (`playCatalogEntry`):** Before a non-silent looping effect, swap to the catalog **`silent`** stub at zero gain, then call `playLoopingEffect` for the target clip with **`armEmitterSilentBeforePlayback`** (mute + volume 0). Unmute or fade-in runs after **`U.await(..., EMITTER_POST_SWAP_ARM_SECONDS)`** (~one frame) so Unity does not audibly crossfade old→new at full gain. **`playCatalogEntryGeneration`** per channel invalidates stale delayed arms when a newer swap or **`cancelSingleEmitterTransition`** occurs. **`setChannelImmediateVolume`** and weather hold paths use the same silence-first policy (TOR-270).
- **Session-start overture (`playSessionIntro` on Music C):** Trigger one-shots with `fadeSeconds` 0 and a non-zero `fromVolume` set emitter gain to the catalog volume **before** `playTriggerEffect` and re-assert it in the same tick. They do **not** use the looping silent-arm delay, which ate the opening drum (TOR-515).
- **Weather rain/wind on scene switch:** **`setRainLayer`** / **`setWindLayer`** skip clip restart when the channel already plays the same catalog effect; they adjust volume via **`setChannelImmediateVolume`** or **`fadeWeatherHoldToNatural`** during staged transitions (indoor ducking changes without a burst-prone restart). _(TOR-136 / TOR-270.)_
- **Transition recovery:** staged transitions always close their temporary fade window. If covered world work fails, `Soundscape.recoverAfterTransition({ reconcile = true })` immediately force-reconciles persisted audio intent instead of leaving emitters half-faded or silent.
- **Emitter health:** `Soundscape.validateEmitterHealth()` checks every configured GUID channel for object/tag identity, AudioSources, effects, and volume control, and reports bundle URLs plus the optional Unity boot component. Tag identity prefers the resolved object's own tags (global tag indexes can lag right after `spawnObjectData`). Cold onboarding applies catalog tags after each warm pack, then runs health once after Other Bundles and warns without blocking play. Soundtrack pack matching uses registered `G.GUIDS` strings — never `getActiveGuid` — because cold emitters are intentionally absent. `DEBUG.inspectSoundscapeAudio()` and the Storyteller debug action run health on demand. There is no recurring poll.
- **Theme loop:** `TR_Loop` plays on the single `theme` emitter (`tr_soundscape_music_theme`, `SOUNDSCAPE_MUSIC_THEME`). That object stays in the session-start save. Load Bundles restores the other emitters and does not silence this one. Scarlett stays on the Music A pair.
- **Outdoor rain particles (TOR-498 / TOR-508):** The table object `G.GUIDS.PARTICLE_EMITTER` is a Custom AssetBundle looping list (author slots 1–13 → TTS indexes **0–12**), **not** a soundscape audio channel. `Soundscape.setRainLayer` / `setWindLayer` / `setThunderEnabled` / `setIndoors` (and silent-site / `stopAll`) apply the matching index in the same tick as weather intent. Indoor, silent site, or no rain → index 0 (None). Thunderstorm rows require live thunder **and** heavy rain. Skip `playLoopingEffect` when `getLoopingEffectIndex` already matches. Load bootstrap may try index 0 before `getObjectFromGUID` works — miss is silent (same cold window as audio emitters). Snow is out of scope (**TOR-463**).
- `core/debug.ttslua` exposes console helpers such as `inspectSoundscapeAudio()`,
  `soundscapeRain()`, `soundscapeWind()`,
  `soundscapeThunder()`, and `soundscapeFeatured()`.

## Naming Rules

Use exact effect names from `Audio Tracks.md` in Unity and the Lua catalog. The
current AssetBundle intentionally includes mixed casing and short names such as
`pt1`, `TR_Loop`, `STB_HouseOfTheRisingSun`, `gioCatacombs`, and `thunder1`.

Do not call `AssetBundle.playLoopingEffect` or trigger effect APIs outside
`core/soundscape.ttslua`. Other systems should express intent through
`Soundscape.applyContext()` or focused soundscape setters.

### Silent sites (`siteSilent`)

`C.Sites` entries may set `isSilent = true`. Apply with `Soundscape.applyContext(Soundscape.contextFromSite(site))` (or pass `isSilent` directly in a context table). That sets persisted `soundscape.siteSilent`, stops background music, location ambience, and weather (including thunder scheduling), and **does not** stop the featured lane. Storyteller actions that start ambient audio (`setMusicMood`, weather/location setters, etc.) clear `siteSilent`. While `siteSilent` is true, `resumeBackgroundMusic` does not restart background tracks after featured music ends. Indoor ducking is irrelevant while silent (weather is off); `applyContext` skips `isIndoors` when `isSilent = true`.

### No background music (`backgroundMusic.playlist = "none"`)

Per-site `soundscape.backgroundMusic.playlist = "none"` silences **background music only** (location ambience and weather still apply). Omit `backgroundMusic` entirely to get the catalog default mood (`main`) during play. Persisted `soundscape.backgroundMusicSuppressed` keeps BGM off across reconcile until a mood or site playlist is applied. Do not use `isSilent` when you only want BGM off. `Soundscape.applyContext` honors that `"none"` even when a leftover scene `musicMood` (often `main`) is also in the same context — otherwise Main stays on `musicA`/`musicB` while the site bed (Ravenwing `nightclub`) starts on the location lane.

### Featured music vs location ambience (TOR-494)

`Soundscape.playFeaturedMusic` fades **mood/playlist music** (`musicA`/`musicB`) **and site location ambience** (`locationA`/`locationB`). Sites like Ravenwing use a location loop (`nightclub`) with `backgroundMusic.playlist = "none"`; that bed must duck under a Sounds-panel featured track. When the featured song ends or is cancelled (`stopFeaturedMusic` with default resume), the same location track fades back in. Reconcile does not restart location/BGM while `featuredActive` or the pause flags are set.

## Verification Checklist

Static verification:

- The soundscape contract test passes.
- All edited Lua files parse as Lua 5.1.
- Markdown diagnostics pass for changed docs.

Unity/TTS verification:

- `lua inspectSoundscapeAudio()` finds all current emitters.
- Each loop emitter lists the expected Looping Effects, including `silent`.
- The thunder emitter lists expected Trigger Effects.
- Apply a scene with site + weather, or use the dashboard sound controls / Debug Soundscape for layered playback.
- `lua soundscapeThunder()` plays one thunder hit without interrupting rain or wind.
- `lua soundscapeWeather("none")` silences rain and wind and cancels thunder timers.
- `lua soundscapeWeather("<storm preset>", false)` plays outdoor rain/wind and
  schedules thunder.
- `lua soundscapeWeather("<storm preset>", true)` keeps the same weather but applies
  indoor ducking.
- Outdoor rainy Apply / `soundscapeWeather` should switch `PARTICLES_WEATHER_RAIN` while
  cover is down; indoor or `soundscapeWeather("none")` should show None (no rain).
- `lua soundscapeFeatured("<feature key>")` plays featured music (location ambience and mood/playlist music fade out).
- `lua soundscapeStopFeatured()` returns to the previous background music **and** location ambience.
- `lua soundscapeStopAll()` silences all loop layers and cancels pending music,
  featured, and thunder timers.

Multiplayer verification:

- A connected client hears the same layers.
- Moving the camera away from hidden emitters does not change perceived volume.
- Triggered thunder is audible to clients, not only the host.
