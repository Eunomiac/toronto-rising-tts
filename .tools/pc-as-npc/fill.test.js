"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const {
  fillNpcSheet,
  parsePowersHierarchy,
  powerDisplayName,
  paintBoxSlots,
  paintHungerSlots,
  listXmlIds,
  loadTemplate,
} = require("./fill.js");

const ren = {
  Title: "Prince",
  Name: "Ren",
  Clan: "Ministry",
  Sect: "Camarilla",
  Rank: "Prince",
  Kind: "Vampire",
  Subkind: "",
  "Coterie / Pack": "",
  "Sect Status": "3",
  "Clan Status": "5",
  Health: "6",
  Willpower: "5",
  Phy: "4",
  Soc: "5",
  Men: "3",
  Pow: "4",
  Difficulty: "4/2",
  "Exceptional Pools": "Animal Ken:Charisma+Animal Ken|Melee:Dexterity+Melee|Performance:Charisma+Performance",
  Attacks: "Fists=Phy+0:Strength+Brawl|Knife=Melee+2:Dexterity+Melee",
  Powers:
    "Obfuscate 3 (Silence of Death,Unseen Passage,Mask of Isolation)|Presence 3 (Eyes of the Serpent,Predator's Lure,True Love's Face,3-1:Lay Down the Chain=POW)|Protean 2 (Weight of the Feather,Serpent's Kiss)|Dominate 2 (Compel,The Stolen Voice)",
  "Ancilla Power(s)":
    "Lay Down the Chain (Presence 3. After a willing target confesses a secret, Ren may compel silence.)",
  "Elder Power(s)": "",
  "Methuselah Power(s)": "",
  Advantages: "Haven3|Mask2",
  "Special Abilities": "",
};

test("identity joins and Title ◆ Name", () => {
  const { elements } = fillNpcSheet(ren);
  assert.equal(elements.npc_name_title.text, "Prince ◆ Ren");
  assert.equal(elements.npc_clan_sect_rank.text, "Ministry ◆ Camarilla ◆ Prince");
  assert.equal(elements.npc_kind_subkind_coterie.text, "Vampire");
});

test("power names get a click listener for the rules box", () => {
  const { elements } = fillNpcSheet(ren);
  assert.equal(elements.npc_power_row_1_p1.onClick, "onNpcAbilityClick");
  assert.equal(elements.npc_power_row_1_p1.text, "Silence of Death");
  assert.equal(elements.npc_ability_box.active, false);
  assert.equal(elements.npc_ability_box.onClick, undefined);
  assert.equal(elements.npc_ability_name.onClick, undefined);
  assert.equal(elements.npc_exceptional_pool_1.onClick, undefined);
  assert.equal(elements.npc_power_row_1_p5.onClick, "");
});

test("ritual and ceremony names also get a click listener", () => {
  const { elements } = fillNpcSheet({
    ...ren,
    Powers:
      "Rituals 3 (Wake with Evening's Freshness,Calix Secretus)|Ceremonies 2 (Traveler's Call,Maw of Ahriman)",
  });
  assert.equal(elements.npc_power_row_1_p1.onClick, "onNpcAbilityClick");
  assert.equal(elements.npc_power_row_1_p1.text, "Wake with Evening's Freshness");
  assert.equal(elements.npc_power_row_2_p1.onClick, "onNpcAbilityClick");
  assert.equal(elements.npc_power_row_2_p1.text, "Traveler's Call");
});

test("empty identity fields hide", () => {
  const { elements } = fillNpcSheet({ Name: "~", Title: "" });
  assert.equal(elements.npc_name_title.active, false);
});

test("N/A hides inapplicable Powers and elder notes", () => {
  const { elements } = fillNpcSheet({
    ...ren,
    Powers: "N/A",
    "Elder Power(s)": "N/A",
    "Methuselah Power(s)": "N/A",
    "Ancilla Power(s)": "N/A",
  });
  assert.equal(elements.npc_powers_label.active, false);
  assert.equal(elements.npc_power_row_1.active, false);
  assert.equal(elements.npc_elder_label.active, false);
  assert.equal(elements.npc_methuselah_label.active, false);
});

test("generic Label aliases Name", () => {
  const { elements } = fillNpcSheet({ Label: "Extra", Title: "Scout" });
  assert.equal(elements.npc_name_title.text, "Scout ◆ Extra");
});

test("standard pools use yellow dots and Pow hide", () => {
  const { elements } = fillNpcSheet({ Phy: "3", Soc: "~", Men: "2", Pow: "0" });
  assert.equal(elements.npc_phy.text, "PHYSICAL");
  assert.equal(elements.npc_phy_1.image, "dot_yellow");
  assert.equal(elements.npc_phy_3.image, "dot_yellow");
  assert.equal(elements.npc_phy_4.active, false);
  assert.equal(elements["db_npc_phy_dots_a"].active, true);
  assert.equal(elements["db_npc_phy_dots_b"].active, false);
  assert.equal(elements["db_npc_phy_dots_c"].active, false);
  assert.equal(elements.npc_soc.text, "SOCIAL ~");
  assert.equal(elements.npc_soc_1.active, false);
  assert.equal(elements["db_npc_soc_dots_a"].active, false);
  assert.equal(elements.npc_men.text, "MENTAL");
  assert.equal(elements.npc_men_2.image, "dot_yellow");
  assert.equal(elements.npc_pow.active, false);
  assert.equal(elements.npc_pow_1.active, false);
  const eight = fillNpcSheet({ Phy: "8", Soc: "6", Men: "10", Pow: "12" });
  assert.equal(eight.elements.npc_phy_8.image, "dot_yellow");
  assert.equal(eight.elements.npc_phy_9.active, false);
  assert.equal(eight.elements["db_npc_phy_dots_a"].active, true);
  assert.equal(eight.elements["db_npc_phy_dots_b"].active, true);
  assert.equal(eight.elements["db_npc_phy_dots_c"].active, false);
  assert.equal(eight.elements["db_npc_soc_dots_b"].active, true);
  assert.equal(eight.elements["db_npc_men_dots_b"].active, true);
  assert.equal(eight.elements["db_npc_men_dots_c"].active, false);
  assert.equal(eight.elements["db_npc_pow_dots_c"].active, true);
  const vamp = fillNpcSheet(ren);
  assert.equal(vamp.elements.npc_pow.text, "DISCIPLINES");
  const mortal = fillNpcSheet({ ...ren, Kind: "Mortal" });
  assert.equal(mortal.elements.npc_pow.text, "POWERS");
  const wolf = fillNpcSheet({ ...ren, Kind: "Werewolf" });
  assert.equal(wolf.elements.npc_pow.text, "GIFTS");
});

test("status ratings use yellow dots", () => {
  const { elements } = fillNpcSheet(ren);
  assert.equal(elements.npc_sect_status.text, "Camarilla Status");
  assert.equal(elements.npc_sect_status_3.image, "dot_yellow");
  assert.equal(elements.npc_sect_status_4.active, false);
  assert.equal(elements.npc_clan_status.text, "Ministry Status");
  assert.equal(elements.npc_clan_status_5.image, "dot_yellow");
});

test("exceptional pools fill twice left Difficulty as one line grouped in fives", () => {
  const { elements } = fillNpcSheet(ren);
  assert.equal(elements.npc_exceptional_pool_1.text, "Animal Ken");
  assert.equal(elements.npc_exceptional_pool_1_a_8.image, "dot_yellow");
  assert.equal(elements.npc_exceptional_pool_1_a_9.active, false);
  assert.equal(elements.npc_exceptional_pool_1_b_1.active, false);
  assert.equal(elements["db_npc_exceptional_pool_1_a_lo"].active, true);
  assert.equal(elements["db_npc_exceptional_pool_1_a_hi"].active, true);
  assert.equal(elements["db_npc_exceptional_pool_1_b_lo"].active, false);
  assert.equal(elements["db_npc_exceptional_pool_1_b_hi"].active, false);
  assert.equal(elements.npc_exceptional_pool_2.text, "Melee");
  assert.equal(elements.npc_exceptional_pool_4.active, false);
  const ten = fillNpcSheet({ ...ren, Difficulty: "5/3" });
  assert.equal(ten.elements.npc_exceptional_pool_1_a_10.image, "dot_yellow");
  assert.equal(ten.elements.npc_exceptional_pool_1_b_1.active, false);
  const twelve = fillNpcSheet({ ...ren, Difficulty: "6/3" });
  assert.equal(twelve.elements.npc_exceptional_pool_1_a_10.image, "dot_yellow");
  assert.equal(twelve.elements.npc_exceptional_pool_1_b_2.image, "dot_yellow");
  assert.equal(twelve.elements.npc_exceptional_pool_1_b_3.active, false);
  assert.equal(twelve.elements["db_npc_exceptional_pool_1_b_lo"].active, true);
  assert.equal(twelve.elements["db_npc_exceptional_pool_1_b_hi"].active, false);
});

test("attacks show bonus then pool name, including +0", () => {
  const { elements } = fillNpcSheet(ren);
  assert.equal(elements.npc_attack_1.text, "Fists +0 (PHY)");
  assert.equal(elements.npc_attack_2.text, "Knife +2 (Melee)");
  assert.equal(elements.npc_attack_3.active, false);
  const brawl = fillNpcSheet({
    ...ren,
    "Exceptional Pools": "Brawl:Strength+Brawl",
    Attacks: "Fists=Brawl+0:Strength+Brawl",
  });
  assert.equal(brawl.elements.npc_attack_1.text, "Fists +0 (Brawl)");
});

test("named attack modifiers use the Discipline rating, or +0 when missing", () => {
  const rated = fillNpcSheet({
    ...ren,
    Powers: "Potence 2 (Lethal Body)",
    Attacks: "Fists (Prowess)=Melee+Potence:Strength+Brawl",
  });
  assert.equal(rated.elements.npc_attack_1.text, "Fists (Prowess) +2 (Melee)");
  const missing = fillNpcSheet({
    ...ren,
    Powers: "N/A",
    Attacks: "Fists (Prowess)=Melee+Potence:Strength+Brawl",
  });
  assert.equal(missing.elements.npc_attack_1.text, "Fists (Prowess) +0 (Melee)");
});

test("powersDisciplineRows + custom display name", () => {
  assert.equal(powerDisplayName("3-1:Lay Down the Chain=POW"), "Lay Down the Chain");
  const groups = parsePowersHierarchy(ren.Powers);
  assert.equal(groups.length, 4);
  assert.equal(groups[1].names[3], "Lay Down the Chain");
  const { elements } = fillNpcSheet(ren);
  assert.equal(elements.npc_powers_label.text, "Disciplines");
  assert.equal(elements.npc_power_row_1_label.text, "Obfuscate");
  assert.equal(elements.npc_power_row_1_3.image, "dot_yellow");
  assert.equal(elements.npc_power_row_1_4.active, false);
  assert.equal(elements.npc_power_row_2_p4.text, "Lay Down the Chain");
  assert.equal(elements.npc_power_row_5.active, false);
  const mortal = fillNpcSheet({ ...ren, Kind: "Mortal" });
  assert.equal(mortal.elements.npc_powers_label.text, "Powers");
  const wolf = fillNpcSheet({ ...ren, Kind: "Werewolf" });
  assert.equal(wolf.elements.npc_powers_label.text, "Gifts");
});

test("Discipline cells show seven names; Ritual and Ceremony cells show ten in two columns", () => {
  const elder = fillNpcSheet({
    ...ren,
    Powers:
      "Potence 5 (One,Two,Three,Four,Five,Six,Seven)|Ceremonies 5 (Knowing Stone,Summon Spirit,Nekyia,Where the Shroud Thins,Fortezza Sindonica,Knit the Veil,Bind the Spirit,Ex Nihilo)",
  });
  assert.equal(elder.elements.npc_power_row_1_p7.text, "Seven");
  assert.equal(elder.elements.npc_power_row_1_p7.active, true);
  assert.equal(elder.elements.npc_power_row_1_p8.active, false);
  assert.equal(elder.elements["db_npc_power_row_1_names_right"].active, true);
  assert.equal(elder.elements.npc_power_row_2_p6.text, "Knit the Veil");
  assert.equal(elder.elements.npc_power_row_2_p7.text, "Bind the Spirit");
  assert.equal(elder.elements.npc_power_row_2_p8.text, "Ex Nihilo");
  assert.equal(elder.elements.npc_power_row_2_p8.active, true);
  assert.equal(elder.elements.npc_power_row_2_p9.active, false);
  const short = fillNpcSheet(ren);
  assert.equal(short.elements["db_npc_power_row_1_names_right"].active, false);
});

test("Ancilla rules stay off hover and strip Discipline N. prefix", () => {
  const { elements, warnings } = fillNpcSheet(ren);
  assert.equal(elements.npc_power_row_2_p4.tooltip, "");
  assert.equal(elements.npc_power_row_1_p1.tooltip, "");
  assert.equal(elements.npc_ancilla_overlay.active, false);
  const overlay = JSON.parse(elements.npc_ancilla_overlay.text);
  assert.match(overlay["Lay Down the Chain"], /willing target confesses/);
  assert.doesNotMatch(overlay["Lay Down the Chain"], /^Presence 3\./);
  assert.equal(warnings.length, 0);
});

test("unmatched Ancilla warns", () => {
  const { warnings } = fillNpcSheet({
    ...ren,
    "Ancilla Power(s)": "Not A Real Power (Presence 3. Rules.)",
  });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /Not A Real Power/);
});

test("roleplay notes fill right pane; blank hides", () => {
  const withNotes = fillNpcSheet({ ...ren, "RP Notes": "Speak softly." });
  assert.equal(withNotes.elements.npc_roleplay_notes_label.text, "Roleplay Notes");
  assert.equal(withNotes.elements.npc_roleplay_notes.text, "Speak softly.");
  const overridden = fillNpcSheet(ren, { tracker: { roleplayNotes: "From assignment" } });
  assert.equal(overridden.elements.npc_roleplay_notes.text, "From assignment");
  const spaced = fillNpcSheet(ren, { tracker: { roleplayNotes: "Line one.\nLine two." } });
  assert.equal(spaced.elements.npc_roleplay_notes.text, "Line one.\n\nLine two.");
  const blank = fillNpcSheet({ Name: "X", Kind: "Mortal" });
  assert.equal(blank.elements.npc_roleplay_notes.active, false);
});

test("trackers use Shared Custom UI images; Hunger hides for mortal", () => {
  const images = loadTemplate().trackerImages;
  assert.deepEqual(paintHungerSlots(2, images), [
    "dot_red",
    "dot_red",
    "dot_blank",
    "dot_blank",
    "dot_blank",
  ]);
  assert.deepEqual(paintBoxSlots(4, 1, 1, images).slice(0, 4), [
    "box_red_x",
    "box_grey_slash",
    "box_white",
    "box_white",
  ]);
  assert.equal(paintBoxSlots(4, 1, 1, images)[4], null);

  const vamp = fillNpcSheet(ren, {
    tracker: { healthSuperficial: 1, healthAggravated: 0, willpowerSuperficial: 0, willpowerAggravated: 0, hunger: 2 },
  });
  assert.equal(vamp.elements.npc_hunger.active, true);
  assert.equal(vamp.elements.npc_hunger_1.image, "dot_red");
  assert.equal(vamp.elements.npc_hunger_2.image, "dot_red");
  assert.equal(vamp.elements.npc_hunger_3.image, "dot_blank");
  assert.equal(vamp.elements.npc_health_1.image, "box_grey_slash");
  assert.equal(vamp.elements.npc_health_2.image, "box_white");
  assert.equal(vamp.elements.npc_health_7.active, false);

  const mortal = fillNpcSheet({ Kind: "Mortal", Health: "5", Willpower: "3" });
  assert.equal(mortal.elements.npc_hunger.active, false);
  assert.equal(mortal.elements.npc_hunger_label.active, false);
  assert.equal(mortal.elements.npc_hunger_1.active, false);
  assert.equal(mortal.elements.npc_health_1.image, "box_white");
  assert.equal(mortal.elements.npc_health_5.image, "box_white");
  assert.equal(mortal.elements.npc_health_6.active, false);
});

test("template fill ids are subset of npc_sheet.xml ids", () => {
  const xml = fs.readFileSync(path.join(__dirname, "../../ui/player/csheets/npc_sheet.xml"), "utf8");
  assert.match(xml, /npc_sect_status" preferredWidth="300"/);
  assert.match(xml, /npc_status_cell_right/);
  assert.match(xml, /id="db_npc_phy_dots_a"/);
  assert.match(xml, /id="npc_phy_5"/);
  assert.match(xml, /id="db_npc_phy_dots_b"/);
  assert.match(xml, /id="npc_phy_6"/);
  assert.match(xml, /id="npc_phy_10"/);
  assert.match(xml, /id="db_npc_phy_dots_c"/);
  assert.match(xml, /id="npc_phy_11"/);
  assert.match(xml, /id="db_npc_health_slots" class="npc_tracker_slots npc_boxline"/);
  assert.match(xml, /id="npc_health_5"/);
  assert.match(xml, /id="npc_health_6"/);
  assert.match(xml, /id="db_npc_willpower_slots" class="npc_tracker_slots npc_boxline"/);
  assert.match(xml, /id="npc_willpower_6"/);
  assert.doesNotMatch(xml, /id="db_npc_health_slots_a"/);
  assert.doesNotMatch(xml, /id="db_npc_willpower_slots_a"/);
  assert.match(xml, /id="db_npc_exceptional_pool_1_a_lo"/);
  assert.match(xml, /id="npc_exceptional_pool_1_a_5"/);
  assert.match(xml, /id="db_npc_exceptional_pool_1_a_hi"/);
  assert.match(xml, /id="npc_exceptional_pool_1_a_6"/);
  assert.match(xml, /id="db_npc_exceptional_pool_1_b_lo"/);
  assert.match(xml, /id="npc_exceptional_pool_1_b_5"/);
  assert.match(xml, /id="db_npc_exceptional_pool_1_b_hi"/);
  assert.match(xml, /id="npc_exceptional_pool_1_b_6"/);
  assert.match(xml, /<HorizontalLayout id="db_npc_exceptional_pool_1" class="npc_exceptional_cell">/);
  assert.ok(xml.indexOf('id="npc_trackers_label"') > xml.indexOf('id="npc_specialAbilities_label"'));
  assert.match(xml, /id="db_npc_power_row_1_names_right"/);
  assert.match(xml, /id="npc_power_row_1_p7"/);
  assert.match(xml, /id="npc_power_row_1_p10"/);
  assert.match(xml, /id="npc_ability_box"/);
  assert.match(xml, /VerticalLayout id="npc_ability_body"/);
  assert.match(xml, /class="npc_ability_body"[^>]*padding="16 16 12 80"/);
  assert.match(xml, /id="npc_ability_duration" class="npc_ability_duration"/);
  assert.match(xml, /class="npc_ability_duration"[^>]*ignoreLayout="true"/);
  assert.match(xml, /class="npc_ability_duration"[^>]*rectAlignment="LowerLeft"/);
  assert.doesNotMatch(xml, /id="npc_ability_duration" class="npc_ability_copy"/);
  assert.doesNotMatch(xml, /npc_ability_scroll/);
  assert.match(xml, /onClick="onNpcAbilityClick"/);
  assert.match(xml, /class="npc_ability_box"[^>]*position="772 -670 0"/);
  assert.match(xml, /class="npc_ability_box"[^>]*raycastTarget="false"/);
  assert.match(xml, /class="npc_ability_name"[^>]*preferredHeight="36"/);
  assert.match(xml, /class="npc_ability_copy"[^>]*resizeTextForBestFit="true"/);
  assert.match(xml, /class="npc_ability_desc"[^>]*resizeTextForBestFit="true"/);
  assert.match(xml, /class="npc_ability_duration"[^>]*resizeTextForBestFit="true"/);
  assert.match(xml, /class="npc_roleplay_notes"[^>]*resizeTextForBestFit="true"/);
  assert.match(xml, /id="npc_ancilla_overlay"/);
  assert.doesNotMatch(xml, /class="npc_ability_copy"[^>]*resizeTextForBestFit="false"/);
  assert.match(xml, /<Text color="#FFFFFF"[^>]*raycastTarget="false"/);
  assert.match(xml, /id="npc_power_row_7_p8"/);
  const xmlIds = listXmlIds(xml);
  const { elements } = fillNpcSheet(ren);
  for (const id of Object.keys(elements)) {
    assert.ok(xmlIds.has(id), `missing xml id: ${id}`);
  }
  const template = loadTemplate();
  assert.equal(template.trackerImages.hungerFilled, "dot_red");
  assert.equal(template.trackerImages.hungerEmpty, "dot_blank");
  assert.ok(template.elements.some((e) => e.id === "npc_hunger"));
});
