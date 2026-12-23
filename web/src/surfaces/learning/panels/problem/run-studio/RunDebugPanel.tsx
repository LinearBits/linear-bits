import { memo, useEffect, useMemo, useRef } from 'react';
import {
  BugIcon,
  ChevronFirstIcon,
  ChevronLastIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleIcon,
  FilterIcon,
  Loader2Icon,
  PauseIcon,
  PlayIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { cn } from '@/lib/utils/cn';
import { Tooltip } from '@linearbits/design/components';
import { nodeText } from '@linearbits/design/ui/typography';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import type { DebugSessionState, DebugSpeed } from './useDebugSession';
import type { RunTestCase } from './runStudioShared';
import { CUSTOM_CASE_ID } from './runStudioShared';

const SPEEDS: DebugSpeed[] = [0.5, 1, 2, 4];

function formatValue(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value);
  try {
    const json = JSON.stringify(value);
    if (json === undefined) return String(value);
    return json.length > 120 ? `${json.slice(0, 120)}…` : json;
  } catch {
    return String(value);
  }
}

/** One timeline row; memoized so an autoplay tick re-renders only the rows whose `active` flips. */
const DebugStepRow = memo(function DebugStepRow({
  stepIndex,
  line,
  code,
  active,
  filtered,
  onSelect,
  onFilter,
}: {
  stepIndex: number;
  line: number;
  code: string;
  active: boolean;
  filtered: boolean;
  onSelect: (index: number) => void;
  onFilter: (line: number | null) => void;
}) {
  const filterLabel = filtered ? 'Show every step again' : `Only show visits to line ${line}`;
  return (
    <li>
      <button
        tabIndex={0}
        type="button"
        className="tal-run__debug-step"
        data-active={active}
        onClick={() => onSelect(stepIndex)}
      >
        <span className="tal-run__debug-step-n">{stepIndex + 1}</span>
        <code>{code}</code>
      </button>
      <Tooltip label={filterLabel}>
        <button
          tabIndex={0}
          type="button"
          className="tal-run__debug-step-line"
          aria-pressed={filtered}
          aria-label={filterLabel}
          onClick={() => onFilter(filtered ? null : line)}
        >
          L{line}
        </button>
      </Tooltip>
    </li>
  );
});

/**
 * Step-through debugger drawer: transport controls + scrubber on top, the recorded step
 * timeline on the left, and a variable inspector (change-highlighted) on the right.
 */
export const RunDebugPanel = memo(function RunDebugPanel({
  session,
  draftLines,
  testCases,
  caseId,
  onSelectCase,
  onExit,
  recordLocked = false,
  embedded,
}: {
  session: DebugSessionState;
  draftLines: string[];
  testCases: RunTestCase[];
  caseId: string;
  onSelectCase: (id: string) => void;
  onExit: () => void;
  /**
   * Recording is plan-held (resolved): Record trace keeps its glyph, wears the
   * small Pro lock and stays clickable — `session.record` opens the prompt.
   */
  recordLocked?: boolean;
  /** Rendered as a console tab rather than as its own workspace column. */
  embedded?: boolean;
}) {
  const {
    status,
    error,
    steps,
    truncated,
    cleanStdout,
    programStderr,
    index,
    setIndex,
    currentStep,
    playing,
    setPlaying,
    speed,
    setSpeed,
    lineFilter,
    setLineFilter,
    visibleIndices,
    stepBy,
    jumpToEdge,
    record,
    cancel,
  } = session;

  const listRef = useRef<HTMLOListElement>(null);
  const previousStep = index > 0 ? steps[index - 1] : null;

  const changedKeys = useMemo(() => {
    if (!currentStep) return new Set<string>();
    const changed = new Set<string>();
    for (const [key, value] of Object.entries(currentStep.vars)) {
      const before = previousStep?.vars[key];
      if (previousStep == null || JSON.stringify(before) !== JSON.stringify(value)) {
        changed.add(key);
      }
    }
    return changed;
  }, [currentStep, previousStep]);

  // Keep the active step row in view while scrubbing or autoplaying.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const active = listRef.current?.querySelector('[data-active="true"]');
      active?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [index]);

  const positionInVisible = visibleIndices.indexOf(index);
  const stepPosition = positionInVisible >= 0 ? positionInVisible + 1 : 0;

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (status !== 'ready') return;
    // Never hijack keys a focused form control needs (selects/sliders use arrows,
    // buttons activate on Space).
    const target = event.target as Element;
    if (target.closest('input, select, textarea')) return;
    if (event.key === ' ' && target.closest('button')) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepBy(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepBy(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      jumpToEdge('first');
    } else if (event.key === 'End') {
      event.preventDefault();
      jumpToEdge('last');
    } else if (event.key === ' ') {
      event.preventDefault();
      setPlaying(!playing);
    }
  };

  return (
    <section
      className={cn('tal-run__debug', embedded && 'tal-run__debug--embedded')}
      aria-label="Debug trace"
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <div className="tal-run__debug-head">
        {!embedded ? (
          <>
            <span className={cn('tal-run__debug-title', nodeText['2xs'])}>
              <BugIcon className="h-3.5 w-3.5" aria-hidden />
              Debug
            </span>
            <label className="tal-run__debug-case">
              <span className="sr-only">Debug input testcase</span>
              <select
                value={caseId}
                onChange={(event) => onSelectCase(event.target.value)}
                aria-label="Debug input testcase"
              >
                {testCases.map((testCase) => (
                  <option key={testCase.id} value={testCase.id}>
                    {testCase.label} · {testCase.detail}
                  </option>
                ))}
                <option value={CUSTOM_CASE_ID}>Custom input</option>
              </select>
            </label>
          </>
        ) : null}
        <span
          className={cn(
            'tal-run__debug-status',
            nodeText['2xs'],
            status === 'error' && 'tal-run__debug-status--bad',
            status === 'stale' && 'tal-run__debug-status--stale',
          )}
          role="status"
        >
          {status === 'recording' ? (
            <>
              <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden /> Recording…
            </>
          ) : status === 'ready' ? (
            `${countLabel(steps.length, 'step')}${truncated ? ' · capped' : ''}`
          ) : status === 'stale' ? (
            'Code changed — record again'
          ) : status === 'error' ? (
            'Trace failed'
          ) : (
            'Not recorded yet'
          )}
        </span>
        {/* No Tooltip wrappers here or in the transport below: the
            `.tal-run__debug-head-actions > button` / `.tal-run__debug-buttons > button`
            rules require the buttons as direct children. */}
        <div className="tal-run__debug-head-actions">
          {/* While recording, the same slot offers a way out: a slow runner used to
              leave a permanently disabled button and no path back. */}
          {status === 'recording' ? (
            <button
              tabIndex={0}
              type="button"
              className="tal-run__debug-record"
              aria-label="Stop waiting for this recording"
              onClick={cancel}
            >
              <XIcon className="h-3 w-3" aria-hidden />
              Cancel
            </button>
          ) : (
            <button
              tabIndex={0}
              type="button"
              className="tal-run__debug-record"
              aria-label={`Run the selected case and record every step${
                recordLocked ? PRO_LOCK_SR_SUFFIX : ''
              }`}
              onClick={record}
            >
              <ProLockGlyph locked={recordLocked}>
                <CircleIcon className="h-3 w-3 fill-current" aria-hidden />
              </ProLockGlyph>
              {status === 'ready' || status === 'stale' ? 'Re-record' : 'Record trace'}
            </button>
          )}
          <button tabIndex={0} type="button" aria-label="Exit debug mode" onClick={onExit}>
            <XIcon className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </div>

      {status === 'ready' || status === 'stale' ? (
        <div className="tal-run__debug-transport" aria-label="Step controls">
          <div className="tal-run__debug-buttons">
            <button
              tabIndex={0}
              type="button"
              aria-label="First step (Home)"
              disabled={visibleIndices.length === 0}
              onClick={() => jumpToEdge('first')}
            >
              <ChevronFirstIcon aria-hidden />
            </button>
            <button
              tabIndex={0}
              type="button"
              aria-label="Previous step (←)"
              disabled={visibleIndices.length === 0}
              onClick={() => stepBy(-1)}
            >
              <ChevronLeftIcon aria-hidden />
            </button>
            <button
              tabIndex={0}
              type="button"
              className="tal-run__debug-play"
              aria-label={playing ? 'Pause (Space)' : 'Autoplay steps (Space)'}
              disabled={visibleIndices.length === 0}
              onClick={() => setPlaying(!playing)}
            >
              {playing ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
            </button>
            <button
              tabIndex={0}
              type="button"
              aria-label="Next step (→)"
              disabled={visibleIndices.length === 0}
              onClick={() => stepBy(1)}
            >
              <ChevronRightIcon aria-hidden />
            </button>
            <button
              tabIndex={0}
              type="button"
              aria-label="Last step (End)"
              disabled={visibleIndices.length === 0}
              onClick={() => jumpToEdge('last')}
            >
              <ChevronLastIcon aria-hidden />
            </button>
          </div>
          <input
            type="range"
            className="tal-run__debug-slider"
            min={0}
            max={Math.max(0, visibleIndices.length - 1)}
            value={Math.max(0, positionInVisible)}
            aria-label="Step scrubber"
            aria-valuetext={`step ${stepPosition || 1} of ${visibleIndices.length}`}
            onChange={(event) => {
              const target = visibleIndices[Number(event.target.value)];
              if (target !== undefined) setIndex(target);
            }}
          />
          <output className={cn('tal-run__debug-counter', nodeText['2xs'])}>
            {/* A trace that recorded nothing is "ready" with zero steps, and the
                position counter then read "1/0" — a step that does not exist. */}
            {lineFilter != null
              ? `${Math.min(stepPosition, visibleIndices.length)}/${visibleIndices.length} · L${lineFilter}`
              : `${Math.min(index + 1, steps.length)}/${steps.length}`}
          </output>
          <label className="tal-run__debug-speed">
            <span className="sr-only">Autoplay speed</span>
            <select
              value={speed}
              onChange={(event) => setSpeed(Number(event.target.value) as DebugSpeed)}
              aria-label="Autoplay speed"
            >
              {SPEEDS.map((option) => (
                <option key={option} value={option}>
                  {option}×
                </option>
              ))}
            </select>
          </label>
          {lineFilter != null ? (
            <Tooltip label="Show every step again">
              <button
                tabIndex={0}
                type="button"
                className="tal-run__debug-filter"
                aria-label={`Clear line ${lineFilter} filter — show every step again`}
                onClick={() => setLineFilter(null)}
              >
                <FilterIcon aria-hidden />L{lineFilter}
                <XIcon aria-hidden />
              </button>
            </Tooltip>
          ) : null}
        </div>
      ) : null}

      <div className="tal-run__debug-body">
        {status === 'idle' || status === 'recording' ? (
          <div className="tal-run__debug-empty">
            {status === 'recording' ? (
              <Loader2Icon className="h-5 w-5 animate-spin" aria-hidden />
            ) : (
              <BugIcon className="h-5 w-5" aria-hidden />
            )}
            {status === 'recording'
              ? 'Running your code with tracing…'
              : 'Record a trace to step through your code line by line.'}
          </div>
        ) : status === 'error' ? (
          <div className="tal-run__debug-empty tal-run__debug-empty--bad" role="alert">
            <TriangleAlertIcon className="h-5 w-5" aria-hidden />
            <span>{error}</span>
          </div>
        ) : (
          <>
            <ol
              className="tal-run__debug-steps ws-scroll"
              ref={listRef}
              aria-label="Recorded steps"
            >
              {steps.map((step, stepIndex) =>
                lineFilter != null && step.line !== lineFilter ? null : (
                  <DebugStepRow
                    key={stepIndex}
                    stepIndex={stepIndex}
                    line={step.line}
                    code={draftLines[step.line - 1]?.trim() || '—'}
                    active={stepIndex === index}
                    filtered={lineFilter === step.line}
                    onSelect={setIndex}
                    onFilter={setLineFilter}
                  />
                ),
              )}
            </ol>
            <div className="tal-run__debug-inspect ws-scroll">
              <span className={cn('tal-run__debug-inspect-label', nodeText['2xs'])}>
                Variables · step {index + 1}
              </span>
              {currentStep && Object.keys(currentStep.vars).length > 0 ? (
                <table className="tal-run__debug-vars">
                  <tbody>
                    {Object.entries(currentStep.vars).map(([name, value]) => (
                      <tr key={name} data-changed={changedKeys.has(name)}>
                        <th scope="row">{name}</th>
                        <td>
                          <code>{formatValue(value)}</code>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="tal-run__debug-novars">No variables in scope yet.</p>
              )}
              {truncated ? (
                <p className="tal-run__debug-note">
                  <TriangleAlertIcon className="h-3 w-3" aria-hidden />
                  Trace capped — later steps were not recorded.
                </p>
              ) : null}
              {programStderr ? (
                <div className="tal-run__debug-output" data-kind="stderr">
                  <span>stderr</span>
                  <pre>{programStderr}</pre>
                </div>
              ) : null}
              {cleanStdout ? (
                <div className="tal-run__debug-output">
                  <span>Program output</span>
                  <pre>{cleanStdout}</pre>
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>
    </section>
  );
});
