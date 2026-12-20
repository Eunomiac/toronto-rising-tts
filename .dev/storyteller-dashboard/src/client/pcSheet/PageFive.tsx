import { useCallback, useEffect, useState, type ReactElement } from "react";
import { DotLine } from "./DotLine.js";
import { sheetArtUrl } from "./layout.js";
import type { DotFill, DotSlot } from "./paint.js";
import type { PageContext } from "./pages.js";
import { ProjectEditor } from "./ProjectEditor.js";
import {
  COTERIE,
  displayStakes,
  draftFromProject,
  emptyProjectsSnapshot,
  formatProjectIncrementLabel,
  MAX_SCOPE,
  PHASE,
  projectsForSource,
  stakeClass,
  stakeLabel,
  type Project,
  type ProjectsSnapshot,
  type StakeClass
} from "./projects.js";
import { fetchProjectsSnapshot, readProjectsSnapshotFromPush } from "./projectsBridge.js";
import { subscribeTtsEvents } from "../ttsEvents.js";

const STAKE_DOT: Record<StakeClass, DotFill> = {
  self: "dot_white",
  coterie: "dot_yellow",
  other: "dot_grey"
};

const filledDots = (count: number, image: DotFill): DotSlot[] =>
  Array.from({ length: count }, () => ({ active: true, image }));

const INCREMENT_TEXT = (snapshot: ProjectsSnapshot, project: Project): string => {
  const label = formatProjectIncrementLabel(project.increment, project.incrementNum, snapshot.increments);
  return label ? `(Increments ${label})` : "";
};

const ProjectCard = ({
  project,
  snapshot,
  viewerKey,
  onOpen
}: {
  readonly project: Project;
  readonly snapshot: ProjectsSnapshot;
  readonly viewerKey: string;
  readonly onOpen: (project: Project) => void;
}): ReactElement => {
  const scope = Math.max(0, Math.min(MAX_SCOPE, project.scope ?? 0));
  const crit = project.launchRollResult === "criticalWin";
  const win = project.launchRollResult === "win";
  const die = project.derived.die;
  return (
    <div
      role="button"
      tabIndex={0}
      className={`pc-proj-card phase-${project.phase}`}
      title="View project (edit on Player Companion)"
      onClick={() => onOpen(project)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(project);
        }
      }}
    >
      <div className="pc-proj-header">
        <span className="pc-proj-scope" aria-label={`Scope ${scope}`}>
          <DotLine slots={filledDots(scope, "dot_yellow")} />
        </span>
        <span className="pc-proj-goal">{project.goal || "(no goal yet)"}</span>
      </div>
      {die !== null ? (
        <img className="pc-proj-die" src={sheetArtUrl(`project_die_${Math.max(0, Math.min(10, die))}`)} alt={`Project die ${die}`} />
      ) : null}
      {win || crit ? (
        <span className="pc-proj-result">
          <img src={sheetArtUrl(crit ? "project_crit" : "project_win")} alt={crit ? "Critical Win" : "Win"} />
          {win ? <b>+{project.launchRollMargin ?? 0}</b> : null}
        </span>
      ) : null}
      {!crit ? (
        <ul className="pc-proj-stakes">
          {displayStakes(project).map((row, i) => {
            const cls = stakeClass(row, viewerKey);
            return (
              <li key={i} className={cls}>
                <span>{stakeLabel(row)}</span>
                <DotLine slots={filledDots(Math.min(5, row.qty), STAKE_DOT[cls])} />
              </li>
            );
          })}
        </ul>
      ) : <span className="pc-proj-stakes" />}
      <div className="pc-proj-dates">
        <span className="start">{project.derived.startText}</span>
        <span className="start">—</span>
        <span>{project.derived.endText}</span>
        <span className="increment">{INCREMENT_TEXT(snapshot, project)}</span>
      </div>
      {project.phase !== PHASE.inProgress && project.phase !== PHASE.complete ? (
        <span className="pc-proj-phase">{project.derived.autoPhase === PHASE.postLaunch && project.derived.beginEligible ? "Ready to Launch" : "Setting up"}</span>
      ) : null}
    </div>
  );
};

export const PageFive = ({ ctx }: { readonly ctx: PageContext }): ReactElement => {
  const [snapshot, setSnapshot] = useState<ProjectsSnapshot>(() => emptyProjectsSnapshot());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coterie, setCoterie] = useState(false);
  const [viewing, setViewing] = useState<Project | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      setSnapshot(await fetchProjectsSnapshot());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, ctx.seat.color]);

  useEffect(() => subscribeTtsEvents((event) => {
    if (event.topic === "reload") {
      void load();
      return;
    }
    if (event.topic !== "projects") return;
    void readProjectsSnapshotFromPush(event.data)
      .then((next) => {
        setSnapshot(next);
        setError(null);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : String(err));
      });
  }), [load]);

  const viewerKey = coterie ? COTERIE : ctx.seat.charKey;
  const projects = snapshot.ok ? projectsForSource(snapshot, viewerKey) : [];

  return (
    <article className={`pc-page pc-sheet-page pc-page-five ${ctx.side}`}>
      <div className="pc-divider">
        <h3 className="pc-section-title">Projects</h3>
        <div className="pc-divider-actions">
          <button type="button" className={`pc-add-text${coterie ? " active" : ""}`} onClick={() => setCoterie((v) => !v)}>
            {coterie ? "Coterie ✓" : "Coterie"}
          </button>
          <button type="button" className="pc-add-text" disabled={loading} onClick={() => void load()}>
            {loading ? "…" : "Refresh"}
          </button>
        </div>
      </div>
      <p className="pc-proj-present">
        Ongoing projects mirrored from the Player Companion (edit there). Committed stakes show on Page 3.
      </p>
      {snapshot.presentDayText ? <p className="pc-proj-present">Present day: {snapshot.presentDayText}</p> : null}
      {error ? <p className="pc-sheet-error">{error}</p> : null}
      <div className="pc-proj-list">
        {projects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            snapshot={snapshot}
            viewerKey={viewerKey}
            onOpen={setViewing}
          />
        ))}
      </div>
      {viewing ? (
        <ProjectEditor
          snapshot={snapshot}
          project={viewing}
          initial={draftFromProject(viewing)}
          readOnly
          onSnapshot={setSnapshot}
          onClose={() => setViewing(null)}
        />
      ) : null}
    </article>
  );
};
