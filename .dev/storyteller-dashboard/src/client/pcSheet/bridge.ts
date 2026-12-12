import { executeLua, luaJsonArg } from "../ttsBridge.js";
import { asList } from "./sheetData.js";
import { parseRelationshipRows } from "./relationships.js";
import type {
  ApplyCommand,
  DisplayBroadcast,
  DisplayPanelState,
  ManualCondition,
  PersonalCard,
  PersonalResonance,
  SeatColor,
  SeatSnapshot,
  SheetSnapshot,
  XpEntryRef
} from "./types.js";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const asNumber = (value: unknown, fallback = 0): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const asString = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

const asBool = (value: unknown): boolean => value === true;

const portraitOptions = (value: unknown): readonly { value: string; label: string }[] =>
  Array.isArray(value) ? value.flatMap(row =>
    isRecord(row) && typeof row.value === "string" && typeof row.label === "string"
      ? [{ value: row.value, label: row.label }] : []) : [];

const asRating = (value: unknown) => ({
  base: isRecord(value) ? asNumber(value.base) : 0,
  temp: isRecord(value) ? asNumber(value.temp) : 0,
  disabled: isRecord(value) ? asNumber(value.disabled) : 0
});

const asTracker = (value: unknown) => ({
  ...asRating(value),
  superficial: isRecord(value) ? asNumber(value.superficial) : 0,
  aggravated: isRecord(value) ? asNumber(value.aggravated) : 0,
  stains: isRecord(value) ? asNumber(value.stains) : 0
});

export const parseDisplayPanel = (value: unknown): DisplayPanelState | undefined => {
  if (!isRecord(value)) {
    return undefined;
  }
  return {
    visible: value.visible === true,
    ...(typeof value.title === "string" && value.title !== "" ? { title: value.title } : {}),
    ...(typeof value.body === "string" && value.body !== "" ? { body: value.body } : {})
  };
};

export const parseDisplayBroadcasts = (value: unknown): DisplayBroadcast[] => asList(value).flatMap((row) => {
  if (!isRecord(row) || typeof row.id !== "string" || row.id === "") {
    return [];
  }
  return [{
    id: row.id,
    ...(typeof row.title === "string" && row.title !== "" ? { title: row.title } : {}),
    ...(typeof row.body === "string" && row.body !== "" ? { body: row.body } : {})
  }];
});

export const parsePersonalResonance = (value: unknown): PersonalResonance | undefined => {
  if (!isRecord(value) || typeof value.temperament !== "string" || typeof value.resonanceType !== "string") {
    return undefined;
  }
  return {
    temperament: value.temperament,
    resonanceType: value.resonanceType,
    ...(typeof value.dyscrasiaTitle === "string" ? { dyscrasiaTitle: value.dyscrasiaTitle } : {}),
    ...(typeof value.dyscrasiaDescription === "string" ? { dyscrasiaDescription: value.dyscrasiaDescription } : {}),
    ...(value.suppressed === true ? { suppressed: true } : {})
  };
};

export const parsePersonalCards = (value: unknown): PersonalCard[] => asList(value).flatMap((row) => {
  if (!isRecord(row) || typeof row.id !== "string") {
    return [];
  }
  return [{
    id: row.id,
    title: asString(row.title),
    ...(asString(row.subtitle) !== "" ? { subtitle: asString(row.subtitle) } : {}),
    displayType: asString(row.displayType),
    ...(asString(row.textColor) !== "" ? { textColor: asString(row.textColor) } : {}),
    displayOnSheet: row.displayOnSheet !== false,
    removalTrigger: asString(row.removalTrigger),
    triggerLabel: asString(row.triggerLabel),
    ...(asString(row.duration) !== "" ? { duration: asString(row.duration) } : {}),
    ...(asString(row.mechanic) !== "" || asString(row.condition) !== ""
      ? { mechanic: asString(row.mechanic) !== "" ? asString(row.mechanic) : asString(row.condition) }
      : {})
  }];
});

const parseManualConditions = (value: unknown): ManualCondition[] => asList(value).flatMap((row) => {
  if (!isRecord(row) || typeof row.id !== "string") {
    return [];
  }
  return [{ id: row.id, displayName: asString(row.displayName, row.id) }];
});

const parseSeat = (value: unknown): SeatSnapshot | null => {
  if (!isRecord(value) || typeof value.color !== "string") {
    return null;
  }
  const color = value.color as SeatColor;
  const attributes: SeatSnapshot["attributes"] = {};
  const skills: SeatSnapshot["skills"] = {};
  if (isRecord(value.attributes)) {
    for (const [key, row] of Object.entries(value.attributes)) {
      attributes[key] = asRating(row);
    }
  }
  if (isRecord(value.skills)) {
    for (const [key, row] of Object.entries(value.skills)) {
      skills[key] = asRating(row);
    }
  }
  const specialties = Array.isArray(value.specialties)
    ? value.specialties.flatMap((row) => {
      if (!isRecord(row)) {
        return [];
      }
      return [{
        skill: asString(row.skill),
        type: asString(row.type, "standard"),
        name: asString(row.name),
        decade: typeof row.decade === "number" ? row.decade : undefined
      }];
    })
    : [];
  const resolved: Record<string, number> = {};
  if (isRecord(value.resolvedStatChanges)) {
    for (const [key, delta] of Object.entries(value.resolvedStatChanges)) {
      if (typeof delta === "number" && delta !== 0) {
        resolved[key] = delta;
      }
    }
  }
  const statDisabled: Record<string, number> = {};
  if (isRecord(value.statDisabled)) {
    for (const [key, count] of Object.entries(value.statDisabled)) {
      if (typeof count === "number" && count > 0) {
        statDisabled[key] = count;
      }
    }
  }
  const advantageChanges = Array.isArray(value.advantageChanges)
    ? value.advantageChanges.flatMap((row) => {
      const modifier = isRecord(row) && (row.modifier === "half" || row.modifier === "zero")
        ? row.modifier
        : isRecord(row) && typeof row.modifier === "number" && row.modifier !== 0 ? row.modifier : undefined;
      if (!isRecord(row) || modifier === undefined) {
        return [];
      }
      return [{
        trait: asString(row.trait).trim().toLowerCase(),
        focus: asString(row.focus).trim().toLowerCase(),
        modifier
      }];
    })
    : [];
  const badges: Record<string, number> = {};
  if (isRecord(value.badges)) {
    for (const [key, delta] of Object.entries(value.badges)) {
      if (typeof delta === "number" && delta !== 0) {
        badges[key] = delta;
      }
    }
  }
  // Lua encodes an empty table as [], so only object entries count.
  const projectStakes: Record<string, number> = {};
  if (isRecord(value.projectStakes) && !Array.isArray(value.projectStakes)) {
    for (const [key, qty] of Object.entries(value.projectStakes)) {
      if (typeof qty === "number" && qty > 0) {
        projectStakes[key] = qty;
      }
    }
  }
  // The Experience Log lives under playerData.xp (banked XP comes from bankedXpFromLog).
  const playerData: Record<string, unknown> = isRecord(value.playerData) ? { ...value.playerData } : {};
  const last = isRecord(value.lastXpEntry) ? value.lastXpEntry : null;
  const lastXpEntry: XpEntryRef | undefined = last && (last.kind === "gain" || last.kind === "spend")
    ? { kind: last.kind, amount: asNumber(last.amount), description: asString(last.description) }
    : undefined;
  const compulsion = isRecord(value.compulsion) && typeof value.compulsion.type === "string" && typeof value.compulsion.n === "number"
    ? { type: value.compulsion.type, n: value.compulsion.n }
    : undefined;
  const hunt = isRecord(value.huntResonance) ? value.huntResonance : null;
  const huntResonance: SeatSnapshot["huntResonance"] = hunt && typeof hunt.intensity === "string"
    ? {
      intensity: hunt.intensity,
      margin: asNumber(hunt.margin),
      ...(typeof hunt.flavor === "string" ? { flavor: hunt.flavor } : {}),
      ...(hunt.at !== undefined ? { at: hunt.at } : {})
    }
    : undefined;
  const displayPanel = parseDisplayPanel(value.displayPanel);
  const displayBroadcasts = parseDisplayBroadcasts(value.displayBroadcasts);
  const personalResonance = parsePersonalResonance(value.personalResonance);
  return {
    color,
    playerId: asString(value.playerId) || undefined,
    charKey: asString(value.charKey),
    charName: asString(value.charName),
    playerName: asString(value.playerName),
    clan: asString(value.clan),
    bloodline: asString(value.bloodline),
    titles: Array.isArray(value.titles)
      ? value.titles.filter((row): row is string => typeof row === "string" && row !== "")
      : [],
    generation: asString(value.generation),
    birthPlace: asString(value.birthPlace),
    birthYear: asNumber(value.birthYear),
    embracePlace: asString(value.embracePlace),
    embraceYear: asNumber(value.embraceYear),
    convictions: Array.isArray(value.convictions)
      ? value.convictions.filter((row): row is string => typeof row === "string" && row !== "")
      : [],
    desire: asString(value.desire),
    ambition: asString(value.ambition),
    absentFromSession: asBool(value.absentFromSession),
    connected: asBool(value.connected),
    deferAutoSeat: asBool(value.deferAutoSeat),
    deferConnect: asBool(value.deferConnect),
    ...(huntResonance ? { huntResonance } : {}),
    ...(displayPanel ? { displayPanel } : {}),
    ...(displayBroadcasts.length > 0 ? { displayBroadcasts } : {}),
    ...(compulsion ? { compulsion } : {}),
    ...(personalResonance ? { personalResonance } : {}),
    personalCards: parsePersonalCards(value.personalCards),
    attributes,
    skills,
    specialties,
    health: asTracker(value.health),
    willpower: asTracker(value.willpower),
    humanity: asTracker(value.humanity),
    bloodPotency: asRating(value.bloodPotency),
    playerData,
    ...(lastXpEntry ? { lastXpEntry } : {}),
    hunger: asNumber(value.hunger),
    hungerMax: asNumber(value.hungerMax, 5),
    resolvedStatChanges: resolved,
    statDisabled,
    advantageChanges,
    badges,
    bloodSurge: asNumber(value.bloodSurge),
    mending: asNumber(value.mending),
    discBonus: asNumber(value.discBonus),
    discReroll: asNumber(value.discReroll),
    baneSeverity: asNumber(value.baneSeverity),
    healthMax: asNumber(value.healthMax, asTracker(value.health).base),
    willpowerMax: asNumber(value.willpowerMax, asTracker(value.willpower).base),
    humanityMax: asNumber(value.humanityMax, asTracker(value.humanity).base),
    torpor: asBool(value.torpor),
    hudFrenzy: asBool(value.hudFrenzy),
    hudBlindfold: asBool(value.hudBlindfold),
    hungerSensitivity: asBool(value.hungerSensitivity),
    projectStakes,
    portraitOptions: portraitOptions(value.portraitOptions),
    relationships: parseRelationshipRows(value.relationships)
  };
};

export const parseSheetSnapshot = (parsed: unknown): SheetSnapshot => {
  if (!isRecord(parsed)) {
    throw new Error("Sheet snapshot was not an object.");
  }
  if (parsed.ok === false) {
    return { ok: false, error: asString(parsed.error, "Apply failed"), seats: [], ...(parsed.loading === true ? { loading: true } : {}) };
  }
  const seats = Array.isArray(parsed.seats)
    ? parsed.seats.map(parseSeat).filter((seat): seat is SeatSnapshot => seat !== null)
    : [];
  return { ok: true, seats, sessionNum: Math.floor(asNumber(parsed.sessionNum, 1)),
    manualConditions: parseManualConditions(parsed.manualConditions),
    ...(isRecord(parsed.coterieData) ? { coterieData: parsed.coterieData } : {}),
    ...(isRecord(parsed.chronicleTenets) ? { chronicleTenets: parsed.chronicleTenets as SheetSnapshot["chronicleTenets"] } : {}),
    courtPortraits: portraitOptions(parsed.courtPortraits) };
};

export const parseSnapshotJson = (raw: string): SheetSnapshot => parseSheetSnapshot(JSON.parse(raw));

export const extractSnapshotJson = (result: { returnValue?: unknown; prints: readonly string[]; error?: string }): string => {
  if (typeof result.returnValue === "string" && result.returnValue.trim().startsWith("{")) {
    return result.returnValue;
  }
  if (isRecord(result.returnValue) && result.returnValue.ok !== undefined) {
    return JSON.stringify(result.returnValue);
  }
  const printed = [...result.prints].reverse().find((line) => {
    const trimmed = line.trim();
    const start = trimmed.indexOf("{");
    if (start < 0) {
      return false;
    }
    const body = trimmed.slice(start);
    return body.startsWith("{") && (body.includes('"ok"') || body.includes('"seats"'));
  });
  if (printed) {
    const start = printed.indexOf("{");
    return start >= 0 ? printed.slice(start) : printed;
  }
  if (result.error) {
    throw new Error(result.error);
  }
  throw new Error("TTS did not return a sheet snapshot. Save & Play so the live PCs bridge is loaded.");
};

const SNAPSHOT_SCRIPT = [
  "local json = GlobalDashboardPcSheetSnapshot()",
  "return json"
].join("\n");

export const fetchSheetSnapshot = async (): Promise<SheetSnapshot> => {
  const result = await executeLua(SNAPSHOT_SCRIPT);
  if (result.timedOut) {
    throw new Error("TTS did not answer. Keep External Editor on; with Cursor open the Dashboard uses the TTS Tools gateway.");
  }
  return parseSnapshotJson(extractSnapshotJson(result));
};

export const applySheetCommands = async (commands: readonly ApplyCommand[]): Promise<SheetSnapshot> => {
  if (commands.length === 0) {
    throw new Error("No sheet commands to apply.");
  }
  const payload = commands.length === 1 ? commands[0] : commands;
  // Return-only (no print): large sheet JSON through print floods the External Editor and can
  // look like the apply payload is being resent while the PCs tab keeps polling.
  const script = [
    `local json = GlobalDashboardPcSheetApply(${luaJsonArg(payload)})`,
    "return json"
  ].join("\n");
  const result = await executeLua(script);
  if (result.timedOut) {
    throw new Error("TTS did not answer. Keep External Editor on; with Cursor open the Dashboard uses the TTS Tools gateway.");
  }
  return parseSnapshotJson(extractSnapshotJson(result));
};

export const applySheetCommand = async (command: ApplyCommand): Promise<SheetSnapshot> =>
  applySheetCommands([command]);

export const fetchLiveSnapshot = async (): Promise<{ snapshot: SheetSnapshot; live: boolean; message: string; loading?: boolean }> => {
  try {
    const snapshot = await fetchSheetSnapshot();
    if (!snapshot.ok) {
      return {
        snapshot: { ok: false, error: snapshot.error, seats: [] },
        live: false,
        message: snapshot.error ?? "Tabletop Simulator returned an empty sheet snapshot.",
        ...(snapshot.loading ? { loading: true } : {})
      };
    }
    return { snapshot, live: true, message: "Live from Tabletop Simulator." };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Could not read live sheet state.";
    return { snapshot: { ok: false, error: message, seats: [] }, live: false, message };
  }
};
