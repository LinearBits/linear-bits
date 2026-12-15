/**
 * Studio density tokens — Supabase-inspired compact chrome for interview console nodes.
 */
/** Tailwind class fragments shared by studio chrome. */
export const studioChrome = {
  metaLabel:
    'studio-meta-label font-mono text-[length:var(--fs-tight)] font-medium uppercase tracking-wider text-ink3',
  badge:
    'studio-badge inline-flex items-center rounded-full border px-1.5 py-px text-[length:var(--fs-2xs)] font-medium uppercase tracking-[0.06em] leading-none',
  statusChip:
    'studio-status-chip inline-flex h-5 items-center overflow-hidden rounded-md border border-border text-[length:var(--fs-tight)] font-mono',
  statusChipLabel: 'studio-status-chip__label bg-muted px-1.5 py-0.5 text-muted-foreground',
  // No text colour here — every chip tone supplies its own. twMerge can only drop a
  // conflicting `text-ink` when the tone is also a Tailwind colour utility, and the
  // accent tone paints via the plain `.studio-accent-ink` class, which it cannot see.
  statusChipValue: 'studio-status-chip__value px-1.5 py-0.5 tabular-nums',
  empty:
    'studio-empty flex flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border bg-muted/40 px-3 py-2 text-center',
  sectionTrigger:
    'studio-section__trigger flex h-6 w-full items-center gap-1 font-mono text-[length:var(--fs-tight)] font-medium uppercase tracking-widest text-muted-foreground/80 transition-colors hover:text-ink2',
  ctrlTiny:
    'studio-ctrl-tiny inline-flex h-[22px] items-center justify-center gap-1 rounded-md px-2 text-[length:var(--fs-tight)] font-medium',
  /**
   * One label voice for the studio. Sibling panels shipped four treatments of
   * the same two roles — uppercase at 0.12em, semibold sentence case, medium
   * sentence case, and plain — so adjacent cards read as different products.
   *
   * `sectionLabel` heads a group of rows; `fieldLabel` sits above one control.
   * Tracking matches `nodeText.label` in design/typography.ts (0.05em) so the
   * console and the canvas nodes agree. Appended, never replacing `metaLabel` /
   * `badge` / `sectionTrigger` — those are shared with /learn and /plans.
   */
  sectionLabel:
    'studio-section-label flex items-center gap-1.5 text-[length:var(--fs-tight)] font-semibold uppercase tracking-[0.05em] text-ink3',
  fieldLabel: 'studio-field-label block text-[length:var(--fs-xs)] font-medium text-ink3',
} as const;

/** Channel → mono meta label for interview console + learn studio headers. */
export const STUDIO_CHANNEL_META: Record<string, string> = {
  whiteboard: 'Board',
  'collab-code': 'Code',
  notes: 'Notes',
  workbench: 'Prompt',
  problem: 'Problem',
  viz: 'Board',
  'design-board': 'Board',
  quiz: 'Quiz',
  recall: 'Recall',
  typing: 'Type-along',
  build: 'Build',
  run: 'Run',
  practice: 'Practice',
  reflect: 'Reflect',
  assemble: 'Assemble',
  reassemble: 'Assemble',
  code: 'Source',
  source: 'Source',
  hints: 'Hints',
  pattern: 'Pattern',
  transport: 'Transport',
  mastery: 'Mastery',
  glossary: 'Glossary',
  cheatsheet: 'Cheat',
  'interview-session': 'Session',
  'interview-evaluation': 'Review',
  'interview-room': 'Room',
  'interview-brief': 'Brief',
  'interview-resume': 'Résumé',
  'interview-timeline': 'Timeline',
  'interview-scorecard': 'Score',
  'interview-coverage': 'Coverage',
  'interview-export': 'Export',
  'interview-recap': 'Recap',
  'interview-questions': 'Questions',
  'interview-notes': 'Notes',
  tokenizers: 'Tokenizer',
  algorithms: 'Algorithms',
  'project-card': 'Project',
  'algorithm-card': 'Algorithm',
  input: 'Input',
  processor: 'Process',
  tokens: 'Tokens',
  heap: 'Heap',
  path: 'Path',
  dynamic: 'Dynamic',
  dashboard: 'Hub',
  gallery: 'Library',
  plans: 'Practice',
};
