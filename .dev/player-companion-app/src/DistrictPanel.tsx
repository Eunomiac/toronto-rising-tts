import { useEffect, useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import type { Feature, MultiPolygon } from 'geojson';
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
  key: 'affair' | 'association' | 'clout' | 'utility';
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

export function DistrictPanel({
  districts,
  pathDistrict,
  sheetOnlyDistricts = [],
  selectedKey,
  onClear,
}: DistrictPanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  const [openAspect, setOpenAspect] = useState(0);
  const choices: DistrictPanelFacts[] = [
    ...districts.map((feature) => feature.properties),
    ...(pathDistrict ? [pathDistrict] : []),
    ...sheetOnlyDistricts,
  ];
  const selected = choices.find((district) => district.key === selectedKey) ?? null;

  useEffect(() => {
    setOpenAspect(0);
  }, [selectedKey]);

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

  return (
    <aside
      ref={panelRef}
      className="district-panel"
      data-note-surface="district-panel"
      data-gsap="district-panel"
      aria-label="District details"
    >
      <div className="district-panel__handle" aria-hidden="true" />
      <div className="district-panel__content" data-testid="selected-district">
        <div className="district-panel__title-row">
          <p className="district-panel__resonance district-panel__resonance--plus">
            {resonanceName(selected.resonancePlus)} +
          </p>
          <h2 data-gsap="district-panel-title">{selected.name}</h2>
          <p className="district-panel__resonance district-panel__resonance--minus">
            {resonanceName(selected.resonanceMinus)} −
          </p>
          <button type="button" onClick={onClear} aria-label="Close district details">×</button>
        </div>

        <div className="district-panel__body">
          <ul className="district-panel__stats" aria-label="Homestead values">
            {HOMESTEAD_STATS.map((stat) => (
              <li key={stat.key}>
                <span
                  className="district-panel__stat-icon"
                  style={{ ['--glyph' as string]: `url(${stat.icon})` }}
                  aria-hidden="true"
                />
                <span className="district-panel__stat-value">{selected[stat.key]}</span>
                <span className="district-panel__stat-label">{stat.label}</span>
              </li>
            ))}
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
        </div>

        {chips.length > 0 ? (
          <div className="district-panel__chips" aria-label="Domain control bonuses">
            {chips.map((chip, index) => (
              <span key={`${chip}-${index}`} className="district-panel__chip">{chip}</span>
            ))}
          </div>
        ) : null}

        {selected.huntingDifficulty != null ? (
          <p className="district-panel__hunting">
            Hunting difficulty <strong>{selected.huntingDifficulty}</strong>
          </p>
        ) : null}
      </div>
    </aside>
  );
}
