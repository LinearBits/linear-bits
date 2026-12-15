/** Optional notebook dressing. Published dialogue arrives with the access-checked lesson body. */

import type {
  NotebookComicPanel,
  NotebookLessonContent,
  NotebookTone,
} from '@/content/lessons/notebookLessonTypes';
import { isRecord } from '@/lib/utils/isRecord';

export type {
  NotebookAnatomyLine,
  NotebookComicPanel,
  NotebookLessonContent,
  NotebookQuizQuestion,
  NotebookTone,
} from '@/content/lessons/notebookLessonTypes';

export const NOTEBOOK_LESSON_CONTENT: Record<string, NotebookLessonContent> = {};

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isTone(value: unknown): value is NotebookTone {
  return (
    value === 'pink' ||
    value === 'blue' ||
    value === 'orange' ||
    value === 'green' ||
    value === 'purple'
  );
}

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every(isText);
}

/** Access-checked notebook figures and quiz delivered with a published lesson. */
export function notebookContentFromLessonBody(body: unknown): NotebookLessonContent | undefined {
  if (!isRecord(body) || !isRecord(body.notebookContent)) return undefined;
  const raw = body.notebookContent;
  const content: NotebookLessonContent = {};

  if (
    isRecord(raw.definition) &&
    isText(raw.definition.keyword) &&
    isTextList(raw.definition.examples)
  ) {
    content.definition = {
      keyword: raw.definition.keyword,
      examples: raw.definition.examples,
    };
  }

  if (
    isRecord(raw.anatomy) &&
    isText(raw.anatomy.title) &&
    isText(raw.anatomy.caption) &&
    Array.isArray(raw.anatomy.lines) &&
    raw.anatomy.lines.length > 0 &&
    raw.anatomy.lines.every(
      (line: unknown) =>
        isRecord(line) &&
        isText(line.code) &&
        (line.note === undefined || typeof line.note === 'string') &&
        (line.tone === undefined || isTone(line.tone)),
    )
  ) {
    content.anatomy = raw.anatomy as NonNullable<NotebookLessonContent['anatomy']>;
  }

  if (
    isRecord(raw.nestedCircles) &&
    isText(raw.nestedCircles.title) &&
    isText(raw.nestedCircles.outer) &&
    isTextList(raw.nestedCircles.chain) &&
    isText(raw.nestedCircles.aside) &&
    isText(raw.nestedCircles.caption)
  ) {
    content.nestedCircles = raw.nestedCircles as NonNullable<
      NotebookLessonContent['nestedCircles']
    >;
  }

  if (
    isRecord(raw.verbFlow) &&
    isText(raw.verbFlow.title) &&
    isText(raw.verbFlow.format) &&
    isText(raw.verbFlow.output) &&
    isText(raw.verbFlow.caption) &&
    Array.isArray(raw.verbFlow.verbs) &&
    raw.verbFlow.verbs.length > 0 &&
    raw.verbFlow.verbs.every(
      (verb: unknown) =>
        isRecord(verb) &&
        isText(verb.verb) &&
        isText(verb.value) &&
        isText(verb.render) &&
        isTone(verb.tone),
    )
  ) {
    content.verbFlow = raw.verbFlow as NonNullable<NotebookLessonContent['verbFlow']>;
  }

  if (
    isRecord(raw.quiz) &&
    Array.isArray(raw.quiz.questions) &&
    raw.quiz.questions.length > 0 &&
    raw.quiz.questions.every(
      (question: unknown) =>
        isRecord(question) &&
        isText(question.prompt) &&
        isTextList(question.choices) &&
        question.choices.length >= 2 &&
        Number.isInteger(question.answerIndex) &&
        (question.answerIndex as number) >= 0 &&
        (question.answerIndex as number) < question.choices.length &&
        typeof question.explanation === 'string',
    )
  ) {
    content.quiz = raw.quiz as NonNullable<NotebookLessonContent['quiz']>;
  }

  return Object.keys(content).length > 0 ? content : undefined;
}

export function notebookComicFromLessonBody(
  body: unknown,
): NotebookLessonContent['comic'] | undefined {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined;
  const raw = (body as Record<string, unknown>).notebookComic;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const comic = raw as Record<string, unknown>;
  if (typeof comic.title !== 'string' || !comic.title.trim()) return undefined;
  if (!Array.isArray(comic.panels) || comic.panels.length !== 2) return undefined;
  const panels: NotebookComicPanel[] = [];
  for (const [index, rawPanel] of comic.panels.entries()) {
    if (!rawPanel || typeof rawPanel !== 'object' || Array.isArray(rawPanel)) return undefined;
    const panel = rawPanel as Record<string, unknown>;
    const speaker = index === 0 ? 'a' : 'b';
    if (panel.speaker !== speaker) return undefined;
    if (panel.mood !== 'happy' && panel.mood !== 'smug' && panel.mood !== 'worried') {
      return undefined;
    }
    if (
      typeof panel.code !== 'string' ||
      !panel.code.trim() ||
      typeof panel.output !== 'string' ||
      !panel.output.trim() ||
      typeof panel.bubble !== 'string' ||
      !panel.bubble.trim()
    ) {
      return undefined;
    }
    panels.push({
      speaker,
      mood: panel.mood,
      code: panel.code,
      output: panel.output,
      bubble: panel.bubble,
    });
  }
  return { title: comic.title.trim(), panels };
}
