import { CheckIcon, HistoryIcon, Trash2Icon, TriangleAlertIcon, XIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { historyVerdictLabel, type RunHistoryEntry } from '@/store/persistence/runHistory';
import { shortAge } from '@/lib/utils/shortAge';
import { ToolbarPopover } from '@/components/shared/ToolbarPopover';
import { countLabel } from '@/lib/utils/plural';

function statusIcon(status: RunHistoryEntry['status']) {
  if (status === 'passed') return <CheckIcon aria-hidden />;
  if (status === 'failed') return <XIcon aria-hidden />;
  if (status === 'error') return <TriangleAlertIcon aria-hidden />;
  return <HistoryIcon aria-hidden />;
}

/**
 * The timing here is round-trip wall time, the only figure this client measures.
 * It is still comparable across attempts on the same connection, which is what
 * the sparkline is for — it is not execution time and must not be labelled as such.
 */
const ROUND_TRIP_TITLE =
  'Measured end to end, from issuing the run to reading the response — includes compiling and the network, not just your algorithm.';

/** Recent runs with a timing sparkline — spot regressions across attempts at a glance. */
export function RunHistoryPopover({
  entries,
  shapeOnlyCases = false,
  onClear,
}: {
  entries: RunHistoryEntry[];
  shapeOnlyCases?: boolean;
  onClear: () => void;
}) {
  // Oldest → newest so the sparkline reads left-to-right in time.
  const timeline = [...entries].reverse();
  const maxMs = Math.max(1, ...timeline.map((entry) => entry.ms));

  return (
    <ToolbarPopover
      icon={<HistoryIcon aria-hidden />}
      label="Run history"
      shortLabel="History"
      title="Run history · last runs and timings"
      badge={entries.length}
      wide
    >
      <div className="tal-run__hist">
        <div className="tal-run__hist-head">
          <span title={ROUND_TRIP_TITLE}>
            Last {countLabel(entries.length, 'run')} · end-to-end ms
          </span>
          {entries.length > 0 ? (
            <>
              <svg
                className="tal-run__hist-spark"
                viewBox={`0 0 ${timeline.length * 5} 18`}
                role="img"
                aria-label="Run round-trip duration sparkline"
                preserveAspectRatio="none"
              >
                {timeline.map((entry, index) => {
                  const height = Math.max(2, Math.round((entry.ms / maxMs) * 16));
                  return (
                    <rect
                      key={`${entry.at}-${entry.status}-${entry.caseLabel}`}
                      x={index * 5}
                      y={18 - height}
                      width={3.4}
                      height={height}
                      rx={1}
                      data-status={entry.status}
                    />
                  );
                })}
              </svg>
              <Tooltip label="Clear run history" side="bottom">
                <button
                  tabIndex={0}
                  type="button"
                  className="tal-run__hist-clear"
                  aria-label="Clear run history"
                  onClick={onClear}
                >
                  <Trash2Icon aria-hidden />
                </button>
              </Tooltip>
            </>
          ) : null}
        </div>
        {entries.length === 0 ? (
          <p className="tal-run__hist-empty">Runs will be recorded here.</p>
        ) : (
          <ol className="tal-run__hist-list">
            {entries.map((entry, index) => {
              const ungraded =
                shapeOnlyCases && (entry.status === 'passed' || entry.status === 'ran');
              const status = ungraded ? 'ran' : entry.status;
              const verdictLabel = ungraded ? 'Ungraded' : historyVerdictLabel(entry);
              return (
                <li key={`${entry.at}-${index}`} data-status={status}>
                  <span className={cn('tal-run__hist-icon', `tal-run__hist-icon--${status}`)}>
                    {statusIcon(status)}
                  </span>
                  <span className="tal-run__hist-case">
                    {entry.caseLabel}
                    {entry.suite ? ` · ${entry.suite.passed}/${entry.suite.total}` : ''}
                  </span>
                  {entry.preview ? (
                    <code>
                      {shapeOnlyCases && entry.suite
                        ? `${entry.suite.passed}/${entry.suite.total} returned`
                        : entry.preview}
                    </code>
                  ) : null}
                  {entry.codeStripped ? (
                    <span
                      className="tal-run__hist-stripped"
                      title="Source omitted to keep history small"
                    >
                      source omitted
                    </span>
                  ) : null}
                  <span className="tal-run__hist-meta">
                    {verdictLabel ? `${verdictLabel} · ` : ''}
                    {Math.round(entry.ms)}ms · {shortAge(entry.at)}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </ToolbarPopover>
  );
}
