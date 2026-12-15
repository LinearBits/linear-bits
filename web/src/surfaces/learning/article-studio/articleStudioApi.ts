import { apiUrl } from '@linearbits/shared/api/request';
import { currentAccountSession } from '@/lib/session/accountSession';
import { accountScopedMap } from '@/lib/session/accountScopedMap';
import {
  CUSTOM_ARTICLES_EVENT,
  type ServerHydratedArticleInput,
  type StudioArticleStatus,
  type StudioArticleVersionSummary,
  applyServerArticlesHydration,
  createStarterArticleDraft,
  deleteCustomArticle,
  getArticleMetadata,
  getArticleReviewNotes,
  getArticleStagedNote,
  getArticleStatus,
  getCustomArticle,
  clearPendingArticleMove,
  getPendingArticleUpload,
  importArticleMarkdown,
  isArticleSavedOnThisDevice,
  isArticleStaged,
  knownStudioArticleSlugs,
  listPendingArticleMoves,
  listPendingArticleUploadSlugs,
  localArticleSaveCount,
  markArticleUploaded,
  rebasePendingArticleUpload,
  replaceArticleMetadata,
  restartPendingArticleUpload,
  sameArticleBody,
  saveCustomArticle,
  setArticleArchived,
  setArticleMetadata,
  setArticleStagedNote,
  setArticleStatus,
  slugifyArticleText,
  toggleArticleStaged,
  uniqueArticleSlug,
} from './articleDrafts';
import { allStudioArticlesWithCompanions } from './catalog';
import type { Article } from './types';

export type StudioAIAction =
  | 'script_polish'
  | 'script_hook'
  | 'script_merge_flagship'
  | 'script_shorts'
  | 'script_publish_pack'
  | 'script_to_article'
  | 'article_to_script'
  | 'article_copilot'
  | 'hook_generator'
  | 'shorts_repurpose'
  | 'seo_metadata';

export interface StudioArticleSummaryRecord {
  slug: string;
  title: string;
  subtitle: string;
  status: StudioArticleStatus;
  category: string;
  difficulty: string;
  pattern: string;
  readMinutes: number;
  featured: boolean;
  isBookmarked: boolean;
  isStaged: boolean;
  stagedNote: string;
  isArchived?: boolean;
  archivedAt?: string;
  summary: string;
  invariant: string;
  activeVersionNumber?: number;
  versions?: StudioArticleVersionSummary[];
  tags: string[];
  reviewNotes: string;
  updatedAt: string;
}

export interface YouTubeStudioAIStatus {
  configured: boolean;
  serverConfigured?: boolean;
  profileConfigured?: boolean;
  sessionConfigured?: boolean;
  provider: string;
  activeModel: string;
  availableModels: string[];
  keyHint?: string;
}

export interface YouTubeStudioAIGenerateRequest {
  action: StudioAIAction;
  model?: string;
  apiKey?: string;
  scriptId?: string;
  title?: string;
  pattern?: string;
  difficulty?: string;
  keyConcept?: string;
  transcript?: string;
  problemTranscript?: string;
  methodTranscript?: string;
  articleMarkdown?: string;
  customPrompt?: string;
}

export interface YouTubeStudioAIGenerateResponse {
  action: StudioAIAction;
  source: 'openai' | 'studio-engine';
  provider: string;
  model: string;
  title: string;
  subtitle: string;
  transcript: string;
  articleBody: string;
  summary: string;
  keyConcept: string;
  youtubeDesc: string;
  thumbnailIdea: string;
  hooks: string[];
  titles: string[];
  shorts: Array<{ title: string; script: string }>;
  tags: string[];
  reviewNotes: string[];
  generatedAt: string;
}

function canSyncOverNetwork(): boolean {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return false;
  }
  if (import.meta.env.MODE !== 'test') {
    return true;
  }
  return Boolean((window.fetch as { mock?: unknown }).mock);
}

export type StudioRequestErrorKind = 'unavailable' | 'conflict' | 'not_found' | 'rejected';

export class StudioRequestError extends Error {
  readonly kind: StudioRequestErrorKind;
  readonly status: number;

  constructor(kind: StudioRequestErrorKind, status: number, message: string) {
    super(message);
    this.name = 'StudioRequestError';
    this.kind = kind;
    this.status = status;
  }
}

export function isStudioConflict(error: unknown): boolean {
  return error instanceof StudioRequestError && error.kind === 'conflict';
}

/**
 * The server holds a different copy of an article than the edit this browser
 * is sending was based on. The composer offers the writer the choice:
 * {@link keepLocalArticleCopy} or {@link takeServerArticleCopy}.
 */
export class StudioArticleConflictError extends StudioRequestError {
  readonly slug: string;
  /**
   * The server revision the writer was shown, or null when the server held no
   * copy. "Keep my copy" sends it as the base, so a change landing after the
   * prompt is refused again instead of overwritten unseen.
   */
  readonly serverUpdatedAt: string | null;

  constructor(slug: string, serverUpdatedAt: string | null) {
    super(
      'conflict',
      409,
      `/${slug} changed on the server after this copy was saved here. Keep your copy, or use the server copy.`,
    );
    this.name = 'StudioArticleConflictError';
    this.slug = slug;
    this.serverUpdatedAt = serverUpdatedAt;
  }
}

function isStudioUnavailable(error: unknown): boolean {
  return !(error instanceof StudioRequestError) || error.kind === 'unavailable';
}

const STUDIO_OFFLINE_MESSAGE = 'Studio could not reach the server. Retry when connected.';
const STUDIO_ERROR_MESSAGES: Record<StudioRequestErrorKind, string> = {
  unavailable: STUDIO_OFFLINE_MESSAGE,
  conflict: 'This changed in another tab or session. Reload the studio and try again.',
  not_found: 'This record no longer exists on the server.',
  rejected: 'The server refused this change.',
};

async function studioRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await window.fetch(apiUrl(path), {
      credentials: 'include',
      ...init,
      headers: {
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    });
  } catch {
    throw new StudioRequestError('unavailable', 0, STUDIO_OFFLINE_MESSAGE);
  }
  const contentType = res.headers?.get?.('content-type') ?? '';
  if (res.ok && !contentType.includes('text/html')) {
    const text = res.status === 204 ? '' : await res.text();
    try {
      return (text ? JSON.parse(text) : undefined) as T;
    } catch {
      throw new StudioRequestError('unavailable', res.status, STUDIO_OFFLINE_MESSAGE);
    }
  }
  if (res.ok) throw new StudioRequestError('unavailable', res.status, STUDIO_OFFLINE_MESSAGE);
  let message = '';
  try {
    const body = (await res.json()) as { error?: unknown };
    if (typeof body?.error === 'string') message = body.error.trim();
  } catch {
    // No JSON body: the generic message for the status applies.
  }
  const kind: StudioRequestErrorKind =
    res.status === 409 || res.status === 428
      ? 'conflict'
      : res.status === 404
        ? 'not_found'
        : res.status >= 500 || res.status === 408 || res.status === 429
          ? 'unavailable'
          : 'rejected';
  throw new StudioRequestError(kind, res.status, message || STUDIO_ERROR_MESSAGES[kind]);
}

export function buildStudioArticlesCatalog(): StudioArticleSummaryRecord[] {
  const articles = allStudioArticlesWithCompanions();
  return articles.map((article, idx) => {
    const meta = getArticleMetadata(article.slug);
    return {
      slug: article.slug,
      title: article.title,
      subtitle: article.dek,
      status: getArticleStatus(article.slug),
      category: article.category,
      difficulty: meta.difficulty || 'Intermediate',
      pattern: article.seriesId,
      readMinutes: article.readingMinutes,
      featured: meta.featured ?? idx < 4,
      isBookmarked: meta.isBookmarked ?? idx < 2,
      isStaged: isArticleStaged(article.slug),
      stagedNote: getArticleStagedNote(article.slug),
      ...(meta.isArchived
        ? { isArchived: true, ...(meta.archivedAt ? { archivedAt: meta.archivedAt } : {}) }
        : {}),
      summary: article.dek,
      invariant: article.bigIdea,
      activeVersionNumber: meta.activeVersionNumber ?? 1,
      ...(meta.versions ? { versions: meta.versions } : {}),
      tags: [...article.tags],
      reviewNotes: getArticleReviewNotes(article.slug),
      updatedAt: meta.updatedAt || article.date,
    };
  });
}

async function patchStudioArticleFields(
  slug: string,
  fields: Record<string, unknown>,
  keepalive = false,
  adopt: (srv: ServerHydratedArticleInput) => ServerHydratedArticleInput = (srv) => srv,
): Promise<void> {
  if (!canSyncOverNetwork()) return;
  // A status or note change applies to the copy the server holds. A save that
  // reached only this browser goes first: otherwise a publish puts the older
  // server body live, or answers 404 for an article the server has never seen
  // while this browser shows it as changed. A page-hide flush cannot wait for a
  // whole article upload; that upload carries the note when it is sent.
  const unsent = !keepalive && getPendingArticleUpload(slug) ? getCustomArticle(slug) : null;
  let patch = fields;
  if (unsent) {
    let created: Record<string, unknown> | null;
    try {
      created = await queueStudioArticleUpload(unsent, undefined);
    } catch (error) {
      if (isStudioUnavailable(error)) {
        throw new StudioRequestError('unavailable', 0, STUDIO_OFFLINE_MESSAGE);
      }
      throw error;
    }
    // A new article's create already set these fields on the server (the caller
    // stored them here first). Sending them again only let a failed PATCH roll
    // this browser back from what the server now holds, e.g. live but shown in review.
    const carried = created;
    if (carried) {
      patch = Object.fromEntries(
        Object.entries(fields).filter(
          ([key, value]) => !(Object.hasOwn(carried, key) && carried[key] === value),
        ),
      );
      if (Object.keys(patch).length === 0) return;
    }
  }
  try {
    const srv = await studioRequest<ServerHydratedArticleInput>(
      `/api/admin/youtube/articles/${encodeURIComponent(slug)}/status`,
      { method: 'PATCH', body: JSON.stringify(patch), ...(keepalive ? { keepalive } : {}) },
    );
    if (srv?.slug) applyServerArticlesHydration([adopt(srv)]);
  } catch (error) {
    const unsentNewArticle =
      keepalive &&
      error instanceof StudioRequestError &&
      error.kind === 'not_found' &&
      getPendingArticleUpload(slug)?.create === true;
    if (!unsentNewArticle) throw error;
  }
}

const resendingUploads = accountScopedMap<string, Promise<void>>();

/**
 * Sends the saves that reached only this browser (the server was unreachable), as the save
 * banner promises on the studio's next load. Until the server takes a copy, other devices never
 * see it and this browser keeps its own. Offline stops the pass; a conflict or refusal stays
 * pending for the writer's next save, which reports it.
 */
export function resendPendingArticleUploads(): Promise<void> {
  if (!canSyncOverNetwork()) return Promise.resolve();
  const { identity } = currentAccountSession();
  if (resendingUploads.has(identity)) return resendingUploads.get(identity) as Promise<void>;
  const run = (async () => {
    for (const slug of listPendingArticleUploadSlugs()) {
      const article = getCustomArticle(slug);
      if (!article) {
        markArticleUploaded(slug);
        continue;
      }
      try {
        await saveStudioArticleToServer(article, { alreadySavedLocally: true });
      } catch (error) {
        if (isStudioUnavailable(error)) return;
      }
    }
    // Renames whose new copy reached the server but whose old slug's unpublish did not.
    const unsent = new Set(listPendingArticleUploadSlugs());
    for (const to of new Set(Object.values(listPendingArticleMoves()))) {
      if (!unsent.has(to)) await settlePendingArticleMoves(to);
    }
  })().finally(() => {
    if (resendingUploads.get(identity) === run) resendingUploads.delete(identity);
  });
  resendingUploads.set(identity, run);
  return run;
}

export async function toggleStudioArticleStaged(
  slug: string,
  stagedNote?: string,
): Promise<{ isStaged: boolean; stagedNote: string }> {
  const wasStaged = isArticleStaged(slug);
  const previousNote = getArticleStagedNote(slug);
  const nextStaged = toggleArticleStaged(slug, stagedNote);
  const currentNote = getArticleStagedNote(slug);
  try {
    await patchStudioArticleFields(slug, {
      isStaged: nextStaged,
      ...(currentNote !== previousNote ? { stagedNote: currentNote } : {}),
    });
  } catch (error) {
    toggleArticleStaged(slug, wasStaged);
    if (currentNote !== previousNote) setArticleStagedNote(slug, previousNote);
    throw error;
  }
  return { isStaged: nextStaged, stagedNote: currentNote };
}

export async function setStudioArticleArchived(slug: string, archived: boolean): Promise<boolean> {
  const previousMetadata = getArticleMetadata(slug);
  const wasStaged = isArticleStaged(slug);
  setArticleArchived(slug, archived);
  if (!canSyncOverNetwork()) return archived;
  try {
    const srv = await studioRequest<ServerHydratedArticleInput>(
      `/api/admin/youtube/articles/${encodeURIComponent(slug)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ isArchived: archived }),
      },
    );
    if (srv?.slug === slug && srv.isArchived === archived) {
      applyServerArticlesHydration([srv]);
      return archived;
    }
  } catch {
    // Handled below with the refusal.
  }
  replaceArticleMetadata(slug, previousMetadata);
  if (wasStaged && !isArticleStaged(slug)) toggleArticleStaged(slug, true);
  throw new Error(`Could not ${archived ? 'archive' : 'restore'} this article. Try again.`);
}

const pendingArticleNoteTimers = accountScopedMap<string, ReturnType<typeof setTimeout>>();

async function patchArticleStagedNoteNetwork(
  slug: string,
  stagedNote: string,
  keepalive = false,
): Promise<void> {
  // The echo answers the note as it was sent; a newer keystroke since then is
  // already stored here (and its own save is queued), so it keeps the field.
  await patchStudioArticleFields(slug, { stagedNote }, keepalive, (srv) => {
    if (getArticleStagedNote(slug) === stagedNote && !pendingArticleNoteTimers.has(slug)) {
      return srv;
    }
    const { stagedNote: _echoed, ...rest } = srv;
    return rest;
  });
}

function announceStudioArticlesChange(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
}

export async function flushStudioArticleStagedNote(slug: string): Promise<void> {
  const existing = pendingArticleNoteTimers.get(slug);
  if (existing !== undefined) {
    clearTimeout(existing);
    pendingArticleNoteTimers.delete(slug);
    announceStudioArticlesChange();
    // Callers fire this from blur and pagehide; like the debounced save, a
    // refusal leaves the note stored here instead of an unhandled rejection.
    await patchArticleStagedNoteNetwork(slug, getArticleStagedNote(slug), true).catch(
      () => undefined,
    );
  }
}

export async function flushAllStudioArticleStagedNotes(): Promise<void> {
  const slugs = Array.from(pendingArticleNoteTimers.keys());
  await Promise.all(slugs.map((slug) => flushStudioArticleStagedNote(slug)));
}

/**
 * Each keystroke lands in storage at once; the studio lists, which rebuild the
 * whole catalog from storage on the change event, hear about it (and the
 * server gets it) once typing pauses. The field shows its own draft meanwhile.
 */
export async function updateStudioArticleStagedNote(
  slug: string,
  stagedNote: string,
  flushImmediate = false,
): Promise<string> {
  setArticleStagedNote(slug, stagedNote, flushImmediate);
  const existing = pendingArticleNoteTimers.get(slug);
  if (existing !== undefined) {
    clearTimeout(existing);
    pendingArticleNoteTimers.delete(slug);
  }
  if (flushImmediate) {
    if (canSyncOverNetwork()) await patchArticleStagedNoteNetwork(slug, stagedNote);
  } else {
    const timer = setTimeout(() => {
      if (!pendingArticleNoteTimers.delete(slug)) return; // Its account left with it.
      announceStudioArticlesChange();
      if (canSyncOverNetwork()) {
        void patchArticleStagedNoteNetwork(slug, getArticleStagedNote(slug)).catch(() => undefined);
      }
    }, 400);
    pendingArticleNoteTimers.set(slug, timer);
  }
  return stagedNote;
}

/** The server's row for a slug, read fresh, or null when it holds none. */
async function fetchServerArticleRow(slug: string): Promise<ServerHydratedArticleInput | null> {
  const payload = await studioRequest<{ articles?: ServerHydratedArticleInput[] }>(
    '/api/admin/youtube/articles',
    { cache: 'no-store' },
  );
  return payload?.articles?.find((item) => item?.slug === slug) ?? null;
}

async function fetchServerArticleUpdatedAt(slug: string): Promise<string | null> {
  const found = await fetchServerArticleRow(slug);
  return typeof found?.updatedAt === 'string' && found.updatedAt ? found.updatedAt : null;
}

function uniqueStudioArticleSlug(base: string): string {
  const taken = knownStudioArticleSlugs();
  for (const article of allStudioArticlesWithCompanions()) taken.add(article.slug);
  return uniqueArticleSlug(base, (slug) => taken.has(slug));
}

/** Each slug's upload in flight, settled either way; the next one for the slug waits on it. */
const articleUploads = accountScopedMap<string, Promise<void>>();

export async function saveStudioArticleToServer(
  article: Article,
  options?: {
    status?: StudioArticleStatus;
    reviewNotes?: string;
    featured?: boolean;
    isBookmarked?: boolean;
    versionLabel?: string;
    alreadySavedLocally?: boolean;
  },
): Promise<Article> {
  const saved = options?.alreadySavedLocally ? article : saveCustomArticle(article);
  if (options?.status !== undefined || options?.reviewNotes !== undefined) {
    setArticleStatus(
      saved.slug,
      options.status ?? getArticleStatus(saved.slug),
      options.reviewNotes,
    );
  }
  if (options?.featured !== undefined || options?.isBookmarked !== undefined) {
    setArticleMetadata(saved.slug, {
      ...(options.featured !== undefined ? { featured: options.featured } : {}),
      ...(options.isBookmarked !== undefined ? { isBookmarked: options.isBookmarked } : {}),
    });
  }
  if (!canSyncOverNetwork()) return saved;
  await queueStudioArticleUpload(saved, options);
  return saved;
}

type StudioArticleUploadOptions =
  | {
      status?: StudioArticleStatus;
      reviewNotes?: string;
      featured?: boolean;
      isBookmarked?: boolean;
      versionLabel?: string;
    }
  | undefined;

/**
 * One upload per slug at a time (the studio-open resend, a publish's upload and
 * a composer save can overlap): the next reads the revision the previous one
 * left instead of sending the same base and losing to a 409. Resolves to the
 * status fields a create sent, or null for an edit.
 */
function queueStudioArticleUpload(
  saved: Article,
  options: StudioArticleUploadOptions,
): Promise<Record<string, unknown> | null> {
  const saveCount = localArticleSaveCount(saved.slug);
  const previous = articleUploads.get(saved.slug);
  const run = previous
    ? previous.then(() => uploadStudioArticle(saved, saveCount, options))
    : uploadStudioArticle(saved, saveCount, options);
  const settled = run.then(
    () => undefined,
    () => undefined,
  );
  articleUploads.set(saved.slug, settled);
  void settled.then(() => {
    if (articleUploads.get(saved.slug) === settled) articleUploads.delete(saved.slug);
  });
  return run;
}

async function uploadStudioArticle(
  saved: Article,
  saveCount: number,
  options: StudioArticleUploadOptions,
  retryBase?: string,
): Promise<Record<string, unknown> | null> {
  const currentMeta = getArticleMetadata(saved.slug);
  const pending = getPendingArticleUpload(saved.slug);
  let create = retryBase ? false : (pending?.create ?? false);
  let base = retryBase ?? (pending ? pending.base : currentMeta.updatedAt);
  try {
    if (!create && !base) {
      base = (await fetchServerArticleUpdatedAt(saved.slug)) ?? undefined;
      create = !base;
    }
    const created: Record<string, unknown> | null = create
      ? {
          status: options?.status ?? getArticleStatus(saved.slug),
          isStaged: isArticleStaged(saved.slug),
          stagedNote: getArticleStagedNote(saved.slug),
          reviewNotes: options?.reviewNotes ?? getArticleReviewNotes(saved.slug),
          ...(currentMeta.featured !== undefined ? { featured: currentMeta.featured } : {}),
          ...(currentMeta.isBookmarked !== undefined
            ? { isBookmarked: currentMeta.isBookmarked }
            : {}),
        }
      : null;
    const srv = await studioRequest<ServerHydratedArticleInput>(
      `/api/admin/youtube/articles/${encodeURIComponent(saved.slug)}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          title: saved.title,
          subtitle: saved.dek,
          category: saved.category,
          pattern: saved.seriesId,
          readMinutes: saved.readingMinutes,
          summary: saved.dek,
          invariant: saved.bigIdea,
          tags: saved.tags,
          article: saved,
          createNewVersion: true,
          versionLabel: options?.versionLabel || 'Studio Block Composer Save',
          ...(created
            ? {
                create: true,
                difficulty: currentMeta.difficulty || 'Intermediate',
                ...created,
              }
            : {
                expectedUpdatedAt: base,
                ...(options?.status !== undefined ? { status: options.status } : {}),
                ...(options?.reviewNotes !== undefined ? { reviewNotes: options.reviewNotes } : {}),
                ...(options?.featured !== undefined ? { featured: options.featured } : {}),
                ...(options?.isBookmarked !== undefined
                  ? { isBookmarked: options.isBookmarked }
                  : {}),
              }),
        }),
      },
    );
    // A save made here while this request was out is newer than what the server
    // took: it stays pending (and the server's older body must not replace it).
    if (localArticleSaveCount(saved.slug) === saveCount) markArticleUploaded(saved.slug);
    else rebasePendingArticleUpload(saved.slug, srv?.updatedAt);
    if (srv?.slug) applyServerArticlesHydration([srv]);
    await settlePendingArticleMoves(saved.slug);
    return created;
  } catch (error) {
    if (isStudioUnavailable(error)) {
      throw new StudioRequestError(
        'unavailable',
        error instanceof StudioRequestError ? error.status : 0,
        isArticleSavedOnThisDevice(saved.slug)
          ? 'Saved on this device only: the server could not be reached. The studio sends it again when it next loads.'
          : 'Not saved: the server could not be reached and this browser is out of storage space. Keep this page open and save again once you are back online.',
      );
    }
    if (isStudioConflict(error) && !(error instanceof StudioArticleConflictError)) {
      return reconcileUploadConflict(saved, saveCount, options, create, error, retryBase);
    }
    throw error;
  }
}

/**
 * A 409 on an upload. The base this browser sent is older than the server's
 * copy: either the server already took this very copy (its response was lost,
 * so the pending entry kept the old base), or another tab or device changed
 * the article. The first is settled silently; the second is the writer's call
 * ({@link StudioArticleConflictError}). Before this, every later save,
 * publish and delete repeated the stale base and was refused for good.
 */
async function reconcileUploadConflict(
  saved: Article,
  saveCount: number,
  options: StudioArticleUploadOptions,
  create: boolean,
  conflict: unknown,
  retryBase: string | undefined,
): Promise<Record<string, unknown> | null> {
  let row: ServerHydratedArticleInput | null;
  try {
    row = await fetchServerArticleRow(saved.slug);
  } catch {
    throw conflict;
  }
  if (row && sameArticleBody(row.article, saved)) {
    const carriesFields =
      options?.status !== undefined ||
      options?.reviewNotes !== undefined ||
      options?.featured !== undefined ||
      options?.isBookmarked !== undefined;
    // The status, notes or flags this upload carried still have to land.
    if (carriesFields && retryBase === undefined && row.updatedAt) {
      return uploadStudioArticle(saved, saveCount, options, row.updatedAt);
    }
    if (localArticleSaveCount(saved.slug) === saveCount) markArticleUploaded(saved.slug);
    else rebasePendingArticleUpload(saved.slug, row.updatedAt);
    applyServerArticlesHydration([row]);
    await settlePendingArticleMoves(saved.slug);
    return null;
  }
  // A new article that met a stored slug is another article: never offer to overwrite it.
  if (create) throw conflict;
  throw new StudioArticleConflictError(saved.slug, row?.updatedAt || null);
}

/**
 * Keep this browser's copy: it becomes a new version on top of the server
 * revision the conflict showed (`serverUpdatedAt`, from
 * {@link StudioArticleConflictError}), or re-creates the article when the
 * server held none. Never a fresh read: a colleague's save that lands after
 * the prompt must be refused again, not overwritten unseen.
 */
export async function keepLocalArticleCopy(
  slug: string,
  serverUpdatedAt: string | null,
): Promise<void> {
  const local = getCustomArticle(slug);
  if (!local) return;
  restartPendingArticleUpload(slug, serverUpdatedAt || undefined);
  await queueStudioArticleUpload(local, undefined);
}

/**
 * Use the server's copy: drop this browser's unsent save and load the server
 * version in its place. Null when the server holds no copy, and then the local
 * one is removed too.
 */
export async function takeServerArticleCopy(slug: string): Promise<Article | null> {
  const row = await fetchServerArticleRow(slug);
  markArticleUploaded(slug);
  if (!row) {
    deleteCustomArticle(slug);
    return null;
  }
  applyServerArticlesHydration([row]);
  return getCustomArticle(slug);
}

/**
 * Unpublish the old slug of every rename that moved onto `toSlug`, now that
 * its copy is on the server. A failure stays recorded and is retried on the
 * next upload or studio load; the upload itself already succeeded.
 */
async function settlePendingArticleMoves(toSlug: string): Promise<void> {
  for (const [from, to] of Object.entries(listPendingArticleMoves())) {
    if (to !== toSlug) continue;
    try {
      await settleArticleMove(from);
    } catch {
      // Stays recorded for the next upload or studio load.
    }
  }
}

/**
 * Unpublish a rename's old slug and forget the move. Resolves at once when an
 * upload already did it; rejects (keeping the move recorded) when the server
 * refused, so the caller can say the old slug is still live.
 */
export async function settleArticleMove(fromSlug: string): Promise<void> {
  if (!(fromSlug in listPendingArticleMoves())) return;
  try {
    await updateStudioArticleStatus(fromSlug, 'unpublished');
  } catch (error) {
    // Nothing to unpublish: the server never held the old slug.
    if (!(error instanceof StudioRequestError && error.kind === 'not_found')) throw error;
  }
  clearPendingArticleMove(fromSlug);
}

export async function updateStudioArticleStatus(
  slug: string,
  status: StudioArticleStatus,
  reviewNotes?: string,
): Promise<StudioArticleStatus> {
  const previousStatus = getArticleStatus(slug);
  const previousNotes = getArticleReviewNotes(slug);
  const next = setArticleStatus(slug, status, reviewNotes);
  try {
    await patchStudioArticleFields(slug, {
      status: next,
      ...(reviewNotes !== undefined ? { reviewNotes } : {}),
    });
  } catch (error) {
    setArticleStatus(slug, previousStatus, reviewNotes !== undefined ? previousNotes : undefined);
    throw error;
  }
  return next;
}

export async function patchStudioArticleMetadata(
  slug: string,
  patch: {
    status?: StudioArticleStatus;
    reviewNotes?: string;
    featured?: boolean;
    isBookmarked?: boolean;
    activeVersionNumber?: number;
  },
): Promise<void> {
  const previousStatus = getArticleStatus(slug);
  const previousNotes = getArticleReviewNotes(slug);
  const previousMeta = getArticleMetadata(slug);
  if (patch.status !== undefined || patch.reviewNotes !== undefined) {
    setArticleStatus(slug, patch.status ?? getArticleStatus(slug), patch.reviewNotes);
  }
  const metaPatch = {
    ...(patch.featured !== undefined ? { featured: patch.featured } : {}),
    ...(patch.isBookmarked !== undefined ? { isBookmarked: patch.isBookmarked } : {}),
    ...(patch.activeVersionNumber !== undefined
      ? { activeVersionNumber: patch.activeVersionNumber }
      : {}),
  };
  if (Object.keys(metaPatch).length > 0) setArticleMetadata(slug, metaPatch);
  try {
    await patchStudioArticleFields(slug, {
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.reviewNotes !== undefined ? { reviewNotes: patch.reviewNotes } : {}),
      ...metaPatch,
    });
  } catch (error) {
    if (patch.status !== undefined || patch.reviewNotes !== undefined) {
      setArticleStatus(
        slug,
        previousStatus,
        patch.reviewNotes !== undefined ? previousNotes : undefined,
      );
    }
    if (Object.keys(metaPatch).length > 0) replaceArticleMetadata(slug, previousMeta);
    throw error;
  }
}

export async function deleteStudioArticleFromServer(slug: string): Promise<void> {
  if (!canSyncOverNetwork()) {
    deleteCustomArticle(slug);
    return;
  }
  const pending = getPendingArticleUpload(slug);
  const base = pending ? pending.base : getArticleMetadata(slug).updatedAt;
  let srv: { article?: ServerHydratedArticleInput } | undefined;
  try {
    srv = await studioRequest<{ article?: ServerHydratedArticleInput }>(
      `/api/admin/youtube/articles/${encodeURIComponent(slug)}${
        base ? `?expectedUpdatedAt=${encodeURIComponent(base)}` : ''
      }`,
      { method: 'DELETE' },
    );
  } catch (error) {
    if (!(error instanceof StudioRequestError && error.kind === 'not_found')) throw error;
  }
  deleteCustomArticle(slug);
  if (srv?.article?.slug) applyServerArticlesHydration([srv.article]);
}

export async function saveAIArticleDraftToCatalog(input: {
  title: string;
  subtitle: string;
  markdown: string;
  summary: string;
  invariant: string;
  status?: StudioArticleStatus;
}): Promise<string> {
  const status: StudioArticleStatus = input.status ?? 'review';
  const reviewNotes = 'Generated via OpenAI Studio Copilot';
  const baseSlug = slugifyArticleText(input.title || 'ai-studio-article') || 'ai-studio-article';
  const imported = importArticleMarkdown(input.markdown);
  const baseDraft = createStarterArticleDraft({
    slug: uniqueStudioArticleSlug(baseSlug),
    title: input.title || imported.title || 'AI Studio Article Draft',
    dek:
      input.subtitle || imported.dek || input.summary || 'Synthesized from Linear Articles Studio.',
    bigIdea: input.invariant || input.summary || 'Check the invariant before mutating state.',
    ...(imported.doc.blocks.some((block) => block.content.trim() || block.props)
      ? { doc: imported.doc }
      : {}),
  });
  const saved = saveCustomArticle(baseDraft, { create: true });
  setArticleStatus(saved.slug, status, reviewNotes);
  try {
    await saveStudioArticleToServer(saved, {
      alreadySavedLocally: true,
      status,
      reviewNotes,
      versionLabel: 'v1 · OpenAI Draft',
    });
  } catch (error) {
    if (!isStudioUnavailable(error)) {
      deleteCustomArticle(saved.slug);
      throw error;
    }
  }
  return saved.slug;
}

const STUDIO_AI_KEY_STORAGE = 'linear-youtube-studio:openai-config:v1';
const studioAIStorageKey = (memberAccountId?: string | null) =>
  memberAccountId ? `${STUDIO_AI_KEY_STORAGE}:${memberAccountId}` : STUDIO_AI_KEY_STORAGE;
const studioAIPath = (suffix: string, memberAccountId?: string | null) =>
  memberAccountId ? `/api/studio/youtube/ai/${suffix}` : `/api/admin/youtube/ai/${suffix}`;
const studioAIHeaders = (memberAccountId?: string | null): Record<string, string> =>
  memberAccountId ? { 'X-LinearBits-Studio-Account': memberAccountId } : {};

interface StoredOpenAIConfig {
  apiKey?: string;
  model: string;
}

function maskAIKeyHint(key: string): string {
  const chars = Array.from(key.trim());
  if (chars.length === 0) return '';
  if (chars.length <= 8) return 'sk-•••';
  return `${chars.slice(0, 4).join('')}•••${chars.slice(-4).join('')}`;
}

function writeLocalAIConfig(model: string, memberAccountId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(studioAIStorageKey(memberAccountId), JSON.stringify({ model }));
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalAIConfig(memberAccountId?: string | null): StoredOpenAIConfig {
  if (typeof window === 'undefined') return { model: 'gpt-4o' };
  try {
    const raw = window.localStorage.getItem(studioAIStorageKey(memberAccountId));
    if (!raw) return { model: 'gpt-4o' };
    const parsed = JSON.parse(raw) as Partial<StoredOpenAIConfig>;
    return {
      ...(parsed.apiKey ? { apiKey: parsed.apiKey } : {}),
      model: parsed.model || 'gpt-4o',
    };
  } catch {
    return { model: 'gpt-4o' };
  }
}

export async function fetchStudioAIStatus(
  memberAccountId?: string | null,
): Promise<YouTubeStudioAIStatus> {
  const localCfg = readLocalAIConfig(memberAccountId);
  const fallback: YouTubeStudioAIStatus = {
    configured: Boolean(localCfg.apiKey),
    serverConfigured: false,
    profileConfigured: false,
    sessionConfigured: Boolean(localCfg.apiKey),
    provider: 'openai',
    activeModel: localCfg.model || 'gpt-4o',
    availableModels: ['gpt-4o', 'gpt-4o-mini', 'o3-mini'],
    ...(localCfg.apiKey ? { keyHint: `${localCfg.apiKey.slice(0, 4)}•••` } : {}),
  };

  if (!canSyncOverNetwork()) return fallback;
  try {
    const res = await window.fetch(apiUrl(studioAIPath('status', memberAccountId)), {
      method: 'GET',
      credentials: 'include',
      headers: studioAIHeaders(memberAccountId),
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as YouTubeStudioAIStatus;
    if (
      localCfg.apiKey &&
      data.profileConfigured &&
      data.keyHint === maskAIKeyHint(localCfg.apiKey)
    ) {
      writeLocalAIConfig(localCfg.model, memberAccountId);
    }
    return {
      ...data,
      configured: data.configured || Boolean(localCfg.apiKey),
      activeModel: data.activeModel || localCfg.model || 'gpt-4o',
    };
  } catch {
    return fallback;
  }
}

export async function saveStudioAIConfig(
  input: {
    apiKey?: string;
    model?: string;
    clear?: boolean;
  },
  memberAccountId?: string | null,
): Promise<YouTubeStudioAIStatus> {
  const current = readLocalAIConfig(memberAccountId);
  const nextModel = input.model || current.model || 'gpt-4o';
  const nextKey = input.clear ? undefined : input.apiKey?.trim() || current.apiKey;

  if (!canSyncOverNetwork()) {
    writeLocalAIConfig(nextModel, memberAccountId);
    return {
      configured: false,
      serverConfigured: false,
      profileConfigured: false,
      sessionConfigured: false,
      provider: 'openai',
      activeModel: nextModel,
      availableModels: ['gpt-4o', 'gpt-4o-mini', 'o3-mini'],
    };
  }
  const status = await studioRequest<YouTubeStudioAIStatus>(
    studioAIPath('config', memberAccountId),
    {
      method: 'POST',
      headers: studioAIHeaders(memberAccountId),
      body: JSON.stringify({
        apiKey: nextKey ?? '',
        model: nextModel,
        clear: Boolean(input.clear),
      }),
    },
  );
  writeLocalAIConfig(nextModel, memberAccountId);
  return status;
}

function buildClientSideAIFallback(
  req: YouTubeStudioAIGenerateRequest,
): YouTubeStudioAIGenerateResponse {
  const action: StudioAIAction = req.action || 'article_copilot';
  const title = req.title?.trim() || 'Algorithmic Invariant Walkthrough';
  const pattern = req.pattern?.trim() || 'Arrays & Hashing';
  const difficulty = req.difficulty?.trim() || 'Medium';
  const concept =
    req.keyConcept?.trim() ||
    `Check the ${pattern} invariant before mutating state so every scan stays single-pass.`;
  const baseBody = (req.transcript || req.articleMarkdown || '').trim();

  const articleBody = `# ${title}

> **Core Invariant:** ${concept}

## 1. Why Recognition Fails Under Interview Pressure

When solving **${title}** (${pattern} · ${difficulty}), memorizing code templates breaks down the moment a constraint changes. Anchor on the physical invariant instead.

## 2. Step-by-Step Invariant Trace

${baseBody || `Walk through the input once and verify the ${pattern} invariant before mutating state.`}

\`\`\`java
// Invariant-first implementation for ${title}
// 1. Query existing state for the invariant match
// 2. Commit current element and advance
\`\`\`

## 3. The #1 Candidate Trap

> **Watch Out:** Always check the lookup invariant before inserting or mutating the current state so an index never matches itself.`;

  return {
    action,
    source: 'studio-engine',
    provider: 'studio-template',
    model: 'offline template',
    title,
    subtitle: `How the ${pattern} invariant turns brute-force guesswork into a single-pass proof.`,
    transcript: '',
    articleBody,
    summary: `Synthesized ${action} for ${title} (${pattern}).`,
    keyConcept: concept,
    youtubeDesc: '',
    thumbnailIdea: '',
    hooks: [],
    titles: [],
    shorts: [],
    tags: [pattern.toLowerCase().replace(/\s+/g, '-'), difficulty.toLowerCase(), 'openai-copilot'],
    reviewNotes: [],
    generatedAt: new Date().toISOString(),
  };
}

export async function generateWithStudioAI(
  req: YouTubeStudioAIGenerateRequest,
  memberAccountId?: string | null,
): Promise<YouTubeStudioAIGenerateResponse> {
  const localCfg = readLocalAIConfig(memberAccountId);
  const payload: YouTubeStudioAIGenerateRequest = {
    ...req,
    model: req.model || localCfg.model || 'gpt-4o',
    ...(req.apiKey || localCfg.apiKey ? { apiKey: req.apiKey || localCfg.apiKey } : {}),
  };

  if (!canSyncOverNetwork()) return buildClientSideAIFallback(payload);
  return studioRequest<YouTubeStudioAIGenerateResponse>(studioAIPath('generate', memberAccountId), {
    method: 'POST',
    headers: studioAIHeaders(memberAccountId),
    body: JSON.stringify(payload),
  });
}
