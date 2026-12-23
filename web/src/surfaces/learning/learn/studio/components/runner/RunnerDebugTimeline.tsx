import { useMemo } from 'react';
import {
  BugIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  SkipBackIcon,
  SkipForwardIcon,
  XIcon,
} from 'lucide-react';
import type { DebugStep } from '@/lib/run/debugTrace';
import { changedVars, formatDebugValue } from './lessonRunnerModel';
import { OutputCard } from './RunnerOutput';

export interface DebugTrace {
  steps: DebugStep[];
  truncated: boolean;
  stdout: string;
  stderr: string;
}

/**
 * Step-through view of a traced run: transport + scrubber, then the variables visible at
 * the selected step. The editor highlights the matching line, so the two read together.
 */
export function DebugTimeline({
  trace,
  index,
  onIndex,
  onExit,
}: {
  trace: DebugTrace;
  index: number;
  onIndex: (next: number) => void;
  onExit: () => void;
}) {
  const last = trace.steps.length - 1;
  const step = trace.steps[Math.min(index, last)];
  const previous = index > 0 ? trace.steps[index - 1] : undefined;
  const changed = useMemo(
    () => changedVars(step?.vars ?? {}, previous?.vars),
    [previous?.vars, step?.vars],
  );
  const entries = Object.entries(step?.vars ?? {});

  return (
    <div className="lesson-runner__debug" aria-label="Step trace">
      <div className="lesson-runner__debug-head">
        <span>
          <BugIcon aria-hidden />
          Step {index + 1} / {trace.steps.length}
        </span>
        <small>line {step?.line ?? '—'}</small>
        <button tabIndex={0} type="button" className="lesson-runner__mini" onClick={onExit}>
          <XIcon aria-hidden />
          Exit debug
        </button>
      </div>

      <div className="lesson-runner__debug-transport" role="group" aria-label="Step controls">
        <button
          tabIndex={0}
          type="button"
          onClick={() => onIndex(0)}
          disabled={index === 0}
          aria-label="First step"
        >
          <SkipBackIcon aria-hidden />
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => onIndex(Math.max(0, index - 1))}
          disabled={index === 0}
          aria-label="Previous step"
        >
          <ChevronLeftIcon aria-hidden />
        </button>
        <input
          type="range"
          min={0}
          max={Math.max(0, last)}
          value={Math.min(index, last)}
          aria-label="Scrub through steps"
          onChange={(event) => onIndex(Number(event.target.value))}
        />
        <button
          tabIndex={0}
          type="button"
          onClick={() => onIndex(Math.min(last, index + 1))}
          disabled={index >= last}
          aria-label="Next step"
        >
          <ChevronRightIcon aria-hidden />
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => onIndex(last)}
          disabled={index >= last}
          aria-label="Last step"
        >
          <SkipForwardIcon aria-hidden />
        </button>
      </div>

      {entries.length ? (
        <dl className="lesson-runner__debug-vars">
          {entries.map(([name, value]) => (
            <div key={name} data-changed={changed.has(name) ? 'true' : 'false'}>
              <dt>{name}</dt>
              <dd>{formatDebugValue(value)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="lesson-runner__no-match">No variables were in scope at this step.</p>
      )}

      {trace.truncated ? (
        <p className="lesson-runner__debug-note">
          Recording stopped at the step cap — the trace covers the first steps only.
        </p>
      ) : null}
      {trace.stdout ? (
        <OutputCard label="stdout" value={trace.stdout} tone="neutral" query="" />
      ) : null}
      {trace.stderr ? <OutputCard label="stderr" value={trace.stderr} tone="bad" query="" /> : null}
    </div>
  );
}
