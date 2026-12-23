import { useCallback, useMemo } from 'react';
import {
  ArrowDownToLineIcon,
  ArrowUpFromLineIcon,
  CoinsIcon,
  CpuIcon,
  SparklesIcon,
} from 'lucide-react';
import type { CsvColumn } from '@admin/lib/csv';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { InfoButton } from '@admin/shell/InfoPopover';
import { Sheet } from '@admin/shell/overlays';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import {
  fetchSystemAISpend,
  formatSpendCents,
  SPEND_WINDOWS,
  type SpendPage,
  type SpendRow,
  type SpendTotal,
} from './systemApi';
import {
  DetailList,
  ExportCsvButton,
  FilterRow,
  FilterSelect,
  Unavailable,
  useSystemCsvExport,
  useSystemFetch,
  useSystemParams,
} from './systemUi';

const SPEND_CSV_COLUMNS: readonly CsvColumn<SpendRow>[] = [
  { header: 'day', value: (row) => row.day },
  { header: 'source', value: (row) => row.source },
  { header: 'model', value: (row) => row.model },
  { header: 'kind', value: (row) => row.kind },
  { header: 'calls', value: (row) => row.calls },
  { header: 'prompt_tokens', value: (row) => row.prompt_tokens },
  { header: 'completion_tokens', value: (row) => row.completion_tokens },
  { header: 'cost_cents', value: (row) => row.cost_cents },
];

function spendRowKey(row: SpendRow) {
  return `${row.day}|${row.source}|${row.model}|${row.kind}`;
}

const TOTAL_COLUMNS = (label: string): AdminColumn<SpendTotal>[] => [
  {
    id: 'key',
    header: label,
    cell: (row) => <span className="font-mono text-[11px]">{row.key}</span>,
  },
  { id: 'calls', header: 'Calls', align: 'right', cell: (row) => row.calls.toLocaleString() },
  {
    id: 'tokens',
    header: 'Tokens',
    align: 'right',
    hideBelow: 'md',
    cell: (row) => (row.prompt_tokens + row.completion_tokens).toLocaleString(),
  },
  {
    id: 'cost',
    header: 'Cost',
    align: 'right',
    sortValue: (row) => row.cost_cents,
    cell: (row) => formatSpendCents(row.cost_cents),
  },
];

const SOURCE_COLUMNS = TOTAL_COLUMNS('Feature');
const MODEL_COLUMNS = TOTAL_COLUMNS('Model');

function percentOf(part: number, whole: number): string {
  if (whole <= 0) return '—';
  const share = (part / whole) * 100;
  return share > 0 && share < 1 ? '<1%' : `${Math.round(share)}%`;
}

/** A feature's or model's slice of the window, against the window's total. */
function totalDetail(kind: 'Feature' | 'Model', window: SpendTotal, days: number) {
  return {
    icon: kind === 'Feature' ? SparklesIcon : CpuIcon,
    title: (row) => <span className="font-mono">{row.key}</span>,
    subtitle: () => `${kind} · last ${days} days`,
    render: (row) => (
      <AdminDetailSection
        title="Spend"
        fields={[
          { label: kind, value: <span className="font-mono">{row.key}</span> },
          { label: 'Calls', value: row.calls.toLocaleString() },
          { label: 'Prompt tokens', value: row.prompt_tokens.toLocaleString() },
          { label: 'Completion tokens', value: row.completion_tokens.toLocaleString() },
          { label: 'Cost', value: formatSpendCents(row.cost_cents) },
          {
            label: 'Per call',
            value: row.calls > 0 ? formatSpendCents(row.cost_cents / row.calls) : '—',
          },
          { label: 'Share of spend', value: percentOf(row.cost_cents, window.cost_cents) },
          { label: 'Share of calls', value: percentOf(row.calls, window.calls) },
        ]}
      />
    ),
  } satisfies AdminTableDetail<SpendTotal>;
}

const ROW_COLUMNS: AdminColumn<SpendRow>[] = [
  { id: 'day', header: 'Day', sortValue: (row) => row.day, cell: (row) => row.day },
  {
    id: 'source',
    header: 'Feature',
    cell: (row) => <span className="font-mono text-[11px]">{row.source}</span>,
  },
  {
    id: 'model',
    header: 'Model',
    cell: (row) => <span className="font-mono text-[11px]">{row.model}</span>,
  },
  { id: 'kind', header: 'Kind', hideBelow: 'md', cell: (row) => row.kind },
  { id: 'calls', header: 'Calls', align: 'right', cell: (row) => row.calls.toLocaleString() },
  {
    id: 'cost',
    header: 'Cost',
    align: 'right',
    sortValue: (row) => row.cost_cents,
    cell: (row) => formatSpendCents(row.cost_cents),
  },
];

export function SpendPanel({ reload, onRetry }: { reload: number; onRetry: () => void }) {
  const { params, update } = useSystemParams();
  const rawDays = Number(params.get('days'));
  const days = (SPEND_WINDOWS as readonly number[]).includes(rawDays) ? rawDays : 30;
  const openKey = params.get('open');
  const load = useCallback(() => fetchSystemAISpend(days), [days]);
  const state = useSystemFetch(load, reload);
  const data = state.data;
  const open = data?.rows.find((row) => spendRowKey(row) === openKey) ?? null;
  // The route has always returned a per-day rollup; it drives the cards' trends.
  const byDay = useMemo(
    () => [...(data?.summary.by_day ?? [])].sort((a, b) => a.key.localeCompare(b.key)),
    [data?.summary.by_day],
  );
  const csv = useSystemCsvExport();
  // The route is not paged: the daily table on screen is the whole window.
  const exportCsv = () =>
    void csv.run({
      what: 'spend rows',
      name: 'ai-spend',
      surface: 'system_ai_spend',
      filters: { days },
      columns: SPEND_CSV_COLUMNS,
      collect: async () =>
        data
          ? { ok: true, status: 200, data: { rows: data.rows, total: data.total, capped: false } }
          : { ok: false, status: 0, error: 'AI spend has not loaded yet' },
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <FilterRow label="AI spend window">
        <FilterSelect
          label="Window"
          value={String(days)}
          options={SPEND_WINDOWS.map((d) => ({ value: String(d), label: `Last ${d} days` }))}
          onChange={(value) => update({ days: value === '30' ? null : value, open: null })}
        />
        <ExportCsvButton
          label="Export AI spend CSV"
          busy={csv.busy}
          disabled={!data || !data.available || data.rows.length === 0}
          onClick={exportCsv}
        />
        <span className="ms-auto">
          <InfoButton
            label="Where AI spend comes from"
            align="end"
            info={{
              title: 'Where AI spend comes from',
              summary:
                'The AI usage ledger: every metered call with its tokens, priced from the price table at call time and grouped by UTC day.',
              note: 'This is what the platform recorded, not a provider invoice; a model priced after the fact is not repriced.',
            }}
          />
        </span>
      </FilterRow>
      {state.status === 'error' ? (
        <div className="px-3 pt-2">
          <ErrorRetry message={state.error} onRetry={onRetry} layout="banner" />
        </div>
      ) : null}
      {!data ? (
        state.status === 'loading' ? (
          <div className="p-3">
            <LoadingLine>Loading AI spend…</LoadingLine>
          </div>
        ) : null
      ) : !data.available ? (
        <Unavailable what="AI spend" />
      ) : (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          <SpendCards data={data} byDay={byDay} />
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <div className="overflow-hidden rounded-lg border border-edge bg-panel">
              <AdminTable
                label="Spend by feature"
                rows={data.summary.by_source}
                columns={SOURCE_COLUMNS}
                rowKey={(row) => row.key}
                detail={totalDetail('Feature', data.summary.total, data.days)}
                empty="No AI calls in this window."
                minWidth="20rem"
              />
            </div>
            <div className="overflow-hidden rounded-lg border border-edge bg-panel">
              <AdminTable
                label="Spend by model"
                rows={data.summary.by_model}
                columns={MODEL_COLUMNS}
                rowKey={(row) => row.key}
                detail={totalDetail('Model', data.summary.total, data.days)}
                empty="No AI calls in this window."
                minWidth="20rem"
              />
            </div>
          </div>
          <div className="overflow-hidden rounded-lg border border-edge bg-panel">
            <AdminTable
              label="Daily spend"
              rows={data.rows}
              columns={ROW_COLUMNS}
              rowKey={spendRowKey}
              onRowClick={(row) => update({ open: spendRowKey(row) }, false)}
              activeKey={openKey}
              loading={state.status === 'loading'}
              empty="No AI calls in this window."
            />
          </div>
        </div>
      )}
      <Sheet
        open={open !== null}
        onClose={() => update({ open: null }, false)}
        icon={SparklesIcon}
        title={open ? `${open.source} · ${open.day}` : 'AI spend'}
        {...(open ? { description: open.model } : {})}
      >
        {open ? (
          <DetailList
            items={[
              ['Day (UTC)', open.day],
              ['Feature', open.source],
              ['Model', open.model],
              ['Kind', open.kind],
              ['Calls', open.calls.toLocaleString()],
              ['Prompt tokens', open.prompt_tokens.toLocaleString()],
              ['Completion tokens', open.completion_tokens.toLocaleString()],
              ['Cost', formatSpendCents(open.cost_cents)],
              ['Per call', open.calls > 0 ? formatSpendCents(open.cost_cents / open.calls) : '—'],
            ]}
          />
        ) : null}
      </Sheet>
    </div>
  );
}

function SpendCards({ data, byDay }: { data: SpendPage; byDay: readonly SpendTotal[] }) {
  const total = data.summary.total;
  const tokens = total.prompt_tokens + total.completion_tokens;
  const costTrend = byDay.map((day) => day.cost_cents);
  const callBars = byDay.map((day) => day.calls);
  const peak = byDay.reduce<SpendTotal | null>(
    (best, day) => (!best || day.cost_cents > best.cost_cents ? day : best),
    null,
  );
  return (
    <StatGrid>
      <StatCard
        label={`Spend · ${data.days}d`}
        value={formatSpendCents(total.cost_cents)}
        icon={CoinsIcon}
        tone="accent"
        trend={costTrend}
        sub={
          peak && peak.cost_cents > 0
            ? `peak ${peak.key.slice(5)} · ${formatSpendCents(peak.cost_cents)}`
            : 'no metered calls'
        }
        info={{
          summary: `Priced AI calls over the last ${data.days} UTC days, from the usage ledger.`,
          note: 'The line is cost per UTC day, oldest on the left.',
        }}
      />
      <StatCard
        label="Calls"
        value={total.calls.toLocaleString()}
        icon={CpuIcon}
        tone="info"
        bars={callBars}
        sub={
          total.calls > 0
            ? `avg ${formatSpendCents(total.cost_cents / total.calls)} per call`
            : 'no calls in this window'
        }
        info={{ summary: 'Metered AI calls in the window; the bars are calls per UTC day.' }}
      />
      <StatCard
        label="Prompt tokens"
        value={total.prompt_tokens.toLocaleString()}
        icon={ArrowUpFromLineIcon}
        tone="neutral"
        {...(tokens > 0
          ? { ring: { value: total.prompt_tokens, max: tokens, label: 'Prompt share of tokens' } }
          : {})}
        sub="sent to the model"
        info={{ summary: 'Input tokens across every metered call; the ring is their share.' }}
      />
      <StatCard
        label="Completion tokens"
        value={total.completion_tokens.toLocaleString()}
        icon={ArrowDownToLineIcon}
        tone="neutral"
        {...(tokens > 0
          ? {
              ring: {
                value: total.completion_tokens,
                max: tokens,
                label: 'Completion share of tokens',
              },
            }
          : {})}
        sub="generated by the model"
        info={{ summary: 'Output tokens across every metered call; the ring is their share.' }}
      />
    </StatGrid>
  );
}
