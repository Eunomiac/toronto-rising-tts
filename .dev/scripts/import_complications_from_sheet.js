"use strict";
// Helper Functions (and, on the legacy export, Function Calls) name shared deck helpers.
// The current completed export replaced those columns with resolution lines. TTS still
// reads requiresPause and dashboardPrompt, which used to be inferred from helper names,
// so a resolution export keeps the flags already stored for that card index.
const fs = require('node:fs');
const path = require('node:path');
const { loadSnapshot, rowsOf, writeAtomic } = require('./lib/sheet_exports.js');
const ROLL_ALIASES = {
  standard: ['Standard', 'Standard Roll Okay'],
  discipline: ['Discipline', 'Discipline Roll Okay'],
  willpowerRoll: ['Willpower', 'Willpower Roll Ok', 'Willpower Roll Okay'],
  launch: ['Launch', 'Launch Roll Ok', 'Launch Roll Okay'],
  goal: ['Goal', 'Goal Roll Ok', 'Goal Roll Okay'],
};
const MESSAGE_COLUMNS = {
  baseImmediate: ['Player Companion Base Functionality - Immediate'],
  enhancedImmediate: ['Player Companion Enhanced Functionality - Immediate'],
  baseQueued: ['Player Companion Base Functionality - Queued'],
  baseBroadcast: ['Player Companion Base Functionality - Broadcast'],
  enhancedQueued: ['Player Companion Enhanced Functionality - Queued'],
  enhancedBroadcast: ['Player Companion Enhanced Functionality - Broadcast'],
};
const STYLE_LABELS = {
  'the beast': 'theBeast',
  thebeast: 'theBeast',
  debilitation: 'debilitation',
  general: 'general',
};
const COLOR_LABELS = { white: 'white', gold: 'gold', red: 'red' };

function parseBool(raw, label, name) {
  const flag = String(raw ?? '').trim().toUpperCase();
  if (!['TRUE', 'FALSE'].includes(flag)) throw new Error(`Invalid ${label} checkbox for ${name}`);
  return flag === 'TRUE';
}

function parseDuration(raw, label, name) {
  const text = String(raw ?? '').trim();
  if (!text) throw new Error(`${name}: missing ${label}`);
  if (/^manual$/i.test(text)) return { kind: 'Manual', offset: null };
  const match = /^Session:\+(\d+)$/i.exec(text);
  if (!match) throw new Error(`${name}: invalid ${label} ${JSON.stringify(text)} (expected Session:+N or Manual)`);
  return { kind: 'EndOfSession', offset: Number(match[1]) };
}

function parseStyle(raw, name) {
  const text = String(raw ?? '').trim();
  if (!text) return 'general';
  const id = STYLE_LABELS[text.toLowerCase()];
  if (!id) throw new Error(`${name}: invalid Condition Style ${JSON.stringify(text)}`);
  return id;
}

function parseColor(raw, name) {
  const text = String(raw ?? '').trim();
  if (!text) throw new Error(`${name}: missing Condition Color`);
  const id = COLOR_LABELS[text.toLowerCase()];
  if (!id) throw new Error(`${name}: invalid Condition Color ${JSON.stringify(text)}`);
  return id;
}

function parseCondition(read, r, name, columns) {
  if (!columns.includes('Condition Title')) return null;
  const title = String(read(r, 'Condition Title') || '').trim();
  if (!title) return null;
  return {
    title,
    subtitle: String(read(r, 'Condition Subtitle') || '').trim(),
    style: parseStyle(read(r, 'Condition Style'), name),
    color: parseColor(read(r, 'Condition Color'), name),
    // Sheets often emit U+2212; store ASCII hyphen so sheet fonts and XmlUI show the minus.
    baseDescription: String(read(r, 'Condition Base Description') || '').trim().replace(/\u2212/g, '-'),
    enhancedDescription: String(read(r, 'Condition Enhanced Description') || '').trim().replace(/\u2212/g, '-'),
    baseDuration: parseDuration(read(r, 'Condition Base Duration'), 'Condition Base Duration', name),
    enhancedDuration: parseDuration(read(r, 'Condition Enhanced Duration'), 'Condition Enhanced Duration', name),
  };
}

function columnName(columns, aliases) {
  for (const name of aliases) {
    if (columns.includes(name)) return name;
    const hit = columns.find(column => column === name || column.endsWith(name));
    if (hit) return hit;
  }
  return null;
}

function readAliased(read, r, columns, aliases) {
  const name = columnName(columns, aliases);
  return name ? read(r, name) : '';
}

function parseHelpers(raw) {
  return String(raw || '')
    .split(',')
    .map(part => part.trim())
    .filter(Boolean);
}

function parseAutomation(read, r, columns) {
  if (!columns.includes('Helper Functions')) return null;
  const messages = {};
  for (const [key, aliases] of Object.entries(MESSAGE_COLUMNS)) {
    messages[key] = String(readAliased(read, r, columns, aliases) || '').trim();
  }
  const immediate = String(readAliased(read, r, columns, ['Is Immediate']) || '').trim().toUpperCase();
  return {
    helpers: parseHelpers(read(r, 'Helper Functions')),
    isImmediate: immediate === 'TRUE',
    ...messages,
    baseMechanics: String(readAliased(read, r, columns, ['Condition Base Mechanics', 'Base Mechanics']) || '').trim(),
    enhancedMechanics: String(readAliased(read, r, columns, ['Condition Enhanced Mechanics', 'Enhanced Mechanics']) || '').trim(),
  };
}

function keptPauseFlags() {
  const file = path.resolve(__dirname, '../../lib/complications_catalog.ttslua');
  const text = fs.readFileSync(file, 'utf8');
  const flags = new Map();
  const pattern = /\[(\d+)\]\s*=\s*\{[\s\S]*?requiresPause = (true|false), dashboardPrompt = (true|false)/g;
  for (const match of text.matchAll(pattern)) {
    flags.set(Number(match[1]), {
      requiresPause: match[2] === 'true',
      dashboardPrompt: match[3] === 'true',
    });
  }
  return flags;
}

function designComplete(read, r, columns) {
  const name = columnName(columns, ['DESIGN COMPLETE?']);
  if (!name) return true;
  const flag = String(read(r, name) || '').trim().toUpperCase();
  return flag === 'TRUE' || flag === '✔️' || flag === 'YES';
}

function parseCards(rows) {
  const normalize = s => String(s || '').replace(/\s+/g, ' ').trim();
  const header = rows.findIndex(r => { const cells=r.map(normalize); return cells.includes('Index') && cells.includes('Name'); });
  if (header < 0) throw new Error('Cards header missing: expected Index and Name in the same row of the Cards tab');
  const columns = rows[header].map(normalize);
  const authoring = columns.includes('Helper Functions');
  if (columns.includes('DESIGN COMPLETE?') && !authoring) {
    throw new Error('Obsolete Cards export: expected Helper Functions or prefiltered completed cards');
  }
  const legacy = columns.includes('Function Calls');
  const resolutionExport = columns.includes('Base Resolution - Immediate Effect');
  const keptFlags = resolutionExport && !authoring ? keptPauseFlags() : null;
  for (const type of Object.keys(ROLL_ALIASES)) {
    if (!columnName(columns, ROLL_ALIASES[type])) throw new Error(`Missing Cards roll column for ${type}`);
  }
  const read = (r,name) => r[columns.indexOf(name)];
  const cards = [], ids = new Set(), names = new Set();
  for (const r of rows.slice(header + 1)) {
    if (r.every(value => String(value ?? '').trim() === '')) continue;
    if (authoring && !designComplete(read, r, columns)) continue;
    const indexText = String(read(r,'Index') ?? '').trim();
    if (authoring && !/^\d+$/.test(indexText)) continue;
    // Sheets formatting exports negative numbers with a Unicode minus sign.
    const index = Number(indexText), name = String(read(r,'Name') || '').trim(), raw = String(read(r,'Value') ?? '').trim().replace(/^\u2212/, '-');
    if (!Number.isInteger(index) || index < 1 || !name || (raw !== 'X' && !/^-?\d+$/.test(raw))) throw new Error(`Invalid completed card: ${name || indexText}`);
    if (ids.has(index) || names.has(name)) throw new Error(`Duplicate completed card: ${name}`);
    ids.add(index); names.add(name);
    const rollTypes = {};
    for (const [type, aliases] of Object.entries(ROLL_ALIASES)) {
      const column = columnName(columns, aliases);
      const flag=String(read(r,column)).toUpperCase();
      if (!['TRUE','FALSE'].includes(flag)) throw new Error(`Invalid ${column} checkbox for ${name}`);
      rollTypes[type]=flag==='TRUE';
    }
    const automationKey = legacy ? String(read(r,'Function Calls') || '').trim() : '';
    if (automationKey && !/^[A-Za-z][A-Za-z0-9_]*$/.test(automationKey)) {
      throw new Error(`Invalid Function Calls key for ${name}: ${automationKey}`);
    }
    const automation = parseAutomation(read, r, columns);
    const kept = keptFlags ? keptFlags.get(index) : null;
    if (keptFlags && !columns.includes('Requires Pause') && !automation && !kept) {
      throw new Error(`${name}: the sheet no longer says whether this card pauses, and index ${index} is not in the current catalog`);
    }
    const requiresPause = columns.includes('Requires Pause')
      ? parseBool(read(r, 'Requires Pause'), 'Requires Pause', name)
      : automation
        ? automation.helpers.some(helper => /prompt/i.test(helper))
        : kept
          ? kept.requiresPause
          : true;
    const showColumn = columnName(columns, ['Dashboard Prompt', 'Show on Dashboard']);
    const showRaw = showColumn ? String(read(r, showColumn) ?? '').trim() : '';
    const dashboardPrompt = showColumn
      ? (showRaw === '' ? false : parseBool(showRaw, showColumn, name))
      : automation
        ? automation.helpers.includes('promptStoryteller')
        : kept
          ? kept.dashboardPrompt
          : false;
    const condition = parseCondition(read, r, name, columns.map(column => (
      column === 'Title' ? 'Condition Title'
        : column === 'Subtitle' ? 'Condition Subtitle'
        : column === 'Style' ? 'Condition Style'
        : column === 'Color' ? 'Condition Color'
        : column === 'Base Description' ? 'Condition Base Description'
        : column === 'Enhanced Description' ? 'Condition Enhanced Description'
        : column === 'Base Duration' ? 'Condition Base Duration'
        : column === 'Enhanced Duration' ? 'Condition Enhanced Duration'
        : column
    )));
    const readRenamed = (row, column) => read(row, ({
      'Condition Title': 'Title',
      'Condition Subtitle': 'Subtitle',
      'Condition Style': 'Style',
      'Condition Color': 'Color',
      'Condition Base Description': 'Base Description',
      'Condition Enhanced Description': 'Enhanced Description',
      'Condition Base Duration': 'Base Duration',
      'Condition Enhanced Duration': 'Enhanced Duration',
    })[column] || column);
    const authoredCondition = authoring && !columns.includes('Condition Title')
      ? parseCondition(readRenamed, r, name, [
          'Condition Title', 'Condition Subtitle', 'Condition Style', 'Condition Color',
          'Condition Base Description', 'Condition Enhanced Description',
          'Condition Base Duration', 'Condition Enhanced Duration',
        ])
      : condition;
    cards.push({
      index,
      automationKey,
      name,
      category: String(read(r,'Category') || '').trim(),
      rarity: String(read(r,'Rarity') || '').trim(),
      value: raw === 'X' ? 'X' : Number(raw),
      rollTypes,
      requiresPause,
      dashboardPrompt,
      condition: authoredCondition,
      automation,
    });
  }
  if (!cards.length) throw new Error('No completed cards');
  return cards.sort((a,b) => a.index-b.index);
}

function renderDuration(duration) {
  if (duration.kind === 'Manual') return '{ kind = "Manual" }';
  return `{ kind = "EndOfSession", offset = ${duration.offset} }`;
}

function renderCondition(condition) {
  const quote = s => JSON.stringify(s);
  return `{ title = ${quote(condition.title)}, subtitle = ${quote(condition.subtitle)}, style = ${quote(condition.style)}, color = ${quote(condition.color)}, baseDescription = ${quote(condition.baseDescription)}, enhancedDescription = ${quote(condition.enhancedDescription)}, baseDuration = ${renderDuration(condition.baseDuration)}, enhancedDuration = ${renderDuration(condition.enhancedDuration)} }`;
}

function render(cards) {
  const quote = s => JSON.stringify(s);
  return '-- Generated by npm run complications:import. Automation keys are authored on the sheet.\nreturn {\n' + cards.map(c => {
    const parts = [
      `name = ${quote(c.name)}`,
      `category = ${quote(c.category)}`,
      `rarity = ${quote(c.rarity)}`,
    ];
    if (c.automationKey) parts.push(`automationKey = ${quote(c.automationKey)}`);
    parts.push(`value = ${typeof c.value === 'number' ? c.value : quote(c.value)}`);
    parts.push(`requiresPause = ${c.requiresPause}`);
    parts.push(`dashboardPrompt = ${c.dashboardPrompt}`);
    if (c.condition) parts.push(`condition = ${renderCondition(c.condition)}`);
    if (c.automation) parts.push(`automation = ${quote(JSON.stringify(c.automation))}`);
    parts.push(`rollTypes = { ${Object.entries(c.rollTypes).map(([k,v])=>`${k} = ${v}`).join(', ')} }`);
    return `  [${c.index}] = { ${parts.join(', ')} },`;
  }).join('\n') + '\n}\n';
}
async function fetchCards(snapshot) {
  return parseCards(rowsOf(snapshot || await loadSnapshot(), "COMPLICATIONS"));
}
async function main() {
  const input = process.argv.indexOf('--input');
  const cards = input >= 0 ? parseCards(JSON.parse(fs.readFileSync(process.argv[input+1], 'utf8'))) : await fetchCards();
  writeAtomic(path.resolve(__dirname, '../../lib/complications_catalog.ttslua'), render(cards));
  console.log(`Imported ${cards.length} completed Complications definitions.`);
}
module.exports = {parseCards, render, fetchCards, parseDuration, parseStyle, parseColor};
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode=1; });
