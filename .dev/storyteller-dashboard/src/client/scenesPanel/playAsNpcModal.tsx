import { useMemo, useState, type ReactElement } from "react";
import { normalizeStatBlock, type NpcStatSlot, type NpcTier } from "../../shared/npcStats";
import { saveNpcStats } from "../npcStats";
import { NpcNotesEditor } from "./npcNotesEditor";
import { Overlay } from "./sketch";
import type { PlayAsNpcAsk, PlayAsNpcConfirm } from "./playAsNpc";

const TIER_LABEL: Record<NpcTier, string> = {
  weak: "Weak",
  average: "Average",
  gifted: "Gifted",
  deadly: "Deadly",
  superhuman: "Superhuman",
};

/**
 * Confirm Play-as-NPC after dropping an NPC token on a seated PC.
 * Generics: pick a tier that has stats (when any), set a display name, edit Roleplay Notes.
 */
export const PlayAsNpcModal = ({
  ask,
  onClose,
  onConfirm,
}: {
  ask: PlayAsNpcAsk;
  onClose: () => void;
  onConfirm: (confirm: PlayAsNpcConfirm) => void;
}): ReactElement => {
  const [drafts, setDrafts] = useState<Partial<Record<NpcStatSlot, string>>>({});
  const [roleplayNotesTemp, setRoleplayNotesTemp] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [displayName, setDisplayName] = useState(ask.seedDisplayName ?? ask.npcLabel);
  const [tier, setTier] = useState<NpcTier | undefined>(
    ask.seedTier ?? ask.availableTiers[0]
  );
  const slot = ask.isGeneric && !ask.keptId ? tier ?? "average" : "named";
  const canConfirm = useMemo(() => {
    if (!ask.isGeneric) return true;
    if (ask.availableTiers.length === 0) return displayName.trim() !== "";
    return tier !== undefined && displayName.trim() !== "";
  }, [ask.isGeneric, ask.availableTiers.length, displayName, tier]);

  const confirm = async (): Promise<void> => {
    setSaving(true);
    try {
      const next = { ...ask.stats };
      let changed = false;
      for (const key of Object.keys(drafts) as NpcStatSlot[]) {
        const roleplayNotes = drafts[key];
        if (roleplayNotes === (ask.stats[key]?.roleplayNotes ?? "")) continue;
        const block = normalizeStatBlock({ ...ask.stats[key], roleplayNotes });
        if (block) {
          next[key] = block;
          changed = true;
        }
      }
      if (changed) await saveNpcStats(ask.statsKey, next);
      onConfirm({
        color: ask.color,
        npcKey: ask.npcKey,
        roleplayNotesTemp,
        ...(ask.isGeneric ? { displayName: displayName.trim(), ...(tier ? { tier } : {}) } : {}),
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setSaving(false);
    }
  };

  return (
    <Overlay onClose={() => { if (!saving) onClose(); }}>
      <div className="lab-modal play-as-npc-modal" role="dialog" aria-label="Assign Play as NPC">
        <h2>Play as NPC</h2>
        <p className="lab-note">
          {ask.pcName} ({ask.color}) will portray <strong>{ask.npcLabel}</strong>.
        </p>
        {ask.isGeneric && (
          <>
            <label className="lab-field">
              <span>Display name</span>
              <input
                type="text"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                autoFocus
              />
            </label>
            {ask.availableTiers.length > 0 && (
              <div className="lab-field" role="group" aria-label="Tier">
                <span>Tier</span>
                <div className="lab-btn-row">
                  {ask.availableTiers.map((value) => (
                    <button
                      key={value}
                      type="button"
                      className={`lab-btn${tier === value ? " on" : ""}`}
                      onClick={() => setTier(value)}
                    >
                      {TIER_LABEL[value] ?? value}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
        <div className="npc-roleplay">
          <span>Roleplay Notes</span>
          <NpcNotesEditor key={slot} label="Roleplay Notes"
            value={drafts[slot] ?? ask.stats[slot]?.roleplayNotes ?? ""}
            onChange={(value) => setDrafts((old) => ({ ...old, [slot]: value }))} />
        </div>
        <label className="lab-field">
          <span>Temporary Roleplay Notes</span>
          <textarea
            rows={8}
            value={roleplayNotesTemp}
            onChange={(event) => setRoleplayNotesTemp(event.target.value)}
            placeholder="Only for this assignment"
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="lab-btn-row">
          <button type="button" className="lab-btn" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="lab-btn gold"
            disabled={!canConfirm || saving}
            onClick={() => void confirm()}
          >
            Confirm
          </button>
        </div>
      </div>
    </Overlay>
  );
};
