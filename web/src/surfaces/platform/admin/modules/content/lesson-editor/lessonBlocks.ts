/**
 * Local mirror of the learning app's LessonBlock union
 * (web/src/content/lessons/types.ts). The admin app cannot import from
 * linear-learn, so the shape is duplicated here. It is kept honest by the adapter
 * round-trip tests. Storage is unchanged: `items.lesson_body` = { blocks: LessonBlock[] }.
 */

export type CalloutTone = 'note' | 'remember' | 'warn';

export type LessonStep = { title?: string; caption: string };

export type ProblemOption = { id: string; title: string };

type LessonImage = {
  kind: 'image';
  src: string;
  alt?: string;
  caption?: string;
  withBorder?: boolean;
  withBackground?: boolean;
  stretched?: boolean;
  width?: number;
  height?: number;
};

type LessonTable = {
  kind: 'table';
  withHeadings?: boolean;
  rows: string[][];
};

type LessonMedia = {
  kind: 'media';
  mediaType: 'video' | 'audio';
  src: string;
  caption?: string;
};

type LessonEmbed = {
  kind: 'embed';
  provider: string;
  source: string;
  embedUrl: string;
  caption?: string;
  width?: number;
  height?: number;
};

/** Sanitized HTML fragment — never raw scripts/event handlers. */
type LessonHtml = {
  kind: 'html';
  html: string;
};

/**
 * Runnable-challenge metadata authored outside this console (linear-learn's
 * LessonCodeRun). The editor never renders it — it is carried through save
 * untouched so a title-only edit cannot delete a lesson's practice.
 */
export type LessonCodeRun = {
  stdin?: string;
  expectedStdout?: string;
  challenge?: string;
};

type LessonCode = {
  kind: 'code';
  /** Stable id referenced by the runner; opaque here. */
  id?: string;
  lang: string;
  code: string;
  caption?: string;
  run?: LessonCodeRun;
};

export type LessonBlock =
  | { kind: 'heading'; level: 2 | 3; text: string }
  | { kind: 'prose'; text: string }
  | { kind: 'callout'; tone: CalloutTone; title?: string; text: string }
  | LessonCode
  | { kind: 'list'; ordered?: boolean; items: string[] }
  | { kind: 'steps'; steps: LessonStep[] }
  | { kind: 'keyPoints'; points: string[] }
  | { kind: 'problemRef'; itemId: string; note?: string }
  | { kind: 'divider' }
  | LessonImage
  | LessonMedia
  | LessonTable
  | LessonEmbed
  | LessonHtml;

export const LESSON_BLOCK_KINDS = [
  'heading',
  'prose',
  'callout',
  'code',
  'list',
  'steps',
  'keyPoints',
  'problemRef',
  'divider',
  'image',
  'media',
  'table',
  'embed',
  'html',
] as const;

export const CALLOUT_TONES: readonly CalloutTone[] = ['note', 'remember', 'warn'];

export const CALLOUT_TONE_LABEL: Record<CalloutTone, string> = {
  note: 'Note',
  remember: 'Remember',
  warn: 'Warning',
};

export function isCalloutTone(value: unknown): value is CalloutTone {
  return value === 'note' || value === 'remember' || value === 'warn';
}
