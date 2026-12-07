/**
 * Where an expanded note card should sit so its buttons stay inside the panel.
 * `anchorY` and the result are panel content coordinates (they include scroll).
 * The stored pin position is not changed.
 */
export const fitCardTop = (
  anchorY: number,
  cardHeight: number,
  scrollTop: number,
  clientHeight: number,
  margin: number
): number => {
  const min = scrollTop + margin;
  const room = clientHeight - margin * 2;
  const height = Math.min(Math.max(cardHeight, 0), Math.max(room, 0));
  const max = scrollTop + clientHeight - margin - height;
  if (max <= min) {
    return min;
  }
  return Math.min(Math.max(anchorY, min), max);
};

/** Tallest a card may be and still keep its margin inside the visible panel. */
export const cardMaxHeight = (clientHeight: number, margin: number): number =>
  Math.max(clientHeight - margin * 2, 0);
