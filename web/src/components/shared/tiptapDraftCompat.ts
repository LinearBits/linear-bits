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
