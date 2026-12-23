import type { NpcConditionView } from "../shared/npcConditions";
import { useSyncExternalStore } from "react";
import type { NpcTier } from "../shared/npcStats.js";
import { executeLua } from "./ttsBridge.js";
import { extractSnapshotJson } from "./pcSheet/bridge.js";
import { subscribeTtsEvents, type TtsPushEvent } from "./ttsEvents.js";

/**
 * Live world state pushed by TTS (`dashboard/world_snapshot.ttslua`): one whole slice per topic.
 * Field meanings and when each topic fires: `.dev/Storyteller Dashboard Docs/Listening to TTS.md`.
 */

export const WORLD_TOPICS = ["phase", "scene", "clock", "soundscape", "seats", "rolls"] as const;
export type WorldTopic = (typeof WORLD_TOPICS)[number];

export type PhaseSlice = {
  readonly phase?: string;
  readonly subPhase?: string;
  readonly sessionNum?: number;
  readonly sessionName: string;
  readonly sessionStartDowntime: boolean;
  /** This Intermission was reached by leaving End. A fresh session-start save is not. */
  readonly closingIntermission?: boolean;
  /** False until the host finishes the three onboarding steps. Missing means not finished. */
  readonly onboardingComplete?: boolean;
  readonly memoriamActive: boolean;
  /** Skybox key of the open Memoriam period. Absent for Just Smoke and whenever Memoriam is not active. */
  readonly memoriamSkyboxKey?: string;
};

export type SceneSlice = {
  readonly liveKey?: string;
  readonly liveTitle?: string;
  readonly liveLinked: boolean;
  /** Scene that just left the table; the dashboard still needs to save it. */
  readonly departedKey?: string;
  /** During a Memoriam: the scene leaving it returns to (none: it goes to Downtime). */
  readonly memoriamReturnTitle?: string;
  /** The live library row's own location; differs from the live one after an unlinked override. */
  readonly library?: { readonly districtKey?: string; readonly siteKey?: string };
  /** Scene mechanic ids. TTS encodes an empty list as `{}`, so read through `sceneConditions`. A push from before the rename may still say `conditions`. */
  readonly mechanics?: readonly string[];
  readonly conditions?: readonly string[];
  /** Storyteller weather held over the schedule until `untilDatetime` (the next dawn). */
  readonly weatherOverride?: {
    readonly rain: string;
    readonly wind: string;
    readonly thunder: boolean;
    readonly untilDatetime?: ClockDatetime;
  };
  readonly districtKey?: string;
  readonly siteKey?: string;
  readonly tableKey?: string;
  readonly placementMode?: string;
  readonly lightingPresetKey?: string;
  readonly skyboxOverride?: string;
  readonly topFog: boolean;
  readonly weather: {
    readonly weather?: string;
    readonly rain?: string;
    readonly wind?: string;
    readonly thunder: boolean;
    readonly indoors: boolean;
  };
  /** Player-safe last-active map pins for the public Player Map relay (site keys already public). */
  readonly mapPins?: {
    readonly live: boolean;
    readonly pins: ReadonlyArray<{
      readonly seat?: string;
      readonly charKey?: string;
      readonly siteKey?: string;
      readonly visible: boolean;
    }>;
  };
};

export type ClockDatetime = {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
};

/**
 * Clock anchor: the datetimes TTS held at `at` (epoch ms). While `running`, the active clock
 * advances `speed` narrative minutes per real minute; use `clockNow` rather than reading
 * `scene` / `downtime` directly.
 */
export type ClockAnchor = {
  readonly activeClock: "scene" | "downtime";
  readonly running: boolean;
  readonly speed: number;
  readonly catchUpToPresentDay: boolean;
  readonly isPresentDay: boolean;
  readonly scene?: ClockDatetime;
  readonly downtime?: ClockDatetime;
  readonly presentDay?: ClockDatetime;
  /** Tonight's dusk and dawn for the running clock (before sunrise: last night's). */
  readonly dusk?: ClockDatetime;
  readonly dawn?: ClockDatetime;
  /** Chronicle-scheduled temperature for the running clock's hour. */
  readonly temperatureC?: number;
  readonly at: number;
};

export type SoundLane = {
  readonly id: string;
  readonly volume: number;
  readonly naturalVolume: number;
  readonly ducked: boolean;
  readonly active: boolean;
};

export type SoundscapeSlice = {
  readonly musicMode?: string;
  readonly musicMood?: string;
  readonly musicEnabled: boolean;
  readonly musicSuppressed: boolean;
  readonly locationMusic?: string;
  /** Catalog key of the background clip now selected. */
  readonly backgroundTrackKey?: string;
  readonly location?: string;
  readonly rain?: string;
  readonly wind?: string;
  /** Storyteller scale (0–1) on each thunder hit. */
  readonly thunderVolume?: number;
  /** Saved clip levels (0–1), keyed by catalog effect name. Absent means the catalog level. */
  readonly trackVolumes?: Readonly<Record<string, number>>;
  readonly siteSilent: boolean;
  readonly featuredKey?: string;
  readonly featuredActive: boolean;
  readonly sessionIntroKey?: string;
  readonly sessionIntroActive: boolean;
  readonly lanes: readonly SoundLane[];
};

export type SeatRow = {
  readonly seat: string;
  readonly kind: "pc" | "npc";
  readonly tableSlot?: number;
  /** Narrative presence: false = seated but out of the scene (seat dark). */
  readonly isPresent: boolean;
  readonly playerId?: string;
  readonly charKey?: string;
  /** PC only: disconnected at a blindfold checkpoint (connection state, not narrative absence). */
  readonly absentFromSession?: boolean;
  readonly playingNpcKey?: string;
  /** PC only: the player's signal fire is lit (they want the Storyteller's attention). */
  readonly signal?: boolean;
  /** PC only: the Storyteller has acknowledged the raised flame; the next click puts it out. */
  readonly signalSeen?: boolean;
  /** PC only: latest private note the Storyteller has not held away. */
  readonly stPending?: { readonly id: string; readonly text: string; readonly at?: number };
  /** PC only: every private note from this player, newest first. */
  readonly stMessages?: readonly { readonly id: string; readonly text: string; readonly at?: number; readonly dismissed?: boolean }[];
  readonly characterKey?: string;
  readonly slotEmpty?: boolean;
};

export type StageNpc = {
  readonly characterKey: string;
  readonly u?: number;
  readonly v?: number;
  readonly lightMode?: string;
};

/** A generic NPC spawned into the scene; `characterKey` is its generic catalog key. */
/** `keptId`: kept as a character (`kept:<id>` in the NPC stats file), rolling from its own block. */
export type GenericNpc = { readonly characterKey: string; readonly name: string; readonly tier?: NpcTier; readonly keptId?: string };

/** A PC (`characterKey` = their charKey) or NPC in a Scatter group, by hole `slot`. */
export type ScatterMember = { readonly characterKey: string; readonly slot?: number };

export type ScatterGroup = {
  readonly group: number;
  readonly pcs: readonly ScatterMember[];
  readonly npcs: readonly ScatterMember[];
  /** Short ST-authored title/summary for the in-game Scatter HUD strip. */
  readonly summary?: string;
};

/** An NPC's damage and Hunger/Rage tonight (generic instances: this scene), from `core/npc_trackers.ttslua`. */
export type NpcTrackerRecord = {
  readonly healthSup: number;
  readonly healthAgg: number;
  readonly wpSup: number;
  readonly wpAgg: number;
  readonly hunger: number;
  readonly rage: number;
  readonly stains?: number;
  readonly compulsion?: boolean;
  readonly corruptAmbition?: boolean;
  readonly desirePending?: boolean;
};

export type SeatsSlice = {
  readonly seats: readonly SeatRow[];
  readonly stage: readonly StageNpc[];
  readonly generics: readonly GenericNpc[];
  /** NPC packages parked offstage by the explicit scene preload action. */
  readonly preloaded?: readonly string[];
  /** Trackers of the scene's NPCs by characterKey (live pushes only; drafts have none). */
  readonly trackers?: Readonly<Record<string, NpcTrackerRecord>>;
  readonly npcConditions?: Readonly<Record<string, NpcConditionView>>;
  /** Scatter groups 1–6 (`sessionScene.scatterPlacements`); present outside Scatter too. */
  readonly scatter: readonly ScatterGroup[];
  readonly spotlightOrder: readonly string[];
  readonly spotlightFrontIndex?: number;
  /** Sheet conditions, every seat, that are waiting for the Storyteller to remove them. */
  readonly personalDue?: readonly PersonalDue[];
};

export type PersonalDue = {
  readonly color: string;
  readonly name: string;
  readonly id: string;
  readonly title: string;
  readonly trigger: string;
  readonly pending: string;
  readonly hunger?: number;
  /** Resonance and its dyscrasia always end on a change of blood, so the ending cannot be edited. */
  readonly fixedEnding?: boolean;
};

export const POOL_KINDS = ["normal", "hunger", "rouse", "oblivRouse", "bloodSurgeRouse", "werewolf", "rage"] as const;
export type PoolKind = (typeof POOL_KINDS)[number];

/** Dice in a roll's pool by kind; kinds with no dice are absent. */
export type RollPool = Partial<Record<PoolKind, number>>;

/** One die of a rolled pool, in the roll's face order (`npcReroll` picks by this 1-based index). */
export type RollDie = { readonly value?: number; readonly kind: string };

export type RollResult = {
  readonly resultClass?: string;
  readonly successes?: number;
  readonly margin?: number;
  /** The roll panel's result line ("WIN +2"). */
  readonly text: string;
};

/** A PC's live roll, or (`done`) their last finished one, already broadcast, that the Storyteller may broadcast again. */
export type PcRoll = {
  readonly canStartComplications?: boolean;
  readonly color: string;
  readonly name: string;
  readonly rollId?: string;
  readonly rollType?: string;
  /** `setup` / `preRoll` / `rolling` / `postRoll` / `resolved`. */
  readonly phase?: string;
  readonly initiator?: string;
  readonly label?: string;
  /** Step-specific consequence of an active condition, when the Storyteller needs to act on it now. */
  readonly advice?: string;
  readonly pool: RollPool;
  readonly difficulty?: number;
  /** Effective roll conditions, comma-separated. */
  readonly conditions: string;
  readonly result?: RollResult;
  /** `oblivHungerStain` / `brutalFailViolence` while the player must choose. */
  readonly pending?: string;
  /** A Willpower reroll is under way (the roll is back in `rolling` for the picked dice). */
  readonly wpReroll: boolean;
  readonly done: boolean;
  readonly canModifyPool: boolean;
  readonly dice: readonly RollDie[];
};

/** What the live Storyteller roll allows (the in-game panel's button rules). */
export type StRollActions = {
  readonly roll: boolean;
  /** Roll and Take Half wait for a declared difficulty (0 is "none"). */
  readonly rollEnabled: boolean;
  readonly half: boolean;
  readonly halfEnabled: boolean;
  readonly wp: boolean;
  readonly recalc: boolean;
  readonly reroll: boolean;
  readonly confirm: boolean;
  readonly oblivChoice: boolean;
  readonly brutalChoice: boolean;
};

/** A Storyteller dice drawer; a confirmed one carries its finished roll (from the roll history) until it is cleared. */
export type StRollSlot = {
  readonly index: number;
  readonly rollId?: string;
  readonly label?: string;
  readonly rollType?: string;
  readonly phase?: string;
  readonly live: boolean;
  readonly canBroadcast: boolean;
  /** Confirmed with the result held back from the table. */
  readonly pendingBroadcast: boolean;
  readonly result?: RollResult;
  readonly difficulty?: number;
  readonly pool: RollPool;
  readonly dice: readonly RollDie[];
};

export type StLiveRoll = {
  readonly difficultyRule?: string;
  readonly conditions?: string;
  readonly rollId?: string;
  readonly rollType?: string;
  readonly label?: string;
  readonly npcCharacterKey?: string;
  readonly slot?: number;
  readonly phase?: string;
  /** The in-game panel's instruction line for this phase. */
  readonly hint: string;
  readonly wpReroll: boolean;
  readonly pool: RollPool;
  readonly difficulty?: number;
  readonly result?: RollResult;
  readonly dice: readonly RollDie[];
  readonly actions: StRollActions;
  readonly secret: boolean;
  readonly quiet: boolean;
  /** Blood Surge is on: its dice and rouse die are in the pool. */
  readonly bloodSurge: boolean;
};

export type RollsSlice = {
  readonly pcs: readonly PcRoll[];
  readonly storyteller: { readonly canInitiate: boolean; readonly slots: readonly StRollSlot[]; readonly live?: StLiveRoll };
  /** NPC keys flagged Werewolf in the NPC data: every roll they start is a Werewolf roll. */
  readonly werewolves: readonly string[];
  /** PC seats with an Oblivion-Rouse dice bag. */
  readonly oblivionSeats: readonly string[];
};

export type WorldState = {
  readonly phase?: PhaseSlice;
  readonly scene?: SceneSlice;
  readonly clock?: ClockAnchor;
  readonly soundscape?: SoundscapeSlice;
  readonly seats?: SeatsSlice;
  readonly rolls?: RollsSlice;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Lua encodes an empty table as `{}`, so list fields may arrive as objects. */
const asList = <T>(value: unknown): readonly T[] => (Array.isArray(value) ? (value as T[]) : []);

const isWorldTopic = (topic: string): topic is WorldTopic => (WORLD_TOPICS as readonly string[]).includes(topic);

/** A clock TTS does not hold arrives as an empty table, which Lua encodes as `[]`. */
const asDatetime = (value: unknown): ClockDatetime | undefined =>
  isRecord(value) && typeof value.year === "number" ? (value as ClockDatetime) : undefined;

const normalizeNpcConditions = (value: unknown): Readonly<Record<string, NpcConditionView>> =>
  Object.fromEntries(Object.entries(isRecord(value) ? value : {}).flatMap(([key, raw]) => {
    if (!isRecord(raw)) return [];
    return [[key, {
      ...raw,
      conditions: asList<NpcConditionView["conditions"][number]>(raw.conditions),
      manual: asList<NpcConditionView["manual"][number]>(raw.manual),
      statChanges: isRecord(raw.statChanges) ? raw.statChanges : {},
      rollFeatures: isRecord(raw.rollFeatures) ? raw.rollFeatures : {}
    } as NpcConditionView]];
  }));

const asPool = (value: unknown): RollPool => {
  const pool: Partial<Record<PoolKind, number>> = {};
  if (isRecord(value)) {
    for (const kind of POOL_KINDS) {
      const count = value[kind];
      if (typeof count === "number" && count > 0) {
        pool[kind] = count;
      }
    }
  }
  return pool;
};

const normalizeRolls = (data: Record<string, unknown>): RollsSlice => {
  const st = isRecord(data.storyteller) ? data.storyteller : {};
  const live = isRecord(st.live) ? st.live : undefined;
  return {
    pcs: asList<Record<string, unknown>>(data.pcs).map((row) => ({
      ...(row as Omit<PcRoll, "pool" | "dice" | "conditions">),
      pool: asPool(row.pool),
      dice: asList<RollDie>(row.dice),
      conditions: typeof row.conditions === "string" ? row.conditions : "",
      wpReroll: row.wpReroll === true,
      done: row.done === true,
      canModifyPool: row.canModifyPool === true
    })),
    storyteller: {
      canInitiate: st.canInitiate === true,
      slots: asList<Record<string, unknown>>(st.slots).map((row) => ({
        ...(row as Omit<StRollSlot, "pool" | "dice">),
        pool: asPool(row.pool),
        dice: asList<RollDie>(row.dice)
      })),
      ...(live
        ? {
          live: {
            ...(live as Omit<StLiveRoll, "pool" | "dice" | "secret" | "quiet" | "wpReroll" | "bloodSurge">),
            pool: asPool(live.pool),
            dice: asList<RollDie>(live.dice),
            wpReroll: live.wpReroll === true,
            secret: live.secret === true,
            quiet: live.quiet === true,
            bloodSurge: live.bloodSurge === true
          }
        }
        : {})
    },
    werewolves: asList<string>(data.werewolves),
    oblivionSeats: asList<string>(data.oblivionSeats)
  };
};

const normalizeSlice = (topic: WorldTopic, data: Record<string, unknown>, at: number): WorldState[WorldTopic] => {
  switch (topic) {
    case "rolls":
      return normalizeRolls(data);
    case "clock":
      return {
        ...(data as Omit<ClockAnchor, "at">),
        scene: asDatetime(data.scene),
        downtime: asDatetime(data.downtime),
        presentDay: asDatetime(data.presentDay),
        dusk: asDatetime(data.dusk),
        dawn: asDatetime(data.dawn),
        temperatureC: typeof data.temperatureC === "number" ? data.temperatureC : undefined,
        at
      };
    case "soundscape": {
      const trackVolumes: Record<string, number> = {};
      if (isRecord(data.trackVolumes)) {
        for (const [key, volume] of Object.entries(data.trackVolumes)) {
          if (typeof volume === "number" && Number.isFinite(volume)) {
            trackVolumes[key] = volume;
          }
        }
      }
      const thunderVolume = typeof data.thunderVolume === "number" && Number.isFinite(data.thunderVolume) ? data.thunderVolume : undefined;
      return {
        ...(data as Omit<SoundscapeSlice, "lanes" | "trackVolumes" | "thunderVolume">),
        lanes: asList<SoundLane>(data.lanes),
        trackVolumes,
        ...(thunderVolume === undefined ? {} : { thunderVolume })
      };
    }
    case "seats":
      return {
        ...(data as Omit<SeatsSlice, "seats" | "stage" | "generics" | "preloaded" | "trackers" | "scatter" | "spotlightOrder" | "personalDue">),
        seats: asList<SeatRow>(data.seats),
        personalDue: asList<PersonalDue>(data.personalDue),
        stage: asList<StageNpc>(data.stage),
        generics: asList<GenericNpc>(data.generics),
        preloaded: asList<string>(data.preloaded),
        trackers:
          data.trackers !== null && typeof data.trackers === "object" && !Array.isArray(data.trackers)
            ? (data.trackers as Record<string, NpcTrackerRecord>)
            : {},
        npcConditions: normalizeNpcConditions(data.npcConditions),
        scatter: asList<Record<string, unknown>>(data.scatter).map((group) => {
          const summary = typeof group.summary === "string" ? group.summary.trim() : "";
          return {
            group: Number(group.group),
            pcs: asList<ScatterMember>(group.pcs),
            npcs: asList<ScatterMember>(group.npcs),
            ...(summary !== "" ? { summary } : {})
          };
        }),
        spotlightOrder: asList<string>(data.spotlightOrder)
      };
    default:
      return data as WorldState[WorldTopic];
  }
};

/**
 * Pure reducer: a world topic replaces its slice, `reload` (TTS loaded a game) clears everything,
 * other topics leave the state untouched.
 */
export const applyWorldEvent = (state: WorldState, event: TtsPushEvent, nowMs: number = Date.now()): WorldState => {
  if (event.topic === "reload") {
    return {};
  }
  if (!isWorldTopic(event.topic) || !isRecord(event.data)) {
    return state;
  }
  return { ...state, [event.topic]: normalizeSlice(event.topic, event.data, event.at ?? nowMs) };
};

/**
 * Pure merge of a `GlobalDashboardWorldSnapshot` result. Fills only slices the store does not
 * hold yet: a pushed slice is always the latest TTS state, while a snapshot may have been built
 * before a push that arrived during the round trip.
 */
export const mergeWorldSnapshot = (state: WorldState, snapshot: unknown, receivedAtMs: number): WorldState => {
  if (!isRecord(snapshot)) {
    return state;
  }
  let next = state;
  for (const topic of WORLD_TOPICS) {
    const data = snapshot[topic];
    if (next[topic] === undefined && isRecord(data)) {
      next = { ...next, [topic]: normalizeSlice(topic, data, receivedAtMs) };
    }
  }
  return next;
};

const toEpochMinutes = (dt: ClockDatetime): number => {
  const date = new Date(0);
  date.setUTCFullYear(dt.year, dt.month - 1, dt.day);
  date.setUTCHours(dt.hour, dt.minute, 0, 0);
  return Math.floor(date.getTime() / 60_000);
};

const fromEpochMinutes = (minutes: number): ClockDatetime => {
  const date = new Date(minutes * 60_000);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes()
  };
};

/**
 * The narrative time the active clock shows at `nowMs`, extrapolated from the anchor the same way
 * the TTS ticker advances (`speed` narrative minutes per real minute). During present-day catch-up
 * it stops at the present day. Undefined when TTS has no active clock.
 */
export const clockNow = (clock: ClockAnchor, nowMs: number): ClockDatetime | undefined => {
  const base = clock.activeClock === "downtime" ? clock.downtime : clock.scene;
  if (!base) {
    return undefined;
  }
  if (!clock.running || clock.speed <= 0 || nowMs <= clock.at) {
    return base;
  }
  const elapsed = Math.floor((clock.speed * (nowMs - clock.at)) / 60_000);
  let minutes = toEpochMinutes(base) + elapsed;
  if (clock.catchUpToPresentDay && clock.presentDay) {
    minutes = Math.min(minutes, toEpochMinutes(clock.presentDay));
  }
  return fromEpochMinutes(minutes);
};

const SNAPSHOT_SCRIPT = ["local json = GlobalDashboardWorldSnapshot()", "return json"].join("\n");

/**
 * One-shot execute-lua read of every world slice, for a tab that opens before any push for that
 * slice is cached (server restarted mid-session). Throws when TTS does not answer.
 */
export const loadWorldSnapshot = async (): Promise<Record<string, unknown>> => {
  const result = await executeLua(SNAPSHOT_SCRIPT);
  if (result.timedOut) {
    throw new Error("TTS did not answer. Keep External Editor on; with Cursor open the Dashboard uses the TTS Tools gateway.");
  }
  const parsed: unknown = JSON.parse(extractSnapshotJson(result));
  if (!isRecord(parsed)) {
    throw new Error("TTS returned an unreadable world snapshot.");
  }
  if (parsed.ok !== true) {
    throw new Error(typeof parsed.error === "string" ? parsed.error : "TTS refused the world snapshot.");
  }
  return parsed;
};

let current: WorldState = {};
const listeners = new Set<() => void>();
let unsubscribeEvents: (() => void) | undefined;

const setState = (next: WorldState): void => {
  if (next === current) {
    return;
  }
  current = next;
  for (const listener of listeners) {
    listener();
  }
};

/** Persist the live world store (or a fresh snapshot payload) for offline reopen. */
export const persistWorldToDisk = async (snapshot?: Record<string, unknown>): Promise<void> => {
  const { persistWorldSnapshot } = await import("./ttsOffline/api.js");
  await persistWorldSnapshot(snapshot ?? current);
};

/** Fill the world store from the last durable snapshot when TTS is unavailable. */
export const hydrateWorldFromDisk = async (): Promise<boolean> => {
  const { fetchTtsSnapshots } = await import("./ttsOffline/api.js");
  const { setUsingSnapshot } = await import("./ttsOffline/store.js");
  const bundle = await fetchTtsSnapshots();
  if (!isRecord(bundle.world)) {
    setUsingSnapshot(false, bundle.meta);
    return false;
  }
  setState(mergeWorldSnapshot({}, bundle.world, Date.now()));
  setUsingSnapshot(true, bundle.meta);
  return true;
};

const subscribeStore = (listener: () => void): (() => void) => {
  listeners.add(listener);
  unsubscribeEvents ??= subscribeTtsEvents((event) => {
    const previousSession = current.phase?.sessionNum;
    setState(applyWorldEvent(current, event));
    if (current.phase?.sessionNum !== undefined && current.phase.sessionNum !== previousSession) {
      void persistWorldToDisk().catch((error: unknown) => console.warn("Could not save the new session number.", error));
    }
  });
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && unsubscribeEvents) {
      unsubscribeEvents();
      unsubscribeEvents = undefined;
      current = {};
    }
  };
};

/** Fill slices no push has delivered yet from a one-shot TTS snapshot. */
export const refreshWorldSnapshot = async (): Promise<void> => {
  const { setUsingSnapshot, setBridgeConnected } = await import("./ttsOffline/store.js");
  const { fetchBridgeStatus, isBridgeConnected } = await import("./ttsBridge.js");
  try {
    const status = await fetchBridgeStatus();
    setBridgeConnected(isBridgeConnected(status));
    if (!isBridgeConnected(status)) {
      const ok = await hydrateWorldFromDisk();
      if (!ok) {
        throw new Error(status.message || "TTS is not connected and no world snapshot is stored yet.");
      }
      return;
    }
    const snapshot = await loadWorldSnapshot();
    setState(mergeWorldSnapshot(current, snapshot, Date.now()));
    setUsingSnapshot(false);
    void persistWorldToDisk(snapshot).catch(() => undefined);
  } catch (error: unknown) {
    const ok = await hydrateWorldFromDisk();
    if (!ok) {
      throw error;
    }
  }
};

/**
 * Live world state for a component. The server replays its cached slices when the event stream
 * connects; call `refreshWorldSnapshot` when a slice the view needs is still missing.
 */
export const useWorldState = (): WorldState => useSyncExternalStore(subscribeStore, () => current, () => current);
