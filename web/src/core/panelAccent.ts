import { hasOwn } from '@/lib/runtime/hasOwn';
import { resolvePanelKind } from './panelAliases';
import { PANEL_EXTENSION_ACCENTS } from './panelExtensions';

const KIND_ACCENT: Record<string, string> = {
  workbench: 'var(--edge-active)',
  problem: 'var(--edge-active)',
  viz: 'var(--team1-stroke)',
  jigsaw: 'var(--accent)',
  'design-mermaid': 'var(--team1-stroke)',
  'static-illustration': 'var(--accent)',
  'design-board': 'var(--accent)',
  inspector: 'var(--ring)',
  metrics: 'var(--text-3)',
  bigo: 'var(--edge-active)',
  bookmarks: 'var(--accent)',
  editor: 'var(--team1-stroke)',
  copy: 'var(--good)',
  scratch: 'var(--team2-stroke)',
  cases: 'var(--good)',
  code: 'var(--team2-stroke)',
  build: 'var(--team2-stroke)',
  run: 'var(--edge-active)',
  practice: 'var(--team2-stroke)',
  quiz: 'var(--accent)',
  simulate: 'var(--team1-stroke)',
  mastery: 'var(--good)',
  mistakes: 'var(--edge)',
  reflect: 'var(--good)',
  pattern: 'var(--team1-stroke)',
  'pattern-lesson': 'var(--team1-stroke)',
  glossary: 'var(--accent)',
  diff: 'var(--edge-active)',
  compare: 'var(--team1-stroke)',
  'bruteforce-compare': 'var(--warn)',
  path: 'var(--team1-stroke)',
  projects: 'var(--accent)',
  notes: 'var(--edge)',
  'block-sim': 'var(--accent)',
  whiteboard: 'var(--team1-stroke)',
  'collab-code': 'var(--team2-stroke)',
  'problem-card': 'var(--edge-active)',
  'scene-card': 'var(--accent)',
  'animation-card': 'var(--team1-stroke)',
  'article-card': 'var(--accent)',
  'interview-session': 'var(--accent)',
  'interview-evaluation': 'var(--good)',
  'interview-room': 'var(--accent)',
  'interview-brief': 'var(--accent)',
  'interview-resume': 'var(--team2-stroke)',
  'interview-questions': 'var(--warn)',
  'interview-notes': 'var(--warn)',
  'interview-timeline': 'var(--team2-stroke)',
  'interview-scorecard': 'var(--good)',
  'interview-coverage': 'var(--good)',
  'interview-export': 'var(--edge-active)',
  'interview-recap': 'var(--ring)',
  complexity: 'var(--accent)',
  edgecases: 'var(--edge-active)',
  overview: 'var(--edge-active)',
  // Prep setup cards — keep in lockstep with CONSOLE_CHANNELS colors.
  'prep-brief': 'var(--accent)',
  'prep-loop': 'var(--ring)',
  'prep-agenda': 'oklch(0.65 0.14 300)',
  'prep-questions': 'var(--good)',
  'prep-defaults': 'var(--warn)',
  ...PANEL_EXTENSION_ACCENTS,
};

// Kinds come from saved boards and `?tab=`; an own-key check keeps `constructor`
// or `toString` from resolving to a prototype member.
function ownAccent(kind: string): string | undefined {
  return hasOwn(KIND_ACCENT, kind) ? KIND_ACCENT[kind] : undefined;
}

export function panelAccent(kind: string): string {
  return ownAccent(kind) ?? ownAccent(resolvePanelKind(kind)) ?? 'var(--accent)';
}

/** True when a kind has an explicit accent (not the generic fallback). */
export function hasExplicitAccent(kind: string): boolean {
  return ownAccent(kind) !== undefined || ownAccent(resolvePanelKind(kind)) !== undefined;
}
