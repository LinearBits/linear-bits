/**
 * Comment threads pinned to board cards. They live in the board's own Yjs
 * document (map `ideaComments`), so they sync, persist and reconnect with the
 * room like the cards do, but outside the cards' maps: Cmd+Z on the board
 * never takes back a comment, and a comment never moves a card.
 *
 * A thread is a Y.Map (its fields) with a Y.Array of replies, so two people
 * replying at once both land. `@Name` mentions are resolved against the room
 * roster when the comment is written and stored as names and ids.
 */
import * as Y from 'yjs';

const COMMENTS_MAP = 'ideaComments';
export const COMMENT_MAX = 1000;
const MAX_THREADS = 400;
const MAX_REPLIES = 200;

export interface CommentAuthor {
  id: string;
  name: string;
}

/** Who writes comments on a solo board (no room, so no seat id). */
export const SOLO_AUTHOR: Readonly<CommentAuthor> = { id: 'local-self', name: 'You' };

export interface CardComment {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  at: number;
  /** Ids of the people this comment @mentions. */
  mentions: string[];
}

export interface CardThread extends CardComment {
  noteId: string;
  resolved: boolean;
  resolvedBy: string;
  replies: CardComment[];
}

function commentId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `c${uuid.replace(/-/g, '')}`;
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

// Control characters, newlines and tabs kept.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

function clean(text: string): string {
  return text.replace(CONTROL, '').trim().slice(0, COMMENT_MAX);
}

export function commentsMap(doc: Y.Doc): Y.Map<Y.Map<unknown>> {
  return doc.getMap(COMMENTS_MAP);
}

/**
 * The roster members a comment mentions: `@` followed by a name (longest
 * match first, so "@Ada Lovelace" beats "@Ada"), case-insensitive.
 */
export function parseMentions(text: string, roster: readonly CommentAuthor[]): string[] {
  const lower = text.toLowerCase();
  const byLength = [...roster]
    .filter((person) => person.name.trim())
    .sort((a, b) => b.name.length - a.name.length);
  const found = new Set<string>();
  let index = lower.indexOf('@');
  while (index !== -1) {
    const rest = lower.slice(index + 1);
    const hit = byLength.find((person) => {
      const name = person.name.trim().toLowerCase();
      if (!rest.startsWith(name)) return false;
      const next = rest.charAt(name.length);
      return !next || !/[\p{L}\p{N}_]/u.test(next);
    });
    if (hit) found.add(hit.id);
    index = lower.indexOf('@', index + 1);
  }
  return [...found];
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

const MAX_DATE_MS = 8.64e15;

/**
 * A peer's timestamp, or 0 outside what a Date holds: `new Date(1e20)` is
 * invalid and its `toISOString` throws, taking the comments panel down.
 */
function stamp(value: unknown): number {
  return typeof value === 'number' && value > 0 && value <= MAX_DATE_MS ? value : 0;
}

function ids(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function readReply(value: unknown): CardComment | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  const id = str(item.id);
  const text = str(item.text);
  if (!id || !text) return null;
  return {
    id,
    authorId: str(item.authorId),
    authorName: str(item.authorName) || 'Someone',
    text,
    at: stamp(item.at),
    mentions: ids(item.mentions),
  };
}

function readThread(id: string, map: Y.Map<unknown>): CardThread | null {
  const noteId = str(map.get('noteId'));
  const text = str(map.get('text'));
  if (!noteId || !text) return null;
  const replies = map.get('replies');
  return {
    id,
    noteId,
    authorId: str(map.get('authorId')),
    authorName: str(map.get('authorName')) || 'Someone',
    text,
    at: stamp(map.get('at')),
    mentions: ids(map.get('mentions')),
    resolved: map.get('resolved') === true,
    resolvedBy: str(map.get('resolvedBy')),
    replies:
      replies instanceof Y.Array
        ? replies
            .toArray()
            .map(readReply)
            .filter((item): item is CardComment => !!item)
        : [],
  };
}

/** Every thread, oldest first. */
export function readComments(doc: Y.Doc | null): CardThread[] {
  if (!doc) return [];
  const out: CardThread[] = [];
  commentsMap(doc).forEach((value, id) => {
    if (!(value instanceof Y.Map)) return;
    const thread = readThread(id, value);
    if (thread) out.push(thread);
  });
  return out.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}

export function addThread(
  doc: Y.Doc,
  noteId: string,
  rawText: string,
  author: CommentAuthor,
  roster: readonly CommentAuthor[] = [],
  now = Date.now(),
): string | null {
  const text = clean(rawText);
  const map = commentsMap(doc);
  if (!text || !noteId || map.size >= MAX_THREADS) return null;
  const id = commentId();
  doc.transact(() => {
    const thread = new Y.Map<unknown>();
    thread.set('noteId', noteId);
    thread.set('authorId', author.id);
    thread.set('authorName', author.name);
    thread.set('text', text);
    thread.set('at', now);
    thread.set('mentions', parseMentions(text, roster));
    thread.set('resolved', false);
    thread.set('resolvedBy', '');
    thread.set('replies', new Y.Array<unknown>());
    map.set(id, thread);
  });
  return id;
}

export function replyThread(
  doc: Y.Doc,
  threadId: string,
  rawText: string,
  author: CommentAuthor,
  roster: readonly CommentAuthor[] = [],
  now = Date.now(),
): string | null {
  const text = clean(rawText);
  const thread = commentsMap(doc).get(threadId);
  if (!text || !(thread instanceof Y.Map)) return null;
  const replies = thread.get('replies');
  if (!(replies instanceof Y.Array) || replies.length >= MAX_REPLIES) return null;
  const id = commentId();
  doc.transact(() => {
    replies.push([
      {
        id,
        authorId: author.id,
        authorName: author.name,
        text,
        at: now,
        mentions: parseMentions(text, roster),
      },
    ]);
    // A reply reopens a resolved thread: someone still has something to say.
    if (thread.get('resolved') === true) {
      thread.set('resolved', false);
      thread.set('resolvedBy', '');
    }
  });
  return id;
}

export function setThreadResolved(
  doc: Y.Doc,
  threadId: string,
  resolved: boolean,
  by: CommentAuthor,
): void {
  const thread = commentsMap(doc).get(threadId);
  if (!(thread instanceof Y.Map)) return;
  doc.transact(() => {
    thread.set('resolved', resolved);
    thread.set('resolvedBy', resolved ? by.name : '');
  });
}

export const COMMENTS_FULL_NOTICE =
  'This board has no room for more comment threads — delete resolved ones';

/**
 * Delete the threads whose card is gone (`live` says which cards exist): a
 * deleted card's threads stay hidden, and they would fill the board's thread
 * cap until every new comment is refused. Returns how many went.
 */
export function pruneOrphanThreads(doc: Y.Doc, live: (noteId: string) => boolean): number {
  const map = commentsMap(doc);
  const orphans: string[] = [];
  map.forEach((thread, id) => {
    if (!(thread instanceof Y.Map) || !live(str(thread.get('noteId')))) orphans.push(id);
  });
  if (orphans.length)
    doc.transact(() => {
      for (const id of orphans) map.delete(id);
    });
  return orphans.length;
}

/** Only its author (or the room's host, `force`) deletes a thread. */
export function removeThread(
  doc: Y.Doc,
  threadId: string,
  by: CommentAuthor,
  force = false,
): boolean {
  const map = commentsMap(doc);
  const thread = map.get(threadId);
  if (!(thread instanceof Y.Map)) return false;
  if (!force && str(thread.get('authorId')) !== by.id) return false;
  map.delete(threadId);
  return true;
}

/**
 * Threads saved as plain data (the interview's session copy), checked like a
 * live document's: anything malformed is left out. `noteId` is whatever the
 * copy keyed its cards by.
 */
export function savedThreads(value: unknown): CardThread[] {
  if (!Array.isArray(value)) return [];
  const out: CardThread[] = [];
  for (const item of value.slice(0, MAX_THREADS)) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    const head = readReply(raw);
    const noteId = str(raw.noteId);
    if (!head || !noteId) continue;
    out.push({
      ...head,
      text: clean(head.text),
      noteId,
      resolved: raw.resolved === true,
      resolvedBy: str(raw.resolvedBy),
      replies: (Array.isArray(raw.replies) ? raw.replies.slice(0, MAX_REPLIES) : [])
        .map(readReply)
        .filter((reply): reply is CardComment => !!reply)
        .map((reply) => ({ ...reply, text: clean(reply.text) })),
    });
  }
  return out;
}

/**
 * Write saved threads into `doc`, each on the card `noteIdOf` maps its saved
 * card to (threads whose card is gone stay out). Returns how many landed.
 */
export function restoreThreads(
  doc: Y.Doc,
  threads: readonly CardThread[],
  noteIdOf: (saved: string) => string | null | undefined,
): number {
  const map = commentsMap(doc);
  let restored = 0;
  doc.transact(() => {
    for (const thread of threads) {
      const noteId = noteIdOf(thread.noteId);
      if (!noteId || !thread.text || map.size >= MAX_THREADS) continue;
      const entry = new Y.Map<unknown>();
      entry.set('noteId', noteId);
      entry.set('authorId', thread.authorId);
      entry.set('authorName', thread.authorName);
      entry.set('text', thread.text);
      entry.set('at', thread.at);
      entry.set('mentions', [...thread.mentions]);
      entry.set('resolved', thread.resolved);
      entry.set('resolvedBy', thread.resolvedBy);
      entry.set(
        'replies',
        Y.Array.from(
          thread.replies.slice(0, MAX_REPLIES).map((reply) => ({
            ...reply,
            mentions: [...reply.mentions],
          })),
        ),
      );
      map.set(map.has(thread.id) ? commentId() : thread.id, entry);
      restored += 1;
    }
  });
  return restored;
}

/**
 * Hand a solo board's threads to `author` when the board seeds a room: on the
 * solo board every comment is "You", which in the room would be nobody's (and
 * one nobody could delete).
 */
export function adoptSoloThreads(doc: Y.Doc, author: CommentAuthor): void {
  const map = commentsMap(doc);
  if (!map.size || !author.id) return;
  const mine = (value: unknown) =>
    !!value &&
    typeof value === 'object' &&
    (value as { authorId?: unknown }).authorId === SOLO_AUTHOR.id;
  doc.transact(() => {
    map.forEach((thread) => {
      if (!(thread instanceof Y.Map)) return;
      if (thread.get('authorId') === SOLO_AUTHOR.id) {
        thread.set('authorId', author.id);
        thread.set('authorName', author.name);
      }
      if (thread.get('resolvedBy') === SOLO_AUTHOR.name) thread.set('resolvedBy', author.name);
      const replies = thread.get('replies');
      if (!(replies instanceof Y.Array)) return;
      replies.toArray().forEach((reply, index) => {
        if (!mine(reply)) return;
        replies.delete(index, 1);
        replies.insert(index, [
          { ...(reply as object), authorId: author.id, authorName: author.name },
        ]);
      });
    });
  });
}

/**
 * Move the threads pinned to `noteIds` from one document to another (a card
 * going private takes its comments with it). Call inside both documents'
 * transactions, or alone: each side is one write.
 */
export function moveThreads(from: Y.Doc, to: Y.Doc, noteIds: ReadonlySet<string>): string[] {
  if (!noteIds.size) return [];
  const src = commentsMap(from);
  const dst = commentsMap(to);
  const moved: string[] = [];
  src.forEach((thread, id) => {
    if (thread instanceof Y.Map && noteIds.has(str(thread.get('noteId')))) moved.push(id);
  });
  if (!moved.length) return moved;
  to.transact(() => {
    for (const id of moved) {
      const thread = src.get(id)!;
      const copy = new Y.Map<unknown>();
      thread.forEach((value, key) => {
        if (key !== 'replies') copy.set(key, Array.isArray(value) ? [...value] : value);
      });
      const replies = thread.get('replies');
      copy.set(
        'replies',
        Y.Array.from(replies instanceof Y.Array ? replies.toArray().map((r) => ({ ...r })) : []),
      );
      dst.set(id, copy);
    }
  });
  from.transact(() => {
    for (const id of moved) src.delete(id);
  });
  return moved;
}

/** Threads of the shared document and this browser's local layer, oldest first. */
export function readAllComments(shared: Y.Doc | null, local: Y.Doc | null): CardThread[] {
  if (!local || local === shared) return readComments(shared);
  return [...readComments(shared), ...readComments(local)].sort(
    (a, b) => a.at - b.at || a.id.localeCompare(b.id),
  );
}

/** The document that holds a thread (local first: ids never repeat across them). */
export function threadDoc(
  threadId: string,
  shared: Y.Doc | null,
  local: Y.Doc | null,
): Y.Doc | null {
  if (local && commentsMap(local).has(threadId)) return local;
  return shared && commentsMap(shared).has(threadId) ? shared : null;
}

/** Open threads per card, for the pins. */
export function openThreadCounts(threads: readonly CardThread[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const thread of threads) {
    if (thread.resolved) continue;
    counts.set(thread.noteId, (counts.get(thread.noteId) ?? 0) + 1);
  }
  return counts;
}

/** Every comment that @mentions `selfId`, written by someone else. */
export function mentionsFor(
  threads: readonly CardThread[],
  selfId: string,
): { thread: CardThread; comment: CardComment }[] {
  if (!selfId) return [];
  const out: { thread: CardThread; comment: CardComment }[] = [];
  for (const thread of threads) {
    for (const comment of [thread, ...thread.replies]) {
      if (comment.authorId !== selfId && comment.mentions.includes(selfId))
        out.push({ thread, comment });
    }
  }
  return out;
}

export const REVEAL_CARD_COMMENTS_EVENT = 'linear-pad:reveal-card-comments';

/** Open the comment thread panel on a card (the card menu's "Comment"). */
export function requestCardComments(noteId: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(REVEAL_CARD_COMMENTS_EVENT, { detail: { noteId } }));
}
