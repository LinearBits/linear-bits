import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  HistoryIcon,
  SparklesIcon,
  Undo2Icon,
  UserRoundIcon,
} from 'lucide-react';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  Pager,
  primaryBtnCls,
} from '@admin/shell/forms/adminFormUi';
import { type CompRecord, type CompStatusFilter } from './compsApi';
import {
  PAGE_SIZE,
  parseStatusFilter,
  SOURCE_FILTERS,
  SOURCE_LABEL,
  STATUS_FILTERS,
  type CompSourceFilter,
} from './compsWorkbenchConfig';

export function CompLedgerPanel({
  comps,
  visibleComps,
  columns,
  ledgerDetail,
  loading,
  error,
  onRetry,
  filtered,
  queryDraft,
  onQueryDraftChange,
  onSearchSubmit,
  statusFilter,
  onStatusFilterChange,
  sourceFilter,
  onSourceFilterChange,
  exporting,
  onExport,
  checked,
  onCheckedChange,
  checkedWithdrawableCount,
  onBulkRevoke,
  live,
  total,
  pageReferrals,
  page,
  pageCount,
  onPageChange,
}: {
  comps: CompRecord[];
  visibleComps: CompRecord[];
  columns: AdminColumn<CompRecord>[];
  ledgerDetail: AdminTableDetail<CompRecord>;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  filtered: boolean;
  queryDraft: string;
  onQueryDraftChange: (value: string) => void;
  onSearchSubmit: (q: string) => void;
  statusFilter: CompStatusFilter;
  onStatusFilterChange: (status: CompStatusFilter) => void;
  sourceFilter: CompSourceFilter;
  onSourceFilterChange: (source: CompSourceFilter) => void;
  exporting: boolean;
  onExport: () => void;
  checked: Set<string>;
  onCheckedChange: (next: Set<string>) => void;
  checkedWithdrawableCount: number;
  onBulkRevoke: () => void;
  live: number;
  total: number;
  pageReferrals: number;
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}) {
  // Keep the current page on screen while the next one loads.
  if (loading && comps.length === 0 && !filtered) {
    return <LoadingLine>Loading gifts…</LoadingLine>;
  }
  // With nothing loaded the failure is the whole panel; a failed refresh
  // of a loaded page says so above the gifts instead of hiding them.
  if (error && comps.length === 0 && !filtered) {
    return <ErrorRetry message={error} onRetry={onRetry} />;
  }
  if (comps.length === 0 && !filtered && !loading) {
    return <p className={consoleChrome.empty}>No free access has been given yet.</p>;
  }
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto">
      {error ? <ErrorRetry layout="banner" message={error} onRetry={onRetry} /> : null}
      <div className="flex flex-wrap items-end gap-1.5">
        <form
          className="flex min-w-0 flex-1 items-end gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            onSearchSubmit(queryDraft.trim());
          }}
        >
          <Field label="Search gifts" className="min-w-0 flex-1">
            <input
              className={inputCls}
              type="search"
              value={queryDraft}
              onChange={(event) => onQueryDraftChange(event.target.value)}
              placeholder="Recipient email"
            />
          </Field>
          <button tabIndex={0} type="submit" className={primaryBtnCls}>
            Search
          </button>
        </form>
        <Field label="Gift status">
          <select
            className={inputCls}
            value={statusFilter}
            onChange={(event) => onStatusFilterChange(parseStatusFilter(event.target.value))}
          >
            {STATUS_FILTERS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Source" hint="Narrows this page in the browser.">
          <select
            className={inputCls}
            value={sourceFilter}
            onChange={(event) => onSourceFilterChange(event.target.value as CompSourceFilter)}
          >
            {SOURCE_FILTERS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        <button
          tabIndex={0}
          type="button"
          className={btnCls}
          disabled={exporting || loading || total === 0}
          onClick={onExport}
          aria-label="Export gifts CSV"
        >
          <DownloadIcon className="h-3 w-3" aria-hidden="true" /> CSV
        </button>
        <button
          tabIndex={0}
          type="button"
          className={btnCls}
          disabled={checkedWithdrawableCount === 0 || loading}
          onClick={onBulkRevoke}
          title="Revokes every checked active or invited gift, one at a time"
        >
          <Undo2Icon className="h-3 w-3" aria-hidden="true" /> Revoke selected
          {checkedWithdrawableCount > 0 ? ` (${checkedWithdrawableCount})` : ''}
        </button>
      </div>
      <StatGrid className="md:grid-cols-3 xl:grid-cols-3">
        <StatCard
          label="Live free access"
          value={live.toLocaleString()}
          sub="Active or still claimable"
          icon={SparklesIcon}
          tone="good"
          {...(!filtered && total > 0
            ? { ring: { value: live, max: total, label: 'Share of all gifts still live' } }
            : {})}
          info={{
            summary:
              'Gifts running now plus invitations that can still be claimed, across the whole ledger — the filter does not change it.',
            note: 'Ended, never-claimed and revoked gifts are not live.',
          }}
        />
        <StatCard
          label={filtered ? 'Matching gifts' : 'Gifts given'}
          value={total.toLocaleString()}
          sub={filtered ? 'For the current search and status' : 'Every gift, newest first'}
          icon={HistoryIcon}
          tone="accent"
          info={{
            summary: filtered
              ? 'Gifts matching the email search and status filter, over every page.'
              : 'Every gift ever given from this console or the referral programme.',
          }}
        />
        <StatCard
          label="Referral gifts"
          value={pageReferrals.toLocaleString()}
          sub={`of ${comps.length.toLocaleString()} on this page`}
          icon={UserRoundIcon}
          tone="info"
          info={{
            summary:
              'Gifts on this page that the referral programme created rather than an owner. Open one to reach its referrer.',
            note: 'Counts the loaded page only; the server does not total gifts by source.',
          }}
        />
      </StatGrid>
      {sourceFilter !== 'all' ? (
        <p className="text-[11px] text-ink3">
          {visibleComps.length} of {comps.length} on this page from{' '}
          {SOURCE_LABEL[sourceFilter].toLowerCase()}
        </p>
      ) : null}
      <AdminTable
        label="Free access gifts"
        rows={visibleComps}
        columns={columns}
        rowKey={(comp) => comp.id}
        detail={ledgerDetail}
        selection={{ selected: checked, onChange: onCheckedChange }}
        loading={loading}
        minWidth="48rem"
        className="min-h-40 rounded-xl border border-edge"
        empty="No gifts match."
      />
      {total > PAGE_SIZE ? (
        <footer className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink3">
          <span>
            Page {page + 1} of {pageCount} · {PAGE_SIZE} per page
          </span>
          <Pager
            className="flex gap-1.5"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            disabled={loading}
            onPage={onPageChange}
            previous={
              <>
                <ChevronLeftIcon className="h-3.5 w-3.5" /> Previous
              </>
            }
            next={
              <>
                Next <ChevronRightIcon className="h-3.5 w-3.5" />
              </>
            }
          />
        </footer>
      ) : null}
    </div>
  );
}
