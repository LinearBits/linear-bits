import * as Y from 'yjs';

export interface StudyProblem {
  id: string;
  title: string;
  difficulty: string;
  author: string;
  createdAt: number;
  status: 'queued' | 'working' | 'solved';
  assignee: string;
  /**
   * Who claimed it (`StudyReactor.id`), set by "I'll take this". Absent for an
   * owner typed by hand or a claim made before ids: names are not people (two
   * unnamed "Teammate"s released each other's claims).
   */
  assigneeId?: string;
  priority: 'normal' | 'focus';
  notes: string;
}

export interface StudyMemoryCard {
  id: string;
  front: string;
  back: string;
  author: string;
  /** Who wrote it (`StudyReactor.id`). Absent on a card written before ids. */
  authorId?: string;
  createdAt: number;
  tags: string[];
  problemId?: string;
}

export interface StudyPost {
  id: string;
  text: string;
  author: string;
  /** Who wrote it (`StudyReactor.id`). Absent on a post written before ids. */
  authorId?: string;
  createdAt: number;
  problemId?: string;
  parentId?: string;
}

export interface StudyReaction {
  postId: string;
  emoji: string;
  /** The name shown for who reacted. */
  author: string;
  /** Who reacted (`StudyReactor.id`). Absent on a reaction keyed by name before ids. */
  authorId?: string;
}

/** Who is reacting: a stable participant id, and the name to show for it. */
export interface StudyReactor {
  id: string;
  name: string;
}

export const STUDY_REACTION_EMOJIS = ['👍', '💡', '❓'] as const;
type StudyReactionEmoji = (typeof STUDY_REACTION_EMOJIS)[number];

export interface StudyCardSeed {
  problemId?: string;
  front?: string;
  tags?: string;
}

interface StudyAgendaItem {
  id: string;
  text: string;
  done: boolean;
  author: string;
  createdAt: number;
}

export interface StudyBoardSnapshot {
  brief: string;
  agenda: StudyAgendaItem[];
  problems: StudyProblem[];
  cards: StudyMemoryCard[];
  posts: StudyPost[];
  focusId: string;
  reactions: StudyReaction[];
}

/**
 * Most entries a board holds per collection. The room document is shared and
 * replayed in full on every join: a paste loop of thousands of posts would make
 * every peer re-render the whole list and every join slow.
 */
export const STUDY_BOARD_LIMITS = { agenda: 100, problems: 200, cards: 300, posts: 500 } as const;
export type StudyBoardCollection = keyof typeof STUDY_BOARD_LIMITS;

const empty: StudyBoardSnapshot = {
  brief: '',
  agenda: [],
  problems: [],
  cards: [],
  posts: [],
  focusId: '',
  reactions: [],
};
const id = () =>
  globalThis.crypto?.randomUUID?.() ?? `study-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const order = <T extends { createdAt: number; id: string }>(values: T[]) =>
  values.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));

type ProgressField = 'status' | 'assignee' | 'assigneeId' | 'priority';
const PROGRESS_FIELDS: readonly ProgressField[] = ['status', 'assignee', 'assigneeId', 'priority'];
const progressKey = (problemId: string, field: ProgressField) => `${problemId}:${field}`;

export function studyBoardMaps(doc: Y.Doc) {
  return {
    brief: doc.getText('study-brief-v1'),
    agenda: doc.getMap<Y.Map<unknown>>('study-agenda-v1'),
    problems:
      doc.getMap<Pick<StudyProblem, 'id' | 'title' | 'difficulty' | 'author' | 'createdAt'>>(
        'study-problems-v1',
      ),
    /**
     * One flat entry per problem field: a nested `Y.Map` per problem would be
     * created by two peers' concurrent first edits, and Y.Map keeps only one.
     */
    progress: doc.getMap<string>('study-problem-progress-v2'),
    cards: doc.getMap<Y.Map<unknown>>('study-memory-cards-v1'),
    posts: doc.getMap<StudyPost>('study-discussion-v1'),
    notes: doc.getMap<Y.Text>('study-problem-notes-v1'),
    /**
     * The focused problem, one last-writer-wins value: a `Y.Text` would merge
     * two peers' concurrent focus ids into one string that names no problem.
     */
    focus: doc.getMap<string>('study-focus-v2'),
    /**
     * `postId:emoji:reactorId` → the reactor's name. Keyed by id, not name, so
     * two "Alex"es (or two unnamed teammates) keep separate reactions.
     */
    reactions: doc.getMap<string>('study-post-reactions-v2'),
  };
}

const FOCUS_KEY = 'problemId';

/** Whether `collection` already holds as many entries as a board allows. */
export function studyBoardFull(doc: Y.Doc, collection: StudyBoardCollection): boolean {
  return studyBoardMaps(doc)[collection].size >= STUDY_BOARD_LIMITS[collection];
}

function reactionKey(postId: string, emoji: string, who: string): string {
  return `${postId}:${emoji}:${who}`;
}

function parseReactionKey(key: string): { postId: string; emoji: string; who: string } | undefined {
  const parts = key.split(':');
  if (parts.length < 3) return undefined;
  const [postId, emoji, ...whoParts] = parts;
  const who = whoParts.join(':');
  if (!postId || !emoji || !who) return undefined;
  return { postId, emoji, who };
}

function readFocus(maps: ReturnType<typeof studyBoardMaps>): string {
  const value = maps.focus.get(FOCUS_KEY);
  // A problem since removed focuses nothing.
  return typeof value === 'string' && maps.problems.has(value) ? value : '';
}

export function parseStudyTags(value: string): string[] {
  const seen = new Set<string>();
  return value
    .split(',')
    .map((tag) => tag.trim().slice(0, 24))
    .filter((tag) => {
      const key = tag.toLowerCase();
      if (!tag || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 6);
}

export function readStudyBoard(doc: Y.Doc | null): StudyBoardSnapshot {
  if (!doc) return empty;
  const maps = studyBoardMaps(doc);
  const agenda: StudyAgendaItem[] = [];
  maps.agenda.forEach((value, key) => {
    if (!(value instanceof Y.Map)) return;
    const text = value.get('text');
    if (!(text instanceof Y.Text)) return;
    agenda.push({
      id: key,
      text: text.toString(),
      done: value.get('done') === true,
      author: String(value.get('author') ?? ''),
      createdAt: Number(value.get('createdAt') ?? 0),
    });
  });
  const cards: StudyMemoryCard[] = [];
  maps.cards.forEach((value, key) => {
    if (!(value instanceof Y.Map)) return;
    const front = value.get('front');
    const back = value.get('back');
    if (!(front instanceof Y.Text) || !(back instanceof Y.Text)) return;
    const problemId = value.get('problemId');
    const authorId = value.get('authorId');
    cards.push({
      id: key,
      front: front.toString(),
      back: back.toString(),
      author: String(value.get('author') ?? ''),
      ...(typeof authorId === 'string' && authorId ? { authorId } : {}),
      createdAt: Number(value.get('createdAt') ?? 0),
      tags:
        value.get('tags') instanceof Y.Text
          ? parseStudyTags((value.get('tags') as Y.Text).toString())
          : [],
      ...(typeof problemId === 'string' && problemId ? { problemId } : {}),
    });
  });
  const reactions: StudyReaction[] = [];
  maps.reactions.forEach((name, key) => {
    const reaction = parseReactionKey(key);
    if (reaction)
      reactions.push({
        postId: reaction.postId,
        emoji: reaction.emoji,
        author: typeof name === 'string' && name ? name : 'Teammate',
        authorId: reaction.who,
      });
  });
  return {
    brief: maps.brief.toString(),
    agenda: order(agenda),
    problems: order(
      [...maps.problems.values()]
        .filter((item) => !!item?.id)
        .map((item) => {
          const field = (name: ProgressField): unknown =>
            maps.progress.get(progressKey(item.id, name));
          const status = field('status');
          const notes = maps.notes.get(item.id);
          const assigneeId = field('assigneeId');
          return {
            ...item,
            status: status === 'working' || status === 'solved' ? status : 'queued',
            assignee: String(field('assignee') ?? ''),
            ...(typeof assigneeId === 'string' && assigneeId ? { assigneeId } : {}),
            priority: field('priority') === 'focus' ? 'focus' : 'normal',
            notes: notes instanceof Y.Text ? notes.toString() : '',
          };
        }),
    ),
    cards: order(cards),
    posts: order([...maps.posts.values()].filter((item) => !!item?.id)),
    focusId: readFocus(maps),
    reactions,
  };
}

/** Same fields with the same values; array fields (card tags) compared item by item. */
function sameEntry(a: object, b: object): boolean {
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  return keys.every((key) => {
    const x = left[key];
    const y = right[key];
    if (Object.is(x, y)) return true;
    return (
      Array.isArray(x) &&
      Array.isArray(y) &&
      x.length === y.length &&
      x.every((item, index) => Object.is(item, y[index]))
    );
  });
}

/** `next` with every entry that did not change replaced by its object from `prev`. */
function shareEntries<T extends object>(
  prev: readonly T[],
  next: T[],
  keyOf: (entry: T) => string,
): T[] {
  if (prev.length === 0 && next.length === 0) return prev as T[];
  const before = new Map(prev.map((entry) => [keyOf(entry), entry] as const));
  const out = next.map((entry) => {
    const old = before.get(keyOf(entry));
    return old && sameEntry(old, entry) ? old : entry;
  });
  return out.length === prev.length && out.every((entry, index) => entry === prev[index])
    ? (prev as T[])
    : out;
}

const sharedReactionKey = (reaction: StudyReaction) =>
  `${reaction.postId}\u0000${reaction.emoji}\u0000${reaction.authorId ?? `name:${reaction.author}`}`;

/**
 * A fresh read with everything that did not change taken from the last one:
 * the same post, card, problem and agenda objects (and the same arrays when
 * nothing in them changed), so a view of one slice can skip the re-render
 * when a teammate edits another. Every edit used to rebuild the whole board,
 * and every panel re-rendered every item.
 */
export function shareStudyBoard(
  prev: StudyBoardSnapshot,
  next: StudyBoardSnapshot,
): StudyBoardSnapshot {
  const byId = (entry: { id: string }) => entry.id;
  const shared: StudyBoardSnapshot = {
    brief: next.brief,
    agenda: shareEntries(prev.agenda, next.agenda, byId),
    problems: shareEntries(prev.problems, next.problems, byId),
    cards: shareEntries(prev.cards, next.cards, byId),
    posts: shareEntries(prev.posts, next.posts, byId),
    focusId: next.focusId,
    reactions: shareEntries(prev.reactions, next.reactions, sharedReactionKey),
  };
  return shared.brief === prev.brief &&
    shared.focusId === prev.focusId &&
    shared.agenda === prev.agenda &&
    shared.problems === prev.problems &&
    shared.cards === prev.cards &&
    shared.posts === prev.posts &&
    shared.reactions === prev.reactions
    ? prev
    : shared;
}

export function updateStudyBrief(doc: Y.Doc, value: string): void {
  const { brief } = studyBoardMaps(doc);
  doc.transact(() => replaceYText(brief, value.slice(0, 2000)));
}

export function addStudyAgendaItem(
  doc: Y.Doc,
  text: string,
  author: string,
  createdAt = Date.now(),
): string | undefined {
  const trimmed = text.trim().slice(0, 200);
  if (!trimmed || studyBoardFull(doc, 'agenda')) return undefined;
  const itemId = id();
  const item = new Y.Map<unknown>();
  item.set('text', new Y.Text(trimmed));
  item.set('done', false);
  item.set('author', author);
  item.set('createdAt', createdAt);
  studyBoardMaps(doc).agenda.set(itemId, item);
  return itemId;
}

export function setStudyAgendaDone(doc: Y.Doc, itemId: string, done: boolean): void {
  studyBoardMaps(doc).agenda.get(itemId)?.set('done', done);
}

export function removeStudyAgendaItem(doc: Y.Doc, itemId: string): void {
  studyBoardMaps(doc).agenda.delete(itemId);
}

export function addStudyProblem(
  doc: Y.Doc,
  problem: Pick<StudyProblem, 'id' | 'title' | 'difficulty'>,
  author: string,
): void {
  const maps = studyBoardMaps(doc);
  if (maps.problems.has(problem.id) || studyBoardFull(doc, 'problems')) return;
  doc.transact(() => {
    maps.problems.set(problem.id, { ...problem, author, createdAt: Date.now() });
    // Created with the problem: two editors' first keystrokes would otherwise
    // each create one, and the room keeps only one of them.
    if (!(maps.notes.get(problem.id) instanceof Y.Text)) maps.notes.set(problem.id, new Y.Text());
  });
}

export function removeStudyProblem(doc: Y.Doc, problemId: string): void {
  const maps = studyBoardMaps(doc);
  doc.transact(() => {
    maps.problems.delete(problemId);
    for (const field of PROGRESS_FIELDS) maps.progress.delete(progressKey(problemId, field));
    maps.notes.delete(problemId);
    if (readFocus(maps) === problemId) writeFocus(maps, '');
    // Its cards and threads stay, re-homed to the whole session: left pointing
    // at a gone problem they showed untitled and no filter reached them.
    maps.cards.forEach((card) => {
      if (card instanceof Y.Map && card.get('problemId') === problemId) card.delete('problemId');
    });
    maps.posts.forEach((post, postId) => {
      if (post?.problemId !== problemId) return;
      const rehomed = { ...post };
      delete rehomed.problemId;
      maps.posts.set(postId, rehomed);
    });
  });
}

export function updateStudyProblemNotes(doc: Y.Doc, problemId: string, value: string): void {
  const maps = studyBoardMaps(doc);
  if (!maps.problems.has(problemId)) return;
  doc.transact(() => {
    let notes = maps.notes.get(problemId);
    if (!(notes instanceof Y.Text)) {
      notes = new Y.Text();
      maps.notes.set(problemId, notes);
    }
    replaceYText(notes, value.slice(0, 2000));
  });
}

function writeFocus(maps: ReturnType<typeof studyBoardMaps>, problemId: string): void {
  maps.focus.set(FOCUS_KEY, problemId);
}

export function setStudyFocus(doc: Y.Doc, problemId: string): void {
  const maps = studyBoardMaps(doc);
  const next = problemId && maps.problems.has(problemId) ? problemId : '';
  doc.transact(() => writeFocus(maps, next));
}

export function updateStudyProblem(
  doc: Y.Doc,
  problemId: string,
  change: Partial<Pick<StudyProblem, 'status' | 'assignee' | 'assigneeId' | 'priority'>>,
): void {
  const maps = studyBoardMaps(doc);
  if (!maps.problems.has(problemId)) return;
  const set = (field: ProgressField, value: string) =>
    maps.progress.set(progressKey(problemId, field), value);
  doc.transact(() => {
    if (change.status) set('status', change.status);
    if (change.assignee !== undefined) {
      set('assignee', change.assignee.trim().slice(0, 80));
      // An owner typed by hand is nobody's claim until someone takes it.
      set('assigneeId', (change.assigneeId ?? '').slice(0, 200));
    } else if (change.assigneeId !== undefined) {
      set('assigneeId', change.assigneeId.slice(0, 200));
    }
    if (change.priority) set('priority', change.priority);
  });
}

/** Adds a blank (or seeded) card and returns its id; '' when the board is full. */
export function addStudyCard(
  doc: Y.Doc,
  author: string,
  seed?: StudyCardSeed,
  authorId?: string,
): string {
  if (studyBoardFull(doc, 'cards')) return '';
  const cardId = id();
  const card = new Y.Map<unknown>();
  card.set('front', new Y.Text(seed?.front?.slice(0, 2000) ?? ''));
  card.set('back', new Y.Text());
  card.set('tags', new Y.Text(seed?.tags ? parseStudyTags(seed.tags).join(', ') : ''));
  card.set('author', author);
  if (authorId) card.set('authorId', authorId);
  card.set('createdAt', Date.now());
  if (seed?.problemId) card.set('problemId', seed.problemId);
  studyBoardMaps(doc).cards.set(cardId, card);
  return cardId;
}

function replaceYText(text: Y.Text, next: string): void {
  const current = text.toString();
  if (current === next) return;
  let prefix = 0;
  while (prefix < current.length && prefix < next.length && current[prefix] === next[prefix])
    prefix++;
  // Avoid splitting a UTF-16 surrogate pair.
  if (
    prefix > 0 &&
    ((current.charCodeAt(prefix) >= 0xdc00 && current.charCodeAt(prefix) <= 0xdfff) ||
      (next.charCodeAt(prefix) >= 0xdc00 && next.charCodeAt(prefix) <= 0xdfff))
  ) {
    prefix--;
  }
  let suffix = 0;
  while (
    suffix < current.length - prefix &&
    suffix < next.length - prefix &&
    current[current.length - 1 - suffix] === next[next.length - 1 - suffix]
  )
    suffix++;
  if (
    suffix > 0 &&
    ((current.charCodeAt(current.length - suffix) >= 0xdc00 &&
      current.charCodeAt(current.length - suffix) <= 0xdfff) ||
      (next.charCodeAt(next.length - suffix) >= 0xdc00 &&
        next.charCodeAt(next.length - suffix) <= 0xdfff))
  ) {
    suffix--;
  }
  text.delete(prefix, current.length - prefix - suffix);
  text.insert(prefix, next.slice(prefix, next.length - suffix));
}

export function updateStudyCard(
  doc: Y.Doc,
  cardId: string,
  side: 'front' | 'back',
  value: string,
): void {
  const card = studyBoardMaps(doc).cards.get(cardId);
  const text = card?.get(side);
  if (!(text instanceof Y.Text)) return;
  doc.transact(() => replaceYText(text, value.slice(0, 2000)));
}

export function removeStudyCard(doc: Y.Doc, cardId: string): void {
  studyBoardMaps(doc).cards.delete(cardId);
}

export function updateStudyCardTags(doc: Y.Doc, cardId: string, value: string): void {
  const card = studyBoardMaps(doc).cards.get(cardId);
  if (!card) return;
  const normalized = parseStudyTags(value).join(', ');
  const tags = card.get('tags');
  if (!(tags instanceof Y.Text)) return;
  doc.transact(() => replaceYText(tags, normalized));
}

export function addStudyPost(
  doc: Y.Doc,
  text: string,
  author: string,
  problemId?: string,
  parentId?: string,
  authorId?: string,
): string | undefined {
  const trimmed = text.trim().slice(0, 4000);
  if (!trimmed || studyBoardFull(doc, 'posts')) return undefined;
  const postId = id();
  const { posts } = studyBoardMaps(doc);
  const parent = parentId ? posts.get(parentId) : undefined;
  const context = parent?.problemId ?? problemId;
  posts.set(postId, {
    id: postId,
    text: trimmed,
    author,
    ...(authorId ? { authorId } : {}),
    createdAt: Date.now(),
    ...(context ? { problemId: context } : {}),
    ...(parent && parentId ? { parentId } : {}),
  });
  return postId;
}

/**
 * Whether a reaction, card or post is `reactor`'s: by id, or by name for one
 * written before ids.
 */
export function isOwnStudyReaction(
  reaction: Pick<StudyReaction, 'author' | 'authorId'>,
  reactor: StudyReactor,
): boolean {
  return reaction.authorId !== undefined
    ? reaction.authorId === reactor.id
    : reaction.author === reactor.name;
}

/**
 * Take a discussion post back: its author, or a moderator (the room's host,
 * or the owner of the device desk), may remove it. Replies to it stay, shown as
 * threads of their own.
 */
export function removeStudyPost(
  doc: Y.Doc,
  postId: string,
  reactor: StudyReactor,
  moderator: boolean,
): void {
  const maps = studyBoardMaps(doc);
  const post = maps.posts.get(postId);
  if (!post || !(moderator || isOwnStudyReaction(post, reactor))) return;
  doc.transact(() => {
    maps.posts.delete(postId);
    for (const key of [...maps.reactions.keys()])
      if (parseReactionKey(key)?.postId === postId) maps.reactions.delete(key);
  });
}

export function toggleStudyReaction(
  doc: Y.Doc,
  postId: string,
  emoji: string,
  reactor: StudyReactor,
): void {
  if (!reactor.id.trim() || !STUDY_REACTION_EMOJIS.includes(emoji as StudyReactionEmoji)) return;
  const maps = studyBoardMaps(doc);
  if (!maps.posts.has(postId)) return;
  const key = reactionKey(postId, emoji, reactor.id);
  doc.transact(() => {
    if (maps.reactions.has(key)) maps.reactions.delete(key);
    else maps.reactions.set(key, reactor.name.trim().slice(0, 80) || 'Teammate');
  });
}
