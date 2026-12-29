import { createContext, useContext, useState } from "react";
import type { BroadcastType } from "../worker/sessions";

type Control = {
  value: BroadcastType;
  disabled: boolean;
  save: (type: BroadcastType) => Promise<void>;
};

// The same Project can move through several dialogs without leaving the board.
export const BroadcastTypeContext = createContext<Control | null>(null);

export function ProjectBroadcastType() {
  const control = useContext(BroadcastTypeContext);
  const [saving, setSaving] = useState(false);
  if (!control) return null;
  return (
    <label className="project-broadcast-type">
      Broadcast
      <select aria-label="Broadcast type" disabled={control.disabled || saving} value={control.value}
        onChange={(event) => {
          setSaving(true);
          void control.save(event.target.value as BroadcastType).finally(() => setSaving(false));
        }}>
        <option>Minor</option>
        <option>Spotlight</option>
        <option>Cornerstone</option>
      </select>
    </label>
  );
}
