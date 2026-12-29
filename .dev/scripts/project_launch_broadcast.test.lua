-- Run from the repo root with fengari .tools/complications/run.lua .dev/scripts/project_launch_broadcast.test.lua
package.path = package.path .. ";./?.ttslua"
local state, ui = {}, {}
Time = { time = 0 }
local function node(id)
    ui[id] = ui[id] or {}
    return ui[id]
end
UI = {
    setValue = function(id, value) node(id).text = value end,
    setAttribute = function(id, key, value) node(id)[key] = value end,
    setAttributes = function(id, attrs)
        for key, value in pairs(attrs) do node(id)[key] = value end
    end,
    setClass = function(id, class) node(id).class = class end,
    show = function(id) node(id).shown = true end,
    hide = function(id) node(id).shown = false end,
}
local verboseLoggingEnabled = false
package.loaded["core.state"] = {
    setStateVal = function(value, map, key)
        state[map] = state[map] or {}
        state[map][key] = value
    end,
    getStateVal = function(map, key)
        if map == "debug" and key == "verboseLoggingEnabled" then
            return verboseLoggingEnabled
        end
        if key then return state[map] and state[map][key] end
        return state[map]
    end,
}
package.loaded["lib.util"] = {chain = function(steps) for _, step in ipairs(steps) do step() end end}
package.loaded["dashboard.push"] = {projectLaunchBroadcasts = function() end}
local broadcast = require("core.project_launch_broadcast")
local result = node("player_overlay_project_broadcast_initial_result_text")
local margin = node("player_overlay_project_broadcast_initial_result_margin")
local name = node("player_overlay_project_broadcast_player_name")
local heading = node("player_overlay_project_broadcast_roll_to_launch_text")
local intro = node("player_overlay_project_broadcast_rewards_header")
local body = node("player_overlay_project_broadcast_rewards_body")
local status = node("player_overlay_project_broadcast_project_status_header")
local rewards = "A contact.\n\n" .. string.rep("One line.\n", 14) .. "Last reward."
for _, kind in ipairs({"rushFailure", "rushAdvance", "rushCompleted", "completed"}) do
    local id = "project-" .. kind
    local card = id .. ":1"
    local complete = kind == "completed" or kind == "rushCompleted"
    assert(broadcast.applyFromParams({
        sessionId = id, kind = kind, cardId = card, color = "White",
        charKey = "fomorach", playerLabel = "Fomórach", rusherLabel = "Aishe",
        label = "Lockdown", delta = -7, stakeLines = {"Aishe must absorb 2 damage.", "Resources •○"},
        originalDie = 6, newDie = 4, originalEndDateLabel = "Dec 20", newEndDateLabel = "Dec 6",
        completedOnLabel = "Dec 1", rewards = rewards,
        queue = {{listDisplay = "Must never apply"}}, sheetSync = {fields = {}}, settlement = "launched",
    }).ok)
    assert(node("project_broadcast_content_figure").image == "rollFigure_fomorach")
    assert(node("player_overlay_project_broadcast_project_title").text == "Lockdown")
    assert(name.text == (kind == "completed" and "" or "Aishe"))
    assert(name.active == (kind == "completed" and "false" or "true"))
    assert(status.active == (kind == "rushAdvance" and "true" or "false"))
    if complete then
        assert(result.text == "Dec 1" and result.class:match(kind == "completed" and "_win$" or "_critical%-win$"))
        assert(heading.text == (kind == "completed" and "A Project Completes!" or "Rushes a Project to Completion!"))
        assert(intro.text == "Project Rewards:" and body.text == rewards and margin.active == "false")
    elseif kind == "rushFailure" then
        assert(heading.text == "Attempted to Rush a Project:")
        assert(result.text == "FAILURE" and result.class:match("_failure$") and margin.text == "−7")
        assert(intro.text == "7 Damage Done to Project Stake")
        assert(body.text == "Aishe must absorb 2 damage.\nResources •<color=#ff5555>•</color>")
    else
        assert(result.text == "PROJECT DIE 6 → 4" and result.class:match("_win$"))
        assert(node("player_overlay_post_launch_section").active == "false")
        assert(node("player_overlay_project_broadcast_doc_effects_queue").active == "false")
        assert(status.text == "Project Advanced!")
        local prefix = "player_overlay_project_broadcast_project_status_timeframe_"
        assert(node(prefix .. "start_date").text == "Dec 20" and node(prefix .. "end_date").text == "Dec 6")
        assert(node(prefix .. "separator").text == " → ")
    end
    if kind ~= "rushAdvance" then
        assert(intro.active == "true" and body.active == "true")
        assert(node("player_overlay_post_launch_section").active == "false")
        assert(node("player_overlay_project_broadcast_doc_effects_queue").active == "false")
    end
    assert(not broadcast.statusMap()[id])
    assert((broadcast.completionStatusMap()[id] ~= nil) == complete)
    assert((broadcast.rushStatusMap()[card] ~= nil) == (kind ~= "completed"))
    assert(broadcast.applyFromParams({dismiss = true, kind = kind, sessionId = id, cardId = card}).ok)
    local saved = broadcast.applyFromParams({statusOnly = true})
    if complete then assert(saved.completionBroadcasts[id].dismissed) end
    if kind ~= "completed" then assert(saved.rushBroadcasts[card].dismissed) end
end
assert(broadcast.applyFromParams({sessionId = "launch", charKey = "aishe", color = "Pink",
    playerLabel = "Aishe", initialOutcome = "WIN", deckPlayed = true}).ok)
assert(name.active == "true" and name.text == "Aishe" and heading.text == "rolled to Launch:")
assert(node("db_player_overlay_post_launch_doc_results").active ~= "false")
assert(node("player_overlay_post_launch_intro_text").active ~= "false")
assert(status.active == "true" and margin.active == "true" and body.active == "false")
assert(intro.active == "false")
assert(broadcast.statusMap().launch.effectsApplied)

local printed = {}
local realPrint = print
local function capturePrint(line) printed[#printed + 1] = tostring(line) end
print = capturePrint
local quietOk = broadcast.applyFromParams({
    sessionId = "quiet", charKey = "aishe", color = "Pink",
    playerLabel = "Aishe", initialOutcome = "WIN",
}).ok
print = realPrint
assert(quietOk)
assert(#printed == 0, "Verbose Logging off keeps Project Broadcast quiet")
verboseLoggingEnabled = true
printed = {}
print = capturePrint
local loudOk = broadcast.applyFromParams({
    sessionId = "loud", charKey = "aishe", color = "Pink",
    playerLabel = "Aishe", initialOutcome = "WIN",
}).ok
print = realPrint
assert(loudOk)
assert(#printed >= 1, "Verbose Logging on prints a Project Broadcast block")
assert(printed[1]:find("%[ProjectBroadcast%]"), "show block uses the ProjectBroadcast tag")
assert(table.concat(printed, "\n"):find("UI.show"), "show block records the overlay show")
printed = {}
print = capturePrint
local dismissOk = broadcast.applyFromParams({ dismiss = true, sessionId = "loud" }).ok
print = realPrint
assert(dismissOk)
assert(#printed >= 1 and table.concat(printed, "\n"):find("UI.hide"), "dismiss block records the overlay hide")
print("PASS Project Broadcast overlay and save records")

-- Drive the real chain steps with a simulated frame clock. The synchronous
-- layout checks above cannot catch work leaking into either animation.
verboseLoggingEnabled = false
local pending, events = {}, {}
local function event(name) events[#events + 1] = name end
package.loaded["lib.util"].chain = function(steps, opts)
    local function advance()
        local step = table.remove(steps, 1)
        if not step then return end
        local ok, wait = pcall(step)
        if not ok then
            opts.onComplete(false, "step_error")
            return
        end
        if not wait then return end
        local start = Time.time
        pending[#pending + 1] = function()
            if type(wait) == "number" then return Time.time - start >= wait end
            return wait()
        end
        pending[#pending + 1] = advance
    end
    advance()
end
local function tick(time)
    Time.time = time
    if pending[1] and pending[1]() then
        table.remove(pending, 1)
        table.remove(pending, 1)()
    end
end
local panel = "player_overlay_project_broadcast"
UI.show = function(id) assert(id == panel) event("show") end
UI.hide = function(id) assert(id == panel) event("hide") end
package.loaded["dashboard.push"] = {
    projectLaunchBroadcasts = function(phase) event(phase) end,
    notice = function() event("notice") end,
}
local done = {}
package.loaded["core.complications_queue_apply"] = {
    finished = function(room) return done[room] end,
    apply = function(color, queue, room)
        assert(color == "Pink" and #queue > 0 and not done[room])
        done[room] = true
        event("queue")
        return nil, true
    end,
}
package.loaded["core.sync"] = { player = function() event("sync") end }
local fail = false
package.loaded["dashboard.projects"] = {
    applyCommand = function(cmd)
        assert(cmd.op == "upsertFromCompanion" and cmd.fields.title == "Test")
        event("mirror")
        return {ok = not fail}
    end,
}
local payload = {
    sessionId = "timed", color = "Pink", charKey = "aishe", deckPlayed = true,
    queue = {{listDisplay = "One"}, {listDisplay = "Two"}},
    sheetSync = {fields = {title = "Test"}}, settlement = "launched",
}
local function expect(order)
    assert(table.concat(events, ",") == order, table.concat(events, ","))
end
assert(broadcast.applyFromParams(payload).ok)
assert(not broadcast.statusMap().timed)
assert(not broadcast.applyFromParams({dismiss = true, sessionId = "wrong"}).ok)
assert(not broadcast.applyFromParams(payload).ok)
tick(5) -- The frame containing UI.show took five seconds.
tick(5.99)
expect("show")
tick(6)
expect("show")
tick(6.1)
expect("show,queue,mirror,shown")
assert(broadcast.statusMap().timed.effectsApplied)
assert(broadcast.applyFromParams({dismiss = true, sessionId = "timed"}).waitForFade)
expect("show,queue,mirror,shown,hide")
tick(9)
tick(10)
assert(not broadcast.statusMap().timed.dismissed)
tick(10.1)
expect("show,queue,mirror,shown,hide,hidden")
assert(broadcast.statusMap().timed.dismissed)
events = {}
payload.queue[2] = nil
assert(broadcast.applyFromParams(payload).ok)
assert(node(panel .. "_doc_item_2").active == "false")
assert(broadcast.applyFromParams({dismiss = true, sessionId = "timed"}).ok)
tick(11)
tick(12)
expect("show")
tick(12.1)
expect("show,hide")
tick(13)
tick(14)
tick(14.1)
expect("show,hide,hidden")
assert(broadcast.statusMap().timed.dismissed)
events = {}
fail = true
assert(broadcast.applyFromParams({sessionId = "failed", charKey = "aishe", color = "Pink", sheetSync = payload.sheetSync}).ok)
tick(15)
tick(16)
tick(16.1)
assert(not broadcast.statusMap().failed)
expect("show,mirror,hide,notice,failed")
events = {}
local work = require("core.project_broadcast_work")
work.apply({sessionId = "collapsed", color = "Pink", queue = payload.queue,
    settlement = "collapsed", sheetSync = payload.sheetSync})
expect("queue,sync")
print("PASS delayed frames, early Dismiss, replay, failure and isolated settlement")

-- The montage and manual effects command must remain independent across a reload.
fail = false
events = {}
local function minor(id)
    return {sessionId = id, roomId = id, broadcastType = "Minor", label = id, color = "Pink",
        charKey = "aishe", queue = payload.queue, deckPlayed = true, sheetSync = payload.sheetSync}
end
local function bundle(action, cards)
    return broadcast.applyFromParams({bundleAction = action, cards = cards})
end
local first = minor("first")
local second = minor("second")
local report = minor("report")
report.kind = "completed"
report.rewards = string.rep("Read ", 45)
local batch = {first, report, second}
local function reload()
    package.loaded["core.project_launch_broadcast"] = nil
    broadcast = require("core.project_launch_broadcast")
end
assert(bundle("play", batch).montage)
assert(not bundle("apply", batch).ok)
assert(not bundle("play", batch).ok)
assert(not broadcast.applyFromParams({dismiss = true}).ok)
expect("show")
local title = node(panel .. "_project_title")
assert(title.text == "first")
local now = 20
local function advance(delta)
    now = now + delta
    tick(now)
end
local function fade()
    advance(1)
    advance(1)
    advance(1)
end
fade()
advance(5)
expect("show")
advance(1)
expect("show,hide")
fade()
advance(1)
assert(title.text == "report")
fade()
advance(6)
expect("show,hide,show")
advance(20)
expect("show,hide,show,hide")
fade()
advance(1)
assert(title.text == "second")
fade()
advance(6)
fade()
advance(1)
expect("show,hide,show,hide,show,hide,hidden")
assert(not broadcast.montageRunning())
reload()
local displayed = broadcast.statusMap().first
assert(displayed.presented and displayed.dismissed and not displayed.effectsApplied)
events = {}
assert(bundle("apply", batch).ok)
reload()
assert(bundle("apply", batch).ok)
expect("queue,mirror,queue,mirror,settled,settled")
assert(broadcast.statusMap().first.effectsApplied and broadcast.statusMap().second.effectsApplied)

events = {}
local third = minor("third")
assert(bundle("apply", {third}).ok)
reload()
local applied = broadcast.statusMap().third
assert(applied.effectsApplied and not applied.presented and not applied.dismissed)
assert(bundle("single", {third}).showing)
fade()
assert(broadcast.applyFromParams({dismiss = true, sessionId = "third"}).ok)
fade()
expect("queue,mirror,settled,show,shown,hide,hidden")
events = {}
local fourth = minor("fourth")
assert(bundle("single", {fourth}).showing)
fade()
assert(broadcast.applyFromParams({dismiss = true, sessionId = "fourth"}).ok)
fade()
expect("show,shown,hide,hidden")
assert(not broadcast.statusMap().fourth.effectsApplied)
fail = true
assert(not bundle("apply", {fourth}).ok)
assert(not broadcast.statusMap().fourth.effectsApplied)
fail = false
assert(bundle("apply", {fourth}).ok)
expect("show,shown,hide,hidden,queue,mirror,sync,failed,mirror,settled")
print("PASS Minor order, reading time, independent work, replay, reload and retry")
