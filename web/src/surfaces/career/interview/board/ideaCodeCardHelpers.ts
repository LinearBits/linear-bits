import { runOnPiston } from '@/lib/run/pistonRunner';
import { runJsInWorker } from '@/lib/run/jsWorkerRunner';
import { normalizeRunLang, type RunDenial, type RunResult } from '@/lib/run/runnerTypes';
import { IDEA_META_VALUE_LIMIT, type IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

import { codeLanguageOf, languageInfo, lineComment } from './ideaCodeSyntax';

export {
  CODE_LANGUAGES,
  DEFAULT_CODE_LANGUAGE,
  codeLanguageOf,
  detectCodeLanguage,
  highlightCode,
  languageInfo,
  lineComment,
  type CodeLanguageId,
  type CodeToken,
} from './ideaCodeSyntax';
export {
  backspaceEdit,
  commentEdit,
  countLines,
  firstLines,
  indentEdit,
  indentUnit,
  newlineEdit,
  pairEdit,
  tidyCode,
  type CodeEdit,
  type CodeEditState,
} from './ideaCodeEditing';

export const BIG_O_PRESETS = [
  'O(1)',
  'O(log n)',
  'O(n)',
  'O(n log n)',
  'O(n²)',
  'O(n³)',
  'O(2ⁿ)',
  'O(n!)',
  'O(n + m)',
  'O(n · m)',
  'O(V + E)',
];

export function bigO(value: string): string {
  const text = value.trim();
  return /^[OΘΩ]\s*\(/i.test(text) ? text : `O(${text})`;
}

export function metaText(note: IdeaNote, key: 'time' | 'space'): string {
  const value = note.meta[key];
  return typeof value === 'string' ? value.trim() : '';
}

export function complexityLine(note: IdeaNote): string {
  const time = metaText(note, 'time');
  const space = metaText(note, 'space');
  return [time ? `Time ${bigO(time)}` : '', space ? `Space ${bigO(space)}` : '']
    .filter(Boolean)
    .join(' · ');
}

/** First meaningful line (usually the signature), for notes and questions. */
export function codeSignature(code: string, language: string): string {
  const token = lineComment(language);
  for (const raw of code.split('\n')) {
    const line = raw.trim();
    if (
      !line ||
      (token && line.startsWith(token)) ||
      /^(?:\/\*|\*|import\s|from\s|#include|package\s|using\s|use\s)/.test(line)
    )
      continue;
    return line.length > 80 ? `${line.slice(0, 79)}…` : line;
  }
  return '';
}

/** "Two Sum" + TypeScript → `Two-Sum.ts` (a title's own extension is replaced). */
export function codeFileName(note: Pick<IdeaNote, 'title' | 'language'>): string {
  const base =
    note.title
      .trim()
      .replace(/\.[A-Za-z0-9]{1,6}$/, '')
      .replace(/[^\w.-]+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '')
      .slice(0, 60) || 'snippet';
  return `${base}.${languageInfo(codeLanguageOf(note)).ext}`;
}

/** The problem card linked to this code card (either direction), if any. */
export function linkedProblemId(
  note: Pick<IdeaNote, 'id'>,
  board: Pick<IdeaBoardApi, 'notes' | 'links'>,
): string | null {
  let notesById: Map<string, IdeaNote> | null = null;
  for (const link of board.links) {
    const other =
      link.source === note.id ? link.target : link.target === note.id ? link.source : null;
    if (!other) continue;
    if (!notesById) {
      notesById = new Map(board.notes.map((candidate) => [candidate.id, candidate]));
    }
    const peer = notesById.get(other);
    if (peer?.kind === 'problem' && peer.referenceId) return peer.referenceId;
  }
  return null;
}

/** Mirror the linked problem into `meta.problem` so `href` (note-only) can reach it. */
export function syncProblemMeta(note: IdeaNote, board: IdeaBoardApi): void {
  if (!board.canEdit) return;
  const linked = linkedProblemId(note, board);
  const stored = typeof note.meta.problem === 'string' ? note.meta.problem : null;
  if (linked !== stored) board.setNoteMeta(note.id, { problem: linked });
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

/** Shared text sizes (a screen-shared interview reads the code from across the room). */
export const TEXT_SIZES = [
  { id: 'sm', label: 'Small', short: 'S', size: '11.5px', line: '18px' },
  { id: 'md', label: 'Medium', short: 'M', size: '13.5px', line: '21px' },
  { id: 'lg', label: 'Large', short: 'L', size: '16px', line: '24px' },
  { id: 'xl', label: 'Extra large', short: 'XL', size: '19px', line: '28px' },
] as const;

export type TextSizeId = (typeof TEXT_SIZES)[number]['id'];

export function textSizeOf(note: IdeaNote): (typeof TEXT_SIZES)[number] {
  return TEXT_SIZES.find((entry) => entry.id === note.meta.font) ?? TEXT_SIZES[0];
}

/** Spaces per indent the card asked for; null follows the code (and the language). */
export function tabSizeOf(note: Pick<IdeaNote, 'meta'>): 2 | 4 | null {
  const tab = note.meta.tab;
  return tab === 2 || tab === 4 ? tab : null;
}

export function lineNumbersOn(note: Pick<IdeaNote, 'meta'>): boolean {
  return note.meta.numbers !== false;
}

export function metaString(note: Pick<IdeaNote, 'meta'>, key: 'stdin' | 'expectedOutput'): string {
  const value = note.meta[key];
  return typeof value === 'string' ? value : '';
}

// ---------------------------------------------------------------------------
// Running
// ---------------------------------------------------------------------------

/** What `meta.lastRun` keeps of a run (the shared console). */
export interface StoredRun {
  ok: boolean;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timeMs: number;
  error?: string | undefined;
}

/** Each stream's share of `meta.lastRun`; a chatty program keeps its head. */
export const LAST_RUN_OUTPUT_LIMIT = 4000;
export const STDIN_LIMIT = 8000;
export const EXPECTED_LIMIT = 4000;
const TRUNCATED = '\n… (output truncated)';

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}${TRUNCATED}` : text;
}

/**
 * `meta.lastRun` for a result: stdout / stderr capped, then halved again until
 * the JSON (whose escapes can grow it) fits one meta value.
 */
export function lastRunMeta(result: Pick<RunResult, keyof StoredRun>): string {
  for (let max = LAST_RUN_OUTPUT_LIMIT; ; max = Math.floor(max / 2)) {
    const json = JSON.stringify({
      ok: result.ok,
      stdout: clip(result.stdout ?? '', max),
      stderr: clip(result.stderr ?? '', max),
      exitCode: result.exitCode,
      timeMs: result.timeMs,
      error: result.error ? result.error.slice(0, 300) : undefined,
    } satisfies StoredRun);
    if (json.length <= IDEA_META_VALUE_LIMIT || max < 16) return json;
  }
}

export function parseLastRun(raw: unknown): StoredRun | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const run = JSON.parse(raw) as Partial<StoredRun> | null;
    if (!run || typeof run !== 'object') return null;
    return {
      ok: run.ok === true,
      stdout: typeof run.stdout === 'string' ? run.stdout : '',
      stderr: typeof run.stderr === 'string' ? run.stderr : '',
      exitCode: typeof run.exitCode === 'number' ? run.exitCode : null,
      timeMs: typeof run.timeMs === 'number' ? run.timeMs : 0,
      error: typeof run.error === 'string' ? run.error : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * The abort reason a code card gives its run when it unmounts (a page switch,
 * or panned out of a culled board). That run was not stopped by anyone: it is
 * not shared as the room's last run nor reported as an error.
 */
export const CODE_CARD_UNMOUNTED = 'code-card-unmounted';

/**
 * Run the card's code on Piston with its stdin, share the result in
 * `meta.lastRun` and report it. One function behind every Run on the card.
 */
export async function runCodeCard(
  note: IdeaNote,
  board: IdeaBoardApi,
  env: IdeaNodeEnv,
  signal?: AbortSignal,
  /** Raises the access dialog for a run the paywall refused (headless: a toast). */
  onDenied?: (denial: RunDenial) => void,
): Promise<RunResult> {
  const stdin = metaString(note, 'stdin');
  const lang = codeLanguageOf(note);
  const normalized = normalizeRunLang(lang);
  let result: RunResult;
  try {
    if (signal?.aborted) {
      throw new Error('Execution aborted');
    }
    if (normalized === 'javascript' && typeof Worker !== 'undefined') {
      result = await runJsInWorker({
        code: note.body,
        lang,
        ...(stdin.trim() ? { stdin } : {}),
        timeoutMs: 5000,
        ...(signal ? { signal } : {}),
      });
    } else {
      result = await runOnPiston({
        code: note.body,
        lang,
        ...(stdin.trim() ? { stdin } : {}),
        ...(signal ? { signal } : {}),
      });
    }
  } catch (err) {
    const isAborted = signal?.aborted || (err instanceof Error && err.name === 'AbortError');
    result = {
      ok: false,
      stdout: '',
      stderr: isAborted ? 'Execution aborted' : err instanceof Error ? err.message : String(err),
      exitCode: isAborted ? null : 1,
      timeMs: 0,
      engine: normalized === 'javascript' ? 'worker' : 'piston',
      error: isAborted ? 'Execution aborted' : 'Execution failed',
    };
  }
  if (signal?.aborted && signal.reason === CODE_CARD_UNMOUNTED) return result;
  // A refused run never reached the sandbox. It is not output: the shared
  // console keeps everyone's last real run, and the learner gets the wall.
  if (result.denied) {
    if (onDenied) onDenied(result.denied);
    else env.notify(result.denied.message);
    return result;
  }
  // A run's output is not an edit: ⌘Z steps back through the code, not the console.
  if (board.canEdit)
    board.setNoteMeta(note.id, { lastRun: lastRunMeta(result) }, { untracked: true });
  if (result.ok) env.notify(`Ran in ${result.timeMs}ms (exit 0)`);
  else if (result.error) env.notify(`Execution error: ${result.error}`);
  else
    env.notify(
      `Exited with code ${result.exitCode ?? 1}${result.stderr ? `: ${result.stderr.slice(0, 80)}` : ''}`,
    );
  return result;
}
