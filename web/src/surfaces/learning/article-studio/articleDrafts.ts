import {
  type ArticleCalloutTone,
  type ArticleCastMember,
  type ArticleSceneBlock,
  articleBody,
  articleScenes,
  docToEditorJson,
  editorJsonToDoc,
  estimateReadingMinutes,
  exportArticleCatalogJson,
  exportArticleMarkdown,
  extractScenesFromBlocks,
  htmlToSpans,
  importArticleMarkdown,
  keepRoomsInDoc,
  slugifyArticleSlug,
  slugifyArticleText,
  spansToHtml,
  spansToMarkdown,
  upgradeArticle,
} from './articleSerialization';
import { accountScopedMap } from '@/lib/session/accountScopedMap';
import { memoizePure } from '@/lib/utils/pureMemo';
import { evaluateArticleContract } from './articleContractChecks';
import { articleBlocksToDoc } from './articleDocFormat';
import {
  readArticleStorage,
  removeArticleStorage,
  writeArticleStorage,
} from './articleDraftStorage';
import type { Article, ArticleBlock } from './types';

export {
  type ArticleCalloutTone,
  type ArticleCastMember,
  type ArticleSceneBlock,
  articleBody,
  docToEditorJson,
  editorJsonToDoc,
  estimateReadingMinutes,
  evaluateArticleContract,
  exportArticleCatalogJson,
  exportArticleMarkdown,
  extractScenesFromBlocks,
  htmlToSpans,
  importArticleMarkdown,
  keepRoomsInDoc,
  slugifyArticleSlug,
  slugifyArticleText,
  spansToHtml,
  spansToMarkdown,
  upgradeArticle,
};

const CUSTOM_ARTICLES_STORAGE_KEY = 'article-studio:custom-articles:v1';
const ARTICLE_STATUS_STORAGE_KEY = 'article-studio:status-by-slug:v1';
const ARTICLE_NOTES_STORAGE_KEY = 'article-studio:notes-by-slug:v1';
const ARTICLE_STAGED_STORAGE_KEY = 'article-studio:staged-slugs:v1';
const ARTICLE_STAGED_NOTES_KEY = 'article-studio:staged-notes-by-slug:v1';
const ARTICLE_META_STORAGE_KEY = 'article-studio:meta-by-slug:v1';
const ARTICLE_PENDING_UPLOADS_KEY = 'article-studio:pending-uploads:v1';
const DEFAULT_STAGED_SLUGS = ['why-you-remember-the-road', 'two-sum-complement-lens'];
export const CUSTOM_ARTICLES_EVENT = 'article-studio-custom-change';

export type StudioArticleStatus = 'published' | 'review' | 'unpublished';

export interface StudioArticleVersionSummary {
  id: string;
  slug: string;
  versionNumber: number;
  versionLabel: string;
  status: StudioArticleStatus;
  title: string;
  subtitle?: string;
  summary?: string;
  invariant?: string;
  article?: Article;
  createdAt?: string;
}

export interface StudioArticleMetadata {
  featured?: boolean;
  isBookmarked?: boolean;
  difficulty?: string;
  activeVersionNumber?: number;
  updatedAt?: string;
  versions?: StudioArticleVersionSummary[];
  /** Hidden from the admin working list; never changes the publish status. */
  isArchived?: boolean;
  archivedAt?: string;
}

export interface ServerHydratedArticleInput {
  slug: string;
  status: StudioArticleStatus | string;
  reviewNotes?: string;
  isStaged?: boolean;
  stagedNote?: string;
  isArchived?: boolean;
  archivedAt?: string;
  featured?: boolean;
  isBookmarked?: boolean;
  difficulty?: string;
  activeVersionNumber?: number;
  updatedAt?: string;
  versions?: StudioArticleVersionSummary[];
  article?: unknown;
}

/**
 * Each stored value is parsed once per raw string: asking again while the
 * value has not changed returns the last answer. Answers are shared, so
 * callers copy before they edit.
 */
const stagedSlugsOf = memoizePure((raw: string) => {
  let slugs: string[] = [...DEFAULT_STAGED_SLUGS];
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        slugs = parsed.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
      }
    } catch {
      // A value that does not parse reads as the defaults.
    }
  }
  return { slugs, set: new Set(slugs) as ReadonlySet<string> };
}, 1);

function stringRecordOf(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    const parsed = JSON.parse(raw || '{}') as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') out[k] = v;
      }
    }
  } catch {
    // A value that does not parse reads as empty.
  }
  return out;
}

const stagedNotesOf = memoizePure(stringRecordOf, 1);
const reviewNotesOf = memoizePure(stringRecordOf, 1);

function storedStagedSlugs(): { slugs: readonly string[]; set: ReadonlySet<string> } {
  try {
    return stagedSlugsOf(readArticleStorage(ARTICLE_STAGED_STORAGE_KEY) ?? '');
  } catch {
    return stagedSlugsOf('');
  }
}

export function listStagedArticleSlugs(): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_STAGED_SLUGS];
  return [...storedStagedSlugs().slugs];
}

export function isArticleStaged(slug: string): boolean {
  if (typeof window === 'undefined') return DEFAULT_STAGED_SLUGS.includes(slug);
  return storedStagedSlugs().set.has(slug);
}

export function toggleArticleStaged(slug: string, forceOrNote?: boolean | string): boolean {
  const current = new Set(listStagedArticleSlugs());
  const nextState = typeof forceOrNote === 'boolean' ? forceOrNote : !current.has(slug);
  if (nextState) {
    current.add(slug);
  } else {
    current.delete(slug);
  }
  if (typeof forceOrNote === 'string' && forceOrNote.trim().length > 0) {
    setArticleStagedNote(slug, forceOrNote, false);
  }
  if (typeof window !== 'undefined') {
    try {
      writeArticleStorage(ARTICLE_STAGED_STORAGE_KEY, JSON.stringify([...current]));
      window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
    } catch {
      // Ignore restricted storage errors
    }
  }
  return nextState;
}

function listArticleStagedNotes(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    return stagedNotesOf(readArticleStorage(ARTICLE_STAGED_NOTES_KEY) ?? '');
  } catch {
    return {};
  }
}

export function getArticleStagedNote(slug: string): string {
  return listArticleStagedNotes()[slug] ?? '';
}

export function setArticleStagedNote(slug: string, note: string, emitEvent = true): void {
  if (typeof window === 'undefined') return;
  try {
    const map = { ...listArticleStagedNotes(), [slug]: note };
    writeArticleStorage(ARTICLE_STAGED_NOTES_KEY, JSON.stringify(map));
    if (emitEvent) {
      window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
    }
  } catch {
    // Ignore restricted storage errors
  }
}

/** A status the studio does not know reads as review: unknown never means live. */
function normalizeStudioArticleStatus(value: unknown): StudioArticleStatus {
  if (value === 'review' || value === 'unpublished' || value === 'published') {
    return value;
  }
  return 'review';
}

const statusesOf = memoizePure((raw: string) => {
  const out: Record<string, StudioArticleStatus> = {};
  try {
    const parsed = JSON.parse(raw || '{}') as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      for (const [slug, status] of Object.entries(parsed)) {
        out[slug] = normalizeStudioArticleStatus(status);
      }
    }
  } catch {
    // A value that does not parse reads as empty.
  }
  return out;
}, 1);

function listArticleStatuses(): Record<string, StudioArticleStatus> {
  if (typeof window === 'undefined') return {};
  try {
    return statusesOf(readArticleStorage(ARTICLE_STATUS_STORAGE_KEY) ?? '');
  } catch {
    return {};
  }
}

/**
 * A bundled article with no studio row is live. A new studio draft with no
 * known status is not: it waits for review until the server says otherwise.
 */
export function getArticleStatus(slug: string): StudioArticleStatus {
  const map = listArticleStatuses();
  return map[slug] ?? (getPendingArticleUpload(slug)?.create ? 'review' : 'published');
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

/** A fresh map each call: callers edit it and write it back. */
function listPendingArticleUploads(): Record<string, PendingArticleUpload> {
  if (typeof window === 'undefined') return {};
  try {
    return { ...pendingArticleUploadsOf(readArticleStorage(ARTICLE_PENDING_UPLOADS_KEY) ?? '') };
  } catch {
    return {};
  }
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

function writePendingArticleUploads(map: Record<string, PendingArticleUpload>): void {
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

/** When the server last took (or deleted) each slug's copy from this tab. */
const articleServerTakenAt = accountScopedMap<string, number>();

/**
 * True when the server took this slug's copy at or after `since`: a list asked
 * for before then cannot know the article yet, so its absence there is no delete.
 */
function takenSince(slug: string, since: number | undefined): boolean {
  const at = articleServerTakenAt.get(slug);
  return since !== undefined && at !== undefined && at >= since;
}

/** The server took this slug's latest copy (or it was deleted): stop holding it. */
export function markArticleUploaded(slug: string): void {
  articleServerTakenAt.set(slug, Date.now());
  const map = listPendingArticleUploads();
  if (!(slug in map)) return;
  delete map[slug];
  writePendingArticleUploads(map);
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

const ARTICLE_PENDING_MOVES_KEY = 'article-studio:pending-moves:v1';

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

/** This tab's local saves of each slug, counted while the account stays. */
const localArticleSaves = accountScopedMap<string, number>();

/**
 * How many times this tab saved the slug locally. An upload compares it before
 * and after its request: a save that landed meanwhile is newer than what the
 * server just took, so that upload must not clear its pending copy.
 */
export function localArticleSaveCount(slug: string): number {
  return localArticleSaves.get(slug) ?? 0;
}

/** Every slug this browser knows: bundled ones come from the catalog, which callers add. */
export function knownStudioArticleSlugs(): Set<string> {
  return new Set([
    ...listCustomArticles().map((article) => article.slug),
    ...Object.keys(listArticleStatuses()),
    ...Object.keys(listArticleMetadata()),
  ]);
}

/** `base`, or `base-2`, `base-3`… — the first one `isTaken` does not claim. */
export function uniqueArticleSlug(base: string, isTaken: (slug: string) => boolean): string {
  if (!isTaken(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}-${n}`;
    if (!isTaken(candidate)) return candidate;
  }
}

function listArticleReviewNotes(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    return reviewNotesOf(readArticleStorage(ARTICLE_NOTES_STORAGE_KEY) ?? '');
  } catch {
    return {};
  }
}

export function getArticleReviewNotes(slug: string): string {
  return listArticleReviewNotes()[slug] ?? '';
}

const metadataOf = memoizePure((raw: string) => {
  const out: Record<string, StudioArticleMetadata> = {};
  try {
    const parsed = JSON.parse(raw || '{}') as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v === 'object') out[k] = v as StudioArticleMetadata;
      }
    }
  } catch {
    // A value that does not parse reads as empty.
  }
  return out;
}, 1);

function listArticleMetadata(): Record<string, StudioArticleMetadata> {
  if (typeof window === 'undefined') return {};
  try {
    return metadataOf(readArticleStorage(ARTICLE_META_STORAGE_KEY) ?? '');
  } catch {
    return {};
  }
}

export function getArticleMetadata(slug: string): StudioArticleMetadata {
  return listArticleMetadata()[slug] ?? {};
}

export function isArticleArchived(slug: string): boolean {
  return Boolean(getArticleMetadata(slug).isArchived);
}

/** Archives or restores an article locally; archiving also leaves the Current story. */
export function setArticleArchived(slug: string, archived: boolean): StudioArticleMetadata {
  const next: StudioArticleMetadata = { ...getArticleMetadata(slug) };
  if (archived) {
    if (isArticleStaged(slug)) toggleArticleStaged(slug, false);
    next.isArchived = true;
    next.archivedAt = next.archivedAt || new Date().toISOString();
  } else {
    delete next.isArchived;
    delete next.archivedAt;
  }
  return replaceArticleMetadata(slug, next);
}

/** Puts back a whole metadata record, e.g. after the server refused a change to it. */
export function replaceArticleMetadata(
  slug: string,
  next: StudioArticleMetadata,
): StudioArticleMetadata {
  if (typeof window !== 'undefined') {
    try {
      const map = { ...listArticleMetadata(), [slug]: next };
      writeArticleStorage(ARTICLE_META_STORAGE_KEY, JSON.stringify(map));
      window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
    } catch {
      // Ignore restricted storage errors
    }
  }
  return next;
}

export function setArticleMetadata(
  slug: string,
  patch: Partial<StudioArticleMetadata>,
  emitEvent = true,
): StudioArticleMetadata {
  const existing = getArticleMetadata(slug);
  const merged: StudioArticleMetadata = { ...existing, ...patch };
  if (typeof window !== 'undefined') {
    try {
      const map = { ...listArticleMetadata(), [slug]: merged };
      writeArticleStorage(ARTICLE_META_STORAGE_KEY, JSON.stringify(map));
      if (emitEvent) {
        window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
      }
    } catch {
      // Ignore restricted storage errors
    }
  }
  return merged;
}

/** A server row's article, as a block document — older rows still hold the typed body. */
function fullArticlePayload(value: unknown): Article | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<Article>;
  if (typeof candidate.title !== 'string' || !candidate.title.trim()) return null;
  if (!candidate.cover || typeof candidate.cover !== 'object') return null;
  return upgradeArticle(value);
}

export function setArticleStatus(
  slug: string,
  status: StudioArticleStatus,
  reviewNotes?: string,
): StudioArticleStatus {
  const normalized = normalizeStudioArticleStatus(status);
  if (typeof window !== 'undefined') {
    try {
      const current = { ...listArticleStatuses(), [slug]: normalized };
      writeArticleStorage(ARTICLE_STATUS_STORAGE_KEY, JSON.stringify(current));
      if (reviewNotes !== undefined) {
        const notesMap = { ...listArticleReviewNotes(), [slug]: reviewNotes };
        writeArticleStorage(ARTICLE_NOTES_STORAGE_KEY, JSON.stringify(notesMap));
      }
      window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
    } catch {
      // Ignore restricted storage errors
    }
  }
  return normalized;
}

export function applyServerArticleStatuses(statusBySlug: Record<string, string>): void {
  if (typeof window === 'undefined' || !statusBySlug) return;
  try {
    const current = { ...listArticleStatuses() };
    let changed = false;
    for (const [slug, rawStatus] of Object.entries(statusBySlug)) {
      const next = normalizeStudioArticleStatus(rawStatus);
      if (current[slug] !== next) {
        current[slug] = next;
        changed = true;
      }
    }
    if (changed) {
      writeArticleStorage(ARTICLE_STATUS_STORAGE_KEY, JSON.stringify(current));
      window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
    }
  } catch {
    // Ignore restricted storage errors
  }
}

/**
 * The reader's server answer lists every published article and the status of
 * every one a reader may have seen. A custom copy this browser still shows as
 * published that is in neither was deleted on the server: it is dropped rather
 * than rendered stale. A local save still waiting for its upload stays.
 */
export function dropPublishedArticlesMissingFromServer(
  publishedSlugs: Iterable<string>,
  statusBySlug: Record<string, string>,
  requestedAt?: number,
): void {
  const listed = new Set(publishedSlugs);
  const pending = listPendingArticleUploads();
  const custom = listCustomArticles();
  const kept = custom.filter(
    (article) =>
      listed.has(article.slug) ||
      Object.hasOwn(statusBySlug, article.slug) ||
      article.slug in pending ||
      takenSince(article.slug, requestedAt) ||
      getArticleStatus(article.slug) !== 'published',
  );
  if (kept.length !== custom.length) writeCustomArticles(kept);
}

export function applyServerArticlesHydration(
  articles: ReadonlyArray<ServerHydratedArticleInput>,
  /**
   * `authoritative`: the list is the whole catalog, so a custom article missing
   * from it was deleted. `requestedAt` (Date.now() when the list was asked for)
   * keeps the ones the server took from this tab after that moment.
   */
  options?: { authoritative?: boolean; requestedAt?: number },
): void {
  if (typeof window === 'undefined' || (articles.length === 0 && !options?.authoritative)) return;
  try {
    const statuses = { ...listArticleStatuses() };
    const notes = { ...listArticleReviewNotes() };
    const stagedSet = new Set(listStagedArticleSlugs());
    const stagedNotes = { ...listArticleStagedNotes() };
    const metaMap = { ...listArticleMetadata() };
    const customBySlug = new Map<string, Article>(
      listCustomArticles().map((item) => [item.slug, item]),
    );
    // A local save the server has not taken is newer than the server's copy and
    // must survive a library load; it is retried, never pruned or overwritten.
    const pendingUploads = listPendingArticleUploads();
    const serverSlugs = new Set<string>();

    let statusesChanged = false;
    let notesChanged = false;
    let stagedChanged = false;
    let stagedNotesChanged = false;
    let metaChanged = false;
    let customArticlesChanged = false;

    for (const art of articles) {
      if (!art.slug) continue;
      serverSlugs.add(art.slug);
      // A list fetched before a save landed answers with the older row; it must
      // not take back the copy (and the base revision) that save stored here.
      const knownAt = metaMap[art.slug]?.updatedAt;
      if (
        typeof art.updatedAt === 'string' &&
        typeof knownAt === 'string' &&
        Date.parse(art.updatedAt) < Date.parse(knownAt)
      ) {
        continue;
      }
      const nextStatus = normalizeStudioArticleStatus(art.status);
      if (statuses[art.slug] !== nextStatus) {
        statuses[art.slug] = nextStatus;
        statusesChanged = true;
      }
      if (art.reviewNotes !== undefined && notes[art.slug] !== art.reviewNotes) {
        notes[art.slug] = art.reviewNotes;
        notesChanged = true;
      }
      if (typeof art.isStaged === 'boolean') {
        const had = stagedSet.has(art.slug);
        if (art.isStaged && !had) {
          stagedSet.add(art.slug);
          stagedChanged = true;
        } else if (!art.isStaged && had) {
          stagedSet.delete(art.slug);
          stagedChanged = true;
        }
      }
      if (typeof art.stagedNote === 'string' && stagedNotes[art.slug] !== art.stagedNote) {
        stagedNotes[art.slug] = art.stagedNote;
        stagedNotesChanged = true;
      }

      const prevMeta = metaMap[art.slug] ?? {};
      const nextMeta: StudioArticleMetadata = { ...prevMeta };
      let slugMetaDirty = false;
      if (typeof art.featured === 'boolean' && prevMeta.featured !== art.featured) {
        nextMeta.featured = art.featured;
        slugMetaDirty = true;
      }
      if (typeof art.isBookmarked === 'boolean' && prevMeta.isBookmarked !== art.isBookmarked) {
        nextMeta.isBookmarked = art.isBookmarked;
        slugMetaDirty = true;
      }
      if (
        typeof art.difficulty === 'string' &&
        art.difficulty.trim().length > 0 &&
        prevMeta.difficulty !== art.difficulty
      ) {
        nextMeta.difficulty = art.difficulty;
        slugMetaDirty = true;
      }
      if (
        typeof art.activeVersionNumber === 'number' &&
        art.activeVersionNumber > 0 &&
        prevMeta.activeVersionNumber !== art.activeVersionNumber
      ) {
        nextMeta.activeVersionNumber = art.activeVersionNumber;
        slugMetaDirty = true;
      }
      if (
        typeof art.updatedAt === 'string' &&
        art.updatedAt.trim().length > 0 &&
        prevMeta.updatedAt !== art.updatedAt
      ) {
        nextMeta.updatedAt = art.updatedAt;
        slugMetaDirty = true;
      }
      if (Array.isArray(art.versions)) {
        nextMeta.versions = art.versions;
        slugMetaDirty = true;
      }
      if (typeof art.isArchived === 'boolean') {
        if (art.isArchived) {
          const at = typeof art.archivedAt === 'string' ? art.archivedAt : prevMeta.archivedAt;
          if (!prevMeta.isArchived || prevMeta.archivedAt !== at) {
            nextMeta.isArchived = true;
            if (at) nextMeta.archivedAt = at;
            slugMetaDirty = true;
          }
        } else if (prevMeta.isArchived || prevMeta.archivedAt !== undefined) {
          delete nextMeta.isArchived;
          delete nextMeta.archivedAt;
          slugMetaDirty = true;
        }
      }
      if (slugMetaDirty) {
        metaMap[art.slug] = nextMeta;
        metaChanged = true;
      }

      const payload = fullArticlePayload(
        art.article && typeof art.article === 'object' ? { ...art.article, slug: art.slug } : null,
      );
      if (payload && !(art.slug in pendingUploads)) {
        const normalizedArticle: Article = payload;
        const existingCustom = customBySlug.get(art.slug);
        if (JSON.stringify(existingCustom) !== JSON.stringify(normalizedArticle)) {
          customBySlug.set(art.slug, normalizedArticle);
          customArticlesChanged = true;
        }
      }
    }

    if (options?.authoritative) {
      for (const slug of Array.from(customBySlug.keys())) {
        if (
          !serverSlugs.has(slug) &&
          !(slug in pendingUploads) &&
          !takenSince(slug, options.requestedAt)
        ) {
          customBySlug.delete(slug);
          customArticlesChanged = true;
        }
      }
    }

    if (statusesChanged) writeArticleStorage(ARTICLE_STATUS_STORAGE_KEY, JSON.stringify(statuses));
    if (notesChanged) writeArticleStorage(ARTICLE_NOTES_STORAGE_KEY, JSON.stringify(notes));
    if (stagedChanged) {
      writeArticleStorage(ARTICLE_STAGED_STORAGE_KEY, JSON.stringify([...stagedSet]));
    }
    if (stagedNotesChanged) {
      writeArticleStorage(ARTICLE_STAGED_NOTES_KEY, JSON.stringify(stagedNotes));
    }
    if (metaChanged) writeArticleStorage(ARTICLE_META_STORAGE_KEY, JSON.stringify(metaMap));
    if (customArticlesChanged) {
      const nextCustomList = Array.from(customBySlug.values());
      if (nextCustomList.length === 0) removeArticleStorage(CUSTOM_ARTICLES_STORAGE_KEY);
      else writeArticleStorage(CUSTOM_ARTICLES_STORAGE_KEY, JSON.stringify(nextCustomList));
    }

    if (
      statusesChanged ||
      notesChanged ||
      stagedChanged ||
      stagedNotesChanged ||
      metaChanged ||
      customArticlesChanged
    ) {
      window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
    }
  } catch {
    // Ignore restricted storage errors
  }
}

const DEFAULT_COVER_SRC = '/articles/covers/why-you-remember-the-road.webp';
const DEFAULT_SCENE_SRC = '/articles/scenes/spatial-mind/why-you-remember-the-road-01.webp';

export function createDefaultSceneStop(
  stop: number,
  sectionTitle = 'The puzzle',
): ArticleSceneBlock {
  const sectionId = slugifyArticleText(sectionTitle);
  return {
    kind: 'scene',
    sectionId,
    stop,
    locus: `custom-stop-${String(stop).padStart(2, '0')}`,
    room: stop === 1 ? 'Turnstile hall' : `Workshop stop ${stop}`,
    setting: stop === 1 ? 'hall' : 'workshop',
    cast: 'tya',
    supportCast: 'leo',
    interaction: 'Tya and Leo test the mechanism on a physical brass model.',
    art: DEFAULT_SCENE_SRC,
    action: 'Tya traces the route on the workbench while Leo checks the counterweight.',
    meaning: 'A concrete spatial anchor turns an abstract rule into a retrievable cue.',
    probe: 'What physical cue makes this step impossible to confuse with the last one?',
    beat: sectionTitle,
    connection: 'This room anchors the section claim so the next stop can build on it.',
  };
}

export function createStarterArticleDraft(partial?: Partial<Article>): Article {
  const seriesId = partial?.seriesId ?? 'spatial-mind';
  const category = partial?.category ?? 'Memory science';
  const title = partial?.title ?? 'Untitled Studio Article';
  const slug = partial?.slug ?? slugifyArticleSlug(title, 'untitled-studio-article');
  const today = new Date().toISOString().slice(0, 10);
  const firstScene = createDefaultSceneStop(1, 'The core mechanism');

  const defaultBlocks: ArticleBlock[] = [
    {
      kind: 'callout',
      tone: 'key',
      title: 'The short answer',
      id: 'callout-key-1',
      paragraphs: [
        [
          {
            kind: 'text',
            text: 'State the direct answer in one crisp paragraph before unpacking the mechanism.',
          },
        ],
      ],
      items: [],
    },
    {
      kind: 'heading',
      level: 2,
      text: 'The core mechanism',
      id: 'the-core-mechanism',
    },
    firstScene,
    {
      kind: 'paragraph',
      spans: [
        {
          kind: 'text',
          text: 'Open with a concrete scene or everyday paradox, then connect it to the underlying evidence.',
        },
      ],
    },
    {
      kind: 'callout',
      tone: 'summary',
      title: 'What to remember',
      id: 'what-to-remember',
      paragraphs: [],
      items: [
        [
          {
            kind: 'text',
            text: 'Anchor each section in a distinct physical room and action.',
          },
        ],
      ],
    },
    {
      kind: 'callout',
      tone: 'try',
      title: 'Try this today',
      id: 'callout-try-1',
      paragraphs: [
        [
          {
            kind: 'text',
            text: 'Walk back through the rooms once from memory without looking at the headings.',
          },
        ],
      ],
      items: [],
    },
  ];

  const doc =
    partial?.doc ??
    articleBlocksToDoc(defaultBlocks, [
      'Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. Psychological Science, 17(3), 249-255.',
    ]);
  const scenes = articleScenes({ doc });
  const leadScene = scenes[0] ?? firstScene;

  return {
    slug,
    seriesId,
    part: partial?.part ?? 1,
    title,
    dek:
      partial?.dek ??
      'A research-backed exploration of how spatial cues and active retrieval shape durable understanding.',
    question:
      partial?.question ??
      'Why does a concrete spatial cue outperform passive rereading when you need the idea later?',
    bigIdea:
      partial?.bigIdea ??
      'Durable memory comes from distinct retrieval cues tied to a structured causal route, not repeated exposure.',
    cover: partial?.cover ?? {
      src: DEFAULT_COVER_SRC,
      alt: `${leadScene.room}: Tya and Leo inspect the main memory locus.`,
      room: leadScene.room,
      probe: leadScene.probe,
      lead: leadScene.cast,
      support: ['leo', 'ness'],
      glimpses: [1],
    },
    highlight: partial?.highlight ?? {
      src: leadScene.art,
      alt: `${leadScene.room}: Tya ${leadScene.action}`,
      room: leadScene.room,
    },
    readingMinutes: partial?.readingMinutes ?? estimateReadingMinutes(doc),
    sceneCount: scenes.length,
    category,
    date: partial?.date ?? today,
    tags: partial?.tags ?? ['retrieval', 'memory-palace'],
    hero: partial?.hero ?? {
      src: DEFAULT_COVER_SRC,
      alt: `${title} hero illustration`,
    },
    video: partial?.video ?? null,
    doc,
  };
}

const customArticlesOf = memoizePure((raw: string): Article[] => {
  try {
    const parsed = JSON.parse(raw || '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    // Drafts saved before articles became block documents are upgraded as they load.
    return parsed.flatMap((item) => {
      if (!item || typeof item !== 'object' || typeof (item as Article).title !== 'string') {
        return [];
      }
      const article = upgradeArticle(item);
      return article ? [article] : [];
    });
  } catch {
    return [];
  }
}, 1);

export function listCustomArticles(): Article[] {
  if (typeof window === 'undefined') return [];
  try {
    return customArticlesOf(readArticleStorage(CUSTOM_ARTICLES_STORAGE_KEY) ?? '');
  } catch {
    return [];
  }
}

export function getCustomArticle(slug: string): Article | null {
  return listCustomArticles().find((article) => article.slug === slug) ?? null;
}

/** Returns false when storage refused the write (quota, restricted context). */
function writeCustomArticles(articles: readonly Article[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (articles.length === 0) removeArticleStorage(CUSTOM_ARTICLES_STORAGE_KEY);
    else writeArticleStorage(CUSTOM_ARTICLES_STORAGE_KEY, JSON.stringify(articles));
    window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
    return true;
  } catch {
    // Storage may be unavailable in restricted contexts
    return false;
  }
}

/**
 * Slugs whose latest save storage refused. Every article body shares one key,
 * so inline images and hydrated server bodies can push it past the quota; the
 * save must then not be treated (or announced) as kept on this device.
 */
const unstoredArticleSlugs = accountScopedMap<string, true>();

export function isArticleSavedOnThisDevice(slug: string): boolean {
  return !unstoredArticleSlugs.has(slug);
}

/**
 * Saves a custom article in this browser and holds it as a pending upload
 * until the server takes it. `create` marks a new article, so the upload asks
 * the server to refuse a slug it already holds instead of overwriting it.
 */
export function saveCustomArticle(article: Article, options?: { create?: boolean }): Article {
  const normalized: Article = {
    ...article,
    slug: slugifyArticleSlug(article.slug || article.title, 'custom-article'),
    readingMinutes: estimateReadingMinutes(article.doc),
    sceneCount: articleScenes(article).length,
  };
  const current = listCustomArticles().filter((item) => item.slug !== normalized.slug);
  const pending = listPendingArticleUploads();
  if (!(normalized.slug in pending)) {
    const base = getArticleMetadata(normalized.slug).updatedAt;
    pending[normalized.slug] = options?.create
      ? { create: true }
      : { create: false, ...(base ? { base } : {}) };
    writePendingArticleUploads(pending);
  }
  localArticleSaves.set(normalized.slug, localArticleSaveCount(normalized.slug) + 1);
  if (writeCustomArticles([normalized, ...current])) unstoredArticleSlugs.delete(normalized.slug);
  else unstoredArticleSlugs.set(normalized.slug, true);
  return normalized;
}

export function deleteCustomArticle(slug: string): void {
  markArticleUploaded(slug);
  const current = listCustomArticles().filter((item) => item.slug !== slug);
  writeCustomArticles(current);
}
