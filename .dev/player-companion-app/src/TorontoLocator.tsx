import { useEffect, useRef } from 'react';
import { Marker, type Map } from 'maplibre-gl';
import gsap from 'gsap';
import { PLAYER_MAP_HOME_ZOOM, TORONTO_HOME } from './sessionPins';

const SHOW_MAX_ZOOM = 9.5;
/** Tip of the teardrop (bottom center). Rotate the spin layer around the tip. */
const ROTATION_ORIGIN = '50% 100%';
/** Clear of icon rail (left), header, and district chrome (bottom). */
const EDGE_INSET = { top: 140, right: 72, bottom: 260, left: 160 };

interface TorontoLocatorProps {
  readonly map: Map | null;
  /** Preferred home center (e.g. densest player pins); falls back to downtown Toronto. */
  readonly resolveHomeCenter?: () => [number, number];
}

function clampToEdge(
  point: { x: number; y: number },
  width: number,
  height: number,
): { x: number; y: number; offscreen: boolean } {
  const left = EDGE_INSET.left;
  const right = width - EDGE_INSET.right;
  const top = EDGE_INSET.top;
  const bottom = height - EDGE_INSET.bottom;
  const inside = point.x >= left && point.x <= right && point.y >= top && point.y <= bottom;
  if (inside) return { x: point.x, y: point.y, offscreen: false };
  const cx = width / 2;
  const cy = height / 2;
  const dx = point.x - cx;
  const dy = point.y - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy, offscreen: true };
  const scaleX = dx === 0 ? Number.POSITIVE_INFINITY : ((dx > 0 ? right : left) - cx) / dx;
  const scaleY = dy === 0 ? Number.POSITIVE_INFINITY : ((dy > 0 ? bottom : top) - cy) / dy;
  const scale = Math.min(Math.abs(scaleX), Math.abs(scaleY));
  return { x: cx + dx * scale, y: cy + dy * scale, offscreen: true };
}

export function TorontoLocator({ map, resolveHomeCenter }: TorontoLocatorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const spinRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<Marker | null>(null);
  const pulseRef = useRef<gsap.core.Tween | null>(null);
  const resolveHomeCenterRef = useRef(resolveHomeCenter);
  resolveHomeCenterRef.current = resolveHomeCenter;

  useEffect(() => {
    if (!map || !hostRef.current) return undefined;
    const host = hostRef.current;
    const spin = spinRef.current;
    // Tip of the teardrop is at the bottom of the SVG — pin that to the city aim-point.
    // Never write host.style.transform: MapLibre owns that for marker placement.
    const marker = new Marker({ element: host, anchor: 'bottom' })
      .setLngLat(TORONTO_HOME)
      .addTo(map);
    markerRef.current = marker;

    const sync = () => {
      const zoom = map.getZoom();
      const visible = zoom <= SHOW_MAX_ZOOM;
      host.style.display = visible ? '' : 'none';
      if (!visible) {
        pulseRef.current?.pause();
        return;
      }
      const projected = map.project(TORONTO_HOME);
      const width = map.getContainer().clientWidth;
      const height = map.getContainer().clientHeight;
      const edge = clampToEdge(projected, width, height);
      if (edge.offscreen) {
        const lngLat = map.unproject([edge.x, edge.y]);
        marker.setLngLat(lngLat);
        // Unrotated tip points down (+y). Aim the tip at Toronto from the edge point.
        const angle = (Math.atan2(projected.y - edge.y, projected.x - edge.x) * 180) / Math.PI - 90;
        if (spin) {
          spin.style.transformOrigin = ROTATION_ORIGIN;
          spin.style.transform = `rotate(${angle}deg)`;
        }
        host.classList.add('is-offscreen');
        if (!pulseRef.current) {
          pulseRef.current = gsap.to(host, {
            filter: 'drop-shadow(0 0 10px rgba(255,40,40,0.95))',
            duration: 0.85,
            yoyo: true,
            repeat: -1,
            ease: 'sine.inOut',
          });
        } else pulseRef.current.play();
      } else {
        marker.setLngLat(TORONTO_HOME);
        if (spin) {
          spin.style.transform = '';
          spin.style.transformOrigin = '';
        }
        host.classList.remove('is-offscreen');
        pulseRef.current?.pause(0);
        host.style.filter = '';
      }
    };

    const onClick = () => {
      const center = resolveHomeCenterRef.current?.() ?? TORONTO_HOME;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        map.jumpTo({ center, zoom: PLAYER_MAP_HOME_ZOOM });
        return;
      }
      // Pan at current zoom, then zoom in (pin 28).
      const panMs = 700;
      map.easeTo({
        center,
        zoom: map.getZoom(),
        duration: panMs,
      });
      window.setTimeout(() => {
        if (!map.getContainer().isConnected) return;
        map.easeTo({
          center,
          zoom: PLAYER_MAP_HOME_ZOOM,
          duration: 750,
        });
      }, panMs);
    };
    host.addEventListener('click', onClick);
    map.on('move', sync);
    map.on('zoom', sync);
    map.on('resize', sync);
    sync();

    return () => {
      host.removeEventListener('click', onClick);
      map.off('move', sync);
      map.off('zoom', sync);
      map.off('resize', sync);
      pulseRef.current?.kill();
      pulseRef.current = null;
      marker.remove();
      markerRef.current = null;
    };
  }, [map]);

  return (
    <div ref={hostRef} className="toronto-locator" role="button" tabIndex={0} aria-label="Return to Toronto" style={{ display: 'none' }}>
      <div ref={spinRef} className="toronto-locator__spin">
        <img
          className="toronto-locator__outer"
          src="/assets/icons/toronto_locator/toronto_locator_outer.svg"
          alt=""
        />
        <img
          className="toronto-locator__inner"
          src="/assets/icons/toronto_locator/toronto_locator_inner.svg"
          alt=""
        />
      </div>
    </div>
  );
}
