/**
 * Component search: a flyout beside the left dock that finds anything in
 * `ideaNodeCatalog` (basics, business cards, session tools, interviewer
 * panels) plus app content, by name. Browsing lives in the dock itself, so
 * with no query this shows only the viewer's favourites and recent picks.
 * Tiles add on click/Enter and drag onto the canvas.
 */
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from 'react';
import {
  AppWindowIcon,
  ClockIcon,
  SearchIcon,
  StarIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import type { IdeaNotePreset } from './ideaBoardDocument';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { preloadNodeKinds } from './ideaNodeLoader';
import { IdeaAppEntityResults } from './IdeaAppEntityResults';
import { IdeaCatalogPreviewCard, swatchFor } from './IdeaCatalogPreview';
import {
  IDEA_CATALOG,
  catalogByCategory,
  catalogDragPayload,
  catalogItem,
  readCatalogFavorites,
  readRecentCatalogIds,
  recordCatalogUse,
  searchCatalog,
  subscribeCatalogPrefs,
  toggleCatalogFavorite,
  type IdeaCatalogItem,
} from './ideaNodeCatalog';
import { isImeComposing } from '@/lib/utils/keyboard';
import './idea-board-palette.css';

export interface IdeaBoardPaletteProps {
  open: boolean;
  onClose: () => void;
  canEdit: boolean;
  onAdd: (item: IdeaCatalogItem) => void;
  /** What this viewer may add (default: the whole catalog). */
  items?: readonly IdeaCatalogItem[] | undefined;
}

const COLUMNS = 3;

/** Queries offered on an empty search, one per family of things it can find. */
const SUGGESTIONS = ['kpi', 'tree', 'timer', 'problem', 'flag'] as const;

type Direction = 'left' | 'right' | 'up' | 'down' | 'home' | 'end';

const KEY_DIRECTIONS: Record<string, Direction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  Home: 'home',
  End: 'end',
};

interface PaletteSection {
  id: string;
  label: string;
  icon: LucideIcon;
  items: IdeaCatalogItem[];
}

function itemsFor(ids: string[]): IdeaCatalogItem[] {
  return ids.map(catalogItem).filter((item): item is IdeaCatalogItem => !!item);
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

/** Next tile key in a 3-column grid split into groups (`layout` = keys per group). */
function moveInGrid(layout: string[][], key: string, direction: Direction): string | undefined {
  const flat = layout.flat();
  const at = flat.indexOf(key);
  const g = layout.findIndex((group) => group.includes(key));
  const group = layout[g];
  if (at < 0 || !group) return undefined;
  const i = group.indexOf(key);
  const col = i % COLUMNS;
  switch (direction) {
    case 'left':
      return flat[at - 1];
    case 'right':
      return flat[at + 1];
    case 'home':
      return flat[0];
    case 'end':
      return flat[flat.length - 1];
    case 'down': {
      const lastRowStart = Math.floor((group.length - 1) / COLUMNS) * COLUMNS;
      if (i < lastRowStart) return group[Math.min(i + COLUMNS, group.length - 1)];
      const next = layout[g + 1];
      return next ? next[Math.min(col, next.length - 1)] : undefined;
    }
    case 'up': {
      if (i >= COLUMNS) return group[i - COLUMNS];
      const prev = layout[g - 1];
      if (!prev) return undefined;
      const lastRowStart = Math.floor((prev.length - 1) / COLUMNS) * COLUMNS;
      return prev[Math.min(lastRowStart + col, prev.length - 1)];
    }
  }
}

/** A "From the app" hit as a one-off catalog item, so it goes through the board's own add path. */
function appEntityCatalogItem(preset: IdeaNotePreset): IdeaCatalogItem {
  return {
    id: `app:${preset.referenceId ?? ''}`,
    label: preset.title ?? 'From the app',
    description: '',
    icon: AppWindowIcon,
    category: 'learning',
    keywords: [],
    action: { type: 'note', preset },
  };
}

export function IdeaBoardPalette({ open, ...props }: IdeaBoardPaletteProps) {
  return open ? <PalettePanel {...props} /> : null;
}

function PalettePanel({
  onClose,
  canEdit,
  onAdd,
  items: catalog = IDEA_CATALOG,
}: Omit<IdeaBoardPaletteProps, 'open'>) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [favorites, setFavorites] = useState(readCatalogFavorites);
  const [recent, setRecent] = useState(readRecentCatalogIds);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const tileRefs = useRef(new Map<string, HTMLButtonElement>());
  const uid = useId();

  useEffect(
    () =>
      subscribeCatalogPrefs(() => {
        setFavorites(readCatalogFavorites());
        setRecent(readRecentCatalogIds());
      }),
    [],
  );

  // Opened to search: the field takes focus straight away.
  useEffect(() => {
    searchRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    // Capture phase: while search is open, `/` belongs to its field and must
    // not also reach the board's own `/` shortcut.
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.defaultPrevented || isTypingTarget(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const trimmed = query.trim();
  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
  const browseGroups = useMemo(() => catalogByCategory(catalog), [catalog]);

  const sections = useMemo<PaletteSection[]>(() => {
    if (trimmed)
      return catalogByCategory(searchCatalog(trimmed, catalog)).map(({ category, items }) => ({
        id: category.id,
        label: category.label,
        icon: category.icon,
        items,
      }));
    if (activeCategory === 'all') {
      return browseGroups.map(({ category, items }) => ({
        id: category.id,
        label: category.label,
        icon: category.icon,
        items,
      }));
    }
    if (activeCategory) {
      const match = browseGroups.find(({ category }) => category.id === activeCategory);
      return match
        ? [
            {
              id: match.category.id,
              label: match.category.label,
              icon: match.category.icon,
              items: match.items,
            },
          ]
        : [];
    }
    const allowed = (item: IdeaCatalogItem) => catalog.includes(item);
    const shortcuts: PaletteSection[] = [];
    const favoriteItems = itemsFor(favorites).filter(allowed);
    if (favoriteItems.length)
      shortcuts.push({
        id: 'favorites',
        label: 'Favourites',
        icon: StarIcon,
        items: favoriteItems,
      });
    const recentItems = itemsFor(recent).filter(allowed);
    if (recentItems.length)
      shortcuts.push({ id: 'recent', label: 'Recently used', icon: ClockIcon, items: recentItems });
    return shortcuts;
  }, [activeCategory, browseGroups, catalog, favorites, recent, trimmed]);

  const layout = useMemo(
    () => sections.map((section) => section.items.map((item) => `${section.id}:${item.id}`)),
    [sections],
  );
  const flatKeys = layout.flat();
  const tabbableKey = activeKey && flatKeys.includes(activeKey) ? activeKey : flatKeys[0];

  const focusTile = (key: string | undefined) => {
    if (!key) return;
    setActiveKey(key);
    tileRefs.current.get(key)?.focus();
  };

  const add = (item: IdeaCatalogItem) => {
    if (!canEdit) return;
    onAdd(item);
    recordCatalogUse(item.id);
  };

  const toggleFavorite = (item: IdeaCatalogItem) => setFavorites(toggleCatalogFavorite(item.id));

  const handleDragStart = (event: DragEvent<HTMLButtonElement>, item: IdeaCatalogItem) => {
    const payload = canEdit ? catalogDragPayload(item) : null;
    if (!payload) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.setData('application/json', JSON.stringify(payload));
    if (item.action.type === 'section') {
      event.dataTransfer.setData('application/x-idea-section', '1');
    } else if (payload.kind) {
      event.dataTransfer.setData(`application/x-idea-kind-${payload.kind}`, String(payload.kind));
    }
    event.dataTransfer.effectAllowed = 'copy';
  };

  const handleDragEnd = (event: DragEvent<HTMLButtonElement>, item: IdeaCatalogItem) => {
    if (event.dataTransfer?.dropEffect && event.dataTransfer.dropEffect !== 'none')
      recordCatalogUse(item.id);
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // The composition's keys are the IME's; bubbling, its Escape closed the palette.
    if (isImeComposing(event)) {
      event.stopPropagation();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      event.stopPropagation();
      focusTile(flatKeys[0]);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      const first = sections[0]?.items[0];
      if (first) add(first);
    } else if (event.key === 'Escape' && query) {
      event.preventDefault();
      event.stopPropagation();
      setQuery('');
    }
  };

  const handleBodyKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const key = (event.target as HTMLElement).dataset.tileKey;
    if (!key) return;
    const item = catalogItem(key.slice(key.indexOf(':') + 1));
    if (!item) return;
    const plain = !event.metaKey && !event.ctrlKey && !event.altKey;
    // Handled keys stop here so the board's window shortcuts (F = fit,
    // arrows = nudge, Enter = edit) don't also fire.
    if (plain && (event.key === 'f' || event.key === 'F' || event.key === '*')) {
      event.preventDefault();
      event.stopPropagation();
      toggleFavorite(item);
      return;
    }
    if (event.key === 'Enter') {
      // Handled here (not by the button's native click) so it fires once.
      event.preventDefault();
      event.stopPropagation();
      add(item);
      return;
    }
    const direction = KEY_DIRECTIONS[event.key];
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    const next = moveInGrid(layout, key, direction);
    if (next) focusTile(next);
    else if (direction === 'up') searchRef.current?.focus();
  };

  const handlePanelKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };

  // Start loading a card's code on intent, so the new card appears whole.
  const runtime = useAppRuntime();
  const warmItem = (item: IdeaCatalogItem) => {
    const { action } = item;
    if (action.type === 'note') void preloadNodeKinds([action.preset.kind ?? 'idea'], runtime);
    else if (action.type === 'library') void preloadNodeKinds([action.tab], runtime);
  };

  const renderTile = (section: PaletteSection, item: IdeaCatalogItem) => {
    const key = `${section.id}:${item.id}`;
    const Icon = item.icon;
    const favorite = favoriteSet.has(item.id);
    const swatch = swatchFor(item);
    const draggable = canEdit && item.action.type !== 'library' && item.action.type !== 'tool';
    const descriptionId = `${uid}-${key}`;
    return (
      <div key={key} className="idea-palette__cell" data-favorite={favorite || undefined}>
        <Tooltip
          label={<IdeaCatalogPreviewCard item={item} />}
          side="right"
          className="idea-palette__tip"
        >
          <button
            ref={(node) => {
              if (node) tileRefs.current.set(key, node);
              else tileRefs.current.delete(key);
            }}
            type="button"
            className="idea-palette__tile"
            data-tile-key={key}
            tabIndex={key === tabbableKey ? 0 : -1}
            aria-disabled={canEdit ? undefined : true}
            aria-describedby={descriptionId}
            draggable={draggable}
            onPointerEnter={() => warmItem(item)}
            onFocus={() => {
              setActiveKey(key);
              warmItem(item);
            }}
            onClick={() => add(item)}
            onDragStart={(event) => handleDragStart(event, item)}
            onDragEnd={(event) => handleDragEnd(event, item)}
          >
            <span className="idea-palette__tile-icon">
              <Icon size={17} aria-hidden />
              {swatch ? (
                <span className="idea-palette__swatch" style={{ background: swatch }} aria-hidden />
              ) : null}
            </span>
            <span className="idea-palette__tile-label">{item.label}</span>
            <span id={descriptionId} hidden>
              {item.description}
            </span>
          </button>
        </Tooltip>
        <button
          type="button"
          className="idea-palette__fav"
          aria-label={`Favourite ${item.label}`}
          aria-pressed={favorite}
          tabIndex={-1}
          onClick={() => toggleFavorite(item)}
        >
          <StarIcon size={10} aria-hidden />
        </button>
      </div>
    );
  };

  return (
    <aside
      className="idea-palette nodrag"
      role="complementary"
      aria-label="Components"
      onKeyDown={handlePanelKeyDown}
      onWheel={(event) => event.stopPropagation()}
    >
      <div className="idea-palette__search">
        <SearchIcon size={13} className="idea-palette__search-icon" aria-hidden />
        <input
          ref={searchRef}
          type="search"
          className="idea-palette__search-input"
          placeholder={`Search ${catalog.length} components`}
          aria-label="Search components"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleSearchKeyDown}
        />
        {query ? (
          <button
            tabIndex={0}
            type="button"
            className="idea-palette__icon-btn idea-palette__clear"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              searchRef.current?.focus();
            }}
          >
            <XIcon size={12} aria-hidden />
          </button>
        ) : (
          <kbd className="idea-palette__kbd" aria-hidden>
            /
          </kbd>
        )}
        <Tooltip label="Close (Esc)" side="bottom">
          <button
            tabIndex={0}
            type="button"
            className="idea-palette__icon-btn"
            aria-label="Close components"
            onClick={onClose}
          >
            <XIcon size={14} aria-hidden />
          </button>
        </Tooltip>
      </div>

      {!trimmed && browseGroups.length > 0 ? (
        <div className="idea-palette__cats" aria-label="Browse by category">
          <button
            tabIndex={0}
            type="button"
            className="idea-palette__cat-pill"
            aria-pressed={activeCategory === 'all'}
            onClick={() => setActiveCategory((curr) => (curr === 'all' ? null : 'all'))}
          >
            All
          </button>
          {browseGroups.map(({ category }) => (
            <button
              key={category.id}
              tabIndex={0}
              type="button"
              className="idea-palette__cat-pill"
              aria-pressed={activeCategory === category.id}
              onClick={() =>
                setActiveCategory((curr) => (curr === category.id ? null : category.id))
              }
            >
              {category.label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="idea-palette__body" onKeyDown={handleBodyKeyDown}>
        {!canEdit ? (
          <p className="idea-palette__note">View only — browse, but you can’t add to this board.</p>
        ) : null}
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <section key={section.id} className="idea-palette__group" data-section={section.id}>
              <p className="idea-palette__group-head" aria-hidden>
                <Icon size={12} className="idea-palette__group-icon" aria-hidden />
                <span className="idea-palette__group-label">{section.label}</span>
                <span className="idea-palette__group-count">{section.items.length}</span>
              </p>
              <div className="idea-palette__grid" role="group" aria-label={section.label}>
                {section.items.map((item) => renderTile(section, item))}
              </div>
            </section>
          );
        })}
        {sections.length === 0 ? (
          <div className="idea-palette__empty" role="status">
            {trimmed ? (
              <>
                <p>No components match “{trimmed}”.</p>
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-palette__empty-action"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                >
                  Clear search
                </button>
              </>
            ) : (
              <>
                <p>
                  Find any card, session tool or app page by name. Stars and recent picks show here.
                </p>
                <div className="idea-palette__suggest" aria-label="Try">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      tabIndex={0}
                      key={suggestion}
                      type="button"
                      className="idea-palette__chip"
                      onClick={() => {
                        setQuery(suggestion);
                        searchRef.current?.focus();
                      }}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : null}
        {trimmed && canEdit ? (
          <section className="idea-palette__group idea-palette__app" data-section="from-app">
            <p className="idea-palette__group-head" aria-hidden>
              <AppWindowIcon size={12} className="idea-palette__group-icon" aria-hidden />
              <span className="idea-palette__group-label">From the app</span>
            </p>
            <IdeaAppEntityResults
              query={trimmed}
              limit={6}
              emptyHint={null}
              className="idea-palette__app-list"
              onChoose={(preset) => onAdd(appEntityCatalogItem(preset))}
            />
          </section>
        ) : null}
      </div>

      <footer className="idea-palette__hint" aria-hidden>
        click or drag · ↵ add · F star
      </footer>
    </aside>
  );
}
