/**
 * Frame-anchored comment threads on shared runs.
 * Solo: localStorage. Collab: Yjs map on the room document (see yjsFrameComments).
 */

import { STORAGE_KEYS } from '@/store/storageKeys';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';

export interface FrameComment {
  id: string;
  frameIndex: number;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: number;
}

export interface FrameCommentThread {
  frameIndex: number;
  comments: FrameComment[];
}

export function isFrameComment(value: unknown): value is FrameComment {
  if (!value || typeof value !== 'object') return false;
  const c = value as Partial<FrameComment>;
  return (
    typeof c.id === 'string' &&
    c.id.trim().length > 0 &&
    typeof c.body === 'string' &&
    typeof c.frameIndex === 'number' &&
    Number.isFinite(c.frameIndex) &&
    typeof c.authorId === 'string' &&
    typeof c.authorName === 'string' &&
    typeof c.createdAt === 'number' &&
    Number.isFinite(c.createdAt)
  );
}

export function groupCommentsByFrame(comments: FrameComment[]): FrameCommentThread[] {
  const map = new Map<number, FrameComment[]>();
  for (const c of comments) {
    const list = map.get(c.frameIndex) ?? [];
    list.push(c);
    map.set(c.frameIndex, list);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a - b)
    .map(([frameIndex, items]) => ({
      frameIndex,
      comments: items.sort((x, y) => x.createdAt - y.createdAt),
    }));
}

function normalizePluginId(pluginId: string): string {
  return pluginId.trim().toLowerCase();
}

function storageKey(pluginId: string, sessionKey: string): string {
  // Match Yjs map keying so solo ↔ shared handoff does not fork by case.
  return STORAGE_KEYS.FRAME_COMMENTS(normalizePluginId(pluginId), sessionKey);
}

export function loadFrameComments(pluginId: string, sessionKey: string): FrameComment[] {
  const store = safeLocalStorage();
  if (!store) return [];
  try {
    const raw = store.getItem(storageKey(pluginId, sessionKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isFrameComment).sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

function saveFrameComments(pluginId: string, sessionKey: string, comments: FrameComment[]): void {
  const store = safeLocalStorage();
  if (!store) return;
  try {
    store.setItem(storageKey(pluginId, sessionKey), JSON.stringify(comments));
  } catch {
    /* quota / private mode */
  }
}

function newFrameCommentId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `fc-${uuid.replace(/-/g, '')}`;
  return `fc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function buildFrameComment(
  input: Omit<FrameComment, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
): FrameComment {
  return {
    id: input.id ?? newFrameCommentId(),
    frameIndex: input.frameIndex,
    authorId: input.authorId,
    authorName: input.authorName,
    body: input.body,
    createdAt: input.createdAt ?? Date.now(),
  };
}

export function addFrameComment(
  pluginId: string,
  sessionKey: string,
  input: Omit<FrameComment, 'id' | 'createdAt'>,
): FrameComment[] {
  const next = buildFrameComment(input);
  const all = [...loadFrameComments(pluginId, sessionKey), next];
  saveFrameComments(pluginId, sessionKey, all);
  return all;
}

export function commentsForFrame(comments: FrameComment[], frameIndex: number): FrameComment[] {
  return comments
    .filter((c) => c.frameIndex === frameIndex)
    .sort((a, b) => a.createdAt - b.createdAt);
}
