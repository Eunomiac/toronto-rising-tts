import { ProjectBroadcastType } from "./ProjectBroadcastType";
import {
  characterLabel,
  isCharacterKey,
  isStoryteller,
  ST_STRIP_CHARACTERS,
  type CompanionUser,
} from "./identity";
import { LaunchHoldAbandon } from "./LaunchRollOverlay";
import { formatLaunchResultHeadline, type LaunchRollOutcome } from "./launchRoll";

function projectOwnerFullName(ownerKey: string) {
  if (!isCharacterKey(ownerKey)) return ownerKey;
  return ST_STRIP_CHARACTERS.find((character) => character.key === ownerKey)?.label
    ?? characterLabel(ownerKey);
}

/**
 * Post-Complications failure: roll-result chrome without the dice tray.
 * Only Abandon — Retry / Complicate are not offered after a Deck attempt.
 */
export function ComplicationsFailedModal({
  title,
  ownerKey,
  viewer,
  margin,
  busy = false,
  onAbandon,
  onClose,
}: {
  title: string;
  ownerKey: string;
  viewer: CompanionUser;
  margin: number;
  busy?: boolean;
  onAbandon: () => void;
  onClose: () => void;
}) {
  const outcome: LaunchRollOutcome = {
    dice: [],
    pairedCrit: [],
    poolSize: 0,
    difficulty: 0,
    successes: 0,
    tens: 0,
    margin: Math.floor(margin),
    label: "Failure",
    hasCriticalPair: false,
  };
  const headline = formatLaunchResultHeadline(outcome);

  return (
    <div className="launch-roll-backdrop" role="presentation">
      <div
        className="launch-roll launch-roll--done"
        data-note-surface="project-modal-complications-failed"
        role="dialog"
        aria-modal="true"
        aria-labelledby="complications-failed-title"
      >
        <header className="launch-roll__header">
          <div className="project-modal__title-stack">
            <h2 id="complications-failed-title">{title || "Launch"}</h2>
            {isCharacterKey(ownerKey) && (isStoryteller(viewer) || viewer !== ownerKey) ? (
              <p className="project-modal__owner-subheader">
                {`(Project Owner: ${projectOwnerFullName(ownerKey)})`}
              </p>
            ) : null}
          </div>
          <ProjectBroadcastType />
          <button
            type="button"
            className="project-modal__close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div className="launch-roll__body">
          <aside
            className="launch-roll__summary launch-roll__summary--fail"
            aria-live="polite"
          >
            <div className="launch-roll__summary-inner">
              <p className="launch-roll__headline">{headline}</p>
            </div>
          </aside>
        </div>

        <footer className="launch-roll__actions">
          <LaunchHoldAbandon disabled={busy} onComplete={onAbandon} />
        </footer>
      </div>
    </div>
  );
}
