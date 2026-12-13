package.path = './?.ttslua;' .. package.path

local state = {
    hunger = { Red = 1 },
    complicationCompulsions = {},
    webComplicationResults = {},
    sessionNum = 3,
}
local S = {}
function S.getPlayerVal(color, key)
    if key == 'hunger' then return state.hunger[color] end
    return nil
end
function S.setPlayerVal(color, key, value)
    if key == 'hunger' then state.hunger[color] = value end
end
function S.getStateVal(a, b, c)
    if a == 'sessionNum' then return state.sessionNum end
    if a == 'complicationCompulsions' then return state.complicationCompulsions[b] end
    if a == 'webComplicationResults' then
        local row = state.webComplicationResults[b]
        if c == nil then return row end
        return row and row[c] or nil
    end
    return nil
end
function S.setStateVal(value, a, b)
    if a == 'complicationCompulsions' then state.complicationCompulsions[b] = value end
    if a == 'webComplicationResults' then state.webComplicationResults[b] = value end
end
function S.getPlayerID(color)
    if color == 'Red' then return 'red' end
    return nil
end
package.loaded['core.state'] = S
package.loaded['lib.constants'] = {}

local started = {}
package.loaded['core.compulsions'] = {
    canStartClan = function() return true end,
    startClanSource = function(color, source) started[#started + 1] = { color = color, source = source } end,
}

local Q = require('core.complications_queue_apply')
local err = Q.apply('Red', {
    { helper = 'queueTracker', effectData = { helper = 'queueTracker', tracker = 'hunger', amount = 2 } },
    { styles = { 'negated' }, helper = 'queueTracker', effectData = { tracker = 'hunger', amount = 5 } },
    { helper = 'clanCompulsion', effectData = { helper = 'clanCompulsion' } },
}, 'room-1')
assert(err == nil, tostring(err))
assert(state.hunger.Red == 3, 'hunger should rise by the tracker amount and ignore a negated card')
assert(#started == 1 and started[1].color == 'Red')
assert(Q.finished('room-1'))
local again = Q.apply('Red', {
    { helper = 'queueTracker', effectData = { tracker = 'hunger', amount = 1 } },
}, 'room-1')
assert(again == nil and state.hunger.Red == 3, 'a finished phone game must not apply twice')
print('Complications queue: tracker, negated skip, Clan Compulsion, and one-time finish passed.')
