/**
 * Per-viewer Ideas-board appearance (background, card density, snapping,
 * overlays). Kept in localStorage, not the shared room document: one person
 * switching to the dense view must not reflow everyone else's board.
 */
import { useSyncExternalStore } from 'react';
import type {
  IdeaColor,
  IdeaKind,
  IdeaLinkColor,
  IdeaLinkDash,
  IdeaLinkMarker,
  IdeaLinkStyle,
} from './ideaBoardDocument';
import { LINK_PATHS, type IdeaLinkPath } from './ideaBoardGeometry';

/** `space`: a starfield that drifts with the camera and leans away from the pointer. */
export type BoardBackground = 'dots' | 'grid' | 'lines' | 'space' | 'none';
/** comfortable = full cards · compact = header + short body · mini = icon tile + label. */
export type BoardDensity = 'comfortable' | 'compact' | 'mini';

export interface BoardAppearance {
  background: BoardBackground;
  density: BoardDensity;
  /** Snap moves and resizes to the 24px grid. */
  snap: boolean;
  minimap: boolean;
  /** Show link labels and weight badges. */
  edgeLabels: boolean;
  /** Dim cards that are not connected to the hovered/selected one. */
  focusLinks: boolean;
  /** The look new connections start with (path, colour, dash, arrows, flow). */
  linkDefaults: BoardLinkDefaults;
  /** Colour new cards of a kind start with, overriding the catalog's choice. */
  kindColors: Partial<Record<IdeaKind, IdeaColor>>;
}

type BoardLinkDefaults = Partial<
  Pick<IdeaLinkStyle, 'path' | 'color' | 'dash' | 'marker' | 'animated'>
>;

export const DEFAULT_BOARD_APPEARANCE: BoardAppearance = {
  background: 'space',
  density: 'comfortable',
  snap: false,
  minimap: true,
  edgeLabels: true,
  focusLinks: true,
  linkDefaults: {},
  kindColors: {},
};

const STORAGE_KEY = 'linear-pad:idea-board-appearance';
const BACKGROUNDS: readonly BoardBackground[] = ['dots', 'grid', 'lines', 'space', 'none'];
const DENSITIES: readonly BoardDensity[] = ['comfortable', 'compact', 'mini'];
const BACKGROUND_SET = new Set<BoardBackground>(BACKGROUNDS);
const DENSITY_SET = new Set<BoardDensity>(DENSITIES);
const COLORS = new Set<string>(['sun', 'sky', 'mint', 'rose', 'lavender', 'amber']);
const LINK_COLORS = new Set<string>(['accent', 'ink', ...COLORS]);
const DASHES = new Set<string>(['solid', 'dashed', 'dotted']);
const MARKERS = new Set<string>(['end', 'both', 'none']);
const PATHS = new Set<string>(LINK_PATHS);

function sanitizeLinkDefaults(value: unknown): BoardLinkDefaults {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const out: BoardLinkDefaults = {};
  if (PATHS.has(raw.path as string)) out.path = raw.path as IdeaLinkPath;
  if (LINK_COLORS.has(raw.color as string)) out.color = raw.color as IdeaLinkColor;
  if (DASHES.has(raw.dash as string)) out.dash = raw.dash as IdeaLinkDash;
  if (MARKERS.has(raw.marker as string)) out.marker = raw.marker as IdeaLinkMarker;
  if (typeof raw.animated === 'boolean') out.animated = raw.animated;
  return out;
}

function sanitizeKindColors(value: unknown): Partial<Record<IdeaKind, IdeaColor>> {
  if (!value || typeof value !== 'object') return {};
  const out: Partial<Record<IdeaKind, IdeaColor>> = {};
  for (const [kind, color] of Object.entries(value as Record<string, unknown>)) {
    if (/^[a-z-]{2,24}$/.test(kind) && COLORS.has(color as string))
      out[kind as IdeaKind] = color as IdeaColor;
  }
  return out;
}

function sanitize(value: unknown): BoardAppearance {
  const raw = value && typeof value === 'object' ? (value as Partial<BoardAppearance>) : {};
  const flag = (key: keyof BoardAppearance & ('snap' | 'minimap' | 'edgeLabels' | 'focusLinks')) =>
    typeof raw[key] === 'boolean' ? (raw[key] as boolean) : DEFAULT_BOARD_APPEARANCE[key];
  return {
    background: BACKGROUND_SET.has(raw.background as BoardBackground)
      ? (raw.background as BoardBackground)
      : DEFAULT_BOARD_APPEARANCE.background,
    density: DENSITY_SET.has(raw.density as BoardDensity)
      ? (raw.density as BoardDensity)
      : DEFAULT_BOARD_APPEARANCE.density,
    snap: flag('snap'),
    minimap: flag('minimap'),
    edgeLabels: flag('edgeLabels'),
    focusLinks: flag('focusLinks'),
    linkDefaults: sanitizeLinkDefaults(raw.linkDefaults),
    kindColors: sanitizeKindColors(raw.kindColors),
  };
}

let current: BoardAppearance | null = null;
const listeners = new Set<() => void>();

function read(): BoardAppearance {
  if (current) return current;
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage.getItem(STORAGE_KEY);
    current = sanitize(raw ? JSON.parse(raw) : null);
  } catch {
    current = DEFAULT_BOARD_APPEARANCE;
  }
  return current;
}

export function setBoardAppearance(patch: Partial<BoardAppearance>): void {
  const prev = read();
  const next = sanitize({ ...prev, ...patch });
  if (JSON.stringify(prev) === JSON.stringify(next)) return;
  current = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Private mode or full storage: the setting still applies for this tab.
  }
  listeners.forEach((listener) => listener());
}

/** Another tab saved its settings: drop this tab's copy, or its next write puts the old ones back. */
function onStorage(event: StorageEvent): void {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  current = null;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  if (!listeners.size && typeof window !== 'undefined')
    window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size && typeof window !== 'undefined')
      window.removeEventListener('storage', onStorage);
  };
}

export function useBoardAppearance(): [BoardAppearance, (patch: Partial<BoardAppearance>) => void] {
  const appearance = useSyncExternalStore(subscribe, read, () => DEFAULT_BOARD_APPEARANCE);
  return [appearance, setBoardAppearance];
}

/** Test hook: forget the cached value so the next read comes from storage. */
export function resetBoardAppearanceCache(): void {
  current = null;
}
