import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  addStudyCard,
  addStudyPost,
  addStudyProblem,
  readStudyBoard,
  removeStudyPost,
  removeStudyProblem,
  shareStudyBoard,
  STUDY_BOARD_LIMITS,
  studyBoardMaps,
  toggleStudyReaction,
  updateStudyCard,
  updateStudyProblem,
  updateStudyProblemNotes,
} from './studyBoardDocument';

describe('shared study board document', () => {
  it('merges problems, memory cards, and discussion across peers', () => {
    const host = new Y.Doc();
    const peer = new Y.Doc();
    addStudyProblem(host, { id: 'two-sum', title: 'Two Sum', difficulty: 'Easy' }, 'Amina');
    const cardId = addStudyCard(host, 'Amina');
    updateStudyCard(host, cardId, 'front', 'What makes this linear?');
    addStudyPost(host, 'Use a map of values already seen.', 'Amina', 'two-sum');

    Y.applyUpdate(peer, Y.encodeStateAsUpdate(host));
    expect(readStudyBoard(peer)).toMatchObject({
      problems: [{ id: 'two-sum', title: 'Two Sum' }],
      cards: [{ id: cardId, front: 'What makes this linear?', back: '' }],
      posts: [{ text: 'Use a map of values already seen.', problemId: 'two-sum' }],
    });

    updateStudyCard(peer, cardId, 'back', 'Each element is visited once.');
    addStudyPost(peer, 'We can test duplicate values too.', 'Leo', 'two-sum');
    Y.applyUpdate(host, Y.encodeStateAsUpdate(peer, Y.encodeStateVector(host)));
    expect(readStudyBoard(host).cards[0]?.back).toBe('Each element is visited once.');
    expect(readStudyBoard(host).posts).toHaveLength(2);

    removeStudyProblem(host, 'two-sum');
    Y.applyUpdate(peer, Y.encodeStateAsUpdate(host, Y.encodeStateVector(peer)));
    expect(readStudyBoard(peer).problems).toHaveLength(0);
    host.destroy();
    peer.destroy();
  });

  it('keeps both peers’ first progress edits on a problem they added at once', () => {
    const host = new Y.Doc();
    const peer = new Y.Doc();
    const problem = { id: 'bfs', title: 'Shortest Path', difficulty: 'Medium' };
    addStudyProblem(host, problem, 'Amina');
    addStudyProblem(peer, problem, 'Leo');
    updateStudyProblem(host, 'bfs', { status: 'working' });
    updateStudyProblem(peer, 'bfs', { assignee: 'Leo', priority: 'focus' });

    Y.applyUpdate(peer, Y.encodeStateAsUpdate(host, Y.encodeStateVector(peer)));
    Y.applyUpdate(host, Y.encodeStateAsUpdate(peer, Y.encodeStateVector(host)));
    for (const doc of [host, peer])
      expect(readStudyBoard(doc).problems).toMatchObject([
        { id: 'bfs', status: 'working', assignee: 'Leo', priority: 'focus' },
      ]);
    host.destroy();
    peer.destroy();
  });

  it('records who wrote a card or post, so two same-named guests stay two', () => {
    const doc = new Y.Doc();
    addStudyCard(doc, 'Guest', undefined, 'peer-a');
    addStudyPost(doc, 'Hi', 'Guest', undefined, undefined, 'peer-b');
    const board = readStudyBoard(doc);
    expect(board.cards[0]).toMatchObject({ author: 'Guest', authorId: 'peer-a' });
    expect(board.posts[0]).toMatchObject({ author: 'Guest', authorId: 'peer-b' });
    doc.destroy();
  });

  it('re-homes a removed problem’s cards and threads to the whole session', () => {
    const doc = new Y.Doc();
    addStudyProblem(doc, { id: 'bfs', title: 'BFS', difficulty: 'Easy' }, 'Amina');
    addStudyCard(doc, 'Amina', { problemId: 'bfs', front: 'Why a queue?' });
    addStudyPost(doc, 'Distance order', 'Amina', 'bfs');
    removeStudyProblem(doc, 'bfs');
    const board = readStudyBoard(doc);
    expect(board.cards).toHaveLength(1);
    expect(board.cards[0]?.problemId).toBeUndefined();
    expect(board.posts).toHaveLength(1);
    expect(board.posts[0]?.problemId).toBeUndefined();
    doc.destroy();
  });

  it('lets a post’s author or a moderator remove it, with its reactions', () => {
    const doc = new Y.Doc();
    const leo = { id: 'leo', name: 'Leo' };
    const amina = { id: 'amina', name: 'Amina' };
    addStudyPost(doc, 'oops, a secret', 'Leo', undefined, undefined, leo.id);
    const postId = readStudyBoard(doc).posts[0]!.id;
    toggleStudyReaction(doc, postId, '👍', amina);
    removeStudyPost(doc, postId, amina, false);
    expect(readStudyBoard(doc).posts).toHaveLength(1);
    removeStudyPost(doc, postId, leo, false);
    expect(readStudyBoard(doc)).toMatchObject({ posts: [], reactions: [] });

    addStudyPost(doc, 'another', 'Leo', undefined, undefined, leo.id);
    removeStudyPost(doc, readStudyBoard(doc).posts[0]!.id, amina, true);
    expect(readStudyBoard(doc).posts).toHaveLength(0);
    doc.destroy();
  });

  it('records who claimed a problem by id, and a typed owner as nobody’s claim', () => {
    const doc = new Y.Doc();
    addStudyProblem(doc, { id: 'bfs', title: 'Shortest Path', difficulty: 'Medium' }, 'Amina');
    updateStudyProblem(doc, 'bfs', { assignee: 'Teammate', assigneeId: 'peer-a' });
    expect(readStudyBoard(doc).problems[0]).toMatchObject({
      assignee: 'Teammate',
      assigneeId: 'peer-a',
    });
    updateStudyProblem(doc, 'bfs', { assignee: 'Teammate' });
    expect(readStudyBoard(doc).problems[0]!.assigneeId).toBeUndefined();
    doc.destroy();
  });

  it('keeps every entry an edit did not touch, so views of them can skip the render', () => {
    const doc = new Y.Doc();
    addStudyProblem(doc, { id: 'bfs', title: 'Shortest Path', difficulty: 'Medium' }, 'Amina');
    addStudyProblem(doc, { id: 'dfs', title: 'Islands', difficulty: 'Medium' }, 'Amina');
    const cardId = addStudyCard(doc, 'Amina', { front: 'Why a queue?', tags: 'graphs' });
    addStudyPost(doc, 'Distance order', 'Leo', 'bfs');
    const first = readStudyBoard(doc);
    expect(shareStudyBoard(first, readStudyBoard(doc))).toBe(first);

    updateStudyProblemNotes(doc, 'bfs', 'Level by level');
    const second = shareStudyBoard(first, readStudyBoard(doc));
    expect(second).not.toBe(first);
    expect(second.problems[0]).not.toBe(first.problems[0]);
    expect(second.problems[0]!.notes).toBe('Level by level');
    expect(second.problems[1]).toBe(first.problems[1]);
    expect(second.cards).toBe(first.cards);
    expect(second.posts).toBe(first.posts);
    expect(second.agenda).toBe(first.agenda);

    updateStudyCard(doc, cardId, 'back', 'Distance order');
    const third = shareStudyBoard(second, readStudyBoard(doc));
    expect(third.cards[0]).not.toBe(second.cards[0]);
    expect(third.cards[0]!.tags).toEqual(['graphs']);
    expect(third.problems).toBe(second.problems);
    doc.destroy();
  });

  it('refuses posts and cards past the board cap', () => {
    const doc = new Y.Doc();
    for (let i = 0; i < STUDY_BOARD_LIMITS.posts + 5; i += 1) addStudyPost(doc, `p${i}`, 'Leo');
    expect(studyBoardMaps(doc).posts.size).toBe(STUDY_BOARD_LIMITS.posts);
    expect(addStudyPost(doc, 'one too many', 'Leo')).toBeUndefined();
    for (let i = 0; i < STUDY_BOARD_LIMITS.cards; i += 1) addStudyCard(doc, 'Leo');
    expect(addStudyCard(doc, 'Leo')).toBe('');
    expect(studyBoardMaps(doc).cards.size).toBe(STUDY_BOARD_LIMITS.cards);
    doc.destroy();
  });

  it('keeps replies threaded under a promoted reply after the original root post is deleted', async () => {
    const { studyPostThreads } = await import('./studyBoardSelectors');
    const doc = new Y.Doc();
    addStudyPost(doc, 'Root question', 'Ada', undefined, undefined, 'ada');
    const p1 = readStudyBoard(doc).posts.find((p) => p.text === 'Root question')!.id;
    addStudyPost(doc, 'Promoted answer', 'Bea', undefined, p1, 'bea');
    const r1 = readStudyBoard(doc).posts.find((p) => p.text === 'Promoted answer')!.id;
    removeStudyPost(doc, p1, { id: 'ada', name: 'Ada' }, true);
    addStudyPost(doc, 'Follow-up on promoted answer', 'Cal', undefined, r1, 'cal');
    const r2 = readStudyBoard(doc).posts.find((p) => p.text === 'Follow-up on promoted answer')!.id;

    const { roots, replies } = studyPostThreads(readStudyBoard(doc).posts);
    expect(roots.map((p) => p.id)).toEqual([r1]);
    expect(replies.get(r1)?.map((p) => p.id)).toEqual([r2]);
    doc.destroy();
  });
});
