import { useEffect, useRef, useState } from 'react';
import { GaugeIcon, Loader2Icon } from 'lucide-react';
import { runEngineFor } from '@/lib/run';
import {
  buildPerfLabProgram,
  fitGrowth,
  parsePerfLabOutput,
  perfLabSupports,
  type GrowthFit,
  type PerfSample,
} from '@/lib/run/perfLab';
import { compareWithReference, complexityLabel } from '@/hooks/codeInsight';
import { runDiagnostic, useHostedLab, useHostedLabRunner } from './hostedLab';
import { cn, CTRL_BTN, nodeText } from './runStudioStyles';

type LabState =
  | { kind: 'idle' }
  | { kind: 'running' }
  | {
      kind: 'done';
      samples: PerfSample[];
      fit: GrowthFit | null;
      stop: 'budget' | 'cap' | 'error' | 'missing';
      error?: string | undefined;
    }
  | { kind: 'error'; message: string };

function formatDuration(ns: number): string {
  if (ns >= 1e9) return `${(ns / 1e9).toFixed(2)} s`;
  if (ns >= 1e6) return `${(ns / 1e6).toFixed(ns >= 1e7 ? 0 : 1)} ms`;
  if (ns >= 1e3) return `${(ns / 1e3).toFixed(ns >= 1e4 ? 0 : 1)} µs`;
  return `${Math.round(ns)} ns`;
}

const formatN = (n: number) => n.toLocaleString('en-US');

const lastSample = (samples: readonly PerfSample[]) => samples[samples.length - 1];

/** Log–log time against input size: a straight line's slope is the growth. */
function GrowthChart({ samples }: { samples: readonly PerfSample[] }) {
  const usable = samples.filter((sample) => sample.n > 0 && sample.ns > 0);
  if (usable.length < 2) return null;
  const width = 240;
  const height = 96;
  const pad = 6;
  const xs = usable.map((sample) => Math.log2(sample.n));
  const ys = usable.map((sample) => Math.log10(sample.ns));
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const sx = (x: number) => pad + ((x - x0) / Math.max(x1 - x0, 1e-9)) * (width - 2 * pad);
  const sy = (y: number) =>
    height - pad - ((y - y0) / Math.max(y1 - y0, 1e-9)) * (height - 2 * pad);
  const points = usable.map((_, index) => `${sx(xs[index]!)},${sy(ys[index]!)}`).join(' ');
  const first = usable[0]!;
  const last = usable[usable.length - 1]!;
  return (
    <figure className="m-0 flex flex-col gap-0.5">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-24 w-full max-w-[18rem] rounded bg-panel2"
        role="img"
        aria-label={`Time per call grew from ${formatDuration(first.ns)} at n = ${formatN(first.n)} to ${formatDuration(last.ns)} at n = ${formatN(last.n)}.`}
      >
        <polyline
          points={points}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="text-accent"
        />
        {usable.map((sample, index) => (
          <circle
            key={sample.n}
            cx={sx(xs[index]!)}
            cy={sy(ys[index]!)}
            r="2"
            className="fill-current text-accent"
          />
        ))}
      </svg>
      <figcaption className="text-ink3">
        n = {formatN(first.n)} → {formatN(last.n)} · {formatDuration(first.ns)} →{' '}
        {formatDuration(last.ns)} per call (log scales)
      </figcaption>
    </figure>
  );
}

function stopNote(state: Extract<LabState, { kind: 'done' }>): string | null {
  const last = state.samples[state.samples.length - 1];
  if (state.stop === 'error') {
    return `Stopped${last ? ` after n = ${formatN(last.n)}` : ''}: ${state.error ?? 'your code raised an error on a larger input'}.`;
  }
  if (state.stop === 'missing') {
    return 'The sandbox stopped the run before the lab finished, usually because one size took too long.';
  }
  if (state.stop === 'budget' && last) {
    return `Stopped at n = ${formatN(last.n)} to stay inside the time limit.`;
  }
  return null;
}

/**
 * "Is it fast enough?" — measures the accepted solution on inputs that double
 * in size and fits how its time grows, beside the free estimate that only
 * reads the code. Hosted languages spend one run from the plan's allowance
 * (Pro holds the large one); JavaScript measures in the browser for free.
 */
export function PerformanceLab({
  code,
  exampleInput,
  referenceTime,
}: {
  /** The exact source the accepted suite graded. */
  code: string | null | undefined;
  /** A visible example to scale from; its shape decides what grows. */
  exampleInput: unknown;
  referenceTime?: string | undefined;
}) {
  const lab = useHostedLab();
  const runHosted = useHostedLabRunner();
  const [state, setState] = useState<LabState>({ kind: 'idle' });
  const pending = useRef<AbortController | null>(null);
  const snapshot = code?.trim() ? code : null;

  useEffect(() => {
    pending.current?.abort();
    pending.current = null;
    setState({ kind: 'idle' });
  }, [exampleInput, snapshot, lab?.lang]);
  useEffect(() => () => pending.current?.abort(), []);

  if (!lab || !snapshot || exampleInput === undefined) return null;
  if (!perfLabSupports(lab.lang)) return null;
  const local = runEngineFor(lab.lang) === 'worker';

  const measure = async () => {
    if (pending.current) return;
    // Build first: code the lab cannot instrument must never open a paywall
    // for a run that would not happen.
    const built = buildPerfLabProgram(snapshot, lab.lang, exampleInput, lab.slug);
    if (!built.ok) {
      setState({ kind: 'error', message: built.reason });
      return;
    }
    if (!lab.allowRun()) return;
    const controller = new AbortController();
    pending.current = controller;
    setState({ kind: 'running' });
    try {
      const run = await runHosted(lab, built, controller.signal);
      if (controller.signal.aborted) return;
      if (run.kind === 'denied') {
        setState({ kind: 'idle' });
        return;
      }
      if (run.kind === 'failed') {
        setState({ kind: 'error', message: run.message });
        return;
      }
      const parsed = parsePerfLabOutput(run.result.stdout ?? '');
      if (parsed.samples.length === 0) {
        const diagnostic = runDiagnostic(run.result.stderr);
        setState({
          kind: 'error',
          // The lab's own reason (it stopped on an error) beats a stray stderr line.
          message: parsed.error
            ? `The lab stopped: ${parsed.error}`
            : diagnostic
              ? `The lab could not measure this code: ${diagnostic}`
              : (run.result.error ?? 'The lab could not measure this code.'),
        });
        return;
      }
      setState({
        kind: 'done',
        samples: parsed.samples,
        fit: fitGrowth(parsed.samples),
        stop: parsed.stop,
        error: parsed.error,
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      setState({
        kind: 'error',
        message: error instanceof Error ? error.message : 'The lab could not reach the runner.',
      });
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  };

  const comparison =
    state.kind === 'done' && state.fit
      ? compareWithReference(state.fit.label, referenceTime)
      : null;
  return (
    <section
      className="tal-run__suite-perf mt-1 flex flex-col gap-1.5"
      aria-label="Performance lab"
      data-testid="performance-lab"
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          tabIndex={0}
          type="button"
          className={cn(CTRL_BTN, nodeText['2xs'])}
          onClick={() => void measure()}
          disabled={state.kind === 'running'}
        >
          {state.kind === 'running' ? (
            <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden />
          ) : (
            <GaugeIcon className="h-3 w-3" aria-hidden />
          )}
          {state.kind === 'done' ? 'Measure again' : 'Measure growth'}
        </button>
        <span className="text-ink3">
          Times your solution on inputs that double in size
          {local ? ', in your browser.' : ' — uses one hosted run.'}
        </span>
      </div>
      {state.kind === 'running' ? (
        <p className="m-0 text-ink3" aria-live="polite">
          Growing the input and timing each size…
        </p>
      ) : null}
      {state.kind === 'error' ? (
        <p className="m-0 text-ink3" role="alert">
          {state.message}
        </p>
      ) : null}
      {state.kind === 'done' ? (
        <div className="flex flex-col gap-1" aria-live="polite">
          <p className="m-0 text-ink2">
            {state.fit && state.fit.confidence !== 'low' ? (
              <>
                <strong className="font-semibold">Measured:</strong> grows like{' '}
                <span className="font-mono">{complexityLabel(state.fit.label)}</span>
                {comparison === null ? (
                  '.'
                ) : comparison.verdict === 'matches' ? (
                  ' — the same as the reference.'
                ) : (
                  <>
                    {' '}
                    — the reference runs in{' '}
                    <span className="font-mono">{comparison.reference}</span>.
                  </>
                )}
              </>
            ) : (
              // A rough fit is not a verdict: naming it beside the reference
              // told a learner whose O(log n) search ran in nanoseconds that
              // it beat an O(log n) reference.
              <>
                <strong className="font-semibold">Measured:</strong>{' '}
                {lastSample(state.samples)
                  ? `too fast or too noisy to read a growth rate — about ${formatDuration(lastSample(state.samples)!.ns)} per call at n = ${formatN(lastSample(state.samples)!.n)}.`
                  : 'too few sizes finished to read a growth rate.'}
                {referenceTime ? (
                  <>
                    {' '}
                    The reference runs in{' '}
                    <span className="font-mono">{complexityLabel(referenceTime)}</span>.
                  </>
                ) : null}
              </>
            )}
          </p>
          <GrowthChart samples={state.samples} />
          <p className="m-0 text-ink3">
            Measured on generated inputs. Code that stops early (a match found, a duplicate seen)
            can look faster here than in its worst case.
          </p>
          {stopNote(state) ? <p className="m-0 text-ink3">{stopNote(state)}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
