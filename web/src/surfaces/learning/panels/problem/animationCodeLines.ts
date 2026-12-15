/**
 * Read-only syntax runs for the replay code panel.
 *
 * The panel needs per-line control (gutter number, active-line band, scroll
 * target), so it cannot hand the whole snippet to the async Shiki renderer and
 * still address one line. It reuses the Type-along tokenizer instead — the same
 * per-character classes, the same `.tal-syn-*` palette — and collapses runs of
 * equal class into spans so a line is a handful of nodes, not one per glyph.
 */
import { buildCommentMask } from '@linearbits/typealong/typeAlongComments';
import { tokenizeLine, type SynType } from '@linearbits/typealong/typeAlongSyntax';

interface CodeRun {
  text: string;
  syn: SynType;
}

export interface CodeLine {
  text: string;
  runs: readonly CodeRun[];
}

function collapse(text: string, syn: readonly SynType[]): CodeRun[] {
  const runs: CodeRun[] = [];
  for (let i = 0; i < text.length; i++) {
    const type = syn[i] ?? 'plain';
    const last = runs[runs.length - 1];
    if (last && last.syn === type) last.text += text[i] ?? '';
    else runs.push({ text: text[i] ?? '', syn: type });
  }
  return runs;
}

/**
 * Split a snippet into tokenized lines. Trailing blank lines are dropped so the
 * panel does not render empty rows under the last statement.
 */
export function toCodeLines(source: string, lang?: string): CodeLine[] {
  const raw = source.replace(/\s+$/, '').split('\n');
  const mask = buildCommentMask(source, lang);
  let offset = 0;
  return raw.map((text) => {
    const start = offset;
    offset += text.length + 1;
    const syn = tokenizeLine(text, lang).map((token, i) =>
      mask[start + i] ? ('comment' as SynType) : token,
    );
    return { text, runs: collapse(text, syn) };
  });
}
