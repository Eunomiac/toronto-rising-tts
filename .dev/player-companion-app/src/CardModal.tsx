import { useEffect, useRef, useState, type ReactNode, type MouseEvent, type PointerEvent } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import {
  identityCardZoom,
  panCardZoom,
  pinchDistance,
  pinchMidpoint,
  scaleAroundPoint,
  toggleDoubleTapZoom,
  type CardZoomTransform,
} from './cardZoom';

interface CardModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** Accessible name when visible titles are omitted. */
  readonly ariaLabel: string;
  /** Marks this dialog so an open menu can stay open while it is showing. */
  readonly marker?: string;
  readonly children: ReactNode;
}

const TAP_MOVE_PX = 10;
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_PX = 28;

function localPoint(event: PointerEvent<HTMLDivElement>, el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

/**
 * Full-screen dimmed overlay. Clicks outside any `[data-card-surface]` close
 * without forwarding through to the map. Card images (and flip controls) mark
 * themselves as the only interactive surface. Pinch and drag zoom the cards.
 */
export function CardModal({ open, onClose, ariaLabel, marker, children }: CardModalProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<CardZoomTransform>(identityCardZoom);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; zoom: CardZoomTransform } | null>(null);
  const panRef = useRef<{ x: number; y: number; zoom: CardZoomTransform } | null>(null);
  const movedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const lastTapRef = useRef<{ t: number; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!open) {
      setZoom(identityCardZoom());
      pointersRef.current.clear();
      pinchRef.current = null;
      panRef.current = null;
      return undefined;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  useEffect(() => {
    setZoom(identityCardZoom());
  }, [ariaLabel]);

  useGSAP(() => {
    if (!open || !rootRef.current) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      || import.meta.env.MODE === 'test';
    if (reduced) {
      gsap.set(rootRef.current, { clearProps: 'opacity' });
      return;
    }
    gsap.fromTo(rootRef.current, { autoAlpha: 0 }, {
      autoAlpha: 1,
      duration: 0.28,
      ease: 'power2.out',
    });
  }, { dependencies: [open], revertOnUpdate: true });

  if (!open) return null;

  const eventOnCardSurface = (event: MouseEvent<HTMLDivElement>) => {
    const native = event.nativeEvent;
    const path = typeof native.composedPath === 'function' ? native.composedPath() : [];
    for (const node of path) {
      if (node instanceof Element && node.hasAttribute('data-card-surface')) return true;
    }
    const target = event.target;
    return target instanceof Element && Boolean(target.closest('[data-card-surface]'));
  };

  const onBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
      suppressClickRef.current = false;
      return;
    }
    if (eventOnCardSurface(event)) return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage) return;
    const point = localPoint(event, stage);
    pointersRef.current.set(event.pointerId, point);
    movedRef.current = false;
    // Capture for pinch / pan. Avoid capturing the first tap on hub flip buttons so
    // their click still fires; otherwise capture so multi-touch zoom stays reliable.
    const onFlipHit = event.target instanceof Element
      && Boolean(event.target.closest('.card-modal__hit'));
    const shouldCapture = pointersRef.current.size >= 2
      || zoomRef.current.scale > 1
      || !onFlipHit;
    if (shouldCapture) {
      try {
        stage.setPointerCapture(event.pointerId);
      } catch {
        // jsdom and some browsers reject capture on a detached or non-capturing target.
      }
    }
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      if (a && b) {
        pinchRef.current = { distance: pinchDistance(a, b), zoom: zoomRef.current };
        panRef.current = null;
        movedRef.current = true;
        suppressClickRef.current = true;
      }
      return;
    }
    pinchRef.current = null;
    panRef.current = { x: point.x, y: point.y, zoom: zoomRef.current };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage || !pointersRef.current.has(event.pointerId)) return;
    const point = localPoint(event, stage);
    pointersRef.current.set(event.pointerId, point);
    if (pointersRef.current.size >= 2 && pinchRef.current) {
      event.preventDefault();
      const [a, b] = [...pointersRef.current.values()];
      if (!a || !b) return;
      const distance = pinchDistance(a, b);
      if (distance < 1 || pinchRef.current.distance < 1) return;
      const nextScale = pinchRef.current.zoom.scale * (distance / pinchRef.current.distance);
      const mid = pinchMidpoint(a, b);
      setZoom(scaleAroundPoint(
        pinchRef.current.zoom,
        nextScale,
        mid.x,
        mid.y,
        stage.clientWidth,
        stage.clientHeight,
      ));
      return;
    }
    const pan = panRef.current;
    if (!pan || zoomRef.current.scale <= 1) return;
    const dx = point.x - pan.x;
    const dy = point.y - pan.y;
    if (Math.hypot(dx, dy) > TAP_MOVE_PX) {
      movedRef.current = true;
      suppressClickRef.current = true;
    }
    if (!movedRef.current) return;
    event.preventDefault();
    setZoom(panCardZoom(pan.zoom, dx, dy));
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    const point = stage ? localPoint(event, stage) : { x: event.clientX, y: event.clientY };
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) panRef.current = null;
    if (movedRef.current || pointersRef.current.size > 0) return;
    const now = typeof event.timeStamp === 'number' && event.timeStamp > 0
      ? event.timeStamp
      : performance.now();
    const previous = lastTapRef.current;
    if (
      previous
      && now - previous.t <= DOUBLE_TAP_MS
      && Math.hypot(point.x - previous.x, point.y - previous.y) <= DOUBLE_TAP_PX
      && stage
    ) {
      lastTapRef.current = null;
      zoomToPoint(event.clientX, event.clientY);
      return;
    }
    lastTapRef.current = { t: now, x: point.x, y: point.y };
  };

  const zoomToPoint = (clientX: number, clientY: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    suppressClickRef.current = true;
    setZoom(toggleDoubleTapZoom(
      zoomRef.current,
      clientX - rect.left,
      clientY - rect.top,
      Math.max(stage.clientWidth, 1),
      Math.max(stage.clientHeight, 1),
    ));
  };

  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClickRef.current = false;
  };

  const onDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    zoomToPoint(event.clientX, event.clientY);
  };

  const onCloseButton = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };

  return (
    <div
      ref={rootRef}
      className="card-modal"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      data-modal={marker}
      data-note-surface="card-modal"
      onMouseDown={onBackdrop}
      onClick={onBackdrop}
    >
      <div
        ref={stageRef}
        className="card-modal__zoom"
        data-testid="card-zoom-stage"
        data-scale={zoom.scale.toFixed(2)}
        style={{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onClickCapture={onClickCapture}
      >
        <div className="card-modal__content">
          {children}
        </div>
      </div>
      {/* Outside the zoom stage so pinch/pan never moves the dismiss affordance. */}
      <button
        type="button"
        className="card-modal__close"
        aria-label="Close"
        data-testid="card-modal-close"
        data-card-surface
        onMouseDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onClick={onCloseButton}
      >
        ×
      </button>
    </div>
  );
}
