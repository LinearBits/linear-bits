/**
 * Radial add menu (after Strudel Flow): categories on an inner ring, the
 * hovered or focused category's items fanned out on an outer arc as compact
 * icon tiles; the hub names whatever is under the pointer. Generic —
 * `catalogRadialCategories` builds the board's categories from the catalog.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { StarIcon, type LucideIcon } from 'lucide-react';
import {
  IDEA_CATALOG,
  catalogByCategory,
  catalogItem,
  isConnectableCatalogItem,
  opensOwnSurface,
  readCatalogFavorites,
  readRecentCatalogIds,
  recordCatalogUse,
  type IdeaCatalogItem,
} from './ideaNodeCatalog';
import './idea-radial-menu.css';

export interface IdeaRadialItem {
  id: string;
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  disabled?: boolean | undefined;
}

export interface IdeaRadialCategory {
  id: string;
  label: string;
  icon: LucideIcon;
  items: IdeaRadialItem[];
}

export interface IdeaRadialMenuProps {
  /** Client (viewport) point the menu opens at; clamped so the rings stay on screen. */
  x: number;
  y: number;
  title?: string | undefined;
  categories: IdeaRadialCategory[];
  onClose: () => void;
  /** Category shown first; defaults to the first one. */
  initialCategoryId?: string | undefined;
}

const CATEGORY_RADIUS = 60;
const CATEGORY_SIZE = 32;
const ITEM_RADIUS = 112;
const ITEM_ICON = 32;
const ITEM_STEP_DEG = 26;
const BAND = 22;
/** Distance from the centre to the outermost pixel (the item ring). */
const EXTENT = ITEM_RADIUS + ITEM_ICON / 2 + 8;
const DISC = CATEGORY_RADIUS + CATEGORY_SIZE / 2 + 8;
/** Quick picks: favourites first, then recently used, at most this many. */
const QUICK_LIMIT = 6;
/** Left safe inset on desktop so the wheel never clips over the left tool rail. */
const DESKTOP_RAIL_SAFE_LEFT = 58;

const RAD_FACTOR = Math.PI / 180;

function polar(radius: number, deg: number): { left: number; top: number } {
  const rad = deg * RAD_FACTOR;
  return {
    left: Math.round(radius * Math.cos(rad) * 100) / 100,
    top: Math.round(radius * Math.sin(rad) * 100) / 100,
  };
}

/**
 * How much to shrink the menu so its whole ring fits the viewport: a phone
 * narrower than the ring's span would clip the side items.
 */
function radialFit(width: number, height: number): number {
  const room = Math.min(width, height);
  if (room <= 0) return 1;
  return Math.max(0.5, Math.min(1, (room - 16) / (EXTENT * 2)));
}

function clampCenter(value: number, size: number, extent: number, minPad = 8): number {
  if (size <= 0) return value;
  const maxPad = 8;
  if (size < extent * 2 + minPad + maxPad) return size / 2;
  return Math.min(Math.max(value, extent + minPad), size - extent - maxPad);
}

function categoryAngle(index: number, count: number): number {
  return -90 + (index * 360) / Math.max(1, count);
}

function itemAngles(centerDeg: number, count: number): { angles: number[]; step: number } {
  const step = count * ITEM_STEP_DEG > 360 ? 360 / count : ITEM_STEP_DEG;
  const start = centerDeg - (step * (count - 1)) / 2;
  const angles = new Array<number>(count);
  for (let i = 0; i < count; i++) {
    angles[i] = start + i * step;
  }
  return { angles, step };
}

/** Annular sector behind the items (a full ring when they wrap all the way round). */
function bandPath(fromDeg: number, toDeg: number): string {
  const r0 = ITEM_RADIUS - BAND;
  const r1 = ITEM_RADIUS + BAND;
  const span = toDeg - fromDeg;
  if (span >= 359.9) {
    const ring = (r: number) => `M ${r} 0 A ${r} ${r} 0 1 1 ${-r} 0 A ${r} ${r} 0 1 1 ${r} 0 Z`;
    return `${ring(r1)} ${ring(r0)}`;
  }
  const radFrom = fromDeg * RAD_FACTOR;
  const radTo = toDeg * RAD_FACTOR;
  const cosFrom = Math.cos(radFrom);
  const sinFrom = Math.sin(radFrom);
  const cosTo = Math.cos(radTo);
  const sinTo = Math.sin(radTo);
  const large = span > 180 ? 1 : 0;
  return `M ${(r1 * cosFrom).toFixed(2)} ${(r1 * sinFrom).toFixed(2)} A ${r1} ${r1} 0 ${large} 1 ${(r1 * cosTo).toFixed(2)} ${(r1 * sinTo).toFixed(2)} L ${(r0 * cosTo).toFixed(2)} ${(r0 * sinTo).toFixed(2)} A ${r0} ${r0} 0 ${large} 0 ${(r0 * cosFrom).toFixed(2)} ${(r0 * sinFrom).toFixed(2)} Z`;
}

function wrap(index: number, count: number): number {
  return ((index % count) + count) % count;
}

export function IdeaRadialMenu({
  x,
  y,
  title = 'Add to board',
  categories,
  onClose,
  initialCategoryId,
}: IdeaRadialMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const categoryRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const initialIndex = Math.max(
    0,
    categories.findIndex((category) => category.id === initialCategoryId),
  );
  const [active, setActive] = useState(initialIndex);
  /** The item under the pointer or keyboard focus, named in the hub & floating badge. */
  const [named, setNamed] = useState<{ label: string; index: number } | null>(null);
  const [pendingItemFocus, setPendingItemFocus] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === 'undefined' ? 0 : window.innerWidth,
    height: typeof window === 'undefined' ? 0 : window.innerHeight,
  }));

  const activeIndex = Math.min(active, Math.max(0, categories.length - 1));
  const category = categories[activeIndex];
  const items = category?.items ?? [];
  const fit = radialFit(viewport.width, viewport.height);
  const safeLeft = viewport.width > 640 ? DESKTOP_RAIL_SAFE_LEFT : 8;
  const cx = clampCenter(x, viewport.width, EXTENT * fit, safeLeft);
  const cy = clampCenter(y, viewport.height, EXTENT * fit);
  const centerDeg = categoryAngle(activeIndex, categories.length);
  const { angles, bandD } = useMemo(() => {
    const { angles, step } = itemAngles(centerDeg, items.length);
    const bandFrom = (angles[0] ?? centerDeg) - step / 2;
    const bandTo = (angles[angles.length - 1] ?? centerDeg) + step / 2;
    const bandD = items.length > 0 ? bandPath(bandFrom, bandTo) : '';
    return { angles, bandD };
  }, [centerDeg, items.length]);

  useLayoutEffect(() => {
    // Focus once on open (later focus moves with the keyboard) and hand it back on close.
    const previous = document.activeElement as HTMLElement | null;
    categoryRefs.current[initialIndex]?.focus({ preventScroll: true });
    return () => {
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!pendingItemFocus) return;
    setPendingItemFocus(false);
    itemRefs.current.find((button) => button && !button.disabled)?.focus({ preventScroll: true });
  }, [pendingItemFocus, activeIndex]);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onCloseRef.current();
    };
    // On window, not only the menu: a press on the disc (which cannot take
    // focus) leaves focus on the stage, and Escape must still close the menu
    // rather than reach the board.
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onCloseRef.current();
    };
    window.addEventListener('keydown', escape, true);
    let frame = 0;
    const resize = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        setViewport({ width: window.innerWidth, height: window.innerHeight });
      });
    };
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', resize, { passive: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const select = (item: IdeaRadialItem) => {
    if (item.disabled) return;
    item.onSelect();
    onClose();
  };

  const focusCategory = (index: number) => {
    const next = wrap(index, categories.length);
    setActive(next);
    setNamed(null);
    categoryRefs.current[next]?.focus({ preventScroll: true });
  };

  const enabledItems = () =>
    items.map((item, index) => (item.disabled ? -1 : index)).filter((index) => index >= 0);

  const focusItemAt = (index: number | undefined) => {
    if (index !== undefined) itemRefs.current[index]?.focus({ preventScroll: true });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // The menu is modal: plain keys never reach the board's window shortcuts.
    if (!event.metaKey && !event.ctrlKey) event.stopPropagation();
    const { radialCategory, radialItem } = (event.target as HTMLElement).dataset;
    const onItem = radialItem !== undefined;
    let delta = 0;
    switch (event.key) {
      case 'Escape':
        onClose();
        break;
      case 'Backspace':
        if (onItem) focusCategory(activeIndex);
        else onClose();
        break;
      case 'Enter': {
        // Handled here (not by the button's native click) so it fires once.
        const item = onItem ? items[Number(radialItem)] : undefined;
        if (item) select(item);
        else if (!onItem) setPendingItemFocus(true);
        break;
      }
      case 'ArrowRight':
      case 'ArrowDown':
        delta = 1;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        delta = -1;
        break;
      case 'Tab':
        delta = event.shiftKey ? -1 : 1;
        break;
      case 'Home':
      case 'End': {
        const first = event.key === 'Home';
        if (onItem) {
          const enabled = enabledItems();
          focusItemAt(first ? enabled[0] : enabled[enabled.length - 1]);
        } else focusCategory(first ? 0 : categories.length - 1);
        break;
      }
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (delta === 0) return;
    if (onItem) {
      const enabled = enabledItems();
      const at = enabled.indexOf(Number(radialItem));
      focusItemAt(at < 0 ? enabled[0] : enabled[wrap(at + delta, enabled.length)]);
    } else if (categories.length > 0) {
      focusCategory(Number(radialCategory ?? activeIndex) + delta);
    }
  };

  itemRefs.current.length = items.length;

  return (
    <div
      ref={rootRef}
      className="idea-radial nodrag"
      role="menu"
      aria-label={title}
      style={{ left: cx, top: cy, scale: fit < 1 ? String(fit) : undefined }}
      onKeyDown={handleKeyDown}
      onContextMenu={(event) => event.preventDefault()}
    >
      <svg
        className="idea-radial__bands"
        width={EXTENT * 2}
        height={EXTENT * 2}
        viewBox={`${-EXTENT} ${-EXTENT} ${EXTENT * 2} ${EXTENT * 2}`}
        aria-hidden
      >
        {bandD ? (
          <path key={category?.id} className="idea-radial__band" d={bandD} fillRule="evenodd" />
        ) : null}
      </svg>
      <div
        className="idea-radial__disc"
        style={{ width: DISC * 2, height: DISC * 2 }}
        aria-hidden
      />
      <div className="idea-radial__hub" aria-hidden>
        <span className="idea-radial__hub-title">{named ? category?.label : title}</span>
        <span className="idea-radial__hub-label" data-item={named ? '' : undefined}>
          {named?.label ?? category?.label ?? 'Nothing to add'}
        </span>
      </div>

      <div className="idea-radial__ring" role="group" aria-label="Categories">
        {categories.map((entry, index) => {
          const Icon = entry.icon;
          const isActive = index === activeIndex;
          return (
            <button
              key={entry.id}
              ref={(node) => {
                categoryRefs.current[index] = node;
              }}
              type="button"
              role="menuitem"
              className="idea-radial__category"
              data-active={isActive || undefined}
              data-radial-category={index}
              aria-haspopup="menu"
              aria-expanded={isActive}
              aria-label={`${entry.label} (${entry.items.length})`}
              title={entry.label}
              tabIndex={isActive ? 0 : -1}
              style={{
                ...polar(CATEGORY_RADIUS, categoryAngle(index, categories.length)),
                ['--i' as string]: index,
              }}
              onPointerEnter={(event) => {
                // Keep focus and active state unified so two categories never show
                // competing selection/focus rings at the same time.
                if (rootRef.current?.contains(document.activeElement)) {
                  event.currentTarget.focus({ preventScroll: true });
                }
                setActive(index);
                setNamed(null);
              }}
              onFocus={() => {
                setActive(index);
                setNamed(null);
              }}
              onClick={() => {
                setActive(index);
                setPendingItemFocus(true);
              }}
            >
              <Icon size={16} aria-hidden />
            </button>
          );
        })}
      </div>

      {category ? (
        <div
          key={category.id}
          className="idea-radial__items"
          role="group"
          aria-label={category.label}
        >
          {items.map((item, index) => {
            const Icon = item.icon;
            // "Problem…" opens a picker; the name drops the ellipsis.
            const name = item.label.replace(/…$/, '');
            const isNamed = named?.index === index;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  itemRefs.current[index] = node;
                }}
                type="button"
                role="menuitem"
                className="idea-radial__item"
                data-radial-item={index}
                data-active={isNamed || undefined}
                aria-label={name}
                title={name}
                disabled={item.disabled}
                tabIndex={-1}
                style={{
                  ...polar(ITEM_RADIUS, angles[index] ?? centerDeg),
                  ['--i' as string]: index,
                }}
                onPointerEnter={() => setNamed({ label: name, index })}
                onPointerLeave={() => setNamed(null)}
                onFocus={() => setNamed({ label: name, index })}
                onBlur={() => setNamed((current) => (current?.index === index ? null : current))}
                onClick={() => select(item)}
              >
                <Icon size={16} aria-hidden />
              </button>
            );
          })}
        </div>
      ) : null}

      {named && angles[named.index] !== undefined ? (
        <span
          className="idea-radial__pill"
          aria-hidden
          style={polar(ITEM_RADIUS + 48, angles[named.index]!)}
        >
          {named.label}
        </span>
      ) : null}
    </div>
  );
}

export interface CatalogRadialOptions {
  /** False disables every item (view-only boards). Default true. */
  canEdit?: boolean | undefined;
  /** Only cards a link can point at — use when a connection is dropped on empty canvas. */
  connectable?: boolean | undefined;
  /** Extra filter on top of `connectable`. */
  filter?: ((item: IdeaCatalogItem) => boolean) | undefined;
  /** Restrict the radial menu to a focused subset of category ids (secondary categories live in side menus). */
  categoryIds?: readonly string[] | undefined;
  /** Prepend a Quick picks category (favourites, then recent) when it has entries. Default true. */
  shortcuts?: boolean | undefined;
}

/**
 * Radial categories for the board catalog. Picking an item records it as
 * recently used, then calls `onPick` — the caller creates the card (and, for a
 * dropped connection, links it).
 */
export function catalogRadialCategories(
  onPick: (item: IdeaCatalogItem) => void,
  opts: CatalogRadialOptions = {},
): IdeaRadialCategory[] {
  const { canEdit = true, connectable = false, filter, categoryIds, shortcuts = true } = opts;
  const allowedCategories = categoryIds ? new Set(categoryIds) : null;
  // Session tools and interviewer panels have their own homes (the right-edge
  // tool rail, the mode dock): the radial never lists them twice.
  const keep = (item: IdeaCatalogItem) =>
    !opensOwnSurface(item) &&
    (!connectable || isConnectableCatalogItem(item)) &&
    (!allowedCategories || allowedCategories.has(item.category)) &&
    (!filter || filter(item));
  const toItem = (item: IdeaCatalogItem): IdeaRadialItem => ({
    id: item.id,
    label: item.label,
    icon: item.icon,
    disabled: !canEdit,
    onSelect: () => {
      recordCatalogUse(item.id);
      onPick(item);
    },
  });
  const pick = (ids: string[]) =>
    ids.map(catalogItem).filter((item): item is IdeaCatalogItem => !!item && keep(item));

  const categories: IdeaRadialCategory[] = [];
  if (shortcuts) {
    const quick = pick([...new Set([...readCatalogFavorites(), ...readRecentCatalogIds()])]).slice(
      0,
      QUICK_LIMIT,
    );
    if (quick.length)
      categories.push({
        id: 'quick',
        label: 'Quick picks',
        icon: StarIcon,
        items: quick.map(toItem),
      });
  }
  const baseGroups = catalogByCategory(IDEA_CATALOG.filter(keep));
  for (const group of baseGroups) {
    categories.push({
      id: group.category.id,
      label: group.category.label,
      icon: group.category.icon,
      items: group.items.map(toItem),
    });
  }
  return categories;
}
