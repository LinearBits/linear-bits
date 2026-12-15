import { useId, useState } from 'react';
import { ChevronDown, History, Trash2 } from 'lucide-react';
import {
  formatRunClock,
  formatRunDuration,
  outcomeLabel,
  outcomeTone,
  type RunHistoryEntry,
} from './lessonRunnerModel';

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
  if (!history.length) return null;
  return (
    <section className="lesson-runner__history" aria-label="Recent runs">
      <button
        type="button"
        className="lesson-runner__history-toggle"
        aria-expanded={showHistory}
        aria-controls={historyId}
        onClick={() => setShowHistory((open) => !open)}
      >
        <History aria-hidden />
        Recent runs
        <em>{history.length}</em>
        <ChevronDown aria-hidden data-open={showHistory} />
      </button>
      {showHistory ? (
        <div id={historyId} className="lesson-runner__history-body">
          <ol>
            {history.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  data-tone={outcomeTone(entry.outcome)}
                  aria-current={replayId === entry.id}
                  onClick={() => onReplay(entry)}
                >
                  <span className="lesson-runner__history-dot" aria-hidden />
                  <span className="lesson-runner__history-label">
                    {outcomeLabel(
                      entry.outcome,
                      // The run's own expectation, not the case selected now;
                      // entries recorded before the field fall back to it.
                      typeof entry.checked === 'boolean'
                        ? entry.checked
                        : entry.expectedStdout !== undefined || hasExpectation,
                    )}
                  </span>
                  <small>{formatRunDuration(entry.timeMs)}</small>
                  <small>{formatRunClock(entry.at)}</small>
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            className="lesson-runner__mini"
            onClick={onClear}
            title="Forget recent runs"
          >
            <Trash2 aria-hidden />
            Clear history
          </button>
        </div>
      ) : null}
    </section>
  );
}
