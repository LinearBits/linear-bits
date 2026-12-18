import { BLOCK_TYPES } from './constants';
import type { Block } from './types';
import { createBlock } from './utils';

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntity(entity: string, body: string): string {
  if (body.startsWith('#')) {
    const code = /^#x/i.test(body) ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff
      ? String.fromCodePoint(code)
      : entity;
  }
  return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
}

/** `&lt;b&gt;` as the text `<b>`; tags are left as they are. */
export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, decodeEntity);
}

/**
 * Block content is the editable's innerHTML, so the text `a < b && c` is stored
 * as `a &lt; b &amp;&amp; c`. Decoded in one pass: `&amp;lt;` is the text `&lt;`.
 */
export function stripHtml(value: string): string {
  return decodeHtmlEntities(value.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')).trim();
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

/**
 * The callout renderer reads `props.type`. Legacy notes carry a colour instead,
 * on the block (scripts) or in props; earlier loads also saved the result as
 * `props.calloutType`, which nothing reads.
 */
function legacyCalloutType(raw: Block): string | undefined {
  if (typeof raw.props?.type === 'string' && raw.props.type) return undefined;
  if (typeof raw.props?.calloutType === 'string' && raw.props.calloutType) {
    return raw.props.calloutType;
  }
  const color = raw.props?.calloutColor ?? raw.calloutColor;
  return typeof color === 'string' ? calloutTypeFromColor(color) : undefined;
}

function normalizeEditorBlock(raw: Block): Block {
  const normalizedType = Object.prototype.hasOwnProperty.call(LEGACY_BLOCK_TYPE_MAP, raw.type)
    ? (LEGACY_BLOCK_TYPE_MAP[raw.type] ?? raw.type)
    : raw.type;
  const resolvedChecked =
    typeof raw.props?.checked === 'boolean'
      ? raw.props.checked
      : typeof raw.checked === 'boolean'
        ? raw.checked
        : undefined;
  const needsCheckedSync =
    resolvedChecked !== undefined &&
    (raw.checked !== resolvedChecked || raw.props?.checked !== resolvedChecked);
  const calloutType = normalizedType === BLOCK_TYPES.CALLOUT ? legacyCalloutType(raw) : undefined;
  // Content is markup every reader calls string methods on; a peer's `5` or `{}` threw there.
  const badContent = raw.content !== undefined && typeof raw.content !== 'string';
  if (normalizedType === raw.type && !needsCheckedSync && !calloutType && !badContent) {
    return raw;
  }
  const nextProps =
    needsCheckedSync || calloutType
      ? {
          ...raw.props,
          ...(needsCheckedSync ? { checked: resolvedChecked } : {}),
          ...(calloutType ? { type: calloutType } : {}),
        }
      : raw.props;
  return {
    ...raw,
    type: normalizedType,
    ...(badContent
      ? {
          content:
            typeof raw.content === 'number' || typeof raw.content === 'boolean'
              ? String(raw.content)
              : '',
        }
      : {}),
    ...(resolvedChecked !== undefined ? { checked: resolvedChecked } : {}),
    ...(nextProps !== raw.props ? { props: nextProps } : {}),
  };
}

function isBlockShape(value: unknown): value is Block {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { type?: unknown }).type === 'string'
  );
}

/**
 * A repeated id (a peer merge, a hand-edited import) makes two blocks one to
 * React keys, drag and drop and every by-id edit. Later copies get an id derived
 * from the first, so parsing the same JSON again yields the same blocks.
 */
function withUniqueIds(blocks: Block[]): Block[] {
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

/**
 * Anything that is not a block array is a legacy plain-text note, even when the
 * text happens to parse as JSON (`42`, `true`, `"hi"`, `null`): loading it as an
 * empty block would let the next save overwrite the note.
 */
export function blocksFromJson(json: string): Block[] {
  if (!json.trim()) return [createBlock()];
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    parsed = undefined;
  }
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) return [createBlock()];
    if (parsed.every(isBlockShape)) return withUniqueIds(parsed.map(normalizeEditorBlock));
  }
  // One paragraph per line: a paragraph draws a newline as a space.
  return json
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => createBlock(BLOCK_TYPES.PARAGRAPH, escapeHtml(line)));
}

export function plainTextFromBlocks(json: string): string {
  return blocksFromJson(json)
    .map((block) => stripHtml(block.content || ''))
    .filter(Boolean)
    .join('\n');
}

export function blocksJsonFromPlain(text: string): string {
  const lines = text.length ? text.split('\n') : [''];
  return JSON.stringify(lines.map((line) => createBlock(BLOCK_TYPES.PARAGRAPH, escapeHtml(line))));
}
