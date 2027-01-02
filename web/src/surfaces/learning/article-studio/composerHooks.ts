import { type MouseEvent, type RefObject, useCallback, useLayoutEffect, useState } from 'react';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { allStudioArticlesWithCompanions } from './catalog';
import {
  deleteCustomArticle,
  isArticleSavedOnThisDevice,
  knownStudioArticleSlugs,
  recordPendingArticleMove,
  saveCustomArticle,
  uniqueArticleSlug,
} from './articleDrafts';
import { getArticleStatus } from './articleDraftMeta';
import { type SaveConflict, saveConflictOf } from './composerModel';
import { countOf } from './format';
import { articleHref } from './shared';
import { askToDiscard, useBeforeUnload, type LeaveGuard } from './viewerHooks';
import type { Article } from './types';

// The studio client bundles the private editorial scripts, so the composer
// loads it only to unpublish the old address of a renamed article, or to
// settle a save the server refused because its copy moved on.
const loadStudioApi = () => import('@/surfaces/learning/article-studio/articleStudioApi');

/**
 * Asks before unsaved edits are left: the host gets the guard for in-app
 * navigation, and closing or reloading the browser tab asks too. A private
 * save still in flight holds the composer open.
 */
export function useComposerLeaveGuard(
  dirty: boolean,
  pendingPrivateSave: boolean,
  onLeaveGuardChange: ((guard: LeaveGuard | null) => void) | undefined,
): LeaveGuard {
  const confirmLeave = useCallback(
    async () =>
      !pendingPrivateSave && (!dirty || askToDiscard('Your unsaved article edits will be lost.')),
    [dirty, pendingPrivateSave],
  );
  useLayoutEffect(() => {
    onLeaveGuardChange?.(confirmLeave);
    return () => onLeaveGuardChange?.(null);
  }, [confirmLeave, onLeaveGuardChange]);
  useBeforeUnload(dirty);
  return confirmLeave;
}

type Banner = Readonly<{ message: string; error: boolean }>;

/**
 * Saving the composed article: to this browser and the server, under a free
 * slug when it is new, moving it when its slug changed, with the writer's
 * choice when the server's copy moved on; then opening it in the reader, or
 * deleting it. `banner` says what the last of these did.
 */
export function useComposerSave({
  privateWorkspace,
  article,
  ownedSlugRef,
  coverPending,
  onSaved,
  onDeleted,
  onStored,
  markSaved,
  onServerCopy,
}: {
  privateWorkspace: boolean;
  /** The article as composed right now. */
  article: Article;
  /** The slug this composer opened or last saved: saving it again is an edit; any other slug is a new article. */
  ownedSlugRef: RefObject<string | null>;
  coverPending: boolean;
  onSaved: ((article: Article) => void | Promise<unknown>) | undefined;
  onDeleted: ((slug: string) => void | Promise<unknown>) | undefined;
  /** The composer now shows the slug the article was stored under. */
  onStored: (slug: string) => void;
  /** The fields as they are now are what is saved under `slug`. */
  markSaved: (slug: string) => void;
  onServerCopy: (article: Article) => void;
}) {
  const [banner, setBanner] = useState<Banner | null>(null);
  // A save refused because the server's copy moved on: the writer picks a copy.
  const [conflict, setConflict] = useState<SaveConflict | null>(null);
  const [savePending, setSavePending] = useState(false);
  const [openingReader, setOpeningReader] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const report = useCallback(
    (message: string, error: boolean) => setBanner({ message, error }),
    [],
  );

  /**
   * The slug a save moves this article away from, when the writer changed the
   * slug of an article that already exists. The save creates the article at the
   * new slug; the old one is then unpublished, so readers never keep a stale
   * second copy there.
   */
  const movedFromSlug = () => {
    const owned = ownedSlugRef.current;
    return !privateWorkspace && owned && owned !== article.slug ? owned : null;
  };

  const confirmMove = async () => {
    const from = movedFromSlug();
    return (
      !from ||
      requestConfirm({
        title: 'Move article slug?',
        body: `Move this article from /${from} to /${article.slug}? The article is saved at the new slug (in review until you publish it) and /${from} is unpublished.`,
        confirmLabel: 'Move article',
        tone: 'primary',
      })
    );
  };

  const persistArticle = () => {
    let saved = article;
    const movedFrom = movedFromSlug();
    if (!privateWorkspace) {
      // A new article (or one given a new slug) never takes over an article
      // that already holds the slug: it gets the next free one, and the server
      // is asked to refuse the slug rather than overwrite it.
      const isNew = article.slug !== ownedSlugRef.current;
      let slug = article.slug;
      if (isNew) {
        const taken = knownStudioArticleSlugs();
        for (const known of allStudioArticlesWithCompanions()) taken.add(known.slug);
        slug = uniqueArticleSlug(slug, (candidate) => taken.has(candidate));
      }
      saved = saveCustomArticle({ ...article, slug }, { create: isNew });
      ownedSlugRef.current = saved.slug;
      // Recorded before any request: if this save only reaches this browser, the
      // old slug is unpublished once the new copy reaches the server.
      if (movedFrom) recordPendingArticleMove(movedFrom, saved.slug);
    }
    onStored(saved.slug);
    // A save storage refused stays dirty until the server confirms it, so the
    // leave guard still holds the only copy.
    if (!privateWorkspace && isArticleSavedOnThisDevice(saved.slug)) markSaved(saved.slug);
    const synced = onSaved?.(saved);
    return {
      saved,
      synced: movedFrom
        ? Promise.resolve(synced).then(() =>
            loadStudioApi()
              .then((api) => api.settleArticleMove(movedFrom))
              .catch((error: unknown) => {
                throw new Error(
                  `Saved at /${saved.slug}, but /${movedFrom} is still live: ${
                    error instanceof Error ? error.message : 'it could not be unpublished.'
                  } The studio tries again when it next loads, or unpublish it from the article list.`,
                );
              }),
          )
        : synced,
    };
  };

  const showSaveFailure = (error: unknown) => {
    setConflict(saveConflictOf(error));
    report(error instanceof Error ? error.message : 'Could not save the article.', true);
  };

  const save = async () => {
    if (coverPending || savePending) return;
    if (movedFromSlug() && !(await confirmMove())) return;
    setSavePending(true);
    try {
      const { saved, synced } = persistArticle();
      await synced;
      markSaved(saved.slug);
      setConflict(null);
      report(
        `Saved "${saved.title}" (${saved.readingMinutes} min · ${countOf(saved.sceneCount, 'room')})${
          saved.slug !== article.slug
            ? ` as /${saved.slug}: "${article.slug}" belongs to another article`
            : ''
        }`,
        false,
      );
    } catch (error) {
      showSaveFailure(error);
    } finally {
      setSavePending(false);
    }
  };

  /** The server's copy moved on: send this one over it as a new version. */
  const keepMine = async () => {
    const shown = conflict;
    if (!shown || savePending) return;
    const target = shown.slug;
    setSavePending(true);
    try {
      await (await loadStudioApi()).keepLocalArticleCopy(target, shown.serverUpdatedAt);
      setConflict(null);
      report(`Saved your copy of /${target} over the server copy.`, false);
    } catch (error) {
      showSaveFailure(error);
    } finally {
      setSavePending(false);
    }
  };

  /** The server's copy moved on: drop this one and edit the server's. */
  const takeServer = async () => {
    const target = conflict?.slug;
    if (!target || savePending) return;
    if (
      !(await requestConfirm({
        title: 'Discard changes on this device?',
        body: `Discard the changes saved on this device for /${target}?`,
        confirmLabel: 'Use server copy',
        tone: 'danger',
      }))
    )
      return;
    setSavePending(true);
    try {
      const server = await (await loadStudioApi()).takeServerArticleCopy(target);
      setConflict(null);
      if (server) {
        onServerCopy(server);
        report(`Loaded the server copy of /${target}.`, false);
      } else {
        report(
          `The server no longer holds /${target}; the copy on this device was removed.`,
          false,
        );
      }
    } catch (error) {
      showSaveFailure(error);
    } finally {
      setSavePending(false);
    }
  };

  const openInReader = (event: MouseEvent<HTMLAnchorElement>) => {
    if (coverPending || openingReader) {
      event.preventDefault();
      return;
    }
    const isModifiedClick =
      event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    const navigateToReader = () => {
      const { saved, synced } = persistArticle();
      const targetHref = articleHref(saved.slug);
      // A new tab leaves this page alive to finish the server save on its own.
      if (isModifiedClick) {
        void Promise.resolve(synced).catch(showSaveFailure);
        window.open(targetHref, '_blank', 'noopener,noreferrer');
        return;
      }
      // The reader is a full page load, which would cancel the server save mid-flight.
      setOpeningReader(true);
      // A save the server refused (or a rename whose old slug is still live) is
      // said here rather than hidden behind a navigation that looks like success.
      void Promise.resolve(synced).then(
        () => window.location.assign(targetHref),
        (error: unknown) => {
          setOpeningReader(false);
          showSaveFailure(error);
        },
      );
    };
    if (movedFromSlug()) {
      event.preventDefault();
      void confirmMove().then((ok) => {
        if (ok) navigateToReader();
      });
      return;
    }
    const { saved, synced } = persistArticle();
    // A new tab leaves this page alive to finish the server save on its own.
    if (isModifiedClick) {
      void Promise.resolve(synced).catch(showSaveFailure);
      return;
    }
    // The reader is a full page load, which would cancel the server save mid-flight.
    event.preventDefault();
    setOpeningReader(true);
    void Promise.resolve(synced).then(
      () => window.location.assign(articleHref(saved.slug)),
      (error: unknown) => {
        setOpeningReader(false);
        showSaveFailure(error);
      },
    );
  };

  const remove = async () => {
    // A draft that was never saved has nothing stored to delete; its slug may name another article.
    const targetSlug = ownedSlugRef.current;
    if (
      deleting ||
      !targetSlug ||
      !(await requestConfirm({
        title: 'Delete article?',
        body: `Delete “${article.title}”? This removes the article from the studio and the server.`,
        confirmLabel: 'Delete article',
        tone: 'danger',
        ...(!privateWorkspace && getArticleStatus(targetSlug) === 'published'
          ? { confirmText: article.title }
          : {}),
      }))
    )
      return;
    setDeleting(true);
    try {
      // The server delete comes first: a refused delete keeps the draft here.
      await onDeleted?.(targetSlug);
      if (!privateWorkspace) deleteCustomArticle(targetSlug);
      report('Removed draft from the library.', false);
    } catch (error) {
      report(error instanceof Error ? error.message : 'Could not delete the article.', true);
    } finally {
      setDeleting(false);
    }
  };

  return {
    banner,
    conflict,
    savePending,
    openingReader,
    deleting,
    report,
    dismiss: () => setBanner(null),
    save,
    keepMine,
    takeServer,
    openInReader,
    remove,
  } as const;
}
