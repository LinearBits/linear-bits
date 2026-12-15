import type { MemoryRoomPayload } from './roomSpec';

/**
 * A first word that is code, not prose: an identifier with digits, underscores,
 * brackets, dots, backticks or inner capitals (`dp[i]`, `nums.length`), a
 * common pointer or table name (`lo meets hi`), or a one-letter pointer name
 * (`i walks, j writes`). Those keep their case.
 */
const CODE_WORD = /[\d_[\]().`]|[a-z][A-Z]/;
const CODE_NAMES: ReadonlySet<string> = new Set([
  'arr',
  'cur',
  'curr',
  'dp',
  'hi',
  'idx',
  'lo',
  'mid',
  'nums',
  'nxt',
  'ptr',
]);

/**
 * The house style for a room's hook line — the turn under the painting, on the
 * console, on a compare pane: sentence case, no trailing period. Authored
 * hooks arrive in three styles ("sum too big, right steps in", "Ends match,
 * step both inward", "Deep first, or level first."), and side by side the
 * walk read as three writers. Only the first letter and the final period
 * change; a question or an exclamation keeps its mark, an ellipsis stays.
 */
export function roomHookLine(text: string): string;
export function roomHookLine(text: string | null | undefined): string | undefined;
export function roomHookLine(text: string | null | undefined): string | undefined {
  if (text == null) return undefined;
  let line = text.replace(/\s+/g, ' ').trim();
  if (/[^.]\.$/.test(line)) line = line.slice(0, -1).trimEnd();
  const firstWord = /^\S+/.exec(line)?.[0] ?? '';
  const bare = firstWord.replace(/[,;:!?]+$/, '');
  if (bare.length > 1 && /^[a-z]/.test(bare) && !CODE_WORD.test(bare) && !CODE_NAMES.has(bare)) {
    line = line.charAt(0).toUpperCase() + line.slice(1);
  }
  return line;
}

/** A room payload with its hook lines in house style; the same object when nothing changes. */
export function withRoomHookCopy(payload: MemoryRoomPayload): MemoryRoomPayload {
  // Read defensively: this runs on a server response before anything else
  // has checked its shape.
  const summary = payload.summary as MemoryRoomPayload['summary'] | undefined;
  const spec = payload.spec as MemoryRoomPayload['spec'] | undefined;
  let next = payload;
  if (summary && typeof summary.turn === 'string') {
    const turn = roomHookLine(summary.turn);
    if (turn !== summary.turn) next = { ...next, summary: { ...summary, turn } };
  }
  if (spec && typeof spec.turn === 'string') {
    const turn = roomHookLine(spec.turn);
    if (turn !== spec.turn) next = { ...next, spec: { ...spec, turn } };
  }
  return next;
}
