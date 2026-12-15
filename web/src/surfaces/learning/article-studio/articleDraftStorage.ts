import { accountScopedMap } from '@/lib/session/accountScopedMap';

/**
 * One storage read per key per task. A library search keystroke rebuilds the
 * catalog several times and asks each article's status, and every ask re-read
 * (and string-compared) its key — the custom-articles one holds every article
 * body. Writes here drop the memo; any other write is seen from the next task.
 * The reads are the account's drafts, so the memo also empties when it leaves.
 */
const taskReads = accountScopedMap<string, string | null>();

export function readArticleStorage(key: string): string | null {
  if (taskReads.has(key)) return taskReads.get(key) ?? null;
  const raw = window.localStorage.getItem(key);
  // The task's first read ends the memo with the task.
  if (taskReads.size === 0) queueMicrotask(() => taskReads.clear());
  taskReads.set(key, raw);
  return raw;
}

export function writeArticleStorage(key: string, value: string): void {
  taskReads.delete(key);
  window.localStorage.setItem(key, value);
}

export function removeArticleStorage(key: string): void {
  taskReads.delete(key);
  window.localStorage.removeItem(key);
}
