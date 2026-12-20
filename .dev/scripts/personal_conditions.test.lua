package.path = package.path .. ";./?.ttslua;./?/init.ttslua"

local PC = require("lib.personal_conditions")

local function card(fields)
  local row = {
    id = fields.id or "pc-1",
    seq = fields.seq or 1,
    appliedOn = fields.appliedOn or 1,
    displayOnSheet = fields.displayOnSheet ~= false,
    displayType = fields.displayType or "general",
    removalTrigger = fields.removalTrigger or "Manual",
    title = fields.title or "",
  }
  for key, value in pairs(fields) do
    row[key] = value
  end
  return row
end

assert(PC.sheetAttrText("-1 Hunger slaked from humans, bagged blood and animals.") == "-1 Hunger slaked from humans, bagged blood and animals.", "leading hyphen stays and no prefix is added")
assert(PC.sheetAttrText("\226\136\1461 Hunger slaked from humans, bagged blood and animals.") == "-1 Hunger slaked from humans, bagged blood and animals.", "unicode minus becomes a hyphen")
assert(PC.sheetAttrText("-1 Hunger slaked"):byte(1) == 45, "sheet text starts with the hyphen, not a hidden prefix")
assert(PC.slotPresentation({ displayType = "theBeast", textColor = "red", title = "THE BEAST INSATIABLE", description = "-1 Hunger slaked from humans, bagged blood and animals." }).description == "-1 Hunger slaked from humans, bagged blood and animals.", "slot text keeps the leading minus")

assert(PC.resonanceImage("fleetingly", "Choleric") == "resonance_fleetinglyCholeric", "resonance image")
assert(PC.backgroundImage("theBeast") == "bg_condition_theBeast", "beast background")
assert(PC.durationForTrigger("EndOfScene") == "The end of the current scene.", "scene duration")
assert(PC.durationForTrigger("EndOfSession4") == "The end of Session 4.", "session duration")
assert(PC.durationForTrigger("Clock:2026-09-04") == "Nightfall on Sept 4th, 2026.", "date duration")
assert(PC.durationForTrigger("Manual") == "", "manual duration")
assert(PC.durationForTrigger("ChangeOfBlood") == "Until you Feed or Starve.", "blood duration")

local list = {
  card({ id = "late", seq = 2, appliedOn = 5, title = "Late" }),
  card({ id = "early", seq = 1, appliedOn = 1, title = "Early" }),
  card({ id = "hidden", displayOnSheet = false, title = "Hidden" }),
  card({
    id = "res",
    displayType = "resonance",
    temperament = "acutely",
    resonanceType = "Sanguine",
    dyscrasiaTitle = "Thin blood",
    dyscrasiaDescription = "It clots.",
  }),
}
assert(#PC.sheetCards(list) == 2, "hidden and resonance stay off the eight slots")
assert(PC.sheetCards(list)[1].id == "early", "older card fills the first slot")
assert(PC.sheetSlotCount(list) == 2, "slot count")

local page1 = PC.sheetUpdates(1, list)
local function attr(updates, id, key)
  for i = 1, #updates do
    if updates[i].id == id then
      return updates[i].attributes[key]
    end
  end
  return nil
end
local suppressed = PC.sheetUpdates(1, PC.listForSheet(list, true))
assert(attr(suppressed, "resonance_container", "active") == "false", "no resonance hides the tag")
assert(attr(suppressed, "dyscrasia_container", "active") == "false", "no resonance hides the dyscrasia")
assert(PC.resonanceCard(list) ~= nil, "the stored resonance card stays")

assert(attr(page1, "resonance_container", "active") == "true", "resonance shows")
assert(attr(page1, "resonance_tag", "image") == "resonance_acutelySanguine", "resonance art")
assert(attr(page1, "dyscrasia_container", "active") == "true", "dyscrasia shows")
assert(attr(page1, "dyscrasia_title", "text") == "Thin blood", "dyscrasia title")

list[4].dyscrasiaTitle = ""
local cleared = PC.sheetUpdates(1, list)
assert(attr(cleared, "dyscrasia_container", "active") == "false", "a blank dyscrasia stays hidden")
assert(attr(cleared, "dyscrasia_title", "text") == "", "a blank dyscrasia has no sample title")
assert(attr(cleared, "resonance_container", "active") == "true", "resonance stays up without a dyscrasia")
assert(attr(cleared, "resonance_tag", "image") == "resonance_acutelySanguine", "resonance art stays")

local none = PC.sheetUpdates(1, {})
assert(attr(none, "resonance_container", "active") == "false", "no resonance stays hidden")
assert(attr(none, "dyscrasia_container", "active") == "false", "no dyscrasia stays hidden")

local page2 = PC.sheetUpdates(2, list)
assert(attr(page2, "condition_container_1_title", "text") == "Early", "first title")
assert(attr(page2, "condition_container_2_background", "image") == "bg_condition_general", "second background")
assert(attr(page2, "condition_container_3_background", "image") == nil, "an empty slot is not drawn")

local scene = { card({ removalTrigger = "EndOfScene" }) }
assert(PC.markSceneLeave(scene, 1) == true, "scene leave marks the card")
assert(scene[1].pending == "EndOfScene", "scene pending")
assert(PC.markSceneLeave(scene, 1) == false, "the same leave does not ask twice")
PC.skipCard(scene[1])
assert(scene[1].pending == nil, "skip clears the ask")
assert(scene[1].removalTrigger == "EndOfScene", "skip keeps an end-of-scene trigger")
assert(PC.markSceneLeave(scene, 1) == false, "skip waits for a later leave")
assert(PC.markSceneLeave(scene, 2) == true, "the next leave asks again")

local blood = { card({ removalTrigger = "ChangeOfBlood" }) }
assert(PC.markHunger(blood, 2, 2) == false, "unchanged hunger is ignored")
assert(PC.markHunger(blood, 2, 3) == false, "a climb that is not into 5 is ignored")
assert(PC.markHunger(blood, 4, 5) == true, "climbing into 5 asks")
PC.skipCard(blood[1])
assert(PC.markHunger(blood, 4, 5) == false, "the same climb does not ask again")
assert(PC.markHunger(blood, 5, 3) == true, "a later drop asks")

local resonance = {
  card({
    displayType = "resonance",
    temperament = "acutely",
    resonanceType = "Sanguine",
    removalTrigger = "Manual",
    dyscrasiaTitle = "Thin blood",
  }),
}
assert(PC.markSceneLeave(resonance, 1) == false, "a resonance does not end with the scene")
assert(PC.markHunger(resonance, 3, 2) == true, "a resonance ends when hunger drops")
assert(resonance[1].pending == "ChangeOfBlood", "resonance pending is a change of blood")
assert(resonance[1].removalTrigger == "ChangeOfBlood", "resonance stores the change of blood ending")
assert(PC.markHunger(resonance, 3, 2) == false, "the same hunger change does not ask again")

local session = { card({ removalTrigger = "EndOfSession3" }) }
assert(PC.markSessionEnd(session, 2) == false, "an earlier session does not ask")
assert(PC.markSessionEnd(session, 3) == true, "the stored session asks")
PC.skipCard(session[1])
assert(session[1].removalTrigger == "Manual", "skipping a session makes it manual")

local dated = { card({ removalTrigger = "Clock:2026-09-04" }) }
local before = { year = 2026, month = 9, day = 4, hour = 18, minute = 0 }
local after = { year = 2026, month = 9, day = 4, hour = 19, minute = 30 }
local dusk = function()
  return 19, 15
end
assert(PC.markClock(dated, before, dusk) == false, "before dusk does not ask")
assert(PC.markClock(dated, after, dusk) == true, "after dusk asks")
PC.skipCard(dated[1])
assert(dated[1].removalTrigger == "Manual", "skipping a date makes it manual")

assert(PC.hungerChangeQualifies(5, 4) == true, "a drop qualifies")
assert(PC.hungerChangeQualifies(5, 5) == false, "staying at 5 does not")

local trigger, resolveErr = PC.resolveDurationRule({ kind = "EndOfSession", offset = 2 }, 2)
assert(resolveErr == nil and trigger == "EndOfSession4", "offset 2 in session 2 ends at session 4")
assert(PC.durationForTrigger(trigger) == "The end of Session 4.", "session 4 duration line")
local badOffset = PC.resolveDurationRule({ kind = "EndOfSession", offset = 3 }, 2)
assert(badOffset == nil, "an offset past the next two sessions is refused")
local function zeroRng()
  return 0
end
local firstId = PC.newConditionId(zeroRng)
assert(firstId == "00000000-0000-4000-8000-000000000000", "a fixed source mints a known id")
assert(PC.newConditionId(zeroRng) == firstId, "the same random source repeats")
local stepped = 0
local steppedId = PC.newConditionId(function()
  stepped = stepped + 1
  return stepped / 100
end)
assert(steppedId ~= firstId, "a moving source mints a different id")

local skipped = card({
  removalTrigger = "EndOfSession4",
  durationRule = { kind = "EndOfSession", offset = 2 },
  pending = "EndOfSession",
})
PC.skipCard(skipped)
assert(skipped.durationRule == nil, "skipping a session drops the duration rule")

print("personal conditions ok")
