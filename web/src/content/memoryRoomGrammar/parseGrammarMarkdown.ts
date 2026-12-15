import type { GrammarBlock, GrammarListItem, GrammarSection, MemoryRoomGrammar } from './types';

/**
 * Parses the Memory Room Grammar markdown (prettier-formatted GFM) into
 * `MemoryRoomGrammar`. Deliberately small: the doc uses headings, paragraphs,
 * bullet / numbered / checklist lists (nested by indent), pipe tables, fenced
 * code, block quotes and `---` rules — nothing else — and inline markdown is
 * kept verbatim for the page's inline renderer.
 */

const HEADING = /^(#{1,6})\s+(.*?)\s*$/;
const NUMBERED_TITLE = /^(\d+[a-z]?(?:\.\d+)?)\.?\s+(.+)$/;
const LIST_ITEM = /^(\s*)(?:([-*+])|(\d+)[.)])\s+(.*)$/;
const FENCE = /^\s*```(\S*)\s*$/;
const RULE = /^\s*-{3,}\s*$/;
const QUOTE = /^\s*>\s?(.*)$/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const CHECKBOX = /^\[( |x|X)\]\s+(.*)$/;

export function parseGrammarMarkdown(
  markdown: string,
  source: { path: string } = { path: 'docs/memory-room-grammar.md' },
): MemoryRoomGrammar {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const sections: GrammarSection[] = [];
  const intro: GrammarBlock[] = [];
  const usedIds = new Set<string>();
  let title = '';
  let version = '';
  let current: GrammarSection | null = null;

  const target = (): GrammarBlock[] => (current ? current.blocks : intro);

  const openSection = (level: 2 | 3, rawTitle: string): GrammarSection => {
    const numbered = NUMBERED_TITLE.exec(rawTitle);
    const number = numbered?.[1] ?? null;
    const sectionTitle = numbered?.[2] ?? rawTitle;
    // Unnumbered subsections slug their lead phrase: "Tone — the register…" → `tone`.
    const lead = sectionTitle.split(/\s+(?:—|→|:)\s+/)[0] ?? sectionTitle;
    const base = number ? number.replace(/\./g, '-') : slugify(lead);
    let id = base;
    for (let n = 2; usedIds.has(id); n += 1) id = `${base}-${n}`;
    usedIds.add(id);
    const section: GrammarSection = { id, number, title: sectionTitle, level, blocks: [] };
    current = section;
    sections.push(section);
    return section;
  };

  let i = 0;
  let paragraph: string[] = [];
  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    const text = paragraph.join(' ').replace(/\s+/g, ' ').trim();
    paragraph = [];
    if (!text) return;
    if (text === '**Amendment log:**') {
      openSection(2, 'Amendment log').id = 'amendment-log';
      return;
    }
    target().push({ kind: 'paragraph', text });
  };

  while (i < lines.length) {
    const line = lines[i]!;

    if (!line.trim()) {
      flushParagraph();
      i += 1;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      flushParagraph();
      const lang = fence[1] ?? '';
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !FENCE.test(lines[i]!)) {
        body.push(lines[i]!);
        i += 1;
      }
      i += 1; // closing fence
      target().push({ kind: 'code', lang, text: body.join('\n') });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      flushParagraph();
      const level = heading[1]!.length;
      const text = heading[2]!;
      if (level === 1) {
        const m = /^(.*?)\s+—\s+(v\d+(?:\.\d+)*)\s*$/.exec(text);
        title = m ? m[1]! : text;
        version = m ? m[2]! : '';
      } else if (level === 2 || level === 3) {
        openSection(level, text);
      } else {
        target().push({ kind: 'heading', level: level as 4 | 5 | 6, text });
      }
      i += 1;
      continue;
    }

    if (RULE.test(line)) {
      flushParagraph();
      target().push({ kind: 'rule' });
      i += 1;
      continue;
    }

    if (line.trimStart().startsWith('|')) {
      flushParagraph();
      const rowsRaw: string[] = [];
      while (i < lines.length && lines[i]!.trimStart().startsWith('|')) {
        rowsRaw.push(lines[i]!);
        i += 1;
      }
      const cells = rowsRaw.filter((r) => !TABLE_SEPARATOR.test(r)).map(splitCells);
      const [header = [], ...rows] = cells;
      target().push({ kind: 'table', header, rows });
      continue;
    }

    const quote = QUOTE.exec(line);
    if (quote) {
      flushParagraph();
      const body: string[] = [];
      while (i < lines.length) {
        const q = QUOTE.exec(lines[i]!);
        if (!q) break;
        body.push(q[1] ?? '');
        i += 1;
      }
      target().push({ kind: 'quote', text: body.join(' ').replace(/\s+/g, ' ').trim() });
      continue;
    }

    if (LIST_ITEM.test(line)) {
      flushParagraph();
      const { block, next } = parseList(lines, i);
      target().push(block);
      i = next;
      continue;
    }

    paragraph.push(line.trim());
    i += 1;
  }
  flushParagraph();

  return {
    version,
    title,
    intro,
    sections,
    sourcePath: source.path,
    sourceLines: lines.length,
  };
}

/* ------------------------------------------------------------------ lists */

type Frame = {
  indent: number;
  block: Extract<GrammarBlock, { kind: 'list' }>;
  item: GrammarListItem;
};

function parseList(lines: string[], start: number): { block: GrammarBlock; next: number } {
  const first = LIST_ITEM.exec(lines[start]!)!;
  const root: Extract<GrammarBlock, { kind: 'list' }> = {
    kind: 'list',
    ordered: first[3] !== undefined,
    items: [],
  };
  const stack: Frame[] = [];
  let i = start;

  const pushItem = (indent: number, ordered: boolean, text: string) => {
    while (stack.length && stack[stack.length - 1]!.indent > indent) stack.pop();
    const top = stack[stack.length - 1];
    const item = makeItem(text);
    if (!top) {
      root.items.push(item);
      stack.push({ indent, block: root, item });
      return;
    }
    if (top.indent === indent) {
      top.block.items.push(item);
      top.item = item;
      return;
    }
    // deeper: nest a new list under the current item
    const child: Extract<GrammarBlock, { kind: 'list' }> = { kind: 'list', ordered, items: [item] };
    top.item.children = [...(top.item.children ?? []), child];
    stack.push({ indent, block: child, item });
  };

  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      // a blank line continues the list only if another item follows
      const after = lines[i + 1];
      if (after !== undefined && LIST_ITEM.test(after)) {
        i += 1;
        continue;
      }
      break;
    }
    const m = LIST_ITEM.exec(line);
    if (m) {
      pushItem(m[1]!.length, m[3] !== undefined, m[4]!);
      i += 1;
      continue;
    }
    // continuation line of the current item (wrapped text) — must be indented
    const top = stack[stack.length - 1];
    if (top && /^\s+\S/.test(line) && !line.trimStart().startsWith('|') && !FENCE.test(line)) {
      top.item.text = `${top.item.text} ${line.trim()}`;
      i += 1;
      continue;
    }
    break;
  }
  return { block: root, next: i };
}

function makeItem(text: string): GrammarListItem {
  const box = CHECKBOX.exec(text);
  if (box) return { text: box[2]!, checked: box[1] !== ' ' };
  return { text };
}

/* ----------------------------------------------------------------- tables */

/** Splits a table row on `|` that are neither escaped nor inside backticks. */
export function splitCells(row: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inCode = false;
  for (let k = 0; k < row.length; k += 1) {
    const ch = row[k]!;
    if (ch === '\\' && row[k + 1] === '|') {
      cur += '|';
      k += 1;
      continue;
    }
    if (ch === '`') inCode = !inCode;
    if (ch === '|' && !inCode) {
      cells.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur);
  // drop the empty leading/trailing cells produced by the outer pipes
  if (cells.length && !cells[0]!.trim()) cells.shift();
  if (cells.length && !cells[cells.length - 1]!.trim()) cells.pop();
  return cells.map((c) => c.trim());
}

/* ------------------------------------------------------------------- misc */

export function slugify(text: string): string {
  return text
    .replace(/[*_`]/g, '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .split('-')
    .slice(0, 6)
    .join('-');
}
