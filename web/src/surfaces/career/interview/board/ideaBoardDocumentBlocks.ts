import * as Y from 'yjs';
import { plainTextFromBlocks } from '@linearbits/block-editor/serialize';
import type { Block } from '@linearbits/block-editor/types';
import { draftRawPlainText, isDraftRaw } from '@linearbits/draft-editor/raw';
import {
  IDEA_RICH_LIMIT,
  ideaBoardMaps,
  ideaBodyLimit,
  kind,
  noteBlocks,
  peerJson,
  replaceText,
} from './ideaBoardDocumentModel';
import { ideaPageFits as pageFitsInDoc } from './ideaBoardSize';

/** Blocks a page may hold (one per line of a note turned into a page). */
export const IDEA_PAGE_BLOCK_LIMIT = 120;

function parseBlocks(json: string): Block[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length > IDEA_PAGE_BLOCK_LIMIT) return null;
  const next = parsed.filter(
    (block): block is Block =>
      !!block &&
      typeof block.id === 'string' &&
      typeof block.type === 'string' &&
      typeof block.content === 'string',
  );
  if (next.length !== parsed.length || new Set(next.map((block) => block.id)).size !== next.length)
    return null;
  return next;
}

/**
 * Replace a text card's Draft.js content and mirror its plain text into
 * `body` (search, summaries, far zoom). An empty or unparsable document
 * clears the rich field and leaves `body` as it was.
 */
export function updateIdeaNoteRich(doc: Y.Doc, id: string, rawJson: string): void {
  const note = ideaBoardMaps(doc).notes.get(id);
  // Too big is refused whole: a cut-off Draft document is broken JSON, not a shorter note.
  if (!note || rawJson.length > IDEA_RICH_LIMIT) return;
  const raw = rawJson;
  const plain = raw ? draftRawPlainText(raw) : '';
  doc.transact(() => {
    if (!raw || (!plain && !isDraftRaw(raw))) {
      if (note.has('rich')) note.delete('rich');
      return;
    }
    let rich = note.get('rich');
    if (!(rich instanceof Y.Text)) {
      rich = new Y.Text();
      note.set('rich', rich);
    }
    replaceText(rich as Y.Text, raw);
    // The Draft document is now the source of truth; block-editor content
    // written earlier would otherwise keep overriding the plain mirror.
    if (note.has('blocks')) note.delete('blocks');
    if (note.has('blockOrder')) note.delete('blockOrder');
    const body = note.get('body');
    if (body instanceof Y.Text)
      replaceText(body, plain.slice(0, ideaBodyLimit(kind(note.get('kind')))));
  });
}

/**
 * Whether page `json` may replace card `id`'s page. Growing a page past its
 * cap, or the whole board past what the room keeps, is refused whole; an edit
 * that keeps or shrinks a page (a deletion) always fits.
 */
export function ideaPageFits(doc: Y.Doc, id: string, json: string, baseJson?: string): boolean {
  return pageFitsInDoc(doc, ideaBoardMaps(doc).notes, id, json, baseJson);
}

/**
 * False when the page or the board has no room for the edit (nothing is
 * written), so a caller tells the person without measuring the board again.
 */
export function updateIdeaNoteBlocks(
  doc: Y.Doc,
  id: string,
  json: string,
  baseJson?: string,
): boolean {
  const note = ideaBoardMaps(doc).notes.get(id);
  // A code card is written in its own body: a page written to it (a copy's)
  // would replace its code with the page's text cut at 4000 characters.
  if (!note || kind(note.get('kind')) === 'code') return true;
  if (!ideaPageFits(doc, id, json, baseJson)) return false;
  const next = parseBlocks(json);
  const base = baseJson === undefined ? null : parseBlocks(baseJson);
  if (!next || (baseJson !== undefined && !base)) return true;
  doc.transact(() => {
    if (note.has('rich')) note.delete('rich');
    const wasRich =
      note.get('blocks') instanceof Y.Map && note.get('blockOrder') instanceof Y.Array;
    let blocks = note.get('blocks');
    if (!(blocks instanceof Y.Map)) {
      blocks = new Y.Map<unknown>();
      note.set('blocks', blocks);
    }
    let order = note.get('blockOrder');
    if (!(order instanceof Y.Array)) {
      order = new Y.Array<string>();
      note.set('blockOrder', order);
    }
    const map = blocks as Y.Map<unknown>;
    const sequence = order as Y.Array<string>;
    const baseById = new Map(base?.map((block) => [block.id, block]));
    const ids = new Set(next.map((block) => block.id));
    for (const key of map.keys()) {
      if (!ids.has(key) && (!wasRich || !base || baseById.has(key))) map.delete(key);
    }
    for (const block of next) {
      let entry = map.get(block.id);
      const previous = wasRich ? baseById.get(block.id) : undefined;
      if (!entry && previous) continue;
      if (!(entry instanceof Y.Map)) {
        entry = new Y.Map<unknown>();
        (entry as Y.Map<unknown>).set('content', new Y.Text(block.content));
        map.set(block.id, entry);
      }
      const blockMap = entry as Y.Map<unknown>;
      if ((!previous || previous.type !== block.type) && blockMap.get('type') !== block.type)
        blockMap.set('type', block.type);
      const content = blockMap.get('content');
      if ((!previous || previous.content !== block.content) && content instanceof Y.Text)
        replaceText(content, block.content);
      const props = JSON.stringify(block.props ?? {});
      if (
        (!previous || JSON.stringify(previous.props ?? {}) !== props) &&
        peerJson(blockMap.get('props') ?? {}) !== props
      )
        blockMap.set('props', block.props ?? {});
    }
    const nextIds = next.map((block) => block.id).filter((blockId) => map.has(blockId));
    const baseIds = base?.map((block) => block.id) ?? [];
    const orderChanged = !wasRich || !base || nextIds.join('\u0000') !== baseIds.join('\u0000');
    if (orderChanged) {
      const mergedIds = [...nextIds];
      const currentIds = sequence.toArray();
      for (const [index, blockId] of currentIds.entries()) {
        if (baseById.has(blockId) || mergedIds.includes(blockId) || !map.has(blockId)) continue;
        const before = currentIds
          .slice(0, index)
          .reverse()
          .find((candidate) => mergedIds.includes(candidate));
        const after = currentIds
          .slice(index + 1)
          .find((candidate) => mergedIds.includes(candidate));
        const insertion = before
          ? mergedIds.indexOf(before) + 1
          : after
            ? mergedIds.indexOf(after)
            : mergedIds.length;
        mergedIds.splice(insertion, 0, blockId);
      }
      if (sequence.toArray().join('\u0000') !== mergedIds.join('\u0000')) {
        sequence.delete(0, sequence.length);
        sequence.insert(0, mergedIds);
      }
    }
    const plain = plainTextFromBlocks(JSON.stringify(noteBlocks(note, id, ''))).slice(0, 4000);
    const body = note.get('body');
    if (body instanceof Y.Text) replaceText(body, plain);
  });
  return true;
}
