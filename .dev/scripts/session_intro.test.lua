-- Run from the repo root with fengari .tools/complications/run.lua .dev/scripts/session_intro.test.lua
-- Exercise the real catalog, art selection and intro against a deterministic TTS clock.
local session, assets, queue, attrs, events, alerts
Time = { time = 0 }

local function near(actual, expected)
  assert(actual and math.abs(actual - expected) < 0.00001,
    "expected " .. expected .. ", got " .. tostring(actual))
end

local function record(key)
  assert(not events[key], "duplicate cue: " .. key)
  events[key] = Time.time
end

local function advance(target, lateFrame)
  table.sort(queue, function(a, b) return a.at < b.at end)
  while queue[1] and queue[1].at <= target do
    local cue = table.remove(queue, 1)
    Time.time = lateFrame and target or cue.at
    cue.fire()
  end
  Time.time = target
end

package.loaded["lib.util"] = {
  await = function(fire, delay)
    assert(delay > 0)
    queue[#queue + 1] = { at = Time.time + delay, fire = fire }
  end,
  AlertGM = function(message) alerts[#alerts + 1] = message end,
}
package.loaded["lib.constants"] = {
  Phases = { INTERMISSION = 1, PLAY = 2, SPOTLIGHT = 3, END = 4 },
  PlaySubPhases = { DOWNTIME = 1, MAIN = 2, MEMORIAM = 3 },
}
package.loaded["core.state"] = {
  getStateVal = function(key)
    if key == "sessionNum" then return session end
  end,
}
package.loaded["core.soundscape"] = {
  stopFeaturedMusic = function(opts)
    assert(opts.resumeBackground == false)
    events.loopFade = opts.fadeSeconds
    return true
  end,
  playSessionIntro = function(key)
    record("music")
    events.track = key
    return true
  end,
  commitEagerSteadyState = function(ok) assert(ok) end,
}

UI = { getCustomAssets = function() return assets end }

function UI.setAttributes(id, values)
  if values.image then assert(Time.time == 0, "image swapped during playback") end
  attrs[id] = attrs[id] or {}
  for key, value in pairs(values) do attrs[id][key] = value end
  if id == "overlay_sessionStart_panel" and values.active == "false" then record("drop") end
end

function UI.setAttribute(id, key, value)
  UI.setAttributes(id, { [key] = value })
end

function UI.show(id)
  if id:match("^overlay_") then
    assert(attrs[id].active == "false", "show must activate an inactive panel: " .. id)
    attrs[id].active = "true"
  end
  record("show:" .. id)
end

function UI.hide(id)
  record("hide:" .. id)
end

local catalog = dofile("lib/soundscape_catalog.ttslua")
package.loaded["lib.soundscape_catalog"] = catalog
package.loaded["core.phases"] = dofile("core/phases.ttslua")
local intro = dofile("core/session_explode.ttslua")

local function setup(n)
  session, Time.time = n, 0
  assets = {
    { name = "overlay_sessionStartSplash_" .. n },
    { name = "overlay_sessionNumber_" .. n },
    { name = "overlay_sessionTitle_" .. n },
  }
  queue, attrs, events, alerts = {}, {}, {}, {}
end

local function checkSong(n, seconds)
  setup(n)
  local ratio = (seconds - 1) / 120.4
  local songEnd = 27 * ratio + seconds
  local wait = intro.playAttribute()
  near(wait, songEnd + 2.5)
  near(events.loopFade, 36 * ratio)
  assert(events["show:overlay_characterIntroImagePanel_1"] == 0)
  advance(wait + 1)
  assert(#alerts == 0 and #queue == 0)
  assert(events.track == "TR_SessionStart" .. n)
  near(events.music, 27 * ratio)
  for i = 1, 5 do
    local start = (i - 1) * 20 * ratio
    near(events["show:overlay_characterIntroImagePanel_" .. i], start)
    near(events["show:overlay_characterIntroCaptionPanel_" .. i], start)
    near(attrs["overlay_characterIntroImage_" .. i].showAnimationDelay, 27 * ratio)
    local caption = "overlay_characterIntroCaption_" .. i
    near(attrs[caption].showAnimationDelay, 34 * ratio)
    assert(events["hide:" .. caption] > start + attrs[caption].showAnimationDelay)
  end
  for i, prefix in ipairs({ "overlay_sessionNumber", "overlay_sessionTitle" }) do
    local start = (90 + i * 10) * ratio
    -- BACKGROUND_GROW_LATE is a tuning knob: the grow may start late, but the
    -- background image must still fade in at start + 27 * ratio.
    local late = events["show:" .. prefix .. "BgPanel"] - (start + 20 * ratio)
    assert(late > -0.00001, "background grow must not start early")
    near(events["show:" .. prefix .. "ImagePanel"], start + 27 * ratio)
    near(attrs[prefix .. "_bg"].showAnimationDelay, math.max(0, 7 * ratio - late))
    near(attrs[prefix .. "BgPanel"].animationDuration, 54 * ratio)
    near(attrs[prefix .. "ImagePanel"].animationDuration, 31.5 * ratio)
    assert(attrs[prefix .. "ImagePanel"].showAnimation == "Grow")
    assert(attrs[prefix].image == prefix .. "_" .. n and attrs[prefix].active == "true")
    assert(not events["show:" .. prefix])
  end
  near(events["show:overlay_sessionStart_blackoutPanel"], songEnd)
  near(events.drop, songEnd + 1)
  near(events["hide:overlay_sessionStart_blackoutPanel"], songEnd + 1.5)
  near(events["show:adminControls"], wait)
  near(events["show:panel_STcamera"], wait)
end

for n = 1, 15 do checkSong(n, catalog.TRACKS["TR_SessionStart" .. n].duration) end

-- A late frame must not move the next character or the music cue.
setup(6)
local wait = intro.playAttribute()
advance(8, true)
near(events["show:overlay_characterIntroImagePanel_2"], 8)
advance(wait + 1)
near(events.music, 27 * 43 / 120.4)
near(events["show:overlay_characterIntroImagePanel_3"], 40 * 43 / 120.4)

-- Replay without clearing the UI. The title must stay hidden until its cue.
Time.time, events = 0, {}
intro.playAttribute()
assert(attrs.overlay_sessionTitleImagePanel.active == "false")
advance(wait + 1)
near(events["show:overlay_sessionTitleImagePanel"], 137 * 43 / 120.4)

setup(6)
assets[3] = nil
advance(intro.playAttribute() + 1)
assert(#alerts == 1 and not events["show:overlay_sessionTitleImagePanel"])
assert(events["show:overlay_sessionTitleBgPanel"] and events.drop)

setup(999)
local timeout = intro.maxPlayEnterWaitSec()
local fallback = intro.resolveAnimationData()
assert(fallback.usedFallback and #alerts == 1)
near(intro.playAttribute(), timeout)
advance(timeout + 1)
assert(events.track == fallback.introKey and #alerts == 1)

setup(6)
intro.playAttribute()
advance(2)
intro.cancel()
assert(events["show:adminControls"] and attrs.overlay_characterIntroImagePanel_1.active == "false")
events = {}
advance(200)
assert(next(events) == nil, "cancelled callbacks fired")

setup(6)
intro.playAttribute()
intro.resetLayers()
events = {}
local quick = intro.playAttribute(0)
near(quick, 3.5)
advance(200)
assert(not events.music and events.loopFade == 0)
assert(not events["show:overlay_characterIntroImagePanel_1"])
near(events["show:adminControls"], quick)
assert(events.drop and not events["show:overlay_sessionNumberBgPanel"])
print("Session intro passed for all 15 tracks, missing art, fallback, cancellation and Quick Transition.")
