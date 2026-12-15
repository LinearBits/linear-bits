/**
 * Pure helpers behind the type-along view layer: the per-line layout (syntax and
 * comment masks), the visible glyph for a target character, and the OS
 * reduced-motion flag. Framework-free so non-React modules can share them.
 */
import { buildCommentMask } from '@linearbits/typealong/typeAlongComments';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';
import { tokenizeLine, type SynType } from '@linearbits/typealong/typeAlongSyntax';

export interface LineInfo {
  text: string;
  start: number;
  end: number;
  /** Per-character syntax token class for colouring. */
  syn: SynType[];
  /** Per-character comment mask (engine auto-skip), including multi-line blocks. */
  comment: boolean[];
}

export function toLines(source: string, lang?: string): LineInfo[] {
  const raw = source.split('\n');
  const commentMask = buildCommentMask(source, lang);
  let offset = 0;
  return raw.map((text) => {
    const start = offset;
    offset += text.length + 1;
    const comment = commentMask.slice(start, start + text.length);
    const syn = tokenizeLine(text, lang).map((t, k) => (comment[k] ? 'comment' : t));
    return { text, start, end: start + text.length, syn, comment };
  });
}

/** Visible glyph for a target character (spaces/tabs need width to show a caret). */
export function glyph(ch: string): string {
  if (ch === ' ') return ' ';
  // Match `.tal-code { tab-size: 4 }` so indent columns stay aligned.
  if (ch === '\t') return '    ';
  return ch;
}

/** The OS reduced-motion flag, read live through the app-wide shared query. */
export const prefersReducedMotion = readReducedMotion;
