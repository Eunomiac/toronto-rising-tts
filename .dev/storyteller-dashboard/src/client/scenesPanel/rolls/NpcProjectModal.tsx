import { createPortal } from "react-dom";
import type { ReactElement } from "react";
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
  readonly onClose: () => void;
};

export const NpcProjectModal = ({ project, presentDay, ownerNames, onClose }: Props): ReactElement => {
  const timing = eventTiming(project.events, presentDay);
  const die = projectDie(project.startDate, project.endDate, presentDay);
  const owner = ownerDisplayName(project.ownerKey, ownerNames);
  const root = typeof document !== "undefined" ? document.getElementById("modal-root") : null;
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
            <p className="npc-project-span">
              <span>Duration</span>
              {project.startDateText} — {project.endDateText}
            </p>
            <p className="npc-project-die"><span>Project Die</span>{die}</p>
          </section>
          <ol className="npc-project-events">
            {project.events.map((event) => {
              const state = timing.get(event.eventNum) ?? "later";
              return (
                <li key={event.eventNum} className={`npc-project-event is-${state}`}>
                  <header>
                    <span className="npc-project-event-num">{eventNumMark(event.eventNum)}</span>
                    <span>{event.eventDateText}</span>
                  </header>
                  <h3>{event.eventSummary}</h3>
                  <p className="npc-project-event-text">{event.eventDescription}</p>
                  <p><span>The Lead</span>{event.lead}</p>
                  <p><span>Areas of Focus</span>{event.areasOfFocus}</p>
                </li>
              );
            })}
          </ol>
          <footer className="npc-project-after">
            <span>After Completion</span>
            <p>{project.afterCompletion}</p>
          </footer>
        </div>
      </article>
    </div>
  );
  return root ? createPortal(body, root) : body;
};
