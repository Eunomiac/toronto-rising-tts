import { useEffect, useState, type ChangeEvent, type MouseEvent, type PointerEvent, type ReactElement } from "react";
import type { ApplyCommand, SeatSnapshot } from "../pcSheet/types.js";
import { broadcastLabel, canDeleteBroadcast, hasBroadcastText } from "./displayPanelHelpers.js";

const swallowClicks = {
  onPointerDown: (event: PointerEvent) => {
    event.stopPropagation();
  },
  onClick: (event: MouseEvent) => {
    event.stopPropagation();
  },
  onContextMenu: (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  }
};

type Props = {
  readonly seat: SeatSnapshot;
  readonly apply: (command: ApplyCommand) => void;
  readonly onCancel: () => void;
};

export const SeatBroadcastComposer = ({ seat, apply, onCancel }: Props): ReactElement => {
  const panel = seat.displayPanel;
  const saved = seat.displayBroadcasts ?? [];
  const [title, setTitle] = useState(panel?.title ?? "");
  const [body, setBody] = useState(panel?.body ?? "");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    setTitle(panel?.title ?? "");
    setBody(panel?.body ?? "");
    setSelectedId(null);
  }, [seat.color, panel?.visible, panel?.title, panel?.body]);

  const canSaveOrBroadcast = hasBroadcastText(title, body);
  const canDelete = canDeleteBroadcast(selectedId, saved);
  const canHide = panel?.visible === true;

  const pickSaved = (event: ChangeEvent<HTMLSelectElement>): void => {
    const id = event.target.value;
    if (id === "") {
      setSelectedId(null);
      return;
    }
    const row = saved.find((entry) => entry.id === id);
    if (!row) {
      setSelectedId(null);
      return;
    }
    setSelectedId(row.id);
    setTitle(row.title ?? "");
    setBody(row.body ?? "");
  };

  const editTitle = (event: ChangeEvent<HTMLInputElement>): void => {
    setTitle(event.target.value);
    setSelectedId(null);
  };

  const editBody = (event: ChangeEvent<HTMLTextAreaElement>): void => {
    setBody(event.target.value);
    setSelectedId(null);
  };

  return (
    <div className="lab-seat-broadcast" role="dialog" aria-label={`Broadcast to ${seat.charName}`} {...swallowClicks}>
      <span className="lab-seat-broadcast-head">Broadcast</span>
      <label className="lab-seat-broadcast-field">
        <span>Saved</span>
        <select value={selectedId ?? ""} onChange={pickSaved}>
          <option value="">—</option>
          {saved.map((row) => (
            <option key={row.id} value={row.id}>{broadcastLabel(row)}</option>
          ))}
        </select>
      </label>
      <label className="lab-seat-broadcast-field">
        <span>Title</span>
        <input type="text" value={title} onChange={editTitle} placeholder="Optional title" />
      </label>
      <label className="lab-seat-broadcast-field">
        <span>Body</span>
        <textarea value={body} onChange={editBody} rows={4} placeholder="Message to this player" />
      </label>
      <div className="lab-seat-broadcast-actions">
        <button
          type="button"
          className="lab-btn"
          disabled={!canSaveOrBroadcast}
          onClick={() => apply({
            op: "displayPanelSave",
            color: seat.color,
            ...(title.trim() !== "" ? { title: title.trim() } : {}),
            ...(body.trim() !== "" ? { body: body } : {})
          })}
        >
          SAVE
        </button>
        <button
          type="button"
          className="lab-btn"
          disabled={!canDelete || selectedId === null}
          onClick={() => {
            if (selectedId === null) {
              return;
            }
            apply({ op: "displayPanelDelete", color: seat.color, id: selectedId });
            setSelectedId(null);
          }}
        >
          DELETE
        </button>
        <button
          type="button"
          className="lab-btn"
          disabled={!canSaveOrBroadcast}
          onClick={() => apply({
            op: "displayPanelBroadcast",
            color: seat.color,
            ...(title.trim() !== "" ? { title: title.trim() } : {}),
            ...(body.trim() !== "" ? { body: body } : {})
          })}
        >
          BROADCAST
        </button>
        <button
          type="button"
          className="lab-btn"
          disabled={!canHide}
          onClick={() => apply({ op: "displayPanelHide", color: seat.color })}
        >
          HIDE
        </button>
        <button type="button" className="lab-btn" onClick={onCancel}>
          CANCEL
        </button>
      </div>
    </div>
  );
};
