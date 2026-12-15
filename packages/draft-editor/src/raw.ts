/**
 * Draft.js raw content without draft-js: the shape `convertToRaw` produces
 * (`{ blocks: [{ key, type, text, inlineStyleRanges, entityRanges, depth }],
 * entityMap }`), parsed and built by hand so the board document, the clipboard
 * and card previews never load the editor bundle.
 */

interface DraftRawStyleRange {
  offset: number;
  length: number;
  style: string;
}

interface DraftRawEntityRange {
  offset: number;
  length: number;
  key: number | string;
}

export interface DraftRawBlock {
  key: string;
  type: string;
  text: string;
  depth: number;
  inlineStyleRanges: DraftRawStyleRange[];
  entityRanges: DraftRawEntityRange[];
  data?: Record<string, unknown> | undefined;
}

interface DraftRawEntity {
  type: string;
  mutability: string;
  data?: Record<string, unknown> | undefined;
}

export interface DraftRaw {
  blocks: DraftRawBlock[];
  entityMap: Record<string, DraftRawEntity>;
}

const finite = (value: unknown, fallback = 0) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

function block(value: unknown, index: number): DraftRawBlock | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const text = typeof raw.text === 'string' ? raw.text : '';
  return {
    key: typeof raw.key === 'string' && raw.key ? raw.key : `b${index}`,
    type: typeof raw.type === 'string' && raw.type ? raw.type : 'unstyled',
    text,
    depth: Math.max(0, Math.min(4, Math.floor(finite(raw.depth)))),
    inlineStyleRanges: Array.isArray(raw.inlineStyleRanges)
      ? raw.inlineStyleRanges
          .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
          .map((item) => ({
            offset: Math.max(0, Math.floor(finite(item.offset))),
            length: Math.max(0, Math.floor(finite(item.length))),
            style: typeof item.style === 'string' ? item.style : '',
          }))
          .filter((item) => item.style && item.length > 0)
      : [],
    // Each range reads its key from its own entry: indexing the unfiltered list
    // after dropping a malformed entry threw on a null, or took a neighbour's key.
    entityRanges: Array.isArray(raw.entityRanges)
      ? raw.entityRanges
          .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
          .map((item) => ({
            offset: Math.max(0, Math.floor(finite(item.offset))),
            length: Math.max(0, Math.floor(finite(item.length))),
            key: typeof item.key === 'number' || typeof item.key === 'string' ? item.key : 0,
          }))
      : [],
    data:
      raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
        ? (raw.data as Record<string, unknown>)
        : undefined,
  };
}

/** Parse raw JSON into a well-formed document, or null when it is not one. */
export function parseDraftRaw(json: string): DraftRaw | null {
  if (!json || !json.trim()) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const raw = parsed as Record<string, unknown>;
  if (!Array.isArray(raw.blocks)) return null;
  const blocks = raw.blocks.map(block).filter((item): item is DraftRawBlock => item !== null);
  const entityMap: Record<string, DraftRawEntity> = {};
  if (raw.entityMap && typeof raw.entityMap === 'object' && !Array.isArray(raw.entityMap)) {
    for (const [key, entity] of Object.entries(raw.entityMap as Record<string, unknown>)) {
      if (!entity || typeof entity !== 'object') continue;
      const item = entity as Record<string, unknown>;
      entityMap[key] = {
        type: typeof item.type === 'string' ? item.type : 'UNKNOWN',
        mutability: typeof item.mutability === 'string' ? item.mutability : 'MUTABLE',
        data:
          item.data && typeof item.data === 'object' && !Array.isArray(item.data)
            ? (item.data as Record<string, unknown>)
            : undefined,
      };
    }
  }
  return { blocks, entityMap };
}

export function isDraftRaw(json: string): boolean {
  return parseDraftRaw(json) !== null;
}

/** The document's text, one line per block (what `getPlainText('\n')` returns). */
export function draftRawPlainText(json: string): string {
  const raw = parseDraftRaw(json);
  if (!raw) return '';
  return raw.blocks.map((item) => item.text).join('\n');
}

let keySeed = 0;
const key = () => `k${(keySeed++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** A raw document with one unstyled block per line of `text` (no editor needed). */
export function draftRawFromPlainText(text: string): string {
  const lines = text.length ? text.split('\n') : [''];
  return JSON.stringify({
    blocks: lines.map((line) => ({
      key: key(),
      type: 'unstyled',
      text: line,
      depth: 0,
      inlineStyleRanges: [],
      entityRanges: [],
      data: {},
    })),
    entityMap: {},
  });
}

/** Whether the document has any text at all. */
export function isDraftRawEmpty(json: string): boolean {
  return !draftRawPlainText(json).trim();
}

/** Rewrite the text of one block, keeping styles that still fit. */
export function replaceDraftBlockText(json: string, blockKey: string, text: string): string {
  const raw = parseDraftRaw(json);
  if (!raw) return json;
  const cpLen = Array.from(text).length;
  return JSON.stringify({
    ...raw,
    blocks: raw.blocks.map((item) =>
      item.key !== blockKey
        ? item
        : {
            ...item,
            text,
            inlineStyleRanges: item.inlineStyleRanges.filter(
              (range) => range.offset + range.length <= cpLen,
            ),
            entityRanges: item.entityRanges.filter(
              (range) => range.offset + range.length <= cpLen,
            ),
          },
    ),
  });
}
