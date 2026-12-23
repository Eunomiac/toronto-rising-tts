import { isSeatColor, LIGHTING_PRESETS, playlistLabel, type LightingPreset, type SeatColor } from "../catalogVocab";
import type { SceneCatalogs } from "./catalogs";
import type { RainKey, SoundLane } from "./commands";
import type { ClockDatetime, GenericNpc, SeatRow, SeatsSlice, SceneSlice, SoundscapeSlice, StageNpc } from "../worldState";
import { clipVolume, playedVolume, playlistVolume, sliderPercent } from "./trackVolume";

/**
 * Pure adapters from the live world slices (`worldState.ts`) to what the Scenes tab panels draw.
 * Field meanings: `.dev/Storyteller Dashboard Docs/Listening to TTS.md`.
 */

export const toDate = (dt: ClockDatetime): Date => new Date(dt.year, dt.month - 1, dt.day, dt.hour, dt.minute);

export const fromDate = (date: Date): ClockDatetime =>
  ({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate(), hour: date.getHours(), minute: date.getMinutes() });

export type Precip = "none" | "lightRain" | "heavyRain" | "lightSnow" | "heavySnow";
export type Level = 0 | 1 | 2 | 3;
export type WeatherAxes = { readonly precip: Precip; readonly wind: Level; readonly thunder: boolean };

export const windLevel = (wind: string): Level => (/Max$/.test(wind) ? 3 : /Med$/.test(wind) ? 2 : /Low$/.test(wind) ? 1 : 0);

export const precipOf = (rain: string): Precip => (rain === "rainHeavy" ? "heavyRain" : rain === "rainLight" ? "lightRain" : "none");

/** TTS weather layers: rain `none | rainLight | rainHeavy`; wind `none | wind[Winter]Low | Med | Max`. TTS has no snow yet. */
export const weatherAxes = (weather: SceneSlice["weather"]): WeatherAxes =>
  ({ precip: precipOf(weather.rain ?? "none"), wind: windLevel(weather.wind ?? "none"), thunder: weather.thunder });

/** TTS rain layer for a precipitation choice; snow has no layer yet, so it falls back to the nearest rain. */
export const rainKey = (precip: Precip): RainKey =>
  precip === "heavyRain" || precip === "heavySnow" ? "rainHeavy" : precip === "lightRain" || precip === "lightSnow" ? "rainLight" : "none";

/** Scene condition ids (TTS sends an empty list as an object). */
export const sceneConditions = (scene: SceneSlice): readonly string[] =>
  (Array.isArray(scene.mechanics) ? scene.mechanics : Array.isArray(scene.conditions) ? scene.conditions : []);

/** An unlinked scene whose live location no longer matches its library row. */
export const locationOverridden = (scene: SceneSlice): boolean =>
  !scene.liveLinked &&
  scene.library !== undefined &&
  (scene.library.districtKey !== scene.districtKey || scene.library.siteKey !== scene.siteKey);

export const isScatter = (scene: SceneSlice): boolean => scene.placementMode === "scatter" || scene.tableKey === "Scatter";

export const lightingPreset = (scene: SceneSlice): LightingPreset | undefined =>
  LIGHTING_PRESETS.find((preset) => preset === scene.lightingPresetKey);

/** `C.SKYBOX_GENERIC_KEY`. */
export const GENERIC_SKY = "Generic";

export type SoundView = {
  readonly playlist: string;
  readonly musicPlaying: boolean;
  readonly featuredKey: string | undefined;
  readonly featuredPlaying: boolean;
  readonly ambient: string | undefined;
  /** Lane volumes as 0–100 slider values. */
  readonly levels: Readonly<Record<SoundLane, number>>;
  readonly playing: Readonly<Record<SoundLane, boolean>>;
};

const musicLabel = (sound: SoundscapeSlice): string => {
  if (!sound.musicEnabled) {
    return "Silent";
  }
  if (sound.musicMode === "locationMusic" && sound.locationMusic) {
    return playlistLabel(sound.locationMusic);
  }
  return playlistLabel(sound.musicMood ?? "main");
};

export const soundView = (sound: SoundscapeSlice): SoundView => {
  const lane = (id: string) => sound.lanes.find((entry) => entry.id === id);
  const laneLevel = (id: string): number => Math.round((lane(id)?.volume ?? 0) * 100);
  const playing = (id: string): boolean => lane(id)?.active === true;
  const saved = sound.trackVolumes;
  const musicKey = !sound.musicEnabled
    ? undefined
    : sound.musicMode === "locationMusic" && sound.locationMusic
      ? sound.locationMusic
      : sound.musicMood ?? "main";
  const ambientKey = sound.location && sound.location !== "none" && sound.location !== "silent" ? sound.location : undefined;
  const rainKey = sound.rain && sound.rain !== "none" ? sound.rain : undefined;
  const windKey = sound.wind && sound.wind !== "none" ? sound.wind : undefined;
  return {
    playlist: musicLabel(sound),
    musicPlaying: playing("music"),
    featuredKey: sound.featuredKey,
    featuredPlaying: sound.featuredActive,
    ambient: sound.location === "none" ? undefined : sound.location,
    levels: {
      music: musicKey ? playlistVolume(musicKey, saved, sound.backgroundTrackKey) ?? laneLevel("music") : 0,
      location: ambientKey ? clipVolume(ambientKey, saved) ?? laneLevel("location") : 0,
      featured: sound.featuredKey && sound.featuredKey !== "none" ? playedVolume(sound.featuredKey, saved) ?? laneLevel("featured") : laneLevel("featured"),
      rain: rainKey ? playedVolume(rainKey, saved) ?? laneLevel("rain") : laneLevel("rain"),
      wind: windKey ? playedVolume(windKey, saved) ?? laneLevel("wind") : laneLevel("wind"),
      thunder: typeof sound.thunderVolume === "number" ? sliderPercent(sound.thunderVolume) : laneLevel("thunder")
    },
    playing: { music: playing("music"), location: playing("location"), featured: playing("featured"), rain: playing("rain"), wind: playing("wind"), thunder: playing("thunder") }
  };
};

export type LiveSeat = {
  readonly slot: number;
  /** TTS seat key (player colour or NPC seat) for presence commands; absent on an unoccupied chair. */
  readonly seatKey?: string;
  readonly name?: string;
  readonly characterKey?: string;
  /** The PC's own key when the seat is showing someone they are playing. */
  readonly pcKey?: string;
  readonly kind: "pc" | "npc" | "empty" | "nochair";
  readonly state?: "absent" | "disconnected";
  readonly playedBy?: string;
  readonly color?: SeatColor;
  readonly signal?: boolean;
  readonly signalSeen?: boolean;
  readonly stPending?: SeatRow["stPending"];
  readonly stMessages?: SeatRow["stMessages"];
};

/** Control board seat row, left to right: chairs numbered from the centre outward. */
export const SEAT_ORDER = [9, 7, 5, 3, 1, 2, 4, 6, 8] as const;

/**
 * Whether a scene on this table is seated by TTS rather than by its own chair numbers (`FSL.tableUsesRandomSeating`):
 * on the Table B family each PC takes the chair drawn for the session at Intermission → Play and seated NPCs fill the
 * chairs after them. A scene with no table key keeps whatever table is down. Unknown catalogs count as yes.
 */
export const tableUsesRandomSeating = (tableKey: string, catalogs: SceneCatalogs | null): boolean => {
  if (tableKey === "" || !catalogs) {
    return true;
  }
  const key = tableKey === "Table B" ? "Table B0" : tableKey;
  return catalogs.tables.find((table) => table.key === key)?.randomSeating === true;
};

/**
 * One cell per chair position. A chair beyond the table's capacity is `nochair`; an unoccupied chair is
 * `empty`. Narrative absence (`isPresent == false`) and a disconnected PC (`absentFromSession`) stay distinct.
 */
export const liveSeats = (seats: SeatsSlice, tableKey: string | undefined, catalogs: SceneCatalogs | null): readonly LiveSeat[] => {
  const capacity = catalogs?.tables.find((table) => table.key === tableKey)?.slotCapacity ?? 9;
  const nameOf = (key: string | undefined): string | undefined =>
    key ? [...(catalogs?.pcs ?? []), ...(catalogs?.namedNpcs ?? [])].find((entry) => entry.characterKey === key)?.fullName ?? key : undefined;
  const occupant = (slot: number): SeatRow | undefined =>
    seats.seats.find((row) => row.tableSlot === slot && (row.kind === "pc" ? row.absentFromSession !== true : row.slotEmpty !== true));
  return SEAT_ORDER.map((slot): LiveSeat => {
    const row = occupant(slot);
    if (!row) {
      return { slot, kind: slot > capacity ? "nochair" : "empty" };
    }
    const state = row.isPresent ? undefined : "absent";
    if (row.kind === "npc") {
      return { slot, seatKey: row.seat, kind: "npc", characterKey: row.characterKey, name: nameOf(row.characterKey), ...(state ? { state } : {}) };
    }
    const color = isSeatColor(row.seat) ? row.seat : undefined;
    const pcName = nameOf(row.charKey);
    const playing = row.playingNpcKey;
    return {
      slot,
      seatKey: row.seat,
      kind: "pc",
      characterKey: playing ?? row.charKey,
      ...(playing && row.charKey ? { pcKey: row.charKey } : {}),
      name: playing ? nameOf(playing) : pcName,
      ...(playing && pcName ? { playedBy: pcName } : {}),
      ...(color ? { color } : {}),
      ...(state ? { state } : {}),
      ...(row.signal === true ? { signal: true } : {}),
      ...(row.signalSeen === true ? { signalSeen: true } : {}),
      ...(row.stPending ? { stPending: row.stPending } : {}),
      ...(row.stMessages && row.stMessages.length > 0 ? { stMessages: row.stMessages } : {})
    };
  });
};

/**
 * No scene is on the table. Every connected PC counts as present; a disconnected PC is already
 * left off the chair. Narrative "out of the scene" applies only while a scene is playing.
 */
export const presentConnectedPcSeats = (seats: readonly LiveSeat[]): readonly LiveSeat[] =>
  seats.map((seat) => {
    if (seat.kind !== "pc" || seat.state !== "absent") {
      return seat;
    }
    const { state: _out, ...present } = seat;
    return present;
  });

export type LiveToken = { readonly characterKey: string; readonly name: string; readonly lit: boolean; readonly u: number; readonly v: number };

/** A stage token's short name: a named NPC's first name, a generic NPC's whole name, else the key. */
export const stageName = (characterKey: string, catalogs: SceneCatalogs | null, generics: readonly GenericNpc[]): string => {
  const generic = generics.find((entry) => entry.characterKey === characterKey);
  if (generic) {
    return generic.name;
  }
  const full = catalogs?.namedNpcs.find((entry) => entry.characterKey === characterKey)?.fullName ?? characterKey;
  return full.split(" ")[0] ?? full;
};

/** Stage NPCs with a board position; `u`, `v` are fractions of the control board (`lightMode` OFF = unlit). */
export const liveTokens = (stage: readonly StageNpc[], catalogs: SceneCatalogs | null, generics: readonly GenericNpc[] = []): readonly LiveToken[] =>
  stage.flatMap((npc) => {
    if (typeof npc.u !== "number" || typeof npc.v !== "number") {
      return [];
    }
    return [{ characterKey: npc.characterKey, name: stageName(npc.characterKey, catalogs, generics), lit: npc.lightMode !== "OFF", u: npc.u, v: npc.v }];
  });


export type SpotlightView = { readonly order: readonly { readonly color: SeatColor; readonly characterKey: string }[]; readonly front: number };

/** Spotlight carousel order as TTS shuffled it; `spotlightFrontIndex` is 1-based in Lua. */
export const spotlightView = (seats: SeatsSlice): SpotlightView => ({
  order: seats.spotlightOrder.flatMap((color) => {
    const row = seats.seats.find((entry) => entry.seat === color);
    return row?.charKey && isSeatColor(color) ? [{ color, characterKey: row.charKey }] : [];
  }),
  front: Math.max(0, (seats.spotlightFrontIndex ?? 1) - 1)
});

/** PCs who can hunt: every connected PC seat with a character (seated, standing or out of the scene alike). */
export const huntPcs = (seats: SeatsSlice, catalogs: SceneCatalogs | null): readonly { readonly color: string; readonly name: string }[] =>
  seats.seats.flatMap((row) => {
    if (row.kind !== "pc" || !row.charKey || row.absentFromSession === true || !isSeatColor(row.seat)) {
      return [];
    }
    return [{ color: row.seat, name: catalogs?.pcs.find((pc) => pc.characterKey === row.charKey)?.fullName ?? row.seat }];
  });
