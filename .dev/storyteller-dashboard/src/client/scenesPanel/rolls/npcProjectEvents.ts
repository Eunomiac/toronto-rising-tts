/**
 * NPC project events from EXPORT_NPC_PROJECT_EVENTS: parse sheet rows, keep the
 * present-day window, and mix them into the Rolls due list.
 */

import type { Project, ProjectDate } from "../../pcSheet/projects";

export type ChronicleDay = { readonly year: number; readonly month: number; readonly day: number };

export type NpcProjectEvent = {
  readonly projectKey: string;
  readonly ownerKey: string;
  readonly eventNum: 1 | 2 | 3 | 4;
  readonly eventDateText: string;
  readonly eventDate: ChronicleDay;
  readonly eventSummary: string;
  readonly eventDescription: string;
  readonly lead: string;
  readonly potentialEncounter: string;
  readonly areasOfFocus: string;
  readonly projectGoal: string;
  readonly ambitionServed: string;
  readonly rewardsForLooting: string;
  readonly meansOfHijacking: string;
  readonly afterCompletion: string;
  readonly projectNotes: string;
  readonly startDateText: string;
  readonly startDate: ChronicleDay;
  readonly endDateText: string;
  readonly endDate: ChronicleDay;
};

export type NpcProject = {
  readonly projectKey: string;
  readonly ownerKey: string;
  readonly projectGoal: string;
  readonly ambitionServed: string;
  readonly rewardsForLooting: string;
  readonly meansOfHijacking: string;
  readonly afterCompletion: string;
  readonly projectNotes: string;
  readonly startDateText: string;
  readonly startDate: ChronicleDay;
  readonly endDateText: string;
  readonly endDate: ChronicleDay;
  readonly events: readonly NpcProjectEvent[];
};

export type DueListRow =
  | { readonly kind: "pc"; readonly date: ChronicleDay; readonly project: Project }
  | { readonly kind: "npc"; readonly date: ChronicleDay; readonly event: NpcProjectEvent };

const MONTHS: Readonly<Record<string, number>> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
};

const EVENT_NUM_MARKS = ["", "1️⃣", "2️⃣", "3️⃣", "4️⃣"] as const;
const PAST_WINDOW_DAYS = 7;
const FUTURE_WINDOW_DAYS = 28;

export const utcDay = (date: ChronicleDay): number => Date.UTC(date.year, date.month - 1, date.day);

export const dayDelta = (from: ChronicleDay, to: ChronicleDay): number =>
  Math.round((utcDay(to) - utcDay(from)) / 86_400_000);

export const parseChronicleDate = (text: string): ChronicleDay | null => {
  const match = text.trim().match(/^([A-Za-z]+)\.?\s+(\d{1,2}),\s+(\d{4})$/);
  const monthName = match?.[1];
  const dayText = match?.[2];
  const yearText = match?.[3];
  if (!monthName || !dayText || !yearText) {
    return null;
  }
  const month = MONTHS[monthName.slice(0, 3).toLowerCase()];
  const day = Number(dayText);
  const year = Number(yearText);
  if (!month || day < 1 || day > 31) {
    return null;
  }
  return { year, month, day };
};

const asEventNum = (value: string): 1 | 2 | 3 | 4 | null => {
  const num = Number(value);
  return num === 1 || num === 2 || num === 3 || num === 4 ? num : null;
};

const field = (row: Readonly<Record<string, string>>, key: string): string => row[key] ?? "";

export const parseNpcProjectEvent = (row: Readonly<Record<string, string>>): NpcProjectEvent | null => {
  const eventNum = asEventNum(field(row, "Event Num"));
  const eventDate = parseChronicleDate(field(row, "Event Date"));
  const startDate = parseChronicleDate(field(row, "Start Date"));
  const endDate = parseChronicleDate(field(row, "End Date"));
  const projectKey = field(row, "Project Key");
  const ownerKey = field(row, "Owner Key");
  if (!eventNum || !eventDate || !startDate || !endDate || !projectKey || !ownerKey) {
    return null;
  }
  return {
    projectKey,
    ownerKey,
    eventNum,
    eventDateText: field(row, "Event Date"),
    eventDate,
    eventSummary: field(row, "Event Summary"),
    eventDescription: field(row, "Event Description"),
    lead: field(row, "The Lead"),
    potentialEncounter: field(row, "Potential Encounter"),
    areasOfFocus: field(row, "Areas of Focus"),
    projectGoal: field(row, "Project Goal"),
    ambitionServed: field(row, "Ambition Served"),
    rewardsForLooting: field(row, "Rewards for Looting"),
    meansOfHijacking: field(row, "Means of Hijacking"),
    afterCompletion: field(row, "After Completion"),
    projectNotes: field(row, "Project Notes"),
    startDateText: field(row, "Start Date"),
    startDate,
    endDateText: field(row, "End Date"),
    endDate
  };
};

export const parseNpcProjectEvents = (rows: readonly Readonly<Record<string, string>>[]): readonly NpcProjectEvent[] =>
  rows.flatMap((row) => {
    const event = parseNpcProjectEvent(row);
    return event ? [event] : [];
  });

export const groupNpcProjects = (events: readonly NpcProjectEvent[]): ReadonlyMap<string, NpcProject> => {
  const grouped = new Map<string, NpcProjectEvent[]>();
  for (const event of events) {
    const list = grouped.get(event.projectKey) ?? [];
    list.push(event);
    grouped.set(event.projectKey, list);
  }
  const projects = new Map<string, NpcProject>();
  for (const [projectKey, list] of grouped) {
    const ordered = [...list].sort((a, b) => a.eventNum - b.eventNum);
    const first = ordered[0];
    if (!first) {
      continue;
    }
    projects.set(projectKey, {
      projectKey,
      ownerKey: first.ownerKey,
      projectGoal: first.projectGoal,
      ambitionServed: first.ambitionServed,
      rewardsForLooting: first.rewardsForLooting,
      meansOfHijacking: first.meansOfHijacking,
      afterCompletion: first.afterCompletion,
      projectNotes: first.projectNotes,
      startDateText: first.startDateText,
      startDate: first.startDate,
      endDateText: first.endDateText,
      endDate: first.endDate,
      events: ordered
    });
  }
  return projects;
};

export const eventsInPresentWindow = (
  events: readonly NpcProjectEvent[],
  presentDay: ChronicleDay | null
): readonly NpcProjectEvent[] => {
  if (!presentDay) {
    return [];
  }
  return events
    .filter((event) => {
      const delta = dayDelta(presentDay, event.eventDate);
      return delta >= -PAST_WINDOW_DAYS && delta <= FUTURE_WINDOW_DAYS;
    })
    .sort((a, b) => {
      const byDate = utcDay(a.eventDate) - utcDay(b.eventDate);
      if (byDate !== 0) {
        return byDate;
      }
      if (a.eventNum !== b.eventNum) {
        return a.eventNum - b.eventNum;
      }
      return a.projectKey.localeCompare(b.projectKey);
    });
};

export const projectDie = (start: ChronicleDay, end: ChronicleDay, presentDay: ChronicleDay): number => {
  const duration = dayDelta(start, end);
  if (duration <= 0) {
    return dayDelta(presentDay, end) > 0 ? 10 : 0;
  }
  if (dayDelta(presentDay, start) > 0) {
    return 10;
  }
  if (dayDelta(presentDay, end) <= 0) {
    return 0;
  }
  const elapsed = dayDelta(start, presentDay);
  const tenths = Math.floor((elapsed / duration) * 10);
  return Math.max(0, Math.min(10, 10 - tenths));
};

/** True when the event date is more than one day before present day. */
export const eventFiredMoreThanOneDayAgo = (
  eventDate: ChronicleDay,
  presentDay: ChronicleDay
): boolean => dayDelta(presentDay, eventDate) < -1;

export const eventTiming = (
  events: readonly NpcProjectEvent[],
  presentDay: ChronicleDay
): ReadonlyMap<number, "past" | "next" | "later"> => {
  const next = events.find((event) => dayDelta(presentDay, event.eventDate) >= 0);
  return new Map(events.map((event) => {
    if (dayDelta(presentDay, event.eventDate) < 0) {
      return [event.eventNum, "past"] as const;
    }
    if (next && event.eventNum === next.eventNum) {
      return [event.eventNum, "next"] as const;
    }
    return [event.eventNum, "later"] as const;
  }));
};

export const ownerDisplayName = (
  ownerKey: string,
  names: ReadonlyMap<string, string>
): string => names.get(ownerKey) ?? ownerKey;

export const ownerInitials = (
  ownerKey: string,
  initials: ReadonlyMap<string, string>
): string => initials.get(ownerKey) || ownerKey;

export const eventNumMark = (eventNum: 1 | 2 | 3 | 4): string => EVENT_NUM_MARKS[eventNum];

export const mergeDueList = (
  pcProjects: readonly Project[],
  npcEvents: readonly NpcProjectEvent[]
): readonly DueListRow[] => {
  const rows: DueListRow[] = [
    ...pcProjects.flatMap((project) => {
      const end = project.derived.endDate;
      return end ? [{ kind: "pc" as const, date: end, project }] : [];
    }),
    ...npcEvents.map((event) => ({ kind: "npc" as const, date: event.eventDate, event }))
  ];
  return rows.sort((a, b) => {
    const byDate = utcDay(a.date) - utcDay(b.date);
    if (byDate !== 0) {
      return byDate;
    }
    if (a.kind !== b.kind) {
      return a.kind === "pc" ? -1 : 1;
    }
    if (a.kind === "npc" && b.kind === "npc") {
      if (a.event.eventNum !== b.event.eventNum) {
        return a.event.eventNum - b.event.eventNum;
      }
      return a.event.projectKey.localeCompare(b.event.projectKey);
    }
    if (a.kind === "pc" && b.kind === "pc") {
      return a.project.id.localeCompare(b.project.id);
    }
    return 0;
  });
};

export const presentDayFromClock = (
  clockDay: { readonly year: number; readonly month: number; readonly day: number } | undefined,
  projectDay: ProjectDate | null | undefined
): ChronicleDay | null => {
  if (projectDay) {
    return projectDay;
  }
  if (clockDay) {
    return { year: clockDay.year, month: clockDay.month, day: clockDay.day };
  }
  return null;
};

let npcEventsRequest: Promise<NpcProjectEventsPayload> | null = null;

export type NpcProjectOwner = { readonly key: string; readonly fullName: string; readonly initials: string };

export type AreaOfFocus = { readonly label: string; readonly key: string };

export type NpcProjectEventsPayload = {
  readonly events: readonly NpcProjectEvent[];
  readonly owners: readonly NpcProjectOwner[];
  readonly areasOfFocus: readonly AreaOfFocus[];
};

export const eventHasAreaOfFocus = (event: NpcProjectEvent, key: string): boolean =>
  event.areasOfFocus.split(",").map((part) => part.trim()).includes(key);

/** True when the event lists at least one Area of Focus key from the active export catalog. */
export const eventCoveredByActiveAreas = (
  event: NpcProjectEvent,
  areas: readonly AreaOfFocus[]
): boolean => {
  const keys = new Set(areas.map((area) => area.key));
  return event.areasOfFocus.split(",").map((part) => part.trim()).some((key) => keys.has(key));
};

export const fetchNpcProjectEvents = (): Promise<NpcProjectEventsPayload> => {
  npcEventsRequest ??= fetch("/api/chronicle-exports").then(async (response) => {
    if (!response.ok) {
      throw new Error(`NPC project events failed to load (${response.status}).`);
    }
    const body = await response.json() as {
      npcProjectEvents?: readonly Readonly<Record<string, string>>[];
      npcProjectOwners?: readonly NpcProjectOwner[];
      areasOfFocus?: readonly AreaOfFocus[];
    };
    return {
      events: parseNpcProjectEvents(body.npcProjectEvents ?? []),
      owners: body.npcProjectOwners ?? [],
      areasOfFocus: body.areasOfFocus ?? []
    };
  }).catch((error: unknown) => {
    npcEventsRequest = null;
    throw error;
  });
  return npcEventsRequest;
};
