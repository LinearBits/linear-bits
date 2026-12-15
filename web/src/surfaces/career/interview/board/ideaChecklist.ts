/**
 * Checklists inside text cards: `- [ ]` / `- [x]` lines in a Draft document,
 * the block editor's `check-list` blocks, or the same lines in an older plain
 * body. Pure helpers, so the card can show "2/4 done" progress and toggle
 * items without the editor open.
 */
import {
  draftRawFromPlainText,
  parseDraftRaw,
  replaceDraftBlockText,
  type DraftRawBlock,
} from '@linearbits/draft-editor/raw';
import type { IdeaNote } from './ideaBoardDocument';

export interface ChecklistItem {
  id: string;
  text: string;
  checked: boolean;
}

type ChecklistSource = 'draft' | 'blocks' | 'plain';

export interface Checklist {
  items: ChecklistItem[];
  /** Where the items live: Draft blocks, block-editor blocks, or plain body lines. */
  source: ChecklistSource;
}

interface RawBlock {
  id?: unknown;
  type?: unknown;
  content?: unknown;
  props?: Record<string, unknown> | undefined;
}

const LINE = /^\s*[-*]\s*\[( |x|X)\]\s*(.*)$/;
/** Draft lines may also drop the dash: `[ ] buy milk`. */
const DRAFT_LINE = /^\s*(?:[-*]\s*)?\[( |x|X)\]\s*(.*)$/;

function strip(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

function blocks(json: string): RawBlock[] {
  try {
    const parsed = JSON.parse(json) as unknown;
    return Array.isArray(parsed) ? (parsed as RawBlock[]) : [];
  } catch {
    return [];
  }
}

/** Blocks that are only the read-side projection of an old plain-text body. */
function legacyOnly(list: readonly RawBlock[]): boolean {
  return list.every((block) => typeof block.id === 'string' && /-legacy-\d+$/.test(block.id));
}

type ChecklistNote = Pick<IdeaNote, 'blocksJson' | 'body'> & Partial<Pick<IdeaNote, 'rich'>>;

/**
 * Board notes keep their object until they change, and a card asks for its
 * checklist several times a render (body, badge, menu): parse each note once.
 */
const parsed = new WeakMap<ChecklistNote, Checklist>();

export function checklistOf(note: ChecklistNote): Checklist {
  const known = parsed.get(note);
  if (known) return known;
  const list = readChecklist(note);
  parsed.set(note, list);
  return list;
}

function readChecklist(note: ChecklistNote): Checklist {
  const draft = note.rich ? parseDraftRaw(note.rich) : null;
  if (draft) {
    const items = draft.blocks.flatMap((block) => {
      const match = DRAFT_LINE.exec(block.text);
      return match ? [{ id: block.key, text: match[2]!.trim(), checked: match[1] !== ' ' }] : [];
    });
    return { items, source: 'draft' };
  }
  const list = blocks(note.blocksJson);
  if (list.length && !legacyOnly(list)) {
    // Block notes: check-list blocks, plus `- [ ]` lines typed into paragraphs.
    const items = list.flatMap((block, index) => {
      const id = typeof block.id === 'string' ? block.id : `block-${index}`;
      const text = strip(typeof block.content === 'string' ? block.content : '');
      if (block.type === 'check-list')
        return [{ id, text, checked: Boolean(block.props?.checked) }];
      const match = LINE.exec(text);
      return match ? [{ id, text: match[2]!.trim(), checked: match[1] !== ' ' }] : [];
    });
    return { items, source: 'blocks' };
  }
  const items = note.body.split('\n').flatMap((line, index) => {
    const match = LINE.exec(line);
    return match
      ? [{ id: `line-${index}`, text: match[2]!.trim(), checked: match[1] !== ' ' }]
      : [];
  });
  return { items, source: 'plain' };
}

export function checklistProgress(items: readonly ChecklistItem[]): {
  done: number;
  total: number;
  ratio: number;
} {
  const done = items.filter((item) => item.checked).length;
  return { done, total: items.length, ratio: items.length ? done / items.length : 0 };
}

/** Draft checklist: flip one block's marker (or set every marker when `all` is given). */
export function toggleChecklistRich(rich: string, id: string | null, all?: boolean): string {
  const draft = parseDraftRaw(rich);
  if (!draft) return rich;
  let next = rich;
  for (const block of draft.blocks) {
    if (id !== null && block.key !== id) continue;
    const match = DRAFT_LINE.exec(block.text);
    if (!match) continue;
    const checked = all ?? match[1] === ' ';
    next = replaceDraftBlockText(
      next,
      block.key,
      block.text.replace(/\[( |x|X)\]/, checked ? '[x]' : '[ ]'),
    );
  }
  return next;
}

/** Block checklist: flip one item (or set every item when `all` is given). */
export function toggleChecklistBlocks(json: string, id: string | null, all?: boolean): string {
  return JSON.stringify(
    blocks(json).map((block) => {
      if (id !== null && block.id !== id) return block;
      if (block.type === 'check-list')
        return {
          ...block,
          props: { ...(block.props ?? {}), checked: all ?? !block.props?.checked },
        };
      const content = typeof block.content === 'string' ? block.content : '';
      const match = LINE.exec(strip(content));
      if (!match) return block;
      const checked = all ?? match[1] === ' ';
      return { ...block, content: content.replace(/\[( |x|X)\]/, checked ? '[x]' : '[ ]') };
    }),
  );
}

/** Plain checklist: flip one `- [ ]` line (or set every line when `all` is given). */
export function toggleChecklistLines(body: string, id: string | null, all?: boolean): string {
  return body
    .split('\n')
    .map((line, index) => {
      const match = LINE.exec(line);
      if (!match || (id !== null && id !== `line-${index}`)) return line;
      const checked = all ?? match[1] === ' ';
      return line.replace(/\[( |x|X)\]/, checked ? '[x]' : '[ ]');
    })
    .join('\n');
}

const MAX_ITEMS = 40;
const CHECK_MARK = '- [ ] ';
const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const BULLET = /^\s*([-*•]|\d+[.)]|\[[ xX]\])\s*/;

/**
 * Turn a card's text into checklist items: paragraphs become unchecked items
 * (the first 40), everything else — headings, code, later lines — is kept.
 */
export function checklistBlocksFromNote(note: Pick<IdeaNote, 'blocksJson' | 'body'>): string {
  const stamp = Date.now().toString(36);
  const list = blocks(note.blocksJson);
  let made = 0;
  const item = (text: string, index: number) => ({
    id: `chk-${stamp}-${index}`,
    type: 'check-list',
    content: text,
    props: { checked: false },
  });
  if (list.length && !legacyOnly(list)) {
    const next = list.map((block, index) => {
      const text = strip(typeof block.content === 'string' ? block.content : '');
      if (block.type !== 'paragraph' || !text || made >= MAX_ITEMS) return block;
      made++;
      return { ...item(escapeHtml(text.replace(BULLET, '')), index), id: block.id };
    });
    return JSON.stringify(made ? next : [...next, item('First step', next.length)]);
  }
  const lines = note.body
    .split('\n')
    .map((line) => line.replace(BULLET, '').trim())
    .filter(Boolean);
  const source = lines.length ? lines : ['First step'];
  return JSON.stringify(
    source.map((text, index) =>
      index < MAX_ITEMS
        ? item(escapeHtml(text), index)
        : { id: `chk-${stamp}-p${index}`, type: 'paragraph', content: escapeHtml(text), props: {} },
    ),
  );
}

const DRAFT_BULLET = /^\s*([-*•]|\d+[.)])\s*/;

/**
 * Draft counterpart of `checklistBlocksFromNote`: every text line becomes a
 * `- [ ] ` block (the first 40), headings and code keep their type, and
 * styles shift right with the marker so bold words stay bold.
 */
export function checklistRichFromNote(note: ChecklistNote): string {
  const draft = note.rich ? parseDraftRaw(note.rich) : null;
  const source = draft
    ? draft
    : (parseDraftRaw(
        draftRawFromPlainText(
          note.body
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .join('\n') || 'First step',
        ),
      ) as NonNullable<ReturnType<typeof parseDraftRaw>>);
  let made = 0;
  const keep = new Set(['header-one', 'header-two', 'header-three', 'code-block', 'blockquote']);
  const blocks: DraftRawBlock[] = source.blocks.map((block) => {
    if (keep.has(block.type) || !block.text.trim() || made >= MAX_ITEMS) return block;
    if (DRAFT_LINE.test(block.text)) {
      made++;
      return block;
    }
    made++;
    const bullet = DRAFT_BULLET.exec(block.text)?.[0].length ?? 0;
    const text = CHECK_MARK + block.text.slice(bullet);
    const move = <T extends { offset: number; length: number }>(range: T): T => {
      const start = Math.max(range.offset - bullet, 0);
      const end = Math.max(range.offset + range.length - bullet, 0);
      return { ...range, offset: start + CHECK_MARK.length, length: end - start };
    };
    return {
      ...block,
      type: 'unstyled',
      depth: 0,
      text,
      inlineStyleRanges: block.inlineStyleRanges.map(move).filter((range) => range.length > 0),
      entityRanges: block.entityRanges.map(move).filter((range) => range.length > 0),
    };
  });
  return JSON.stringify({ blocks, entityMap: source.entityMap });
}
