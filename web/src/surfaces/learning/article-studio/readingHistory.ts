/**
 * How far this browser has read each article, so the front page can offer
 * "pick up where you left off" and cards can show what is finished. A
 * per-viewer convenience: it lives in localStorage and nothing depends on it.
 */
const KEY = 'article-studio:reading-history:v1';
const LIMIT = 40;

export type ReadingEntry = Readonly<{ slug: string; progress: number; at: number }>;

function readAll(): ReadingEntry[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is ReadingEntry =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof (entry as ReadingEntry).slug === 'string' &&
        typeof (entry as ReadingEntry).progress === 'number' &&
        typeof (entry as ReadingEntry).at === 'number',
    );
  } catch {
    return [];
  }
}

/** Keeps the furthest point reached; a reader scrolling back up has not un-read anything. */
export function recordReading(slug: string, progress: number): void {
  if (!slug || !Number.isFinite(progress)) return;
  try {
    const entries = readAll();
    const previous = entries.find((entry) => entry.slug === slug);
    const furthest = Math.max(previous?.progress ?? 0, Math.min(1, Math.max(0, progress)));
    if (previous && previous.progress === furthest) return;
    const next = [
      { slug, progress: furthest, at: Date.now() },
      ...entries.filter((entry) => entry.slug !== slug),
    ].slice(0, LIMIT);
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Blocked storage: no history, nothing else changes.
  }
}

/** Most recent first. */
export function readingHistory(): readonly ReadingEntry[] {
  return [...readAll()].sort((left, right) => right.at - left.at);
}

export const FINISHED_AT = 0.95;
