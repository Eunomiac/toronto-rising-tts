import type { DisplayBroadcast } from "../pcSheet/types.js";

/** Dropdown / list label: saved title, else the first non-empty body line. */
export const broadcastLabel = (row: DisplayBroadcast): string => {
  const title = row.title?.trim() ?? "";
  if (title !== "") {
    return title;
  }
  const firstLine = (row.body ?? "").split(/\r?\n/).map((line) => line.trim()).find((line) => line !== "") ?? "";
  return firstLine !== "" ? firstLine : "(untitled)";
};

export const hasBroadcastText = (title: string, body: string): boolean =>
  title.trim() !== "" || body.trim() !== "";

export const canDeleteBroadcast = (selectedId: string | null, saved: readonly DisplayBroadcast[]): boolean =>
  selectedId !== null && saved.some((row) => row.id === selectedId);
