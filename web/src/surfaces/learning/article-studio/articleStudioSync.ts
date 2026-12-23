import { currentAccountSession } from '@/lib/session/accountSession';
import { accountScopedMap } from '@/lib/session/accountScopedMap';
import {
  type ServerHydratedArticleInput,
  type StudioArticleStatus,
  applyServerArticlesHydration,
  clearPendingArticleMove,
  deleteCustomArticle,
  getArticleMetadata,
  getArticleReviewNotes,
  getArticleStagedNote,
  getArticleStatus,
  getCustomArticle,
  getPendingArticleUpload,
  isArticleSavedOnThisDevice,
  isArticleStaged,
  listPendingArticleMoves,
  listPendingArticleUploadSlugs,
  localArticleSaveCount,
  markArticleUploaded,
  rebasePendingArticleUpload,
  restartPendingArticleUpload,
  sameArticleBody,
  saveCustomArticle,
  setArticleMetadata,
  setArticleStatus,
} from './articleDrafts';
import {
  STUDIO_OFFLINE_MESSAGE,
  StudioArticleConflictError,
  StudioRequestError,
  canSyncOverNetwork,
  isStudioConflict,
  isStudioUnavailable,
  studioRequest,
} from './articleStudioHttp';
import type { Article } from './types';

export async function patchStudioArticleFields(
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
