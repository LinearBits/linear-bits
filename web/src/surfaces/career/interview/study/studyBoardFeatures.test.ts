import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  addStudyAgendaItem,
  addStudyCard,
  addStudyPost,
  addStudyProblem,
  parseStudyTags,
  readStudyBoard,
  removeStudyAgendaItem,
  setStudyAgendaDone,
  setStudyFocus,
  toggleStudyReaction,
  updateStudyBrief,
  updateStudyCard,
  updateStudyCardTags,
  updateStudyProblem,
  updateStudyProblemNotes,
} from './studyBoardDocument';
import {
  agendaSeedsFromProblems,
  buildStudyBoardMarkdown,
  filterStudyCards,
  rateStudyCard,
  studyBoardStats,
  studyNowProblem,
  studyPostThreads,
  studyReactionTally,
} from './studyBoardSelectors';

function sync(source: Y.Doc, target: Y.Doc) {
  Y.applyUpdate(target, Y.encodeStateAsUpdate(source, Y.encodeStateVector(target)));
}

const amina = { id: 'account:amina', name: 'Amina' };

describe('study board collaboration features', () => {
  it('shares the brief and agenda, including completed and removed items', () => {
    const host = new Y.Doc();
    const peer = new Y.Doc();
    updateStudyBrief(host, 'Practice graph traversal and explain each choice.');
    const item = addStudyAgendaItem(host, 'Solve one BFS problem', 'Amina');
    expect(item).toBeDefined();
    sync(host, peer);
    expect(readStudyBoard(peer).brief).toContain('graph traversal');
    expect(readStudyBoard(peer).agenda[0]).toMatchObject({
      text: 'Solve one BFS problem',
      done: false,
    });
    setStudyAgendaDone(peer, item!, true);
    sync(peer, host);
    expect(readStudyBoard(host).agenda[0]?.done).toBe(true);
    removeStudyAgendaItem(host, item!);
    sync(host, peer);
    expect(readStudyBoard(peer).agenda).toEqual([]);
    host.destroy();
    peer.destroy();
  });

  it('merges concurrent problem progress fields without losing ownership', () => {
    const host = new Y.Doc();
    const peer = new Y.Doc();
    addStudyProblem(host, { id: 'bfs', title: 'Shortest Path', difficulty: 'Medium' }, 'Amina');
    sync(host, peer);
    updateStudyProblem(host, 'bfs', { status: 'working', priority: 'focus' });
    updateStudyProblem(peer, 'bfs', { assignee: 'Leo' });
    sync(host, peer);
    sync(peer, host);
    expect(readStudyBoard(host).problems[0]).toMatchObject({
      status: 'working',
      priority: 'focus',
      assignee: 'Leo',
    });
    expect(readStudyBoard(peer).problems[0]).toMatchObject({
      status: 'working',
      priority: 'focus',
      assignee: 'Leo',
    });
    updateStudyProblem(peer, 'bfs', { status: 'solved' });
    sync(peer, host);
    expect(studyBoardStats(readStudyBoard(host)).solved).toBe(1);
    host.destroy();
    peer.destroy();
  });

  it('normalizes and searches collaborative memory card tags', () => {
    const host = new Y.Doc();
    const peer = new Y.Doc();
    const cardId = addStudyCard(host, 'Amina');
    updateStudyCard(host, cardId, 'front', 'When is BFS useful?');
    updateStudyCardTags(host, cardId, 'Graph, graph, shortest path');
    sync(host, peer);
    expect(readStudyBoard(peer).cards[0]?.tags).toEqual(['Graph', 'shortest path']);
    expect(filterStudyCards(readStudyBoard(peer).cards, 'SHORTEST')).toHaveLength(1);
    expect(filterStudyCards(readStudyBoard(peer).cards, 'dynamic')).toHaveLength(0);
    expect(parseStudyTags(' a, A, b, , c ')).toEqual(['a', 'b', 'c']);
    host.destroy();
    peer.destroy();
  });

  it('keeps discussion replies in their thread and exports the whole board', () => {
    const doc = new Y.Doc();
    updateStudyBrief(doc, 'Graphs study group\nKeep notes');
    const agendaId = addStudyAgendaItem(doc, 'Explain BFS', 'Amina')!;
    setStudyAgendaDone(doc, agendaId, true);
    addStudyProblem(doc, { id: 'bfs', title: 'Shortest Path', difficulty: 'Medium' }, 'Amina');
    updateStudyProblem(doc, 'bfs', { status: 'working', assignee: 'Leo' });
    const cardId = addStudyCard(doc, 'Amina');
    updateStudyCard(doc, cardId, 'front', 'BFS complexity?');
    updateStudyCard(doc, cardId, 'back', 'O(V + E)\nQueue each vertex once.');
    updateStudyCardTags(doc, cardId, 'graphs');
    addStudyPost(doc, 'Why a queue?\nIs a stack possible?', 'Amina', 'bfs');
    const first = readStudyBoard(doc).posts[0]!;
    addStudyPost(doc, 'It explores by distance.', 'Leo', 'bfs', first.id);
    const firstReply = readStudyBoard(doc).posts[1]!;
    addStudyPost(doc, 'That clarifies it.', 'Amina', 'bfs', firstReply.id);
    const board = readStudyBoard(doc);
    expect(studyPostThreads(board.posts).replies.get(first.id)).toHaveLength(2);
    expect(buildStudyBoardMarkdown('Graph room', board)).toContain('- [x] Explain BFS');
    expect(buildStudyBoardMarkdown('Graph room', board)).toContain('owner: Leo');
    expect(buildStudyBoardMarkdown('Graph room', board)).toContain('Tags: graphs');
    expect(buildStudyBoardMarkdown('Graph room', board)).toContain(
      'Graphs study group\nKeep notes',
    );
    expect(buildStudyBoardMarkdown('Graph room', board)).toContain(
      'O(V + E)\nQueue each vertex once.',
    );
    expect(buildStudyBoardMarkdown('Graph room', board)).toContain(
      '**Amina:** _(on Shortest Path)_ Why a queue?\n  Is a stack possible?',
    );
    expect(buildStudyBoardMarkdown('Graph room', board)).toContain(
      '  - **Leo:** It explores by distance.',
    );
    doc.destroy();
  });

  it('synchronizes a classmate reply into the original discussion thread', () => {
    const host = new Y.Doc();
    const peer = new Y.Doc();
    addStudyPost(host, 'Why a queue?', 'Amina', 'bfs');
    const rootId = readStudyBoard(host).posts[0]!.id;
    sync(host, peer);
    addStudyPost(peer, 'It preserves distance order.', 'Leo', undefined, rootId);
    sync(peer, host);
    const thread = studyPostThreads(readStudyBoard(host).posts);
    expect(thread.replies.get(rootId)?.[0]).toMatchObject({
      author: 'Leo',
      problemId: 'bfs',
      parentId: rootId,
    });
    host.destroy();
    peer.destroy();
  });

  it('shares problem notes, session focus, and discussion reactions', () => {
    const host = new Y.Doc();
    const peer = new Y.Doc();
    addStudyProblem(host, { id: 'bfs', title: 'Shortest Path', difficulty: 'Medium' }, 'Amina');
    updateStudyProblemNotes(host, 'bfs', 'Keep the visited set on the queue.');
    setStudyFocus(host, 'bfs');
    addStudyCard(host, 'Amina', {
      problemId: 'bfs',
      front: 'When is BFS the right walk?',
      tags: 'graphs',
    });
    addStudyPost(host, 'Why a queue?', 'Amina', 'bfs');
    const postId = readStudyBoard(host).posts[0]!.id;
    toggleStudyReaction(host, postId, '💡', amina);
    sync(host, peer);
    expect(readStudyBoard(peer)).toMatchObject({
      focusId: 'bfs',
      problems: [{ id: 'bfs', notes: 'Keep the visited set on the queue.' }],
      cards: [{ problemId: 'bfs', front: 'When is BFS the right walk?', tags: ['graphs'] }],
    });
    expect(studyReactionTally(readStudyBoard(peer).reactions, postId, amina)).toEqual([
      { emoji: '💡', count: 1, mine: true },
    ]);
    toggleStudyReaction(peer, postId, '💡', amina);
    sync(peer, host);
    expect(readStudyBoard(host).reactions).toEqual([]);
    expect(studyNowProblem(readStudyBoard(host))?.id).toBe('bfs');
    expect(
      agendaSeedsFromProblems(readStudyBoard(host).problems, readStudyBoard(host).agenda),
    ).toEqual(['Solve Shortest Path']);
    host.destroy();
    peer.destroy();
  });

  it('advances a private deck review without changing the shared cards', () => {
    const first = { index: 0, correct: 0, revealed: true };
    const second = rateStudyCard(first, false, 2);
    expect(second).toEqual({ index: 1, correct: 0, revealed: false });
    expect(rateStudyCard({ ...second, revealed: true }, true, 2)).toEqual({
      index: 2,
      correct: 1,
      revealed: false,
    });
  });
});

describe('study board Markdown export escaping', () => {
  it('keeps user text literal where it would otherwise change the document structure', () => {
    const doc = new Y.Doc();
    updateStudyBrief(doc, '# Not a heading\n---\n1. not a list');
    addStudyAgendaItem(doc, '- [ ] nested checkbox', 'Amina');
    addStudyProblem(doc, { id: 'bold', title: 'Bold **trick** [x](y)', difficulty: 'Easy' }, 'A');
    updateStudyProblem(doc, 'bold', { assignee: 'Leo_x' });
    const cardId = addStudyCard(doc, 'Amina');
    updateStudyCard(doc, cardId, 'front', '## Fake heading');
    updateStudyCard(doc, cardId, 'back', '- bullet\n> quote\n```\ncode\n```');
    updateStudyCardTags(doc, cardId, 'c++, a|b');
    addStudyPost(doc, '# shout\n- reply bait', '**Mallory**', 'bold');
    const rootId = readStudyBoard(doc).posts[0]!.id;
    addStudyPost(doc, '+ not a list', 'Leo', 'bold', rootId);
    const markdown = buildStudyBoardMarkdown('# Title *trick*', readStudyBoard(doc));
    doc.destroy();

    expect(markdown.startsWith('# \\# Title \\*trick\\*\n')).toBe(true);
    expect(markdown).toContain('\\# Not a heading\n\\---\n1\\. not a list');
    expect(markdown).toContain('- [ ] \\- \\[ \\] nested checkbox');
    expect(markdown).toContain(
      '- **Bold \\*\\*trick\\*\\* \\[x\\](y)** (Easy · queued · owner: Leo\\_x)',
    );
    expect(markdown).toContain('\\## Fake heading');
    expect(markdown).toContain('\\- bullet\n\\> quote\n\\`\\`\\`\ncode\n\\`\\`\\`');
    expect(markdown).toContain('Tags: c++, a\\|b');
    expect(markdown).toContain(
      '- **\\*\\*Mallory\\*\\*:** _(on Bold \\*\\*trick\\*\\* \\[x\\](y))_ \\# shout\n  \\- reply bait',
    );
    expect(markdown).toContain('  - **Leo:** \\+ not a list');
    // Only the export's own headings remain headings.
    const headings = markdown.split('\n').filter((row) => /^#{1,3} /.test(row));
    expect(headings).toEqual([
      '# \\# Title \\*trick\\*',
      '## Agenda',
      '## Problems',
      '## Memory cards',
      '### 1. Memory card',
      '## Discussion',
    ]);
    expect(markdown.split('\n').filter((row) => /^\s*- /.test(row))).toHaveLength(4);
  });

  it('keeps two people with one name as two reactions', () => {
    const host = new Y.Doc();
    const peer = new Y.Doc();
    addStudyPost(host, 'Why a queue?', 'Amina');
    const postId = readStudyBoard(host).posts[0]!.id;
    sync(host, peer);
    const alexA = { id: 'c1', name: 'Alex' };
    const alexB = { id: 'c2', name: 'Alex' };
    toggleStudyReaction(host, postId, '👍', alexA);
    toggleStudyReaction(peer, postId, '👍', alexB);
    sync(host, peer);
    sync(peer, host);
    const reactions = readStudyBoard(host).reactions;
    expect(reactions).toHaveLength(2);
    expect(reactions.map((reaction) => reaction.author)).toEqual(['Alex', 'Alex']);
    expect(studyReactionTally(reactions, postId, alexA)).toEqual([
      { emoji: '👍', count: 2, mine: true },
    ]);
    // One Alex taking theirs back leaves the other's.
    toggleStudyReaction(host, postId, '👍', alexA);
    sync(host, peer);
    expect(studyReactionTally(readStudyBoard(peer).reactions, postId, alexB)).toEqual([
      { emoji: '👍', count: 1, mine: true },
    ]);
    expect(studyReactionTally(readStudyBoard(peer).reactions, postId, alexA)).toEqual([
      { emoji: '👍', count: 1, mine: false },
    ]);
    host.destroy();
    peer.destroy();
  });

  it('settles concurrent focus changes on one problem', () => {
    const host = new Y.Doc();
    const peer = new Y.Doc();
    addStudyProblem(host, { id: 'bfs', title: 'Shortest Path', difficulty: 'Medium' }, 'Amina');
    addStudyProblem(host, { id: 'dfs', title: 'Islands', difficulty: 'Medium' }, 'Amina');
    sync(host, peer);
    setStudyFocus(host, 'bfs');
    setStudyFocus(peer, 'dfs');
    sync(host, peer);
    sync(peer, host);
    const focus = readStudyBoard(host).focusId;
    expect(['bfs', 'dfs']).toContain(focus);
    expect(readStudyBoard(peer).focusId).toBe(focus);
    host.destroy();
    peer.destroy();
  });
});
