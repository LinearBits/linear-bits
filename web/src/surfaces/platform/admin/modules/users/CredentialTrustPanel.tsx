import { plural } from '@/lib/utils/plural';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AwardIcon,
  DownloadIcon,
  ExternalLinkIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldXIcon,
} from 'lucide-react';
import { downloadCsv, type CsvColumn } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { stampedTime } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  dangerCls,
  ErrorRetry,
  Field,
  inputCls,
  useUnsavedChangesWarning,
  Pager,
  LoadingLine,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { CopyTextButton } from '@admin/shell/CopyTextButton';
import {
  recordCardClass,
  useDetailRows,
  type DetailRowSpec,
} from '@admin/shell/detail/useDetailRows';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@linearbits/shared/ui/cn';
import {
  listAdminCredentials,
  revokeAdminCredential,
  type AdminCredential,
} from './credentialTrustApi';

const PAGE_SIZE = 50;
/** The list route caps a page at 200; the export stops at this many rows. */
const EXPORT_PAGE = 200;
const CREDENTIAL_EXPORT_CAP = 5000;

const CREDENTIAL_CSV_COLUMNS: readonly CsvColumn<AdminCredential>[] = [
  { header: 'id', value: (row) => row.id },
  { header: 'profile_id', value: (row) => row.profile_id },
  { header: 'holder_email', value: (row) => row.holder_email },
  { header: 'holder_name', value: (row) => row.holder_name },
  { header: 'subject_kind', value: (row) => row.subject_kind },
  { header: 'subject_id', value: (row) => row.subject_id },
  { header: 'content_version', value: (row) => row.content_version },
  { header: 'status', value: (row) => row.status },
  { header: 'public_slug', value: (row) => row.public_slug },
  { header: 'issued_at', value: (row) => row.issued_at },
  { header: 'revoked_at', value: (row) => row.revoked_at ?? '' },
  { header: 'revocation_reason', value: (row) => row.revocation_reason ?? '' },
];

type CredentialFilter = { query?: string; status?: 'issued' | 'revoked'; profileId?: string };

/** Every credential matching the filter, in server-sized pages, stopped at the cap. */
async function collectCredentialsForExport(
  filter: CredentialFilter,
  cap = CREDENTIAL_EXPORT_CAP,
  list: typeof listAdminCredentials = listAdminCredentials,
): Promise<{ rows: AdminCredential[]; total: number; capped: boolean }> {
  const rows: AdminCredential[] = [];
  let total = 0;
  for (let start = 0; start < cap; start += EXPORT_PAGE) {
    const end = Math.min(start + EXPORT_PAGE, cap);
    const page = await list({ ...filter, start, end });
    total = page.total;
    rows.push(...page.rows);
    if (page.rows.length < end - start || rows.length >= total) break;
  }
  const kept = rows.slice(0, cap);
  return { rows: kept, total, capped: total > kept.length };
}

export function CredentialTrustPanel({
  selectedProfileId,
  initiallySelectedOnly = false,
}: {
  selectedProfileId?: string | null;
  initiallySelectedOnly?: boolean;
}) {
  const { toast } = useToast();
  const [rows, setRows] = useState<AdminCredential[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [status, setStatus] = useState<'' | 'issued' | 'revoked'>('issued');
  const [selectedOnly, setSelectedOnly] = useState(
    initiallySelectedOnly && Boolean(selectedProfileId),
  );
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState<AdminCredential | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const requestRef = useRef(0);
  useUnsavedChangesWarning(Boolean(reason.trim()));

  const exportCsv = async () => {
    setExporting(true);
    try {
      const filter: CredentialFilter = {
        ...(appliedQuery ? { query: appliedQuery } : {}),
        ...(status ? { status } : {}),
        ...(selectedOnly && selectedProfileId ? { profileId: selectedProfileId } : {}),
      };
      const result = await collectCredentialsForExport(filter);
      // The audit row comes first: if the server cannot record it, no file.
      await recordConsoleExport('credential_trust', result.rows.length, {
        q: filter.query,
        status: filter.status,
        profile_id: filter.profileId,
        ...(result.capped ? { capped_at: CREDENTIAL_EXPORT_CAP } : {}),
      });
      downloadCsv('credentials', CREDENTIAL_CSV_COLUMNS, result.rows);
      toast(
        result.capped
          ? `Exported the first ${CREDENTIAL_EXPORT_CAP.toLocaleString()} of ${result.total.toLocaleString()} credentials — narrow the filter for the rest`
          : `Exported ${result.rows.length.toLocaleString()} ${plural(result.rows.length, 'credential')}`,
        result.capped ? 'info' : 'good',
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export failed', 'bad');
    } finally {
      setExporting(false);
    }
  };

  // A new account is a new result set when the list is narrowed to it: page 3
  // of the last account's credentials is not a page of this one's. Reset during
  // render so the stale page is never requested for the new account.
  const [pagedProfileId, setPagedProfileId] = useState(selectedProfileId);
  if (pagedProfileId !== selectedProfileId) {
    setPagedProfileId(selectedProfileId);
    if (selectedOnly) setPage(0);
  }

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError('');
    try {
      const result = await listAdminCredentials({
        start: page * PAGE_SIZE,
        end: (page + 1) * PAGE_SIZE,
        ...(appliedQuery ? { query: appliedQuery } : {}),
        ...(status ? { status } : {}),
        ...(selectedOnly && selectedProfileId ? { profileId: selectedProfileId } : {}),
      });
      if (request !== requestRef.current) return;
      setRows(result.rows);
      setTotal(result.total);
    } catch (err) {
      if (request !== requestRef.current) return;
      setRows([]);
      setTotal(0);
      setError(err instanceof Error ? err.message : 'Credential search failed');
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [appliedQuery, page, selectedOnly, selectedProfileId, status]);

  useEffect(() => {
    void load();
    return () => {
      requestRef.current += 1;
    };
  }, [load]);

  useEffect(() => {
    if (!selectedProfileId) setSelectedOnly(false);
  }, [selectedProfileId]);

  // A credential opens in the console's details sidebar: the signed fields the
  // card leaves out, and the same Verify view / Revoke the card offers.
  const trimmedReason = reason.trim();
  const credentialDetail = (row: AdminCredential): DetailRowSpec => ({
    icon: AwardIcon,
    title: `${row.subject_kind} · ${row.subject_id}`,
    subtitle: row.holder_email || row.holder_name || row.profile_id,
    badges: <CredentialStatus status={row.status} />,
    body: (
      <>
        <AdminDetailSection
          title="Holder"
          fields={[
            { label: 'Email', value: row.holder_email || null },
            { label: 'Name', value: row.holder_name || null },
            {
              label: 'Profile ID',
              value: <span className="break-all font-mono">{row.profile_id}</span>,
            },
          ]}
        />
        <AdminDetailSection
          title="Credential"
          fields={[
            { label: 'Subject', value: `${row.subject_kind} · ${row.subject_id}` },
            { label: 'Content version', value: row.content_version || null },
            {
              label: 'Signing key',
              value: row.signing_key_id ? (
                <span className="break-all font-mono">{row.signing_key_id}</span>
              ) : null,
            },
            {
              label: 'Public slug',
              value: <span className="break-all font-mono">{row.public_slug}</span>,
            },
            {
              label: 'Credential ID',
              value: <span className="break-all font-mono">{row.id}</span>,
            },
            { label: 'Issued', value: stampedTime(row.issued_at) || row.issued_at },
            {
              label: 'Revoked',
              value: row.revoked_at ? stampedTime(row.revoked_at) || row.revoked_at : null,
            },
            ...(row.revocation_reason
              ? [{ label: 'Revocation reason', value: row.revocation_reason, wide: true }]
              : []),
          ]}
        />
      </>
    ),
    actions: (
      <>
        <CopyTextButton label="Copy ID" text={row.id} />
        <a
          className={btnCls}
          href={`${publicAppUrl()}/verify/${encodeURIComponent(row.public_slug)}`}
          target="_blank"
          rel="noreferrer"
        >
          <ExternalLinkIcon className="h-3.5 w-3.5" /> Verify view
        </a>
        {row.status === 'issued' ? (
          <button
            type="button"
            className={dangerCls}
            disabled={!trimmedReason}
            tabIndex={!trimmedReason ? -1 : 0}
            {...(trimmedReason ? {} : { title: 'Enter a revocation reason in the panel first' })}
            onClick={() => setPending(row)}
          >
            <ShieldXIcon className="h-3.5 w-3.5" /> Revoke
          </button>
        ) : null}
      </>
    ),
  });
  const sidebar = useDetailRows({
    rows,
    keyOf: (row) => row.id,
    build: credentialDetail,
    // A typed reason enables the sidebar's Revoke.
    refreshKey: trimmedReason,
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5">
      <form
        className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(0);
          setAppliedQuery(query.trim());
        }}
      >
        <Field label="Credential or holder">
          <input
            className={inputCls}
            value={query}
            maxLength={200}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Email, subject, slug, or ID"
          />
        </Field>
        <Field label="Status">
          <select
            className={inputCls}
            value={status}
            onChange={(event) => {
              setPage(0);
              setStatus(event.target.value as '' | 'issued' | 'revoked');
            }}
          >
            <option value="">all</option>
            <option value="issued">issued</option>
            <option value="revoked">revoked</option>
          </select>
        </Field>
        <label
          className="flex items-center gap-2 text-xs text-ink2"
          {...(selectedProfileId ? {} : { title: 'Select an account on the Accounts tab first' })}
        >
          <input
            type="checkbox"
            checked={selectedOnly}
            disabled={!selectedProfileId}
            onChange={(event) => {
              setPage(0);
              setSelectedOnly(event.target.checked);
            }}
          />
          Selected account only
        </label>
        <div className="flex gap-2 sm:justify-end">
          <button tabIndex={0} type="submit" className={btnCls}>
            <SearchIcon className="h-3.5 w-3.5" /> Search
          </button>
          <button
            tabIndex={loading ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={loading}
            onClick={() => void load()}
          >
            <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Refresh
          </button>
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            disabled={exporting || loading || total === 0}
            onClick={() => void exportCsv()}
            title={`Download the credentials matching the current filters (up to ${CREDENTIAL_EXPORT_CAP.toLocaleString()})`}
          >
            <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
          </button>
        </div>
      </form>
      <Field
        label="Revocation reason"
        hint="Required and written to the immutable admin history."
        required
      >
        <textarea
          className={cn(inputCls, 'min-h-16 resize-y')}
          value={reason}
          maxLength={500}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Fraud finding, key compromise, or evidence correction"
        />
      </Field>

      {loading ? (
        <LoadingLine>Loading credentials…</LoadingLine>
      ) : error ? (
        <ErrorRetry layout="banner" message={error} onRetry={() => void load()} />
      ) : rows.length === 0 ? (
        <p className={consoleChrome.empty}>No credentials match these filters.</p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
          {rows.map((row, index) => (
            <li
              key={row.id}
              {...sidebar.cardProps(index)}
              className={cn(
                'rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)] px-2.5 py-2 text-xs',
                recordCardClass(sidebar.enabled, sidebar.openKey === row.id),
              )}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">
                    {row.subject_kind} · {row.subject_id}
                  </p>
                  <p className="truncate text-ink3">{row.holder_email || row.holder_name}</p>
                </div>
                <CredentialStatus status={row.status} />
              </div>
              <p className="mt-1 text-[10px] text-ink3">
                Issued {stampedTime(row.issued_at)} · version {row.content_version}
              </p>
              {row.revocation_reason ? (
                <p className="mt-1 rounded-lg bg-[color:color-mix(in_srgb,var(--bad)_8%,transparent)] px-2 py-1 text-[10px] text-bad">
                  {row.revocation_reason}
                </p>
              ) : null}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {/* A plain anchor to the PUBLIC origin, not a router link.
                    `GuardedLink` resolves under the console's `/admin` basename,
                    so `to="/verify/..."` became `/admin/verify/...`, matched no
                    admin route, and bounced the operator back to the launcher
                    with "That admin page does not exist." — leaving no way to
                    see what a holder sees before revoking their credential. */}
                <a
                  className={btnCls}
                  href={`${publicAppUrl()}/verify/${encodeURIComponent(row.public_slug)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLinkIcon className="h-3.5 w-3.5" /> Verify view
                </a>
                {row.status === 'issued' ? (
                  <button
                    type="button"
                    className={dangerCls}
                    disabled={!reason.trim()}
                    tabIndex={0}
                    {...(reason.trim() ? {} : { title: 'Enter a revocation reason above' })}
                    onClick={() => setPending(row)}
                  >
                    <ShieldXIcon className="h-3.5 w-3.5" /> Revoke
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2 text-[10px] text-ink3">
        <span>
          {total.toLocaleString()} {plural(total, 'credential')}
        </span>
        <Pager
          className="contents"
          page={page}
          pageSize={PAGE_SIZE}
          total={total}
          disabled={loading}
          onPage={setPage}
        />
      </div>

      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={`Revoke ${pending?.subject_kind ?? ''} credential?`}
        description={`This immediately makes the public verification view report revoked and withholds its signed proof. It cannot be restored here. Reason: ${reason.trim()}`}
        confirmLabel="Revoke credential"
        destructive
        onConfirm={async () => {
          if (!pending) return;
          const result = await revokeAdminCredential(pending.id, reason.trim());
          if (!result.ok) throw new Error(result.error);
          setRows((current) => current.map((row) => (row.id === pending.id ? result.data : row)));
          setPending(null);
          setReason('');
          toast('Credential revoked and recorded', 'good');
        }}
      />
    </div>
  );
}

function CredentialStatus({ status }: { status: AdminCredential['status'] }) {
  return (
    <span
      className={cn(
        'rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider',
        status === 'revoked'
          ? 'border-[color:color-mix(in_srgb,var(--bad)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad'
          : 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good',
      )}
    >
      {status}
    </span>
  );
}
