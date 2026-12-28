/**
 * The report's history: filing, every triage change, merges, replies and the
 * reporter's rating, oldest first, as the server's audit trail records them.
 *
 * Fetched only while the tab is showing, and again whenever the record's
 * `updatedAt` moves, so a patch made from the workflow tab is on the timeline
 * the next time the operator looks.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRightIcon } from 'lucide-react';
import { listFeedbackActivity } from '@linearbits/shared/feedback/adminFeedbackApi';
import { type AdminFeedbackRecord, type FeedbackActivity } from '@linearbits/shared/feedback/types';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { formatDateTime } from '@admin/lib/format';
import { ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';

const KIND_DOT: Record<string, string> = {
  created: 'bg-accent',
  update: 'bg-ink3',
  merge: 'bg-warn',
  reply: 'bg-good',
  rated: 'bg-good',
  delete: 'bg-bad',
};

function ChangeValue({ value }: { value: string }) {
  return value ? (
    <span className="break-words font-mono text-[10px] text-ink2">{value}</span>
  ) : (
    <span className="text-[10px] italic text-ink3">empty</span>
  );
}

export function ReportActivity({
  record,
  active,
}: {
  record: AdminFeedbackRecord;
  active: boolean;
}) {
  const [rows, setRows] = useState<FeedbackActivity[] | null>(null);
  const [error, setError] = useState('');
  const latest = useRef(0);

  const load = useCallback((id: string) => {
    const request = ++latest.current;
    setError('');
    void listFeedbackActivity(id).then((res) => {
      if (request !== latest.current) return;
      if (res.ok) setRows(res.data.rows ?? []);
      else setError(res.error);
    });
  }, []);

  useEffect(() => {
    setRows(null);
  }, [record.id]);

  useEffect(() => {
    if (active) load(record.id);
  }, [active, load, record.id, record.updatedAt]);

  useEffect(
    () => () => {
      latest.current += 1;
    },
    [],
  );

  if (error) {
    return <ErrorRetry message={error} onRetry={() => load(record.id)} />;
  }
  if (!rows) return <LoadingLine as="p">Loading activity…</LoadingLine>;
  if (rows.length === 0) return <p className="text-xs text-ink3">No activity recorded yet.</p>;

  return (
    <ol className="relative space-y-2 border-s border-edge ps-4" aria-label="Report activity">
      {rows.map((entry, i) => (
        <li key={`${entry.at}-${i}`} className="relative">
          <span
            className={cn(
              'absolute -start-[1.3rem] top-1.5 h-2 w-2 rounded-full ring-2 ring-panel',
              KIND_DOT[entry.kind] ?? 'bg-ink3',
            )}
            aria-hidden="true"
          />
          <p className="text-xs text-ink2">
            <span className="font-semibold text-ink">{entry.actor || 'System'}</span>{' '}
            {entry.summary}
          </p>
          <p className="text-[10px] text-ink3">
            <time dateTime={entry.at} title={formatDateTime(entry.at)}>
              {relativeTime(entry.at)}
            </time>
          </p>
          {entry.changes && entry.changes.length > 0 ? (
            <ul className="mt-1 space-y-0.5">
              {entry.changes.map((change) => (
                <li
                  key={change.field}
                  className="flex flex-wrap items-center gap-1 text-[10px] text-ink3"
                >
                  <span className="font-semibold uppercase tracking-wider">{change.field}</span>
                  <ChangeValue value={change.from} />
                  <ArrowRightIcon className="h-3 w-3" aria-label="to" />
                  <ChangeValue value={change.to} />
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
