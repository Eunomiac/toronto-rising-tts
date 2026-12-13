package.path = package.path .. ";./?.ttslua;./?/init.ttslua"

local MP = require("lib.mechanic_params")
local TRAIT = require("lib.trait_sheet_xml")

local function stats()
  return {
    skills = { awareness = { base = 2, temp = 0 } },
    attributes = { resolve = { base = 3, temp = 0 } },
    backgrounds = {
      { name = "Status", focus = "Camarilla", base = 2, temp = 0, max = 5 },
      { name = "Status", focus = "Clan Malkavian", base = 1, temp = 0, max = 5 },
      { name = "Resources", focus = "", base = 3, temp = 0, max = 5 },
    },
  }
end

local awareness = MP.parse("StatMod:Awareness:-2")
assert(awareness ~= nil and awareness.kind == "StatMod", "awareness parses")
assert(awareness.modifier == -2 and awareness.focus == nil, "awareness modifier")
assert(MP.dotKey(stats(), "Awareness") == "awareness", "skill key")

local status = MP.parse("StatMod:Status:Camarilla:+1")
assert(status ~= nil and status.focus == "Camarilla" and status.modifier == 1, "status focus")
assert(MP.parse("StatMod:Status:+1") == nil or MP.statModProblem(stats(), MP.parse("StatMod:Status:+1")) ~= nil, "status without a focus is refused")
assert(MP.statModProblem(stats(), MP.parse("StatMod:Resources:+1")) == nil, "one resources row needs no focus")

local tempDots, disabledDots, advantages = MP.collectStatMods(stats(), {
  ["StatMod:Awareness:-2"] = true,
  ["StatMod:Status:Camarilla:+1"] = true,
  ["StatMod:Resources:+2"] = true,
  NoResonance = true,
})
assert(disabledDots.awareness == 2, "a penalty disables two Awareness dots")
assert(tempDots.awareness == nil, "a penalty does not remove temporary dots")
assert(MP.advantageDelta(advantages, "Status", "Camarilla") == 1, "camarilla delta")
assert(MP.advantageDelta(advantages, "Status", "Clan Malkavian") == 0, "the other status is untouched")
assert(MP.advantageDelta(advantages, "Resources", "") == 2, "resources delta")

assert(MP.parse("WPRerollLink:aishe").pcKey == "aishe", "link key")

local humanityStats = { humanity = { base = 7, temp = 0, stains = 1 } }
assert(MP.dotKey(humanityStats, "Humanity") == "humanity", "humanity is a tracker StatMod")
local _, humanityDisabled = MP.collectStatMods(humanityStats, { ["StatMod:humanity:-1"] = true })
assert(humanityDisabled.humanity == 1, "ennui disables one humanity box")
assert(MP.parse("WPRerollLink:") == nil, "empty link")
assert(MP.parse("NoResonance").kind == "NoResonance", "no resonance")
assert(MP.hasNoResonance({ NoResonance = true }) == true, "no resonance is on")
assert(MP.parse("StatMod:Awareness:lots") == nil, "a modifier must be a whole number, half, or zero")
assert(MP.parse("StatMod:resolve:half").modifier == "half", "half resolve")
assert(MP.parse("StatMod:stamina:zero").modifier == "zero", "zero stamina")
local halfTemp, halfDisabled = MP.collectStatMods({
  attributes = { resolve = { base = 3, temp = 1 }, stamina = { base = 4, temp = 0 }, composure = { base = 2, temp = 0 } },
}, { ["StatMod:resolve:half"] = true, ["StatMod:stamina:+1"] = true, ["StatMod:composure:zero"] = true })
assert(halfDisabled.resolve == 2, "half of 4 resolve dots, counting the temp dot, disables 2")
assert(halfTemp.stamina == 1, "the stamina bonus is temporary")
assert(halfDisabled.stamina == nil, "a bonus does not disable stamina")
assert(halfDisabled.composure == 2, "zero disables every composure dot")
local healthDelta, willpowerDelta = MP.linkedTrackerDeltas({
  attributes = { resolve = { base = 3, temp = 1 }, stamina = { base = 4, temp = 0 }, composure = { base = 2, temp = 0 } },
}, halfTemp, halfDisabled)
assert(healthDelta == 1, "health moves by the same amount stamina moved")
assert(willpowerDelta == -4, "willpower moves by the resolve and composure changes together")
assert(MP.parse("RollMod:launch:2").rollType == "launch" and MP.parse("RollMod:launch:2").modifier == 2, "launch bonus")
assert(MP.parse("RollMod:remorse:2").modifier == 2, "remorse bonus")
assert(MP.parse("WPRerollLimit:2").limit == 2, "reroll limit")
assert(MP.parse("WPRerollLimit:1").limit == 1, "reroll limit of one")
assert(MP.parse("WPRefresh:low").refresh == "low", "refresh the lower attribute")
assert(MP.parse("WPRefresh:1").refresh == 1, "refresh one")
local politics = MP.parse("StatMod:politics:2")
assert(politics.modifier == 2 and politics.trait == "politics" and politics.focus == nil, "unsigned politics bonus")
assert(MP.parse("StatMod:etiquette:2").modifier == 2, "unsigned etiquette bonus")
assert(MP.parse("StatMod:bloodPotency:1").modifier == 1, "unsigned blood potency bonus")
assert(MP.parse("StatMod:Awareness:+2").modifier == 2, "a plus sign is still a bonus")
assert(MP.hostedApplies({ bloodPotency = { base = 2 } }, MP.parse("StatMod:bloodPotency:1")) == true, "a vampire receives the bonus")
assert(MP.hostedApplies({}, MP.parse("StatMod:bloodPotency:1")) == false, "no blood potency rating means no bonus")
assert(MP.hostedApplies({}, MP.parse("StatMod:politics:2")) == true, "a skill bonus does not need blood potency")
local bpTemp = MP.collectStatMods({ bloodPotency = { base = 2 } }, { ["StatMod:bloodPotency:1"] = true })
assert(bpTemp.bloodPotency == 1, "blood potency bonus is temporary")
local penaltyTemp, penaltyDisabled = MP.tempAndDisabled(-2)
assert(penaltyTemp == 0 and penaltyDisabled == 2, "a negative modifier is a disabled count")
local bonusTemp, bonusDisabled = MP.tempAndDisabled(2)
assert(bonusTemp == 2 and bonusDisabled == 0, "a positive modifier is temporary")

local function slot(i, base, temp)
  return TRAIT.dotImageForTraitSlot(i, 5, base, temp, 0, "dot_yellow", 0)
end
assert(slot(5, 3, 0) == "dot_yellow", "a base dot stays yellow")
assert(slot(2, 3, 0) == "dot_blank", "an empty slot stays blank")
assert(slot(2, 3, 1) == "dot_white", "a bonus dot is white")
assert(slot(3, 3, -1) == "dot_grey", "a negative temporary change greys a base dot")
assert(TRAIT.dotImageForTraitSlot(3, 5, 3, 0, 1, "dot_yellow", 0) == "dot_grey_red_x", "a disabled dot is crossed out")
assert(slot(5, 3, -1) == "dot_yellow", "a penalty leaves the remaining base dots")
assert(TRAIT.dotImageForDomainSlot(3, 3, -1, 0, "dot_yellow", 0) == "dot_grey", "status overlay greys the lost dot")
assert(TRAIT.dotImageForDomainSlot(2, 3, -1, 0, "dot_yellow", 0) == "dot_yellow", "status overlay keeps the rest")

local ambiguous = false
local ok = pcall(function()
  MP.collectStatMods(stats(), { ["StatMod:Status:+1"] = true })
end)
assert(ok == false, "two Status rows without a focus fail loudly")
ambiguous = true
assert(ambiguous, "the ambiguous case was checked")

local sourceStats = stats()
local lists = MP.page3Lists(sourceStats, {
  ["StatMod:Status:Camarilla:+1"] = true,
  ["StatMod:Resources:+2"] = true,
})
assert(type(lists) == "table", "page3Lists returns a table")
assert(#lists.backgrounds == 3, "page3Lists copies every background")
assert(lists.backgrounds[1] ~= sourceStats.backgrounds[1], "page3Lists does not return the source row")
assert(lists.backgrounds[1].name == "Status" and lists.backgrounds[1].focus == "Camarilla", "camarilla row kept")
assert(tonumber(lists.backgrounds[1].temp) == 1, "StatMod paints camarilla temp")
assert(tonumber(lists.backgrounds[3].temp) == 2, "StatMod paints resources temp")
assert(tonumber(sourceStats.backgrounds[1].temp) == 0, "source row stays unpainted")

local bare = MP.page3Lists(sourceStats, nil)
assert(#bare.backgrounds == 3, "page3Lists copies even with no StatMod")
assert(bare.backgrounds[1] ~= sourceStats.backgrounds[1], "no-StatMod path still returns fresh rows")

print("mechanic params ok")
