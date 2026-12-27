import {
  renderTemplate,
  renderTemplatePayload,
  templateVariables,
  type TemplateDefinition,
  type TemplateVariable,
} from '@linearbits/shared/templates';
import type { RecordTemplateField } from '@linearbits/shared/templates/ui';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import {
  blocksFromMarkdown,
  isBlocksJson,
  noteBlocksJson,
  plainTextFromNoteBlocks,
  type ScratchNoteBlock,
} from '@/store/persistence/scratchNoteBlocks';
import type { ScratchLang, ScratchType } from '@/store/persistence/scratchTemplates';
import { guardCode, releaseCode } from '@/surfaces/learning/article-studio/templates/codeSpans';

export const SCRATCH_TEMPLATE_SURFACE = 'scratch';

export interface ScratchTemplatePayload {
  readonly type: ScratchType;
  readonly codeLang: ScratchLang;
  /** The name of the new pad. */
  readonly title: string;
  readonly tags: readonly string[];
  /** Code, a whiteboard as JSON, or a note in plain Markdown. */
  readonly content?: string | undefined;
  /** A saved note keeps its blocks, so pictures and tables come back too. */
  readonly blocks?: readonly ScratchNoteBlock[] | undefined;
}

export type ScratchPadTemplate = TemplateDefinition<ScratchTemplatePayload>;

/** What a new pad is made from. */
export interface ScratchPadSeed {
  readonly title: string;
  readonly type: ScratchType;
  readonly codeLang: ScratchLang;
  readonly tags: readonly string[];
  readonly content: string;
}

const isCode = (block: ScratchNoteBlock) => block.type === 'code';
const guardBlock = (block: ScratchNoteBlock): ScratchNoteBlock => ({
  ...block,
  content: guardCode(block.content),
});

/**
 * Only the parts that may hold variables. Code and drawings are copied as they
 * are: `rows[[0]]` and a JSX `style={{` are not gaps to fill.
 */
export function fillableScratchTemplate(template: ScratchPadTemplate): ScratchPadTemplate {
  const { type, codeLang, title, content, blocks } = template.payload;
  const note = type === 'markdown';
  return {
    ...template,
    payload: {
      type,
      codeLang,
      title,
      tags: [],
      ...(note && content !== undefined ? { content } : {}),
      ...(note && blocks
        ? { blocks: blocks.filter((block) => !isCode(block)).map(guardBlock) }
        : {}),
    },
  };
}

type Values = Readonly<Record<string, string | undefined>>;

/** The same three characters the note store escapes when it makes blocks. */
const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function fillBlocks(
  blocks: readonly ScratchNoteBlock[],
  values: Values,
  variables: readonly TemplateVariable[],
): string {
  // The new note is its own document: it takes the shape, not the ids.
  const ids = blocksFromMarkdown(blocks.map(() => 'line').join('\n'));
  return JSON.stringify(
    blocks.map((block, index) => {
      const id = ids[index]?.id ?? block.id;
      if (isCode(block)) return { ...block, id };
      const filled = renderTemplatePayload(guardBlock(block), values, {
        variables,
        escape: escapeHtml,
      });
      return { ...filled, content: releaseCode(filled.content), id };
    }),
  );
}

export function scratchPadFromTemplate(
  template: ScratchPadTemplate,
  values: Values = {},
): ScratchPadSeed {
  const { type, codeLang, title, tags, content = '', blocks } = template.payload;
  const variables = template.variables ?? [];
  const note = type === 'markdown';
  return {
    type,
    codeLang,
    tags,
    title: renderTemplate(title, values, { variables }).trim() || template.title,
    content: !note
      ? content
      : blocks
        ? fillBlocks(blocks, values, variables)
        : renderTemplate(content, values, { variables }),
  };
}

function parseBoard(content: string): WhiteboardPayload | null {
  try {
    const parsed = JSON.parse(content) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as WhiteboardPayload) : null;
  } catch {
    return null;
  }
}

export function scratchBoard(payload: ScratchTemplatePayload): WhiteboardPayload | null {
  return payload.type === 'whiteboard' && payload.content ? parseBoard(payload.content) : null;
}

/** A note as plain lines, for a card or a preview. */
export function scratchNoteText(payload: ScratchTemplatePayload): string {
  return payload.blocks
    ? plainTextFromNoteBlocks(JSON.stringify(payload.blocks))
    : (payload.content ?? '');
}

/** The library keeps 24,000 characters for a template, its name and its fields included. */
const PAYLOAD_LIMIT = 23_000;

export interface ScratchPadSource {
  readonly title: string;
  readonly type: ScratchType;
  readonly codeLang: ScratchLang;
  readonly tags: readonly string[];
  readonly content: string;
}

export function scratchTemplatePayload(pad: ScratchPadSource): ScratchTemplatePayload {
  const { title, type, codeLang, tags, content } = pad;
  const base = { title, type, codeLang, tags };
  if (type !== 'markdown') return { ...base, content };
  return { ...base, blocks: JSON.parse(noteBlocksJson(content)) as ScratchNoteBlock[] };
}

const PAD_NOUN: Record<ScratchType, string> = {
  code: 'code',
  whiteboard: 'whiteboard',
  markdown: 'note',
};

const isEmptyPad = (pad: ScratchPadSource): boolean => {
  if (pad.type === 'whiteboard') {
    const board = parseBoard(pad.content);
    return !board?.sysElements?.length && !board?.strokes?.length && !board?.elements?.length;
  }
  if (pad.type === 'markdown' && isBlocksJson(pad.content)) {
    return !plainTextFromNoteBlocks(pad.content).trim() && !/"(url|images)":/.test(pad.content);
  }
  return !pad.content.trim();
};

/** Why this pad cannot be kept as a template, or null when it can. */
export function scratchTemplateProblem(pad: ScratchPadSource): string | null {
  if (isEmptyPad(pad)) {
    return `“${pad.title}” is empty. Add something to it, then save it as a template.`;
  }
  const size = JSON.stringify(scratchTemplatePayload(pad)).length;
  if (size <= PAYLOAD_LIMIT) return null;
  const share = Math.ceil((size / PAYLOAD_LIMIT) * 10) / 10;
  const cut = pad.type === 'whiteboard' ? 'Remove some drawing' : 'Remove some of it';
  return `This ${PAD_NOUN[pad.type]} is ${share} times the size a template can hold. ${cut}, or duplicate the pad instead.`;
}

const count = (total: number, one: string) =>
  `${total.toLocaleString()} ${one}${total === 1 ? '' : 's'}`;

function contentSummary(payload: ScratchTemplatePayload): string {
  if (payload.type === 'code') return count((payload.content ?? '').split('\n').length, 'line');
  if (payload.type === 'markdown') {
    const words = scratchNoteText(payload).split(/\s+/).filter(Boolean).length;
    return words ? count(words, 'word') : 'Pictures and files';
  }
  const board = scratchBoard(payload);
  const shapes = (board?.sysElements?.length ?? 0) + (board?.elements?.length ?? 0);
  const lines = board?.strokes?.length ?? 0;
  return [shapes ? count(shapes, 'shape') : '', lines ? count(lines, 'line') : '']
    .filter(Boolean)
    .join(', ');
}

/** What there is to keep. The type and the language always stay: they decide what opens. */
export function scratchTemplateFields(payload: ScratchTemplatePayload): RecordTemplateField[] {
  const label = { code: 'Code', whiteboard: 'Drawing', markdown: 'Text' }[payload.type];
  return [
    { key: 'content', label, display: contentSummary(payload), keep: true },
    { key: 'title', label: 'Pad name', display: payload.title, keep: true },
    ...(payload.tags.length
      ? [{ key: 'tags', label: 'Tags', display: payload.tags.join(', '), keep: true }]
      : []),
  ];
}

export function keepScratchParts(
  payload: ScratchTemplatePayload,
  keys: ReadonlySet<string>,
  name: string,
): ScratchTemplatePayload {
  return {
    ...payload,
    title: keys.has('title') ? payload.title : name,
    tags: keys.has('tags') ? payload.tags : [],
  };
}

/** The fields a writer left in a note, such as `{{topic}}`, as `own` describes them. */
export function scratchTemplateVariables(
  payload: ScratchTemplatePayload,
  own: readonly TemplateVariable[] = [],
): readonly TemplateVariable[] {
  return templateVariables(fillableScratchTemplate({ id: '', title: '', payload, variables: own }));
}
