import { useId, useState } from 'react';
import { ChevronDownIcon, HistoryIcon, Trash2Icon } from 'lucide-react';
import { TextInput } from '@linearbits/design/ui/formControls';
import {
  formatRunClock,
  formatRunDuration,
  outcomeLabel,
  outcomeTone,
  type RunHistoryEntry,
} from './lessonRunnerModel';

function runLabel(entry: RunHistoryEntry, hasExpectation: boolean) {
  const checked = entry.checked ?? (entry.expectedStdout !== undefined || hasExpectation);
  return outcomeLabel(entry.outcome, checked);
}

/** Collapsible "Recent runs" list; picking a row replays it in the output pane. */
export function RunHistoryList({
  history,
  replayId,
  hasExpectation,
  onReplay,
  onClear,
}: {
  history: readonly RunHistoryEntry[];
  replayId: string | undefined;
  hasExpectation: boolean;
  onReplay: (entry: RunHistoryEntry) => void;
  onClear: () => void;
}) {
  const historyId = useId();
  const [showHistory, setShowHistory] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [order, setOrder] = useState('recent');
  if (!history.length) return null;

  const needle = query.trim().toLowerCase();
  const visible = history.filter((entry) => {
    if (filter !== 'all' && outcomeTone(entry.outcome) !== filter) return false;
    if (!needle) return true;
    return [
      entry.code,
      entry.stdin,
      entry.stdout,
      entry.stderr,
      entry.error,
      runLabel(entry, hasExpectation),
    ].some((value) => value?.toLowerCase().includes(needle));
  });
  if (order === 'fastest') visible.sort((a, b) => a.timeMs - b.timeMs);
  if (order === 'slowest') visible.sort((a, b) => b.timeMs - a.timeMs);

  const reset = () => {
    setQuery('');
    setFilter('all');
    setOrder('recent');
  };
  return (
    <section className="lesson-runner__history" aria-label="Recent runs">
      <button
        tabIndex={0}
        type="button"
        className="lesson-runner__history-toggle"
        aria-expanded={showHistory}
        aria-controls={showHistory ? historyId : undefined}
        onClick={() => setShowHistory((open) => !open)}
      >
        <HistoryIcon aria-hidden />
        Recent runs
        <em>{history.length}</em>
        <ChevronDownIcon aria-hidden data-open={showHistory} />
      </button>
      {showHistory ? (
        <div id={historyId} className="lesson-runner__history-body">
          <div className="lesson-runner__history-controls">
            <TextInput
              type="search"
              placeholder="Search code, input or output"
              aria-label="Search recent runs"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <select
              aria-label="Run outcome"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              <option value="all">All outcomes</option>
              <option value="good">Completed</option>
              <option value="bad">Errors or mismatches</option>
              <option value="neutral">Stopped</option>
            </select>
            <select
              aria-label="Sort runs"
              value={order}
              onChange={(event) => setOrder(event.target.value)}
            >
              <option value="recent">Newest first</option>
              <option value="fastest">Fastest first</option>
              <option value="slowest">Slowest first</option>
            </select>
          </div>
          {visible.length === 0 && (
            <div role="status">
              No matching runs.{' '}
              <button tabIndex={0} type="button" className="lesson-runner__mini" onClick={reset}>
                Show all
              </button>
            </div>
          )}
          <ol>
            {visible.map((entry) => (
              <li key={entry.id}>
                <button
                  tabIndex={0}
                  type="button"
                  data-tone={outcomeTone(entry.outcome)}
                  aria-current={replayId === entry.id}
                  onClick={() => onReplay(entry)}
                >
                  <span className="lesson-runner__history-dot" aria-hidden />
                  <span className="lesson-runner__history-label">
                    {runLabel(entry, hasExpectation)}
                  </span>
                  <small>{formatRunDuration(entry.timeMs)}</small>
                  <small>{formatRunClock(entry.at)}</small>
                </button>
              </li>
            ))}
          </ol>
          <button
            tabIndex={0}
            type="button"
            className="lesson-runner__mini"
            onClick={() => {
              reset();
              onClear();
            }}
            title="Forget recent runs"
          >
            <Trash2Icon aria-hidden />
            Clear history
          </button>
        </div>
      ) : null}
    </section>
  );
}
