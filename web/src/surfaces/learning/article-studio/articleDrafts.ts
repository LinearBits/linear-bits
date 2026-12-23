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
import {
  ARTICLE_META_STORAGE_KEY,
  ARTICLE_NOTES_STORAGE_KEY,
  ARTICLE_STAGED_NOTES_KEY,
  ARTICLE_STAGED_STORAGE_KEY,
  ARTICLE_STATUS_STORAGE_KEY,
  CUSTOM_ARTICLES_EVENT,
  type ServerHydratedArticleInput,
  type StudioArticleMetadata,
  type StudioArticleStatus,
  type StudioArticleVersionSummary,
  applyServerArticleStatuses,
  getArticleMetadata,
  getArticleReviewNotes,
  getArticleStagedNote,
  getArticleStatus,
  isArticleArchived,
  isArticleStaged,
  listArticleMetadata,
  listArticleReviewNotes,
  listArticleStagedNotes,
  listArticleStatuses,
  listStagedArticleSlugs,
  normalizeStudioArticleStatus,
  replaceArticleMetadata,
  setArticleArchived,
  setArticleMetadata,
  setArticleStagedNote,
  setArticleStatus,
  toggleArticleStaged,
} from './articleDraftMeta';
import {
  type PendingArticleUpload,
  clearPendingArticleMove,
  fullArticlePayload,
  getPendingArticleUpload,
  listPendingArticleMoves,
  listPendingArticleUploadSlugs,
  listPendingArticleUploads,
  rebasePendingArticleUpload,
  recordPendingArticleMove,
  restartPendingArticleUpload,
  sameArticleBody,
  uniqueArticleSlug,
  writePendingArticleUploads,
} from './articleDraftPending';
import {
  readArticleStorage,
  removeArticleStorage,
  writeArticleStorage,
} from './articleDraftStorage';
import { createDefaultSceneStop, createStarterArticleDraft } from './articleDraftTemplates';
import type { Article } from './types';

export {
  type ArticleCalloutTone,
  type ArticleCastMember,
  type ArticleSceneBlock,
  CUSTOM_ARTICLES_EVENT,
  type PendingArticleUpload,
  type ServerHydratedArticleInput,
  type StudioArticleMetadata,
  type StudioArticleStatus,
  type StudioArticleVersionSummary,
  applyServerArticleStatuses,
  articleBody,
  clearPendingArticleMove,
  createDefaultSceneStop,
  createStarterArticleDraft,
  docToEditorJson,
  editorJsonToDoc,
  estimateReadingMinutes,
  evaluateArticleContract,
  exportArticleCatalogJson,
  exportArticleMarkdown,
  extractScenesFromBlocks,
  getArticleMetadata,
  getArticleReviewNotes,
  getArticleStagedNote,
  getArticleStatus,
  getPendingArticleUpload,
  htmlToSpans,
  importArticleMarkdown,
  isArticleArchived,
  isArticleStaged,
  keepRoomsInDoc,
  listPendingArticleMoves,
  listPendingArticleUploadSlugs,
  listStagedArticleSlugs,
  rebasePendingArticleUpload,
  recordPendingArticleMove,
  replaceArticleMetadata,
  restartPendingArticleUpload,
  sameArticleBody,
  setArticleArchived,
  setArticleMetadata,
  setArticleStagedNote,
  setArticleStatus,
  slugifyArticleSlug,
  slugifyArticleText,
  spansToHtml,
  spansToMarkdown,
  toggleArticleStaged,
  uniqueArticleSlug,
  upgradeArticle,
};

const CUSTOM_ARTICLES_STORAGE_KEY = 'article-studio:custom-articles:v1';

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
