import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  addThread,
  commentsMap,
  mentionsFor,
  openThreadCounts,
  parseMentions,
  pruneOrphanThreads,
  readComments,
  savedThreads,
  removeThread,
  replyThread,
  setThreadResolved,
} from './ideaBoardComments';
import { addIdeaNote, ideaBoardMaps } from './ideaBoardDocument';

const ada = { id: 'ada', name: 'Ada Lovelace' };
const bea = { id: 'bea', name: 'Bea' };
const roster = [ada, bea, { id: 'ad', name: 'Ada' }];

describe('card comments', () => {
  it('parses @mentions against the roster, longest name first', () => {
    expect(parseMentions('cc @Ada Lovelace and @bea, thanks', roster).sort()).toEqual([
      'ada',
      'bea',
    ]);
    expect(parseMentions('@Ada please', roster)).toEqual(['ad']);
    expect(parseMentions('mail ada@example.com', roster)).toEqual([]);
    expect(parseMentions('@Beatrice', roster)).toEqual([]);
  });

  it('threads, replies, resolves and counts open threads per card', () => {
    const doc = new Y.Doc();
    const id = addThread(doc, 'card-1', '  Is this @Bea’s?  ', ada, roster, 100)!;
    expect(id).toBeTruthy();
    replyThread(doc, id, 'Yes, mine', bea, roster, 200);
    let [thread] = readComments(doc);
    expect(thread).toMatchObject({
      noteId: 'card-1',
      text: 'Is this @Bea’s?',
      authorName: 'Ada Lovelace',
      mentions: ['bea'],
      resolved: false,
    });
    expect(thread!.replies.map((reply) => reply.text)).toEqual(['Yes, mine']);
    expect(openThreadCounts(readComments(doc)).get('card-1')).toBe(1);

    setThreadResolved(doc, id, true, bea);
    [thread] = readComments(doc);
    expect(thread).toMatchObject({ resolved: true, resolvedBy: 'Bea' });
    expect(openThreadCounts(readComments(doc)).size).toBe(0);

    // A new reply reopens it.
    replyThread(doc, id, 'One more thing', ada, roster, 300);
    expect(readComments(doc)[0]!.resolved).toBe(false);
  });

  it('only the author (or a host) deletes a thread', () => {
    const doc = new Y.Doc();
    const id = addThread(doc, 'card-1', 'Mine', ada)!;
    expect(removeThread(doc, id, bea)).toBe(false);
    expect(readComments(doc)).toHaveLength(1);
    expect(removeThread(doc, id, bea, true)).toBe(true);
    expect(readComments(doc)).toHaveLength(0);
  });

  it('two people replying at once both land', () => {
    const one = new Y.Doc();
    const two = new Y.Doc();
    const id = addThread(one, 'card-1', 'Start', ada)!;
    Y.applyUpdate(two, Y.encodeStateAsUpdate(one));
    replyThread(one, id, 'From Ada', ada);
    replyThread(two, id, 'From Bea', bea);
    Y.applyUpdate(one, Y.encodeStateAsUpdate(two));
    Y.applyUpdate(two, Y.encodeStateAsUpdate(one));
    const texts = readComments(one)[0]!
      .replies.map((reply) => reply.text)
      .sort();
    expect(texts).toEqual(['From Ada', 'From Bea']);
    expect(readComments(two)[0]!.replies).toHaveLength(2);
  });

  it('stays out of the board’s undo history', () => {
    const doc = new Y.Doc();
    const maps = ideaBoardMaps(doc);
    const undo = new Y.UndoManager([maps.notes, maps.sections, maps.links]);
    addIdeaNote(doc, { x: 0, y: 0 }, 'Ada');
    addThread(doc, 'card-1', 'A comment', ada);
    undo.undo();
    expect(readComments(doc)).toHaveLength(1);
  });

  it('finds comments that mention me, not my own', () => {
    const doc = new Y.Doc();
    const id = addThread(doc, 'card-1', 'hey @Bea', ada, roster)!;
    replyThread(doc, id, 'note to self @Bea', bea, roster);
    const mine = mentionsFor(readComments(doc), 'bea');
    expect(mine.map((item) => item.comment.text)).toEqual(['hey @Bea']);
  });

  it('refuses empty text', () => {
    const doc = new Y.Doc();
    expect(addThread(doc, 'card-1', '   ', ada)).toBeNull();
    expect(readComments(doc)).toEqual([]);
  });

  it('prunes threads of deleted cards, so a full board takes new comments again', () => {
    const doc = new Y.Doc();
    const card = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada')!;
    for (let i = 0; i < 400; i++) expect(addThread(doc, `gone-${i}`, 'old', ada)).not.toBeNull();
    const kept = addThread(doc, card, 'still here', ada);
    expect(kept).toBeNull();
    const live = (id: string) => ideaBoardMaps(doc).notes.has(id);
    expect(pruneOrphanThreads(doc, live)).toBe(400);
    expect(addThread(doc, card, 'now it lands', ada)).not.toBeNull();
    expect(readComments(doc).map((thread) => thread.text)).toEqual(['now it lands']);
  });

  it('reads a peer’s out-of-range timestamp as 0 instead of an invalid date', () => {
    const doc = new Y.Doc();
    const id = addThread(doc, 'card-1', 'hello', ada)!;
    (commentsMap(doc).get(id) as Y.Map<unknown>).set('at', 1e20);
    const [thread] = readComments(doc);
    expect(thread!.at).toBe(0);
    expect(() => new Date(thread!.at).toISOString()).not.toThrow();
    expect(savedThreads([{ id: 'x', noteId: 'n', text: 'hi', at: -5, replies: [] }])[0]!.at).toBe(
      0,
    );
  });
});
