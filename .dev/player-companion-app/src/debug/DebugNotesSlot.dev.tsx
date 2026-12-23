import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { addDebugNote, deleteDebugNote, listDebugNotes, patchDebugNote } from './debugNotesApi';
import {
  contextSnapshot,
  interfaceAnchor,
  MAP_SURFACE,
  pointForAnchor,
  VIEWPORT_SURFACE,
  viewportAnchorMatchesRoute,
  type ScreenPoint,
} from './positioning';
import type { DebugNote, DebugNoteAnchor, DebugNoteFile } from './types';
import type { DebugNotesSlotProps } from './DebugNotesSlot';
import { GsapSandboxOverlay } from './GsapSandboxOverlay';
import './debug-notes.scss';

const SWALLOWED_EVENTS = ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu', 'dragstart'] as const;
const VIEWPORT_GUTTER = 8;

type Draft = { readonly anchor: DebugNoteAnchor; readonly point: ScreenPoint; readonly text: string; readonly id?: number };

function NoteCard({ point, editing = false, children }: { point: ScreenPoint; editing?: boolean; children: ReactNode }) {
  const card = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = card.current;
    if (!element) return;
    const viewport = window.visualViewport;
    const position = () => {
      const left = (viewport?.offsetLeft ?? 0) + VIEWPORT_GUTTER;
      const top = (viewport?.offsetTop ?? 0) + VIEWPORT_GUTTER;
      const width = (viewport?.width ?? window.innerWidth) - 2 * VIEWPORT_GUTTER;
      const height = (viewport?.height ?? window.innerHeight) - 2 * VIEWPORT_GUTTER;
      element.style.maxWidth = `${Math.max(0, width)}px`;
      element.style.maxHeight = `min(28rem, ${Math.max(0, height)}px)`;
      const bounds = element.getBoundingClientRect();
      element.style.left = `${Math.max(left, Math.min(point.x + 18, left + width - bounds.width))}px`;
      element.style.top = `${Math.max(top, Math.min(point.y + 18, top + height - bounds.height))}px`;
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(element);
    window.addEventListener('resize', position);
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
    };
  }, [point.x, point.y]);
  return <article ref={card} className={`debug-note-card${editing ? ' debug-note-card--editing' : ''}`}>{children}</article>;
}

function ConfirmDelete({ onConfirm }: { readonly onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return undefined;
    const timer = window.setTimeout(() => setArmed(false), 1600);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return <button type="button" className={armed ? 'is-danger' : ''} onClick={() => armed ? onConfirm() : setArmed(true)}>{armed ? 'Click again' : 'Delete'}</button>;
}

function noteScreenPoint(note: DebugNote, map: DebugNotesSlotProps['map']): ScreenPoint | null {
  if (note.anchor.kind === 'interface' && note.anchor.surface === VIEWPORT_SURFACE) {
    if (!viewportAnchorMatchesRoute(note.context.url)) return null;
  }
  return pointForAnchor(note.anchor, map ?? null);
}

export function DebugNotesSlot({
  map = null,
  districts = null,
  selectedDistrict = null,
  layoutMode = 'auto',
  onLayoutModeChange,
}: DebugNotesSlotProps) {
  const [enabled, setEnabled] = useState(false);
  const [shapes, setShapes] = useState(false);
  const [addMode, setAddMode] = useState(false);
  const [visible, setVisible] = useState(true);
  const [file, setFile] = useState<DebugNoteFile>({ nextId: 1, notes: [] });
  const [opened, setOpened] = useState<{ id: number; point: ScreenPoint } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [positionRevision, refreshPositions] = useState(0);
  const [modal, setModal] = useState<HTMLDialogElement | null>(null);
  const captureBlocked = useRef(false);
  captureBlocked.current = Boolean(opened || draft);
  const hasMap = Boolean(map);

  const run = useCallback((task: Promise<DebugNoteFile>) => {
    task.then((next) => { setFile(next); setError(null); }).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : String(reason));
    });
  }, []);

  useEffect(() => { run(listDebugNotes()); }, [run]);

  useEffect(() => {
    const refresh = () => refreshPositions((value) => value + 1);
    window.addEventListener('resize', refresh);
    map?.on('move', refresh);
    const { body } = document;
    const app = body.querySelector('.app');
    const resizeObserver = app ? new ResizeObserver(refresh) : null;
    if (app) resizeObserver?.observe(app);

    let activeDialog: HTMLDialogElement | null = null;
    const syncDialog = () => {
      const dialogs = body.querySelectorAll<HTMLDialogElement>('dialog.deck-modal[open]');
      const top = dialogs[dialogs.length - 1] ?? null;
      if (activeDialog === top) return;
      activeDialog = top;
      setModal(top);
      refresh();
    };
    syncDialog();

    // Modal / route surfaces mount and unmount without a window resize — keep pins in sync.
    const mutationObserver = new MutationObserver((mutations) => {
      syncDialog();
      for (const mutation of mutations) {
        if (mutation.type === 'attributes' && mutation.attributeName === 'data-note-surface') {
          refresh();
          return;
        }
        if (mutation.type === 'childList') {
          const touched = [...mutation.addedNodes, ...mutation.removedNodes];
          if (touched.some((node) => (
            node.nodeType === 1
            && ((node as Element).hasAttribute('data-note-surface')
              || (node as Element).querySelector('[data-note-surface]'))
          ))) {
            refresh();
            return;
          }
        }
      }
    });
    mutationObserver.observe(body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-note-surface', 'open'],
    });

    return () => {
      window.removeEventListener('resize', refresh);
      map?.off('move', refresh);
      resizeObserver?.disconnect();
      mutationObserver.disconnect();
    };
  }, [map]);

  useEffect(() => {
    if (!addMode) return undefined;
    document.documentElement.classList.add('debug-note-adding');
    const swallow = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element) || target.closest('.debug-notes')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      event.stopPropagation();
      if (event.type !== 'click' || !(event instanceof MouseEvent)) return;
      if (captureBlocked.current) return;

      const surfaceElement = target.closest<HTMLElement>('[data-note-surface]');
      const surface = surfaceElement?.dataset.noteSurface ?? VIEWPORT_SURFACE;
      let anchor: DebugNoteAnchor;
      if (surface === MAP_SURFACE && map) {
        const rect = map.getContainer().getBoundingClientRect();
        const coordinates = map.unproject([event.clientX - rect.left, event.clientY - rect.top]);
        anchor = { kind: 'map', longitude: coordinates.lng, latitude: coordinates.lat };
      } else {
        const rect = surfaceElement?.getBoundingClientRect()
          ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
        anchor = interfaceAnchor(surface, rect, event.clientX, event.clientY);
      }
      setOpened(null);
      setVisible(true);
      setDraft({ anchor, point: { x: event.clientX, y: event.clientY }, text: '' });
    };
    for (const type of SWALLOWED_EVENTS) window.addEventListener(type, swallow, true);
    return () => {
      document.documentElement.classList.remove('debug-note-adding');
      for (const type of SWALLOWED_EVENTS) window.removeEventListener(type, swallow, true);
    };
  }, [addMode, map]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !(event.target instanceof HTMLTextAreaElement)) {
        setAddMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const positionedNotes = useMemo(() => file.notes.flatMap((note) => {
    const point = noteScreenPoint(note, map);
    return point ? [{ note, point }] : [];
  }), [file.notes, map, positionRevision]);

  const saveDraft = () => {
    if (!draft || draft.text.trim() === '') return;
    if (draft.id === undefined) {
      run(addDebugNote({
        anchor: draft.anchor,
        text: draft.text,
        context: contextSnapshot(map, selectedDistrict ?? null),
      }));
    } else {
      run(patchDebugNote(draft.id, { text: draft.text }));
    }
    setDraft(null);
  };

  const openNote = file.notes.find((note) => note.id === opened?.id) ?? null;
  const openPoint = (openNote && noteScreenPoint(openNote, map)) ?? opened?.point;
  const activeNumbers = new Map(file.notes.filter((note) => note.status === 'open').map((note, index) => [note.id, index + 1]));
  const openCount = activeNumbers.size;
  const zoomLabel = map && positionRevision >= 0 ? map.getZoom().toFixed(2) : null;

  const editNote = (note: DebugNote, point: ScreenPoint) => {
    setOpened(null);
    setDraft({ id: note.id, anchor: note.anchor, point, text: note.text });
  };

  const stop = (event: ReactPointerEvent) => event.stopPropagation();

  const controls = (
    <div className="debug-notes" onPointerDown={stop}>
      <div className={`debug-notes__controls${enabled ? ' is-open' : ''}`}>
        <button type="button" className="debug-notes__master" aria-expanded={enabled} onClick={() => {
          setEnabled((value) => !value);
          setAddMode(false);
          setDraft(null);
          setOpened(null);
        }}>
          Debug notes <span>{openCount}</span>
        </button>
        {enabled && (
          <div className="debug-notes__actions">
            <button type="button" aria-pressed={addMode} onClick={() => { setAddMode((value) => !value); setVisible(true); setDraft(null); }}>
              {addMode ? 'Adding: click anywhere' : 'Add note'}
            </button>
            <button type="button" aria-pressed={visible} onClick={() => {
              setVisible((value) => !value);
              setOpened(null);
              setDraft(null);
            }}>
              {visible ? 'Hide notes' : 'Show notes'}
            </button>
            {hasMap ? (
              <label className="debug-notes__toggle">
                <input
                  type="checkbox"
                  checked={shapes}
                  onChange={(event) => setShapes(event.target.checked)}
                />
                GSAP shapes
              </label>
            ) : null}
            {hasMap && onLayoutModeChange ? (
              <label className="debug-notes__layout">
                Layout
                <select
                  value={layoutMode}
                  aria-label="District layout mode"
                  onChange={(event) => onLayoutModeChange(event.target.value as 'auto' | 'image' | 'panel')}
                >
                  <option value="auto">Auto</option>
                  <option value="image">Image chrome</option>
                  <option value="panel">Panel</option>
                </select>
              </label>
            ) : null}
            {hasMap ? (
              <span
                className="debug-notes__zoom"
                title="The map's zoom. A higher number is closer. 1 is the widest view and 18 is the closest. Quote this number in a note when something should appear or disappear."
              >
                Zoom {zoomLabel ?? '—'}
              </span>
            ) : null}
          </div>
        )}
      </div>

      {enabled && (visible || addMode) && positionedNotes.map(({ note, point }) => (
        <button
          key={note.id}
          type="button"
          className={`debug-note-pin debug-note-pin--${note.status}${note.reply ? ' has-reply' : ''}`}
          style={{ left: point.x, top: point.y }}
          title={note.text}
          aria-label={note.status === 'open' ? `Note ${activeNumbers.get(note.id)}` : 'Completed note'}
          onClick={() => {
            if (draft) return;
            setOpened({ id: note.id, point });
          }}
        >{activeNumbers.get(note.id) ?? '✓'}</button>
      ))}

      {enabled && openNote && openPoint && (
        <NoteCard point={openPoint}>
          <p className="debug-note-card__label">{openNote.status === 'done' ? 'Completed note' : `Note ${activeNumbers.get(openNote.id)}`}</p>
          <p className="debug-note-card__text">{openNote.text}</p>
          {openNote.reply && <p className="debug-note-card__reply"><strong>Agent:</strong> {openNote.reply}</p>}
          <div className="debug-note-card__actions">
            <button type="button" onClick={() => editNote(openNote, openPoint)}>Edit</button>
            <button type="button" onClick={() => {
              run(patchDebugNote(openNote.id, { status: openNote.status === 'done' ? 'open' : 'done' }));
              setOpened(null);
            }}>
              {openNote.status === 'done' ? 'Reopen' : 'Mark done'}
            </button>
            <ConfirmDelete onConfirm={() => { setOpened(null); run(deleteDebugNote(openNote.id)); }} />
            <button type="button" onClick={() => setOpened(null)}>Close</button>
          </div>
        </NoteCard>
      )}

      {enabled && draft && (
        <NoteCard point={draft.point} editing>
          <p className="debug-note-card__label">{draft.id === undefined ? 'New note' : (
            activeNumbers.has(draft.id) ? `Edit note ${activeNumbers.get(draft.id)}` : 'Edit completed note'
          )}</p>
          <textarea
            autoFocus
            value={draft.text}
            placeholder="What should change here? (Enter saves; Shift+Enter adds a line)"
            onChange={(event) => setDraft({ ...draft, text: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); saveDraft(); }
            }}
          />
          <div className="debug-note-card__actions">
            <button type="button" disabled={draft.text.trim() === ''} onClick={saveDraft}>Save note</button>
            <button type="button" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </NoteCard>
      )}

      {error && <p className="debug-notes__error" role="alert">{error}</p>}
    </div>
  );
  return (
    <>
      {hasMap && shapes ? <GsapSandboxOverlay map={map} districts={districts ?? null} /> : null}
      {modal ? createPortal(controls, modal) : controls}
    </>
  );
}
