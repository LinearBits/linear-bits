import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HistoryIcon } from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { formatDateTime } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { auditActivityHref, fetchRoleHistory, type RoleChangeEntry } from './accessApi';

/**
 * The role and module-grant changes recorded against one teammate, newest
 * first. `version` changes after a save so the new entry appears without a
 * manual refresh.
 */
export function AccessRoleHistory({
  profileId,
  email,
  version,
}: {
  profileId: string;
  email?: string | undefined;
  version: string;
}) {
  const [rows, setRows] = useState<RoleChangeEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const req = useLatestRequest();

  const load = useCallback(() => {
    const id = req.begin();
    setLoading(true);
    setError('');
    void fetchRoleHistory(profileId).then((res) => {
      if (!req.isLatest(id)) return;
      setLoading(false);
      if (!res.ok) {
        setRows([]);
        setTotal(0);
        setError(res.error);
        return;
      }
      setRows(res.rows);
      setTotal(res.total);
    });
  }, [profileId, req]);

  useEffect(() => {
    load();
    // `version` re-reads after a save even though the id is unchanged.
  }, [load, version]);

  return (
    <section aria-labelledby="role-history-title" className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <h3
          id="role-history-title"
          className="flex items-center gap-1.5 text-xs font-semibold text-ink"
        >
          <HistoryIcon className="h-3.5 w-3.5 text-ink3" aria-hidden="true" /> Role history
        </h3>
        {email ? (
          <Link
            to={auditActivityHref(email)}
            className="text-[11px] font-semibold text-accent hover:underline"
          >
            All activity by this teammate
          </Link>
        ) : null}
      </div>
      {loading ? (
        <LoadingLine>Loading role history…</LoadingLine>
      ) : error ? (
        <ErrorRetry layout="banner" message={error} onRetry={load} />
      ) : rows.length === 0 ? (
        <p className={consoleChrome.empty}>No role or module changes recorded.</p>
      ) : (
        <ol
          className="divide-y divide-[color:color-mix(in_srgb,var(--border)_60%,transparent)] rounded-lg border border-edge"
          aria-label="Role changes"
        >
          {rows.map((row) => (
            <li key={row.id} className="px-2.5 py-1.5">
              <p className="text-xs text-ink">{row.summary || 'Role changed'}</p>
              <p className="text-[10px] text-ink3">
                {formatDateTime(row.created_at)}
                {row.actor_email ? ` · by ${row.actor_email}` : ''}
              </p>
            </li>
          ))}
        </ol>
      )}
      {total > rows.length && rows.length > 0 ? (
        <p className="text-[10px] text-ink3">
          Showing the latest {rows.length} of {total.toLocaleString()} changes.
        </p>
      ) : null}
    </section>
  );
}
