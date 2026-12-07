package.path = './?.ttslua;' .. package.path
local M = require('lib.complications_model')
local function eq(a, b) assert(a == b, tostring(a) .. ' ~= ' .. tostring(b)) end

for _, kind in ipairs({ 'launch', 'goal', 'standard', 'willpowerRoll', 'discipline' }) do
    assert(M.eligible({ rollType = kind, result = { margin = 0 } }))
end
for _, kind in ipairs({ 'rouse', 'remorse', 'frenzy', 'werewolf' }) do
    assert(not M.eligible({ rollType = kind, result = { margin = 0 } }))
end
assert(not M.eligible({ rollType = 'standard' }))
assert(not M.eligible(nil))

local C = {
    WIN = 'win', MESSY_CRITICAL = 'messy', CRITICAL_WIN = 'critical',
    FAILURE = 'failure', TOTAL_FAILURE = 'total', BESTIAL_FAILURE = 'bestial',
    TOTAL_BESTIAL_FAILURE = 'totalBestial',
}
local r = { margin = -2, successes = 4, pairs = 1, hungerTens = true, hungerOnes = false }
local adjusted = M.adjustResult(r, 3, C, 'standard')
eq(adjusted.margin, 1)
eq(adjusted.resultClass, 'messy')
eq(adjusted.successes, 4)
eq(r.margin, -2)
eq(M.adjustResult(r, 3, C, 'goal').resultClass, 'win')
local bestial = M.adjustResult({ margin = -1, successes = 2, hungerOnes = true }, 0, C, 'standard')
eq(bestial.resultClass, 'bestial')
local total = M.adjustResult({ margin = -1, successes = 0, hungerOnes = false }, 0, C, 'discipline')
eq(total.resultClass, 'total')

local missing = pcall(require, 'core.complications')
assert(not missing, 'the tabletop board module must stay deleted')
local automations = pcall(require, 'lib.complications_automations')
assert(not automations, 'tabletop automations must stay deleted')

local Cancel = require('lib.complications_dice')
local function same(a, b)
    assert(#a == #b)
    for i = 1, #a do assert(a[i] == b[i], tostring(a[i]) .. ' ~= ' .. tostring(b[i])) end
end
local n, h = Cancel.cancel({ 10, 10, 6 }, { 1, 7 }, true, false)
same(n, { 10, 10, 5 })
same(h, { 1, 7 })
n, h = Cancel.cancel({ 10, 10, 6 }, { 1, 7 }, true, true)
same(n, { 5, 10, 5 })
same(h, { 1, 7 })
n, h = Cancel.cancel({ 10 }, { 1, 8 }, true, false)
same(n, { 10 })
same(h, { 1, 5 })
n, h = Cancel.cancel({ 10 }, { 1, 10 }, true, false)
same(n, { 10 })
same(h, { 1, 10 })

print('Complications model: eligibility, result classification, and Bestial Null cancellation passed.')
