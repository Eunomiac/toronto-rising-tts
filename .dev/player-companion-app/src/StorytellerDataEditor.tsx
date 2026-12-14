import { useMemo, useState } from "react";
import { HoldButton } from "./HoldButton";
import type { LibrarySession, ProjectDraft } from "./sessions";
import { endDateFrom, emptyProjectDraft, requiredStake } from "./sessions";

export type DataEditorTint = "base" | "red" | "orange" | "blue" | "yellow" | "green";

const TINT_COLOR: Record<DataEditorTint, string> = {
  base: "#DDDDDD",
  red: "#FF3E48",
  orange: "#FFAE3E",
  blue: "#3E85FF",
  yellow: "#FFEC3E",
  green: "#79F3B8",
};

export type DataEditorValidation = {
  tint: DataEditorTint;
  message: string;
  syncedDraft?: ProjectDraft;
  parsed?: Record<string, unknown>;
};

export function validateProjectJson(
  text: string,
  baseline: LibrarySession,
): DataEditorValidation {
  if (text.trim() === JSON.stringify(sessionEditorPayload(baseline), null, 2).trim()) {
    return { tint: "base", message: "" };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      tint: "red",
      message: error instanceof Error ? error.message : "Invalid JSON",
    };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { tint: "orange", message: "Root value must be a JSON object." };
  }
  const row = parsed as Record<string, unknown>;
  if (row.id && row.id !== baseline.id) {
    return { tint: "orange", message: "Cannot change project id." };
  }
  const draftRaw = (row.draft && typeof row.draft === "object" ? row.draft : row) as Record<string, unknown>;
  const owner = baseline.charKey === "npc" || !baseline.charKey ? null : baseline.charKey;
  const draft = {
    ...emptyProjectDraft(String(draftRaw.title ?? baseline.draft?.title ?? ""), owner),
    ...(baseline.draft ?? {}),
    ...draftRaw,
  } as ProjectDraft;

  if (!draft.title?.trim()) {
    return { tint: "orange", message: "title is required." };
  }

  const end = endDateFrom(draft);
  const baselineEnd = baseline.draft ? endDateFrom(baseline.draft) : null;
  const incrementChanged =
    draft.incrementNum !== baseline.draft?.incrementNum
    || draft.incrementUnit !== baseline.draft?.incrementUnit
    || draft.projectDieModifier !== baseline.draft?.projectDieModifier
    || JSON.stringify(draft.startDate) !== JSON.stringify(baseline.draft?.startDate);
  if (incrementChanged && end && baselineEnd && JSON.stringify(end) !== JSON.stringify(baselineEnd)) {
    return {
      tint: "blue",
      message: "Derived end date is out of sync with duration fields. Click Sync to recalculate.",
      syncedDraft: draft,
      parsed: row,
    };
  }

  const margin = typeof row.finalTotal === "number" ? row.finalTotal : baseline.finalTotal ?? 0;
  try {
    requiredStake(draft, margin ?? 0);
  } catch {
    return { tint: "yellow", message: "Stake-related fields need manual review." };
  }

  return { tint: "green", message: "Changes ready to Apply.", parsed: row, syncedDraft: draft };
}

export function sessionEditorPayload(session: LibrarySession): Record<string, unknown> {
  return {
    id: session.id,
    charKey: session.charKey,
    ownerKind: session.ownerKind ?? (session.charKey === "npc" ? "npc" : "pc"),
    npcOwnerKey: session.npcOwnerKey,
    npcOwnerLabel: session.npcOwnerLabel,
    visibilityByPc: session.visibilityByPc,
    partialPresentation: session.partialPresentation,
    stage: session.stage,
    status: session.status,
    finalTotal: session.finalTotal,
    subject: session.subject,
    draft: session.draft,
    finalizedDeckQueue: session.finalizedDeckQueue,
  };
}

export function StorytellerDataEditor({
  session,
  initialText,
  busy,
  onClose,
  onReturn,
  onApply,
  onRevert,
  onTextPersist,
}: {
  session: LibrarySession;
  initialText: string;
  busy: boolean;
  onClose: () => void;
  onReturn: () => void;
  onApply: (payload: Record<string, unknown>) => Promise<void>;
  onRevert: () => void;
  onTextPersist: (text: string) => void;
}) {
  const [text, setText] = useState(initialText);
  const validation = useMemo(() => validateProjectJson(text, session), [text, session]);
  const color = TINT_COLOR[validation.tint];

  return (
    <div className="project-modal-backdrop" role="presentation">
      <div
        className="project-modal project-modal--roomy project-modal--admin-editor"
        data-note-surface="project-modal-admin-editor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-editor-title"
      >
        <header className="project-modal__header">
          <h2 id="admin-editor-title">Project Data Editor</h2>
          <button type="button" className="project-modal__close" aria-label="Close" disabled={busy} onClick={onClose}>
            ×
          </button>
        </header>
        <div className="project-modal__body">
          <textarea
            className="project-admin-editor__textarea"
            spellCheck={false}
            value={text}
            disabled={busy}
            style={{ color, background: "#141414" }}
            onChange={(event) => {
              setText(event.target.value);
              onTextPersist(event.target.value);
            }}
            onBlur={() => onTextPersist(text)}
          />
          {validation.message ? (
            <p className="project-admin-editor__error" style={{ color }}>{validation.message}</p>
          ) : null}
        </div>
        <footer className="project-modal__actions project-modal__actions--admin">
          <button
            type="button"
            className="project-modal__btn project-modal__btn--gold"
            disabled={busy || validation.tint !== "blue" || !validation.syncedDraft}
            onClick={() => {
              if (!validation.syncedDraft) return;
              const next = JSON.stringify(
                { ...sessionEditorPayload(session), draft: validation.syncedDraft },
                null,
                2,
              );
              setText(next);
              onTextPersist(next);
            }}
          >
            Sync
          </button>
          <button
            type="button"
            className="project-modal__btn project-modal__btn--gold"
            disabled={busy || validation.tint !== "green" || !validation.parsed}
            onClick={() => {
              if (!validation.parsed) return;
              void onApply(validation.parsed);
            }}
          >
            Apply
          </button>
          <HoldButton label="Revert" tone="gold" disabled={busy} onComplete={onRevert} />
          <button
            type="button"
            className="project-modal__btn project-modal__btn--gold"
            disabled={busy || validation.tint !== "base"}
            onClick={onReturn}
          >
            Return
          </button>
        </footer>
      </div>
    </div>
  );
}
