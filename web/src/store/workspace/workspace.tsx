import type { CanvasMode } from '@/core/types';
import {
  DEFAULT_THEME,
  DEFAULT_THEME_PRESET,
  normalizeThemePreset,
  type Theme,
  type ThemePreset,
} from '@/styles/themes/themePresets';
import type { ProjectState } from '@/store/project-state/projectState';
import type { InterviewLaunchConfig } from '@/lib/interview/interviewLaunch';
import type { AppPage } from '@/lib/navigation/appRoute';
import type {
  AlignKind,
  BgVariant,
  CanvasFillPreset,
  CanvasSnapRegion,
  EdgeOpts,
  LayoutPreset,
} from '@/lib/canvas/layoutPrefs';
import { normalizeLayoutPreset } from '@/lib/canvas/layoutPrefs';
import type { CustomLayoutPreset } from '@/store/canvas-layout';
import { DEFAULTS_KEY, LAST_ITEM_KEY } from './workspaceConstants';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { readStorageJson, readStorageText, writeStorageJson } from '@/store/persistence/storage';

/** Canvas align/undo/redo tool callbacks — the contract the workspace context
 * exposes to chrome. CanvasTools (shell) consumes this shape. */
export interface CanvasToolsProps {
  selCount: number;
  onAlign: (a: AlignKind) => void;
  onDistribute: (d: 'h' | 'v') => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export type { Theme } from '@/styles/themes/themePresets';
export { DEFAULT_THEME } from '@/styles/themes/themePresets';
/** One-time local rewrite of the previous dark default. */
export const THEME_MIGRATED_LIGHT_KEY = 'learn-theme-migrated-light-v1';
export type Density = 'compact' | 'ultra' | 'spacious';
export type Palette = 'default' | 'cb';
/** Which top-level surface is showing: home launchpad, canvas workspace, the mobile swipe deck, the Vim dojo, the two-player games arcade, the interview prep plans hub, the user profile, or the back-office admin console. */
export type AppRoute = AppPage | 'not-found';
export type { ThemePreset };
export { normalizeThemePreset };

export interface WorkspaceDefaults {
  theme: Theme;
  palette: Palette;
  density: Density;
  themePreset: ThemePreset;
  layoutPreset: LayoutPreset;
  autoplay: boolean;
  snap: boolean;
  sound?: boolean;
  narrate?: boolean;
  animate?: boolean;
}

const DEFAULT_LAYOUT_PRESET: LayoutPreset = 'TraceFocus';

export function normalizeDensity(value: unknown): Density {
  return value === 'ultra' || value === 'spacious' ? value : 'compact';
}

export function normalizeTheme(value: unknown): Theme {
  return value === 'light' || value === 'dark' ? value : DEFAULT_THEME;
}

export function normalizePalette(value: unknown): Palette {
  return value === 'cb' ? 'cb' : 'default';
}

export function normalizeWorkspaceDefaults(
  defaults: Partial<WorkspaceDefaults>,
): WorkspaceDefaults {
  return {
    theme: normalizeTheme(defaults.theme),
    palette: normalizePalette(defaults.palette),
    density: normalizeDensity(defaults.density),
    themePreset: normalizeThemePreset(defaults.themePreset),
    layoutPreset: normalizeLayoutPreset(defaults.layoutPreset ?? DEFAULT_LAYOUT_PRESET),
    autoplay: defaults.autoplay === true,
    snap: defaults.snap === true,
    ...(typeof defaults.sound === 'boolean' ? { sound: defaults.sound } : {}),
    ...(typeof defaults.narrate === 'boolean' ? { narrate: defaults.narrate } : {}),
    ...(typeof defaults.animate === 'boolean' ? { animate: defaults.animate } : {}),
  };
}

export function saveDefaults(d: WorkspaceDefaults): void {
  writeStorageJson(DEFAULTS_KEY, normalizeWorkspaceDefaults(d));
}

function isDefaultsObject(value: unknown): value is Partial<WorkspaceDefaults> {
  return value !== null && typeof value === 'object';
}

/** Read raw persisted workspace defaults (partial — missing keys are unset). */
export function readStorageDefaults(): Partial<WorkspaceDefaults> {
  return readStorageJson(DEFAULTS_KEY, {}, isDefaultsObject);
}

/** Merge a partial appearance patch into persisted workspace defaults.
 * Only keys already stored or present in the patch are written — unset slices
 * stay unset so URL-seeded appearance is never materialized as a user choice. */
export function patchDefaults(patch: Partial<WorkspaceDefaults>): void {
  const merged = { ...readStorageDefaults(), ...patch };
  const normalized = normalizeWorkspaceDefaults(merged);
  writeStorageJson(
    DEFAULTS_KEY,
    Object.fromEntries(
      Object.keys(merged).map((k) => [k, normalized[k as keyof WorkspaceDefaults]]),
    ),
  );
}

/** One-time: rewrite stored dark theme to light so returning users match the new default. */
export function migrateStoredDarkThemeToLightDefault(): void {
  try {
    if (localStorage.getItem(THEME_MIGRATED_LIGHT_KEY) === '1') return;
    const stored = readStorageDefaults();
    if (stored.theme === 'dark') {
      patchDefaults({ theme: DEFAULT_THEME });
      if (readStorageDefaults().theme !== DEFAULT_THEME) return;
    }
    localStorage.setItem(THEME_MIGRATED_LIGHT_KEY, '1');
  } catch {
    /* storage unavailable — migration will retry next visit */
  }
}

/** Apply persisted (or URL) appearance to <html> before React paints. */
export function applyStoredAppearanceBeforePaint(): void {
  if (typeof document === 'undefined') return;
  migrateStoredDarkThemeToLightDefault();
  let theme: Theme | null = null;
  let palette: Palette | null = null;
  let themePreset: string | null = null;
  try {
    if (typeof location !== 'undefined') {
      const params = new URLSearchParams(location.search);
      const urlTheme = params.get('theme');
      const urlPalette = params.get('palette');
      const urlPreset = params.get('themePreset');
      if (urlTheme === 'dark' || urlTheme === 'light') theme = urlTheme;
      if (urlPalette === 'cb' || urlPalette === 'default') palette = urlPalette;
      if (urlPreset) themePreset = urlPreset;
    }
  } catch {
    /* ignore URL parse failures */
  }
  const stored = readStorageDefaults();
  theme ??= normalizeTheme(stored.theme);
  palette ??= normalizePalette(stored.palette);
  themePreset ??=
    typeof stored.themePreset === 'string' && stored.themePreset
      ? stored.themePreset
      : DEFAULT_THEME_PRESET;

  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.classList.toggle('cb', palette === 'cb');
  root.setAttribute('data-theme', themePreset);
}

export function readLastItemId(): string | null {
  const itemId = readStorageText(LAST_ITEM_KEY, null)?.trim() ?? '';
  return itemId ? canonicalItemId(itemId) : null;
}

export type LayoutDir = 'TB' | 'LR';

/** Active page inside the unified Learning Hub canvas. */
export type HubPage = 'dashboard' | 'gallery' | 'plans' | 'problem' | 'lesson' | 'quiz';

/** Active tab in the unified right sidebar. */
export type RightSidebarTab = 'analysis' | 'canvas' | 'selection' | 'collab' | 'more';

/** Live canvas snapshot + apply hook registered by CanvasStage. */
export interface CanvasProjectApi {
  /** Which board this is (canvas key + item), so a saved canvas opened on one board is not saved over from another. */
  boardKey?: string;
  getProjectState: () => ProjectState;
  /** False when the board may not be replaced (it is a live room's shared board). */
  applyProjectState: (state: ProjectState) => boolean;
  applyWorkflowPreset: (preset: {
    mode: CanvasMode;
    layoutPreset: LayoutPreset;
    ensurePanels?: string[];
  }) => void;
}

/** Interview session controls registered by canvas chrome while the interview canvas is active. */
export interface CanvasInterviewControls {
  hasSession: boolean;
  isHost: boolean;
  sessionActive: boolean;
  timerRunning: boolean;
  locked: boolean;
  following?: boolean;
  recording?: boolean;
  stageMode?: boolean;
  start: (config?: InterviewLaunchConfig) => void | Promise<void>;
  copyInvite: () => void | Promise<void>;
  toggleTimer: () => void;
  resetTimer: () => void;
  toggleLock: () => void;
  toggleFollow?: () => void;
  toggleRecord?: () => void;
  toggleStage?: () => void;
  end: () => void;
}

/** Optional add-panel API registered by CanvasStage while visualize mode is active. */
export interface CanvasAddPanel {
  addableKinds: { id: string; title: string }[];
  addableEffects?: { id: string; title: string }[];
  dndKey: string;
  effectDndKey?: string;
  /** Add a panel. With `flowPosition` it lands at that point; otherwise centered. */
  onAddKind: (kind: string, flowPosition?: { x: number; y: number }) => void;
  onAddEffect?: (effectId: string, flowPosition?: { x: number; y: number }) => void;
  /** Add an interactive problem card to the canvas. */
  onAddProblem?: (problemId: string, flowPosition?: { x: number; y: number }) => void;
  /** Add an interactive memory room scene to the canvas. */
  onAddScene?: (sceneId: string, flowPosition?: { x: number; y: number }) => void;
  /** Add an algorithm animation player to the canvas. */
  onAddAnimation?: (problemId: string, flowPosition?: { x: number; y: number }) => void;
  /** Add a concept article / pattern guide card to the canvas. */
  onAddArticle?: (articleId: string, flowPosition?: { x: number; y: number }) => void;
  /** Add a 1-click unified study bundle (Problem + Scene + Animation) to the canvas. */
  onAddBundle?: (topicId: string, flowPosition?: { x: number; y: number }) => void;
  /** Open the full searchable asset drawer/modal. */
  openAddAssetModal?: (flowPosition?: { x: number; y: number }) => void;
}

/** Canvas chrome registered by CanvasStage for the unified right sidebar. */
export interface CanvasHudProps {
  edgeOpts: EdgeOpts;
  setEdgeOpts: (u: (o: EdgeOpts) => EdgeOpts) => void;
  bg: BgVariant;
  setBg: (b: BgVariant) => void;
  snap: boolean;
  setSnap: (b: boolean) => void;
  /** Hand tool: drags pan the board and leave panels where they are. */
  handTool?: boolean;
  setHandTool?: (hand: boolean) => void;
  onPreset: (p: LayoutPreset) => void;
  /** Snapshot current layout into a named custom preset. */
  onSaveCustomPreset?: (name: string) => void;
  /** Apply a user-saved custom layout preset. */
  onApplyCustomPreset?: (preset: CustomLayoutPreset) => void;
  onTidy: () => void;
  onCanvasSnap: (region: CanvasSnapRegion) => void;
  canCanvasSnap: boolean;
  /** Tile every top-level panel to fill the visible canvas (optionally with a named arrangement). */
  onFillCanvas: (preset?: CanvasFillPreset) => void;
  tools: CanvasToolsProps;
}

export interface Tweaks {
  moveLog: boolean;
  caption: boolean;
  controls: boolean;
  animate: boolean;
  narrate: boolean;
  sound: boolean;
}

export const tweakMeta: readonly { key: keyof Tweaks; label: string; hint: string }[] = [
  { key: 'moveLog', label: 'Move log', hint: 'The chess-style transcript' },
  { key: 'caption', label: 'Captions', hint: 'Plain-English narration' },
  { key: 'controls', label: 'Global transport', hint: 'Show bottom-center play / step bar' },
  { key: 'animate', label: 'Animations', hint: 'Panel + node transitions' },
  { key: 'narrate', label: 'Narration', hint: 'Speak captions aloud (text-to-speech)' },
  { key: 'sound', label: 'Sound cues', hint: 'A short tone on each step' },
];
