/** Interview / prep panel kind ids — no component imports (safe for the learn chunk). */
export const INTERVIEW_PANEL_KINDS = new Set([
  'interview-session',
  'interview-evaluation',
  'interview-room',
  'interview-brief',
  'interview-timeline',
  'interview-scorecard',
  'interview-export',
  'interview-recap',
  'interview-questions',
  'interview-notes',
  'interview-resume',
  'interview-coverage',
  'prep-brief',
  'prep-loop',
  'prep-agenda',
  'prep-questions',
  'prep-defaults',
]);

/** Channel kinds that render the multi-tab interview console node. */
export const INTERVIEW_TABBED_CHANNEL_KINDS = new Set([
  'interview-session',
  'interview-evaluation',
]);

export function isInterviewPanelKind(kind: string): boolean {
  return INTERVIEW_PANEL_KINDS.has(kind);
}
