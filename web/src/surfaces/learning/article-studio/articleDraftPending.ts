import { memoizePure } from '@/lib/utils/pureMemo';
import {
  readArticleStorage,
  removeArticleStorage,
  writeArticleStorage,
} from './articleDraftStorage';
import { upgradeArticle } from './articleSerialization';
import type { Article } from './types';

const ARTICLE_PENDING_UPLOADS_KEY = 'article-studio:pending-uploads:v1';
const ARTICLE_PENDING_MOVES_KEY = 'article-studio:pending-moves:v1';

/** A server row's article, as a block document — older rows still hold the typed body. */
export function fullArticlePayload(value: unknown): Article | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<Article>;
  if (typeof candidate.title !== 'string' || !candidate.title.trim()) return null;
  if (!candidate.cover || typeof candidate.cover !== 'object') return null;
  return upgradeArticle(value);
}

/**
 * A custom article saved here whose latest copy the server has not taken yet.
 * `create` marks a new article (the server must refuse to overwrite a stored
 * slug); otherwise `base` is the server updatedAt the edit started from, when
 * known.
 */
export interface PendingArticleUpload {
  create: boolean;
  base?: string;
}

const pendingArticleUploadsOf = memoizePure((raw: string) => {
  try {
    const parsed = JSON.parse(raw || '{}') as Record<string, unknown>;
    const out: Record<string, PendingArticleUpload> = {};
    for (const [slug, value] of Object.entries(parsed ?? {})) {
      if (!value || typeof value !== 'object') continue;
      const entry = value as Partial<PendingArticleUpload>;
      out[slug] = {
        create: entry.create === true,
        ...(typeof entry.base === 'string' && entry.base ? { base: entry.base } : {}),
      };
    }
    return out;
  } catch {
    return {};
  }
}, 1);

/** A fresh map each call: callers edit it and write it back. */
export function listPendingArticleUploads(): Record<string, PendingArticleUpload> {
  if (typeof window === 'undefined') return {};
  try {
    return { ...pendingArticleUploadsOf(readArticleStorage(ARTICLE_PENDING_UPLOADS_KEY) ?? '') };
  } catch {
    return {};
  }
}

export function writePendingArticleUploads(map: Record<string, PendingArticleUpload>): void {
  if (typeof window === 'undefined') return;
  try {
    if (Object.keys(map).length === 0) removeArticleStorage(ARTICLE_PENDING_UPLOADS_KEY);
    else writeArticleStorage(ARTICLE_PENDING_UPLOADS_KEY, JSON.stringify(map));
  } catch {
    // Ignore restricted storage errors
  }
}

export function getPendingArticleUpload(slug: string): PendingArticleUpload | null {
  return listPendingArticleUploads()[slug] ?? null;
}

/** Every slug whose latest save has reached only this browser. */
export function listPendingArticleUploadSlugs(): string[] {
  return Object.keys(listPendingArticleUploads());
}

/**
 * The server took an older copy of a slug while a newer local save waited: the
 * newer one stays pending, now as an edit of the revision the server holds.
 */
export function rebasePendingArticleUpload(slug: string, base: string | undefined): void {
  const map = listPendingArticleUploads();
  if (!(slug in map)) return;
  map[slug] = { create: false, ...(base ? { base } : {}) };
  writePendingArticleUploads(map);
}

/**
 * The writer kept this browser's copy over a newer server one: send it again
 * as an edit of the revision the server holds now (`base`), or as a
 * re-creation when the server holds none. Without this the stale base was
 * refused on every save, publish and delete, and a reload changed nothing.
 */
export function restartPendingArticleUpload(slug: string, base: string | undefined): void {
  const map = listPendingArticleUploads();
  map[slug] = base ? { create: false, base } : { create: true };
  writePendingArticleUploads(map);
}

/** Key order is not data: jsonb hands an article back with its keys reordered. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** Whether a server row's article is this local copy: the server already took it. */
export function sameArticleBody(serverArticle: unknown, local: Article): boolean {
  const server =
    serverArticle && typeof serverArticle === 'object'
      ? fullArticlePayload({ ...serverArticle, slug: local.slug })
      : null;
  const mine = fullArticlePayload(local);
  return server !== null && mine !== null && stableJson(server) === stableJson(mine);
}

/**
 * Renames whose old slug is not unpublished yet: old slug → new slug. The
 * unpublish runs once the new slug's copy reaches the server, so a rename
 * saved while offline no longer leaves the old slug live for good.
 */
export function listPendingArticleMoves(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const parsed = JSON.parse(readArticleStorage(ARTICLE_PENDING_MOVES_KEY) ?? '{}') as unknown;
    const out: Record<string, string> = {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
    for (const [from, to] of Object.entries(parsed as Record<string, unknown>)) {
      if (from && typeof to === 'string' && to && to !== from) out[from] = to;
    }
    return out;
  } catch {
    return {};
  }
}

function writePendingArticleMoves(map: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    if (Object.keys(map).length === 0) removeArticleStorage(ARTICLE_PENDING_MOVES_KEY);
    else writeArticleStorage(ARTICLE_PENDING_MOVES_KEY, JSON.stringify(map));
  } catch {
    // Ignore restricted storage errors
  }
}

export function recordPendingArticleMove(from: string, to: string): void {
  if (!from || !to || from === to) return;
  writePendingArticleMoves({ ...listPendingArticleMoves(), [from]: to });
}

export function clearPendingArticleMove(from: string): void {
  const map = listPendingArticleMoves();
  if (!(from in map)) return;
  delete map[from];
  writePendingArticleMoves(map);
}

/** `base`, or `base-2`, `base-3`… — the first one `isTaken` does not claim. */
export function uniqueArticleSlug(base: string, isTaken: (slug: string) => boolean): string {
  if (!isTaken(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}-${n}`;
    if (!isTaken(candidate)) return candidate;
  }
}
