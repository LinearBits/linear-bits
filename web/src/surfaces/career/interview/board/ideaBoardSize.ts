import * as Y from 'yjs';
import { IDEA_PAGE_LIMIT, noteBlocks } from './ideaBoardDocumentModel';

/**
 * What the room server keeps per board document (`HOCUSPOCUS_MAX_DOCUMENT_BYTES`,
 * 8 MiB by default), less headroom: past it the room stops saving the board.
 */
export const IDEA_BOARD_BYTES_LIMIT = 7_500_000;
const utf8Encoder = new TextEncoder();

/** Whether the board stays under what the room keeps after growing by `grow` bytes. */
export function boardHasRoom(doc: Y.Doc, grow: number): boolean {
  return grow <= 0 || Y.encodeStateAsUpdate(doc).byteLength + grow <= IDEA_BOARD_BYTES_LIMIT;
}

/**
 * Whether page `json` may replace card `id`'s page. Growing a page past its
 * cap, or the whole board past what the room keeps, is refused whole; an edit
 * that keeps or shrinks a page (a deletion) always fits.
 */
export function ideaPageFits(
  doc: Y.Doc,
  notes: Y.Map<Y.Map<unknown>>,
  id: string,
  json: string,
  baseJson?: string,
): boolean {
  const note = notes.get(id);
  if (!note) return true;
  const nextBytes = utf8Encoder.encode(json).byteLength;
  const previous = Math.max(
    baseJson ? utf8Encoder.encode(baseJson).byteLength : 0,
    utf8Encoder.encode(JSON.stringify(noteBlocks(note, id, ''))).byteLength,
  );
  if (nextBytes <= previous) return true;
  if (nextBytes > IDEA_PAGE_LIMIT) return false;
  return boardHasRoom(doc, nextBytes - previous);
}
