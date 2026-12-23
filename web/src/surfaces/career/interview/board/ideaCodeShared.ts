import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  DEFAULT_PROGRAMMING_LANGUAGE,
  PROGRAMMING_LANGUAGES,
  type ProgrammingLanguage,
} from '@/lib/programmingLanguage';
import { referenceProblemOf, referenceReadable } from './ideaReferenceAccess';
import { cachedReferenceCode, type ReferenceCode } from './ideaReferenceCode';
import { candidatePolicy } from './ideaBoardViewer';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeEnv } from './ideaNodeTypes';
import { DEFAULT_CODE_LANGUAGE, type CodeToken } from './ideaCodeCardHelpers';

const RUN_REQUESTS_TOKEN = createRuntimeToken<Map<string, () => void>>('career/code-run-requests');
const PENDING_FOCUS_TOKEN = createRuntimeToken<Map<string, FocusTarget>>(
  'career/code-pending-focus',
);
const REFERENCE_SELECTION_TOKEN = createRuntimeToken<Map<string, ProgrammingLanguage>>(
  'career/code-reference-selection',
);

export const runRequestsOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(RUN_REQUESTS_TOKEN, () => new Map());
export const pendingFocusOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(PENDING_FOCUS_TOKEN, () => new Map());
export const referenceSelectionOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(REFERENCE_SELECTION_TOKEN, () => new Map());

/**
 * A guest reads but cannot edit this code: the interviewer locked the card, or
 * turned off candidate code edits for the room.
 */
export function lockedFor(note: IdeaNote, env: IdeaNodeEnv): boolean {
  if (env.role?.() !== 'guest') return false;
  return note.meta.locked === true || !candidatePolicy(env).codeEditable;
}

/** Zoomed out the body is a sliver (or hidden): a few plain rows are enough. */
export const FAR_LINES = 12;

export type FocusTarget = 'code' | 'lang' | 'time';

export function tokenSignature(tokens: CodeToken[]): string {
  let sig = '';
  for (const token of tokens) sig += `${token.t}\u0001${token.v}\u0002`;
  return sig;
}

/**
 * Reference solutions: the verdicts live in `ideaReferenceAccess` (mounted gates
 * and the board's probe write them), so actions, copy and the summary hide the
 * code too, on screen or not.
 */
/** What a hidden reference solution reads as (ideaNodeLoader's REFERENCE_SOLUTION_LINE). */
export const REFERENCE_SOLUTION_LINE = 'Reference solution';

export function referenceHidden(
  note: Pick<IdeaNote, 'id' | 'meta'>,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return note.meta.reference === true && !referenceReadable(note, runtime);
}

export function isProgrammingLanguage(value: unknown): value is ProgrammingLanguage {
  return typeof value === 'string' && (PROGRAMMING_LANGUAGES as readonly string[]).includes(value);
}

function selectedReferenceLanguage(
  note: IdeaNote,
  runtime: AppRuntime = currentAppRuntime(),
): ProgrammingLanguage {
  const stored = note.meta.referenceLanguage;
  return (
    referenceSelectionOf(runtime)?.get(note.id) ??
    (isProgrammingLanguage(stored) ? stored : DEFAULT_PROGRAMMING_LANGUAGE)
  );
}

export function withReferenceCode(
  note: IdeaNote,
  code: ReferenceCode | null | undefined,
): IdeaNote {
  return { ...note, body: code?.text ?? '', language: code?.lang ?? DEFAULT_CODE_LANGUAGE };
}

/** A reference card as this viewer reads it (no code while hidden or not loaded). */
export function referenceView(note: IdeaNote, runtime: AppRuntime = currentAppRuntime()): IdeaNote {
  return withReferenceCode(
    note,
    referenceHidden(note, runtime)
      ? null
      : cachedReferenceCode(
          referenceProblemOf(note),
          selectedReferenceLanguage(note, runtime),
          runtime,
        ),
  );
}

/** Actions that would write the code (or open its editor) on a reference card. */
export const REFERENCE_CODE_WRITES: ReadonlySet<string> = new Set([
  'edit-code',
  'language',
  'detect-language',
  'tidy',
  'complexity',
]);
