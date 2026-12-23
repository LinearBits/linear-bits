import { accountScopedMap } from '@/lib/session/accountScopedMap';
import {
  CUSTOM_ARTICLES_EVENT,
  type ServerHydratedArticleInput,
  type StudioArticleStatus,
  applyServerArticlesHydration,
  createStarterArticleDraft,
  deleteCustomArticle,
  getArticleMetadata,
  getArticleReviewNotes,
  getArticleStagedNote,
  getArticleStatus,
  getPendingArticleUpload,
  importArticleMarkdown,
  isArticleStaged,
  knownStudioArticleSlugs,
  replaceArticleMetadata,
  saveCustomArticle,
  setArticleArchived,
  setArticleMetadata,
  setArticleStagedNote,
  setArticleStatus,
  slugifyArticleText,
  toggleArticleStaged,
  uniqueArticleSlug,
} from './articleDrafts';
import {
  fetchStudioAIStatus,
  generateWithStudioAI,
  saveStudioAIConfig,
} from './articleStudioAiApi';
import type {
  StudioAIAction,
  StudioArticleSummaryRecord,
  YouTubeStudioAIGenerateRequest,
  YouTubeStudioAIGenerateResponse,
  YouTubeStudioAIStatus,
} from './articleStudioApiTypes';
import {
  StudioArticleConflictError,
  StudioRequestError,
  type StudioRequestErrorKind,
  canSyncOverNetwork,
  isStudioConflict,
  isStudioUnavailable,
  studioRequest,
} from './articleStudioHttp';
import {
  keepLocalArticleCopy,
  patchStudioArticleFields,
  resendPendingArticleUploads,
  saveStudioArticleToServer,
  settleArticleMove,
  takeServerArticleCopy,
  updateStudioArticleStatus,
} from './articleStudioSync';
import { allStudioArticlesWithCompanions } from './catalog';

export {
  type StudioAIAction,
  StudioArticleConflictError,
  type StudioArticleSummaryRecord,
  StudioRequestError,
  type StudioRequestErrorKind,
  type YouTubeStudioAIGenerateRequest,
  type YouTubeStudioAIGenerateResponse,
  type YouTubeStudioAIStatus,
  fetchStudioAIStatus,
  generateWithStudioAI,
  isStudioConflict,
  keepLocalArticleCopy,
  resendPendingArticleUploads,
  saveStudioAIConfig,
  saveStudioArticleToServer,
  settleArticleMove,
  takeServerArticleCopy,
  updateStudioArticleStatus,
};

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

function uniqueStudioArticleSlug(base: string): string {
  const taken = knownStudioArticleSlugs();
  for (const article of allStudioArticlesWithCompanions()) taken.add(article.slug);
  return uniqueArticleSlug(base, (slug) => taken.has(slug));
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
