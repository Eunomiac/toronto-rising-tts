import { ProjectBroadcastType } from "./ProjectBroadcastType";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  characterLabel,
  CHARACTERS,
  isCharacterKey,
  ST_STRIP_CHARACTERS,
  type CharacterKey,
  type CompanionUser,
} from "./identity";
import { HoldButton } from "./HoldButton";
import {
  createNpcProject,
  emptyProjectDraft,
  endDateFrom,
  patchProject,
  projectAction,
  removeProjectQueueEffect,
  requiredStake,
  type LibrarySession,
  type ProjectDraft,
  type ProjectStakeRow,
} from "./sessions";
import { projectCommittedStake } from "../worker/sessions";
import {
  sessionEditorPayload,
  StorytellerDataEditor,
} from "./StorytellerDataEditor";
import {
  defaultVisibility,
  isNpcLibrarySession,
  RESULT_LABELS,
  type AdminModalMode,
  type NpcOwnerOption,
  type VisibilityMode,
} from "./storytellerAdminTypes";
import type { ChronicleSnapshot } from "./chronicleSnapshot";
import {
  AdvantageSelectOptions,
  mapAdvantagesWithLibraryFree,
  ratedSkillOptions,
  skillOptionStyle,
} from "./projectAdvantageSelect";
import {
  buildNpcPartialPlayerUi,
  draftFromNpcPartialPresentation,
  emptyNpcPartialPresentation,
  presentationHasAuthoredContent,
  seedNpcPartialFromDraft,
  type NpcPartialPresentation,
  type NpcPartialStakeRow,
} from "./npcPartialPresentation";

const INCREMENT_UNITS = ["days", "weeks", "fortnights", "months", "seasons", "years", "decades"] as const;
const SHORT_MONTHS = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "Jun.", "Jul.", "Aug.", "Sep.", "Oct.", "Nov.", "Dec."];

function formatDate(date: { year: number; month: number; day: number } | null | undefined): string {
  if (!date) return "—";
  return `${SHORT_MONTHS[date.month - 1] ?? date.month} ${date.day}, ${date.year}`;
}

function ownerFullName(key: CharacterKey) {
  return ST_STRIP_CHARACTERS.find((row) => row.key === key)?.label ?? characterLabel(key);
}

function cloneSession(session: LibrarySession): LibrarySession {
  return structuredClone(session);
}

function resolveNpcLabel(input: string, owners: NpcOwnerOption[]): { key?: string; label: string } {
  const trimmed = input.trim();
  if (!trimmed) return { label: "" };
  const byKey = owners.find((owner) => owner.key === trimmed);
  if (byKey) return { key: byKey.key, label: byKey.fullName };
  const byName = owners.find((owner) => owner.fullName.toLowerCase() === trimmed.toLowerCase());
  if (byName) return { key: byName.key, label: byName.fullName };
  return { label: trimmed };
}

function stakeRowLabel(row: ProjectStakeRow): string {
  if (row.customLabel?.trim()) return row.customLabel.trim();
  if (row.name && row.focus) return `${row.name}: ${row.focus}`;
  return row.name || "Stake";
}

export function StorytellerAdminModal({
  session,
  mode,
  token,
  user: _user,
  npcOwners,
  chronicle = null,
  librarySessions = [],
  createMode = false,
  busy,
  onBusy,
  onError,
  onClose,
  onRefresh,
  onCreated,
  renderPlayerPreview,
}: {
  session: LibrarySession | null;
  mode: AdminModalMode;
  token: string;
  user: CompanionUser;
  npcOwners: NpcOwnerOption[];
  chronicle?: ChronicleSnapshot | null;
  librarySessions?: readonly LibrarySession[];
  createMode?: boolean;
  busy: boolean;
  onBusy: (value: boolean) => void;
  onError: (message: string | null) => void;
  onClose: () => void;
  onRefresh: () => Promise<LibrarySession | null>;
  onCreated?: (row: LibrarySession) => void;
  /** Renders the Partial face the way a player sees it; the node must dismiss via `onClose`. */
  renderPlayerPreview?: (row: LibrarySession, viewer: CharacterKey, onClose: () => void) => ReactNode;
}) {
  const npc = mode !== "pc";
  const pcOwner = session && isCharacterKey(session.charKey) ? session.charKey : null;
  const skills = ratedSkillOptions(pcOwner ? chronicle?.pcs?.[pcOwner] : null);
  const pcAdvantages = pcOwner
    ? mapAdvantagesWithLibraryFree(chronicle?.advantages?.[pcOwner] ?? [], {
      librarySessions,
      stakerKey: pcOwner,
      coterie: false,
      excludeSessionId: session?.id,
      presentDay: chronicle?.presentDay,
    })
    : [];
  const coterieAdvantages = pcOwner
    ? mapAdvantagesWithLibraryFree(chronicle?.advantages?.coterie ?? [], {
      librarySessions,
      stakerKey: pcOwner,
      coterie: true,
      excludeSessionId: session?.id,
      presentDay: chronicle?.presentDay,
    })
    : [];
  const [draft, setDraft] = useState<ProjectDraft>(() =>
    session?.draft ?? emptyProjectDraft("", null),
  );
  const [npcOwnerInput, setNpcOwnerInput] = useState(
    () => session?.npcOwnerKey || session?.npcOwnerLabel || "",
  );
  const [resultLabel, setResultLabel] = useState(
    () => session?.subject.result || session?.draft?.launchOutcome?.label || "Win",
  );
  const [margin, setMargin] = useState(() =>
    String(session?.finalTotal ?? session?.subject.margin ?? session?.draft?.launchOutcome?.margin ?? 0),
  );
  const [visibility, setVisibility] = useState(() => ({
    ...defaultVisibility(),
    ...(session?.visibilityByPc ?? {}),
  }));
  const [editingPartial, setEditingPartial] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [partial, setPartial] = useState<NpcPartialPresentation>(() =>
    session?.partialPresentation ?? emptyNpcPartialPresentation(),
  );
  const [otherText, setOtherText] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorText, setEditorText] = useState("");
  const [npcStakeName, setNpcStakeName] = useState("");
  const [npcStakeQty, setNpcStakeQty] = useState("");
  const [lateNpcName, setLateNpcName] = useState("");
  const [lateNpcAdvantage, setLateNpcAdvantage] = useState("");
  const [lateNpcQty, setLateNpcQty] = useState("1");
  const [partialStakeLabel, setPartialStakeLabel] = useState("");
  const [partialStakeQty, setPartialStakeQty] = useState("");
  const snapshot = useRef(session ? cloneSession(session) : null);
  const saveTimer = useRef<number | undefined>(undefined);
  const liveId = useRef(session?.id ?? null);
  const draftRef = useRef(draft);
  const partialRef = useRef(partial);
  const resultLabelRef = useRef(resultLabel);
  const marginRef = useRef(margin);
  const visibilityRef = useRef(visibility);
  const npcOwnerInputRef = useRef(npcOwnerInput);
  draftRef.current = draft;
  partialRef.current = partial;
  resultLabelRef.current = resultLabel;
  marginRef.current = margin;
  visibilityRef.current = visibility;
  npcOwnerInputRef.current = npcOwnerInput;

  useEffect(() => {
    if (!session) return;
    snapshot.current = cloneSession(session);
    liveId.current = session.id;
    setDraft(session.draft ?? emptyProjectDraft(
      "",
      session.charKey && isCharacterKey(session.charKey) ? session.charKey : null,
    ));
    setNpcOwnerInput(session.npcOwnerKey || session.npcOwnerLabel || "");
    setResultLabel(session.subject.result || session.draft?.launchOutcome?.label || "Win");
    setMargin(String(session.finalTotal ?? session.subject.margin ?? 0));
    setVisibility({ ...defaultVisibility(), ...(session.visibilityByPc ?? {}) });
    setPartial(session.partialPresentation ?? emptyNpcPartialPresentation());
    setEditingPartial(false);
    setPreviewOpen(false);
  }, [session?.id]);

  // The player view is built with the same helpers the Worker uses to redact a PARTIAL session.
  const partialPreview = useMemo(() => {
    if (!previewOpen || !session || !editingPartial) return null;
    const viewer = CHARACTERS.find(({ key }) => visibility[key] === "PARTIAL")?.key ?? CHARACTERS[0].key;
    const ui = buildNpcPartialPlayerUi(partial, draft, viewer);
    if (!ui) return null;
    const row: LibrarySession = {
      ...session,
      draft: draftFromNpcPartialPresentation(draft, partial, viewer),
      npcOwnerLabel: ui.hideOwner ? undefined : (ui.ownerLabel || session.npcOwnerLabel),
      subject: {
        ...session.subject,
        result: ui.resultText || undefined,
        playerLabel: ui.title || session.subject.playerLabel,
      },
      partialPlayerUi: ui,
      partialPresentation: undefined,
    };
    return { row, viewer };
  }, [previewOpen, session, editingPartial, partial, draft, visibility]);

  const RewardsField = editingPartial ? "div" : "label";
  const end = useMemo(() => endDateFrom(draft), [draft]);
  const marginNum = Number(margin);
  const required = Number.isFinite(marginNum) ? requiredStake(draft, marginNum) : 0;
  const committed = projectCommittedStake(draft, pcOwner ?? undefined);
  const queue = (session?.finalizedDeckQueue?.queue ?? []) as {
    id: string;
    helper?: string;
    broadcastMsg?: string;
    listDisplay?: string;
  }[];

  const ownerSource = npc
    ? (npcOwnerInput.trim() || session?.npcOwnerLabel || "NPC")
    : (pcOwner ?? "");
  const ownerStakeRows = draft.stakeRows.filter((row) => {
    if (!ownerSource) return false;
    return row.source === ownerSource
      || row.source === session?.npcOwnerLabel
      || row.source === session?.npcOwnerKey
      || (pcOwner != null && row.source === pcOwner);
  });

  const contributorKeys = useMemo(() => {
    const keys = new Set<CharacterKey>([
      ...draft.pcContributors,
      ...Object.keys(draft.requiredStakeMods).filter(isCharacterKey),
    ]);
    if (pcOwner) keys.add(pcOwner);
    return [...keys];
  }, [draft.pcContributors, draft.requiredStakeMods, pcOwner]);

  const flush = async (
    nextDraft: ProjectDraft,
    extra: Record<string, unknown> = {},
    nextPartial: NpcPartialPresentation = partialRef.current,
    opts: { quiet?: boolean } = {},
  ) => {
    if (!liveId.current || createMode) return;
    const quiet = Boolean(opts.quiet);
    // Quiet autosave must not flip `busy` — every Admin text field is disabled while busy,
    // which tears focus out of Goal/Title mid-keystroke after the debounce fires.
    if (!quiet) onBusy(true);
    onError(null);
    const marginValue = Number(marginRef.current);
    try {
      // Nest under `draft` so Stake-stage PATCHes are not mistaken for stake-board commits
      // (those also send stakeRows and previously swallowed Goal/Title).
      // Only attach Partial when authored — empty masks must not wipe a saved Partial.
      const includePartial = npc && presentationHasAuthoredContent(nextPartial);
      await patchProject(liveId.current, "storyteller", token, {
        draft: nextDraft,
        resultLabel: resultLabelRef.current,
        margin: Number.isFinite(marginValue) ? marginValue : 0,
        visibilityByPc: npc ? visibilityRef.current : undefined,
        npcOwnerLabel: npc ? resolveNpcLabel(npcOwnerInputRef.current, npcOwners).label : undefined,
        npcOwnerKey: npc ? resolveNpcLabel(npcOwnerInputRef.current, npcOwners).key : undefined,
        ...(includePartial ? { partialPresentation: nextPartial } : {}),
        ...extra,
      });
      await onRefresh();
    } catch (reason: unknown) {
      onError(reason instanceof Error ? reason.message : "Could not save.");
    } finally {
      if (!quiet) onBusy(false);
    }
  };

  const schedulePartialSave = (next: NpcPartialPresentation) => {
    partialRef.current = next;
    setPartial(next);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(
      () => void flush(draftRef.current, {}, partialRef.current, { quiet: true }),
      350,
    );
  };

  const enterPartialEditor = () => {
    const seeded = seedNpcPartialFromDraft(draft, {
      endLabel: formatDate(end),
      resultLabel,
      margin: Number.isFinite(marginNum) ? marginNum : 0,
      required,
      committed,
      ownerLabel: ownerSource,
      existing: partial,
    });
    partialRef.current = seeded;
    setPartial(seeded);
    setEditingPartial(true);
  };

  const scheduleSave = (nextDraft: ProjectDraft) => {
    draftRef.current = nextDraft;
    setDraft(nextDraft);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void flush(draftRef.current, {}, partialRef.current, { quiet: true });
    }, 400);
  };

  const update = <K extends keyof ProjectDraft>(key: K, value: ProjectDraft[K]) => {
    const next = { ...draftRef.current, [key]: value };
    scheduleSave(next);
  };

  const onCreateSave = async () => {
    onBusy(true);
    onError(null);
    try {
      const resolved = resolveNpcLabel(npcOwnerInput, npcOwners);
      if (!draft.title.trim()) throw new Error("Title is required.");
      if (!resolved.label) throw new Error("NPC owner is required.");
      if (!Number.isFinite(marginNum)) throw new Error("Margin is required.");
      const created = await createNpcProject(token, {
        title: draft.title.trim(),
        goal: draft.goal,
        npcOwnerKey: resolved.key,
        npcOwnerLabel: resolved.label,
        draft,
        resultLabel,
        margin: marginNum,
        visibilityByPc: visibility,
      });
      onCreated?.(created);
      onClose();
      await onRefresh();
    } catch (reason: unknown) {
      onError(reason instanceof Error ? reason.message : "Could not create the NPC project.");
    } finally {
      onBusy(false);
    }
  };

  const close = async () => {
    window.clearTimeout(saveTimer.current);
    if (createMode) {
      onClose();
      return;
    }
    await flush(draft, {}, partial);
    onClose();
  };

  const updatePartial = <K extends keyof NpcPartialPresentation>(
    key: K,
    value: NpcPartialPresentation[K],
  ) => {
    const next = { ...partial, [key]: value };
    if (key === "requiredText") next.requiredOverride = true;
    if (key === "committedText") next.committedOverride = true;
    schedulePartialSave(next);
  };

  const addPartialStakeRow = () => {
    const label = partialStakeLabel.trim();
    if (!label) return;
    const qtyRaw = partialStakeQty.trim();
    const qty = qtyRaw === "" ? null : Math.max(0, Math.floor(Number(qtyRaw) || 0));
    const row: NpcPartialStakeRow = {
      source: ownerSource || "NPC",
      name: "",
      focus: "",
      customLabel: label,
      qty,
    };
    schedulePartialSave({ ...partial, stakeRows: [...partial.stakeRows, row] });
    setPartialStakeLabel("");
    setPartialStakeQty("");
  };

  const removePartialStakeAt = (index: number) => {
    const removed = partial.stakeRows[index];
    const stakeRows = partial.stakeRows.filter((_, i) => i !== index);
    const source = removed?.source?.trim() ?? "";
    const stillHasSource = source
      && stakeRows.some((row) => row.source === source);
    const contributors = source && !stillHasSource
      ? partial.contributors.filter((name) => name !== source)
      : partial.contributors;
    schedulePartialSave({ ...partial, stakeRows, contributors });
  };

  const removePartialContributor = (name: string) => {
    schedulePartialSave({
      ...partial,
      contributors: partial.contributors.filter((entry) => entry !== name),
      stakeRows: partial.stakeRows.filter((row) => row.source !== name),
    });
  };

  const addPartialLateNpc = () => {
    const name = lateNpcName.trim();
    const advantage = lateNpcAdvantage.trim();
    const qtyRaw = lateNpcQty.trim();
    const qty = qtyRaw === "" ? null : Math.max(1, Math.floor(Number(qtyRaw) || 1));
    if (!name) return;
    const contributors = partial.contributors.includes(name)
      ? partial.contributors
      : [...partial.contributors, name];
    const stakeRows = advantage
      ? [...partial.stakeRows, {
        source: name,
        name: "",
        focus: "",
        customLabel: advantage,
        qty,
      } satisfies NpcPartialStakeRow]
      : partial.stakeRows;
    schedulePartialSave({ ...partial, contributors, stakeRows });
    setLateNpcName("");
    setLateNpcAdvantage("");
    setLateNpcQty("1");
  };

  const onRevert = async () => {
    const snap = snapshot.current;
    if (!snap || !liveId.current) return;
    onBusy(true);
    onError(null);
    try {
      await projectAction(liveId.current, "storyteller", token, "replace", sessionEditorPayload(snap));
      await onRefresh();
      setDraft(snap.draft ?? emptyProjectDraft(""));
    } catch (reason: unknown) {
      onError(reason instanceof Error ? reason.message : "Could not revert.");
    } finally {
      onBusy(false);
    }
  };

  const onStepBack = async () => {
    if (!liveId.current) return;
    onBusy(true);
    onError(null);
    try {
      await projectAction(liveId.current, "storyteller", token, "step-back");
      await onRefresh();
    } catch (reason: unknown) {
      onError(reason instanceof Error ? reason.message : "Could not step back.");
    } finally {
      onBusy(false);
    }
  };

  const onDelete = async () => {
    if (!liveId.current) return;
    onBusy(true);
    onError(null);
    try {
      await projectAction(liveId.current, "storyteller", token, "delete");
      onClose();
      await onRefresh();
    } catch (reason: unknown) {
      onError(reason instanceof Error ? reason.message : "Could not delete.");
    } finally {
      onBusy(false);
    }
  };

  const togglePc = (key: CharacterKey) => {
    if (pcOwner && pcOwner === key) return;
    const selected = draft.pcContributors.includes(key);
    const pcContributors = selected
      ? draft.pcContributors.filter((row) => row !== key)
      : [...draft.pcContributors, key];
    const requiredStakeMods = { ...draft.requiredStakeMods };
    if (!selected) requiredStakeMods[key] = requiredStakeMods[key] ?? 1;
    else delete requiredStakeMods[key];
    scheduleSave({ ...draft, pcContributors, requiredStakeMods });
  };

  const parseOthers = () => {
    const names = otherText.split(",").map((part) => part.trim()).filter(Boolean);
    if (!names.length) return;
    const otherContributors = [...new Set([...draft.otherContributors, ...names])];
    const late = {
      ...draft.lateContributors,
      otherContributors: [...new Set([
        ...(draft.lateContributors?.otherContributors ?? []),
        ...names,
      ])],
    };
    setOtherText("");
    scheduleSave({ ...draft, otherContributors, lateContributors: late });
  };

  const addNpcOwnerStake = () => {
    const name = npcStakeName.trim();
    const qty = Math.max(0, Math.floor(Number(npcStakeQty) || 0));
    if (!name || qty < 1) return;
    const source = ownerSource || "NPC";
    scheduleSave({
      ...draft,
      stakeRows: [...draft.stakeRows, { source, name: "", focus: "", qty, customLabel: name }],
    });
    setNpcStakeName("");
    setNpcStakeQty("");
  };

  const addLateNpc = () => {
    const name = lateNpcName.trim();
    const advantage = lateNpcAdvantage.trim();
    const qty = Math.max(1, Math.floor(Number(lateNpcQty) || 1));
    if (!name || !advantage) return;
    const otherContributors = draft.otherContributors.includes(name)
      ? draft.otherContributors
      : [...draft.otherContributors, name];
    scheduleSave({
      ...draft,
      otherContributors,
      lateContributors: {
        ...draft.lateContributors,
        otherContributors: [...new Set([
          ...(draft.lateContributors?.otherContributors ?? []),
          name,
        ])],
      },
      stakeRows: [
        ...draft.stakeRows,
        { source: name, name: advantage, focus: "", qty, customLabel: advantage },
      ],
    });
    setLateNpcName("");
    setLateNpcAdvantage("");
    setLateNpcQty("1");
  };

  const removeStakeAt = (row: ProjectStakeRow) => {
    const index = draft.stakeRows.indexOf(row);
    if (index < 0) return;
    scheduleSave({
      ...draft,
      stakeRows: draft.stakeRows.filter((_, i) => i !== index),
    });
  };

  if (editorOpen && session) {
    return (
      <StorytellerDataEditor
        session={{ ...session, draft }}
        initialText={editorText || JSON.stringify(sessionEditorPayload({ ...session, draft }), null, 2)}
        busy={busy}
        onClose={() => void close()}
        onReturn={() => setEditorOpen(false)}
        onTextPersist={setEditorText}
        onRevert={() => {
          const snap = snapshot.current;
          if (!snap) return;
          setEditorText(JSON.stringify(sessionEditorPayload(snap), null, 2));
        }}
        onApply={async (payload) => {
          if (!liveId.current) return;
          onBusy(true);
          try {
            await projectAction(liveId.current, "storyteller", token, "replace", payload);
            const next = await onRefresh();
            if (next) setDraft(next.draft ?? draft);
            setEditorOpen(false);
            setEditorText("");
          } finally {
            onBusy(false);
          }
        }}
      />
    );
  }

  return (
    <div className="project-modal-backdrop" role="presentation">
      <div
        className={`project-modal project-modal--roomy project-modal--admin${
          editingPartial ? " project-modal--admin-partial" : ""
        }`}
        data-note-surface="project-modal-admin"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-project-title"
      >
        <header className="project-modal__header">
          <div className="project-modal__title-stack">
            {editingPartial ? (
              <>
                <input
                  id="admin-project-title"
                  className="project-modal__title-input"
                  value={partial.title}
                  disabled={busy}
                  aria-label="Partial project title"
                  placeholder="Spoofed title"
                  onChange={(event) => updatePartial("title", event.target.value)}
                />
                <label className="project-modal__field project-admin__partial-owner">
                  <input
                    value={partial.ownerLabel}
                    disabled={busy}
                    placeholder="Owner (blank = hide subtitle)"
                    aria-label="Partial project owner"
                    onChange={(event) => updatePartial("ownerLabel", event.target.value)}
                  />
                </label>
              </>
            ) : npc ? (
              <div className="project-admin__owner-title">
                <label className="project-admin__owner-field">
                  <span>Owner</span>
                  <input
                    className="project-admin__owner-input"
                    aria-label="NPC owner"
                    value={npcOwnerInput}
                    disabled={busy}
                    placeholder="NPC key or name"
                    list="npc-owner-options"
                    onChange={(event) => setNpcOwnerInput(event.target.value)}
                    onBlur={() => void flush(draft)}
                  />
                </label>
                <datalist id="npc-owner-options">
                  {npcOwners.map((owner) => (
                    <option key={owner.key} value={owner.key}>{owner.fullName}</option>
                  ))}
                </datalist>
                <input
                  id="admin-project-title"
                  className="project-modal__title-input"
                  value={draft.title}
                  disabled={busy}
                  aria-label="Project title"
                  onChange={(event) => update("title", event.target.value)}
                />
              </div>
            ) : (
              <>
                <input
                  id="admin-project-title"
                  className="project-modal__title-input"
                  value={draft.title}
                  disabled={busy}
                  aria-label="Project title"
                  onChange={(event) => update("title", event.target.value)}
                />
                {pcOwner ? (
                  <p className="project-modal__owner-subheader">
                    {`(Project Owner: ${ownerFullName(pcOwner)})`}
                  </p>
                ) : null}
              </>
            )}
          </div>
          <ProjectBroadcastType />
          <button type="button" className="project-modal__close" aria-label="Close" disabled={busy} onClick={() => void close()}>
            ×
          </button>
        </header>

        <div className="project-modal__body project-admin__body">
          <label className="project-modal__field project-modal__field--goal-ready">
            <input
              value={editingPartial ? partial.goal : draft.goal}
              disabled={busy}
              placeholder={editingPartial ? "Spoofed goal (blank = hide)" : "Project Goal, fully editable"}
              aria-label="Goal"
              onChange={(event) => {
                if (editingPartial) updatePartial("goal", event.target.value);
                else update("goal", event.target.value);
              }}
            />
          </label>

          {editingPartial ? (
            <div className="project-modal__row project-modal__row--duration project-admin__partial-duration">
              <label className="project-modal__field">
                <span>Unit</span>
                <input
                  value={partial.incrementUnitText}
                  disabled={busy}
                  placeholder="e.g. months"
                  onChange={(event) => updatePartial("incrementUnitText", event.target.value)}
                />
              </label>
              <label className="project-modal__field">
                <span>× Num</span>
                <input
                  type="number"
                  min={1}
                  value={partial.incrementNum ?? ""}
                  disabled={busy}
                  placeholder="blank = omit"
                  onChange={(event) => updatePartial(
                    "incrementNum",
                    event.target.value === "" ? null : Math.max(1, Number(event.target.value) || 1),
                  )}
                />
              </label>
              <label className="project-modal__field">
                <span>Start Date</span>
                <input
                  value={partial.startDateText}
                  disabled={busy}
                  placeholder="YYYY-MM-DD or Soon"
                  onChange={(event) => updatePartial("startDateText", event.target.value)}
                />
              </label>
              <label className="project-modal__field">
                <span>End Date</span>
                <input
                  value={partial.endDateText}
                  disabled={busy}
                  placeholder="custom unless unit+num+ISO start"
                  onChange={(event) => updatePartial("endDateText", event.target.value)}
                />
              </label>
              <label className="project-modal__field">
                <span>Project Die</span>
                <input
                  value={partial.projectDieText}
                  disabled={busy}
                  placeholder="e.g. Almost at Zero"
                  onChange={(event) => updatePartial("projectDieText", event.target.value)}
                />
              </label>
            </div>
          ) : (
            <div className="project-modal__row project-modal__row--duration">
              <label className="project-modal__field">
                <span>Unit</span>
                <select
                  value={draft.incrementUnit}
                  disabled={busy}
                  onChange={(event) => update("incrementUnit", event.target.value as ProjectDraft["incrementUnit"])}
                >
                  <option value="">—</option>
                  {INCREMENT_UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                </select>
              </label>
              <label className="project-modal__field">
                <span>× Num</span>
                <input
                  type="number"
                  min={1}
                  value={draft.incrementNum}
                  disabled={busy}
                  onChange={(event) => update("incrementNum", Math.max(1, Number(event.target.value) || 1))}
                />
              </label>
              <label className="project-modal__field">
                <span>Start Date</span>
                <input
                  type="date"
                  disabled={busy}
                  value={draft.startDate
                    ? `${draft.startDate.year}-${String(draft.startDate.month).padStart(2, "0")}-${String(draft.startDate.day).padStart(2, "0")}`
                    : ""}
                  onChange={(event) => {
                    const [year, month, day] = event.target.value.split("-").map(Number);
                    update("startDate", year && month && day ? { year, month, day } : null);
                  }}
                />
              </label>
              <div className="project-admin__end-die">
                <p className="project-admin__end">
                  <span>End Date</span>
                  <strong>{formatDate(end)}</strong>
                </p>
                <label className="project-admin__end-override">
                  <span>End Date Override</span>
                  <input
                    type="date"
                    disabled={busy}
                    value={draft.endDateOverride
                      ? `${draft.endDateOverride.year}-${String(draft.endDateOverride.month).padStart(2, "0")}-${String(draft.endDateOverride.day).padStart(2, "0")}`
                      : ""}
                    onChange={(event) => {
                      const [year, month, day] = event.target.value.split("-").map(Number);
                      update("endDateOverride", year && month && day ? { year, month, day } : null);
                    }}
                  />
                </label>
                {draft.endDateOverride ? (
                  <button
                    type="button"
                    className="project-modal__btn"
                    disabled={busy}
                    onClick={() => update("endDateOverride", null)}
                  >
                    Clear override
                  </button>
                ) : null}
                <p className="project-admin__die">
                  <span>Die: {draft.projectDie}</span>
                  <label>
                    Mod
                    <input
                      type="number"
                      value={draft.projectDieModifier}
                      disabled={busy}
                      onChange={(event) => update("projectDieModifier", Number(event.target.value) || 0)}
                    />
                  </label>
                </p>
              </div>
            </div>
          )}

          {editingPartial ? (
            <div className={`project-modal__row project-modal__row--launch project-modal__row--launch-npc`}>
              <label className="project-modal__field">
                <span>Scope</span>
                <input
                  type="number"
                  value={partial.scope ?? ""}
                  disabled={busy}
                  onChange={(event) => updatePartial(
                    "scope",
                    event.target.value === "" ? null : Number(event.target.value),
                  )}
                />
              </label>
              <label className="project-modal__field">
                <span>Diff</span>
                <input
                  type="number"
                  value={partial.difficulty ?? ""}
                  disabled={busy}
                  onChange={(event) => updatePartial(
                    "difficulty",
                    event.target.value === "" ? null : Number(event.target.value),
                  )}
                />
              </label>
              <label className="project-modal__field project-admin__skill-with-dots">
                <span>Skill</span>
                <div className="project-admin__inline-pair">
                  <input
                    value={partial.launchSkill}
                    disabled={busy}
                    onChange={(event) => updatePartial("launchSkill", event.target.value)}
                  />
                  <input
                    type="number"
                    min={0}
                    aria-label="Skill dots"
                    value={partial.launchSkillDots ?? ""}
                    disabled={busy}
                    onChange={(event) => updatePartial(
                      "launchSkillDots",
                      event.target.value === "" ? null : Number(event.target.value),
                    )}
                  />
                </div>
              </label>
              <label className="project-modal__field project-modal__field--check">
                <span>Specialty +1</span>
                <input
                  type="checkbox"
                  checked={partial.specialty === true}
                  disabled={busy}
                  onChange={(event) => updatePartial(
                    "specialty",
                    event.target.checked ? true : null,
                  )}
                />
              </label>
              <label className="project-modal__field project-admin__skill-with-dots">
                <span>Advantage</span>
                <div className="project-admin__inline-pair">
                  <input
                    value={partial.launchAdvantage}
                    disabled={busy}
                    onChange={(event) => updatePartial("launchAdvantage", event.target.value)}
                  />
                  <input
                    type="number"
                    min={0}
                    aria-label="Advantage dots"
                    value={partial.launchAdvantageDots ?? ""}
                    disabled={busy}
                    onChange={(event) => updatePartial(
                      "launchAdvantageDots",
                      event.target.value === "" ? null : Number(event.target.value),
                    )}
                  />
                </div>
              </label>
              <label className="project-modal__field">
                <span>Modifier</span>
                <input
                  type="number"
                  value={partial.launchModifier ?? ""}
                  disabled={busy}
                  onChange={(event) => updatePartial(
                    "launchModifier",
                    event.target.value === "" ? null : Number(event.target.value),
                  )}
                />
              </label>
            </div>
          ) : (
            <div className={`project-modal__row project-modal__row--launch${npc ? " project-modal__row--launch-npc" : ""}`}>
              <label className="project-modal__field">
                <span>Scope</span>
                <input
                  type="number"
                  value={draft.scope ?? ""}
                  disabled={busy}
                  onChange={(event) => update("scope", event.target.value === "" ? null : Number(event.target.value))}
                />
              </label>
              <label className="project-modal__field">
                <span>Diff</span>
                <input
                  type="number"
                  value={draft.difficulty ?? ""}
                  disabled={busy}
                  onChange={(event) => update("difficulty", event.target.value === "" ? null : Number(event.target.value))}
                />
              </label>
              {npc ? (
                <>
                  <label className="project-modal__field project-admin__skill-with-dots">
                    <span>Skill</span>
                    <div className="project-admin__inline-pair">
                      <input value={draft.launchSkill} disabled={busy} onChange={(event) => update("launchSkill", event.target.value)} />
                      <input
                        type="number"
                        min={0}
                        aria-label="Skill dots"
                        value={draft.launchSkillDots ?? 0}
                        disabled={busy}
                        onChange={(event) => update("launchSkillDots", Number(event.target.value) || 0)}
                      />
                    </div>
                  </label>
                </>
              ) : (
                <label className="project-modal__field project-modal__field--shrink">
                  <span>Skill</span>
                  <select value={draft.launchSkill} disabled={busy} onChange={(event) => update("launchSkill", event.target.value)}>
                    <option value="">—</option>
                    {skills.map(({ skill, value, label, specialties }) => {
                      const specialtySuffix =
                        specialties.length > 0 ? ` (${specialties.join(", ")})` : "";
                      return (
                        <option key={skill} value={skill} style={skillOptionStyle(value)}>
                          {value >= 4 ? label.toUpperCase() : label} ({value})
                          {specialtySuffix}
                        </option>
                      );
                    })}
                  </select>
                </label>
              )}
              <label className="project-modal__field project-modal__field--check">
                <span>Specialty +1</span>
                <input
                  type="checkbox"
                  checked={draft.specialty}
                  disabled={busy}
                  onChange={(event) => update("specialty", event.target.checked)}
                />
              </label>
              {npc ? (
                <label className="project-modal__field project-admin__skill-with-dots">
                  <span>Advantage</span>
                  <div className="project-admin__inline-pair">
                    <input value={draft.launchAdvantage} disabled={busy} onChange={(event) => update("launchAdvantage", event.target.value)} />
                    <input
                      type="number"
                      min={0}
                      aria-label="Advantage dots"
                      value={draft.launchAdvantageDots ?? 0}
                      disabled={busy}
                      onChange={(event) => update("launchAdvantageDots", Number(event.target.value) || 0)}
                    />
                  </div>
                </label>
              ) : (
                <label className="project-modal__field">
                  <span>Advantage</span>
                  <select
                    value={draft.launchAdvantage}
                    disabled={busy}
                    onChange={(event) => update("launchAdvantage", event.target.value)}
                  >
                    <AdvantageSelectOptions
                      pcAdvantages={pcAdvantages}
                      coterieAdvantages={coterieAdvantages}
                    />
                  </select>
                </label>
              )}
              <label className="project-modal__field">
                <span>Modifier</span>
                <input
                  type="number"
                  value={draft.launchModifier}
                  disabled={busy}
                  onChange={(event) => update("launchModifier", Number(event.target.value) || 0)}
                />
              </label>
            </div>
          )}

          <div className="project-admin__result-row">
            {editingPartial ? (
              <>
                <label className="project-modal__field">
                  <span>Result</span>
                  <input
                    value={partial.resultText}
                    disabled={busy}
                    onChange={(event) => updatePartial("resultText", event.target.value)}
                  />
                </label>
                <label className="project-modal__field">
                  <span>Margin</span>
                  <input
                    value={partial.marginText}
                    disabled={busy}
                    placeholder="omit if blank"
                    onChange={(event) => updatePartial("marginText", event.target.value)}
                  />
                </label>
              </>
            ) : (
              <>
                <label className="project-modal__field">
                  <span>Result</span>
                  <select
                    value={resultLabel}
                    disabled={busy}
                    onChange={(event) => {
                      setResultLabel(event.target.value);
                      window.clearTimeout(saveTimer.current);
                      saveTimer.current = window.setTimeout(() => void flush(draft), 200);
                    }}
                  >
                    {RESULT_LABELS.map((label) => <option key={label} value={label}>{label}</option>)}
                  </select>
                </label>
                <label className="project-modal__field">
                  <span>Margin</span>
                  <input
                    type="number"
                    value={margin}
                    disabled={busy}
                    onChange={(event) => {
                      setMargin(event.target.value);
                      window.clearTimeout(saveTimer.current);
                      saveTimer.current = window.setTimeout(() => void flush(draft), 200);
                    }}
                  />
                </label>
              </>
            )}
            {editingPartial ? (
              <input
                className="project-admin__other"
                placeholder="Partial contributors, comma-delimited (blank = hide)"
                value={partial.contributors.join(", ")}
                disabled={busy}
                aria-label="Partial contributors"
                onChange={(event) => updatePartial(
                  "contributors",
                  event.target.value.split(",").map((name) => name.trim()).filter(Boolean),
                )}
              />
            ) : (
              <>
                <div className="project-stake-pcs project-admin__pc-pills" role="group" aria-label="PC contributors">
                  {CHARACTERS.map(({ key, label }) => {
                    const locked = pcOwner === key;
                    const selected = draft.pcContributors.includes(key) || locked;
                    return (
                      <button
                        key={key}
                        type="button"
                        className="project-stake-pc"
                        data-locked={locked || undefined}
                        aria-pressed={selected}
                        disabled={busy || locked}
                        onClick={() => togglePc(key)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                {!npc ? (
                  <input
                    className="project-admin__other"
                    placeholder="Other Contributors, comma-delimited."
                    value={otherText}
                    disabled={busy}
                    onChange={(event) => setOtherText(event.target.value)}
                    onBlur={parseOthers}
                  />
                ) : null}
              </>
            )}
          </div>

          <div className="project-admin__split">
            <div className="project-admin__split-left">
              {/* A <label> would fold the textarea text into the toggle button's accessible name. */}
              <RewardsField className="project-modal__field">
                {editingPartial ? (
                  <button
                    type="button"
                    className={`project-admin__rewards-header-toggle${
                      partial.showRewardsHeader ? " project-admin__rewards-header-toggle--active" : ""
                    }`}
                    aria-pressed={partial.showRewardsHeader}
                    title="Show the Rewards heading above the rewards text in the player's view"
                    disabled={busy}
                    onClick={(event) => {
                      event.preventDefault();
                      updatePartial("showRewardsHeader", !partial.showRewardsHeader);
                    }}
                  >
                    Rewards
                  </button>
                ) : (
                  <span>Rewards</span>
                )}
                <textarea
                  rows={6}
                  value={editingPartial ? partial.rewards : draft.rewards}
                  disabled={busy}
                  placeholder={editingPartial ? "blank = hide Rewards" : undefined}
                  aria-label={editingPartial ? "Partial rewards" : undefined}
                  onChange={(event) => {
                    if (editingPartial) updatePartial("rewards", event.target.value);
                    else update("rewards", event.target.value);
                  }}
                />
              </RewardsField>

              {!npc && queue.length > 0 ? (
                <div className="project-admin__queue" aria-label="Deck of Complications effects queue">
                  <h3>Deck of Complications Effects Queue</h3>
                  <ul>
                    {queue.map((entry) => (
                      <li key={entry.id}>
                        <button
                          type="button"
                          aria-label={`Remove effect ${entry.id}`}
                          disabled={busy}
                          onClick={() => {
                            if (!liveId.current) return;
                            void (async () => {
                              onBusy(true);
                              try {
                                await removeProjectQueueEffect(liveId.current!, token, entry.id);
                                await onRefresh();
                              } catch (reason: unknown) {
                                onError(reason instanceof Error ? reason.message : "Could not remove effect.");
                              } finally {
                                onBusy(false);
                              }
                            })();
                          }}
                        >
                          ×
                        </button>
                        <span>{entry.listDisplay || entry.broadcastMsg || entry.helper || entry.id}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {npc ? (
                <div className="project-admin__visibility" aria-label="Visibility">
                  <h3>Visibility</h3>
                  <div className="project-admin__visibility-grid">
                    {CHARACTERS.map(({ key, label }) => {
                      const value = visibility[key];
                      return (
                        <label key={key} data-visibility={value}>
                          <span>{label}</span>
                          <select
                            value={value}
                            disabled={busy || editingPartial}
                            onChange={(event) => {
                              const next = { ...visibility, [key]: event.target.value as VisibilityMode };
                              setVisibility(next);
                              window.clearTimeout(saveTimer.current);
                              saveTimer.current = window.setTimeout(() => void flush(draft), 200);
                            }}
                          >
                            <option value="HIDDEN">HIDDEN</option>
                            <option value="PARTIAL">PARTIAL</option>
                            <option value="VISIBLE">VISIBLE</option>
                          </select>
                        </label>
                      );
                    })}
                  </div>
                  {!createMode ? (
                    <button
                      type="button"
                      className={`project-admin__partial-toggle${
                        editingPartial ? " project-admin__partial-toggle--active" : ""
                      }`}
                      disabled={busy}
                      onClick={() => {
                        if (editingPartial) setEditingPartial(false);
                        else enterPartialEditor();
                      }}
                    >
                      {editingPartial ? "Edit Real Project Data" : "Edit Partial Visibility Data"}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="project-admin__split-right">
              <div className="project-stake-meter" role="group" aria-label="Stake totals">
                {editingPartial ? (
                  <>
                    <div className="project-stake-meter__total">
                      <span className="project-stake-meter__min-label">Required:</span>
                      <input
                        className="project-admin__partial-stake-input"
                        value={partial.requiredText}
                        disabled={busy}
                        placeholder="blank = omit"
                        aria-label="Partial required stake"
                        onChange={(event) => updatePartial("requiredText", event.target.value)}
                      />
                    </div>
                    {(partial.requiredText.trim()
                      || partial.committedText.trim()
                      || partial.stakeRows.length > 0) ? (
                      <div className="project-ready-rewards-heading">
                        <span className="project-ready-rewards-label">Stake</span>
                      </div>
                    ) : null}
                    <div className="project-stake-meter__total">
                      <span className="project-stake-meter__committed-label">Committed:</span>
                      <input
                        className="project-admin__partial-stake-input"
                        value={partial.committedText}
                        disabled={busy}
                        placeholder="blank = omit"
                        aria-label="Partial committed stake"
                        onChange={(event) => updatePartial("committedText", event.target.value)}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="project-stake-meter__total">
                      <span className="project-stake-meter__min-label">Required:</span>
                      <span className="project-stake-meter__min-value">{required}</span>
                    </div>
                    <div className="project-ready-rewards-heading">
                      <span className="project-ready-rewards-label">Stake</span>
                    </div>
                    <div className="project-stake-meter__total">
                      <span className="project-stake-meter__committed-label">Committed:</span>
                      <span className="project-stake-meter__committed-value">{committed}</span>
                    </div>
                  </>
                )}
              </div>

              <div className="project-stake-editor" aria-label="Project owner stake">
                {editingPartial
                  ? partial.stakeRows.map((row, index) => {
                    // Contributor-named stakes are listed under Contributors; keep owner stakes here.
                    if (partial.contributors.includes(row.source) && row.source !== ownerSource) {
                      return null;
                    }
                    return (
                      <div
                        key={`partial:${row.source}:${row.customLabel || row.name}:${index}`}
                        className="project-stake-commit-row has-stake"
                      >
                        <span className="project-stake-commit-row__label">
                          {row.customLabel || (row.focus ? `${row.name}: ${row.focus}` : row.name) || "Stake"}
                        </span>
                        {row.qty != null ? (
                          <span className="project-admin__stake-qty">×{row.qty}</span>
                        ) : null}
                        <button
                          type="button"
                          className="project-stake-commit-row__clear"
                          aria-label="Remove stake row"
                          disabled={busy}
                          onClick={() => removePartialStakeAt(index)}
                        >
                          ×
                        </button>
                      </div>
                    );
                  })
                  : ownerStakeRows.map((row) => (
                    <div key={`${row.source}:${stakeRowLabel(row)}:${row.qty}`} className="project-stake-commit-row has-stake">
                      <span className="project-stake-commit-row__label">{stakeRowLabel(row)}</span>
                      <span className="project-admin__stake-qty">×{row.qty}</span>
                      <button
                        type="button"
                        className="project-stake-commit-row__clear"
                        aria-label="Remove stake row"
                        disabled={busy}
                        onClick={() => removeStakeAt(row)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                {npc && editingPartial ? (
                  <div className="project-admin__npc-stake-add">
                    <input
                      placeholder="Stake label (qty optional) →"
                      value={partialStakeLabel}
                      disabled={busy}
                      aria-label="Partial stake label"
                      onChange={(event) => setPartialStakeLabel(event.target.value)}
                      onBlur={addPartialStakeRow}
                    />
                    <input
                      type="number"
                      min={0}
                      value={partialStakeQty}
                      disabled={busy}
                      aria-label="Partial stake dots (blank omits qty)"
                      placeholder=""
                      onChange={(event) => setPartialStakeQty(event.target.value)}
                      onBlur={addPartialStakeRow}
                    />
                  </div>
                ) : null}
                {npc && !editingPartial ? (
                  <div className="project-admin__npc-stake-add">
                    <input
                      placeholder="Fully Editable, with Value →"
                      value={npcStakeName}
                      disabled={busy}
                      aria-label="NPC owner stake label"
                      onChange={(event) => setNpcStakeName(event.target.value)}
                      onBlur={addNpcOwnerStake}
                    />
                    <input
                      type="number"
                      min={0}
                      value={npcStakeQty}
                      disabled={busy}
                      aria-label="NPC owner stake dots"
                      placeholder="0"
                      onChange={(event) => setNpcStakeQty(event.target.value)}
                      onBlur={addNpcOwnerStake}
                    />
                  </div>
                ) : null}
              </div>

              <div className="project-admin__contributors-block">
                <div className="project-ready-rewards-heading">
                  <span className="project-ready-rewards-label">Contributors</span>
                </div>
                {editingPartial ? (
                  <>
                    <div className="project-admin__contributors" aria-label="Partial contributors list">
                      {partial.contributors.map((name) => {
                        const stakes = partial.stakeRows
                          .map((row, index) => ({ row, index }))
                          .filter(({ row }) => row.source === name);
                        return (
                          <div key={name} className="project-admin__contributor project-admin__contributor--npc">
                            <span className="project-admin__contributor-name">{name}</span>
                            <button
                              type="button"
                              className="project-stake-commit-row__clear"
                              aria-label={`Remove contributor ${name}`}
                              disabled={busy}
                              onClick={() => removePartialContributor(name)}
                            >
                              ×
                            </button>
                            {stakes.map(({ row, index }) => (
                              <div
                                key={`partial-contrib:${name}:${row.customLabel || row.name}:${index}`}
                                className="project-stake-commit-row has-stake"
                              >
                                <span className="project-stake-commit-row__label">
                                  {row.customLabel || (row.focus ? `${row.name}: ${row.focus}` : row.name) || "Stake"}
                                </span>
                                {row.qty != null ? (
                                  <span className="project-admin__stake-qty">×{row.qty}</span>
                                ) : null}
                                <button
                                  type="button"
                                  className="project-stake-commit-row__clear"
                                  aria-label={`Remove ${row.customLabel || row.name || "stake"}`}
                                  disabled={busy}
                                  onClick={() => removePartialStakeAt(index)}
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                    <form
                      className="project-stake-late-npc"
                      onSubmit={(event) => {
                        event.preventDefault();
                        addPartialLateNpc();
                      }}
                    >
                      <input
                        name="name"
                        aria-label="Partial NPC name"
                        placeholder="NPC name"
                        value={lateNpcName}
                        disabled={busy}
                        onChange={(event) => setLateNpcName(event.target.value)}
                      />
                      <input
                        name="advantage"
                        aria-label="Partial NPC Advantage"
                        placeholder="Advantage (optional)"
                        value={lateNpcAdvantage}
                        disabled={busy}
                        onChange={(event) => setLateNpcAdvantage(event.target.value)}
                      />
                      <input
                        name="qty"
                        type="number"
                        min={0}
                        step={1}
                        aria-label="Partial NPC stake dots"
                        value={lateNpcQty}
                        disabled={busy}
                        onChange={(event) => setLateNpcQty(event.target.value)}
                      />
                      <button type="submit" className="project-modal__btn project-modal__btn--gold" disabled={busy}>
                        Add NPC
                      </button>
                    </form>
                    <p className="project-admin__partial-hint">
                      Partial contributors are spoof display only — they do not change the real Project.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="project-admin__contributors">
                      {contributorKeys.map((key) => {
                        const defaultRequired = key === pcOwner ? 0 : 1;
                        const value = draft.requiredStakeMods[key] ?? defaultRequired;
                        return (
                          <div key={key} className="project-admin__contributor">
                            <span className="project-admin__contributor-name">{characterLabel(key)}</span>
                            <label className="project-admin__contributor-required">
                              <input
                                type="number"
                                min={0}
                                value={value}
                                disabled={busy}
                                onChange={(event) => {
                                  const next = Math.max(0, Math.floor(Number(event.target.value) || 0));
                                  const requiredStakeMods = { ...draft.requiredStakeMods };
                                  if (next <= 0 && key !== pcOwner) delete requiredStakeMods[key];
                                  else if (next <= 0) requiredStakeMods[key] = 0;
                                  else requiredStakeMods[key] = next;
                                  scheduleSave({ ...draft, requiredStakeMods });
                                }}
                              />
                              <span>Required</span>
                            </label>
                          </div>
                        );
                      })}
                      {draft.otherContributors.map((name) => {
                        const stakes = draft.stakeRows.filter((row) => row.source === name && row.qty > 0);
                        return (
                          <div key={name} className="project-admin__contributor project-admin__contributor--npc">
                            <span className="project-admin__contributor-name">{name}</span>
                            {stakes.map((row) => (
                              <div key={`${name}:${stakeRowLabel(row)}`} className="project-stake-commit-row has-stake">
                                <span className="project-stake-commit-row__label">{stakeRowLabel(row)}</span>
                                <span className="project-admin__stake-qty">×{row.qty}</span>
                                <button
                                  type="button"
                                  className="project-stake-commit-row__clear"
                                  aria-label={`Remove ${stakeRowLabel(row)}`}
                                  disabled={busy}
                                  onClick={() => removeStakeAt(row)}
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>

                    <form
                      className="project-stake-late-npc"
                      onSubmit={(event) => {
                        event.preventDefault();
                        addLateNpc();
                      }}
                    >
                      <input
                        name="name"
                        aria-label="Late NPC name"
                        placeholder="NPC name"
                        value={lateNpcName}
                        disabled={busy}
                        onChange={(event) => setLateNpcName(event.target.value)}
                      />
                      <input
                        name="advantage"
                        aria-label="Late NPC Advantage"
                        placeholder="Advantage"
                        value={lateNpcAdvantage}
                        disabled={busy}
                        onChange={(event) => setLateNpcAdvantage(event.target.value)}
                      />
                      <input
                        name="qty"
                        type="number"
                        min={1}
                        step={1}
                        aria-label="Late NPC stake dots"
                        value={lateNpcQty}
                        disabled={busy}
                        onChange={(event) => setLateNpcQty(event.target.value)}
                      />
                      <button type="submit" className="project-modal__btn project-modal__btn--gold" disabled={busy}>
                        Add NPC
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        <footer className="project-modal__actions project-modal__actions--admin">
          <button
            type="button"
            className="project-modal__btn project-modal__btn--gold project-modal__btn--filled"
            disabled={busy}
            onClick={() => void (createMode ? onCreateSave() : close())}
          >
            Save
          </button>
          <button
            type="button"
            className="project-modal__btn project-modal__btn--gold"
            disabled={busy || createMode || !session}
            onClick={() => {
              if (!session) return;
              setEditorText(JSON.stringify(sessionEditorPayload({ ...session, draft }), null, 2));
              setEditorOpen(true);
            }}
          >
            Open Data Editor
          </button>
          <HoldButton label="Revert" tone="gold" disabled={busy || createMode} onComplete={() => void onRevert()} />
          <HoldButton
            label="Step Back"
            tone="gold"
            disabled={busy || createMode || (npc && (session?.stage === "stake" || !session))}
            onComplete={() => void onStepBack()}
          />
          <HoldButton label="Delete" tone="danger" disabled={busy || createMode} onComplete={() => void onDelete()} />
          {editingPartial && renderPlayerPreview ? (
            <button
              type="button"
              className="project-modal__btn project-modal__btn--gold"
              disabled={busy}
              onClick={() => setPreviewOpen(true)}
            >
              Preview
            </button>
          ) : null}
        </footer>
      </div>
      {partialPreview && renderPlayerPreview ? (
        <div className="project-npc-preview" onClick={() => setPreviewOpen(false)}>
          {renderPlayerPreview(partialPreview.row, partialPreview.viewer, () => setPreviewOpen(false))}
        </div>
      ) : null}
    </div>
  );
}

export { isNpcLibrarySession };
