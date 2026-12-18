import { useEffect, useState } from 'react';
import { Copy, ScrollText } from 'lucide-react';
import { EmptyState } from '@linearbits/design/ui/EmptyState';
import { CodeBlock } from '@linearbits/design/ui/CodeBlock';
import { copyText } from '@linearbits/shared/browser/clipboard';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { cn } from '@admin/lib/cn';
import { formatDateTime, READABLE_DATE_TIME } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { Sheet } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { fetchAuditEntry, type AuditEntry, type AuditListRow } from './auditApi';
import {
  AUDIT_TONE_CLASS,
  auditActionTone,
  diffAuditSnapshots,
  formatAuditValue,
  type AuditDiffStatus,
} from './auditPresentation';

function MetaRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) {
  const { toast } = useToast();
  const text = value?.trim() ?? '';
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-2 border-b border-[color:color-mix(in_srgb,var(--border)_50%,transparent)] py-1 last:border-0">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink3">{label}</dt>
      <dd
        className={cn(
          'min-w-0 break-all text-xs text-ink',
          mono && 'font-mono text-[11px]',
          !text && 'text-ink3',
        )}
      >
        {text || '—'}
      </dd>
      {text ? (
        <button
          type="button"
          aria-label={`Copy ${label.toLowerCase()}`}
          title={`Copy ${label.toLowerCase()}`}
          className="grid size-6 place-items-center rounded-md text-ink3 transition hover:bg-panel2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
          onClick={() => {
            void copyText(text).then((ok) =>
              toast(ok ? `${label} copied` : 'Clipboard unavailable', ok ? 'good' : 'bad'),
            );
          }}
        >
          <Copy className="h-3 w-3" aria-hidden="true" />
        </button>
      ) : (
        <span className="size-6" />
      )}
    </div>
  );
}

const STATUS_CLASS: Record<AuditDiffStatus, string> = {
  added: 'bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)]',
  removed: 'bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)]',
  changed: 'bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)]',
  same: '',
};

const STATUS_LABEL: Record<AuditDiffStatus, string> = {
  added: 'added',
  removed: 'removed',
  changed: 'changed',
  same: '',
};

function Pre({ label, value }: { label: string; value: unknown }) {
  const text = value === null || value === undefined ? '—' : JSON.stringify(value, null, 2);
  return (
    <div className="min-w-0 space-y-1">
      <p className={consoleChrome.metaLabel}>{label}</p>
      <CodeBlock
        code={text}
        language="json"
        hideCopy={value === null || value === undefined}
        preClassName="max-h-72 overflow-auto p-2 text-[11px] leading-relaxed"
      />
    </div>
  );
}

/** Before/after of one audit entry: a key table for objects, raw blocks otherwise. */
export function AuditDiffView({ before, after }: { before: unknown; after: unknown }) {
  const [changedOnly, setChangedOnly] = useState(true);
  const diff = diffAuditSnapshots(before, after);
  if (diff.kind === 'none') {
    return (
      <EmptyState
        layout="inline"
        icon={<ScrollText aria-hidden="true" />}
        title="No before/after snapshot was stored for this entry."
      />
    );
  }
  if (diff.kind === 'raw') {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        <Pre label="Before" value={before} />
        <Pre label="After" value={after} />
      </div>
    );
  }
  const changed = diff.rows.filter((row) => row.status !== 'same').length;
  const rows = changedOnly ? diff.rows.filter((row) => row.status !== 'same') : diff.rows;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-ink3">
          {changed} of {diff.rows.length} {diff.rows.length === 1 ? 'key' : 'keys'} changed
        </p>
        <label className="flex items-center gap-1.5 text-[11px] text-ink2">
          <input
            type="checkbox"
            checked={changedOnly}
            onChange={(event) => setChangedOnly(event.target.checked)}
            className="size-3.5 accent-[var(--accent)]"
          />
          Changed only
        </label>
      </div>
      {rows.length === 0 ? (
        <div className={consoleChrome.empty}>No key changed.</div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-edge">
          <table className="w-full border-collapse text-left text-[11px]">
            <caption className="sr-only">Before and after by key</caption>
            <thead className="bg-[color:color-mix(in_srgb,var(--surface-2)_60%,transparent)] text-[10px] uppercase tracking-[0.08em] text-ink3">
              <tr>
                <th scope="col" className="px-2 py-1 font-semibold">
                  Key
                </th>
                <th scope="col" className="px-2 py-1 font-semibold">
                  Before
                </th>
                <th scope="col" className="px-2 py-1 font-semibold">
                  After
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.key}
                  data-diff-status={row.status}
                  className={cn(
                    'border-t border-[color:color-mix(in_srgb,var(--border)_50%,transparent)] align-top',
                    STATUS_CLASS[row.status],
                  )}
                >
                  <th scope="row" className="px-2 py-1 font-mono font-semibold text-ink">
                    {row.key}
                    {row.status !== 'same' ? (
                      <span className="ms-1 font-sans text-[10px] font-normal text-ink3">
                        {STATUS_LABEL[row.status]}
                      </span>
                    ) : null}
                  </th>
                  <td
                    className={cn(
                      'max-w-[12rem] break-all px-2 py-1 font-mono text-ink2',
                      row.status === 'changed' &&
                        'line-through decoration-[color:color-mix(in_srgb,var(--bad)_50%,transparent)]',
                    )}
                  >
                    {formatAuditValue(row.before)}
                  </td>
                  <td className="max-w-[12rem] break-all px-2 py-1 font-mono text-ink">
                    {formatAuditValue(row.after)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

type EntryState =
  | { status: 'loading' }
  | { status: 'ready'; entry: AuditEntry }
  | { status: 'error'; error: string };

/** Full audit entry, loaded by id so a shared `?open=` link works without the list. */
export function AuditEntrySheet({
  id,
  preview,
  onClose,
}: {
  id: string | null;
  /** The list row, shown while the full entry loads. */
  preview: AuditListRow | null;
  onClose: () => void;
}) {
  const [attempt, setAttempt] = useState(0);
  // The loaded result carries the request it answers: a result for another id
  // (or an earlier attempt) reads as loading on the very first render, instead
  // of flashing the previous entry until an effect resets it.
  const requestKey = `${id ?? ''}#${attempt}`;
  const [loaded, setLoaded] = useState<{ key: string; state: EntryState } | null>(null);
  const state: EntryState =
    loaded && loaded.key === requestKey ? loaded.state : { status: 'loading' };

  useEffect(() => {
    if (!id) return;
    let live = true;
    void fetchAuditEntry(id).then((res) => {
      if (!live) return;
      setLoaded({
        key: requestKey,
        state: res.ok
          ? { status: 'ready', entry: res.data }
          : { status: 'error', error: res.error },
      });
    });
    return () => {
      live = false;
    };
  }, [id, requestKey]);

  if (!id) return null;
  const row: AuditListRow | null = state.status === 'ready' ? state.entry : preview;
  const entry = state.status === 'ready' ? state.entry : null;
  return (
    <Sheet
      open
      onClose={onClose}
      icon={ScrollText}
      title={row ? `${row.action} · ${row.resource}` : `Audit entry #${id}`}
      description={row?.summary ?? `Entry #${id}`}
      width="w-[min(96vw,40rem)]"
    >
      <div className="space-y-3">
        {row ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(consoleChrome.badge, AUDIT_TONE_CLASS[auditActionTone(row.action)])}
            >
              {row.action}
            </span>
            <span className={consoleChrome.badge}>{row.resource}</span>
            <span className="text-[11px] text-ink3">#{row.id}</span>
          </div>
        ) : null}
        <dl>
          <MetaRow
            label="Time"
            value={
              row
                ? `${formatDateTime(row.created_at, READABLE_DATE_TIME)} (${relativeTime(row.created_at)})`
                : null
            }
          />
          <MetaRow label="Actor" value={row?.actor_email} />
          <MetaRow label="Role" value={row?.actor_role} />
          <MetaRow label="Action" value={row?.action} />
          <MetaRow label="Resource" value={row?.resource} />
          <MetaRow label="Record" value={row?.record_id} mono />
          <MetaRow label="IP" value={row?.ip} mono />
          <MetaRow label="Request id" value={row?.request_id} mono />
          <MetaRow label="User agent" value={entry?.user_agent} />
        </dl>
        <section className="space-y-1.5">
          <h3 className={consoleChrome.metaLabel}>Before / after</h3>
          {state.status === 'loading' ? (
            <LoadingLine>Loading entry…</LoadingLine>
          ) : state.status === 'error' ? (
            <ErrorRetry
              message={state.error}
              onRetry={() => setAttempt((n) => n + 1)}
              layout="banner"
            />
          ) : (
            <AuditDiffView before={state.entry.before} after={state.entry.after} />
          )}
        </section>
      </div>
    </Sheet>
  );
}
