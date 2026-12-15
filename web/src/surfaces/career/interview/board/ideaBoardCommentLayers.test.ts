import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { addIdeaNote } from './ideaBoardDocument';
import {
  addThread,
  readAllComments,
  readComments,
  replyThread,
  threadDoc,
} from './ideaBoardComments';
import { moveBetweenLayers } from './ideaBoardPrivateLayer';

const host = { id: 'h', name: 'Host' };

describe('comments follow their card between layers', () => {
  it('a card made private takes its threads (and replies) out of the shared document', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    const card = addIdeaNote(shared, { x: 0, y: 0 }, 'Host', null, { title: 'Scorecard' })!;
    const other = addIdeaNote(shared, { x: 300, y: 0 }, 'Host', null, { title: 'Open' })!;
    const thread = addThread(shared, card, 'weak on graphs', host)!;
    replyThread(shared, thread, 'agreed', host);
    addThread(shared, other, 'shared remark', host);

    moveBetweenLayers(shared, local, { notes: [card] }, 'host');

    expect(readComments(shared).map((t) => t.text)).toEqual(['shared remark']);
    const moved = readComments(local);
    expect(moved).toHaveLength(1);
    expect(moved[0]).toMatchObject({ noteId: card, text: 'weak on graphs' });
    expect(moved[0]!.replies.map((r) => r.text)).toEqual(['agreed']);
    expect(threadDoc(thread, shared, local)).toBe(local);
    expect(readAllComments(shared, local)).toHaveLength(2);
  });

  it('sharing the card again brings its threads back to the room', () => {
    const shared = new Y.Doc();
    const local = new Y.Doc();
    const card = addIdeaNote(local, { x: 0, y: 0 }, 'Host', null, { title: 'Draft' })!;
    addThread(local, card, 'ready to share', host);

    moveBetweenLayers(local, shared, { notes: [card] }, null);

    expect(readComments(local)).toEqual([]);
    expect(readComments(shared).map((t) => t.text)).toEqual(['ready to share']);
  });
});
