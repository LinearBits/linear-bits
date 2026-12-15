import { resolvePanelKind } from '@/core/panelAliases';

const STAGE_TITLES: Record<string, string> = {
  problem: 'Brief',
  overview: 'Problem',
  viz: 'Trace workspace',
  'design-board': 'Design board',
  'design-mermaid': 'Solution blueprints',
  'static-illustration': 'Concept canvas',
  reflect: 'Session reflection',
  recall: 'Recall',
  typing: 'Type-along',
  build: 'Build',
  run: 'Run',
  practice: 'Practice',
  reassemble: 'Assemble',
  assemble: 'Assemble',
  notes: 'Notes',
  mistakes: 'Mistakes',
  badges: 'Badges',
  mastery: 'Progress',
  pattern: 'Reference',
  diff: 'Inspector',
};

/** Panel title for a studio mosaic kind. */
export function studioStageTitle(kind: string): string {
  // Prefer an explicit entry for the raw kind, else the consolidated canonical
  // title (badges→Progress still keeps Badges above).
  const resolved = resolvePanelKind(kind) || kind;
  return STAGE_TITLES[kind] ?? STAGE_TITLES[resolved] ?? kind;
}
