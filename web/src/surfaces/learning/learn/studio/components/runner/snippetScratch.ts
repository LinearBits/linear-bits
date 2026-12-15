/**
 * "Edit & Run" lands in Scratch: this builds the request that opens (or focuses)
 * the one scratch a snippet owns.
 */

import type { LessonCodeRun } from '@/content/lessons/types';
import {
  snippetScratchKey,
  type EnsureSnippetScratchOptions,
  type ScratchLessonBinding,
} from '@/store/persistence/multiScratchStore';

export interface SnippetScratchInput {
  code: string;
  lang: string;
  /** Persistence + certification key (`lesson-<lesson>-<block>`, `aside-…`, …). */
  itemId: string;
  /** A real catalog item, or null when the snippet has none. */
  gateItemId: string | null;
  gateItemTitle?: string | undefined;
  run: LessonCodeRun;
  /** The snippet sits on a problem with a Run page: bind the scratch to that problem. */
  onProblem: boolean;
}

/** `lesson-<lesson id>-<block id>` → the lesson binding, when the gate item is that lesson. */
function lessonBindingFor(
  itemId: string,
  gateItemId: string | null,
  lessonTitle?: string,
): ScratchLessonBinding | undefined {
  if (!gateItemId) return undefined;
  const prefix = `lesson-${gateItemId}-`;
  if (!itemId.startsWith(prefix)) return undefined;
  const blockId = itemId.slice(prefix.length);
  return {
    lessonId: gateItemId,
    ...(lessonTitle ? { lessonTitle } : {}),
    ...(blockId ? { blockId } : {}),
  };
}

export function snippetScratchRequest(input: SnippetScratchInput): EnsureSnippetScratchOptions {
  const key = snippetScratchKey(input.itemId, input.lang);
  const lesson = lessonBindingFor(input.itemId, input.gateItemId, input.gateItemTitle);
  const problemId = !lesson && input.onProblem && input.gateItemId ? input.gateItemId : undefined;
  const titleBase =
    lesson?.lessonTitle ?? (problemId ? input.gateItemTitle : undefined) ?? 'Snippet';
  return {
    snippet: {
      key,
      itemId: input.itemId,
      lang: input.lang,
      source: input.code,
      ...(input.run.stdin !== undefined ? { stdin: input.run.stdin } : {}),
      ...(input.run.expectedStdout !== undefined
        ? { expectedStdout: input.run.expectedStdout }
        : {}),
      ...(input.run.challenge ? { challenge: input.run.challenge } : {}),
      ...(input.gateItemId ? { gateItemId: input.gateItemId } : {}),
    },
    title: `${titleBase} · ${lesson?.blockId ?? input.lang}`,
    seedDraft: input.code,
    ...(lesson ? { lesson } : {}),
    ...(problemId ? { problemId } : {}),
    ...(problemId && input.gateItemTitle ? { problemTitle: input.gateItemTitle } : {}),
  };
}
