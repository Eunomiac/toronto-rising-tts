import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import type {
  DistrictFeatureProperties,
  NetworkDistrictFacts,
  PublicSiteProperties,
  RegionFeatureProperties,
  SheetOnlyDistrictFacts,
} from './types';
import {
  DOMAIN_CATALOG,
  EMPTY_DOMAIN_SELECTION,
  domainMenu,
  domainMenuItemSelected,
  splitDomainMenu,
  toggleDomainAffiliation,
  toggleDomainKey,
  toggleDomainMenuItem,
  type DomainSelection,
} from './domains';
import { COTERIE_CATALOG, coterieMenu } from './coteries';
import { isMobileLandscape, isMobileViewport } from './layoutMode';
import {
  HOMESTEAD_BLURBS,
  HOMESTEAD_TRAITS,
  HUNTING_FLAVORS,
  type HomesteadTrait,
  type HuntingFlavor,
  type MapOverlaySelection,
} from './mapOverlays';

export type IconRailMenuId = 'map-layers' | 'domains' | 'coteries' | 'hunting' | 'homestead' | 'sites';

interface IconRailProps {
  regions: RegionFeatureProperties[];
  districts: DistrictFeatureProperties[];
  pathDistrict?: NetworkDistrictFacts;
  sheetOnlyDistricts?: SheetOnlyDistrictFacts[];
  regionVisibility: Record<string, boolean>;
  selectedDistrictKey: string | null;
  sites?: PublicSiteProperties[];
  toggledSiteKeys?: readonly string[];
  overlay: MapOverlaySelection;
  domainSelection?: DomainSelection;
  onToggleRegion: (key: string) => void;
  onSelectDistrict: (key: string) => void;
  onToggleSite?: (key: string) => void;
  onFocusHub?: (key: string) => void;
  onOverlayChange: (overlay: MapOverlaySelection) => void;
  onDomainSelectionChange?: (selection: DomainSelection) => void;
  onOpenCoterie?: (key: string) => void;
}

function districtSortName(name: string) {
  return name.replace(/^the\s+/i, '');
}

const MENUS: Array<{ id: IconRailMenuId; label: string; icon: string }> = [
  { id: 'map-layers', label: 'Map Layers', icon: '/assets/icons/left_panel/map_layers.svg' },
  { id: 'sites', label: 'Sites', icon: '/assets/icons/left_panel/sites_of_interest.svg' },
  { id: 'domains', label: 'Domains', icon: '/assets/icons/left_panel/domains.svg' },
  { id: 'coteries', label: 'Coteries', icon: '/assets/icons/left_panel/coteries.svg' },
  { id: 'hunting', label: 'Hunting', icon: '/assets/icons/left_panel/hunting.svg' },
  { id: 'homestead', label: 'Homestead', icon: '/assets/icons/left_panel/homestead.svg' },
];

// The diamond art is a square rotated 45° inside a 129 viewBox. Counter-rotating
// and scaling by this ratio stands that square up at the button's full size.
const DIAMOND_SQUARE_SCALE = 129 / 90.5097;
const HOVER_SCALE = 1.25;
const GLYPH_REST = '#e6c36a';
const GLYPH_HOVER = '#ffffff';

function resolveRailOpenSide(el: HTMLElement): 'left' | 'right' {
  const rect = el.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  return (window.innerWidth - centerX) >= centerX ? 'right' : 'left';
}

function allowsRailHoverLift() {
  // No hover lift on phones (width gate) or coarse / no-hover pointers — sticky :hover after tap.
  if (isMobileViewport()) return false;
  return window.matchMedia('(pointer: fine)').matches
    && window.matchMedia('(hover: hover)').matches;
}

function IconRailItem({
  menu,
  isOpen,
  wide,
  onToggle,
  children,
}: {
  menu: (typeof MENUS)[number];
  isOpen: boolean;
  wide?: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const itemRef = useRef<HTMLDivElement>(null);
  const openTl = useRef<gsap.core.Timeline | null>(null);
  const entryTl = useRef<gsap.core.Tween | null>(null);
  const playOpenRef = useRef<() => void>(() => {});
  const isOpenRef = useRef(isOpen);
  const shownRef = useRef(isOpen);
  const openSideRef = useRef<'left' | 'right'>('right');
  const [openSide, setOpenSide] = useState<'left' | 'right'>('right');
  const [, setGeneration] = useState(0);
  isOpenRef.current = isOpen;
  if (isOpen) shownRef.current = true;
  const skipMotion = import.meta.env.MODE === 'test'
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shown = skipMotion ? isOpen : isOpen || shownRef.current;

  useGSAP((_context, contextSafe) => {
    const item = itemRef.current;
    if (!item || !contextSafe || skipMotion) return;
    const button = item.querySelector<HTMLElement>('.icon-rail__button');
    const lift = item.querySelector<HTMLElement>('.icon-rail__lift');
    const expand = item.querySelector<HTMLElement>('.icon-rail__expand');
    const diamond = item.querySelector<HTMLElement>('.icon-rail__diamond');
    const glyph = item.querySelector<HTMLElement>('.icon-rail__glyph');
    const hoverLabel = item.querySelector<HTMLElement>('.icon-rail__hover-label');
    const header = item.querySelector<HTMLElement>('.icon-rail__header');
    const panel = item.querySelector<HTMLElement>('.icon-rail__panel');
    const sheet = item.querySelector<HTMLElement>('.icon-rail__sheet');
    if (!button || !lift || !expand || !diamond || !glyph || !hoverLabel || !header || !panel || !sheet) return;

    const busy = () => isOpenRef.current || (openTl.current?.totalProgress() ?? 0) > 0.001;
    const hoverLift = allowsRailHoverLift();
    const originFor = (side: 'left' | 'right') => (side === 'left' ? 'right center' : 'left center');
    const resetFaceRest = () => {
      const origin = originFor(openSideRef.current);
      gsap.set(diamond, { rotation: 0, scale: 1, transformOrigin: '50% 50%' });
      gsap.set(lift, { scale: 1, transformOrigin: origin });
      gsap.set(expand, { scaleX: 1, transformOrigin: origin });
      gsap.set(header, { width: 0 });
      gsap.set(glyph, { backgroundColor: GLYPH_REST });
      gsap.set(hoverLabel, { xPercent: -100 });
    };
    const finishClose = contextSafe(() => {
      if (isOpenRef.current) return;
      resetFaceRest();
      panel.style.removeProperty('min-width');
      shownRef.current = false;
      setGeneration((value) => value + 1);
    });

    gsap.set(hoverLabel, { xPercent: -100 });
    gsap.set(glyph, { backgroundColor: GLYPH_REST });
    gsap.set(lift, { transformOrigin: 'left center', scale: 1 });
    gsap.set(expand, { transformOrigin: 'left center', scaleX: 1 });
    gsap.set(header, { width: 0 });
    gsap.set(panel, { height: 0, overflow: 'hidden' });
    gsap.set(sheet, { yPercent: -100 });

    const playHover = () => {
      if (!hoverLift || busy()) return;
      const origin = originFor(openSideRef.current);
      gsap.to(lift, { scale: HOVER_SCALE, duration: 0.22, ease: 'power2.out', transformOrigin: origin, overwrite: 'auto' });
      gsap.to(glyph, { backgroundColor: GLYPH_HOVER, duration: 0.22, overwrite: 'auto' });
      gsap.to(hoverLabel, { xPercent: 0, duration: 0.28, ease: 'power2.out', overwrite: 'auto' });
    };
    const stopHover = () => {
      if (!hoverLift || busy()) return;
      const origin = originFor(openSideRef.current);
      gsap.to(lift, { scale: 1, duration: 0.2, ease: 'power2.inOut', transformOrigin: origin, overwrite: 'auto' });
      gsap.to(glyph, { backgroundColor: GLYPH_REST, duration: 0.2, overwrite: 'auto' });
      gsap.to(hoverLabel, { xPercent: -100, duration: 0.22, ease: 'power2.in', overwrite: 'auto' });
    };

    const playOpen = contextSafe(() => {
      const wasHidden = panel.hidden;
      panel.hidden = false;
      const buttonWidth = button.offsetWidth;
      // Short option lists (Hunting, etc.) can be narrower than the header label —
      // grow the panel so "HUNTING" / "HOMESTEAD" are never cropped.
      const headerText = item.querySelector<HTMLElement>('.icon-rail__header-text');
      const labelWidth = headerText?.scrollWidth ?? 0;
      const side = resolveRailOpenSide(item);
      openSideRef.current = side;
      setOpenSide(side);
      const origin = originFor(side);
      // Touch / coarse: keep rest scale so open never looks like a stuck hover lift.
      const faceScale = hoverLift ? HOVER_SCALE : 1;
      const minForLabel = buttonWidth * faceScale + labelWidth;
      if (buttonWidth > 0 && panel.offsetWidth < minForLabel) {
        panel.style.minWidth = `${Math.ceil(minForLabel)}px`;
      }
      const menuWidth = panel.offsetWidth;
      panel.hidden = wasHidden;
      if (menuWidth === 0 || buttonWidth === 0) return;

      const headerWidth = Math.max(0, menuWidth - (buttonWidth * faceScale));
      const expandScaleX = menuWidth / (buttonWidth * faceScale);

      const alreadyBig = hoverLift && Number(gsap.getProperty(lift, 'scale')) > 1.08;
      entryTl.current?.kill();
      openTl.current?.kill();
      gsap.killTweensOf([lift, expand, diamond, glyph, hoverLabel, header, panel, sheet]);
      gsap.set(hoverLabel, { xPercent: -100 });
      gsap.set(glyph, { backgroundColor: GLYPH_REST });
      gsap.set(diamond, { rotation: 0, scale: 1, transformOrigin: '50% 50%' });
      gsap.set(lift, { transformOrigin: origin, scale: alreadyBig ? faceScale : 1 });
      gsap.set(expand, { transformOrigin: origin, scaleX: 1 });
      gsap.set(header, { width: 0 });
      gsap.set(panel, { height: 0, overflow: 'hidden' });
      gsap.set(sheet, { yPercent: -100 });

      const liftScale = { scale: alreadyBig ? faceScale : 1 };
      const applyLiftScale = () => gsap.set(lift, { scale: liftScale.scale, transformOrigin: origin });
      const tl = gsap.timeline({
        paused: true,
        onReverseComplete: () => {
          // Force rest transforms — reverse can leave diamond/expand scale stuck after a fast close.
          resetFaceRest();
          finishClose();
          // Never re-apply hover after close on touch — :hover sticks after tap.
          if (hoverLift && button.matches(':hover')) playHover();
        },
      });
      tl.addLabel('spin', 0);
      tl.to(diamond, {
        rotation: -45,
        scale: DIAMOND_SQUARE_SCALE,
        duration: 0.26,
        ease: 'power2.inOut',
        transformOrigin: '50% 50%',
      }, 'spin');
      tl.addLabel('grow', 'spin+=0.26');
      if (hoverLift) {
        tl.fromTo(liftScale, { scale: alreadyBig ? faceScale : 1 }, {
          scale: faceScale,
          duration: alreadyBig ? 0.01 : 0.16,
          ease: 'power2.out',
          immediateRender: false,
          onUpdate: applyLiftScale,
        }, 'grow');
        tl.addLabel('expand', alreadyBig ? 'grow' : 'grow+=0.16');
      } else {
        tl.addLabel('expand', 'grow');
      }
      tl.to(expand, {
        scaleX: expandScaleX,
        duration: 0.3,
        ease: 'power2.out',
        transformOrigin: origin,
      }, 'expand');
      tl.fromTo(header, { width: 0 }, {
        width: headerWidth,
        duration: 0.3,
        ease: 'power2.out',
        immediateRender: false,
      }, 'expand');
      tl.addLabel('menu', 'expand+=0.3');
      tl.to(panel, { height: 'auto', duration: 0.36, ease: 'power2.inOut' }, 'menu');
      tl.fromTo(sheet, { yPercent: -100 }, {
        yPercent: 0,
        duration: 0.36,
        ease: 'power2.out',
        immediateRender: false,
      }, 'menu');
      openTl.current = tl;

      const entry = tl.tweenFromTo(0, 'grow', {
        onComplete: () => {
          if (!isOpenRef.current) return;
          if (alreadyBig) {
            tl.seek('expand');
            liftScale.scale = faceScale;
            applyLiftScale();
          }
          tl.timeScale(1).play();
        },
      });
      entryTl.current = entry;
    });

    playOpenRef.current = playOpen;
    if (hoverLift) {
      button.addEventListener('pointerenter', playHover);
      button.addEventListener('pointerleave', stopHover);
    }
    return () => {
      entryTl.current?.kill();
      openTl.current?.kill();
      if (hoverLift) {
        button.removeEventListener('pointerenter', playHover);
        button.removeEventListener('pointerleave', stopHover);
      }
    };
  }, { scope: itemRef });

  useEffect(() => {
    if (skipMotion) {
      if (isOpen && itemRef.current) {
        const side = resolveRailOpenSide(itemRef.current);
        openSideRef.current = side;
        setOpenSide(side);
      }
      return;
    }
    const timeline = openTl.current;
    if (isOpen) {
      playOpenRef.current();
      return;
    }
    if (!timeline) return;
    if (timeline.totalProgress() === 0 && !entryTl.current?.isActive()) return;
    entryTl.current?.kill();
    timeline.timeScale(2).reverse();
  }, [isOpen, skipMotion]);

  return (
    <div
      ref={itemRef}
      className={`icon-rail__item${shown ? ' is-open' : ''}`}
      data-open-side={openSide}
    >
      <button
        type="button"
        className="icon-rail__button"
        data-gsap={`rail-face-${menu.id}`}
        aria-label={menu.label}
        aria-expanded={isOpen}
        aria-controls={`icon-rail-body-${menu.id}`}
        onClick={onToggle}
      >
        <span className="icon-rail__lift">
          <span className="icon-rail__expand">
            <span className="icon-rail__diamond" aria-hidden="true" />
          </span>
          <span className="icon-rail__glyph" style={{ ['--glyph' as string]: `url(${menu.icon})` }} aria-hidden="true" />
        </span>
        <span className="icon-rail__hover-window" aria-hidden="true">
          <span className="icon-rail__hover-label">{menu.label}</span>
        </span>
        <span className="icon-rail__header" aria-hidden="true">
          <span className="icon-rail__header-text">{menu.label}</span>
        </span>
      </button>
      <div
        id={`icon-rail-body-${menu.id}`}
        className={`icon-rail__panel${wide ? ' icon-rail__panel--wide' : ''}${menu.id === 'sites' ? ' icon-rail__panel--sites' : ''}${menu.id === 'domains' ? ' icon-rail__panel--domains' : ''}`}
        data-gsap={`rail-body-${menu.id}`}
        hidden={!shown}
      >
        <div className="icon-rail__sheet">
          {children}
        </div>
      </div>
    </div>
  );
}

const HOMESTEAD_BLURB_PANEL_GAP_PX = 16;

function HomesteadBlurb({
  trait,
  open,
  onToggle,
}: {
  trait: HomesteadTrait;
  open: boolean;
  onToggle: () => void;
}) {
  const rootRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLParagraphElement>(null);

  // Anchor just above the live district panel height (not its max-height guess).
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    let panelObserver: ResizeObserver | null = null;
    const clearBottom = () => {
      root.style.removeProperty('bottom');
    };
    const syncToPanel = (panel: Element) => {
      const top = panel.getBoundingClientRect().top;
      root.style.bottom = `${Math.max(0, window.innerHeight - top + HOMESTEAD_BLURB_PANEL_GAP_PX)}px`;
    };
    const watchPanel = (panel: Element | null) => {
      panelObserver?.disconnect();
      panelObserver = null;
      if (!panel) {
        clearBottom();
        return;
      }
      syncToPanel(panel);
      panelObserver = new ResizeObserver(() => syncToPanel(panel));
      panelObserver.observe(panel);
    };
    const findPanel = () => document.querySelector('.district-panel');
    watchPanel(findPanel());

    const treeObserver = new MutationObserver(() => watchPanel(findPanel()));
    treeObserver.observe(document.body, { childList: true, subtree: true });
    const onResize = () => {
      const panel = findPanel();
      if (panel) syncToPanel(panel);
    };
    window.addEventListener('resize', onResize);

    return () => {
      treeObserver.disconnect();
      panelObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      clearBottom();
    };
  }, []);

  useGSAP(() => {
    const root = rootRef.current;
    const body = bodyRef.current;
    if (!root || !body) return;
    const reduced = import.meta.env.MODE === 'test'
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      gsap.set(body, { height: open ? 'auto' : 0, autoAlpha: open ? 1 : 0, overflow: 'hidden' });
      return;
    }
    if (open) {
      gsap.set(body, { overflow: 'hidden', display: 'block' });
      gsap.fromTo(body, { height: 0, autoAlpha: 0 }, {
        height: 'auto',
        autoAlpha: 1,
        duration: 0.32,
        ease: 'power2.out',
      });
    } else {
      gsap.to(body, {
        height: 0,
        autoAlpha: 0,
        duration: 0.24,
        ease: 'power2.in',
        onComplete: () => {
          gsap.set(body, { clearProps: 'display' });
        },
      });
    }
  }, { dependencies: [open, trait], scope: rootRef });

  return (
    <button
      ref={rootRef}
      type="button"
      className={`homestead-blurb${open ? ' is-expanded' : ''}`}
      data-gsap="homestead-blurb"
      aria-expanded={open}
      onClick={onToggle}
    >
      <h2>
        <span
          className="homestead-blurb__glyph"
          style={{
            '--glyph': `url('${HOMESTEAD_TRAITS.find((entry) => entry.id === trait)?.icon ?? ''}')`,
          } as CSSProperties}
          aria-hidden="true"
        />
        <span className="homestead-blurb__header">{HOMESTEAD_BLURBS[trait].title}</span>
      </h2>
      <p ref={bodyRef}>{HOMESTEAD_BLURBS[trait].body}</p>
    </button>
  );
}

export function IconRail({
  regions,
  districts,
  pathDistrict,
  sheetOnlyDistricts = [],
  regionVisibility,
  selectedDistrictKey,
  sites = [],
  toggledSiteKeys = [],
  overlay,
  domainSelection = EMPTY_DOMAIN_SELECTION,
  onToggleRegion,
  onSelectDistrict,
  onToggleSite,
  onFocusHub,
  onOverlayChange,
  onDomainSelectionChange,
  onOpenCoterie,
}: IconRailProps) {
  const rootRef = useRef<HTMLElement>(null);
  const columnRef = useRef<HTMLDivElement>(null);
  const [openMenu, setOpenMenu] = useState<IconRailMenuId | null>(null);
  const [expandedRail, setExpandedRail] = useState(false);
  const [homesteadBlurbOpen, setHomesteadBlurbOpen] = useState(false);
  const openMenuRef = useRef<IconRailMenuId | null>(null);
  openMenuRef.current = openMenu;
  const districtRows: Array<{ key: string; name: string; disabled?: boolean }> = [
    ...districts.map((district) => ({ key: district.key, name: district.name })),
    ...(pathDistrict ? [{ key: pathDistrict.key, name: pathDistrict.name }] : []),
    ...sheetOnlyDistricts.map((district) => ({ key: district.key, name: district.name })),
  ].sort((a, b) => districtSortName(a.name).localeCompare(districtSortName(b.name), 'en', { sensitivity: 'base' }));
  const bySiteName = (left: PublicSiteProperties, right: PublicSiteProperties) => (
    districtSortName(left.name).localeCompare(districtSortName(right.name), 'en', { sensitivity: 'base' })
  );
  const hubSites = sites.filter((site) => site.hub).sort(bySiteName);
  const otherSites = sites.filter((site) => !site.hub).sort(bySiteName);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current) return;
      if (rootRef.current.contains(event.target as Node)) return;
      if (event.target instanceof Node && document.querySelector('[data-modal="coterie"]')?.contains(event.target)) return;
      setOpenMenu(null);
      setExpandedRail(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (document.querySelector('[data-modal="coterie"]')) return;
        setOpenMenu(null);
        setExpandedRail(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    setHomesteadBlurbOpen(false);
  }, [overlay]);

  useEffect(() => {
    const column = columnRef.current;
    if (!column) return undefined;
    const slots = [...column.querySelectorAll<HTMLElement>('.icon-rail__slot')];
    let lastPromoteKey = '';
    const layout = (animatePromote: boolean) => {
      const top = column.getBoundingClientRect().top;
      const available = Math.max(180, window.innerHeight - top - 120);
      const natural = slots.length * (3.15 * 16 + 12); // rough px: button + gap
      // Desktop is wider than MOBILE_MAX_WIDTH — never treat it as phone portrait chrome.
      const mobile = isMobileViewport();
      const mobileLandscape = isMobileLandscape();
      const mobilePortrait = mobile && !mobileLandscape;
      const portraitPromote = mobilePortrait && Boolean(openMenu);
      const needsCollapse = mobilePortrait && natural > available && !expandedRail && !openMenu;
      column.classList.toggle('is-collapsed', needsCollapse);
      column.classList.toggle('is-expanded', mobilePortrait && (expandedRail || Boolean(openMenu)));
      column.classList.toggle('is-landscape-solo', false);
      column.classList.toggle('is-portrait-promote', portraitPromote);
      if (needsCollapse) {
        const overlap = Math.min(1.8, (natural - available) / Math.max(1, slots.length) / 16);
        column.style.setProperty('--rail-overlap', `${overlap.toFixed(2)}rem`);
      } else {
        column.style.removeProperty('--rail-overlap');
      }
      // Portrait: FLIP the opened icon to the top of the column before the menu reads.
      // Landscape: keep every diamond at a fixed top-row height and open by free space only.
      const promoteKey = portraitPromote ? `open:${openMenu}` : 'rest';
      const shouldFlip = animatePromote && promoteKey !== lastPromoteKey;
      lastPromoteKey = promoteKey;
      const firstRects = shouldFlip
        ? new Map(slots.map((slot) => [slot, slot.getBoundingClientRect()]))
        : null;

      if (portraitPromote) {
        const openSlot = slots.find((slot) => slot.dataset.menu === openMenu);
        const closed = slots.filter((slot) => slot !== openSlot);
        if (openSlot) openSlot.style.order = '-1';
        closed.forEach((slot, index) => {
          slot.style.order = String(index + 1);
        });
      } else {
        for (const slot of slots) slot.style.order = '';
      }

      if (firstRects) {
        void column.offsetHeight;
        for (const slot of slots) {
          const first = firstRects.get(slot);
          if (!first) continue;
          const last = slot.getBoundingClientRect();
          const dy = first.top - last.top;
          if (Math.abs(dy) > 0.5) {
            gsap.fromTo(slot, { y: dy }, {
              y: 0,
              duration: 0.38,
              ease: 'power2.inOut',
              overwrite: 'auto',
            });
          } else {
            gsap.set(slot, { y: 0 });
          }
        }
      } else if (!portraitPromote) {
        for (const slot of slots) gsap.set(slot, { clearProps: 'y' });
      }
    };
    layout(true);
    const onResize = () => layout(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [expandedRail, openMenu]);

  const openMenuAndExpand = (id: IconRailMenuId) => {
    setExpandedRail(true);
    setOpenMenu((current) => (current === id ? null : id));
  };

  const huntingSelected = overlay.kind === 'hunting' ? overlay.flavor : null;
  const homesteadSelected = overlay.kind === 'homestead' ? overlay.trait : null;
  const overlayChip = overlay.kind === 'hunting'
    ? { menuId: 'hunting' as const, label: overlay.flavor.toUpperCase() }
    : overlay.kind === 'homestead'
      ? {
        menuId: 'homestead' as const,
        label: (HOMESTEAD_TRAITS.find((trait) => trait.id === overlay.trait)?.label ?? overlay.trait).toUpperCase(),
      }
      : null;

  const closeMenu = () => {
    setOpenMenu(null);
    setExpandedRail(false);
  };

  const selectOverlay = (next: MapOverlaySelection) => {
    onOverlayChange(next);
    closeMenu();
  };

  const afterMenuAction = (action: () => void) => {
    action();
    closeMenu();
  };

  return (
    <nav
      ref={rootRef}
      className={`icon-rail${openMenu ? ' is-menu-open' : ''}`}
      data-note-surface="layer-controls"
      aria-label="Map menus"
      data-gsap="icon-rail"
      onPointerEnter={() => setExpandedRail(true)}
      onFocusCapture={() => setExpandedRail(true)}
    >
      <div ref={columnRef} className="icon-rail__column">
        {MENUS.map((menu) => {
          const isOpen = openMenu === menu.id;
          const chipForMenu = overlayChip && overlayChip.menuId === menu.id && !isOpen
            ? overlayChip
            : null;
          const domainChip = menu.id === 'domains' && !isOpen && domainSelection.domainKeys.length > 0;
          return (
            <div
              key={menu.id}
              className={`icon-rail__slot${isOpen ? ' is-open' : ''}${chipForMenu || domainChip ? ' has-chip' : ''}`}
              data-menu={menu.id}
            >
            <IconRailItem
              menu={menu}
              isOpen={isOpen}
              wide={menu.id === 'sites' || menu.id === 'domains'}
              onToggle={() => openMenuAndExpand(menu.id)}
            >
          {menu.id === 'map-layers' ? (
            <div className="icon-rail__list">
              {regions.map((region) => {
                const selected = Boolean(regionVisibility[region.key]);
                return (
                  <button
                    key={region.key}
                    type="button"
                    className={`icon-rail__option icon-rail__option--region${selected ? ' is-selected' : ''}`}
                    aria-label={region.name}
                    aria-pressed={selected}
                    onClick={() => afterMenuAction(() => onToggleRegion(region.key))}
                  >
                    {region.name}
                  </button>
                );
              })}
              <div className="icon-rail__gap" aria-hidden="true" />
              {districtRows.map((district) => {
                const selected = selectedDistrictKey === district.key;
                return (
                  <button
                    key={district.key}
                    type="button"
                    className={`icon-rail__option icon-rail__option--district${selected ? ' is-selected' : ''}${district.disabled ? ' is-disabled' : ''}`}
                    disabled={district.disabled}
                    aria-label={district.name}
                    aria-pressed={selected}
                    onClick={() => afterMenuAction(() => onSelectDistrict(district.key))}
                  >
                    {district.name}
                  </button>
                );
              })}
            </div>
          ) : menu.id === 'sites' ? (
            <div className="icon-rail__list icon-rail__list--sites">
              {hubSites.map((site) => (
                <button
                  key={site.key}
                  type="button"
                  className="icon-rail__option icon-rail__option--hub"
                  aria-label={site.name}
                  title={site.name}
                  onClick={() => afterMenuAction(() => onFocusHub?.(site.key))}
                >
                  {site.name}
                </button>
              ))}
              {hubSites.length > 0 && otherSites.length > 0 ? <div className="icon-rail__gap" aria-hidden="true" /> : null}
              {otherSites.map((site) => {
                const selected = toggledSiteKeys.includes(site.key);
                return (
                  <button
                    key={site.key}
                    type="button"
                    className={`icon-rail__option icon-rail__option--site${selected ? ' is-selected' : ''}`}
                    aria-label={site.name}
                    title={site.name}
                    aria-pressed={selected}
                    onClick={() => afterMenuAction(() => {
                      onToggleSite?.(site.key);
                      onFocusHub?.(site.key);
                    })}
                  >
                    {site.name}
                  </button>
                );
              })}
            </div>
          ) : menu.id === 'hunting' ? (
            <div className="icon-rail__list">
              {HUNTING_FLAVORS.map((flavor, index) => {
                const selected = huntingSelected === flavor;
                return (
                  <div key={flavor}>
                    {index === 1 ? <div className="icon-rail__gap" aria-hidden="true" /> : null}
                    <button
                      type="button"
                      className={`icon-rail__option icon-rail__option--district${selected ? ' is-selected' : ''}`}
                      aria-pressed={selected}
                      onClick={() => selectOverlay(
                        selected ? { kind: 'none' } : { kind: 'hunting', flavor: flavor as HuntingFlavor },
                      )}
                    >
                      {flavor}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : menu.id === 'homestead' ? (
            <div className="icon-rail__list">
              {HOMESTEAD_TRAITS.map((trait) => {
                const selected = homesteadSelected === trait.id;
                return (
                  <button
                    key={trait.id}
                    type="button"
                    className={`icon-rail__option icon-rail__option--homestead${selected ? ' is-selected' : ''}`}
                    aria-pressed={selected}
                    onClick={() => selectOverlay(
                      selected ? { kind: 'none' } : { kind: 'homestead', trait: trait.id },
                    )}
                  >
                    <span
                      className="icon-rail__option-glyph"
                      style={{ '--glyph': `url('${trait.icon}')` } as CSSProperties}
                      aria-hidden="true"
                    />
                    {trait.label}
                  </button>
                );
              })}
            </div>
          ) : menu.id === 'domains' ? (
            <div className="icon-rail__list icon-rail__list--domains">
              {splitDomainMenu(domainMenu(DOMAIN_CATALOG)).map((column, columnIndex) => (
                <div key={columnIndex} className="icon-rail__column">
                  {column.map((group) => {
                    const headerOn = domainSelection.affiliations.includes(group.affiliation);
                    return (
                      <div key={group.affiliation} className="icon-rail__group">
                        <button
                          type="button"
                          className={`icon-rail__option icon-rail__option--affiliation${headerOn ? ' is-selected' : ''}`}
                          aria-pressed={headerOn}
                          onClick={() => afterMenuAction(() => onDomainSelectionChange?.(
                            toggleDomainAffiliation(domainSelection, DOMAIN_CATALOG, group.affiliation),
                          ))}
                        >
                          {group.affiliation}
                        </button>
                        {group.entries.map((entry) => {
                          const selected = domainMenuItemSelected(domainSelection, entry.domainKeys);
                          return (
                            <button
                              key={entry.label}
                              type="button"
                              className={`icon-rail__option icon-rail__option--district icon-rail__option--domain${selected ? ' is-selected' : ''}`}
                              aria-pressed={selected}
                              onClick={() => afterMenuAction(() => onDomainSelectionChange?.(
                                entry.menuItem
                                  ? toggleDomainMenuItem(domainSelection, DOMAIN_CATALOG, entry.menuItem)
                                  : toggleDomainKey(domainSelection, DOMAIN_CATALOG, entry.domainKeys[0] ?? ''),
                              ))}
                            >
                              {entry.label}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : menu.id === 'coteries' ? (
            <div className="icon-rail__list">
              {coterieMenu(COTERIE_CATALOG).map((group) => (
                <div key={group.affiliation} className="icon-rail__group">
                  <div className="icon-rail__option icon-rail__option--affiliation icon-rail__option--heading">
                    {group.affiliation}
                  </div>
                  {group.entries.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      className="icon-rail__option icon-rail__option--district"
                      onClick={() => afterMenuAction(() => onOpenCoterie?.(entry.key))}
                    >
                      {entry.displayName}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <p className="icon-rail__empty">Nothing revealed yet.</p>
          )}
            </IconRailItem>
            {chipForMenu ? (
              <button
                type="button"
                className="icon-rail__overlay-chip"
                aria-label={`Clear ${chipForMenu.label} overlay`}
                onClick={() => onOverlayChange({ kind: 'none' })}
              >
                {chipForMenu.label}
              </button>
            ) : null}
            {domainChip ? (
              <button
                type="button"
                className="icon-rail__overlay-chip"
                aria-label="Clear Domains overlay"
                onClick={() => onDomainSelectionChange?.(EMPTY_DOMAIN_SELECTION)}
              >
                Domains
              </button>
            ) : null}
            </div>
          );
        })}
      </div>
      {overlay.kind === 'homestead' ? (
        <HomesteadBlurb
          trait={overlay.trait}
          open={homesteadBlurbOpen}
          onToggle={() => setHomesteadBlurbOpen((open) => !open)}
        />
      ) : null}
    </nav>
  );
}
