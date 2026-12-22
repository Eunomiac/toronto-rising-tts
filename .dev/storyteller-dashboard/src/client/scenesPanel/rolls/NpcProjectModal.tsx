import { createPortal } from "react-dom";
import { useState, type ReactElement } from "react";
import {
  eventNumMark,
  eventTiming,
  ownerDisplayName,
  projectDie,
  type ChronicleDay,
  type NpcProject
} from "./npcProjectEvents";

type Props = {
  readonly project: NpcProject;
  readonly presentDay: ChronicleDay;
  readonly ownerNames: ReadonlyMap<string, string>;
  readonly openEventNum?: number;
  readonly onClose: () => void;
};

const nextEventNum = (
  events: NpcProject["events"],
  timing: ReadonlyMap<number, "past" | "next" | "later">
): number | undefined => events.find((event) => timing.get(event.eventNum) === "next")?.eventNum;

export const NpcProjectModal = ({ project, presentDay, ownerNames, openEventNum, onClose }: Props): ReactElement => {
  const timing = eventTiming(project.events, presentDay);
  const die = projectDie(project.startDate, project.endDate, presentDay);
  const owner = ownerDisplayName(project.ownerKey, ownerNames);
  const upcoming = nextEventNum(project.events, timing);
  const initiallyOpen = openEventNum ?? upcoming;
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(
    () => new Set(initiallyOpen === undefined ? [] : [initiallyOpen])
  );
  const root = typeof document !== "undefined" ? document.getElementById("modal-root") : null;
  const toggle = (eventNum: number): void => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(eventNum)) {
        next.delete(eventNum);
      } else {
        next.add(eventNum);
      }
      return next;
    });
  };
  const body = (
    <div
      className="modal-backdrop npc-project-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <article className="npc-project-modal" role="dialog" aria-modal="true" aria-label={`${owner} project`}>
        <header className="npc-project-modal-header">
          <p className="npc-project-kicker">NPC Project</p>
          <h2>{owner}</h2>
          <p className="npc-project-goal">{project.projectGoal}</p>
        </header>
        <div className="npc-project-modal-body">
          <section className="npc-project-details">
            <p><span>Ambition Served</span>{project.ambitionServed}</p>
            <p><span>Project Notes</span>{project.projectNotes}</p>
            <div className="npc-project-span-row">
              <p className="npc-project-span">
                <span>Duration</span>
                {project.startDateText} — {project.endDateText}
              </p>
              <p className="npc-project-die"><span>Project Die</span>{die}</p>
            </div>
          </section>
          <ol className="npc-project-events">
            {project.events.map((event) => {
              const state = timing.get(event.eventNum) ?? "later";
              const open = expanded.has(event.eventNum);
              return (
                <li key={event.eventNum} className={`npc-project-event is-${state}${open ? " is-open" : ""}`}>
                  <button
                    type="button"
                    className="npc-project-event-toggle"
                    aria-expanded={open}
                    onClick={() => toggle(event.eventNum)}
                  >
                    <span className="npc-project-event-num">{eventNumMark(event.eventNum)}</span>
                    <span className="npc-project-event-summary">{event.eventSummary}</span>
                    <span className="npc-project-event-date">{event.eventDateText}</span>
                  </button>
                  {open && (
                    <div className="npc-project-event-body">
                      <p className="npc-project-event-text">{event.eventDescription}</p>
                      <p><span>The Lead</span>{event.lead}</p>
                      <p><span>Potential Encounter</span>{event.potentialEncounter}</p>
                      <p><span>Areas of Focus</span>{event.areasOfFocus}</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <footer className="npc-project-after">
            <section>
              <span>Rewards for Looting</span>
              <p>{project.rewardsForLooting}</p>
            </section>
            <section>
              <span>Means of Hijacking</span>
              <p>{project.meansOfHijacking}</p>
            </section>
            <section>
              <span>After Completion</span>
              <p>{project.afterCompletion}</p>
            </section>
          </footer>
        </div>
      </article>
    </div>
  );
  return root ? createPortal(body, root) : body;
};
