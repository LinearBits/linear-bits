/**
 * Template gallery (Strudel Flow's patch gallery): search, category chips and
 * a card per template with a tiny map of its layout. "Use template" hands the
 * preset to the board, which drops it at the viewport centre.
 */
import { useId, useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { LayoutTemplateIcon, SearchIcon, XIcon } from 'lucide-react';
import { useChromeDismiss, useChromeFocus } from './IdeaBoardInfoPopover';
import {
  BOARD_PRESETS,
  BOARD_PRESET_CATEGORIES,
  blueprintBounds,
  blueprintCardSize,
  hasBoardEditAccess,
  NEEDS_EDIT_ACCESS,
  searchBoardPresets,
  type BoardPreset,
  type BoardPresetCategory,
} from './ideaBoardPresets';
import './idea-board-chrome.css';

const stop = (event: SyntheticEvent) => event.stopPropagation();
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export function PresetPreview({ preset }: { preset: BoardPreset }) {
  const bounds = blueprintBounds(preset);
  if (!bounds) return null;
  const pad = Math.max(bounds.width, bounds.height) * 0.05;
  const sectionColor = new Map(preset.sections.map((section) => [section.key, section.color]));
  const centers = new Map(
    preset.notes.map((note) => {
      const size = blueprintCardSize(note);
      return [note.key, { x: note.x + size.width / 2, y: note.y + size.height / 2 }];
    }),
  );
  return (
    <svg
      className="idea-chrome-preview"
      viewBox={`${bounds.x - pad} ${bounds.y - pad} ${bounds.width + pad * 2} ${bounds.height + pad * 2}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
      focusable="false"
    >
      {preset.sections.map((section) => (
        <rect
          key={section.key}
          className="idea-chrome-preview__section"
          data-color={section.color}
          x={section.x}
          y={section.y}
          width={section.width}
          height={section.height}
          rx={22}
        />
      ))}
      {preset.links.map((link) => {
        const from = centers.get(link.from);
        const to = centers.get(link.to);
        if (!from || !to) return null;
        return (
          <line
            key={`${link.from}-${link.to}`}
            className="idea-chrome-preview__link"
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
      {preset.notes.map((note) => {
        const size = blueprintCardSize(note);
        return (
          <rect
            key={note.key}
            className="idea-chrome-preview__note"
            data-color={
              note.color ??
              (note.sectionKey ? sectionColor.get(note.sectionKey) : undefined) ??
              'sun'
            }
            data-kind={note.kind}
            x={note.x}
            y={note.y}
            width={size.width}
            height={size.height}
            rx={note.shape === 'pill' ? size.height / 2 : 16}
          />
        );
      })}
    </svg>
  );
}

export interface IdeaBoardTemplateGalleryProps {
  open: boolean;
  onClose: () => void;
  canEdit: boolean;
  /** A guest's access (`board.guestAccess`): comment-only guests cannot add templates. */
  guestAccess?: 'edit' | 'comment' | 'view' | undefined;
  /**
   * Called with the chosen preset; the gallery then closes itself (onClose).
   * Return a reason (`AppliedBlueprint.refused`) to keep it open and show why.
   */
  onApply: (preset: BoardPreset) => string | null | undefined | void;
  /** Override the catalogue (tests). */
  presets?: readonly BoardPreset[] | undefined;
  /** Preset IDs offered first (e.g. for the active board mode). */
  featuredPresetIds?: readonly string[] | undefined;
}

export function IdeaBoardTemplateGallery(props: IdeaBoardTemplateGalleryProps) {
  if (!props.open || typeof document === 'undefined') return null;
  return createPortal(<GalleryDialog {...props} />, document.body);
}

function GalleryDialog({
  onClose,
  canEdit: canEditBoard,
  guestAccess,
  onApply,
  presets = BOARD_PRESETS,
  featuredPresetIds,
}: IdeaBoardTemplateGalleryProps) {
  const canEdit = hasBoardEditAccess({ canEdit: canEditBoard, guestAccess });
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<BoardPresetCategory | 'all'>('all');
  const [refusal, setRefusal] = useState('');
  useChromeDismiss(true, onClose, dialogRef);
  useChromeFocus(true, dialogRef);
  const orderedPresets = useMemo(() => {
    if (!featuredPresetIds || !featuredPresetIds.length) return presets;
    const featuredSet = new Set(featuredPresetIds);
    const featured = presets.filter((p) => featuredSet.has(p.id));
    const rest = presets.filter((p) => !featuredSet.has(p.id));
    return [...featured, ...rest];
  }, [presets, featuredPresetIds]);
  const matching = useMemo(
    () => searchBoardPresets(query, 'all', orderedPresets),
    [query, orderedPresets],
  );
  const results = useMemo(
    () =>
      category === 'all' ? matching : matching.filter((preset) => preset.category === category),
    [matching, category],
  );
  const categories = BOARD_PRESET_CATEGORIES.filter((name) =>
    presets.some((preset) => preset.category === name),
  );

  const trapFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') event.stopPropagation();
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const focusable = [
      ...dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex="0"]',
      ),
    ];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const use = (preset: BoardPreset) => {
    if (!canEdit) return;
    const refused = onApply(preset);
    if (typeof refused === 'string' && refused) {
      setRefusal(refused);
      return;
    }
    onClose();
  };

  return (
    // React events bubble through the portal into the board; keep them here.
    <div
      className="idea-chrome-gallery-backdrop"
      onPointerDown={stop}
      onMouseDown={stop}
      onClick={stop}
      onDoubleClick={stop}
      onContextMenu={stop}
      onWheel={stop}
    >
      <div
        ref={dialogRef}
        className="idea-chrome-gallery"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={trapFocus}
      >
        <div className="idea-chrome-gallery__head">
          <LayoutTemplateIcon size={16} aria-hidden />
          <h2 id={titleId}>Templates</h2>
          <label className="idea-chrome-gallery__search">
            <SearchIcon size={14} aria-hidden />
            <input
              type="search"
              data-autofocus
              placeholder="Search templates"
              aria-label="Search templates"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button
            tabIndex={0}
            type="button"
            className="idea-chrome-icon-btn"
            aria-label="Close templates"
            onClick={onClose}
          >
            <XIcon size={16} aria-hidden />
          </button>
        </div>
        <div className="idea-chrome-chips" role="group" aria-label="Category">
          {(['all', ...categories] as const).map((name) => {
            const count =
              name === 'all'
                ? matching.length
                : matching.filter((preset) => preset.category === name).length;
            return (
              <button
                tabIndex={0}
                key={name}
                type="button"
                className="idea-chrome-chip"
                aria-pressed={category === name}
                onClick={() => setCategory(name)}
              >
                {name === 'all' ? 'All' : name}
                <small>{count}</small>
              </button>
            );
          })}
        </div>
        {!canEdit ? (
          <p className="idea-chrome-gallery__note">
            {canEditBoard
              ? `${NEEDS_EDIT_ACCESS}: you can comment on this board; ask the host for edit access to add a template.`
              : 'View only: ask the host for edit access to add a template.'}
          </p>
        ) : null}
        {refusal ? (
          <p className="idea-chrome-gallery__note" role="alert">
            {refusal}
          </p>
        ) : null}
        <p className="sr-only" role="status">
          {plural(results.length, 'template')}
        </p>
        {results.length ? (
          <ul className="idea-chrome-gallery__grid">
            {results.map((preset) => (
              <li key={preset.id} className="idea-chrome-gallery__card">
                <article aria-labelledby={`idea-preset-${preset.id}`}>
                  <div className="idea-chrome-gallery__preview">
                    <PresetPreview preset={preset} />
                  </div>
                  <div className="idea-chrome-gallery__text">
                    <span className="idea-chrome-gallery__category">{preset.category}</span>
                    <h3 id={`idea-preset-${preset.id}`}>{preset.title}</h3>
                    <p>{preset.description}</p>
                    <small>
                      {[
                        preset.sections.length ? plural(preset.sections.length, 'section') : '',
                        plural(preset.notes.length, 'card'),
                        preset.links.length ? plural(preset.links.length, 'link') : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </div>
                  <button
                    tabIndex={!canEdit ? -1 : 0}
                    type="button"
                    className="idea-chrome-primary-btn"
                    disabled={!canEdit}
                    title={canEdit ? undefined : NEEDS_EDIT_ACCESS}
                    aria-label={`Use template: ${preset.title}`}
                    onClick={() => use(preset)}
                  >
                    Use template
                  </button>
                </article>
              </li>
            ))}
          </ul>
        ) : (
          <div className="idea-chrome-gallery__empty">
            <p>No templates match “{query.trim()}”.</p>
            <button
              tabIndex={0}
              type="button"
              className="idea-chrome-link-btn"
              onClick={() => {
                setQuery('');
                setCategory('all');
              }}
            >
              Clear search
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
