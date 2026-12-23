import { useCallback, useEffect, useState } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useToast } from '@admin/shell/ToastProvider';
import {
  buildExportFile,
  downloadTextFile,
  EXPORT_CHUNK,
  EXPORT_MAX_ROWS,
  type ExportFormat,
} from './resourceExport';
import {
  listResource,
  recordResourceExport,
  type ResourceMeta,
  type ResourceRow,
} from './resourceApi';

export function useResourceExport({
  meta,
  total,
  q,
  sort,
  order,
  filterParams,
  setActionError,
}: {
  meta: ResourceMeta | undefined;
  total: number;
  q: string;
  sort: string;
  order: 'asc' | 'desc';
  filterParams: ReturnType<typeof import('./ResourceFilters').filterParamsOf>;
  setActionError: (message: string) => void;
}) {
  const { toast } = useToast();
  const exportReq = useLatestRequest();
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [confirmExport, setConfirmExport] = useState<ExportFormat | null>(null);

  // An export walk belongs to the table it started on; switching tables ends it.
  useEffect(() => {
    if (!meta) return;
    exportReq.begin();
    setExporting(null);
    setExportProgress(null);
    setConfirmExport(null);
  }, [exportReq, meta]);

  // Drop an export walk left running by an unmount rather than letting it keep
  // paging and writing state into a component that is gone.
  useEffect(
    () => () => {
      exportReq.begin();
    },
    [exportReq],
  );

  // Export the whole result set the current query selects, not just the page on
  // screen — an operator asking for "the audit log" means all of it, up to the
  // walk's ceiling.
  const exportData = useCallback(
    async (format: ExportFormat) => {
      if (!meta || exporting) return;
      const reqId = exportReq.begin();
      setExporting(format);
      setActionError('');
      setExportProgress({ done: 0, total: Math.min(total, EXPORT_MAX_ROWS) });
      try {
        const all: ResourceRow[] = [];
        let targetTotal: number | null = null;
        for (let start = 0; targetTotal === null || start < targetTotal; start += EXPORT_CHUNK) {
          const res = await listResource(meta.name, {
            start,
            end: start + EXPORT_CHUNK,
            ...(q ? { q } : {}),
            ...(sort ? { sort } : {}),
            order,
            filters: filterParams,
          });
          // Cancelled, unmounted, or the operator moved to another table.
          if (!exportReq.isLatest(reqId)) return;
          targetTotal ??= Math.min(res.total, EXPORT_MAX_ROWS);
          all.push(...res.rows);
          setExportProgress({ done: Math.min(all.length, targetTotal), total: targetTotal });
          if (res.rows.length === 0 || all.length >= targetTotal) break;
        }
        const exported = all.slice(0, targetTotal ?? all.length);
        if (exported.length === 0) {
          toast('Nothing to export', 'bad');
          return;
        }
        // Every other admin read of this data leaves an audit row; the file is
        // built here in the tab, so the export records itself first and is not
        // produced at all when that record cannot be written.
        try {
          await recordResourceExport(meta.name, {
            format,
            rows: exported.length,
            ...(q ? { q } : {}),
            ...(sort ? { sort } : {}),
            order,
            filters: filterParams,
          });
        } catch (e) {
          const reason = e instanceof Error ? e.message : 'audit failed';
          throw new Error(`Export not recorded in the audit log, so no file was made: ${reason}`);
        }
        if (!exportReq.isLatest(reqId)) return;
        const file = buildExportFile(meta, exported, format);
        downloadTextFile(file.content, file.mime, file.filename);
        toast(`Exported ${countLabel(exported.length, 'row')}`, 'good');
      } catch (e) {
        if (!exportReq.isLatest(reqId)) return;
        const message = e instanceof Error ? e.message : 'Export failed';
        // Not a list failure: the rows on screen stay where they are.
        setActionError(message);
        toast(message, 'bad');
      } finally {
        if (exportReq.isLatest(reqId)) {
          setExporting(null);
          setExportProgress(null);
        }
      }
    },
    [exporting, exportReq, filterParams, meta, order, q, setActionError, sort, toast, total],
  );

  const requestExport = useCallback(
    (format: ExportFormat) => {
      if (total > EXPORT_MAX_ROWS) {
        setConfirmExport(format);
        return;
      }
      void exportData(format);
    },
    [exportData, total],
  );

  // Bumping the sequencer is the cancel: the walk drops its result and stops
  // after the chunk already in flight.
  const cancelExport = useCallback(() => {
    exportReq.begin();
    setExporting(null);
    setExportProgress(null);
  }, [exportReq]);

  return {
    exporting,
    exportProgress,
    confirmExport,
    setConfirmExport,
    exportData,
    requestExport,
    cancelExport,
  };
}
