import { useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import {
  archiveCourse,
  archiveItem,
  archiveProblem,
  archiveTopic,
  deleteCourse,
  deleteItem,
  deleteProblem,
  deleteTopic,
  publishItem,
  reorderItem,
  unarchiveCourse,
  unarchiveItem,
  unarchiveProblem,
  unarchiveTopic,
  unpublishItem,
} from '@linearbits/shared/api/contentApi';
import {
  type ApiContentCourse,
  type ApiContentItem,
  type ApiContentProblem,
  type ApiContentTopic,
} from '@linearbits/shared/api/types';
import { applyMutationResult, type ToastVariant } from '@admin/lib/mutationResult';
import { type ConfirmActionRequest } from './adminUi';
import { type ContentSelection } from './contentSelection';
import { type AfterMutateOpts, type PendingDelete } from './contentDraftTypes';

interface UseContentCatalogActionsArgs {
  canEditContent: boolean;
  canDeleteContent: boolean;
  courses: ApiContentCourse[];
  showArchived: boolean;
  selection: ContentSelection;
  problemDetail: ApiContentProblem | null;
  pendingDelete: PendingDelete | null;
  itemDirty: boolean;
  problemDirty: boolean;
  hasExternalDirty: () => boolean;
  setPendingDelete: Dispatch<SetStateAction<PendingDelete | null>>;
  setSaving: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string | null>>;
  toast: (message: string, variant?: ToastVariant) => void;
  guardDiscard: (run: () => void) => void;
  requestConfirm: (next: ConfirmActionRequest) => void;
  afterMutate: (opts?: AfterMutateOpts) => Promise<ApiContentCourse[] | null>;
}

export function useContentCatalogActions(args: UseContentCatalogActionsArgs) {
  const {
    canEditContent,
    canDeleteContent,
    courses,
    showArchived,
    selection,
    problemDetail,
    pendingDelete,
    itemDirty,
    problemDirty,
    hasExternalDirty,
    setPendingDelete,
    setSaving,
    setError,
    toast,
    guardDiscard,
    requestConfirm,
    afterMutate,
  } = args;

  const runToggleArchive = async (): Promise<string | null> => {
    if (!canEditContent || !selection) return null;
    setSaving(true);
    setError(null);
    const res =
      selection.kind === 'course'
        ? selection.course.archived
          ? await unarchiveCourse(selection.course.id)
          : await archiveCourse(selection.course.id)
        : selection.kind === 'topic'
          ? selection.topic.archived
            ? await unarchiveTopic(selection.topic.id)
            : await archiveTopic(selection.topic.id)
          : selection.item.archived
            ? await unarchiveItem(selection.item.id)
            : await archiveItem(selection.item.id);
    applyMutationResult(res, toast, {
      successMessage:
        selection.kind === 'course'
          ? selection.course.archived
            ? 'Course restored'
            : 'Course archived'
          : selection.kind === 'topic'
            ? selection.topic.archived
              ? 'Topic restored'
              : 'Topic archived'
            : selection.item.archived
              ? 'Item restored'
              : 'Item archived',
    });
    // Held until the refresh lands: released early, the editor stayed live on the
    // pre-change record and a second click repeated the write.
    if (res.ok) await afterMutate({ clearSelection: true });
    setSaving(false);
    if (!res.ok) setError(res.error);
    return res.ok ? null : res.error || 'Could not change the archive state';
  };

  const toggleArchive = () => {
    if (!canEditContent || !selection) return;
    const archived =
      selection.kind === 'course'
        ? selection.course.archived
        : selection.kind === 'topic'
          ? selection.topic.archived
          : selection.item.archived;
    if (archived) {
      guardDiscard(() => void runToggleArchive());
      return;
    }
    const label =
      selection.kind === 'course'
        ? selection.course.title
        : selection.kind === 'topic'
          ? selection.topic.title
          : selection.item.title;
    guardDiscard(() =>
      requestConfirm({
        title: `Archive this ${selection.kind}?`,
        description: `${label || 'It'} disappears from the learner catalog${
          selection.kind === 'item' ? '' : ', along with everything filed under it,'
        } until it is restored.`,
        confirmLabel: 'Archive',
        run: async () => {
          const failure = await runToggleArchive();
          if (failure) throw new Error(failure);
        },
      }),
    );
  };

  const runTogglePublished = async (): Promise<string | null> => {
    if (!canEditContent || !selection || selection.kind !== 'item') return null;
    if (itemDirty || problemDirty || hasExternalDirty()) {
      const message = 'Save item and linked problem changes before changing publish status.';
      setError(message);
      toast(message, 'bad');
      return message;
    }
    setSaving(true);
    setError(null);
    const currentlyPublished = selection.item.published !== false;
    const result = currentlyPublished
      ? await unpublishItem(selection.item.id)
      : await publishItem(selection.item.id);
    applyMutationResult(result, toast, {
      successMessage: currentlyPublished ? 'Item unpublished' : 'Item published',
    });
    // Until the refresh lands, `selection.item.published` is the old value: an
    // early release left "Publish" clickable on an item that was already live,
    // and a second click wrote a second publish.
    if (result.ok) await afterMutate();
    setSaving(false);
    if (!result.ok) setError(result.error);
    return result.ok ? null : result.error || 'Could not change the publish status';
  };

  const togglePublished = async () => {
    if (!canEditContent || !selection || selection.kind !== 'item') return;
    if (selection.item.published === false) {
      await runTogglePublished();
      return;
    }
    requestConfirm({
      title: 'Unpublish this item?',
      description: `${selection.item.title || 'This item'} stops being visible to learners until it is published again.`,
      confirmLabel: 'Unpublish',
      run: async () => {
        const failure = await runTogglePublished();
        if (failure) throw new Error(failure);
      },
    });
  };

  const hardDelete = () => {
    if (!canDeleteContent || !selection) return;
    setPendingDelete({
      kind: selection.kind,
      id:
        selection.kind === 'course'
          ? selection.course.id
          : selection.kind === 'topic'
            ? selection.topic.id
            : selection.item.id,
    });
  };

  // One move at a time: a second click while the first's steps were in flight
  // interleaved its swaps with them, both computed from the same old order.
  const moveInFlight = useRef(false);

  const runMoveItem = async (
    course: ApiContentCourse,
    topic: ApiContentTopic,
    item: ApiContentItem,
    delta: -1 | 1,
  ) => {
    if (!canEditContent || moveInFlight.current) return;
    // The tree is handed the filtered courses, but the server swaps sort_order
    // against every sibling. Walking the unfiltered topic is what makes "move
    // down" step over a hidden archived row instead of trading places with it
    // and reporting success while nothing on screen changes.
    const siblings = [
      ...(courses.find((c) => c.id === course.id)?.topics?.find((t) => t.id === topic.id)?.items ??
        topic.items ??
        []),
    ].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id.localeCompare(b.id));
    const idx = siblings.findIndex((i) => i.id === item.id);
    if (idx < 0) return;
    let steps = 0;
    for (let at = idx + delta; at >= 0 && at < siblings.length; at += delta) {
      if (showArchived || !siblings[at]!.archived) {
        steps = Math.abs(at - idx);
        break;
      }
    }
    if (steps === 0) return;
    moveInFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      let res = await reorderItem(item.id, delta);
      for (let step = 1; step < steps && res.ok; step += 1) {
        res = await reorderItem(item.id, delta);
      }
      applyMutationResult(res, toast, { successMessage: 'Order updated' });
      // Each step is a relative swap, so a retry must start from the server's
      // order: a step that failed or timed out may still have landed, and a
      // retry computed from the old tree would move the item one place too far.
      await afterMutate();
      if (!res.ok) setError(res.error);
    } finally {
      moveInFlight.current = false;
      setSaving(false);
    }
  };

  // `runMoveItem` reads this render's `courses`/`showArchived`; the ref hands a
  // stable `moveItem` the same click-time closure the inline version captured.
  const runMoveItemRef = useRef(runMoveItem);
  runMoveItemRef.current = runMoveItem;
  const moveItem = useCallback(
    (course: ApiContentCourse, topic: ApiContentTopic, item: ApiContentItem, delta: -1 | 1) => {
      if (!canEditContent || (delta !== -1 && delta !== 1)) return;
      const run = runMoveItemRef.current;
      guardDiscard(() => void run(course, topic, item, delta));
    },
    [canEditContent, guardDiscard],
  );

  const runToggleProblemArchive = async (): Promise<string | null> => {
    if (!canEditContent || !problemDetail) return null;
    setSaving(true);
    setError(null);
    const res = problemDetail.archived
      ? await unarchiveProblem(problemDetail.id)
      : await archiveProblem(problemDetail.id);
    applyMutationResult(res, toast, {
      successMessage: problemDetail.archived ? 'Problem restored' : 'Problem archived',
    });
    // No trailing refetch of its own: it escaped `itemReq`, so switching items
    // mid-flight landed the old problem under the new item's editor — and the
    // rehydration below already refetches the problem for the live selection.
    if (res.ok) await afterMutate();
    setSaving(false);
    if (!res.ok) setError(res.error);
    return res.ok ? null : res.error || 'Could not change the archive state';
  };

  const toggleProblemArchive = () => {
    if (!canEditContent || !problemDetail) return;
    if (problemDetail.archived) {
      guardDiscard(() => void runToggleProblemArchive());
      return;
    }
    // Archiving the problem takes it off every item that links it, so it gets
    // the item Archive's confirmation instead of a one-click write.
    const label = problemDetail.title || problemDetail.id;
    guardDiscard(() =>
      requestConfirm({
        title: 'Archive this problem?',
        description: `${label} disappears from the learner catalog until it is restored.`,
        confirmLabel: 'Archive problem',
        run: async () => {
          const failure = await runToggleProblemArchive();
          if (failure) throw new Error(failure);
        },
      }),
    );
  };

  const hardDeleteProblem = () => {
    if (!canDeleteContent || !problemDetail) return;
    setPendingDelete({ kind: 'problem', id: problemDetail.id });
  };

  /**
   * Runs the delete the operator confirmed. Throws on failure so the shared
   * ConfirmDialog keeps the server's own message on screen instead of closing
   * over a silent no-op.
   */
  const confirmPendingDelete = async () => {
    if (!canDeleteContent || !pendingDelete) return;
    const { kind, id } = pendingDelete;
    setSaving(true);
    setError(null);
    const res =
      kind === 'course'
        ? await deleteCourse(id)
        : kind === 'topic'
          ? await deleteTopic(id)
          : kind === 'item'
            ? await deleteItem(id)
            : await deleteProblem(id);
    setSaving(false);
    if (!res.ok) throw new Error(res.error);
    toast(`${kind} deleted`, 'good');
    // Every kind clears the selection: re-selecting an item whose problem row is
    // gone refetches a 404 and paints the "could not load" error over a success.
    await afterMutate({ clearSelection: true });
  };

  return {
    toggleArchive,
    togglePublished,
    hardDelete,
    moveItem,
    toggleProblemArchive,
    hardDeleteProblem,
    confirmPendingDelete,
  };
}
