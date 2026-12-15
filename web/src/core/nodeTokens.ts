import { getMeasuredHeight } from './measuredCache';
import {
  NODE_W,
  NODE_MIN_W,
  NODE_MAX_W,
  NODE_UI_SCALE,
  clampNodeWidth,
} from '@linearbits/design/nodeScale';
import { PANEL_EXTENSION_SIZES, PANEL_EXTENSION_TIERS } from '@/core/panelExtensions';

export type NodeTier = 'narrow' | 'standard' | 'wide' | 'board';

export type PanelSize = { w: number; estH: number; cap?: number };

// Node-scale constants are defined in @/design/nodeScale (a pure leaf);
// re-exported here for this module's many consumers.
export { NODE_W, NODE_MIN_W, NODE_MAX_W, NODE_UI_SCALE };

function normalizeKind(kind: string): string {
  return kind.trim();
}

function finiteNumber(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeWidth(value: number | undefined, fallback = DEFAULT_SIZE.w): number {
  return Math.max(NODE_MIN_W, Math.round(finiteNumber(value, fallback)));
}

function normalizeSize(size: PanelSize): PanelSize {
  const w = normalizeWidth(size.w);
  const estH = Math.max(1, Math.round(finiteNumber(size.estH, DEFAULT_SIZE.estH)));
  const cap = size.cap == null ? undefined : clampNodeWidth(size.cap);
  return cap !== undefined ? { w, estH, cap } : { w, estH };
}

function scaleEstH(base: number): number {
  return Math.round(base * NODE_UI_SCALE);
}

/**
 * Per-panel sizing. `w` is the initial layout width; `cap` is the max body width;
 * `estH` is the initial dagre height before ResizeObserver measures.
 */
const SIZE: Record<string, PanelSize> = {
  workbench: { w: 1400, estH: scaleEstH(800) },
  problem: { w: NODE_W, estH: scaleEstH(380), cap: NODE_MAX_W },
  viz: { w: NODE_W, estH: 550 },
  replay: { w: NODE_W, estH: 450, cap: NODE_W },
  inspector: { w: NODE_W, estH: 525, cap: 450 },
  metrics: { w: NODE_W, estH: 300, cap: NODE_W },
  bigo: { w: NODE_W, estH: 325, cap: NODE_W },
  mastery: { w: NODE_W, estH: 275, cap: NODE_W },
  mistakes: { w: NODE_W, estH: 350, cap: NODE_W },
  reflect: { w: NODE_W, estH: 460, cap: NODE_W },
  badges: { w: NODE_W, estH: 350, cap: NODE_W },
  bookmarks: { w: NODE_W, estH: 325, cap: NODE_W },
  editor: { w: NODE_W, estH: 325, cap: 450 },
  pattern: { w: NODE_W, estH: 450, cap: NODE_W },
  glossary: { w: NODE_W, estH: 400, cap: NODE_W },
  diff: { w: NODE_W, estH: 325, cap: NODE_W },
  compare: { w: 1000, estH: 560 },
  'bruteforce-compare': { w: 1000, estH: 560 },
  watch: { w: NODE_W, estH: 350, cap: NODE_W },
  hints: { w: NODE_W, estH: 325, cap: NODE_W },
  path: { w: NODE_W, estH: 400, cap: NODE_W },
  cheatsheet: { w: NODE_W, estH: 350, cap: NODE_W },
  projects: { w: NODE_W, estH: 325, cap: NODE_W },
  notes: { w: NODE_W, estH: 325, cap: NODE_W },
  'block-sim': { w: NODE_W, estH: 240, cap: NODE_W },
  complexity: { w: NODE_W, estH: 325, cap: NODE_W },
  edgecases: { w: NODE_W, estH: 325, cap: NODE_W },
  copy: { w: 375, estH: 525, cap: 600 },
  'pattern-lesson': { w: NODE_W, estH: 560 },
  cases: { w: 1150, estH: 900 },
  code: { w: 1300, estH: 725 },
  reassemble: { w: 1300, estH: 600 },
  recall: { w: 1300, estH: 725 },
  typing: { w: 1300, estH: 725 },
  build: { w: 1300, estH: 760 },
  run: { w: 1300, estH: 760 },
  practice: { w: 1300, estH: 760 },
  scratch: { w: 1300, estH: 650 },
  whiteboard: { w: 900, estH: 620 },
  'collab-code': { w: 720, estH: 480 },
  'interview-session': { w: 360, estH: 420 },
  'interview-evaluation': { w: 360, estH: 440 },
  'interview-room': { w: 360, estH: 280 },
  'interview-timeline': { w: 360, estH: 320 },
  'interview-scorecard': { w: 360, estH: 380 },
  'interview-export': { w: 360, estH: 240 },
  'interview-recap': { w: 360, estH: 280 },
  'interview-questions': { w: 360, estH: 360 },
  'interview-notes': { w: 360, estH: 300 },
  'interview-brief': { w: 360, estH: 320 },
  'interview-resume': { w: 360, estH: 420 },
  'interview-coverage': { w: 360, estH: 360 },
  'prep-brief': { w: 360, estH: 320 },
  'prep-loop': { w: 360, estH: 340 },
  'prep-agenda': { w: 360, estH: 340 },
  'prep-questions': { w: 360, estH: 360 },
  'prep-defaults': { w: 360, estH: 300 },
  quiz: { w: NODE_W, estH: 250, cap: 475 },
  simulate: { w: 600, estH: 600, cap: 700 },
  overview: { w: 1280, estH: 640 },
  assemble: { w: 760, estH: 460 },
  jigsaw: { w: 900, estH: 640 },
  'design-mermaid': { w: 900, estH: 560 },
  'static-illustration': { w: 900, estH: 560 },
  'design-board': { w: 960, estH: 600 },
  'problem-card': { w: 600, estH: 520, cap: 800 },
  'scene-card': { w: 640, estH: 500, cap: 900 },
  'animation-card': { w: 640, estH: 520, cap: 900 },
  'article-card': { w: 640, estH: 520, cap: 900 },
  ...PANEL_EXTENSION_SIZES,
};

const DEFAULT_SIZE: PanelSize = { w: NODE_W, estH: 350, cap: NODE_W };

const KIND_TIER: Record<string, NodeTier> = {
  workbench: 'wide',
  problem: 'narrow',
  'problem-card': 'wide',
  'scene-card': 'board',
  'animation-card': 'board',
  'article-card': 'board',
  viz: 'board',
  replay: 'standard',
  inspector: 'wide',
  metrics: 'standard',
  bigo: 'standard',
  mastery: 'narrow',
  mistakes: 'standard',
  reflect: 'standard',
  badges: 'standard',
  bookmarks: 'standard',
  editor: 'wide',
  pattern: 'wide',
  glossary: 'standard',
  diff: 'standard',
  compare: 'board',
  'bruteforce-compare': 'board',
  watch: 'standard',
  hints: 'standard',
  path: 'standard',
  cheatsheet: 'standard',
  projects: 'standard',
  notes: 'standard',
  'block-sim': 'narrow',
  complexity: 'standard',
  edgecases: 'standard',
  copy: 'wide',
  cases: 'board',
  'pattern-lesson': 'board',
  code: 'board',
  reassemble: 'board',
  recall: 'board',
  typing: 'board',
  build: 'board',
  run: 'board',
  practice: 'board',
  scratch: 'board',
  whiteboard: 'board',
  'collab-code': 'board',
  'interview-session': 'narrow',
  'interview-evaluation': 'narrow',
  'interview-room': 'narrow',
  'interview-timeline': 'narrow',
  'interview-scorecard': 'narrow',
  'interview-export': 'narrow',
  'interview-recap': 'narrow',
  'interview-questions': 'narrow',
  'interview-notes': 'narrow',
  'interview-brief': 'narrow',
  'interview-resume': 'narrow',
  'interview-coverage': 'narrow',
  'prep-brief': 'narrow',
  'prep-loop': 'narrow',
  'prep-agenda': 'narrow',
  'prep-questions': 'narrow',
  'prep-defaults': 'narrow',
  quiz: 'standard',
  simulate: 'board',
  overview: 'board',
  assemble: 'board',
  jigsaw: 'board',
  'design-mermaid': 'board',
  'static-illustration': 'board',
  'design-board': 'board',
  ...PANEL_EXTENSION_TIERS,
};

/** Dagre / align fallback before ResizeObserver sets the real height. */
export function layoutEstimate(kind: string): PanelSize {
  return normalizeSize(SIZE[normalizeKind(kind)] ?? DEFAULT_SIZE);
}

/** Max body width for a kind; undefined = uncapped. */
export function layoutCap(kind: string): number | undefined {
  return layoutEstimate(kind).cap;
}

/** Max node width cap for problem; undefined = no cap. */
export function layoutFixedWidth(kind: string): number | undefined {
  if (normalizeKind(kind) === 'problem') return NODE_MAX_W;
  return undefined;
}

/** Logical sizing tier for a panel kind. */
export function nodeTier(kind: string): NodeTier {
  return KIND_TIER[normalizeKind(kind)] ?? 'standard';
}

/** Measured height when available, else estimate — for align / dagre helpers. */
export function layoutHeight(kind: string, id?: string, measured?: number): number {
  if (Number.isFinite(measured)) return Math.max(1, Math.round(measured!));
  if (id) {
    const cached = getMeasuredHeight(id);
    if (Number.isFinite(cached)) return Math.max(1, Math.round(cached!));
  }
  return layoutEstimate(kind).estH;
}

/** Internal size lookup by panel id/kind key. */
export function sizeOf(id: string): PanelSize {
  return layoutEstimate(id);
}

/** True when a kind has an explicit SIZE entry (not the generic fallback). */
export function hasExplicitNodeSize(kind: string): boolean {
  return normalizeKind(kind) in SIZE;
}

/** True when a kind has an explicit KIND_TIER entry (not the 'standard' fallback). */
export function hasExplicitNodeTier(kind: string): boolean {
  return normalizeKind(kind) in KIND_TIER;
}
