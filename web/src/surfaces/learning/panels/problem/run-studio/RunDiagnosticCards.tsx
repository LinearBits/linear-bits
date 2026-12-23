import { CheckIcon, CopyIcon } from 'lucide-react';
import { cn, CTRL_BTN, nodeText } from './runStudioStyles';
import { useRuntimePercentile } from './useRuntimePercentile';

export function RuntimePercentileNote({
  accepted,
  itemId,
  language,
  runtimeMs,
}: {
  accepted: boolean;
  itemId: string;
  language: string;
  runtimeMs: number;
}) {
  const state = useRuntimePercentile({ accepted, itemId, language, runtimeMs });
  if (state.kind === 'idle' || state.kind === 'unavailable') return null;

  const message =
    state.kind === 'loading'
      ? 'Comparing this runtime with learner-reported accepted submissions…'
      : state.kind === 'ranked'
        ? `At least as fast as ${state.percentile}% of ${state.sampleSize.toLocaleString('en-US')} learner-reported accepted submissions. Ranked on the whole suite's end-to-end wall time, so it includes compile and network.`
        : `Not enough learner-reported accepted submissions yet to rank this runtime${
            state.sampleSize > 0
              ? ` — ${state.sampleSize.toLocaleString('en-US')} accepted so far${
                  state.required > 0 ? ` of the ${state.required} needed` : ''
                }`
              : ''
          }.`;

  return (
    <p className="tal-run__suite-perf" data-level="measured" aria-live="polite">
      {message}
    </p>
  );
}

export function RunDiagnosticCards({
  stderrText,
  remappedStderr,
  diagnosticLine,
  runnerError,
  copiedTrace,
  onCopyTrace,
  onJumpToLine,
}: {
  stderrText: string;
  remappedStderr: string;
  diagnosticLine: number | null;
  runnerError: string | undefined;
  copiedTrace: boolean;
  onCopyTrace: (text: string) => void;
  onJumpToLine: (line: number) => void;
}) {
  return (
    <>
      {stderrText ? (
        <div className="tal-run__result-card" data-result="bad">
          <div className="flex items-center justify-between">
            <span className="tal-run__result-label">stderr</span>
            <button
              tabIndex={0}
              type="button"
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors px-1.5 py-0.5 rounded hover:bg-hover"
              onClick={() => onCopyTrace(stderrText)}
              title="Copy stack trace"
            >
              {copiedTrace ? (
                <CheckIcon className="h-3 w-3 text-good" />
              ) : (
                <CopyIcon className="h-3 w-3" />
              )}
              <span>{copiedTrace ? 'Copied' : 'Copy trace'}</span>
            </button>
          </div>
          <pre className="tal-run__result-value text-bad max-h-60 overflow-y-auto whitespace-pre-wrap break-all ws-scroll">
            {remappedStderr}
          </pre>
          {diagnosticLine ? (
            <>
              <button
                tabIndex={0}
                type="button"
                className={cn(
                  CTRL_BTN,
                  nodeText['2xs'],
                  'justify-self-start font-semibold underline underline-offset-2',
                )}
                onClick={() => onJumpToLine(diagnosticLine)}
              >
                Go to line {diagnosticLine}
              </button>
              <details className={nodeText['2xs']}>
                <summary className="cursor-pointer">Runner output as reported</summary>
                <pre className="tal-run__result-value text-bad max-h-48 overflow-y-auto whitespace-pre-wrap break-all ws-scroll">
                  {stderrText}
                </pre>
              </details>
            </>
          ) : null}
        </div>
      ) : null}
      {runnerError ? (
        <div className="tal-run__result-card" data-result="bad">
          <div className="flex items-center justify-between">
            <span className="tal-run__result-label">Runner message</span>
            <button
              tabIndex={0}
              type="button"
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors px-1.5 py-0.5 rounded hover:bg-hover"
              onClick={() => onCopyTrace(runnerError)}
              title="Copy error message"
            >
              {copiedTrace ? (
                <CheckIcon className="h-3 w-3 text-good" />
              ) : (
                <CopyIcon className="h-3 w-3" />
              )}
              <span>{copiedTrace ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="tal-run__result-value text-bad max-h-60 overflow-y-auto whitespace-pre-wrap break-all ws-scroll">
            {runnerError}
          </pre>
        </div>
      ) : null}
    </>
  );
}
