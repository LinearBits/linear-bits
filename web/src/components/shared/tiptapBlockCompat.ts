/**
 * Self-contained block-document model & Tiptap JSONContent bridge so web
 * surfaces can edit, serialize, and convert `{ id, type, content, props }[]`
 * documents using MIT Tiptap without importing `@linearbits/block-editor`.
 */
import type { JSONContent } from '@tiptap/core';
import DOMPurify from 'dompurify';
import { escapeHtml } from '@/lib/utils/escapeHtml';

export const BLOCK_TYPES = {
  PARAGRAPH: 'paragraph',
  HEADING_1: 'heading-1',
  HEADING_2: 'heading-2',
  HEADING_3: 'heading-3',
  BULLET_LIST: 'bullet-list',
  NUMBERED_LIST: 'numbered-list',
  CHECK_LIST: 'check-list',
  QUOTE: 'quote',
  CALLOUT: 'callout',
  CODE: 'code',
  DIVIDER: 'divider',
  IMAGE: 'image',
} as const;

export const TEXT_BLOCK_TYPES = new Set<string>([
  BLOCK_TYPES.PARAGRAPH,
  BLOCK_TYPES.HEADING_1,
  BLOCK_TYPES.HEADING_2,
  BLOCK_TYPES.HEADING_3,
  BLOCK_TYPES.BULLET_LIST,
  BLOCK_TYPES.NUMBERED_LIST,
  BLOCK_TYPES.CHECK_LIST,
  BLOCK_TYPES.QUOTE,
  BLOCK_TYPES.CALLOUT,
  BLOCK_TYPES.CODE,
]);

export const INLINE_TAGS: readonly string[] = [
  'strong',
  'em',
  'b',
  'i',
  'u',
  's',
  'strike',
  'del',
  'ins',
  'code',
  'br',
  'p',
  'span',
  'a',
  'sup',
  'sub',
];

export interface Block {
  id: string;
  type: string;
  content: string;
  props?: Record<string, unknown>;
  [k: string]: unknown;
}

export function generateBlockId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `blk-${crypto.randomUUID()}`;
  }
  return `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createBlock(
  type: string = BLOCK_TYPES.PARAGRAPH,
  content = '',
  props: Record<string, unknown> = {},
): Block {
  return { id: generateBlockId(), type, content, props };
}

export function sanitizeInlineHtml(raw: string): string {
  if (!raw) return '';
  return String(
    DOMPurify.sanitize(raw, {
      ALLOWED_TAGS: [...INLINE_TAGS],
      ALLOWED_ATTR: ['href'],
    }),
  );
}

function stripInlineToPlain(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

const LEGACY_BLOCK_TYPE_MAP: Readonly<Record<string, string>> = {
  heading1: BLOCK_TYPES.HEADING_1,
  heading2: BLOCK_TYPES.HEADING_2,
  heading3: BLOCK_TYPES.HEADING_3,
  bulletList: BLOCK_TYPES.BULLET_LIST,
  bulletListItem: BLOCK_TYPES.BULLET_LIST,
  'bulleted-list': BLOCK_TYPES.BULLET_LIST,
  numberedList: BLOCK_TYPES.NUMBERED_LIST,
  numberedListItem: BLOCK_TYPES.NUMBERED_LIST,
  checkList: BLOCK_TYPES.CHECK_LIST,
  checkboxListItem: BLOCK_TYPES.CHECK_LIST,
  'checkbox-list': BLOCK_TYPES.CHECK_LIST,
};

function calloutTypeFromColor(color: string): string {
  switch (color) {
    case 'amber':
    case 'yellow':
    case 'warning':
      return 'warning';
    case 'mint':
    case 'green':
    case 'success':
      return 'success';
    case 'red':
    case 'error':
      return 'error';
    case 'purple':
    case 'tip':
      return 'tip';
    default:
      return 'info';
  }
}

function legacyCalloutType(
  raw: Record<string, unknown>,
  props: Record<string, unknown>,
): string | undefined {
  if (typeof props.type === 'string' && props.type) return undefined;
  if (typeof props.calloutType === 'string' && props.calloutType) return props.calloutType;
  const color = props.calloutColor ?? raw.calloutColor;
  return typeof color === 'string' ? calloutTypeFromColor(color) : undefined;
}

function withUniqueBlockIds(blocks: Block[]): Block[] {
  const seen = new Set<string>();
  return blocks.map((block) => {
    if (typeof block.id !== 'string' || !block.id) return block;
    if (!seen.has(block.id)) {
      seen.add(block.id);
      return block;
    }
    let n = 2;
    while (seen.has(`${block.id}-${n}`)) n += 1;
    const id = `${block.id}-${n}`;
    seen.add(id);
    return { ...block, id };
  });
}

export function blocksFromJson(raw: string | null | undefined): Block[] {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return [createBlock(BLOCK_TYPES.PARAGRAPH, '')];
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    parsed = undefined;
  }
  if (Array.isArray(parsed)) {
    const objects = parsed.filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' && item !== null && !Array.isArray(item),
    );
    if (objects.length === 0) return [createBlock(BLOCK_TYPES.PARAGRAPH, '')];
    const normalized: Block[] = objects.map((item) => {
      const rawType =
        typeof item.type === 'string' && item.type ? item.type : BLOCK_TYPES.PARAGRAPH;
      const type = Object.prototype.hasOwnProperty.call(LEGACY_BLOCK_TYPE_MAP, rawType)
        ? (LEGACY_BLOCK_TYPE_MAP[rawType] ?? rawType)
        : rawType;
      const rawProps =
        typeof item.props === 'object' && item.props !== null && !Array.isArray(item.props)
          ? { ...(item.props as Record<string, unknown>) }
          : {};
      const resolvedChecked =
        typeof rawProps.checked === 'boolean'
          ? rawProps.checked
          : typeof item.checked === 'boolean'
            ? item.checked
            : undefined;
      if (resolvedChecked !== undefined) {
        rawProps.checked = resolvedChecked;
      }
      if (type === BLOCK_TYPES.CALLOUT) {
        const ct = legacyCalloutType(item, rawProps);
        if (ct) rawProps.type = ct;
      }
      const content =
        typeof item.content === 'string'
          ? item.content
          : typeof item.content === 'number' || typeof item.content === 'boolean'
            ? String(item.content)
            : '';
      return {
        ...item,
        id: typeof item.id === 'string' && item.id ? item.id : generateBlockId(),
        type,
        content,
        props: rawProps,
        ...(resolvedChecked !== undefined ? { checked: resolvedChecked } : {}),
      };
    });
    return withUniqueBlockIds(normalized);
  }
  return trimmed.split(/\r?\n/).map((line) => createBlock(BLOCK_TYPES.PARAGRAPH, escapeHtml(line)));
}

export function blocksJsonFromPlain(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks =
    lines.length > 0
      ? lines.map((line) => createBlock(BLOCK_TYPES.PARAGRAPH, escapeHtml(line)))
      : [createBlock(BLOCK_TYPES.PARAGRAPH, '')];
  return JSON.stringify(blocks);
}

export function plainTextFromBlocks(raw: string | readonly Block[]): string {
  const blocks = typeof raw === 'string' ? blocksFromJson(raw) : raw;
  return blocks
    .map((block) => stripInlineToPlain(block.content ?? ''))
    .filter((line) => line.length > 0)
    .join('\n');
}

function optionalTextContent(text: string): { content: JSONContent[] } | Record<string, never> {
  return text ? { content: [{ type: 'text', text }] } : {};
}

export function blocksToTiptapDoc(blocks: readonly Block[]): JSONContent {
  const content: JSONContent[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i]!;
    const plain = stripInlineToPlain(block.content ?? '');
    if (
      block.type === BLOCK_TYPES.HEADING_1 ||
      block.type === BLOCK_TYPES.HEADING_2 ||
      block.type === BLOCK_TYPES.HEADING_3
    ) {
      const level = Number(block.type.split('-')[1] ?? 1);
      content.push({
        type: 'heading',
        attrs: { level },
        ...optionalTextContent(plain),
      });
      continue;
    }
    if (block.type === BLOCK_TYPES.BULLET_LIST || block.type === BLOCK_TYPES.NUMBERED_LIST) {
      const ordered = block.type === BLOCK_TYPES.NUMBERED_LIST;
      const listItems: JSONContent[] = [];
      while (i < blocks.length && blocks[i]!.type === block.type) {
        const text = stripInlineToPlain(blocks[i]!.content ?? '');
        listItems.push({
          type: 'listItem',
          content: [{ type: 'paragraph', ...optionalTextContent(text) }],
        });
        i += 1;
      }
      i -= 1;
      content.push({ type: ordered ? 'orderedList' : 'bulletList', content: listItems });
      continue;
    }
    if (block.type === BLOCK_TYPES.CHECK_LIST) {
      const prefix = block.props?.checked === true ? '[x] ' : '[ ] ';
      content.push({
        type: 'paragraph',
        content: [{ type: 'text', text: `${prefix}${plain}` }],
      });
      continue;
    }
    if (block.type === BLOCK_TYPES.QUOTE || block.type === BLOCK_TYPES.CALLOUT) {
      content.push({
        type: 'blockquote',
        content: [{ type: 'paragraph', ...optionalTextContent(plain) }],
      });
      continue;
    }
    if (block.type === BLOCK_TYPES.CODE) {
      const lang = typeof block.props?.language === 'string' ? block.props.language : '';
      content.push({
        type: 'codeBlock',
        ...(lang ? { attrs: { language: lang } } : {}),
        ...optionalTextContent(plain),
      });
      continue;
    }
    if (block.type === BLOCK_TYPES.DIVIDER) {
      content.push({ type: 'horizontalRule' });
      continue;
    }
    if (block.type === BLOCK_TYPES.IMAGE) {
      const url = typeof block.props?.url === 'string' ? block.props.url : '';
      const alt = plain || String(block.props?.alt ?? '');
      content.push({
        type: 'paragraph',
        ...optionalTextContent(url ? `[image:${alt || 'image'}](${url})` : plain),
      });
      continue;
    }
    content.push({
      type: 'paragraph',
      ...optionalTextContent(plain),
    });
  }
  return {
    type: 'doc',
    content: content.length > 0 ? content : [{ type: 'paragraph' }],
  };
}

function nodeText(node: JSONContent | undefined): string {
  if (!node) return '';
  if (node.type === 'hardBreak') return '\n';
  if (typeof node.text === 'string') return node.text;
  if (!Array.isArray(node.content)) return '';
  return node.content.map(nodeText).join('');
}

export function tiptapDocToBlocks(
  doc: JSONContent,
  previousBlocks: readonly Block[] = [],
): Block[] {
  const nodes = Array.isArray(doc.content) ? doc.content : [];
  const blocks: Block[] = [];
  const preservedCalloutProps = previousBlocks
    .filter(
      (b) =>
        b.type === BLOCK_TYPES.CALLOUT ||
        b.props?.preservedPageNode ||
        b.props?.preservedLessonBlock ||
        b.props?.preservedPageData,
    )
    .map((b) => ({ ...b }));
  let cursor = 0;

  const takeId = (type: string) => {
    const match = previousBlocks[cursor];
    cursor += 1;
    if (match && match.type === type && match.id) return match.id;
    return generateBlockId();
  };

  for (const node of nodes) {
    if (node.type === 'heading') {
      const rawLevel = Number(node.attrs?.level ?? 1);
      const type =
        rawLevel === 3
          ? BLOCK_TYPES.HEADING_3
          : rawLevel === 2
            ? BLOCK_TYPES.HEADING_2
            : BLOCK_TYPES.HEADING_1;
      blocks.push({ id: takeId(type), type, content: escapeHtml(nodeText(node)), props: {} });
      continue;
    }
    if (node.type === 'bulletList' || node.type === 'orderedList') {
      const type =
        node.type === 'orderedList' ? BLOCK_TYPES.NUMBERED_LIST : BLOCK_TYPES.BULLET_LIST;
      for (const li of node.content ?? []) {
        blocks.push({ id: takeId(type), type, content: escapeHtml(nodeText(li)), props: {} });
      }
      continue;
    }
    if (node.type === 'blockquote') {
      const rawText = nodeText(node);
      const preserved = preservedCalloutProps.shift();
      blocks.push({
        id: preserved?.id ?? takeId(BLOCK_TYPES.QUOTE),
        type: preserved?.type ?? BLOCK_TYPES.QUOTE,
        content: escapeHtml(rawText),
        props: preserved?.props ? { ...preserved.props } : {},
      });
      continue;
    }
    if (node.type === 'codeBlock') {
      const language = typeof node.attrs?.language === 'string' ? node.attrs.language : 'plaintext';
      blocks.push({
        id: takeId(BLOCK_TYPES.CODE),
        type: BLOCK_TYPES.CODE,
        content: escapeHtml(nodeText(node)),
        props: { language },
      });
      continue;
    }
    if (node.type === 'horizontalRule') {
      blocks.push({
        id: takeId(BLOCK_TYPES.DIVIDER),
        type: BLOCK_TYPES.DIVIDER,
        content: '',
        props: {},
      });
      continue;
    }
    const text = nodeText(node);
    const checkMatch = /^\[([ xX])\]\s+(.*)$/.exec(text);
    if (checkMatch) {
      blocks.push({
        id: takeId(BLOCK_TYPES.CHECK_LIST),
        type: BLOCK_TYPES.CHECK_LIST,
        content: escapeHtml(checkMatch[2] ?? ''),
        props: { checked: checkMatch[1]?.toLowerCase() === 'x' },
      });
      continue;
    }
    const imgMatch = /^\[image:([^\]]*)\]\(([^)]+)\)$/.exec(text);
    if (imgMatch) {
      blocks.push({
        id: takeId(BLOCK_TYPES.IMAGE),
        type: BLOCK_TYPES.IMAGE,
        content: escapeHtml(imgMatch[1] ?? ''),
        props: { url: imgMatch[2] ?? '' },
      });
      continue;
    }
    blocks.push({
      id: takeId(BLOCK_TYPES.PARAGRAPH),
      type: BLOCK_TYPES.PARAGRAPH,
      content: escapeHtml(text),
      props: {},
    });
  }
  return blocks.length > 0 ? blocks : [createBlock(BLOCK_TYPES.PARAGRAPH, '')];
}
