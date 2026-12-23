/**
 * The slide-order editor: what the show runs and in what order. Drag a
 * slide by its grip (or focus the grip and press ↑/↓) to reorder; rename it
 * in place; open it for speaker notes and framing (zoom into one card,
 * closer or wider); take it out of the show or bring others in — sections,
 * single cards, the overview, or the current camera view saved as a slide.
 * Everything is stored in the board's document, so the whole room shares
 * one deck; each board page has its own show.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  CameraIcon,
  ChevronDownIcon,
  GripVerticalIcon,
  MinusIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { moveInOrder, sequenceFor, type SequenceRow } from './ideaBoardDeck';
import type { IdeaNote, IdeaSection } from './ideaBoardDocument';
import { rectsOverlap, type Rect } from './ideaBoardGeometry';
import type { IdeaBoardDeckApi } from './useIdeaBoardDeck';
import { useStableCallbacks } from './useStableCallbacks';
import { IdeaBoardSlideThumb, type ThumbScene } from './IdeaBoardSlideThumb';
import './idea-board-present.css';

const ZOOMS: readonly { value: number; label: string }[] = [
  { value: 0.75, label: 'Wider' },
  { value: 1, label: 'Fit' },
  { value: 1.5, label: 'Closer' },
  { value: 2.25, label: 'Closest' },
];

const GROUPS: readonly { kind: SequenceRow['slide']['kind'][]; label: string }[] = [
  { kind: ['overview', 'cards'], label: 'Board' },
  { kind: ['section'], label: 'Sections' },
  { kind: ['view'], label: 'Saved views' },
  { kind: ['card'], label: 'Cards' },
];

function SlideTitle({
  row,
  canEdit,
  onRename,
}: {
  row: SequenceRow;
  canEdit: boolean;
  onRename: (title: string | null) => void;
}) {
  const [draft, setDraft] = useState(row.slide.title);
  useEffect(() => setDraft(row.slide.title), [row.slide.title]);
  if (!canEdit) return <strong className="idea-sorter__title-text">{row.slide.title}</strong>;
  const commit = () => {
    const next = draft.trim();
    if (next === row.slide.title) return;
    onRename(!next || next === row.defaultTitle ? null : next);
    if (!next) setDraft(row.defaultTitle);
  };
  return (
    <input
      className="idea-sorter__title"
      value={draft}
      placeholder={row.defaultTitle}
      aria-label={`Slide title (${row.defaultTitle})`}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        } else if (event.key === 'Escape') {
          event.stopPropagation();
          setDraft(row.slide.title);
        }
      }}
    />
  );
}

function SlideDetails({
  row,
  scene,
  canEdit,
  deck,
}: {
  row: SequenceRow;
  scene: ThumbScene;
  canEdit: boolean;
  deck: IdeaBoardDeckApi;
}) {
  const [notes, setNotes] = useState(row.entry.notes ?? '');
  useEffect(() => setNotes(row.entry.notes ?? ''), [row.entry.notes]);
  const latest = useRef({ notes, saved: row.entry.notes ?? '', id: row.id, deck });
  latest.current = { notes, saved: row.entry.notes ?? '', id: row.id, deck };
  const saveNotes = useCallback(() => {
    const { notes: typed, saved, id, deck: api } = latest.current;
    if (typed !== saved) api.patch(id, { notes: typed || null });
  }, []);
  // Escape closes the sorter with the field still focused, and a field removed
  // while focused gets no blur: what was typed is saved on the way out.
  useEffect(() => saveNotes, [saveNotes]);
  const cards = useMemo(
    () =>
      row.slide.kind === 'card'
        ? []
        : scene.notes.filter((note) =>
            rectsOverlap({ x: note.x, y: note.y, ...scene.sizeOf(note) }, row.slide.rect),
          ),
    [row.slide.kind, row.slide.rect, scene],
  );
  const zoom = row.entry.zoom ?? 1;
  return (
    <div className="idea-sorter__details">
      <label className="idea-sorter__field" data-screen-private>
        <span>Speaker notes</span>
        <textarea
          value={notes}
          readOnly={!canEdit}
          rows={3}
          placeholder="Only you see these, in presenter view"
          onChange={(event) => setNotes(event.target.value)}
          onBlur={saveNotes}
        />
      </label>
      <div className="idea-sorter__row-fields">
        {cards.length > 1 ? (
          <label className="idea-sorter__field">
            <span>Frame</span>
            <select
              value={
                row.entry.focus && cards.some((c) => c.id === row.entry.focus)
                  ? row.entry.focus
                  : ''
              }
              disabled={!canEdit}
              onChange={(event) => deck.patch(row.id, { focus: event.target.value || null })}
            >
              <option value="">The whole slide</option>
              {cards.map((card) => (
                <option key={card.id} value={card.id}>
                  Zoom into “{card.title.trim() || 'Untitled card'}”
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="idea-sorter__field">
          <span id={`zoom-${row.id}`}>Zoom</span>
          <div
            className="idea-sorter__segmented"
            role="radiogroup"
            aria-labelledby={`zoom-${row.id}`}
          >
            {ZOOMS.map((option) => (
              <button
                tabIndex={!canEdit ? -1 : 0}
                key={option.value}
                type="button"
                role="radio"
                aria-checked={Math.abs(zoom - option.value) < 0.01}
                disabled={!canEdit}
                onClick={() =>
                  deck.patch(row.id, { zoom: option.value === 1 ? null : option.value })
                }
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function IdeaBoardSlideSorter(
  props: Omit<SorterProps, 'rows' | 'available' | 'scene'> & {
    notes: readonly IdeaNote[];
    sections: readonly IdeaSection[];
    sizeOf: (note: IdeaNote) => { width: number; height: number };
    kindLabel: (kind: IdeaNote['kind']) => string;
    /** The board page shown (`notes` and `sections` are its own). */
    page?: string;
  },
) {
  const { notes, sections, sizeOf, kindLabel, deck, open, page } = props;
  const sequence = useMemo(
    () => (open ? sequenceFor({ notes, sections }, deck.deck, sizeOf, kindLabel, page) : null),
    [open, notes, sections, deck.deck, sizeOf, kindLabel, page],
  );
  const scene = useMemo(() => ({ notes, sections, sizeOf }), [notes, sections, sizeOf]);
  if (!sequence) return null;
  return (
    <SlideSorter {...props} rows={sequence.rows} available={sequence.available} scene={scene} />
  );
}

interface SorterProps {
  open: boolean;
  onClose: () => void;
  rows: readonly SequenceRow[];
  available: readonly SequenceRow[];
  deck: IdeaBoardDeckApi;
  scene: ThumbScene;
  /** The world rect the camera shows now (to save it as a slide). */
  currentView: () => Rect | null;
  onPresentFrom: (slideId?: string) => void;
}

function SlideSorter({
  onClose,
  rows,
  available,
  deck,
  scene,
  currentView,
  onPresentFrom,
}: SorterProps) {
  const canEdit = deck.canEdit;
  const [expanded, setExpanded] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [announce, setAnnounce] = useState('');
  const [drag, setDrag] = useState<{ id: string; from: number; to: number } | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const ids = rows.map((row) => row.id);
  const custom = rows.some((row) => row.entry.pos !== undefined);

  const stable = useStableCallbacks({ onClose });
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        stable.onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stable]);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= ids.length || from === to) return;
    deck.reorder(moveInOrder(ids, from, to));
    setAnnounce(`${rows[from]?.slide.title} moved to position ${to + 1} of ${ids.length}`);
  };

  const dragCleanupRef = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    },
    [],
  );

  const onGripDown = (event: ReactPointerEvent<HTMLButtonElement>, id: string, from: number) => {
    if (!canEdit || event.button !== 0) return;
    event.preventDefault();
    dragCleanupRef.current?.();
    const items = [...(listRef.current?.querySelectorAll<HTMLElement>(':scope > li') ?? [])];
    const mids = items.map((item) => {
      const box = item.getBoundingClientRect();
      return box.top + box.height / 2;
    });
    const target = (y: number) => {
      const below = mids.findIndex((mid) => y < mid);
      const slot = below < 0 ? mids.length : below;
      return slot > from ? slot - 1 : slot;
    };
    setDrag({ id, from, to: from });
    const onMove = (move: PointerEvent) => {
      const nextTo = target(move.clientY);
      setDrag((prev) =>
        prev && prev.id === id && prev.to === nextTo ? prev : { id, from, to: nextTo },
      );
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
    };
    const onUp = (up: PointerEvent) => {
      cleanup();
      setDrag(null);
      if (up.type === 'pointerup') move(from, target(up.clientY));
    };
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // While dragging, the list shows the order the drop would make.
  const shown = drag ? moveInOrder(ids, drag.from, drag.to) : ids;
  const byId = new Map(rows.map((row) => [row.id, row]));
  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? available.filter((row) => row.slide.title.toLowerCase().includes(needle))
    : available;

  return (
    <aside
      ref={panelRef}
      className="idea-sorter nodrag"
      role="dialog"
      aria-label="Slides"
      tabIndex={-1}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <header className="idea-sorter__head">
        <div>
          <h2>Slides</h2>
          <p>
            {rows.length} in the show{custom ? ' · custom order' : ''}
          </p>
        </div>
        <button
          tabIndex={!rows.length ? -1 : 0}
          type="button"
          className="idea-sorter__play"
          onClick={() => onPresentFrom()}
          disabled={!rows.length}
        >
          <PlayIcon size={13} /> Present
        </button>
        <button
          tabIndex={0}
          type="button"
          className="idea-sorter__icon"
          onClick={onClose}
          aria-label="Close slides"
        >
          <XIcon size={16} />
        </button>
      </header>
      {!canEdit ? (
        <p className="idea-sorter__note">
          Changing the slides, or presenting them to the room, takes edit access. Present previews
          them on your screen only.
        </p>
      ) : null}
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <ol ref={listRef} className="idea-sorter__list" aria-label="Slides in the show">
        {shown.map((id, at) => {
          const row = byId.get(id)!;
          const open = expanded === id;
          return (
            <li
              key={id}
              className="idea-sorter__item"
              data-dragging={drag?.id === id || undefined}
              data-open={open || undefined}
            >
              <div className="idea-sorter__line">
                {canEdit ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className="idea-sorter__grip"
                    aria-label={`Move ${row.slide.title} (slide ${at + 1}); use arrow keys`}
                    onPointerDown={(event) => onGripDown(event, id, at)}
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                      event.preventDefault();
                      const to = at + (event.key === 'ArrowUp' ? -1 : 1);
                      move(at, to);
                      const grip = event.currentTarget;
                      requestAnimationFrame(() => {
                        const items =
                          listRef.current?.querySelectorAll<HTMLButtonElement>(
                            '.idea-sorter__grip',
                          );
                        (items?.[Math.max(0, Math.min(ids.length - 1, to))] ?? grip).focus();
                      });
                    }}
                  >
                    <GripVerticalIcon size={14} />
                  </button>
                ) : null}
                <span className="idea-sorter__num" aria-hidden="true">
                  {at + 1}
                </span>
                <IdeaBoardSlideThumb
                  slide={row.slide}
                  scene={scene}
                  className="idea-sorter__thumb"
                />
                <span className="idea-sorter__text">
                  <SlideTitle
                    row={row}
                    canEdit={canEdit}
                    onRename={(title) => deck.patch(id, { title })}
                  />
                  <small>
                    {row.slide.eyebrow}
                    {row.entry.notes ? ' · notes' : ''}
                    {row.slide.focus ? ' · zoomed' : ''}
                  </small>
                </span>
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-sorter__icon"
                  onClick={() => onPresentFrom(id)}
                  aria-label={`Present from ${row.slide.title}`}
                  title="Present from here"
                >
                  <PlayIcon size={13} />
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-sorter__icon"
                  aria-expanded={open}
                  aria-label={`Notes and framing for ${row.slide.title}`}
                  title="Notes and framing"
                  onClick={() => setExpanded(open ? null : id)}
                >
                  <ChevronDownIcon size={14} />
                </button>
                {canEdit ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className="idea-sorter__icon"
                    onClick={() => deck.include(row, false)}
                    aria-label={`Skip ${row.slide.title}`}
                    title="Leave out of the show"
                  >
                    <MinusIcon size={14} />
                  </button>
                ) : null}
              </div>
              {open ? <SlideDetails row={row} scene={scene} canEdit={canEdit} deck={deck} /> : null}
            </li>
          );
        })}
      </ol>
      {canEdit ? (
        <div className="idea-sorter__actions">
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              const rect = currentView();
              if (!rect) return;
              const n = rows.filter((row) => row.slide.kind === 'view').length + 1;
              deck.addView(rect, `View ${n}`);
              setAnnounce(`Saved the current view as slide ${rows.length + 1}`);
            }}
          >
            <CameraIcon size={14} /> Add current view
          </button>
          {custom ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => deck.resetOrder([...rows, ...available].map((row) => row.id))}
            >
              <RotateCcwIcon size={14} /> Default order
            </button>
          ) : null}
        </div>
      ) : null}
      {available.length ? (
        <section className="idea-sorter__more" aria-label="Not in the show">
          <h3>Not in the show</h3>
          {available.length > 8 ? (
            <label className="idea-sorter__search">
              <SearchIcon size={13} aria-hidden="true" />
              <input
                value={query}
                placeholder="Find a card or section"
                aria-label="Find a slide to add"
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          ) : null}
          {GROUPS.map((group) => {
            const items = filtered.filter((row) => group.kind.includes(row.slide.kind));
            if (!items.length) return null;
            return (
              <div key={group.label} className="idea-sorter__group">
                <h4>{group.label}</h4>
                <ul>
                  {items.slice(0, 60).map((row) => (
                    <li key={row.id} className="idea-sorter__line idea-sorter__line--more">
                      <IdeaBoardSlideThumb
                        slide={row.slide}
                        scene={scene}
                        className="idea-sorter__thumb"
                      />
                      <span className="idea-sorter__text">
                        <strong className="idea-sorter__title-text">{row.slide.title}</strong>
                        <small>{row.slide.eyebrow}</small>
                      </span>
                      {canEdit ? (
                        <button
                          tabIndex={0}
                          type="button"
                          className="idea-sorter__icon"
                          onClick={() => deck.include(row, true)}
                          aria-label={`Add ${row.slide.title} to the show`}
                          title="Add to the show"
                        >
                          <PlusIcon size={14} />
                        </button>
                      ) : null}
                      {canEdit && row.slide.kind === 'view' ? (
                        <button
                          tabIndex={0}
                          type="button"
                          className="idea-sorter__icon"
                          onClick={() => deck.remove(row.id)}
                          aria-label={`Delete ${row.slide.title}`}
                          title="Delete this view"
                        >
                          <Trash2Icon size={14} />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      ) : null}
    </aside>
  );
}
