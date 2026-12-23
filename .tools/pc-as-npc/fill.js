"use strict";

/**
 * Pure PC-as-NPC sheet fill engine (no TTS).
 * Returns { elements: { [id]: { text?, active?, image?, tooltip?, onClick?, warn? } }, warnings: string[] }
 * Power names do not carry hover tooltips; Ancilla rules live on hidden npc_ancilla_overlay.
 */

const { loadTemplate, defaultTrackerImages } = require("./load-template.js");

const EMPTY = new Set(["", "~", "0"]);
const HIDE_Y = -200;
const HUNGER_SLOTS = 5;
const BOX_SLOTS = 10;
const STATUS_DOT_SLOTS = 5;
const STANDARD_DOT_SLOTS = 15;
const EXCEPTIONAL_GROUP_SLOTS = 10;
const EXCEPTIONAL_DOT_SLOTS = 20;
const POWER_DOT_SLOTS = 5;
const POWER_NAME_SLOTS = 10;
const RATING_DOT = "dot_yellow";

function blank(v) {
  if (v == null) return true;
  const text = String(v).trim();
  return EMPTY.has(text) || /^n\/a$/i.test(text);
}

function normalizeRow(row) {
  const out = { ...(row || {}) };
  if (blank(out.Name) && !blank(out.Label)) out.Name = out.Label;
  return out;
}

function isEmptyVal(value, emptyVals) {
  const list = emptyVals || ["", "~", "0"];
  const text = value == null ? "" : String(value).trim();
  return list.includes(text) || /^n\/a$/i.test(text);
}

function splitPipe(value) {
  if (blank(value)) return [];
  return String(value)
    .replace(/\r\n/g, "\n")
    .replace(/\n/g, " ")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
}

function splitAtDepth(text, sep, open = "(", close = ")") {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= text.length; i++) {
    const c = i < text.length ? text[i] : sep;
    if (i < text.length) {
      if (c === open) depth += 1;
      else if (c === close) depth -= 1;
    }
    if ((i === text.length || c === sep) && depth === 0) {
      const seg = text.slice(start, i).trim();
      if (seg) parts.push(seg);
      start = i + 1;
    }
  }
  return parts;
}

function powerDisplayName(raw) {
  const custom = /^(\d+)(?:-(\d+))?:([^=_:]+?)(?:=([^_:]+))?(?::([^_]+))?(?:_(.+))?$/.exec(raw.trim());
  if (custom) return custom[3].trim();
  return raw.trim();
}

function parseAncillaMap(raw) {
  /** @type {Map<string, string>} */
  const map = new Map();
  for (const entry of splitPipe(raw)) {
    const nameMatch = /^([^(]+?)(?:\s*\(|$)/.exec(entry);
    const name = nameMatch ? nameMatch[1].trim() : entry.trim();
    const rulesMatch = /\(([\s\S]*)\)\s*$/.exec(entry);
    let rules = rulesMatch ? rulesMatch[1] : entry;
    rules = rules.replace(/^\s*[^.]+\.\s*/, "");
    if (name) map.set(name, rules);
  }
  return map;
}

function parsePowersHierarchy(powersRaw) {
  const groups = [];
  for (const group of splitAtDepth(String(powersRaw || ""), "|")) {
    const m = /^(.+?)\s+(\d+)\s*\(([\s\S]*)\)$/.exec(group);
    if (!m) continue;
    const discipline = m[1].trim();
    const dots = Number(m[2]);
    const names = splitAtDepth(m[3], ",").map(powerDisplayName).filter(Boolean);
    groups.push({ discipline, dots, names });
  }
  return groups;
}

function parseAttack(raw) {
  const text = String(raw || "").trim();
  const m = /^([^=]+)=([^=|:]+)([+-](?:\d+|[^+:=]+))/i.exec(text);
  if (!m) {
    return { name: text.split("=")[0].trim() || text, pool: "", signed: "+0" };
  }
  return { name: m[1].trim(), pool: m[2].trim(), signed: m[3] };
}

function attackPoolLabel(data, poolToken) {
  const token = String(poolToken || "").trim();
  if (!token) return "";
  const exceptional = splitPipe(data["Exceptional Pools"])
    .map((entry) => entry.split(":")[0].trim())
    .filter(Boolean);
  const named = exceptional.find((name) => name.toLowerCase() === token.toLowerCase());
  if (named) return named;
  const standard = {
    phy: "PHY",
    physical: "PHY",
    soc: "SOC",
    social: "SOC",
    men: "MEN",
    mental: "MEN",
    pow: "POW",
    supernatural: "POW",
  };
  return standard[token.toLowerCase()] || token;
}

function formatAttackBonus(bonus) {
  const n = Number(bonus) || 0;
  return n < 0 ? String(n) : `+${n}`;
}

function powersHeaderForKind(kind) {
  const key = String(kind || "").toLowerCase();
  if (key === "vampire" || key === "ghoul") return "Disciplines";
  if (key === "werewolf") return "Gifts";
  if (key === "spirit") return "Manifestations";
  return "Powers";
}

function resolveAttackBonus(data, signed) {
  if (/^[+-]?\d+$/.test(signed)) return Number(signed);
  const sign = String(signed).startsWith("-") ? -1 : 1;
  const ref = String(signed).replace(/^[+-]/, "").trim();
  if (!ref) return 0;
  const groups = blank(data.Powers) ? [] : parsePowersHierarchy(data.Powers);
  const category = groups.find((group) => group.discipline.toLowerCase() === ref.toLowerCase());
  if (category) return sign * category.dots;
  const standard = {
    phy: data.Phy, soc: data.Soc, men: data.Men, pow: data.Pow,
    physical: data.Phy, social: data.Soc, mental: data.Men, supernatural: data.Pow,
  };
  const rating = standard[ref.toLowerCase()];
  if (rating !== undefined && !blank(rating) && /^-?\d+$/.test(String(rating).trim())) {
    return sign * Number(rating);
  }
  const diff = /^(\d+)\s*\/\s*\d+/.exec(String(data.Difficulty || ""));
  const exceptionalDice = diff ? Number(diff[1]) * 2 : 0;
  const pools = splitPipe(data["Exceptional Pools"]).map((entry) => entry.split(":")[0].trim());
  if (pools.some((name) => name.toLowerCase() === ref.toLowerCase())) return sign * exceptionalDice;
  return 0;
}

/**
 * @returns {(string|null)[]} length slotCount; null = inactive slot past max
 */
function paintBoxSlots(max, superficial, aggravated, images, slotCount = BOX_SLOTS) {
  const size = Math.max(0, Math.min(slotCount, Number(max) || 0));
  const agg = Math.min(size, Math.max(0, Number(aggravated) || 0));
  const sup = Math.min(size - agg, Math.max(0, Number(superficial) || 0));
  /** @type {(string|null)[]} */
  const out = [];
  for (let i = 0; i < slotCount; i++) {
    if (i >= size) out.push(null);
    else if (i < agg) out.push(images.boxAggravated);
    else if (i < agg + sup) out.push(images.boxSuperficial);
    else out.push(images.boxEmpty);
  }
  return out;
}

/** @returns {string[]} length 5 — Custom UI asset names */
function paintHungerSlots(current, images) {
  const filled = Math.min(HUNGER_SLOTS, Math.max(0, Number(current) || 0));
  /** @type {string[]} */
  const out = [];
  for (let i = 0; i < HUNGER_SLOTS; i++) {
    out.push(i < filled ? images.hungerFilled : images.hungerEmpty);
  }
  return out;
}

function setEl(elements, id, patch) {
  elements[id] = { ...(elements[id] || {}), ...patch };
}

function hide(elements, id) {
  setEl(elements, id, { active: false, text: "", image: undefined });
}

function showText(elements, id, text, extra = {}) {
  setEl(elements, id, { active: true, text: text == null ? "" : String(text), ...extra });
}

function showImage(elements, id, image) {
  setEl(elements, id, { active: true, image: String(image), text: "" });
}

function applyImageSlots(elements, prefix, slotImages) {
  for (let i = 0; i < slotImages.length; i++) {
    const id = `${prefix}_${i + 1}`;
    const image = slotImages[i];
    if (image == null) hide(elements, id);
    else showImage(elements, id, image);
  }
}

function hideImageSlots(elements, prefix, count) {
  for (let i = 1; i <= count; i++) hide(elements, `${prefix}_${i}`);
}

/** Filled yellow rating dots; unused slots hide so long NPC pools stay compact. */
function paintRatingSlots(count, slotCount) {
  const filled = Math.min(slotCount, Math.max(0, Number(count) || 0));
  /** @type {(string|null)[]} */
  const out = [];
  for (let i = 0; i < slotCount; i++) {
    out.push(i < filled ? RATING_DOT : null);
  }
  return out;
}

function showRatingDots(elements, prefix, count, slotCount) {
  applyImageSlots(elements, prefix, paintRatingSlots(count, slotCount));
}

function hideRatingDots(elements, prefix, slotCount) {
  hideImageSlots(elements, prefix, slotCount);
}

function setDotGroupActive(elements, id, active) {
  setEl(elements, id, { active: active === true });
}

/** Keep only the five-dot groups that still have a filled dot. */
function showStandardDotGroups(elements, poolId, count) {
  const filled = Math.min(STANDARD_DOT_SLOTS, Math.max(0, Number(count) || 0));
  setDotGroupActive(elements, `db_${poolId}_dots_a`, filled > 0);
  setDotGroupActive(elements, `db_${poolId}_dots_b`, filled > 5);
  setDotGroupActive(elements, `db_${poolId}_dots_c`, filled > 10);
}

function hideStandardDotGroups(elements, poolId) {
  setDotGroupActive(elements, `db_${poolId}_dots_a`, false);
  setDotGroupActive(elements, `db_${poolId}_dots_b`, false);
  setDotGroupActive(elements, `db_${poolId}_dots_c`, false);
}

/**
 * Exceptional dice are one line of 2 × left Difficulty, filled across _a then _b.
 * XML already splits each ten-dot half into fives, so 8 dice show as 5 then 3.
 */
function showExceptionalDotGroups(elements, poolIndex, dice) {
  const filled = Math.min(EXCEPTIONAL_DOT_SLOTS, Math.max(0, Number(dice) || 0));
  const prefix = `npc_exceptional_pool_${poolIndex}`;
  showRatingDots(elements, `${prefix}_a`, Math.min(EXCEPTIONAL_GROUP_SLOTS, filled), EXCEPTIONAL_GROUP_SLOTS);
  showRatingDots(elements, `${prefix}_b`, Math.max(0, filled - EXCEPTIONAL_GROUP_SLOTS), EXCEPTIONAL_GROUP_SLOTS);
  setDotGroupActive(elements, `db_${prefix}_a_lo`, filled > 0);
  setDotGroupActive(elements, `db_${prefix}_a_hi`, filled > 5);
  setDotGroupActive(elements, `db_${prefix}_b_lo`, filled > 10);
  setDotGroupActive(elements, `db_${prefix}_b_hi`, filled > 15);
}

function hideExceptionalDotGroups(elements, poolIndex) {
  const prefix = `npc_exceptional_pool_${poolIndex}`;
  hideRatingDots(elements, `${prefix}_a`, EXCEPTIONAL_GROUP_SLOTS);
  hideRatingDots(elements, `${prefix}_b`, EXCEPTIONAL_GROUP_SLOTS);
  setDotGroupActive(elements, `db_${prefix}_a_lo`, false);
  setDotGroupActive(elements, `db_${prefix}_a_hi`, false);
  setDotGroupActive(elements, `db_${prefix}_b_lo`, false);
  setDotGroupActive(elements, `db_${prefix}_b_hi`, false);
}

/**
 * @param {object} row export-shaped row
 * @param {object} [opts]
 * @param {object} [opts.template]
 * @param {object} [opts.tracker] { healthMax?, willpowerMax?, healthSuperficial?, healthAggravated?, willpowerSuperficial?, willpowerAggravated?, hunger?, kind? }
 */
function fillNpcSheet(row, opts = {}) {
  const template = opts.template || loadTemplate();
  const images = { ...defaultTrackerImages(), ...(template.trackerImages || {}) };
  const data = normalizeRow(row);
  const warnings = [];
  /** @type {Record<string, { text?: string, active?: boolean, image?: string, tooltip?: string }>} */
  const elements = {};

  // --- Trackers (Custom UI Images + tracker/export) ---
  const kind = String((opts.tracker && opts.tracker.kind) || data.Kind || "").toLowerCase();
  const healthMax = Number((opts.tracker && opts.tracker.healthMax) ?? data.Health) || 0;
  const willMax = Number((opts.tracker && opts.tracker.willpowerMax) ?? data.Willpower) || 0;
  const hasTrackers = healthMax > 0 || willMax > 0 || kind === "vampire" || kind === "werewolf";

  if (!hasTrackers || (blank(data.Health) && blank(data.Willpower) && kind !== "vampire" && kind !== "werewolf")) {
    hide(elements, "npc_trackers_label");
    hide(elements, "npc_hunger_label");
    hide(elements, "npc_hunger");
    hideImageSlots(elements, "npc_hunger", HUNGER_SLOTS);
    hide(elements, "npc_health_label");
    hide(elements, "npc_health");
    hideImageSlots(elements, "npc_health", BOX_SLOTS);
    hide(elements, "npc_willpower_label");
    hide(elements, "npc_willpower");
    hideImageSlots(elements, "npc_willpower", BOX_SLOTS);
  } else {
    showText(elements, "npc_trackers_label", "Trackers");
    if (kind === "vampire") {
      showText(elements, "npc_hunger_label", "Hunger");
      setEl(elements, "npc_hunger", { active: true });
      applyImageSlots(
        elements,
        "npc_hunger",
        paintHungerSlots((opts.tracker && opts.tracker.hunger) ?? 1, images)
      );
    } else {
      hide(elements, "npc_hunger_label");
      hide(elements, "npc_hunger");
      hideImageSlots(elements, "npc_hunger", HUNGER_SLOTS);
    }
    if (healthMax > 0) {
      showText(elements, "npc_health_label", "Health");
      setEl(elements, "npc_health", { active: true });
      applyImageSlots(
        elements,
        "npc_health",
        paintBoxSlots(
          healthMax,
          (opts.tracker && opts.tracker.healthSuperficial) || 0,
          (opts.tracker && opts.tracker.healthAggravated) || 0,
          images
        )
      );
    } else {
      hide(elements, "npc_health_label");
      hide(elements, "npc_health");
      hideImageSlots(elements, "npc_health", BOX_SLOTS);
    }
    if (willMax > 0) {
      showText(elements, "npc_willpower_label", "Willpower");
      setEl(elements, "npc_willpower", { active: true });
      applyImageSlots(
        elements,
        "npc_willpower",
        paintBoxSlots(
          willMax,
          (opts.tracker && opts.tracker.willpowerSuperficial) || 0,
          (opts.tracker && opts.tracker.willpowerAggravated) || 0,
          images
        )
      );
    } else {
      hide(elements, "npc_willpower_label");
      hide(elements, "npc_willpower");
      hideImageSlots(elements, "npc_willpower", BOX_SLOTS);
    }
  }

  // --- Identity joins ---
  const joinFields = (keys, emptyLists, delim) => {
    const parts = [];
    keys.forEach((k, i) => {
      const v = data[k];
      if (isEmptyVal(v, emptyLists[i] || ["", "~", "0"])) return;
      parts.push(String(v));
    });
    return parts.join(delim);
  };

  {
    const text = joinFields(["Title", "Name"], [["", "~", "0"], ["", "~", "0"]], " ◆ ");
    if (!text) hide(elements, "npc_name_title");
    else showText(elements, "npc_name_title", text);
  }
  {
    const text = joinFields(["Clan", "Sect", "Rank"], [["", "~", "0"], ["", "~", "0"], ["", "~", "0"]], " ◆ ");
    if (!text) hide(elements, "npc_clan_sect_rank");
    else showText(elements, "npc_clan_sect_rank", text);
  }
  {
    const text = joinFields(
      ["Kind", "Subkind", "Coterie / Pack"],
      [["", "~", "0"], ["", "~", "0"], ["", "~", "0"]],
      " ◆ "
    );
    if (!text) hide(elements, "npc_kind_subkind_coterie");
    else showText(elements, "npc_kind_subkind_coterie", text);
  }

  if (blank(data["Sect Status"])) {
    hide(elements, "npc_sect_status");
    hideRatingDots(elements, "npc_sect_status", STATUS_DOT_SLOTS);
  } else {
    showText(elements, "npc_sect_status", `${data.Sect || ""} Status`.trim());
    showRatingDots(elements, "npc_sect_status", data["Sect Status"], STATUS_DOT_SLOTS);
  }

  if (blank(data["Clan Status"])) {
    hide(elements, "npc_clan_status");
    hideRatingDots(elements, "npc_clan_status", STATUS_DOT_SLOTS);
  } else {
    showText(elements, "npc_clan_status", `${data.Clan || ""} Status`.trim());
    showRatingDots(elements, "npc_clan_status", data["Clan Status"], STATUS_DOT_SLOTS);
  }

  // --- Standard pools ---
  const stdKeys = ["Phy", "Soc", "Men", "Pow"];
  const allStdEmpty = stdKeys.every((k) => blank(data[k]));
  if (allStdEmpty) hide(elements, "npc_standardPools_label");
  else showText(elements, "npc_standardPools_label", "Standard Pools");

  const powLabel = powersHeaderForKind(kind).toUpperCase();
  const stdMap = [
    ["npc_phy", "Phy", "PHYSICAL", "TEXT:PHYSICAL ~"],
    ["npc_soc", "Soc", "SOCIAL", "TEXT:SOCIAL ~"],
    ["npc_men", "Men", "MENTAL", "TEXT:MENTAL ~"],
    ["npc_pow", "Pow", powLabel, "HIDE"],
  ];
  for (const [id, key, label, ifEmpty] of stdMap) {
    if (blank(data[key])) {
      hideRatingDots(elements, id, STANDARD_DOT_SLOTS);
      hideStandardDotGroups(elements, id);
      if (ifEmpty === "HIDE") hide(elements, id);
      else showText(elements, id, ifEmpty.replace(/^TEXT:/, ""));
    } else {
      showText(elements, id, label);
      showRatingDots(elements, id, data[key], STANDARD_DOT_SLOTS);
      showStandardDotGroups(elements, id, data[key]);
    }
  }

  // --- Exceptional pools ---
  if (blank(data["Exceptional Pools"])) {
    hide(elements, "npc_exceptionalPools_label");
    for (let i = 1; i <= 9; i++) {
      hide(elements, `npc_exceptional_pool_${i}`);
      hideExceptionalDotGroups(elements, i);
    }
  } else {
    showText(elements, "npc_exceptionalPools_label", "Exceptional Pools");
    const diff = /^(\d+)\s*\/\s*\d+/.exec(String(data.Difficulty || ""));
    const exceptionalDice = diff ? Number(diff[1]) * 2 : 0;
    const names = splitPipe(data["Exceptional Pools"]).map((e) => e.split(":")[0].trim()).filter(Boolean);
    for (let i = 1; i <= 9; i++) {
      const name = names[i - 1];
      if (!name) {
        hide(elements, `npc_exceptional_pool_${i}`);
        hideExceptionalDotGroups(elements, i);
      } else {
        showText(elements, `npc_exceptional_pool_${i}`, name);
        showExceptionalDotGroups(elements, i, exceptionalDice);
      }
    }
  }

  // --- Attacks ---
  if (blank(data.Attacks)) {
    hide(elements, "npc_attacks_label");
    for (let i = 1; i <= 9; i++) hide(elements, `npc_attack_${i}`);
  } else {
    showText(elements, "npc_attacks_label", "Attacks");
    const attacks = splitPipe(data.Attacks);
    for (let i = 1; i <= 9; i++) {
      const raw = attacks[i - 1];
      if (!raw) {
        hide(elements, `npc_attack_${i}`);
        continue;
      }
      const parsed = parseAttack(raw);
      const bonus = resolveAttackBonus(data, parsed.signed);
      const pool = attackPoolLabel(data, parsed.pool);
      const display = pool
        ? `${parsed.name} ${formatAttackBonus(bonus)} (${pool})`
        : `${parsed.name} ${formatAttackBonus(bonus)}`;
      showText(elements, `npc_attack_${i}`, display);
    }
  }

  // --- Powers discipline cells ---
  const groups = blank(data.Powers) ? [] : parsePowersHierarchy(data.Powers);
  const ancilla = parseAncillaMap(data["Ancilla Power(s)"]);
  if (ancilla.size > 0) {
    const allNames = new Set(groups.flatMap((g) => g.names));
    for (const name of ancilla.keys()) {
      if (!allNames.has(name)) warnings.push(`Ancilla Power(s) "${name}" does not match any Powers display name`);
    }
  }
  if (groups.length === 0) {
    hide(elements, "npc_powers_label");
  } else {
    showText(elements, "npc_powers_label", powersHeaderForKind(kind));
  }
  for (let r = 1; r <= 8; r++) {
    const g = groups[r - 1];
    if (!g) {
      hide(elements, `npc_power_row_${r}`);
      hide(elements, `npc_power_row_${r}_label`);
      hideRatingDots(elements, `npc_power_row_${r}`, POWER_DOT_SLOTS);
      hide(elements, `db_npc_power_row_${r}_names_right`);
      for (let p = 1; p <= POWER_NAME_SLOTS; p++) {
        hide(elements, `npc_power_row_${r}_p${p}`);
        setEl(elements, `npc_power_row_${r}_p${p}`, { onClick: "", tooltip: "" });
      }
      continue;
    }
    setEl(elements, `npc_power_row_${r}`, { active: true });
    showText(elements, `npc_power_row_${r}_label`, g.discipline);
    showRatingDots(elements, `npc_power_row_${r}`, g.dots, POWER_DOT_SLOTS);
    if (g.names.length > POWER_NAME_SLOTS) {
      warnings.push(`${g.discipline} has ${g.names.length} powers; the sheet shows the first ${POWER_NAME_SLOTS}`);
    }
    for (let p = 1; p <= POWER_NAME_SLOTS; p++) {
      const name = g.names[p - 1];
      if (!name) {
        hide(elements, `npc_power_row_${r}_p${p}`);
        setEl(elements, `npc_power_row_${r}_p${p}`, { onClick: "", tooltip: "" });
        continue;
      }
      showText(elements, `npc_power_row_${r}_p${p}`, name, {
        tooltip: "",
        onClick: "onNpcAbilityClick",
      });
    }
    setEl(elements, `db_npc_power_row_${r}_names_right`, { active: g.names.length > 5 });
  }

  // --- Elder / Methuselah / Advantages / Special ---
  const noteBlock = (labelId, itemPrefix, max, raw, labelText) => {
    const parts = splitPipe(raw);
    if (parts.length === 0) {
      hide(elements, labelId);
      for (let i = 1; i <= max; i++) hide(elements, `${itemPrefix}${i}`);
      return;
    }
    showText(elements, labelId, labelText);
    for (let i = 1; i <= max; i++) {
      const entry = parts[i - 1];
      if (!entry) {
        hide(elements, `${itemPrefix}${i}`);
        continue;
      }
      const nameMatch = /^([^(]+?)(?:\s*\(|$)/.exec(entry);
      const name = nameMatch ? nameMatch[1].trim() : entry;
      showText(elements, `${itemPrefix}${i}`, name, { tooltip: entry });
    }
  };
  noteBlock("npc_elder_label", "npc_elder_", 3, data["Elder Power(s)"], "Elder Powers");
  noteBlock("npc_methuselah_label", "npc_methuselah_", 3, data["Methuselah Power(s)"], "Methuselah Powers");
  noteBlock("npc_specialAbilities_label", "npc_special_ability_", 3, data["Special Abilities"], "Special Abilities");

  const roleplay =
    opts.tracker?.roleplayNotes ??
    data["RP Notes"] ??
    "";
  if (blank(roleplay)) {
    hide(elements, "npc_roleplay_notes_label");
    hide(elements, "npc_roleplay_notes");
  } else {
    // Separate note lines with a blank line so the Unity text field does not run together.
    const notes = String(roleplay)
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .join("\n\n");
    showText(elements, "npc_roleplay_notes_label", "Roleplay Notes");
    showText(elements, "npc_roleplay_notes", notes);
  }

  const adv = splitPipe(data.Advantages);
  if (adv.length === 0) {
    hide(elements, "npc_advantages_label");
    for (let i = 1; i <= 15; i++) hide(elements, `npc_advantage_${i}`);
  } else {
    showText(elements, "npc_advantages_label", "Advantages");
    for (let i = 1; i <= 15; i++) {
      if (!adv[i - 1]) hide(elements, `npc_advantage_${i}`);
      else showText(elements, `npc_advantage_${i}`, adv[i - 1]);
    }
  }

  // Ancilla never has its own sheet section. Rules stay on a hidden field so the
  // click box can read them without a hover tooltip.
  const overlay = {};
  for (const [name, rules] of ancilla.entries()) overlay[name] = rules;
  setEl(elements, "npc_ancilla_overlay", {
    active: false,
    text: Object.keys(overlay).length > 0 ? JSON.stringify(overlay) : "",
    tooltip: "",
  });

  // Rules box stays empty until a power / ritual / ceremony name is clicked.
  hide(elements, "npc_ability_box");
  hide(elements, "npc_ability_name");
  hide(elements, "npc_ability_rouse");
  hide(elements, "npc_ability_description");
  hide(elements, "npc_ability_ingredients");
  hide(elements, "npc_ability_process");
  hide(elements, "npc_ability_system");
  hide(elements, "npc_ability_duration");

  return { elements, warnings, trackerImages: images, hideY: HIDE_Y };
}

function listXmlIds(xmlText) {
  const ids = new Set();
  const re = /\bid\s*=\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(xmlText))) ids.add(m[1]);
  return ids;
}

module.exports = {
  fillNpcSheet,
  loadTemplate,
  parsePowersHierarchy,
  parseAttack,
  attackPoolLabel,
  powersHeaderForKind,
  resolveAttackBonus,
  powerDisplayName,
  paintBoxSlots,
  paintHungerSlots,
  paintRatingSlots,
  listXmlIds,
  blank,
  HUNGER_SLOTS,
  BOX_SLOTS,
  STATUS_DOT_SLOTS,
  STANDARD_DOT_SLOTS,
  EXCEPTIONAL_GROUP_SLOTS,
  EXCEPTIONAL_DOT_SLOTS,
  POWER_DOT_SLOTS,
  POWER_NAME_SLOTS,
};
