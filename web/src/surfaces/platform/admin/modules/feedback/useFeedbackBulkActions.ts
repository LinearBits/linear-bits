import {
  useCallback,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import {
  bulkPatchAdminFeedback,
  deleteAdminFeedback,
  fetchAdminFeedbackCsv,
  type AdminFeedbackInboxParams,
} from '@linearbits/shared/feedback/adminFeedbackApi';
import type {
  AdminFeedbackPatch,
  AdminFeedbackRecord,
  FeedbackPriority,
  FeedbackStatus,
} from '@linearbits/shared/feedback/types';
import { countLabel } from '@/lib/utils/plural';
import { MAX_TAGS, statusPatch } from './feedbackPresentation';
import { BULK_CHUNK, groupBulkTagPatches } from './feedbackModelHelpers';

export function useFeedbackBulkActions({
  rows,
  selection,
  filterParams,
  selectedRef,
  keepOpenDraft,
  matchesActiveFilters,
  load,
  refreshStats,
  refreshTags,
  setRows,
  setTotal,
  setSelectedId,
  setLinkedRecord,
  setSelection,
  setSaving,
  toast,
}: {
  rows: readonly AdminFeedbackRecord[];
  selection: ReadonlySet<string>;
  filterParams: AdminFeedbackInboxParams;
  selectedRef: MutableRefObject<AdminFeedbackRecord | null>;
  keepOpenDraft: (record: AdminFeedbackRecord | null | undefined) => boolean;
  matchesActiveFilters: (record: AdminFeedbackRecord) => boolean;
  load: () => Promise<AdminFeedbackRecord[] | null>;
  refreshStats: () => Promise<void>;
  refreshTags: () => void;
  setRows: Dispatch<SetStateAction<AdminFeedbackRecord[]>>;
  setTotal: Dispatch<SetStateAction<number>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  setLinkedRecord: Dispatch<SetStateAction<AdminFeedbackRecord | null>>;
  setSelection: Dispatch<SetStateAction<ReadonlySet<string>>>;
  setSaving: Dispatch<SetStateAction<boolean>>;
  toast: (message: string, tone: 'good' | 'bad') => void;
}) {
  const runBulk = useCallback(
    async (
      groups: readonly { ids: string[]; patch: AdminFeedbackPatch }[],
      skipped?: { count: number; reason: string },
    ) => {
      const sent = groups.reduce((n, group) => n + group.ids.length, 0);
      if (sent === 0) return;
      const skippedCount = skipped?.count ?? 0;
      const requested = sent + skippedCount;
      setSaving(true);
      try {
        const updated = new Map<string, AdminFeedbackRecord>();
        let missing = 0;
        let failed = 0;
        for (const group of groups) {
          for (let i = 0; i < group.ids.length; i += BULK_CHUNK) {
            const ids = group.ids.slice(i, i + BULK_CHUNK);
            const res = await bulkPatchAdminFeedback(ids, group.patch);
            if (!res.ok) {
              failed += ids.length;
              continue;
            }
            for (const row of res.data.updated ?? []) updated.set(row.id, row);
            missing += res.data.missing?.length ?? 0;
            failed += res.data.failed?.length ?? 0;
          }
        }
        const dropped = [...updated.values()].filter((row) => !matchesActiveFilters(row));
        const droppedIds = new Set(dropped.map((row) => row.id));
        setRows((prev) =>
          prev.flatMap((row) => {
            const next = updated.get(row.id);
            if (!next) return [row];
            return matchesActiveFilters(next) ? [next] : [];
          }),
        );
        if (dropped.length > 0) {
          setTotal((current) => Math.max(0, current - dropped.length));
          const open = selectedRef.current;
          const pinned = Boolean(
            open && droppedIds.has(open.id) && keepOpenDraft(updated.get(open.id)),
          );
          if (!pinned) {
            setSelectedId((current) => (current && droppedIds.has(current) ? null : current));
          }
          void load();
        }
        setLinkedRecord((current) =>
          current && updated.has(current.id) ? updated.get(current.id)! : current,
        );
        setSelection(new Set());
        if (updated.size > 0) void refreshStats();
        if (groups.some((group) => group.patch.tags)) refreshTags();
        const problems = [
          skippedCount > 0 ? `${skippedCount} skipped (${skipped?.reason})` : '',
          missing > 0 ? `${missing} no longer exist` : '',
          failed > 0 ? `${failed} failed` : '',
        ]
          .filter(Boolean)
          .join(', ');
        toast(
          problems
            ? `${updated.size} of ${requested} updated — ${problems}`
            : `${countLabel(updated.size, 'report')} updated`,
          problems ? 'bad' : 'good',
        );
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Bulk update failed', 'bad');
      } finally {
        setSaving(false);
      }
    },
    [
      keepOpenDraft,
      load,
      matchesActiveFilters,
      refreshStats,
      refreshTags,
      selectedRef,
      setLinkedRecord,
      setRows,
      setSaving,
      setSelectedId,
      setSelection,
      setTotal,
      toast,
    ],
  );

  const bulkPatch = useCallback(
    (patch: AdminFeedbackPatch) => runBulk([{ ids: [...selection], patch }]),
    [runBulk, selection],
  );

  const bulkDelete = useCallback(async () => {
    const ids = [...selection];
    if (ids.length === 0) return;
    setSaving(true);
    try {
      const results = await Promise.allSettled(ids.map((id) => deleteAdminFeedback(id)));
      const removed = new Set<string>();
      let failed = 0;
      results.forEach((result, i) => {
        const id = ids[i]!;
        if (result.status === 'fulfilled' && result.value.ok) removed.add(id);
        else failed += 1;
      });
      setRows((prev) => prev.filter((row) => !removed.has(row.id)));
      setTotal((current) => Math.max(0, current - removed.size));
      setSelectedId((current) => (current && removed.has(current) ? null : current));
      setLinkedRecord((current) => (current && removed.has(current.id) ? null : current));
      setSelection(new Set());
      if (removed.size > 0) {
        void refreshStats();
        void load();
      }
      toast(
        failed > 0
          ? `${removed.size} of ${ids.length} deleted — ${failed} failed`
          : `${removed.size} reports deleted`,
        failed > 0 ? 'bad' : 'good',
      );
    } finally {
      setSaving(false);
    }
  }, [
    load,
    refreshStats,
    selection,
    setLinkedRecord,
    setRows,
    setSaving,
    setSelectedId,
    setSelection,
    setTotal,
    toast,
  ]);

  const toggleRowSelection = useCallback(
    (id: string) => {
      setSelection((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    },
    [setSelection],
  );

  const toggleAllSelection = useCallback(
    (ids: string[], select: boolean) => {
      setSelection(select ? new Set(ids) : new Set());
    },
    [setSelection],
  );

  const bulkSetStatus = useCallback(
    (status: FeedbackStatus, notify: boolean) => void bulkPatch(statusPatch(status, notify)),
    [bulkPatch],
  );

  const bulkAddTag = useCallback(
    (raw: string) => {
      const tag = raw.trim();
      if (!tag) return;
      const { groups, already, full } = groupBulkTagPatches(rows, selection, tag);
      const limit = `already ${MAX_TAGS} tags`;
      if (groups.length === 0) {
        if (full > 0) toast(`No report tagged #${tag} — ${full} skipped (${limit})`, 'bad');
        else if (already > 0) toast(`Every selected report is already tagged #${tag}`, 'good');
        return;
      }
      void runBulk(groups, full > 0 ? { count: full, reason: limit } : undefined);
    },
    [rows, runBulk, selection, toast],
  );

  const bulkSetPriority = useCallback(
    (priority: FeedbackPriority) => void bulkPatch({ priority }),
    [bulkPatch],
  );

  const bulkSetAssignee = useCallback(
    (assigneeProfileId: string) => void bulkPatch({ assigneeProfileId }),
    [bulkPatch],
  );

  const [exporting, setExporting] = useState(false);
  const exportCsv = useCallback(async () => {
    setExporting(true);
    try {
      const res = await fetchAdminFeedbackCsv(filterParams);
      if (!res.ok) {
        toast(res.error, 'bad');
        return;
      }
      const url = URL.createObjectURL(res.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = res.filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } finally {
      setExporting(false);
    }
  }, [filterParams, toast]);

  return {
    toggleRowSelection,
    toggleAllSelection,
    bulkAddTag,
    bulkSetStatus,
    bulkSetPriority,
    bulkSetAssignee,
    bulkDelete,
    exportCsv,
    exporting,
  };
}
