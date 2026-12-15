/**
 * Copy for the placement diagnostic, kept in one file so the claims it makes are
 * auditable together.
 *
 * The binding constraint: one question per track cannot support a statement
 * about mastery. Everything below is hedged to what nine multiple-choice
 * questions can actually tell you — a starting point, not a score.
 */
import type { DiagnosticLevel } from './diagnosticEngine';

export const DIAGNOSTIC_TITLE = 'Where should you start?';

export const DIAGNOSTIC_INVITE =
  'Six quick questions (nine if the first six go well) across arrays, hashing, windows, binary search, stacks and trees. No code to write, about two minutes, and it picks a first problem for you. Skip it and nothing changes.';

export const DIAGNOSTIC_CAVEAT =
  'One question per area, so treat this as a signpost rather than an assessment — it is enough to pick a starting point, not enough to judge what you know.';

export const LEVEL_BLURB: Record<DiagnosticLevel, string> = {
  foundation: 'Building the basics',
  core: 'Comfortable with the core patterns',
  advanced: 'Ready for the harder tracks',
};
