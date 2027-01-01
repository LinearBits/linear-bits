import {
  GitCompareIcon,
  HistoryIcon,
  LayersIcon,
  ServerCogIcon,
  ToggleRightIcon,
  Undo2Icon,
} from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { btnCls, Pager } from '@admin/shell/forms/adminFormUi';
import { InfoButton } from '@admin/shell/InfoPopover';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime } from '@admin/lib/format';
import type { StagedChange } from './flagDrafts';
import { driftCount, type FlagDrift, type FlagRow } from './flagRows';
import { HISTORY_PAGE_SIZE, type useFlagsModel } from './useFlagsModel';
import { useDetailRows } from '@admin/shell/detail/useDetailRows';

type FlagsModel = ReturnType<typeof useFlagsModel>;

/** Current → staged, for the Staged panel and the publish confirm alike. */
export function StagedChangesTable({
  changes,
  caption,
  newLabel,
  notes,
}: {
  changes: readonly StagedChange[];
  caption: string;
  newLabel: string;
  /** Per key: where a staged revert came from ("Reverts #7 · also undoes #9"). */
  notes?: ReadonlyMap<string, string>;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-edge">
      <table className="w-full min-w-[20rem] border-collapse text-start text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-[color:color-mix(in_srgb,var(--surface-2)_70%,transparent)] text-[12px] uppercase tracking-wider text-ink3">
          <tr>
            <th scope="col" className="px-2 py-1.5 font-semibold">
              Flag
            </th>
            <th scope="col" className="px-2 py-1.5 font-semibold">
              Current
            </th>
            <th scope="col" className="px-2 py-1.5 font-semibold">
              {newLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {changes.map((change) => (
            <tr
              key={change.key}
              className="border-t border-[color:color-mix(in_srgb,var(--border)_60%,transparent)]"
            >
              <th scope="row" className="px-2 py-1.5 font-medium text-ink">
                {change.label}
                {notes?.get(change.key) ? (
                  <span className="block text-[12px] font-normal text-ink3">
                    {notes.get(change.key)}
                  </span>
                ) : null}
              </th>
              <td className="px-2 py-1.5 text-ink3">{change.from}</td>
              <td className="px-2 py-1.5 font-semibold text-ink">{change.to}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ConflictPanel({ model }: { model: FlagsModel }) {
  return (
    <div className="space-y-2">
      <div
        role="alert"
        className="rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] px-2.5 py-1.5 text-xs text-bad"
      >
        <p className="font-semibold">Someone else changed these flags.</p>
        <p>
          <strong>Nothing was published</strong> — the batch rolled back whole. Your staged changes
          are intact; decide what to do with each conflict.
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button tabIndex={0} type="button" className={btnCls} onClick={model.keepAllMine}>
          Keep all mine
        </button>
        <button tabIndex={0} type="button" className={btnCls} onClick={model.takeAllTheirs}>
          Take all theirs
        </button>
      </div>
      <ul className="space-y-1.5">
        {model.conflicts?.map((row) => (
          <li
            key={row.key}
            className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2.5 py-2"
          >
            <p className="text-xs font-semibold text-ink">{row.label}</p>
            <p className="text-[12px] text-ink3">
              Now {row.server.enabled ? 'on' : 'off'}
              {row.reason ? ` — “${row.reason}”` : ''}
              {row.updatedAt ? ` · ${formatDateTime(row.updatedAt)}` : ''}
            </p>
            {row.agreesWithDraft ? (
              <p className="text-[12px] text-good">
                They already made the change you staged — taking theirs is a no-op.
              </p>
            ) : null}
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => model.keepMine(row.key)}
                title="Re-base my change on the new version and publish again"
              >
                Keep mine
              </button>
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => model.takeTheirs(row.key)}
              >
                Take theirs
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FlagFleetPanel({
  model,
  rows,
  drift,
}: {
  model: FlagsModel;
  rows: readonly FlagRow[];
  drift: FlagDrift;
}) {
  const on = rows.filter((row) => row.server.effective).length;
  const overrides = rows.filter((row) => row.overridden).length;
  const drifted = driftCount(drift);
  const health = model.storeHealth;
  return (
    <div className="space-y-2 text-xs text-ink3">
      <StatGrid className="grid-cols-2 md:grid-cols-2 xl:grid-cols-2">
        <StatCard
          label="Effective on"
          value={`${on}/${rows.length}`}
          icon={ToggleRightIcon}
          tone="accent"
          {...(rows.length > 0 ? { ring: { value: on, max: rows.length } } : {})}
          info={{
            summary: 'Flags the API reports as effectively on, out of every flag this build knows.',
            note: 'Effective values come from the API, not this build — a flag can read on here and still be blocked by a dependency or a missing backend capability.',
          }}
        />
        <StatCard
          label="Stored overrides"
          value={overrides.toLocaleString()}
          icon={LayersIcon}
          tone={overrides > 0 ? 'info' : 'neutral'}
          sub={overrides > 0 ? 'differ from the shipped default' : 'every flag on its default'}
          info={{
            summary:
              'Flags with a stored value that replaces the shipped default. Reset removes the override.',
          }}
        />
        <StatCard
          label="Registry drift"
          value={drifted.toLocaleString()}
          icon={GitCompareIcon}
          tone="good"
          alarm={drifted > 0}
          sub={drifted > 0 ? 'console and API disagree' : 'console and API agree'}
          info={{
            summary:
              'Flags where this console and the API disagree: unknown to one side, different dependencies or different shipped defaults.',
            note: 'Both catalogs are generated from one contract. Run npm run build-feature-flags and redeploy whichever side is behind.',
          }}
        />
        <StatCard
          label="Storage"
          value={
            health === 'healthy' ? 'Available' : health.charAt(0).toUpperCase() + health.slice(1)
          }
          icon={ServerCogIcon}
          tone={health === 'healthy' ? 'good' : 'warn'}
          info={{
            summary:
              'Whether the override store answered. Degraded serves a stale snapshot; unavailable locks every switch.',
          }}
        />
      </StatGrid>
      {health === 'degraded' ? (
        <p className="text-warn">
          Serving a stale snapshot — the override store did not answer, so these overrides may be
          out of date.
        </p>
      ) : null}
      <p>
        ETag: <code className="text-ink2">{model.snapshot?.etag ?? '—'}</code>
      </p>
    </div>
  );
}

function RevertButton({ model, entryId }: { model: FlagsModel; entryId: number }) {
  const plan = model.revertPlan(entryId);
  // A failed snapshot read stays clickable: a disabled button gets no hover,
  // focus or click, so the read could never be retried.
  const disabled =
    plan.state === 'loading' ||
    (plan.state === 'unavailable' && !plan.retryable) ||
    !model.editable ||
    model.saving;
  const title =
    plan.state === 'loading'
      ? 'Reading what this change replaced…'
      : plan.state === 'unavailable'
        ? plan.retryable
          ? `${plan.reason} — click to try again`
          : plan.reason
        : !model.editable
          ? 'The flag store is unavailable, so nothing can be staged.'
          : plan.state === 'ready'
            ? `Stage ${plan.count} flag${plan.count === 1 ? '' : 's'} back to the values before change #${entryId}`
            : `Stage the flags back to the values before change #${entryId}`;
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      className={cn(btnCls, 'min-h-7 px-2 text-[12px]')}
      disabled={disabled}
      title={title}
      aria-label={`Revert change #${entryId}`}
      onPointerEnter={() => model.prepareRevert(entryId)}
      onFocus={() => model.prepareRevert(entryId)}
      onClick={() => void model.stageRevert(entryId)}
    >
      <Undo2Icon className="h-3 w-3" aria-hidden="true" />
      Revert
    </button>
  );
}

type HistoryEntry = FlagsModel['history'][number];

/** The change history; each entry opens in the details sidebar with Revert beside it. */
function HistoryTable({ model }: { model: FlagsModel }) {
  const detail = useDetailRows({
    rows: model.history,
    keyOf: (row: HistoryEntry) => String(row.id),
    build: (row: HistoryEntry) => ({
      icon: HistoryIcon,
      title: row.summary,
      subtitle: `Change #${row.id}`,
      body: (
        <AdminDetailSection
          title="Change"
          fields={[
            { label: 'Entry', value: <span className="font-mono">#{row.id}</span> },
            { label: 'Operator', value: row.actor_email ?? 'unknown actor' },
            { label: 'Time', value: formatDateTime(row.created_at) },
            {
              label: 'Summary',
              value: <span className="whitespace-pre-wrap">{row.summary}</span>,
              wide: true,
            },
          ]}
        >
          <p className="mt-2 text-[12px] text-ink3">
            Revert stages the values this change replaced, with a pre-filled reason; nothing goes
            live until the batch is published.
          </p>
        </AdminDetailSection>
      ),
      actions: <RevertButton model={model} entryId={row.id} />,
    }),
    refreshKey: model,
  });
  return (
    <div className="overflow-x-auto rounded-xl border border-edge">
      <table className="w-full min-w-[28rem] border-collapse text-start text-[12px]">
        <caption className="sr-only">Feature flag change history</caption>
        <thead className="bg-[color:color-mix(in_srgb,var(--surface-2)_70%,transparent)] text-[12px] uppercase tracking-wider text-ink3">
          <tr>
            <th scope="col" className="px-2.5 py-1.5 font-semibold">
              Change
            </th>
            <th scope="col" className="px-2.5 py-1.5 font-semibold">
              Operator
            </th>
            <th scope="col" className="px-2.5 py-1.5 font-semibold">
              Time
            </th>
            <th scope="col" aria-label="Revert" className="w-0 px-2.5 py-1.5" />
          </tr>
        </thead>
        <tbody>
          {model.history.map((row, index) => (
            <tr
              key={row.id}
              {...detail.rowProps(
                index,
                'border-t border-[color:color-mix(in_srgb,var(--border)_60%,transparent)]',
              )}
            >
              <th scope="row" className="px-2.5 py-1.5 font-medium text-ink2">
                {row.summary}
              </th>
              <td className="px-2.5 py-1.5 text-ink3">{row.actor_email ?? 'unknown actor'}</td>
              <td className="whitespace-nowrap px-2.5 py-1.5 text-ink3">
                {formatDateTime(row.created_at)}
              </td>
              <td className="px-2.5 py-1 text-right">
                <RevertButton model={model} entryId={row.id} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FlagHistoryPanel({ model }: { model: FlagsModel }) {
  return (
    <div className="space-y-2">
      {model.historyError ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-bad">
          <p className="min-w-0 flex-1 break-words">{model.historyError}</p>
          <button
            tabIndex={model.historyLoading ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={model.historyLoading}
            onClick={() => void model.loadHistory(model.historyRetryStart)}
          >
            Retry
          </button>
        </div>
      ) : null}
      {model.historyLoading ? (
        <p role="status" className="text-xs text-ink3">
          Loading change history…
        </p>
      ) : model.historyError && model.history.length === 0 ? null : model.history.length === 0 ? (
        <p className={consoleChrome.empty}>No flag changes recorded yet.</p>
      ) : (
        <HistoryTable model={model} />
      )}
      {model.historyTotal > HISTORY_PAGE_SIZE ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={consoleChrome.metaLabel}>
            {model.historyStart + 1}–
            {Math.min(model.historyStart + HISTORY_PAGE_SIZE, model.historyTotal)} of{' '}
            {model.historyTotal}
          </span>
          <Pager
            page={Math.floor(model.historyStart / HISTORY_PAGE_SIZE)}
            pageSize={HISTORY_PAGE_SIZE}
            total={model.historyTotal}
            disabled={model.historyLoading}
            previous="Previous"
            onPage={(page) => void model.loadHistory(page * HISTORY_PAGE_SIZE)}
          />
        </div>
      ) : null}
    </div>
  );
}

export function FlagDriftPanel({ drift }: { drift: FlagDrift }) {
  if (driftCount(drift) === 0) {
    return <p className={consoleChrome.empty}>This console and the API agree on every flag.</p>;
  }
  const bad =
    'rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] px-2.5 py-1.5 text-bad';
  const warn =
    'rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-warn';
  return (
    <div className="space-y-2 text-xs">
      {drift.clientOnly.length > 0 ? (
        <div className={bad}>
          <p className="font-semibold">Switch does nothing</p>
          <p className="text-[12px]">
            {drift.clientOnly.join(', ')} — gated in this build but unknown to the API, so the value
            never reaches a learner and cannot be stored.
          </p>
        </div>
      ) : null}
      {drift.serverOnly.length > 0 ? (
        <div className={warn}>
          <p className="font-semibold">Live but invisible here</p>
          <p className="text-[12px]">
            {drift.serverOnly.map((state) => state.key).join(', ')} — the API enforces these and
            this build has no entry for them.
          </p>
        </div>
      ) : null}
      {drift.dependencyMismatch.length > 0 ? (
        <div className={bad}>
          <p className="font-semibold">Dependencies disagree</p>
          <ul className="text-[12px]">
            {drift.dependencyMismatch.map((entry) => (
              <li key={entry.key}>
                {entry.key}: console needs [{entry.client.join(', ') || 'nothing'}], API resolves
                against [{entry.server.join(', ') || 'nothing'}]
              </li>
            ))}
          </ul>
          <p className="text-[12px]">
            Effective values shown here are resolved by the API, so this console can report a flag
            on while the learner&apos;s own resolution blocks the page.
          </p>
        </div>
      ) : null}
      {drift.defaultMismatch.length > 0 ? (
        <div className={warn}>
          <p className="font-semibold">Shipped defaults disagree</p>
          <ul className="text-[12px]">
            {drift.defaultMismatch.map((entry) => (
              <li key={entry.key}>
                {entry.key}: console {entry.client ? 'on' : 'off'}, API{' '}
                {entry.server ? 'on' : 'off'}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex items-center gap-1 text-[12px] text-ink3">
        <span>How to fix drift</span>
        <InfoButton
          label="How to fix registry drift"
          info={{
            title: 'How to fix registry drift',
            summary: (
              <>
                Both catalogs are generated from one contract. Run{' '}
                <code>npm run build-feature-flags</code> and redeploy whichever side is behind.
              </>
            ),
          }}
        />
      </div>
    </div>
  );
}
