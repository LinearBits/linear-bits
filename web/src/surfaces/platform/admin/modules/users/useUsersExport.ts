import { plural } from '@/lib/utils/plural';
import { useState } from 'react';
import { type Profile } from '@linearbits/shared/api/types';
import { copyText } from '@linearbits/shared/browser/clipboard';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { useToast } from '@admin/shell/ToastProvider';
import { listParamsFor, type AccountFilterValues, type UsersSort } from './usersUrlState';
import { USERS_CSV_COLUMNS, USERS_EXPORT_CAP, collectUsersForExport } from './usersExport';

export function useUsersExport({
  appliedFilters,
  sort,
  checked,
}: {
  appliedFilters: AccountFilterValues;
  sort: UsersSort | null;
  checked: ReadonlyMap<string, Profile>;
}) {
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);

  const exportFiltered = async () => {
    setExporting(true);
    try {
      const params = listParamsFor(appliedFilters, sort);
      const result = await collectUsersForExport(params);
      // The audit row comes first: if the server cannot record it, no file.
      await recordConsoleExport('accounts', result.rows.length, {
        ...params,
        ...(result.capped ? { capped_at: USERS_EXPORT_CAP } : {}),
      });
      downloadCsv('accounts', USERS_CSV_COLUMNS, result.rows);
      toast(
        result.capped
          ? `Exported the first ${USERS_EXPORT_CAP.toLocaleString()} of ${result.total.toLocaleString()} accounts — narrow the filter for the rest`
          : `Exported ${result.rows.length.toLocaleString()} ${plural(result.rows.length, 'account')}`,
        result.capped ? 'info' : 'good',
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export failed', 'bad');
    } finally {
      setExporting(false);
    }
  };

  const exportChecked = async () => {
    const selectedRows = [...checked.values()];
    setExporting(true);
    try {
      await recordConsoleExport('accounts', selectedRows.length, { selection: true });
      downloadCsv('accounts-selected', USERS_CSV_COLUMNS, selectedRows);
      toast(
        `Exported ${selectedRows.length.toLocaleString()} ${plural(selectedRows.length, 'account')}`,
        'good',
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export failed', 'bad');
    } finally {
      setExporting(false);
    }
  };

  const copyCheckedEmails = async () => {
    const emails = [...checked.values()].map((row) => row.email).filter(Boolean) as string[];
    if (emails.length === 0) {
      toast('No email addresses in the selection', 'info');
      return;
    }
    const ok = await copyText(emails.join('\n'));
    toast(
      ok
        ? `Copied ${emails.length.toLocaleString()} ${plural(emails.length, 'email')}`
        : 'Clipboard unavailable',
      ok ? 'good' : 'bad',
    );
  };

  return { exporting, exportFiltered, exportChecked, copyCheckedEmails };
}
