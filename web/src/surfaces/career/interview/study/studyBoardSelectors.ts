import {
  isOwnStudyReaction,
  type StudyBoardSnapshot,
  type StudyMemoryCard,
  type StudyPost,
  type StudyProblem,
  type StudyReaction,
  type StudyReactor,
} from './studyBoardDocument';

const STATUS_RANK: Record<StudyProblem['status'], number> = {
  working: 0,
  queued: 1,
  solved: 2,
};

export function sortStudyProblems(problems: readonly StudyProblem[]): StudyProblem[] {
  return [...problems].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority === 'focus' ? -1 : 1;
    if (a.status !== b.status) return STATUS_RANK[a.status] - STATUS_RANK[b.status];
    return a.createdAt - b.createdAt || a.id.localeCompare(b.id);
  });
}

export function studyNowProblem(board: StudyBoardSnapshot): StudyProblem | undefined {
  return (
    board.problems.find((problem) => problem.id === board.focusId) ??
    board.problems.find((problem) => problem.priority === 'focus' && problem.status !== 'solved') ??
    board.problems.find((problem) => problem.status === 'working')
  );
}

export function studyNextProblem(board: StudyBoardSnapshot): StudyProblem | undefined {
  const current = studyNowProblem(board);
  return sortStudyProblems(board.problems).find(
    (problem) => problem.status !== 'solved' && problem.id !== current?.id,
  );
}

export function agendaSeedsFromProblems(
  problems: readonly StudyProblem[],
  agenda: readonly { text: string }[],
): string[] {
  const have = new Set(agenda.map((item) => item.text.toLocaleLowerCase()));
  return problems
    .filter((problem) => {
      const title = problem.title.toLocaleLowerCase();
      return !have.has(title) && !have.has(`solve ${title}`);
    })
    .map((problem) => `Solve ${problem.title}`);
}

export type StudyReactionTally = { emoji: string; count: number; mine: boolean }[];

/**
 * Every post's reaction tally in one pass. Tallying per post scanned all of a
 * board's reactions once for each of its (up to 500) posts on every render.
 */
export function studyReactionTallies(
  reactions: readonly StudyReaction[],
  self: StudyReactor,
): Map<string, StudyReactionTally> {
  const byPost = new Map<string, Map<string, { count: number; mine: boolean }>>();
  for (const reaction of reactions) {
    let tally = byPost.get(reaction.postId);
    if (!tally) {
      tally = new Map();
      byPost.set(reaction.postId, tally);
    }
    const current = tally.get(reaction.emoji) ?? { count: 0, mine: false };
    current.count += 1;
    if (isOwnStudyReaction(reaction, self)) current.mine = true;
    tally.set(reaction.emoji, current);
  }
  const out = new Map<string, StudyReactionTally>();
  for (const [postId, tally] of byPost) {
    out.set(
      postId,
      [...tally.entries()].map(([emoji, value]) => ({ emoji, ...value })),
    );
  }
  return out;
}

export function studyReactionTally(
  reactions: readonly StudyReaction[],
  postId: string,
  self: StudyReactor,
): StudyReactionTally {
  return (
    studyReactionTallies(
      reactions.filter((reaction) => reaction.postId === postId),
      self,
    ).get(postId) ?? []
  );
}

export function filterStudyCards(cards: StudyMemoryCard[], query: string): StudyMemoryCard[] {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return cards;
  return cards.filter((card) =>
    [card.front, card.back, ...card.tags].some((value) =>
      value.toLocaleLowerCase().includes(needle),
    ),
  );
}

export function studyPostThreads(posts: StudyPost[]) {
  const byId = new Map(posts.map((post) => [post.id, post]));
  const rootId = (post: StudyPost): string | null => {
    if (!post.parentId || !byId.has(post.parentId)) return null;
    const seen = new Set([post.id]);
    let current = post;
    while (current.parentId) {
      if (seen.has(current.parentId)) return null;
      const parent = byId.get(current.parentId);
      if (!parent) return current.id;
      seen.add(parent.id);
      current = parent;
    }
    return current.id;
  };
  const roots = posts.filter((post) => rootId(post) === null);
  const replies = new Map<string, StudyPost[]>();
  posts.forEach((post) => {
    const root = rootId(post);
    if (!root) return;
    const existing = replies.get(root) ?? [];
    existing.push(post);
    replies.set(root, existing);
  });
  return { roots, replies };
}

export function studyBoardStats(board: StudyBoardSnapshot) {
  return {
    solved: board.problems.filter((problem) => problem.status === 'solved').length,
    working: board.problems.filter((problem) => problem.status === 'working').length,
    problems: board.problems.length,
    agendaDone: board.agenda.filter((item) => item.done).length,
    agenda: board.agenda.length,
    cards: board.cards.length,
    posts: board.posts.length,
  };
}

export interface StudyQuizProgress {
  index: number;
  correct: number;
  revealed: boolean;
}

export function rateStudyCard(
  progress: StudyQuizProgress,
  gotIt: boolean,
  totalCards: number,
): StudyQuizProgress {
  return {
    index: Math.min(totalCards, progress.index + 1),
    correct: progress.correct + (gotIt ? 1 : 0),
    revealed: false,
  };
}

/** Inline Markdown punctuation that would open emphasis, code, links, HTML, or tables. */
const INLINE_CONTROL = /[\\`*_[\]~<>|]/g;
/** A line that would start a heading or list item (`>` and `*` are already inline-escaped). */
const LINE_START_CONTROL = /^(\s*)(#+|[+-]|\d+[.)])(?=\s|$)/;
/** A line of only dashes or equals signs: a thematic break or a setext underline. */
const RULE_LINE = /^(\s*)([-=])(?=[-=\s]*$)/;

/** Escape one line of user text so it renders literally inside the export. */
function escapeMarkdown(value: string): string {
  return value
    .replace(INLINE_CONTROL, '\\$&')
    .replace(LINE_START_CONTROL, (_match, indent: string, marker: string) =>
      // Backslashes only escape punctuation, so `1.` becomes `1\.` rather than `\1.`.
      /^\d/.test(marker)
        ? `${indent}${marker.slice(0, -1)}\\${marker.slice(-1)}`
        : `${indent}\\${marker}`,
    )
    .replace(RULE_LINE, '$1\\$2');
}

function block(value: string): string {
  return value.replace(/\r\n?/g, '\n').trim().split('\n').map(escapeMarkdown).join('\n');
}

function line(value: string): string {
  return block(value).replace(/\n/g, ' ');
}

function listText(value: string, indent: string): string {
  return block(value).replace(/\n/g, `\n${indent}`);
}

export function buildStudyBoardMarkdown(title: string, board: StudyBoardSnapshot): string {
  const out = [`# ${line(title) || 'Study board'}`, ''];
  if (board.brief.trim()) out.push(block(board.brief), '');
  out.push('## Agenda', '');
  if (!board.agenda.length) out.push('_No agenda items yet._');
  board.agenda.forEach((item) => out.push(`- [${item.done ? 'x' : ' '}] ${line(item.text)}`));
  out.push('', '## Problems', '');
  if (!board.problems.length) out.push('_No problems yet._');
  if (board.focusId) {
    const focus = board.problems.find((problem) => problem.id === board.focusId);
    if (focus) out.push(`Now working on **${line(focus.title)}**.`, '');
  }
  board.problems.forEach((problem) => {
    const details = [problem.difficulty, problem.status];
    if (problem.priority === 'focus') details.push('focus');
    if (problem.assignee) details.push(`owner: ${line(problem.assignee)}`);
    out.push(`- **${line(problem.title)}** (${details.join(' · ')})`);
    if (problem.notes.trim()) out.push(`  ${listText(problem.notes, '  ')}`);
  });
  out.push('', '## Memory cards', '');
  if (!board.cards.length) out.push('_No memory cards yet._');
  board.cards.forEach((card, index) => {
    out.push(
      `### ${index + 1}. Memory card`,
      '',
      '**Cue**',
      '',
      block(card.front) || '_No cue yet._',
      '',
      '**Answer**',
      '',
      block(card.back) || '_No answer yet._',
    );
    if (card.tags.length) out.push('', `Tags: ${card.tags.map(line).join(', ')}`);
    out.push('');
  });
  out.push('## Discussion', '');
  if (!board.posts.length) out.push('_No discussion yet._');
  const { roots, replies } = studyPostThreads(board.posts);
  roots.forEach((post) => {
    const problem = board.problems.find((item) => item.id === post.problemId);
    const context = post.problemId ? ` _(on ${line(problem?.title ?? post.problemId)})_` : '';
    out.push(`- **${line(post.author)}:**${context} ${listText(post.text, '  ')}`);
    replies
      .get(post.id)
      ?.forEach((reply) =>
        out.push(`  - **${line(reply.author)}:** ${listText(reply.text, '    ')}`),
      );
  });
  return `${out.join('\n').trimEnd()}\n`;
}
