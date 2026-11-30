import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import type { Feature, MultiPolygon } from 'geojson';
import { homesteadRatingLabel, type HomesteadTrait } from './mapOverlays';
import type {
  DistrictAspect,
  DistrictDomainControl,
  DistrictFeatureProperties,
  NetworkDistrictFacts,
  SheetOnlyDistrictFacts,
} from './types';

interface DistrictPanelProps {
  districts: Array<Feature<MultiPolygon, DistrictFeatureProperties>>;
  pathDistrict?: NetworkDistrictFacts;
  sheetOnlyDistricts?: SheetOnlyDistrictFacts[];
  selectedKey: string | null;
  onClear: () => void;
}

type DistrictPanelFacts = {
  key: string;
  name: string;
  huntingDifficulty: number | null;
  resonancePlus: string;
  resonanceMinus: string;
  affair: number;
  association: number;
  clout: number;
  utility: number;
  aspects: DistrictAspect[];
  domainControl: DistrictDomainControl;
};

const HOMESTEAD_STATS: Array<{
  key: HomesteadTrait;
  label: string;
  icon: string;
}> = [
  { key: 'affair', label: 'Affair', icon: '/assets/icons/left_panel/homestead/affair.svg' },
  { key: 'association', label: 'Association', icon: '/assets/icons/left_panel/homestead/association.svg' },
  { key: 'clout', label: 'Clout', icon: '/assets/icons/left_panel/homestead/clout.svg' },
  { key: 'utility', label: 'Utility', icon: '/assets/icons/left_panel/homestead/utility.svg' },
];

function resonanceName(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function domainChips(control: DistrictDomainControl): string[] {
  return [control.minor, control.major, control.full].filter((value): value is string => Boolean(value));
}

function HuntingDroplets({ count }: { count: number }) {
  const droplets = Math.max(0, Math.min(12, count));
  if (droplets === 0) return null;
  return (
    <span className="district-panel__droplets" aria-label={`Hunting difficulty ${droplets}`}>
      {Array.from({ length: droplets }, (_, index) => (
        <img
          key={index}
          className="district-panel__droplet"
          src="/assets/icons/blood-droplet.svg"
          alt=""
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function DistrictPanel({
  districts,
  pathDistrict,
  sheetOnlyDistricts = [],
  selectedKey,
  onClear,
}: DistrictPanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  const domainStripRef = useRef<HTMLDivElement>(null);
  const [openAspect, setOpenAspect] = useState(0);
  const [openStat, setOpenStat] = useState<HomesteadTrait | null>(null);
  const choices: DistrictPanelFacts[] = [
    ...districts.map((feature) => feature.properties),
    ...(pathDistrict ? [pathDistrict] : []),
    ...sheetOnlyDistricts,
  ];
  const selected = choices.find((district) => district.key === selectedKey) ?? null;

  useEffect(() => {
    setOpenAspect(0);
    setOpenStat(null);
  }, [selectedKey]);

  useEffect(() => {
    if (!openStat) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-district-stat]')) return;
      setOpenStat(null);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [openStat]);

  useLayoutEffect(() => {
    const strip = domainStripRef.current;
    if (!strip) return undefined;
    const fit = () => {
      strip.style.setProperty('--domain-scale', '1');
      const parent = strip.parentElement;
      if (!parent) return;
      const available = parent.clientWidth;
      const needed = strip.scrollWidth;
      if (needed <= 0 || available <= 0) return;
      const scale = Math.min(1, available / needed);
      strip.style.setProperty('--domain-scale', String(scale));
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(fit);
    observer.observe(strip);
    if (strip.parentElement) observer.observe(strip.parentElement);
    return () => observer.disconnect();
  }, [selectedKey, selected?.domainControl.minor, selected?.domainControl.major, selected?.domainControl.full]);

  useGSAP(() => {
    if (!selected || !panelRef.current) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      || import.meta.env.MODE === 'test';
    if (reducedMotion) {
      gsap.set(panelRef.current, { clearProps: 'transform,opacity,visibility' });
      return;
    }
    gsap.fromTo(panelRef.current, { y: 18, autoAlpha: 0 }, {
      y: 0,
      autoAlpha: 1,
      duration: 0.42,
      ease: 'power2.out',
      clearProps: 'transform,opacity,visibility',
    });
  }, { dependencies: [selectedKey], revertOnUpdate: true });

  if (!selected) return null;

  const chips = domainChips(selected.domainControl);
  const hunting = selected.huntingDifficulty;

  return (
    <aside
      ref={panelRef}
      className="district-panel"
      data-note-surface="district-panel"
      data-gsap="district-panel"
      aria-label="District details"
    >
      <div className="district-panel__content" data-testid="selected-district">
        <h2 className="district-panel__title" data-gsap="district-panel-title">{selected.name}</h2>

        <div className="district-panel__meta">
          <p className="district-panel__resonance district-panel__resonance--plus">
            {resonanceName(selected.resonancePlus)} +
          </p>
          <div className="district-panel__meta-center">
            <span className="district-panel__title-inline" aria-hidden="true">{selected.name}</span>
            {hunting != null ? <HuntingDroplets count={hunting} /> : null}
          </div>
          <p className="district-panel__resonance district-panel__resonance--minus">
            {resonanceName(selected.resonanceMinus)} −
          </p>
        </div>

        <div className="district-panel__body">
          <ul className="district-panel__stats" aria-label="Homestead values">
            {HOMESTEAD_STATS.map((stat) => {
              const open = openStat === stat.key;
              return (
                <li key={stat.key} data-district-stat={stat.key}>
                  <button
                    type="button"
                    className={`district-panel__stat${open ? ' is-open' : ''}`}
                    aria-expanded={open}
                    aria-label={`${stat.label} ${selected[stat.key]}`}
                    onClick={() => setOpenStat(open ? null : stat.key)}
                  >
                    <span
                      className="district-panel__stat-icon"
                      style={{ ['--glyph' as string]: `url(${stat.icon})` }}
                      aria-hidden="true"
                    />
                    <span className="district-panel__stat-value">{selected[stat.key]}</span>
                  </button>
                  {open ? (
                    <span className="district-panel__stat-popup" role="status">
                      <strong>{stat.label.toUpperCase()}:</strong>
                      <span>{homesteadRatingLabel(stat.key, selected[stat.key])}</span>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <div className="district-panel__aspects">
            {selected.aspects.length === 0 ? (
              <p className="district-panel__empty">No aspects are listed for this district.</p>
            ) : selected.aspects.map((aspect, index) => {
              const open = openAspect === index;
              return (
                <button
                  key={`${aspect.title}-${index}`}
                  type="button"
                  className={`district-panel__aspect${open ? ' is-open' : ''}`}
                  aria-expanded={open}
                  onClick={() => setOpenAspect(open ? -1 : index)}
                >
                  <span className="district-panel__aspect-title">{aspect.title}</span>
                  {open ? (
                    <span className="district-panel__aspect-content">{aspect.content}</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {chips.length > 0 ? (
            <div className="district-panel__domain-side" aria-label="Domain control bonuses">
              {chips.map((chip, index) => (
                <span key={`${chip}-${index}`} className="district-panel__domain-side-item">{chip}</span>
              ))}
            </div>
          ) : null}
        </div>

        {chips.length > 0 ? (
          <div className="district-panel__domain-strip-wrap">
            <div
              ref={domainStripRef}
              className="district-panel__domain-strip"
              aria-label="Domain control bonuses"
            >
              {chips.map((chip, index) => (
                <span key={`${chip}-${index}`} className="district-panel__domain-strip-item">{chip}</span>
              ))}
            </div>
          </div>
        ) : null}

        {/* Escape still clears via App; keep a visually hidden control for tests/a11y. */}
        <button type="button" className="district-panel__sr-close" onClick={onClear}>
          Close district details
        </button>
      </div>
    </aside>
  );
}
