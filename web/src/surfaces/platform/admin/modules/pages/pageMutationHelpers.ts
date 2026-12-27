import type { Dispatch, RefObject, SetStateAction } from 'react';
import {
  createAdminPage,
  deleteAdminPage,
  getAdminPage,
  publishAdminPage,
  unpublishAdminPage,
  updateAdminPage,
} from '@linearbits/shared/api/adminUsersApi';
import { type PageRecord } from '@linearbits/shared/api/usersApi';
import { type BlockNode } from '@linearbits/shared/blocks/types';
import { applyMutationResult, mutationErrorMessage } from '@admin/lib/mutationResult';
import {
  duplicateSlugCandidates,
  isSlugCollision,
  newBlockNode,
  nextFreeSlug,
  pageSnapshot,
  withFreshIds,
  type PageOperation,
} from './pagesHelpers';
import type { PendingDiscard } from './PageConfirmDialogs';

type ToastFn = (message: string, tone?: 'good' | 'bad' | 'info') => void;

export type PageActionsParams = {
  pages: PageRecord[];
  draft: PageRecord | null;
  selectedId: string | null;
  newTitle: string;
  /** Null starts with a headline only. */
  newTemplateId: string | null;
  createSlug: string;
  createSlugValid: boolean;
  canCreatePage: boolean;
  canEditPage: boolean;
  canDeletePage: boolean;
  interactionBusy: boolean;
  isDirty: boolean;
  hasPendingChanges: boolean;
  blockDataValid: boolean;
  metadataValid: boolean;
  createTitleRef: RefObject<HTMLInputElement | null>;
  operationInFlightRef: RefObject<PageOperation | null>;
  beginOperation: (operation: PageOperation) => boolean;
  endOperation: (operation: PageOperation) => void;
  syncPageInList: (page: PageRecord) => void;
  setPages: Dispatch<SetStateAction<PageRecord[]>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setDraft: Dispatch<SetStateAction<PageRecord | null>>;
  setLastSaved: Dispatch<SetStateAction<string>>;
  setSelectedBlockId: Dispatch<SetStateAction<string | null>>;
  setLiveSlug: Dispatch<SetStateAction<string | null>>;
  setBlockDataValid: Dispatch<SetStateAction<boolean>>;
  setRevisionConflict: Dispatch<SetStateAction<string>>;
  setSaving: Dispatch<SetStateAction<boolean>>;
  setPublishing: Dispatch<SetStateAction<boolean>>;
  setUnpublishing: Dispatch<SetStateAction<boolean>>;
  setDeleting: Dispatch<SetStateAction<boolean>>;
  setOpeningId: Dispatch<SetStateAction<string | null>>;
  setCreating: Dispatch<SetStateAction<boolean>>;
  setNewTitle: Dispatch<SetStateAction<string>>;
  setNewSlug: Dispatch<SetStateAction<string>>;
  clearNewTemplate: () => void;
  setCreateError: Dispatch<SetStateAction<string>>;
  setCreateOpen: Dispatch<SetStateAction<boolean>>;
  setListFilter: Dispatch<SetStateAction<'all' | 'live' | 'draft'>>;
  setPendingDiscard: Dispatch<SetStateAction<PendingDiscard | null>>;
  setConfirmPublish: Dispatch<SetStateAction<boolean>>;
  setConfirmUnpublish: Dispatch<SetStateAction<boolean>>;
  setConfirmDelete: Dispatch<SetStateAction<boolean>>;
  toast: ToastFn;
};

async function templatePageStart(
  templateId: string,
  title: string,
): Promise<{ summary: string; root: BlockNode[] }> {
  const { PAGE_TEMPLATES, startPageFrom } = await import('./pageTemplates');
  const template = PAGE_TEMPLATES.find((item) => item.id === templateId);
  if (!template) throw new Error('This page template no longer exists. Choose another one.');
  return startPageFrom(template, title);
}

export function createPageActions(p: PageActionsParams) {
  const saveDraft = async () => {
    const { draft } = p;
    if (!draft || draft.published || !p.canEditPage || p.interactionBusy) return;
    if (!draft.updated_at) {
      p.toast('Reload this page before saving.', 'bad');
      return;
    }
    if (!p.blockDataValid) {
      p.toast('Fix invalid block JSON before saving.', 'bad');
      return;
    }
    if (!p.metadataValid) {
      p.toast('Add a title and use a lowercase, hyphenated page slug before saving.', 'bad');
      return;
    }
    const submitted = { ...draft, updated_at: draft.updated_at };
    const submittedSnapshot = pageSnapshot(submitted);
    if (!p.beginOperation('save')) return;
    p.setRevisionConflict('');
    p.setSaving(true);
    try {
      const res = await updateAdminPage(submitted.id, submitted);
      applyMutationResult(res, p.toast, {
        successMessage: 'Page saved',
        onSuccess: (data) => {
          p.syncPageInList(data);
          p.setRevisionConflict('');
          p.setLastSaved(pageSnapshot(data));
          p.setLiveSlug(data.published ? data.slug : null);
          p.setDraft((current) => {
            if (!current || current.id !== data.id) return current;
            return pageSnapshot(current) === submittedSnapshot ? data : current;
          });
        },
      });
      if (!res.ok && res.status === 409 && !isSlugCollision(res.error)) {
        p.setRevisionConflict(res.error);
      }
    } catch (err) {
      p.toast(err instanceof Error ? err.message : 'Page could not be saved', 'bad');
    } finally {
      p.endOperation('save');
      p.setSaving(false);
    }
  };

  const open = async (id: string, discardConfirmed = false, forceReload = false) => {
    if (
      (!forceReload && id === p.selectedId) ||
      p.interactionBusy ||
      p.operationInFlightRef.current
    )
      return;
    // The console's own dialog, not window.confirm: a browser that suppressed
    // dialogs on this origin turned the conflict banner's only recovery
    // control into a no-op.
    if (!discardConfirmed && p.hasPendingChanges) {
      p.setPendingDiscard({ kind: 'open', id, forceReload });
      return;
    }
    if (!p.beginOperation('open')) return;
    p.setOpeningId(id);
    try {
      const page = await getAdminPage(id);
      if (!page) {
        p.toast('Page could not be loaded', 'bad');
        return;
      }
      p.setSelectedId(id);
      p.setDraft(page);
      p.setLastSaved(pageSnapshot(page));
      p.setSelectedBlockId(page.content.root[0]?.id ?? null);
      p.setLiveSlug(page.published ? page.slug : null);
      p.setBlockDataValid(true);
      p.setRevisionConflict('');
    } catch (err) {
      p.toast(err instanceof Error ? err.message : 'Page could not be loaded', 'bad');
    } finally {
      p.endOperation('open');
      p.setOpeningId(null);
    }
  };

  const create = async (discardConfirmed = false) => {
    if (!p.canCreatePage || p.interactionBusy || p.operationInFlightRef.current) return;
    const title = p.newTitle.trim();
    if (!title) {
      p.toast('Enter a page title before creating', 'bad');
      p.createTitleRef.current?.focus();
      return;
    }
    if (!p.createSlugValid) {
      p.setCreateError('Use lowercase letters, numbers, and single hyphens.');
      return;
    }
    if (!discardConfirmed && p.hasPendingChanges) {
      p.setPendingDiscard({ kind: 'create' });
      return;
    }
    const baseSlug = p.createSlug || `page-${Date.now().toString(36)}`;
    if (!p.beginOperation('create')) return;
    p.setCreating(true);
    p.setCreateError('');
    try {
      const start = p.newTemplateId
        ? await templatePageStart(p.newTemplateId, title)
        : { summary: '', root: [newBlockNode('hero')] };
      const res = await createAdminPage({
        slug: baseSlug,
        title,
        summary: start.summary,
        content: { version: 1, root: start.root },
      });
      if (!res.ok) {
        // The slug is derived from the title, so a collision has no recovery
        // until the operator is handed a free one to accept or edit.
        const suggestion = res.status === 409 ? nextFreeSlug(baseSlug, p.pages) : '';
        if (suggestion) p.setNewSlug(suggestion);
        const failure = suggestion
          ? `/pages/${baseSlug} is taken. Try “${suggestion}”.`
          : mutationErrorMessage(res);
        p.setCreateError(failure);
        // One failure, one message: applyMutationResult would toast the raw
        // server error the suggestion was written to replace.
        p.toast(failure, 'bad');
        return;
      }
      applyMutationResult(res, p.toast, {
        successMessage: 'Page created',
        onSuccess: (data) => {
          p.setNewTitle('');
          p.setNewSlug('');
          p.clearNewTemplate();
          p.setCreateError('');
          p.setCreateOpen(false);
          p.setRevisionConflict('');
          p.setListFilter('all');
          p.syncPageInList(data);
          p.setSelectedId(data.id);
          p.setDraft(data);
          p.setLastSaved(pageSnapshot(data));
          p.setSelectedBlockId(data.content.root[0]?.id ?? null);
          p.setLiveSlug(data.published ? data.slug : null);
          // The discarded page's invalid raw block must not lock the new one.
          p.setBlockDataValid(true);
        },
      });
    } catch (err) {
      const failure = err instanceof Error ? err.message : 'Page could not be created';
      p.setCreateError(failure);
      p.toast(failure, 'bad');
    } finally {
      p.endOperation('create');
      p.setCreating(false);
    }
  };

  // A copy is always a new draft built from the saved page; unsaved edits stay
  // with the original rather than being smuggled into the duplicate.
  const duplicate = async () => {
    const { draft } = p;
    if (!draft || !p.canCreatePage || p.interactionBusy || p.operationInFlightRef.current) return;
    if (p.hasPendingChanges) {
      p.toast('Save or discard this page’s changes before duplicating it.', 'bad');
      return;
    }
    if (!p.beginOperation('create')) return;
    p.setCreating(true);
    const source = draft;
    const content = { ...source.content, root: source.content.root.map(withFreshIds) };
    try {
      let lastFailure = '';
      for (const slug of duplicateSlugCandidates(
        source.slug,
        p.pages.map((page) => page.slug),
      )) {
        const res = await createAdminPage({
          slug,
          title: `${source.title} (copy)`,
          summary: source.summary ?? '',
          content,
        });
        if (!res.ok && res.status === 409) {
          lastFailure = mutationErrorMessage(res);
          continue;
        }
        applyMutationResult(res, p.toast, {
          successMessage: `Duplicated as /pages/${slug}`,
          onSuccess: (data) => {
            p.setRevisionConflict('');
            p.setListFilter('all');
            p.syncPageInList(data);
            p.setSelectedId(data.id);
            p.setDraft(data);
            p.setLastSaved(pageSnapshot(data));
            p.setSelectedBlockId(data.content.root[0]?.id ?? null);
            p.setLiveSlug(data.published ? data.slug : null);
            p.setBlockDataValid(true);
          },
        });
        return;
      }
      p.toast(lastFailure || 'No free slug for the copy — rename the page and try again.', 'bad');
    } catch (err) {
      p.toast(err instanceof Error ? err.message : 'Page could not be duplicated', 'bad');
    } finally {
      p.endOperation('create');
      p.setCreating(false);
    }
  };

  const transitionPublishState = async (mode: 'publish' | 'unpublish') => {
    const { draft } = p;
    const publishingMode = mode === 'publish';
    if (!draft || draft.published === publishingMode || !p.canEditPage || p.interactionBusy) return;
    const verb = publishingMode ? 'publishing' : 'unpublishing';
    if (!draft.updated_at) {
      p.toast(`Reload this page before ${verb}.`, 'bad');
      return;
    }
    if (p.isDirty || !p.blockDataValid) {
      p.toast(
        p.blockDataValid
          ? `Save page changes before ${verb}.`
          : `Fix invalid block JSON before ${verb}.`,
        'bad',
      );
      return;
    }
    if (publishingMode && !p.metadataValid) {
      p.toast('Add a title and valid page slug before publishing.', 'bad');
      return;
    }
    const submitted = { ...draft, updated_at: draft.updated_at };
    const submittedSnapshot = pageSnapshot(submitted);
    if (!p.beginOperation(mode)) return;
    p.setRevisionConflict('');
    if (publishingMode) p.setPublishing(true);
    else p.setUnpublishing(true);
    try {
      const res = publishingMode
        ? await publishAdminPage(submitted.id, submitted.updated_at)
        : await unpublishAdminPage(submitted.id, submitted.updated_at);
      if (!res.ok) {
        if (res.status === 409) p.setRevisionConflict(res.error);
        throw new Error(res.error);
      }
      applyMutationResult(res, p.toast, {
        successMessage: publishingMode ? 'Page published' : 'Page unpublished',
        onSuccess: (data) => {
          if (publishingMode) p.setConfirmPublish(false);
          else p.setConfirmUnpublish(false);
          p.setListFilter((current) => {
            if (publishingMode && current === 'draft') return 'live';
            if (!publishingMode && current === 'live') return 'draft';
            return current;
          });
          p.setRevisionConflict('');
          p.syncPageInList(data);
          p.setLastSaved(pageSnapshot(data));
          p.setLiveSlug(publishingMode ? data.slug : null);
          p.setDraft((current) => {
            if (!current || current.id !== data.id) return current;
            return pageSnapshot(current) === submittedSnapshot
              ? data
              : {
                  ...current,
                  published: data.published,
                  ...(data.updated_at ? { updated_at: data.updated_at } : {}),
                };
          });
        },
      });
    } catch (err) {
      const fallback = publishingMode
        ? 'Page could not be published'
        : 'Page could not be unpublished';
      const failure = err instanceof Error ? err : new Error(fallback);
      p.toast(failure.message, 'bad');
      throw failure;
    } finally {
      p.endOperation(mode);
      if (publishingMode) p.setPublishing(false);
      else p.setUnpublishing(false);
    }
  };

  const deleteDraft = async () => {
    const { draft } = p;
    if (!draft || !p.canDeletePage || p.interactionBusy) return;
    if (!draft.updated_at) {
      p.toast('Reload this page before deleting.', 'bad');
      return;
    }
    const deletingPage = { ...draft, updated_at: draft.updated_at };
    if (!p.beginOperation('delete')) return;
    p.setRevisionConflict('');
    p.setDeleting(true);
    try {
      const res = await deleteAdminPage(deletingPage.id, deletingPage.updated_at);
      if (!res.ok) {
        if (res.status === 409) p.setRevisionConflict(res.error);
        throw new Error(res.error);
      }
      applyMutationResult(res, p.toast, {
        successMessage: 'Page deleted',
        onSuccess: () => {
          p.setConfirmDelete(false);
          p.setPages((current) => current.filter((page) => page.id !== deletingPage.id));
          p.setDraft(null);
          p.setSelectedId(null);
          p.setLastSaved('');
          p.setSelectedBlockId(null);
          p.setLiveSlug(null);
          p.setBlockDataValid(true);
          p.setRevisionConflict('');
        },
      });
    } catch (err) {
      const failure = err instanceof Error ? err : new Error('Page could not be deleted');
      p.toast(failure.message, 'bad');
      throw failure;
    } finally {
      p.endOperation('delete');
      p.setDeleting(false);
    }
  };

  return { saveDraft, open, create, duplicate, transitionPublishState, deleteDraft };
}
