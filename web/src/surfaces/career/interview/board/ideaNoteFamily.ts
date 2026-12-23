/**
 * The note family: the card kinds that are one note written different ways —
 * a lined Note, a Question, a Decision, a Document (block page) and Code. A
 * card switches between them in place (the header's type chip, "Turn into" in
 * the menus) and keeps its words: every conversion carries the card's own
 * document across, never just the plain `body` mirror (cut at 4000
 * characters). Text notes also choose their paper (lined by default).
 */
import {
  Code2Icon,
  FileTextIcon,
  HelpCircleIcon,
  NotebookPenIcon,
  ScaleIcon,
  type LucideIcon,
} from 'lucide-react';
import { BLOCK_TYPES, TEXT_BLOCK_TYPES } from '@linearbits/block-editor/constants';
import {
  blocksFromJson,
  blocksJsonFromPlain,
  plainTextFromBlocks,
} from '@linearbits/block-editor/serialize';
import { createBlock } from '@linearbits/block-editor/utils';
import {
  draftRawFromPlainText,
  draftRawPlainText,
  parseDraftRaw,
  type DraftRawBlock,
} from '@linearbits/draft-editor/raw';
import {
  IDEA_PAGE_BLOCK_LIMIT,
  IDEA_RICH_LIMIT,
  ideaBodyLimit,
  ideaNoteHasPage,
  type IdeaKind,
  type IdeaNote,
} from './ideaBoardDocument';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';

export type NoteFamilyKind = Extract<IdeaKind, 'idea' | 'question' | 'decision' | 'doc' | 'code'>;

export interface NoteType {
  kind: NoteFamilyKind;
  label: string;
  /** One line under the label in the type picker. */
  hint: string;
  icon: LucideIcon;
}

/** Every note type, in picker order. */
export const NOTE_TYPES: readonly NoteType[] = [
  { kind: 'idea', label: 'Note', hint: 'Lined notepad for thoughts', icon: NotebookPenIcon },
  {
    kind: 'question',
    label: 'Question',
    hint: 'Ask it, then capture the answer',
    icon: HelpCircleIcon,
  },
  { kind: 'decision', label: 'Decision', hint: 'Options, a choice and the why', icon: ScaleIcon },
  { kind: 'doc', label: 'Document', hint: 'Headings, lists, checklists, code', icon: FileTextIcon },
  { kind: 'code', label: 'Code', hint: 'Editor with run and complexity tools', icon: Code2Icon },
];

/** The kinds written as one Draft document: they share the text body and its paper. */
export const TEXT_NOTE_KINDS: readonly IdeaKind[] = ['idea', 'question', 'decision'];

export function isNoteFamily(kind: IdeaKind): kind is NoteFamilyKind {
  return NOTE_TYPES.some((type) => type.kind === kind);
}

function noteTypeOf(kind: IdeaKind): NoteType | undefined {
  return NOTE_TYPES.find((type) => type.kind === kind);
}

// ---- paper ----

/** A text note's paper (`meta.paper`; unset = lined). */
export type NotePaper = 'lined' | 'grid' | 'dots' | 'plain';

export const NOTE_PAPERS: readonly { value: NotePaper; label: string }[] = [
  { value: 'lined', label: 'Lined' },
  { value: 'grid', label: 'Grid' },
  { value: 'dots', label: 'Dots' },
  { value: 'plain', label: 'Plain' },
];

/** The paper a card is drawn on; null for kinds that have none. */
export function notePaperOf(note: Pick<IdeaNote, 'kind' | 'meta'>): NotePaper | null {
  if (!TEXT_NOTE_KINDS.includes(note.kind)) return null;
  const paper = note.meta.paper;
  return paper === 'grid' || paper === 'dots' || paper === 'plain' ? paper : 'lined';
}

/** The `meta.paper` patch for a choice (lined is the default, so it clears the key). */
export function notePaperPatch(paper: NotePaper): { paper: string | null } {
  return { paper: paper === 'lined' ? null : paper };
}

// ---- conversion ----
/*
 * "Turn into" between a sticky (Draft.js) and a doc (blocks) converts the
 * card's own document, not its plain `body` (a mirror cut at 4000 characters):
 * headings, lists, checklists, quotes, code and inline marks come along.
 */
const DRAFT_TO_BLOCK: Readonly<Record<string, string>> = {
  'header-one': BLOCK_TYPES.HEADING_1,
  'header-two': BLOCK_TYPES.HEADING_2,
  'header-three': BLOCK_TYPES.HEADING_3,
  'unordered-list-item': BLOCK_TYPES.BULLET_LIST,
  'ordered-list-item': BLOCK_TYPES.NUMBERED_LIST,
  blockquote: BLOCK_TYPES.QUOTE,
  'code-block': BLOCK_TYPES.CODE,
};
const BLOCK_TO_DRAFT: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(DRAFT_TO_BLOCK).map(([draft, block]) => [block, draft]),
);
/** Draft inline styles the block editor keeps as HTML marks, outermost first. */
const INLINE_MARKS: readonly [string, string][] = [
  ['BOLD', 'b'],
  ['ITALIC', 'i'],
  ['UNDERLINE', 'u'],
  ['STRIKETHROUGH', 's'],
  ['CODE', 'code'],
];
/** A checklist line in a Draft document (`- [ ] ` / `- [x] `, see checklistCommands). */
const CHECK_PREFIX = /^\s*(?:[-*]\s*)?\[( |x|X)\]\s?/;

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A Draft block's text from `from` on as block-editor HTML, its inline styles as marks. */
function draftBlockHtml(block: DraftRawBlock, from: number): string {
  // Draft counts offsets in code points: an emoji is one character, not two.
  const chars = Array.from(block.text);
  const marks = chars.map(() => new Set<string>());
  for (const range of block.inlineStyleRanges) {
    const tag = INLINE_MARKS.find(([style]) => style === range.style)?.[1];
    if (!tag) continue;
    const end = Math.min(chars.length, range.offset + range.length);
    for (let index = range.offset; index < end; index++) marks[index]?.add(tag);
  }
  let html = '';
  let open: string[] = [];
  for (let index = from; index <= chars.length; index++) {
    const want =
      index < chars.length
        ? INLINE_MARKS.map(([, tag]) => tag).filter((tag) => marks[index]!.has(tag))
        : [];
    if (want.join() !== open.join()) {
      html += [...open]
        .reverse()
        .map((tag) => `</${tag}>`)
        .join('');
      html += want.map((tag) => `<${tag}>`).join('');
      open = want;
    }
    if (index < chars.length) html += escapeHtml(chars[index]!);
  }
  return html;
}

function isValidBlocksJson(raw: string): boolean {
  if (!raw) return false;
  try {
    return Array.isArray(JSON.parse(raw));
  } catch {
    return false;
  }
}

/** A sticky's page for a doc card: its Draft document when it has one, else its text. */
function docPageOf(note: IdeaNote): string {
  const raw = note.rich ? parseDraftRaw(note.rich) : null;
  if (!raw)
    return isValidBlocksJson(note.blocksJson) ? note.blocksJson : blocksJsonFromPlain(note.body);
  return JSON.stringify(
    raw.blocks.map((block) => {
      const check = CHECK_PREFIX.exec(block.text);
      if (check) {
        const checked = check[1] !== ' ';
        return {
          ...createBlock(BLOCK_TYPES.CHECK_LIST, draftBlockHtml(block, check[0].length), {
            checked,
          }),
          checked,
        };
      }
      const type = DRAFT_TO_BLOCK[block.type] ?? BLOCK_TYPES.PARAGRAPH;
      const content = type === BLOCK_TYPES.CODE ? escapeHtml(block.text) : draftBlockHtml(block, 0);
      return createBlock(type, content);
    }),
  );
}

/** A doc's page as a Draft document for a sticky: block types and text (marks stay behind). */
function draftOfPage(note: IdeaNote): string {
  if (!note.blocksJson) return draftRawFromPlainText(note.body);
  const blocks = blocksFromJson(note.blocksJson).map((block, index) => {
    const text = plainTextFromBlocks(JSON.stringify([block]));
    const checklist = block.type === BLOCK_TYPES.CHECK_LIST;
    const checked = block.checked === true || block.props?.checked === true;
    return {
      key: `t${index.toString(36)}`,
      type: checklist ? 'unstyled' : (BLOCK_TO_DRAFT[block.type] ?? 'unstyled'),
      text: checklist ? `- [${checked ? 'x' : ' '}] ${text}` : text,
      depth: 0,
      inlineStyleRanges: [],
      entityRanges: [],
      data: {},
    };
  });
  return JSON.stringify({ blocks, entityMap: {} });
}

/** A code card's source as a page: one code block. */
function codePageOf(note: IdeaNote): string {
  return JSON.stringify([createBlock(BLOCK_TYPES.CODE, escapeHtml(note.body))]);
}

/** Why `page` cannot be this card's page (too many lines, too big), else null. */
function pageProblem(
  { note, board }: Pick<IdeaNodeBodyProps, 'note' | 'board'>,
  page: string,
): string | null {
  let blocks: unknown;
  try {
    blocks = JSON.parse(page);
  } catch {
    return 'This note could not be read as a document — try editing its text first';
  }
  if (!Array.isArray(blocks)) {
    return 'This note could not be read as a document — try editing its text first';
  }
  if (blocks.length > IDEA_PAGE_BLOCK_LIMIT)
    return `Too many lines for a document (${IDEA_PAGE_BLOCK_LIMIT} at most) — split it first`;
  if (board.pageFits?.(note.id, page) === false) return 'Too big for a document — split it first';
  return null;
}

/** The card's whole text as source code (`body` is a mirror cut at 4000 characters). */
function sourceOf(note: IdeaNote): string {
  if (note.rich) return draftRawPlainText(note.rich);
  // A doc's page, or a text card's own (an older card, an import).
  if ((note.kind === 'doc' && note.blocksJson) || ideaNoteHasPage(note))
    return plainTextFromBlocks(note.blocksJson);
  return note.body;
}

/**
 * What a code card was turned from (its Draft document or its page) while the
 * code is still that document's text; null once the code changed.
 */
function keptDocument(note: IdeaNote): 'rich' | 'page' | null {
  if (note.kind !== 'code') return null;
  const code = note.body.trimEnd();
  if (note.rich && draftRawPlainText(note.rich).trimEnd() === code) return 'rich';
  if (ideaNoteHasPage(note) && plainTextFromBlocks(note.blocksJson).trimEnd() === code)
    return 'page';
  return null;
}

/** Whether a page has blocks a Draft document cannot hold (pictures, tables, embeds). */
function hasPageOnlyBlocks(json: string): boolean {
  return blocksFromJson(json).some(
    (block) =>
      !TEXT_BLOCK_TYPES.has(block.type) &&
      block.type !== BLOCK_TYPES.CODE &&
      block.type !== BLOCK_TYPES.DIVIDER,
  );
}

/**
 * Turn a note into another note type in place, carrying its document: a
 * sticky's Draft document becomes a page's blocks and back, code becomes a
 * Draft document (or a page's code block) and every kind's whole text becomes
 * code. Code turned back before it changed gets the page or Draft document
 * it came from. The card keeps the problem (or palace) it is linked to. One
 * undo step. Returns false when nothing changed (same type, or content the
 * new type cannot hold, such as a page's pictures on a text card, which says
 * so).
 */
export function convertNoteKind(
  { note, board, env }: Pick<IdeaNodeBodyProps, 'note' | 'board' | 'env'>,
  to: NoteFamilyKind,
): boolean {
  const from = note.kind;
  if (from === to || !isNoteFamily(from)) return false;
  const label = noteTypeOf(to)?.label.toLowerCase() ?? 'text';
  // The document drops a card's links on a kind change unless the change names them.
  const links = { referenceId: note.referenceId, palaceId: note.palaceId };
  let body: string | undefined;
  const kept = keptDocument(note);
  if (TEXT_NOTE_KINDS.includes(to) && (from === 'doc' || from === 'code')) {
    if (kept === 'rich') {
      // Its Draft document is still on the card.
      board.checkpoint();
    } else {
      // The page (or source) comes along as a Draft document; one it cannot hold stays put.
      const page = from === 'doc' || kept === 'page';
      if (page && hasPageOnlyBlocks(note.blocksJson)) {
        env.notify(
          `This page has pictures, tables or other blocks a ${label} card cannot hold — keep it a document`,
        );
        return false;
      }
      const raw = page ? draftOfPage(note) : draftRawFromPlainText(note.body);
      if (raw.length > IDEA_RICH_LIMIT) {
        env.notify(
          `This ${page ? 'page' : 'code'} is too long for a ${label} card — split it first`,
        );
        return false;
      }
      board.checkpoint();
      board.updateNoteRich(note.id, raw);
    }
  } else if (to === 'doc') {
    if (kept === 'page') {
      board.checkpoint();
    } else {
      // Code that is still a sticky's text gets that sticky's page.
      const page = from === 'code' && kept !== 'rich' ? codePageOf(note) : docPageOf(note);
      const problem = pageProblem({ note, board }, page);
      if (problem) {
        env.notify(problem);
        return false;
      }
      board.checkpoint();
      // The card is a document before its page is written: a code card takes no page.
      board.updateNote(note.id, { kind: to, ...links });
      if (board.updateNoteBlocks(note.id, page) === false) {
        board.updateNote(note.id, { kind: from, ...links });
        env.notify('Too big for a document — split it first');
        return false;
      }
      return true;
    }
  } else if (to === 'code') {
    body = sourceOf(note);
    if (body.length > ideaBodyLimit('code')) {
      env.notify('This note is too long for a code card — split it first');
      return false;
    }
    board.checkpoint();
  } else {
    // Between text kinds the document stays as it is.
    board.checkpoint();
  }
  board.updateNote(note.id, {
    kind: to,
    ...links,
    ...(body !== undefined && body !== note.body ? { body } : {}),
  });
  return true;
}
