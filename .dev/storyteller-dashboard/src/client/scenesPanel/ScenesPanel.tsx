import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { createApplyQueue } from "../applyQueue";
import {
  ambientLabel,
  AspectRow,
  ConditionsPanel,
  HuntRoller,
  LocationPanel,
  PhaseStrip,
  RosterDock,
  SoundMixer,
  SpotlightCarousel,
  StageQueue,
  WeatherPanel,
  WhenPanel,
  type LabLocation,
  type LiveScenes,
  type StageQueueView
} from "./glance";
import { ScenePreview } from "./preview";
import { HuntDyscrasiaModal, PersonalDueList } from "./personalConditions";
import { requestRollControl } from "./dnd/rollControls";
import { DndUiContext } from "./dnd/uiContext";
import type { DndUiHooks } from "./dnd/apply";
import { useOpenPcSheet } from "../pcSheet/openPcSheet";
import { bloodPotencyRow, isSeatColor, ROLL_TYPE_RULES } from "../catalogVocab";
import { NpcConfigModal, type NpcConfigTarget } from "./npcConfig";
import { loadGenericCatalog } from "./genericCatalog";
import { planNpcTypeSeed } from "../../shared/npcRollPlan";
import { configuredTiers, genericStatsKey, keptStatsKey, newStatId } from "../../shared/npcStats";
import {
  MEMORIAM_GENERIC_COLOR,
  MEMORIAM_YEAR_GROUPS,
} from "../../shared/memoriamNpc";
import { useMemoriamCatalog } from "../memoriamCatalog";
import { useNpcOverrides } from "../npcOverrides";
import { useNpcStats, saveNpcStats } from "../npcStats";
import { NpcTrackerPopup } from "./npcTrackers";
import { PlayAsNpcModal } from "./playAsNpcModal";
import { applyToDraft, draftGenerics, draftSeatRows, ensureDraftPcSlot } from "./library";
import { fetchPlayAsSheets, playAsNpcCommand, type PlayAsNpcAsk } from "./playAsNpc";
import { getDndSession } from "./dnd/session";
import { activeCanvas } from "./sketch";
import { DndChrome } from "./dnd/DndChrome";
import { RosterDragGhost } from "./rosterDrag";
import { useControlBoardSnaps, useSceneCatalogs } from "./roster";
import type { SceneCatalogs } from "./catalogs";
import { Box, CANVAS_H, IdleBoard, Overlay, WideBoard, type LiveBoard } from "./sketch";
import { useLiveSheet } from "../pcSheet/useLiveSheet";
import { dismissSceneDeckError, sceneDeckSnapshot, setSceneDeckSection, useSceneDeck, useSceneDeckStatus } from "../sceneDeck";
import { dismissSceneLibraryError, sceneLibrarySnapshot, useSceneLibrary, useSceneLibraryStatus } from "../sceneLibrary";
import { DraftPanels } from "./DraftPanels";
import { deckScenes } from "./sceneStatus";
import { useLibraryActions } from "./useLibraryActions";
import { withLocation } from "./liveRelocate";
import { TransitionSeatingModal, type SeatingAsk } from "./transitionStrip";
import { carryOverSeating } from "./transitionSeating";
import { clockNow, refreshWorldSnapshot, useWorldState, WORLD_TOPICS, type WorldState } from "../worldState";
import { useChronicleLocations } from "./chronicleSheets";
import { ACTION_OFFLINE_MESSAGE, scenesOpKind } from "../ttsOffline/opKind";
import { scenesCommandOverlay } from "../ttsOffline/overlayReduce";
import { queueDataOp, shouldQueueDataEdits } from "../ttsOffline/store";
import { sendScenesCommands, type ScenesReply } from "./bridge";
import {
  GenericTiersContext,
  isStageChanges,
  mergedStageChanges,
  PendingGenericsContext,
  ScenesCommandContext,
  type ScenesCommand,
  type ScenesSend
} from "./commands";
import { withRetitledScene, withoutScene, withTableScene } from "./deck";
import { NpcLiveContext, useNpcLive } from "./npcTrackers";
import type { GenericNpc } from "../worldState";
import { RollsCell, type OptionsAccess } from "./rolls/RollsCell";
import { loadRollOptions, sendRollsCommands } from "./rolls/bridge";
import { RollsCommandContext, type RollsCommand, type RollsSend } from "./rolls/commands";
import {
  huntPcs,
  isScatter,
  lightingPreset,
  liveSeats,
  liveTokens,
  locationOverridden,
  sceneConditions,
  soundView,
  spotlightView,
  toDate,
  weatherAxes
} from "./liveScene";
import { useTtsNotice } from "./notices";
import { markScenePreloaded, usePreloadCompletion } from "./scenePreload";
import {
  addToQueue,
  commandKind,
  commandsToSend,
  genericTiers,
  pendingGenerics,
  pendingRenames,
  queueLines,
  withoutPendingGeneric,
  withoutQueuedStage,
  type QueueEntry
} from "./queue";
import { describeQueued } from "./queueLabels";
import { ADD_CORNER, freeSlotNear, isRemoval, stageSpots, withChanges } from "./stage";
import { boardToStage, stagePacks, stageToBoard, type StagePack } from "./stageFrame";

/**
 * The Scenes tab (the "Glance strip" layout), drawn from what TTS broadcasts.
 * Build phases and what is still read-only: `agent/Scenes Redesign/Build Plan.md`.
 */

const G = 4;
const LEFT_W = 380;
const STRIP_X = G + LEFT_W + G;
const STRIP_H = 132;
const BODY_Y = G + STRIP_H + G;
const RIGHT_W = 265;
const RIGHT_X = 1920 - G - RIGHT_W;
const STAGE_W = RIGHT_X - G - STRIP_X;
const PHASE_H = 60;
const MAIN_Y = BODY_Y + PHASE_H + G;
const ASPECT_H = 114;
const STAGE_Y = MAIN_Y + ASPECT_H + G;
const STAGE_H = CANVAS_H - G - STAGE_Y;
const RIGHT_H = CANVAS_H - G - MAIN_Y;
const ROLLS_Y = MAIN_Y + ASPECT_H + G;
const ROLLS_H = RIGHT_H - ASPECT_H - G;
const HUNT_H = 68;
const ROSTER_Y = BODY_Y + HUNT_H + G;
const WHEN_W = 470;
const WEATHER_W = 380;
const SOUND_X = STRIP_X + WHEN_W + G + WEATHER_W + G;

const NO_SCENE = "No scene on the table";
const NO_GENERICS: readonly GenericNpc[] = [];
const NO_WEREWOLVES: readonly string[] = [];

const missingSlices = (world: WorldState): boolean => WORLD_TOPICS.some((topic) => world[topic] === undefined);

/**
 * One execute-lua snapshot when the tab opens with slices missing (dashboard server restarted mid-session) and
 * again after TTS reloads the game; never on a timer. Pushes fill everything else.
 */
const useWorldSnapshotOnce = (active: boolean, world: WorldState): string | null => {
  const [error, setError] = useState<string | null>(null);
  const attempted = useRef(false);
  const empty = Object.keys(world).length === 0;
  const hadData = useRef(false);
  if (!empty) {
    hadData.current = true;
  } else if (hadData.current) {
    hadData.current = false;
    attempted.current = false;
  }
  const missing = missingSlices(world);
  useEffect(() => {
    if (!active || !missing || attempted.current) {
      return;
    }
    attempted.current = true;
    refreshWorldSnapshot().then(
      () => setError(null),
      (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason))
    );
  }, [active, missing]);
  // A failed snapshot is moot once the live pushes have filled every slice it was fetching.
  useEffect(() => {
    if (!missing) {
      setError(null);
    }
  }, [missing]);
  useEffect(() => {
    if (!active) {
      attempted.current = false;
    }
  }, [active]);
  return error;
};

/** Browser-side clock: re-render every second while TTS's clock runs (narrative time comes from `clockNow`). */
const useNow = (running: boolean): number => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!running) {
      return undefined;
    }
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running]);
  return now;
};

/**
 * The live scenes (`deckScenes`): the table's, every ongoing library scene, and the new scenes and templates in
 * the dashboard's scene deck file. TTS's table scene joins that file once (when it has loaded and TTS first
 * reports the scene); after that only its title follows renames, so End Scene or Remove from deck is not undone
 * by a push that still names the old scene.
 */
const useLiveScenes = (liveKey: string | undefined, title: string | null): LiveScenes & { remove: (key: string) => void } => {
  const { deck } = useSceneDeck();
  const { scenes: rows } = useSceneLibrary();
  const { loaded } = useSceneDeckStatus();
  const joined = useRef<string | null>(null);
  useEffect(() => {
    if (!loaded || !liveKey || !title) {
      return;
    }
    const next = joined.current === liveKey ? withRetitledScene(deck, liveKey, title) : withTableScene(deck, liveKey, title);
    joined.current = liveKey;
    if (next !== deck) {
      setSceneDeckSection("deck", next);
    }
  }, [loaded, deck, liveKey, title]);
  const current = useMemo(() => (liveKey && title ? { key: liveKey, title } : null), [liveKey, title]);
  const live = useMemo(() => deckScenes(rows, deck, current), [rows, deck, current]);
  return {
    live,
    current,
    remove: (key: string) => setSceneDeckSection("deck", withoutScene(sceneDeckSnapshot().deck, key))
  };
};

const Waiting = ({ text }: { text: string }): ReactElement => <p className="lab-note scenes-live-wait">{text}</p>;

/**
 * Commands go through the serial apply queue (one execute-lua in flight; clicks made meanwhile go in the next
 * batch). Replies only say whether TTS accepted them; the push channel brings the new state back.
 */
const useScenesQueue = (): { send: ScenesSend; sendAll: (commands: readonly ScenesCommand[]) => void; pending: number; error: string | null; clearError: () => void } => {
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const queue = useMemo(() => createApplyQueue<ScenesCommand, ScenesReply>({
    send: sendScenesCommands,
    onSettled: () => setError(null),
    onFailure: (failure) => setError(failure.message),
    onPendingChange: setPending
  }), []);
  const route = useCallback((command: ScenesCommand): void => {
    const kind = scenesOpKind(command.op);
    if (kind === "action" && shouldQueueDataEdits()) {
      setError(ACTION_OFFLINE_MESSAGE);
      return;
    }
    if (kind === "data" && shouldQueueDataEdits()) {
      void queueDataOp({
        domain: "scenes",
        op: command.op,
        payload: command,
        overlayPatch: scenesCommandOverlay(command)
      }).catch((failure: unknown) => {
        setError(failure instanceof Error ? failure.message : String(failure));
      });
      return;
    }
    queue.enqueue(command);
  }, [queue]);
  const send = useCallback((command: ScenesCommand) => route(command), [route]);
  const sendAll = useCallback((commands: readonly ScenesCommand[]) => {
    for (const command of commands) {
      route(command);
    }
  }, [route]);
  const clearError = useCallback(() => setError(null), []);
  return { send, sendAll, pending, error, clearError };
};

/** Roll commands skip the Send queue (dice are live play) but share its one-in-flight transport pattern. */
const useRollsQueue = (): { send: RollsSend; options: OptionsAccess; pending: number; error: string | null; clearError: () => void } => {
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const queue = useMemo(() => createApplyQueue<RollsCommand, ScenesReply>({
    send: sendRollsCommands,
    onSettled: () => setError(null),
    onFailure: (failure) => setError(failure.message),
    onPendingChange: setPending
  }), []);
  const send = useCallback((command: RollsCommand) => queue.enqueue(command), [queue]);
  const options = useMemo((): OptionsAccess => ({
    load: loadRollOptions,
    changeType: async (color, rollType) => {
      const reply = await sendRollsCommands([{ op: "rollType", color, rollType }]);
      if (!reply.ok) {
        throw new Error(reply.error ?? "TTS refused the roll type.");
      }
      return loadRollOptions(color);
    }
  }), []);
  const clearError = useCallback(() => setError(null), []);
  return { send, options, pending, error, clearError };
};

/**
 * One queued command into the queue. A generic NPC new to the queue also gets a stage change putting it, lit, on
 * the free slot nearest the stage's top-left corner (so a few added in a row gather there); taking a generic that is
 * not spawned yet off the stage forgets it instead of queueing the removal.
 */
const queueCommand = (
  entries: readonly QueueEntry[],
  command: ScenesCommand,
  nextId: () => number,
  world: WorldState,
  packs: readonly StagePack[]
): readonly QueueEntry[] => {
  const pending = pendingGenerics(entries.map((entry) => entry.command));
  if (isStageChanges(command)) {
    const unspawned = Object.entries(command.changes).filter(([key, change]) => key in pending && isRemoval(change)).map(([key]) => key);
    if (unspawned.length > 0) {
      const forgotten = unspawned.reduce(withoutPendingGeneric, entries);
      const changes = Object.fromEntries(Object.entries(command.changes).filter(([key]) => !unspawned.includes(key)));
      return Object.keys(changes).length > 0 ? addToQueue(forgotten, { op: "stage", changes }, nextId()) : forgotten;
    }
  }
  let next = addToQueue(entries, command, nextId());
  if (command.op === "genericAdd") {
    const onStage = stageSpots(world.seats?.stage ?? []);
    for (const key of command.keys.filter((key) => !(key in pending))) {
      const spots = withChanges(onStage, mergedStageChanges(next.map((entry) => entry.command)));
      const slot = freeSlotNear(ADD_CORNER, packs, spots);
      if (slot) {
        next = addToQueue(next, { op: "stage", changes: { [key]: { ...stageToBoard(slot.u, slot.v), lightMode: "STANDARD" } } }, nextId());
      }
    }
  }
  return next;
};

/**
 * Stage board edits (`commandKind` "queue") wait in the stage queue pop-up until Send; Clear and Reset send the
 * queue first, in the same batch. Everything else goes straight to TTS.
 */
const useStageQueue = (
  transport: { send: ScenesSend; sendAll: (commands: readonly ScenesCommand[]) => void },
  world: WorldState,
  catalogs: SceneCatalogs | null,
  packs: readonly StagePack[]
): { send: ScenesSend; view: StageQueueView; queued: readonly ScenesCommand[] } => {
  const [entries, setEntries] = useState<readonly QueueEntry[]>([]);
  const nextId = useRef(1);
  const queued = useMemo(() => entries.map((entry) => entry.command), [entries]);
  const lines = useMemo(
    () => queueLines(entries, describeQueued(world, catalogs, packs, pendingGenerics(queued))),
    [entries, queued, world, catalogs, packs]
  );
  const latest = useRef({ entries, lines, transport, world, packs });
  latest.current = { entries, lines, transport, world, packs };
  const takeQueue = useCallback((): readonly ScenesCommand[] => {
    const pending = commandsToSend(latest.current.entries, latest.current.lines);
    setEntries([]);
    return pending;
  }, []);
  const send = useCallback<ScenesSend>((command) => {
    const kind = commandKind(command);
    if (kind === "queue") {
      setEntries((previous) => queueCommand(previous, command, () => nextId.current++, latest.current.world, latest.current.packs));
    } else if (kind === "flush") {
      latest.current.transport.sendAll([...takeQueue(), command]);
    } else if (command.op === "seatNpc") {
      setEntries((previous) => withoutQueuedStage(previous, command.characterKey));
      latest.current.transport.send(command);
    } else {
      latest.current.transport.send(command);
    }
  }, [takeQueue]);
  const view: StageQueueView = {
    lines: lines.map((line) => ({ id: line.id, text: `${line.subject}: ${line.from} → ${line.to}` })),
    send: () => transport.sendAll(takeQueue()),
    remove: (id) => setEntries((previous) => {
      const removed = previous.find((entry) => entry.id === id)?.command;
      return removed?.op === "genericAdd"
        ? removed.keys.reduce(withoutPendingGeneric, previous)
        : previous.filter((entry) => entry.id !== id);
    }),
    clear: () => setEntries([])
  };
  return { send, view, queued };
};

const CommandStatus = ({ pending, error, onDismiss }: { pending: number; error: string | null; onDismiss: () => void }): ReactElement | null => {
  if (error) {
    return <DismissibleStatus text={error} onDismiss={onDismiss} />;
  }
  return pending > 0 ? <div className="scenes-live-status">Sending to TTS…</div> : null;
};

/** Bottom-right errors stay until clicked. A separate OK was easy to miss, and some errors had no control at all. */
const DismissibleStatus = ({ text, onDismiss }: { text: string; onDismiss: () => void }): ReactElement => (
  <button type="button" className="scenes-live-status error" title="Click to dismiss" onClick={onDismiss}>
    {text}
  </button>
);

export const ScenesPanel = ({ active }: { active: boolean }): ReactElement => {
  const world = useWorldState();
  const openPcSheet = useOpenPcSheet();
  const npcStats = useNpcStats();
  const memoriamCatalog = useMemoriamCatalog();
  const npcOverrides = useNpcOverrides();
  const [dndNotice, setDndNotice] = useState<string | null>(null);
  const [dndEdit, setDndEdit] = useState<NpcConfigTarget | null>(null);
  const [dndTracker, setDndTracker] = useState<{ key: string; name: string; x: number; y: number } | null>(null);
  const [playAsAsk, setPlayAsAsk] = useState<PlayAsNpcAsk | null>(null);
  /** Set when the drop landed on an open preview, so confirm writes that draft and leaves the table alone. */
  const [playAsDraftKey, setPlayAsDraftKey] = useState<string | null>(null);
  const [relocateAsk, setRelocateAsk] = useState<SeatingAsk | null>(null);
  /** Acute hunt broadcast: ask for a dyscrasia once TTS has set the resonance. */
  const [huntDyscrasia, setHuntDyscrasia] = useState<{ color: string; name: string; flavor: string } | null>(null);
  const { catalogs } = useSceneCatalogs();
  const { data: chronicleLocations } = useChronicleLocations();
  const snapshotError = useWorldSnapshotOnce(active, world);
  const commands = useScenesQueue();
  const rollCommands = useRollsQueue();
  const ttsNotice = useTtsNotice();
  const { snaps } = useControlBoardSnaps();
  const liveSheet = useLiveSheet();
  const packs = useMemo(() => (snaps ? stagePacks(snaps) : []), [snaps]);
  const { send, view: queueView, queued } = useStageQueue(commands, world, catalogs, packs);
  const now = useNow(world.clock?.running === true);
  const { phase, scene, clock, soundscape, seats, rolls } = world;
  useEffect(() => {
    if ((seats?.personalDue?.length ?? 0) > 0) {
      liveSheet.load();
    }
  }, [seats?.personalDue, liveSheet]);

  // With no live scene (Intermission, Downtime, nothing on the table) the clock panel works on present day. A
  // Memoriam has no library scene but runs on the scene clock (set to its own date).
  const inMemoriam = phase?.phase === "Play" && phase.subPhase === "Memoriam";
  const inDowntime = phase?.phase === "Play" && phase.subPhase === "Downtime";
  const showXpIdle = phase?.phase === "End" || (inDowntime && phase.sessionStartDowntime === true);
  const sceneActive = (scene?.liveKey !== undefined || inMemoriam) && clock?.activeClock === "scene";
  const sceneNow = sceneActive && clock ? clockNow(clock, now) : undefined;
  const sceneAt = sceneNow ? toDate(sceneNow) : null;
  // TTS moves present day forward with a scene that passes it, but only re-pushes the clock on rollovers.
  const pushedPresent = clock?.presentDay ? toDate(clock.presentDay) : null;
  const present = pushedPresent && sceneAt && sceneAt > pushedPresent ? sceneAt : pushedPresent;
  const downtimeNow = inDowntime && clock?.activeClock === "downtime" ? clockNow(clock, now) : undefined;
  const reminderNow = downtimeNow ? toDate(downtimeNow) : present;
  const at = sceneAt ?? present;
  const location: LabLocation | null = scene?.districtKey && scene.siteKey ? { districtKey: scene.districtKey, siteKey: scene.siteKey } : null;
  const siteTrack = catalogs?.sites.find((site) => site.key === scene?.siteKey)?.locationTrack;
  const siteAmbience = siteTrack ? ambientLabel(siteTrack) : "Silent";
  const title = scene?.liveTitle ?? null;
  const liveScenes = useLiveScenes(scene?.liveKey, title);
  const deckError = useSceneDeckStatus().error;
  const library = useLibraryActions({ scene, present, sendBatch: commands.sendAll, removeFromDeck: liveScenes.remove });
  const libraryError = useSceneLibraryStatus().error;
  usePreloadCompletion(useCallback((text) => {
    // Prefer sceneKey on the notice payload; fall back to matching the title in the message.
    const titleMatch = / for [“"](.+?)[”"]\.?$/.exec(text) ?? / for "(.+?)"\.?$/.exec(text);
    if (titleMatch?.[1]) {
      const matchedTitle = titleMatch[1];
      const row = sceneLibrarySnapshot().scenes.find((entry) => entry.title === matchedTitle)
        ?? sceneDeckSnapshot().previews.find((entry) => entry.title === matchedTitle);
      if (row) {
        markScenePreloaded(row.key);
      }
    }
    library.clearNotice();
    ttsNotice.dismiss();
  }, [library, ttsNotice]));
  const presentNow = present ?? new Date();
  const stageTokens = useMemo(
    () => (seats ? liveTokens(seats.stage, catalogs, seats.generics).map((token) => ({ ...token, at: boardToStage(token.u, token.v) })) : []),
    [seats, catalogs]
  );
  const pendingStage = useMemo(() => mergedStageChanges(queued), [queued]);
  const pendingScatter = useMemo(
    () => queued.flatMap((command) => (command.op === "scatterPlace"
      ? [command.group === undefined ? { characterKey: command.characterKey, kind: command.kind } : { characterKey: command.characterKey, kind: command.kind, group: command.group }]
      : [])),
    [queued]
  );
  const spawning = useMemo(() => pendingGenerics(queued), [queued]);
  const renames = useMemo(() => pendingRenames(queued), [queued]);
  const tiers = useMemo(() => genericTiers(seats?.generics ?? [], queued), [seats?.generics, queued]);
  const npcLive = useNpcLive(seats?.trackers, seats?.generics ?? NO_GENERICS, tiers,
    rolls?.werewolves ?? NO_WEREWOLVES, seats?.npcConditions, commands.send);
  const board = useMemo((): LiveBoard | null => {
    if (!seats) {
      return null;
    }
    return {
      seats: liveSeats(seats, scene?.tableKey, catalogs),
      sheet: liveSheet,
      tokens: stageTokens,
      pending: pendingStage,
      pendingScatter,
      spawning,
      renames,
      generics: seats.generics,
      scatter: seats.scatter,
      env: {
        tableKey: scene?.tableKey ?? "",
        scatter: scene ? isScatter(scene) : false,
        sky: scene?.skyboxOverride ?? "",
        lighting: (scene && lightingPreset(scene)) ?? ""
      },
      rollRing: {
        werewolves: rolls?.werewolves ?? [],
        oblivionSeats: rolls?.oblivionSeats ?? [],
        endPhase: phase?.phase === "End"
      }
    };
  }, [seats, scene, catalogs, liveSheet, stageTokens, pendingStage, pendingScatter, spawning, renames, rolls?.werewolves, rolls?.oblivionSeats, phase?.phase]);
  const hunters = useMemo(() => (seats ? huntPcs(seats, catalogs) : []), [seats, catalogs]);
  const libraryLocation = scene?.library?.districtKey && scene.library.siteKey
    ? { districtKey: scene.library.districtKey, siteKey: scene.library.siteKey }
    : null;
  const waitText = snapshotError ?? "Waiting for TTS…";
  const connected = snapshotError === null && Object.keys(world).length > 0;

  /** Live location pick → same seating strip as a scene switch, then fork + play at the new site. */
  const askRelocate = (next: LabLocation): void => {
    if (!scene?.liveKey || !seats) {
      setDndNotice("Connect to Tabletop Simulator with a live scene before changing location.");
      return;
    }
    if (location && location.districtKey === next.districtKey && location.siteKey === next.siteKey) {
      return;
    }
    const liveRow = sceneLibrarySnapshot().scenes.find((row) => row.key === scene.liveKey);
    if (!liveRow) {
      setDndNotice("The scene on the table is not in the dashboard library yet.");
      return;
    }
    const siteName = chronicleLocations?.sites.find((site) => site.key === next.siteKey)?.title
      ?? catalogs?.sites.find((site) => site.key === next.siteKey)?.name
      ?? next.siteKey;
    const destination = {
      ...withLocation(liveRow, next),
      title: `${liveRow.title} → ${siteName}`
    };
    setRelocateAsk({
      destination,
      start: carryOverSeating(destination, seats.seats),
      carried: true,
      then: (edit) => library.relocateLive(next, siteName, edit)
    });
  };

  const dropPoint = (): { x: number; y: number } => {
    const point = getDndSession().pointer;
    const rect = activeCanvas()?.getBoundingClientRect();
    return { x: Math.max(12, Math.min(1550, (point?.x ?? 960) - (rect?.left ?? 0))), y: Math.max(12, Math.min(700, (point?.y ?? 500) - (rect?.top ?? 0))) };
  };
  const characterName = (key: string): string =>
    npcOverrides[key]?.name
    ?? [...(catalogs?.namedNpcs ?? []), ...(catalogs?.pcs ?? [])].find((npc) => npc.characterKey === key)?.fullName
    ?? seats?.generics.find((npc) => npc.characterKey === key)?.name
    ?? memoriamCatalog.find((npc) => npc.key === key)?.label
    ?? key;
  const dndUi: DndUiHooks = {
    characterName,
    notify: setDndNotice,
    openRollControl: requestRollControl,
    npcTypeSeed: (key, rollType) => {
      const block = npcLive.blockFor(key);
      if (!block) {
        return null;
      }
      const record = npcLive.trackers[key];
      return planNpcTypeSeed({
        name: characterName(key),
        block,
        levels: {
          hunger: record?.hunger ?? 0,
          rage: record?.rage ?? 0,
          wpSup: record?.wpSup ?? 0,
          wpAgg: record?.wpAgg ?? 0
        },
        rollType,
        bloodPotency: bloodPotencyRow(block.bloodPotency),
        rules: ROLL_TYPE_RULES
      });
    },
    difficultyFor: (key, higher) => {
      const block = npcLive.blockFor(key);
      const values = [block?.difficultyStrong, block?.difficultyWeak].filter((value): value is number => typeof value === "number");
      return values.length ? (higher ? Math.max(...values) : Math.min(...values)) : undefined;
    },
    openPcSheet: (color) => { if (isSeatColor(color)) openPcSheet?.(color); },
    openNpcEdit: (key) => {
      const at = dropPoint();
      const mem = memoriamCatalog.find((row) => row.key === key);
      if (mem) {
        const statsKey = mem.isGeneric ? genericStatsKey(mem.key) : mem.key;
        const spawned = mem.isGeneric ? seats?.generics.find((row) => row.characterKey === key) : undefined;
        const yearColor = MEMORIAM_YEAR_GROUPS.find((group) => mem.years.includes(group.year))?.color ?? MEMORIAM_GENERIC_COLOR;
        setDndEdit({
          characterKey: key,
          at,
          defaultName: mem.label,
          defaultColor: mem.isGeneric ? MEMORIAM_GENERIC_COLOR : yearColor,
          stats: { key: statsKey, label: spawned?.name ?? mem.label, tiered: mem.isGeneric },
          ...(spawned ? {
            inScene: {
              name: spawned.name,
              tier: tiers[key],
              tiers: configuredTiers(npcStats?.[statsKey]),
              rename: (name: string) => send({ op: "genericRename", key, name }),
              setTier: (tier) => send({ op: "genericTier", key, ...(tier ? { tier } : {}) }),
              keeping: {
                keptId: spawned.keptId,
                keep: async (name: string): Promise<string> => {
                  const id = newStatId();
                  const tier = tiers[key];
                  const block = tier ? npcStats?.[statsKey]?.[tier] : undefined;
                  await saveNpcStats(keptStatsKey(id), { ...(block ? { named: block } : {}), kept: { name, figurineKey: key, label: mem.label } });
                  send({ op: "genericKeep", key, keptId: id });
                  return id;
                },
                unkeep: async (keptId: string): Promise<void> => {
                  send({ op: "genericKeep", key });
                  await saveNpcStats(keptStatsKey(keptId), {});
                }
              }
            }
          } : {})
        });
        return;
      }
      loadGenericCatalog().then((generics) => {
        const generic = generics.find((row) => row.key === key);
        const spawned = generic ? seats?.generics.find((row) => row.characterKey === key) : undefined;
        setDndEdit({
          characterKey: key, at, defaultName: generic?.label ?? characterName(key), defaultColor: "#77706a",
          stats: { key: generic ? genericStatsKey(generic.key) : key, label: generic?.label ?? characterName(key), tiered: generic !== undefined },
          ...(spawned && generic ? { inScene: {
            name: spawned.name, tier: tiers[key], tiers: configuredTiers(npcStats?.[genericStatsKey(generic.key)]),
            rename: (name: string, keptId: string | undefined) => {
              send({ op: "genericRename", key, name });
              const kept = keptId ? npcStats?.[keptStatsKey(keptId)] : undefined;
              if (keptId && kept?.kept) void saveNpcStats(keptStatsKey(keptId), { ...kept, kept: { ...kept.kept, name } }).catch((error: unknown) => setDndNotice(error instanceof Error ? error.message : String(error)));
            },
            setTier: (tier) => send({ op: "genericTier", key, ...(tier ? { tier } : {}) })
          } } : {})
        });
      }).catch((reason: unknown) => setDndNotice(reason instanceof Error ? reason.message : String(reason)));
    },
    openNpcTracker: (key) => { if (seats) setDndTracker({ key, name: characterName(key), ...dropPoint() }); else setDndNotice("Connect to Tabletop Simulator to read this NPC's trackers."); },
    openPlayAsNpc: (color, npcKey) => {
      if (!npcStats) {
        setDndNotice("NPC stats are unavailable. Wait for them to load before assigning this NPC.");
        return;
      }
      const draftKey = library.previewKey;
      setPlayAsDraftKey(draftKey);
      const draft = draftKey ? library.previews.find((row) => row.key === draftKey) : undefined;
      const seatRows = draft ? draftSeatRows(draft, seats?.seats ?? []) : seats?.seats ?? [];
      const pc = seatRows.find((row) => row.kind === "pc" && row.seat === color);
      const draftGeneric = draft ? draftGenerics(draft).find((row) => row.characterKey === npcKey) : undefined;
      const generic = draftGeneric ?? seats?.generics.find((row) => row.characterKey === npcKey);
      const isGeneric = generic !== undefined || npcStats[genericStatsKey(npcKey)] !== undefined || memoriamCatalog.find((npc) => npc.key === npcKey)?.isGeneric === true;
      const statsKey = generic?.keptId ? keptStatsKey(generic.keptId) : isGeneric ? genericStatsKey(npcKey) : npcKey;
      const stats = npcStats[statsKey] ?? {};
      const availableTiers = configuredTiers(stats);
      setPlayAsAsk({
        color,
        pcName: characterName(pc?.charKey ?? color),
        npcKey,
        npcLabel: characterName(npcKey),
        isGeneric,
        availableTiers,
        statsKey, stats,
        ...(generic?.keptId ? { keptId: generic.keptId } : {}),
        seedDisplayName: generic?.name ?? characterName(npcKey),
        seedTier: generic?.tier,
      });
    },
    removeFromDeck: liveScenes.remove,
    editPreviewScene: library.openPreview,
    archiveScene: (key) => library.setStatus(key, "ended"),
    renameScene: library.openPreview,
    setSceneStatus: library.openPreview,
    copyText: (text) => { navigator.clipboard.writeText(text).catch(() => setDndNotice("The browser could not copy the result.")); }
  };

  return (
    <DndUiContext.Provider value={dndUi}>
    <ScenesCommandContext.Provider value={send}>
    <PendingGenericsContext.Provider value={spawning}>
    <GenericTiersContext.Provider value={tiers}>
    <NpcLiveContext.Provider value={seats ? npcLive : null}>
    <RollsCommandContext.Provider value={rollCommands.send}>
    <div className="lab-canvas scenes-live">
      {active && (
        <>
          <RosterDragGhost />
          <DndChrome scenes={send} rolls={rollCommands.send} ui={dndUi} />
          {dndEdit && <NpcConfigModal target={dndEdit} onClose={() => setDndEdit(null)} />}
          {dndTracker && (
            <Overlay onClose={() => setDndTracker(null)}>
              <NpcTrackerPopup
                characterKey={dndTracker.key}
                name={dndTracker.name}
                at={{ x: dndTracker.x, y: dndTracker.y, up: dndTracker.y > 520 }}
                send={send}
                playingColor={seats?.seats.find((row) => row.kind === "pc" && row.playingNpcKey === dndTracker.key)?.seat}
              />
            </Overlay>
          )}
          {playAsAsk && (
            <PlayAsNpcModal
              ask={playAsAsk}
              onClose={() => {
                setPlayAsAsk(null);
                setPlayAsDraftKey(null);
              }}
              onConfirm={(confirm) => {
                const draftKey = playAsDraftKey;
                setPlayAsAsk(null);
                setPlayAsDraftKey(null);
                void (async () => {
                  if (draftKey) {
                    const liveRows = seats?.seats ?? [];
                    library.updateDraft(draftKey, (scene) => applyToDraft(
                      ensureDraftPcSlot(scene, confirm.color, liveRows),
                      playAsNpcCommand(confirm)
                    ));
                    return;
                  }
                  let elements: Record<string, unknown> | undefined;
                  try {
                    const sheets = await fetchPlayAsSheets([{
                      key: confirm.npcKey,
                      color: confirm.color,
                      roleplayNotesTemp: confirm.roleplayNotesTemp,
                      ...(confirm.tier ? { tier: confirm.tier } : {}),
                      ...(playAsAsk.keptId ? { keptId: playAsAsk.keptId } : {}),
                    }]);
                    elements = sheets[confirm.npcKey];
                  } catch (error) {
                    setDndNotice(error instanceof Error ? error.message : "The NPC sheet could not be filled.");
                    return;
                  }
                  if (elements == null) {
                    setDndNotice("The NPC sheet could not be filled for that character.");
                    return;
                  }
                  send(playAsNpcCommand(confirm, elements));
                })();
              }}
            />
          )}
          <Box x={G} y={G} w={LEFT_W} h={STRIP_H} className="lab-backdrop-box">
            {location && scene ? (
              <LocationPanel
                location={location}
                overridden={locationOverridden(scene)}
                onChange={askRelocate}
                onRelease={() => {
                  if (libraryLocation) {
                    send({ op: "location", ...libraryLocation });
                  }
                }}
                fog={{ on: scene.topFog, onToggle: () => send({ op: "topFog", on: !scene.topFog }) }}
              />
            ) : (
              <Waiting text={scene ? "No location on the table." : waitText} />
            )}
          </Box>
          {relocateAsk && <TransitionSeatingModal ask={relocateAsk} onClose={() => setRelocateAsk(null)} />}
          {huntDyscrasia && isSeatColor(huntDyscrasia.color) && (
            <HuntDyscrasiaModal
              color={huntDyscrasia.color}
              name={huntDyscrasia.name}
              flavor={huntDyscrasia.flavor}
              apply={liveSheet.apply}
              onClose={() => setHuntDyscrasia(null)}
            />
          )}
          <Box x={G} y={BODY_Y} w={LEFT_W} h={HUNT_H} className="lab-hunt-box lab-borderless">
            <HuntRoller
              location={location}
              pcs={hunters}
              onConfirm={(hunt) => {
                rollCommands.send({ op: "hunt", ...hunt });
                // Mirror the Resonance grid so Acute dyscrasia can be saved without waiting on the hunt reply.
                const temperament = hunt.intensity === "fleeting" ? "fleetingly"
                  : hunt.intensity === "intense" ? "intensely"
                    : hunt.intensity === "acute" ? "acutely"
                      : null;
                if (temperament && hunt.flavor && isSeatColor(hunt.color)) {
                  const seat = liveSheet.sheet?.seats.find((row) => row.color === hunt.color);
                  const same = seat?.personalResonance?.temperament === temperament
                    && seat.personalResonance.resonanceType === hunt.flavor;
                  if (!same) {
                    liveSheet.apply({
                      op: "personalResonance",
                      color: hunt.color,
                      temperament,
                      resonanceType: hunt.flavor
                    });
                  }
                  if (hunt.intensity === "acute") {
                    const hunter = hunters.find((pc) => pc.color === hunt.color);
                    setHuntDyscrasia({
                      color: hunt.color,
                      name: hunter?.name ?? hunt.color,
                      flavor: hunt.flavor
                    });
                  }
                }
              }}
            />
          </Box>
          <Box x={G} y={ROSTER_Y} w={LEFT_W} h={CANVAS_H - G - ROSTER_Y} className="lab-borderless lab-dock-box">
            <RosterDock scene={title ?? NO_SCENE} />
          </Box>

          <Box x={STRIP_X} y={G} w={WHEN_W} h={STRIP_H} className="lab-backdrop-box">
            {at && present && clock ? (
              <WhenPanel
                at={at}
                present={present}
                presentOnly={!sceneActive}
                live={{
                  running: clock.running,
                  speed: clock.speed,
                  allowed: phase?.phase === "Play" && (phase.subPhase === "Main" || phase.subPhase === "Memoriam"),
                  ...(clock.dusk ? { dusk: toDate(clock.dusk) } : {}),
                  ...(clock.dawn ? { dawn: toDate(clock.dawn) } : {})
                }}
                w={WHEN_W - 2}
                h={STRIP_H - 2}
              />
            ) : (
              <Waiting text={waitText} />
            )}
          </Box>
          <Box x={STRIP_X + WHEN_W + G} y={G} w={WEATHER_W} h={STRIP_H} className="lab-backdrop-box">
            {at && scene ? (
              <WeatherPanel
                at={at}
                celsius={clock?.temperatureC ?? null}
                live={weatherAxes(scene.weather)}
                held={scene.weatherOverride !== undefined}
                w={WEATHER_W - 2}
                h={STRIP_H - 2}
              />
            ) : (
              <Waiting text={waitText} />
            )}
          </Box>
          <Box x={SOUND_X} y={G} w={1920 - G - SOUND_X} h={STRIP_H}>
            {soundscape ? <SoundMixer indoors={scene?.weather.indoors === true} sceneAmbience={siteAmbience} live={soundView(soundscape)} /> : <Waiting text={waitText} />}
          </Box>

          <Box x={STRIP_X} y={BODY_Y} w={1920 - G - STRIP_X} h={PHASE_H} className="lab-phase-box lab-borderless">
            {phase && seats ? (
              <PhaseStrip
                library={library.entries}
                libraryActions={library.actions}
                scenes={liveScenes}
                {...(library.linkMenu ? { linkMenu: library.linkMenu } : {})}
                onSwitch={library.play}
                onEndScene={() => {
                  send({ op: "endScene" });
                  if (scene?.liveKey) {
                    liveScenes.remove(scene.liveKey);
                  }
                }}
                onEndDeckScene={(key) => library.setStatus(key, "ended")}
                onRemoveFromDeck={liveScenes.remove}
                onPlay={library.play}
                onEdit={library.openPreview}
                onPrepare={library.prepare}
                live={{
                  phase: phase.phase ?? "Intermission",
                  subPhase: phase.subPhase,
                  sessionNum: phase.sessionNum,
                  sessionName: phase.sessionName,
                  onboardingComplete: phase.onboardingComplete === true,
                  spotlight: spotlightView(seats),
                  ...(present ? { presentYear: present.getFullYear() } : {}),
                  ...(scene?.memoriamReturnTitle ? { memoriamReturn: scene.memoriamReturnTitle } : {})
                }}
              />
            ) : (
              <Waiting text={waitText} />
            )}
          </Box>
          <Box x={STRIP_X} y={MAIN_Y} w={STAGE_W} h={ASPECT_H} className="lab-aspects-box lab-borderless">
            {location && scene && (
              <AspectRow location={location} />
            )}
          </Box>
          <Box x={RIGHT_X} y={MAIN_Y} w={RIGHT_W} h={ASPECT_H} className="lab-aspects-box lab-borderless">
            {location && scene && (
              <ConditionsPanel location={location} conditions={sceneConditions(scene)} onChange={(ids) => send({ op: "mechanics", ids })} />
            )}
          </Box>
          <Box x={STRIP_X} y={STAGE_Y} w={STAGE_W} h={STAGE_H} className="lab-borderless">
            {!board || !seats ? (
              <Waiting text={waitText} />
            ) : phase?.phase === "Spotlight" ? (
              <div className="scenes-spotlight-stage"><SpotlightCarousel live={spotlightView(seats)} /></div>
            ) : scene?.liveKey === undefined && !inMemoriam ? (
              <IdleBoard
                w={STAGE_W - 12}
                h={STAGE_H - 10}
                seats={board.seats}
                phase={phase?.phase}
                subPhase={phase?.subPhase}
                sessionNum={phase?.sessionNum}
                sessionName={phase?.sessionName}
                sessionStartDowntime={phase?.sessionStartDowntime === true}
                closingIntermission={phase?.closingIntermission === true}
                {...(reminderNow ? { clockNow: reminderNow } : {})}
                {...(clock?.dusk ? { dusk: toDate(clock.dusk) } : {})}
                {...(clock?.dawn ? { dawn: toDate(clock.dawn) } : {})}
                {...(board.sheet ? { liveSheet: board.sheet } : {})}
              />
            ) : (
              <WideBoard w={STAGE_W - 12} h={STAGE_H - 10} live={board} />
            )}
          </Box>
          <StageQueue right={1920 - STRIP_X - STAGE_W + 3 * G} top={STAGE_Y + 36} connected={connected} live={queueView} />
          <div
            className={`scenes-alerts${scene?.liveKey === undefined && !inMemoriam && showXpIdle ? " is-xp-idle" : ""}`}
            style={
              scene?.liveKey === undefined && !inMemoriam && showXpIdle
                ? { right: 1920 - STRIP_X - STAGE_W + 16, top: STAGE_Y + 40 }
                : { left: STRIP_X + STAGE_W / 2, top: STAGE_Y + 40 }
            }
          >
            {dndNotice && <div className="scenes-tts-notice" role="alert"><span>{dndNotice}</span><button type="button" className="lab-btn" onClick={() => setDndNotice(null)}>OK</button></div>}
            {ttsNotice.notice && (
              <div className="scenes-tts-notice" role="alert">
                <span className="scenes-tts-notice-head">Not done in TTS</span>
                <span>{ttsNotice.notice}</span>
                <button type="button" className="lab-btn" onClick={ttsNotice.dismiss}>OK</button>
              </div>
            )}
            <PersonalDueList
              rows={seats?.personalDue ?? []}
              sessionNum={phase?.sessionNum ?? liveSheet.sheet?.sessionNum ?? 1}
              apply={liveSheet.apply}
            />
          </div>
          <Box x={RIGHT_X} y={ROLLS_Y} w={RIGHT_W} h={ROLLS_H} className="roll-box">
            <div className="scenes-live-statuses">
              <CommandStatus pending={commands.pending} error={commands.error} onDismiss={commands.clearError} />
              <CommandStatus pending={rollCommands.pending} error={rollCommands.error} onDismiss={rollCommands.clearError} />
              {deckError && <DismissibleStatus text={deckError} onDismiss={dismissSceneDeckError} />}
              {libraryError && <DismissibleStatus text={libraryError} onDismiss={dismissSceneLibraryError} />}
              {library.notice && <DismissibleStatus text={library.notice} onDismiss={library.clearNotice} />}
            </div>
            <RollsCell
              rolls={rolls}
              pending={rollCommands.pending}
              send={rollCommands.send}
              options={rollCommands.options}
              transitionKey={`${phase?.phase ?? ""}:${phase?.subPhase ?? ""}:${scene?.liveKey ?? ""}`}
            />
          </Box>
          {library.previewKey !== null && library.previews.length > 0 && (
            <Overlay onClose={library.closePreview}>
              <ScenePreview
                x={G}
                y={BODY_Y}
                w={1920 - 2 * G}
                h={CANVAS_H - G - BODY_Y}
                prepared={library.previews}
                initialKey={library.previewKey}
                scenes={liveScenes}
                note={(key) =>
                  library.previews.find((row) => row.key === key)?.linked
                    ? "The table writes into this scene while it plays; unlink it first or your saved edits will be overwritten."
                    : undefined}
                statusOf={library.statusOf}
                onStatus={library.setStatus}
                onSave={library.saveDraft}
                onDeck={library.deckDraft}
                onPlay={library.playDraft}
                onFork={library.forkPreview}
                onActivate={library.activatePreview}
                onDiscard={library.discardDraft}
                onRename={library.actions.rename}
                panels={(key, w, h) => {
                  const draft = library.previews.find((row) => row.key === key);
                  return draft ? (
                    <DraftPanels
                      draft={draft}
                      saved={library.savedRow(draft.key)}
                      present={presentNow}
                      catalogs={catalogs}
                      w={w}
                      h={h}
                      onPreload={() => library.actions.preload(draft.key)}
                      onChange={(update) => library.updateDraft(draft.key, update)}
                    />
                  ) : <Waiting text="This scene is no longer being prepared." />;
                }}
              />
            </Overlay>
          )}
        </>
      )}
    </div>
    </RollsCommandContext.Provider>
    </NpcLiveContext.Provider>
    </GenericTiersContext.Provider>
    </PendingGenericsContext.Provider>
    </ScenesCommandContext.Provider>
    </DndUiContext.Provider>
  );
};
