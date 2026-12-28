/**
 * Duplicate handling on a report: the "merge into…" form on a report that is
 * not yet merged, the link back to the parent on one that is, and the list of
 * children on a parent.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { GitMergeIcon } from 'lucide-react';
import { listFeedbackDuplicates } from '@linearbits/shared/feedback/adminFeedbackApi';
import { feedbackStatusLabel, type AdminFeedbackRecord } from '@linearbits/shared/feedback/types';
import { countLabel } from '@/lib/utils/plural';
import { stampedTime } from '@admin/lib/format';
import { btnCls, ErrorRetry, inputCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';

export const MERGE_INPUT_ID = 'feedback-merge-into';

export function MergeForm({
  record,
  disabled,
  onMerge,
}: {
  record: AdminFeedbackRecord;
  disabled: boolean;
  /** Resolves to an error to show inline, or '' once merged. */
  onMerge: (into: string, notifyReporter: boolean) => Promise<string>;
}) {
  const [into, setInto] = useState('');
  const [notify, setNotify] = useState(!record.isInternal);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setInto('');
    setError('');
    setNotify(!record.isInternal);
  }, [record.id, record.isInternal]);

  const target = into.trim();
  const self = target.toLowerCase() === record.reference.toLowerCase() || target === record.id;
  const submit = async () => {
    if (!target || busy) return;
    if (self) {
      setError('A report cannot be merged into itself.');
      return;
    }
    setBusy(true);
    setError('');
    const message = await onMerge(target, notify && !record.isInternal);
    setBusy(false);
    if (message) setError(message);
    else setInto('');
  };

  return (
    <form
      className="space-y-1.5"
      aria-label="Merge as duplicate"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label htmlFor={MERGE_INPUT_ID} className="block text-[11px] font-semibold text-ink2">
        Merge into…
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={MERGE_INPUT_ID}
          type="text"
          className={cn(inputCls, 'min-w-0 flex-[1_1_10rem] font-mono uppercase')}
          value={into}
          disabled={disabled || busy}
          placeholder="FB-ABC234"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${MERGE_INPUT_ID}-error` : undefined}
          onChange={(e) => {
            setInto(e.target.value);
            setError('');
          }}
        />
        {record.isInternal ? null : (
          <label className="flex items-center gap-1.5 text-[11px] text-ink2">
            <input
              type="checkbox"
              checked={notify}
              disabled={disabled || busy}
              onChange={(e) => setNotify(e.target.checked)}
            />
            Email reporter
          </label>
        )}
        <button
          tabIndex={disabled || busy || !target ? -1 : 0}
          type="submit"
          className={btnCls}
          disabled={disabled || busy || !target}
        >
          <GitMergeIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {busy ? 'Merging…' : 'Merge'}
        </button>
      </div>
      {error ? (
        <p id={`${MERGE_INPUT_ID}-error`} role="alert" className="text-[11px] text-bad">
          {error}
        </p>
      ) : (
        <p className="text-[11px] text-ink3">
          Marks this report a duplicate of another. Its reporter can follow the original.
        </p>
      )}
    </form>
  );
}

export function DuplicatesList({
  record,
  onOpen,
}: {
  record: AdminFeedbackRecord;
  onOpen: (id: string) => void;
}) {
  const [rows, setRows] = useState<AdminFeedbackRecord[] | null>(null);
  const [error, setError] = useState('');
  const latest = useRef(0);
  const count = record.duplicateCount ?? 0;

  const load = useCallback((id: string) => {
    const request = ++latest.current;
    setError('');
    void listFeedbackDuplicates(id).then((res) => {
      if (request !== latest.current) return;
      if (res.ok) setRows(res.data.rows ?? []);
      else setError(res.error);
    });
  }, []);

  useEffect(() => {
    setRows(null);
    if (count > 0) load(record.id);
    return () => {
      latest.current += 1;
    };
  }, [count, load, record.id]);

  if (count === 0) return null;
  return (
    <section className="space-y-1" aria-label="Duplicates">
      <h3 className="text-[11px] font-semibold text-ink2">{countLabel(count, 'duplicate')}</h3>
      {error ? (
        <ErrorRetry message={error} onRetry={() => load(record.id)} />
      ) : !rows ? (
        <LoadingLine as="p">Loading duplicates…</LoadingLine>
      ) : (
        <ul className="space-y-1">
          {rows.map((row) => (
            <li key={row.id}>
              <button
                tabIndex={0}
                type="button"
                className="flex w-full min-w-0 items-center gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2 py-1 text-left text-xs transition hover:border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
                aria-label={`Open duplicate ${row.reference}`}
                onClick={() => onOpen(row.id)}
              >
                <span className="shrink-0 font-mono text-[10px] text-ink3">{row.reference}</span>
                <span className="min-w-0 flex-1 truncate text-ink2">
                  {row.subject || row.message}
                </span>
                <span className="shrink-0 text-[10px] text-ink3">
                  {feedbackStatusLabel(row.status)} · {stampedTime(row.createdAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
