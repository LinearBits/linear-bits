import type { CanvasMode, ProblemPlugin } from '../../../../core';
import { SIDEBAR_ONLY_PANELS, modeBuiltins, modeOptional } from '../../../../core/panelRegistry';
import type { LayoutPreset } from '@/lib/canvas/layoutPrefs';
import { hasOwn } from '@/lib/runtime/hasOwn';

/** Persistence key for the interview console canvas. */
export const STANDALONE_INTERVIEW_CANVAS_KEY = 'standalone:interview';

/** Built-in panels shown per mode by default (plugin tabs are added by their tab.mode). */
const MODE_BUILTINS: Record<CanvasMode, string[]> = {
  play: modeBuiltins('visualize'),
  visualize: modeBuiltins('visualize'),
  learn: modeBuiltins('learn'),
};

/** Built-ins known to a mode but hidden until added from the ＋ menu. */
const MODE_OPTIONAL: Record<CanvasMode, string[]> = {
  play: modeOptional('visualize'),
  visualize: modeOptional('visualize'),
  learn: modeOptional('learn'),
};

/** User-facing named presets (backlog) mapped to canonical {@link LayoutPreset} ids. */
export type NamedLayoutPreset = 'study' | 'exam' | 'demo';

export const NAMED_LAYOUT_PRESETS: Record<NamedLayoutPreset, LayoutPreset> = {
  study: 'TraceFocus',
  exam: 'Minimal',
  demo: 'Demo',
};

/** Resolve a named or canonical preset string; returns null when unknown. */
export function resolveNamedLayoutPreset(value: string): LayoutPreset | null {
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  if (hasOwn(NAMED_LAYOUT_PRESETS, lower)) return NAMED_LAYOUT_PRESETS[lower as NamedLayoutPreset];
  if (
    (['Full', 'TraceFocus', 'Minimal', 'Theater', 'Demo'] as const).includes(
      trimmed as LayoutPreset,
    )
  ) {
    return trimmed as LayoutPreset;
  }
  return null;
}

/** UI copy for named presets — used by workflow picker and onboarding. */
export const NAMED_LAYOUT_PRESET_META: Record<
  NamedLayoutPreset,
  { label: string; description: string; layoutPreset: LayoutPreset }
> = {
  study: {
    label: 'Study',
    description: 'Core learn panels — workbench + practice',
    layoutPreset: 'TraceFocus',
  },
  exam: {
    label: 'Exam',
    description: 'Minimal panels for timed practice',
    layoutPreset: 'Minimal',
  },
  demo: {
    label: 'Demo',
    description: 'Theater layout + presentation hint',
    layoutPreset: 'Demo',
  },
};

/** UI copy for preset picker — icons stay in PresetPopover. */
export const LAYOUT_PRESET_META: Record<
  LayoutPreset,
  { label: string; description: string; sketch: string }
> = {
  Full: {
    label: 'Full',
    description: 'Every panel — maximum context',
    sketch: '[W][+][+][+]',
  },
  TraceFocus: {
    label: 'Trace focus',
    description: 'Core learn panels — workbench + practice',
    sketch: '[W] · mastery · code',
  },
  Minimal: {
    label: 'Minimal',
    description: 'Bare essentials, no extras',
    sketch: '[W]',
  },
  Theater: {
    label: 'Theater',
    description: 'Wide workbench — presentation layout',
    sketch: '[████████W████████]',
  },
  Demo: {
    label: 'Demo',
    description: 'Theater layout + presentation hint',
    sketch: '[████W████] 🎯',
  },
};

/** Default panels each preset keeps per mode (undefined mode = keep all). */
const PRESET_KEEP: Record<LayoutPreset, Partial<Record<CanvasMode, string[]>>> = {
  Full: {},
  TraceFocus: {
    learn: ['mastery', 'code'],
  },
  Minimal: {
    learn: ['code'],
  },
  Theater: {},
  Demo: {},
};

/** Ids to mark removed for a preset (so buildFor hides them). Empty = show everything. */
export function presetRemoved(
  plugin: ProblemPlugin<any, any>,
  mode: CanvasMode,
  preset: LayoutPreset,
): string[] {
  const keep = PRESET_KEEP[preset]?.[mode];
  if (!keep) return [];
  return modeNodeIds(plugin, mode).filter((id) => !keep.includes(id));
}

/** All node ids a mode knows about (default + optional + tabs) — used for ＋-menu/edges/removal. */
export function modeNodeIds(plugin: ProblemPlugin<any, any>, mode: CanvasMode): string[] {
  const ids = [...MODE_BUILTINS[mode], ...MODE_OPTIONAL[mode], ...modeTabIds(plugin, mode)];
  const unique = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
  if (mode === 'visualize' || mode === 'play')
    return unique.filter((id) => !SIDEBAR_ONLY_PANELS.has(id));
  return unique;
}

function modeTabIds(plugin: ProblemPlugin<any, any>, mode: CanvasMode): string[] {
  return (plugin.tabs ?? [])
    .filter((t) => tabInMode(t, mode) && !isSideTab(t))
    .map((t) => t.id.trim())
    .filter(Boolean);
}

function tabInMode(tab: { mode?: string }, mode: CanvasMode): boolean {
  const tm = tab.mode ?? 'visualize';
  if (mode === 'learn') return tm === 'learn' || tm === 'practice';
  if (mode === 'play') return tm === 'visualize';
  return tm === mode;
}

function isSideTab(tab: { mode?: string; side?: boolean }): boolean {
  return tab.side === true || (tab.mode ?? 'visualize') === 'visualize';
}

/** Optional panels that work on the standalone canvas without a loaded problem plugin. */
export const STANDALONE_ADDABLE_PANELS = [
  'notes',
  'whiteboard',
  'collab-code',
  'problem-card',
  'scene-card',
  'animation-card',
  'article-card',
] as const;

/** Panel kinds allowed to exist multiple times on one canvas (spawned with unique ids). */
export const MULTI_INSTANCE_PANELS: ReadonlySet<string> = new Set([
  'whiteboard',
  'collab-code',
  'problem-card',
  'scene-card',
  'animation-card',
  'article-card',
]);

export function isMultiInstancePanel(kind: string): boolean {
  return MULTI_INSTANCE_PANELS.has(kind.trim());
}

export function standaloneNodeIds(): string[] {
  return [...STANDALONE_ADDABLE_PANELS];
}

/** Node ids shown by default (excludes optional, ＋-menu-only panels). */
export function defaultNodeIds(plugin: ProblemPlugin<any, any>, mode: CanvasMode): string[] {
  return [...MODE_BUILTINS[mode], ...modeTabIds(plugin, mode)];
}

export { tabInMode, isSideTab };
