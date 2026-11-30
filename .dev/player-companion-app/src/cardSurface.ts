/**
 * True when (clientX, clientY) lands on the painted object-fit:contain pixels,
 * not the letterboxed empty area inside the element's layout box.
 */
export function pointOnContainedImage(
  img: HTMLImageElement,
  clientX: number,
  clientY: number,
): boolean {
  const rect = img.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const naturalW = img.naturalWidth;
  const naturalH = img.naturalHeight;
  if (naturalW <= 0 || naturalH <= 0) {
    return clientX >= rect.left
      && clientX <= rect.right
      && clientY >= rect.top
      && clientY <= rect.bottom;
  }
  const scale = Math.min(rect.width / naturalW, rect.height / naturalH);
  const contentW = naturalW * scale;
  const contentH = naturalH * scale;
  const left = rect.left + (rect.width - contentW) / 2;
  const top = rect.top + (rect.height - contentH) / 2;
  return clientX >= left
    && clientX <= left + contentW
    && clientY >= top
    && clientY <= top + contentH;
}

/**
 * Whether a click/mousedown should stay on the card (no backdrop dismiss).
 * Letterboxed padding around object-fit:contain graphics counts as outside.
 */
export function eventOnCardSurface(
  event: { target: EventTarget | null; clientX: number; clientY: number; nativeEvent?: Event },
): boolean {
  const native = event.nativeEvent;
  const path = native && typeof (native as { composedPath?: () => EventTarget[] }).composedPath === 'function'
    ? (native as { composedPath: () => EventTarget[] }).composedPath()
    : [];
  const nodes: EventTarget[] = path.length > 0
    ? path
    : (event.target ? [event.target] : []);

  for (const node of nodes) {
    if (!(node instanceof Element) || !node.hasAttribute('data-card-surface')) continue;

    // Close X and other non-image surfaces keep their full hit box.
    if (!(node instanceof HTMLImageElement) && !node.querySelector('img')) {
      return true;
    }

    const img = node instanceof HTMLImageElement
      ? node
      : node.querySelector('img');
    if (img instanceof HTMLImageElement) {
      return pointOnContainedImage(img, event.clientX, event.clientY);
    }
    return true;
  }

  if (event.target instanceof Element) {
    const closest = event.target.closest('[data-card-surface]');
    if (!closest) return false;
    if (!(closest instanceof HTMLImageElement) && !closest.querySelector('img')) return true;
    const img = closest instanceof HTMLImageElement
      ? closest
      : closest.querySelector('img');
    if (img instanceof HTMLImageElement) {
      return pointOnContainedImage(img, event.clientX, event.clientY);
    }
    return true;
  }
  return false;
}
