-- Run from the repo root with fengari .tools/complications/run.lua .dev/scripts/project_launch_broadcast.test.lua
package.path = package.path .. ";./?.ttslua"
local state, ui = {}, {}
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
assert(node("db_player_overlay_post_launch_doc_results").active == "true")
assert(node("player_overlay_post_launch_intro_text").active == "true")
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
