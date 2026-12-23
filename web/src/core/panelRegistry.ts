import { randomId } from '@linearbits/shared';
import type { CanvasMode } from './types';
import { initialBuildModeFor, resolvePanelKind } from './panelAliases';
import type { PanelConfigEntry } from './panelExtensionTypes';
import { PANEL_EXTENSION_CONFIGS } from './panelExtensions';

export type { PanelConfigEntry };

function normalizePanelId(id: string): string {
  return id.trim();
}

function safePosition(position: { x: number; y: number }): { x: number; y: number } {
  return {
    x: Number.isFinite(position.x) ? position.x : 0,
    y: Number.isFinite(position.y) ? position.y : 0,
  };
}

function panelModeRole(p: PanelConfigEntry, mode: CanvasMode): 'builtin' | 'optional' | null {
  if (!p.modes.includes(mode)) return null;
  const flag = p.modeFlags?.[mode];
  if (flag) return flag;
  if (p.builtin) return 'builtin';
  if (p.optional) return 'optional';
  return null;
}

/** Unified panel registry — single source for titles, categories, and mode visibility. */
const builtinPanels: readonly PanelConfigEntry[] = [
  {
    id: 'workbench',
    title: 'Workbench',
    category: 'Problem',
    modes: ['visualize'],
    optional: true,
  },
  {
    id: 'bigo',
    title: 'Cost (Big-O)',
    category: 'Visualize',
    modes: ['visualize'],
    optional: true,
  },
  {
    id: 'bookmarks',
    title: 'Bookmarks',
    category: 'Workspace',
    modes: ['visualize'],
    optional: true,
  },
  { id: 'editor', title: 'Input editor', category: 'Code', modes: ['visualize'], optional: true },
  // Reference = Pattern · Cheat sheet · Hints (cheatsheet/cheat/hints alias here).
  {
    id: 'pattern',
    title: 'Reference',
    category: 'Reference',
    modes: ['visualize'],
    optional: true,
  },
  {
    id: 'pattern-lesson',
    title: 'Pattern lesson',
    category: 'Problem',
    modes: ['learn'],
    sidebarOnly: true,
  },
  {
    id: 'glossary',
    title: 'Glossary',
    category: 'Reference',
    modes: ['visualize'],
    optional: true,
  },
  // Inspector = Steps · Diff · Watch (watch/replay alias here).
  { id: 'diff', title: 'Inspector', category: 'Visualize', modes: ['visualize'], optional: true },
  {
    id: 'compare',
    title: 'Dual compare',
    category: 'Visualize',
    modes: ['visualize'],
    optional: true,
  },
  {
    id: 'bruteforce-compare',
    title: 'Brute vs optimal',
    category: 'Reference',
    modes: ['visualize', 'learn'],
    optional: true,
  },
  {
    id: 'path',
    title: 'Learning path',
    category: 'Progress',
    modes: ['visualize'],
    optional: true,
  },
  {
    id: 'projects',
    title: 'Projects',
    category: 'Workspace',
    modes: ['visualize'],
    optional: true,
  },
  // Interview / visualize still seed Notes; retired from the learn mosaic.
  {
    id: 'notes',
    title: 'Notes',
    category: 'Workspace',
    modes: ['visualize'],
    optional: true,
  },
  {
    id: 'whiteboard',
    title: 'Whiteboard',
    category: 'Visualize',
    modes: ['visualize'],
    optional: true,
  },
  {
    id: 'collab-code',
    title: 'Collab Code Studio',
    category: 'Code',
    modes: ['visualize'],
    optional: true,
  },
  {
    id: 'interview-session',
    title: 'Session',
    category: 'Workspace',
    modes: ['visualize'],
    optional: true,
  },
  {
    id: 'interview-evaluation',
    title: 'Evaluation',
    category: 'Workspace',
    modes: ['visualize'],
    optional: true,
  },
  // Granular interview panels — reachable as tabs inside the Session/Evaluation
  // nodes, so they are registered (titles, routing, legacy boards) but not
  // offered in add menus. Keeps the palette free of near-duplicate nodes.
  { id: 'interview-room', title: 'Room', category: 'Workspace', modes: ['visualize'] },
  { id: 'interview-brief', title: 'Interview Brief', category: 'Workspace', modes: ['visualize'] },
  { id: 'interview-timeline', title: 'Timeline', category: 'Workspace', modes: ['visualize'] },
  { id: 'interview-scorecard', title: 'Scorecard', category: 'Workspace', modes: ['visualize'] },
  { id: 'interview-export', title: 'Export', category: 'Workspace', modes: ['visualize'] },
  { id: 'interview-recap', title: 'Session Recap', category: 'Workspace', modes: ['visualize'] },
  { id: 'interview-questions', title: 'Questions', category: 'Workspace', modes: ['visualize'] },
  { id: 'interview-notes', title: 'Private Notes', category: 'Workspace', modes: ['visualize'] },
  {
    id: 'interview-resume',
    title: 'Résumé Analysis',
    category: 'Workspace',
    modes: ['visualize'],
  },
  { id: 'interview-coverage', title: 'Coverage', category: 'Workspace', modes: ['visualize'] },
  // Interview setup cards — seeded onto the prep canvas, never in add menus.
  { id: 'prep-brief', title: 'Interview Setup', category: 'Workspace', modes: ['visualize'] },
  { id: 'prep-loop', title: 'Interview Loop', category: 'Workspace', modes: ['visualize'] },
  { id: 'prep-agenda', title: 'Plan & Questions', category: 'Workspace', modes: ['visualize'] },
  { id: 'prep-questions', title: 'Question Bank', category: 'Workspace', modes: ['visualize'] },
  { id: 'prep-defaults', title: 'Room Access', category: 'Workspace', modes: ['visualize'] },
  {
    id: 'code',
    title: 'Code Studio',
    category: 'Code',
    modes: ['learn'],
    builtin: true,
  },
  {
    id: 'build',
    title: 'Build',
    category: 'Code',
    modes: ['learn', 'visualize'],
    optional: true,
  },
  // Run consolidates execution, testcases, editor tools, and guided Type-along.
  { id: 'run', title: 'Run', category: 'Code', modes: ['learn'], optional: true },
  {
    id: 'block-sim',
    title: 'Block simulation',
    category: 'Practice',
    // Optional visualize add-on — mirrors the Echoes spotlight. Not auto-seeded
    // on the learn mosaic; learners add it from the panel tray when wanted.
    modes: ['visualize', 'learn'],
    optional: true,
  },
  // Progress = Mastery meter + Topic badges rollup (badges alias here).
  { id: 'mastery', title: 'Progress', category: 'Progress', modes: ['learn'], optional: true },
  // Body still routes for legacy boards; not addable — Mistakes mosaic retired.
  { id: 'mistakes', title: 'Mistake log', category: 'Progress', modes: ['learn'] },
  {
    id: 'reflect',
    title: 'Reflect and plan',
    category: 'Practice',
    modes: ['learn'],
    optional: true,
  },
  {
    id: 'complexity',
    title: 'Complexity quiz',
    category: 'Practice',
    modes: ['learn'],
    optional: true,
  },
  { id: 'edgecases', title: 'Edge cases', category: 'Practice', modes: ['learn'], optional: true },
  { id: 'copy', title: 'Copy', category: 'Code', modes: ['learn'], optional: true },
  { id: 'scratch', title: 'Scratchpad', category: 'Code', modes: ['learn'], optional: true },
  // Learning Studio canvas panels — the problem statement, animation board, and
  // learning surfaces seeded onto the studio's ReactFlow canvas (learn mode only,
  // so visualize stays a freeform canvas with no built-ins).
  { id: 'problem', title: 'Problem', category: 'Problem', modes: ['learn'], builtin: true },
  { id: 'viz', title: 'Animation', category: 'Problem', modes: ['learn'], builtin: true },
  // Studio quiz side-slot insight puzzle (seeded by StudioProblemCanvas, not palette).
  { id: 'jigsaw', title: 'Insight jigsaw', category: 'Problem', modes: ['learn'] },
  { id: 'design-mermaid', title: 'Solution blueprints', category: 'Problem', modes: ['learn'] },
  { id: 'static-illustration', title: 'Concept canvas', category: 'Problem', modes: ['learn'] },
  // Studio-canvas hero only (seeded explicitly by StudioProblemCanvas) — not a
  // default-seeded builtin, or legacy learn canvases would get two animation
  // surfaces (viz + design-board).
  {
    id: 'design-board',
    title: 'Design board',
    category: 'Problem',
    modes: ['learn'],
    optional: true,
  },
  { id: 'overview', title: 'Overview', category: 'Problem', modes: ['learn'], optional: true },
  // Universal multi-instance canvas assets for the collaborative workspace
  {
    id: 'problem-card',
    title: 'Problem',
    category: 'Problem',
    modes: ['visualize', 'learn'],
    optional: true,
  },
  {
    id: 'scene-card',
    title: 'Memory Room Scene',
    category: 'Visualize',
    modes: ['visualize', 'learn'],
    optional: true,
  },
  {
    id: 'animation-card',
    title: 'Algorithm Animation',
    category: 'Visualize',
    modes: ['visualize', 'learn'],
    optional: true,
  },
  {
    id: 'article-card',
    title: 'Concept Guide',
    category: 'Reference',
    modes: ['visualize', 'learn'],
    optional: true,
  },
];

const builtinPanelIds = new Set(builtinPanels.map((panel) => normalizePanelId(panel.id)));
for (const panel of PANEL_EXTENSION_CONFIGS) {
  if (builtinPanelIds.has(normalizePanelId(panel.id))) {
    throw new Error(`Extension panel "${panel.id}" conflicts with a built-in panel`);
  }
}

export const panelsConfig: readonly PanelConfigEntry[] = [
  ...builtinPanels,
  ...PANEL_EXTENSION_CONFIGS,
];

function buildPanelConfigById(): ReadonlyMap<string, PanelConfigEntry> {
  const entries: [string, PanelConfigEntry][] = [];
  const seen = new Set<string>();
  for (const p of panelsConfig) {
    const id = normalizePanelId(p.id);
    if (!id) continue;
    if (seen.has(id)) {
      if (import.meta.env.DEV) {
        console.warn(`[panelRegistry] Duplicate panel id "${p.id}" kept only first occurrence`);
      }
      continue;
    }
    seen.add(id);
    entries.push([id, p]);
  }
  return new Map(entries);
}

const byId = buildPanelConfigById();

const panelConfigs = Array.from(byId.values());

export function getPanelConfig(id: string): PanelConfigEntry | undefined {
  const normalized = normalizePanelId(id);
  return byId.get(normalized) ?? byId.get(resolvePanelKind(normalized));
}

export function panelTitle(id: string, fallback?: string): string {
  const panelId = resolvePanelKind(normalizePanelId(id)) || normalizePanelId(id);
  return byId.get(panelId)?.title ?? fallback ?? panelId;
}

export function modeBuiltins(mode: CanvasMode): string[] {
  return panelConfigs.filter((p) => panelModeRole(p, mode) === 'builtin').map((p) => p.id);
}

export function modeOptional(mode: CanvasMode): string[] {
  return panelConfigs.filter((p) => panelModeRole(p, mode) === 'optional').map((p) => p.id);
}

export const SIDEBAR_ONLY_PANELS = new Set(
  panelConfigs.filter((p) => p.sidebarOnly).map((p) => p.id),
);

/** Factory for dynamically spawned panels (drag-from-sidebar). */
export function createPanelByType(kind: string, position: { x: number; y: number }) {
  const rawKind = normalizePanelId(kind) || 'panel';
  const panelKind = resolvePanelKind(rawKind) || rawKind;
  const buildMode = initialBuildModeFor(rawKind);
  return {
    id: `${panelKind}-${randomId().slice(0, 8)}-${Date.now().toString(36)}`,
    type: 'panel' as const,
    position: safePosition(position),
    data: {
      kind: panelKind,
      title: panelTitle(panelKind),
      runState: 'paused' as const,
      ...(buildMode ? { initialBuildMode: buildMode } : {}),
    },
  };
}

export type { PanelRunState } from '@/lib/canvas/panelFlowTypes';
