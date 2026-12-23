import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import type { PlansRepository } from './data/planRepository';
import type { PrepPlanSummary } from './data/prepPlansApi';

type PushToast = (
  message: string,
  tone?: 'good' | 'bad',
  action?: { label: string; onClick: () => void },
) => void;

export interface UsePlanMutationsOptions {
  repo: PlansRepository;
  audience: string;
  audienceRef: MutableRefObject<string>;
  push: PushToast;
  setPlans: Dispatch<SetStateAction<PrepPlanSummary[]>>;
  closePlan: (opts?: { deleted?: boolean }) => void;
  activePlanIdRef: MutableRefObject<string | null>;
  openingPlanId: () => string | null;
  onClearDeletedDetail: () => void;
}

export function usePlanMutations({
  repo,
  audience,
  audienceRef,
  push,
  setPlans,
  closePlan,
  activePlanIdRef,
  openingPlanId,
  onClearDeletedDetail,
}: UsePlanMutationsOptions) {
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string; audience: string } | null>(null);
  const deleteConfirmId = deleteConfirm?.audience === audience ? deleteConfirm.id : null;
  const deleteModalRef = useRef<HTMLDivElement>(null);

  useFocusTrap(deleteConfirmId !== null, deleteModalRef, {
    onEscape: () => setDeleteConfirm(null),
    initialFocusSelector: '.product-confirm-modal__cancel',
  });
  useEffect(() => setDeleteConfirm(null), [audience]);

  const requestDelete = useCallback(
    (planId: string) => setDeleteConfirm({ id: planId, audience }),
    [audience],
  );
  const cancelDelete = useCallback(() => setDeleteConfirm(null), []);

  const handleDelete = useCallback(
    async (planId: string) => {
      setDeleteConfirm(null);
      let deleted = false;
      try {
        deleted = await repo.delete(planId);
      } catch {
        deleted = false;
      }
      if (audienceRef.current !== audience) return;
      if (!deleted) {
        push("Couldn't delete the session. Try again.", 'bad');
        return;
      }
      setPlans((prev) => prev.filter((p) => p.id !== planId));
      // Read at settle time: the learner may have left detail during the await.
      if (activePlanIdRef.current === planId) {
        closePlan({ deleted: true });
        if (openingPlanId() === planId) {
          onClearDeletedDetail();
        }
      }
    },
    [
      repo,
      closePlan,
      push,
      audience,
      audienceRef,
      setPlans,
      activePlanIdRef,
      openingPlanId,
      onClearDeletedDetail,
    ],
  );

  /**
   * Archive files a session away from the queue; restore brings it back.
   * Neither touches the plan's items or progress, and the active plan (if it
   * is this one) stays open — archiving tidies the list, it does not stop a run.
   */
  const handleArchive = useCallback(
    async (planId: string, archived: boolean) => {
      let changed = false;
      try {
        changed = await repo.setArchived(planId, archived);
      } catch {
        changed = false;
      }
      if (audienceRef.current !== audience) return;
      if (!changed) {
        push(
          archived
            ? "Couldn't archive the session. Try again."
            : "Couldn't restore the session. Try again.",
          'bad',
        );
        return;
      }
      const archivedAt = archived ? new Date().toISOString() : null;
      setPlans((prev) =>
        prev.map((summary) =>
          summary.id === planId
            ? { ...summary, archivedAt: archived ? (summary.archivedAt ?? archivedAt) : null }
            : summary,
        ),
      );
      push(
        archived ? 'Session archived. Find it under Archived.' : 'Session restored.',
        'good',
        archived
          ? { label: 'Undo', onClick: () => void handleArchiveRef.current(planId, false) }
          : undefined,
      );
    },
    [repo, push, audience, audienceRef, setPlans],
  );
  const handleArchiveRef = useRef(handleArchive);
  handleArchiveRef.current = handleArchive;

  return {
    deleteConfirmId,
    deleteModalRef,
    requestDelete,
    cancelDelete,
    handleDelete,
    handleArchive,
  };
}
