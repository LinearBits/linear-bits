import { useId, type ReactNode } from 'react';
import { BracesIcon, CheckIcon, CopyIcon, RotateCcwIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { nodeText } from '@linearbits/design/ui/typography';
import {
  RunCaseList,
  RunCaseTrio,
  RunConsoleState,
  type RunCaseRowModel,
  type RunConsoleStateKind,
  type RunTrioActual,
  type RunTrioOutcome,
} from '@/surfaces/learning/panels/problem/run-studio/RunCaseConsole';
import { OutputDiffView } from '@/surfaces/learning/learn/studio/components/runner/RunnerOutput';
import {
  DebugTimeline,
  type DebugTrace,
} from '@/surfaces/learning/learn/studio/components/runner/RunnerDebugTimeline';
import { RunHistoryList } from '@/surfaces/learning/learn/studio/components/runner/RunnerHistory';
import {
  formatRunClock,
  formatRunDuration,
  type RunHistoryEntry,
} from '@/surfaces/learning/learn/studio/components/runner/lessonRunnerModel';
import type { ScratchConsoleCase } from './scratchConsoleModel';

export interface ScratchConsoleView {
  state: { kind: RunConsoleStateKind; title: string; detail?: ReactNode };
  actual: RunTrioActual | null;
  /** Shown under the trio when a compared run printed something else. */
  diff: { actual: string; expected: string } | null;
  timeMs: number | null;
  stale: boolean;
}

/**
 * The bottom of a code scratch: the same instrument as the Run page console —
 * case rows, the selected case as input · expected · output, one quiet state
 * line — fed by the lesson run session instead of the judge.
 */
export function ScratchRunConsole({
  rows,
  selected,
  onSelect,
  harnessed,
  stdinText,
  onStdinChange,
  onStdinBlur,
  view,
  notices,
  debug,
  debugIndex,
  onDebugIndex,
  onExitDebug,
  history,
  replay,
  hasExpectation,
  onReplay,
  onLoadReplay,
  onClearHistory,
  canClear,
  onClear,
  copied,
  onCopy,
}: {
  rows: readonly RunCaseRowModel[];
  selected: ScratchConsoleCase;
  onSelect: (id: string) => void;
  /** The draft is a solution helper: the input is JSON arguments, not stdin. */
  harnessed: boolean;
  stdinText: string;
  onStdinChange: (next: string) => void;
  onStdinBlur: () => void;
  view: ScratchConsoleView;
  /** Lock, wallet, and preparation notices, above everything else. */
  notices: ReactNode;
  debug: DebugTrace | null;
  debugIndex: number;
  onDebugIndex: (next: number) => void;
  onExitDebug: () => void;
  history: readonly RunHistoryEntry[];
  replay: RunHistoryEntry | null;
  hasExpectation: boolean;
  onReplay: (entry: RunHistoryEntry | null) => void;
  onLoadReplay: (entry: RunHistoryEntry) => void;
  onClearHistory: () => void;
  canClear: boolean;
  onClear: () => void;
  copied: boolean;
  onCopy: () => void;
}) {
  const inputId = useId();
  const custom = selected.source === 'custom';
  const inputLabel = selected.args || harnessed ? 'Input (JSON arguments)' : 'Input (stdin)';
  const outcome: RunTrioOutcome | null = selected.outcome
    ? { kind: 'value', label: selected.outcome.label, text: selected.outcome.text }
    : selected.outcomeNote
      ? { kind: 'none', text: selected.outcomeNote }
      : custom
        ? null
        : { kind: 'none', text: 'No expected output for this example — read the output yourself.' };

  return (
    <section className="tal-run__io scratch-run__console" aria-label="Scratch runner" data-open>
      <div className="tal-run__io-main">
        <div className="tal-run__io-head">
          <RunCaseList
            cases={rows}
            selectedId={selected.id}
            onSelect={onSelect}
            ariaLabel="Scratch cases"
          />
          <div className="tal-run__io-actions">
            <button
              tabIndex={!canClear ? -1 : 0}
              type="button"
              aria-label="Copy run output"
              onClick={onCopy}
              disabled={!canClear}
            >
              {copied ? (
                <CheckIcon className="h-3 w-3 text-good" />
              ) : (
                <CopyIcon className="h-3 w-3" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              tabIndex={!canClear ? -1 : 0}
              type="button"
              aria-label="Clear run output"
              onClick={onClear}
              disabled={!canClear}
            >
              <RotateCcwIcon className="h-3 w-3" />
              Clear
            </button>
          </div>
        </div>

        <div className="scratch-run__body ws-scroll">
          {notices}
          {/* Only the state line is live: the learner's own input sits below it. */}
          <div role="status" aria-live="polite">
            <RunConsoleState
              kind={view.state.kind}
              title={view.state.title}
              detail={
                view.state.detail ??
                (view.timeMs !== null ? formatRunDuration(view.timeMs) : undefined)
              }
            />
          </div>
          {view.stale ? (
            <p className={cn('tal-run__practice-note', nodeText['2xs'])}>
              Code, language, or input changed since this run — run again to see the new output.
            </p>
          ) : null}
          {replay ? (
            <p className={cn('tal-run__practice-note', nodeText['2xs'])}>
              Viewing the run from {formatRunClock(replay.at)}.{' '}
              <button
                tabIndex={0}
                type="button"
                className="underline"
                onClick={() => onLoadReplay(replay)}
              >
                Load that code
              </button>{' '}
              ·{' '}
              <button
                tabIndex={0}
                type="button"
                className="underline"
                onClick={() => onReplay(null)}
              >
                Back to latest
              </button>
            </p>
          ) : null}

          {debug ? (
            <DebugTimeline
              trace={debug}
              index={debugIndex}
              onIndex={onDebugIndex}
              onExit={onExitDebug}
            />
          ) : (
            <RunCaseTrio
              caseLabel={selected.label}
              input={
                custom
                  ? null
                  : { label: inputLabel, text: selected.stdin.trim() ? selected.stdin : 'Empty' }
              }
              outcome={outcome}
              actual={view.actual}
              diff={
                view.diff ? (
                  <OutputDiffView actual={view.diff.actual} expected={view.diff.expected} />
                ) : null
              }
            />
          )}

          {custom ? (
            <div className="scratch-run__stdin">
              <label htmlFor={inputId} className="tal-run__result-label">
                <BracesIcon className="h-3 w-3" aria-hidden />
                {inputLabel}
                <small>Your own input — not an official case</small>
              </label>
              <textarea
                id={inputId}
                value={stdinText}
                spellCheck={false}
                rows={3}
                placeholder={
                  harnessed
                    ? 'Example: {"nums":[2,7,11,15],"target":9}'
                    : "Lines typed here are piped to your program's stdin."
                }
                onChange={(event) => onStdinChange(event.target.value)}
                onBlur={onStdinBlur}
              />
            </div>
          ) : null}

          <RunHistoryList
            history={history}
            replayId={replay?.id}
            hasExpectation={hasExpectation}
            onReplay={onReplay}
            onClear={onClearHistory}
          />
        </div>
      </div>
    </section>
  );
}
