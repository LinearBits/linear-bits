import type { JSONContent } from '@tiptap/core';

export interface DraftRawStyleRangeLike {
  offset: number;
  length: number;
  style: string;
}

export interface DraftRawEntityRangeLike {
  offset: number;
  length: number;
  key: number | string;
}

export interface DraftRawBlockLike {
  type: string;
  text: string;
  inlineStyleRanges?: DraftRawStyleRangeLike[];
  entityRanges?: DraftRawEntityRangeLike[];
}

export interface DraftRawEntityLike {
  type: string;
  data?: Record<string, unknown>;
}

export interface DraftRawLike {
  blocks: DraftRawBlockLike[];
  entityMap?: Record<string, DraftRawEntityLike>;
}

export interface TiptapBlockCommand {
  id: string;
  label: string;
  description: string;
  keywords: string[];
}

/**
 * Slash-menu catalog matching `@linearbits/block-editor`'s Notion-style block UX.
 */
export const TIPTAP_BLOCK_COMMANDS: readonly TiptapBlockCommand[] = Object.freeze([
  { id: 'paragraph', label: 'Paragraph', description: 'Plain text block', keywords: ['text', 'p'] },
  {
    id: 'heading1',
    label: 'Heading 1',
    description: 'Large section title',
    keywords: ['h1', 'title'],
  },
  {
    id: 'heading2',
    label: 'Heading 2',
    description: 'Medium subsection heading',
    keywords: ['h2', 'subtitle'],
  },
  {
    id: 'heading3',
    label: 'Heading 3',
    description: 'Small heading',
    keywords: ['h3', 'sub'],
  },
  {
    id: 'bulletList',
    label: 'Bullet list',
    description: 'Unordered list items',
    keywords: ['ul', 'bullets', 'list'],
  },
  {
    id: 'orderedList',
    label: 'Numbered list',
    description: 'Ordered step list',
    keywords: ['ol', 'numbers', 'steps'],
  },
  {
    id: 'codeBlock',
    label: 'Code block',
    description: 'Monospace snippet',
    keywords: ['code', 'pre', 'snippet'],
  },
  {
    id: 'blockquote',
    label: 'Quote',
    description: 'Indented callout quote',
    keywords: ['quote', 'callout'],
  },
  {
    id: 'horizontalRule',
    label: 'Divider',
    description: 'Horizontal rule',
    keywords: ['hr', 'line', 'divider'],
  },
]);

function safeLinkHref(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (/^(?:https?:\/\/|mailto:|\/(?!\/)|#)/i.test(trimmed)) return trimmed;
  return null;
}

const DRAFT_STYLE_TO_MARK: Record<string, string> = {
  BOLD: 'bold',
  ITALIC: 'italic',
  UNDERLINE: 'underline',
  STRIKETHROUGH: 'strike',
  CODE: 'code',
};

function buildInlineNodes(
  block: DraftRawBlockLike,
  entityMap: Record<string, DraftRawEntityLike>,
): JSONContent[] {
  const text = block.text ?? '';
  if (!text) return [];

  const points = new Set<number>([0, text.length]);
  for (const range of block.inlineStyleRanges ?? []) {
    if (range.length <= 0) continue;
    points.add(Math.max(0, Math.min(text.length, range.offset)));
    points.add(Math.max(0, Math.min(text.length, range.offset + range.length)));
  }
  for (const range of block.entityRanges ?? []) {
    if (range.length <= 0) continue;
    points.add(Math.max(0, Math.min(text.length, range.offset)));
    points.add(Math.max(0, Math.min(text.length, range.offset + range.length)));
  }

  const cuts = [...points].sort((a, b) => a - b);
  const nodes: JSONContent[] = [];

  for (let i = 0; i < cuts.length - 1; i++) {
    const start = cuts[i]!;
    const end = cuts[i + 1]!;
    if (end <= start) continue;
    const segment = text.slice(start, end);
    const marks: Array<{ type: string; attrs?: Record<string, unknown> }> = [];
    const seen = new Set<string>();

    for (const range of block.inlineStyleRanges ?? []) {
      if (range.offset <= start && range.offset + range.length >= end) {
        const markType = DRAFT_STYLE_TO_MARK[range.style];
        if (markType && !seen.has(markType)) {
          seen.add(markType);
          marks.push({ type: markType });
        }
      }
    }

    for (const range of block.entityRanges ?? []) {
      if (range.offset <= start && range.offset + range.length >= end) {
        const entity = entityMap[String(range.key)];
        if (entity?.type === 'LINK') {
          const href = safeLinkHref(entity.data?.url ?? entity.data?.href);
          if (href && !seen.has('link')) {
            seen.add('link');
            marks.push({ type: 'link', attrs: { href } });
          }
        }
      }
    }

    nodes.push(
      marks.length > 0 ? { type: 'text', text: segment, marks } : { type: 'text', text: segment },
    );
  }

  return nodes;
}

/**
 * Convert legacy Draft.js raw content JSON (or a plain text fallback) into a
 * ProseMirror/Tiptap `JSONContent` document without importing `draft-js`.
 */
export function draftRawToTiptapDoc(input: string): JSONContent {
  if (!input || !input.trim()) {
    return { type: 'doc', content: [{ type: 'paragraph' }] };
  }

  let parsed: DraftRawLike | null = null;
  try {
    const raw = JSON.parse(input) as unknown;
    if (
      raw &&
      typeof raw === 'object' &&
      !Array.isArray(raw) &&
      Array.isArray((raw as DraftRawLike).blocks)
    ) {
      parsed = raw as DraftRawLike;
    }
  } catch {
    parsed = null;
  }

  if (!parsed) {
    const paragraphs: JSONContent[] = input
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) =>
        line
          ? { type: 'paragraph', content: [{ type: 'text', text: line }] }
          : { type: 'paragraph' },
      );
    return { type: 'doc', content: paragraphs.length > 0 ? paragraphs : [{ type: 'paragraph' }] };
  }

  const entityMap = parsed.entityMap ?? {};
  const content: JSONContent[] = [];
  let pendingList: { type: 'bulletList' | 'orderedList'; items: JSONContent[] } | null = null;

  const flushList = () => {
    if (!pendingList) return;
    content.push({ type: pendingList.type, content: pendingList.items });
    pendingList = null;
  };

  for (const block of parsed.blocks) {
    const inline = buildInlineNodes(block, entityMap);
    const paragraph: JSONContent =
      inline.length > 0 ? { type: 'paragraph', content: inline } : { type: 'paragraph' };

    if (block.type === 'unordered-list-item' || block.type === 'ordered-list-item') {
      const listType = block.type === 'ordered-list-item' ? 'orderedList' : 'bulletList';
      if (!pendingList || pendingList.type !== listType) {
        flushList();
        pendingList = { type: listType, items: [] };
      }
      pendingList.items.push({ type: 'listItem', content: [paragraph] });
      continue;
    }

    flushList();

    switch (block.type) {
      case 'header-one':
        content.push({
          type: 'heading',
          attrs: { level: 1 },
          ...(inline.length > 0 ? { content: inline } : {}),
        });
        break;
      case 'header-two':
        content.push({
          type: 'heading',
          attrs: { level: 2 },
          ...(inline.length > 0 ? { content: inline } : {}),
        });
        break;
      case 'header-three':
      case 'header-four':
      case 'header-five':
      case 'header-six':
        content.push({
          type: 'heading',
          attrs: { level: 3 },
          ...(inline.length > 0 ? { content: inline } : {}),
        });
        break;
      case 'blockquote':
        content.push({ type: 'blockquote', content: [paragraph] });
        break;
      case 'code-block':
        content.push({
          type: 'codeBlock',
          ...(block.text ? { content: [{ type: 'text', text: block.text }] } : {}),
        });
        break;
      default:
        content.push(paragraph);
        break;
    }
  }

  flushList();
  return { type: 'doc', content: content.length > 0 ? content : [{ type: 'paragraph' }] };
}

function nodeToText(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  if (!Array.isArray(node.content)) return '';
  const inner = node.content.map(nodeToText);
  if (
    node.type === 'doc' ||
    node.type === 'bulletList' ||
    node.type === 'orderedList' ||
    node.type === 'blockquote'
  ) {
    return inner.join('\n');
  }
  return inner.join('');
}

/** Extract plain text lines from a Tiptap/ProseMirror `JSONContent` document. */
export function tiptapDocToPlainText(doc: JSONContent | null | undefined): string {
  if (!doc) return '';
  return nodeToText(doc);
}

const MARK_TO_DRAFT_STYLE: Readonly<Record<string, string>> = {
  bold: 'BOLD',
  italic: 'ITALIC',
  underline: 'UNDERLINE',
  strike: 'STRIKETHROUGH',
  code: 'CODE',
};

const HEADING_LEVEL_TO_DRAFT_BLOCK: Readonly<Record<number, string>> = {
  1: 'header-one',
  2: 'header-two',
  3: 'header-three',
  4: 'header-four',
  5: 'header-five',
  6: 'header-six',
};

interface SerializedInline {
  text: string;
  inlineStyleRanges: DraftRawStyleRangeLike[];
  entityRanges: DraftRawEntityRangeLike[];
}

function appendMergedStyle(
  ranges: DraftRawStyleRangeLike[],
  offset: number,
  length: number,
  style: string,
): void {
  const prev = ranges.findLast((item) => item.style === style);
  if (prev && prev.offset + prev.length === offset) {
    prev.length += length;
    return;
  }
  ranges.push({ offset, length, style });
}

function appendMergedEntity(
  ranges: DraftRawEntityRangeLike[],
  offset: number,
  length: number,
  key: string,
): void {
  const prev = ranges.findLast((item) => String(item.key) === key);
  if (prev && prev.offset + prev.length === offset) {
    prev.length += length;
    return;
  }
  ranges.push({ offset, length, key });
}

function serializeInlineContent(
  nodes: readonly JSONContent[] | undefined,
  entityMap: Record<string, DraftRawEntityLike & { mutability?: string }>,
  urlToKey: Map<string, string>,
  nextKey: { value: number },
): SerializedInline {
  let text = '';
  let cpOffset = 0;
  const inlineStyleRanges: DraftRawStyleRangeLike[] = [];
  const entityRanges: DraftRawEntityRangeLike[] = [];

  const visit = (list: readonly JSONContent[] | undefined): void => {
    if (!list) return;
    for (const node of list) {
      if (node.type === 'hardBreak') {
        text += '\n';
        cpOffset += 1;
        continue;
      }
      if (node.type !== 'text') {
        if (Array.isArray(node.content)) visit(node.content);
        continue;
      }
      const segment = node.text ?? '';
      if (!segment) continue;
      const cpLen = Array.from(segment).length;
      for (const mark of node.marks ?? []) {
        const draftStyle = MARK_TO_DRAFT_STYLE[mark.type];
        if (draftStyle) {
          appendMergedStyle(inlineStyleRanges, cpOffset, cpLen, draftStyle);
          continue;
        }
        if (mark.type === 'link') {
          const href = safeLinkHref(mark.attrs?.href);
          if (!href) continue;
          let key = urlToKey.get(href);
          if (!key) {
            key = String(nextKey.value++);
            urlToKey.set(href, key);
            entityMap[key] = { type: 'LINK', mutability: 'MUTABLE', data: { url: href } };
          }
          appendMergedEntity(entityRanges, cpOffset, cpLen, key);
        }
      }
      text += segment;
      cpOffset += cpLen;
    }
  };

  visit(nodes);
  return { text, inlineStyleRanges, entityRanges };
}

/**
 * Convert a ProseMirror/Tiptap `JSONContent` document back into Draft.js raw JSON
 * so live IdeaBoard cards, session notes, and readonly `DraftRawView` keep the exact
 * DraftRaw persistence contract without importing `draft-js`.
 */
export function tiptapDocToDraftRaw(doc: JSONContent | null | undefined): string {
  const blocks: Array<
    DraftRawBlockLike & { key: string; depth: number; data: Record<string, unknown> }
  > = [];
  const entityMap: Record<string, DraftRawEntityLike & { mutability?: string }> = {};
  const urlToKey = new Map<string, string>();
  const nextKey = { value: 0 };

  const pushInlineBlock = (
    type: string,
    inlineNodes: readonly JSONContent[] | undefined,
    depth = 0,
  ) => {
    const serialized = serializeInlineContent(inlineNodes, entityMap, urlToKey, nextKey);
    blocks.push({
      key: `b${blocks.length}`,
      type,
      text: serialized.text,
      depth: Math.max(0, Math.min(4, depth)),
      inlineStyleRanges: serialized.inlineStyleRanges,
      entityRanges: serialized.entityRanges,
      data: {},
    });
  };

  const pushList = (node: JSONContent, draftType: string, depth: number): void => {
    for (const item of node.content ?? []) {
      if (item.type !== 'listItem') continue;
      const inlineNodes: JSONContent[] = [];
      const nestedLists: JSONContent[] = [];
      for (const child of item.content ?? []) {
        if (child.type === 'bulletList' || child.type === 'orderedList') {
          nestedLists.push(child);
        } else if (Array.isArray(child.content)) {
          inlineNodes.push(...child.content);
        } else if (child.type === 'text') {
          inlineNodes.push(child);
        }
      }
      pushInlineBlock(draftType, inlineNodes, depth);
      for (const nested of nestedLists) {
        pushList(
          nested,
          nested.type === 'orderedList' ? 'ordered-list-item' : 'unordered-list-item',
          depth + 1,
        );
      }
    }
  };

  for (const node of doc?.content ?? []) {
    switch (node.type) {
      case 'heading': {
        const level = typeof node.attrs?.level === 'number' ? node.attrs.level : 1;
        pushInlineBlock(HEADING_LEVEL_TO_DRAFT_BLOCK[level] ?? 'header-one', node.content);
        break;
      }
      case 'bulletList':
        pushList(node, 'unordered-list-item', 0);
        break;
      case 'orderedList':
        pushList(node, 'ordered-list-item', 0);
        break;
      case 'codeBlock':
        pushInlineBlock('code-block', node.content);
        break;
      case 'blockquote': {
        const children = node.content ?? [];
        const hasBlockChildren = children.some((child) => child.type !== 'text');
        if (!hasBlockChildren) {
          pushInlineBlock('blockquote', children);
        } else {
          for (const child of children) {
            pushInlineBlock('blockquote', child.content ?? [child]);
          }
        }
        break;
      }
      case 'horizontalRule':
        pushInlineBlock('unstyled', [{ type: 'text', text: '---' }]);
        break;
      case 'paragraph':
      default:
        pushInlineBlock('unstyled', node.content);
        break;
    }
  }

  if (blocks.length === 0) {
    pushInlineBlock('unstyled', []);
  }

  return JSON.stringify({ blocks, entityMap });
}
