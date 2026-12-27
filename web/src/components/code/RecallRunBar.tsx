import { chordHint } from '@/lib/utils/keyboard';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CopyIcon,
  LightbulbIcon,
  Loader2Icon,
  PlayIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { writeClipboardText } from '@linearbits/shared/browser/clipboard';
import {
  prepareSnippetRun,
  runWarning,
  useCodeRunner,
  useRunnableLang,
  type RunResult,
} from '@/lib/run';
import { nodeText } from '@linearbits/design/ui/typography';
import { Tooltip } from '@linearbits/design/components';
import { useTimedKey } from '@/lib/hooks/useTimedKey';
import { cn } from '@/lib/utils/cn';
import { clamp } from '@/lib/utils/clamp';
import { COPY_FEEDBACK_MS } from '@/lib/utils/copyFeedback';

/**
 * The host's Pro lock for Run. This layer cannot import the shell's lock badge,
 * so the host hands over how to pin it: Run keeps its Play glyph and stays
 * clickable (`beforeRun` raises the sign-in or upgrade prompt).
 */
export interface RecallRunLock {
  /** Wraps the Play glyph so the lock pins to its corner. */
  wrapGlyph: (glyph: ReactNode) => ReactNode;
  /** Appended to Run's accessible name. */
  srSuffix: string;
}

export interface RecallRunProgress {
  matched: number;
  total: number;
}

export interface RecallRunBarProps {
  lang?: string;
  /** Reads the current draft at click time (avoids re-rendering the bar per keystroke). */
  getCode: () => string;
  /** Receives the run trigger so the editor can bind it to ⌘⏎. */
  runRef?: MutableRefObject<(() => void) | null>;
  /** Return false to stop the run before the sandbox is asked. */
  beforeRun?: () => boolean;
  /**
   * Disables Run and replaces its name. Used while a signed-in wallet has not
   * answered, so the click is not a silent no-op.
   */
  runHoldReason?: string;
  /** Set only once the plan has answered that Run is held — never while loading. */
  runLock?: RecallRunLock;
  progress: RecallRunProgress | null;
  onHint?: () => void;
  hintAvailable?: boolean;
  compact?: boolean;
  /** Editor controls (blind/peek/vim/menus) rendered between Run and status. */
  controls?: ReactNode;
  /** Overall line-match score shown next to the progress chip. */
  scorePct?: number;
  /**
   * Output drawer portals into this host (below the twin panes).
   * Omit to keep output inline under the bar controls.
   */
  outputHost?: HTMLElement | null;
  /**
   * Called once per settled run. Hosts that hold the wallet use it to repaint
   * the balance and to raise the sign-in or out-of-tokens dialog — a refusal is
   * not program output, and printing it in the output panel reads as something
   * the learner's own code did.
   */
  onRunSettled?: (result: RunResult) => void;
  /** The problem this draft belongs to, so the server applies its problem lock. */
  meterProblemId?: string;
  /** The signed-in account the run is bought for (refused if the cookie moved). */
  expectedProfileId?: string;
}

const BAR_BTN =
  'inline-flex items-center gap-1 rounded-md border border-edge bg-panel2/40 px-1.5 py-0.5 ' +
  'text-ink2 transition-colors hover:bg-panel2 hover:text-ink disabled:cursor-not-allowed ' +
  'disabled:opacity-50';

function RecallRunOutput({
  warning,
  result,
}: {
  warning: string | null;
  /** Null when the draft could not be prepared, so nothing ran. */
  result: RunResult | null;
}) {
  const copyFlash = useTimedKey<'copied' | 'failed'>(COPY_FEEDBACK_MS);
  const copied = copyFlash.key === 'copied';
  const copyFailed = copyFlash.key === 'failed';
  const copyText = [result?.error, result?.stdout, result?.stderr].filter(Boolean).join('\n');

  return (
    <div
      className={cn(
        'recall-run-output relative max-h-44 overflow-auto border-t border-edge px-2 py-1.5 font-mono',
        nodeText['2xs'],
      )}
    >
      {copyText ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            void writeClipboardText(copyText)
              .then(() => copyFlash.mark('copied'))
              .catch(() => copyFlash.mark('failed'));
          }}
          aria-label={
            copied ? 'Copied output' : copyFailed ? 'Could not copy output' : 'Copy output'
          }
          className="float-right ml-2 inline-flex items-center gap-1 rounded border border-edge/70 bg-panel2/70 px-1.5 py-0.5 text-[10px] font-sans text-ink3 transition hover:text-ink"
        >
          {copied ? (
            <CheckIcon className="h-2.5 w-2.5 text-good" />
          ) : (
            <CopyIcon className="h-2.5 w-2.5" />
          )}
          {copied ? 'Copied' : copyFailed ? 'Copy failed' : 'Copy'}
        </button>
      ) : null}
      {warning && (
        <p className="mb-1 flex items-start gap-1 text-warn">
          <TriangleAlertIcon className="mt-0.5 h-3 w-3 shrink-0" />
          {warning}
        </p>
      )}
      {result?.error && <p className={result.denied ? 'text-ink2' : 'text-bad'}>{result.error}</p>}
      {result?.stdout && <pre className="whitespace-pre-wrap text-ink">{result.stdout}</pre>}
      {result?.stderr && <pre className="whitespace-pre-wrap text-bad">{result.stderr}</pre>}
      {result && !result.error && !result.stdout && !result.stderr && (
        <p className="text-ink3">No output.</p>
      )}
    </div>
  );
}

/** Run + practice status strip, with a collapsible output drawer. */
export function RecallRunBar({
  lang,
  getCode,
  runRef,
  progress,
  onHint,
  hintAvailable = false,
  compact = false,
  controls,
  scorePct,
  outputHost = null,
  onRunSettled,
  beforeRun,
  runHoldReason,
  runLock,
  meterProblemId,
  expectedProfileId,
}: RecallRunBarProps) {
  const { running, result, run } = useCodeRunner();
  const [outputOpen, setOutputOpen] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  // A draft that cannot be prepared never reaches the runner, so there is no
  // result to hang the reason on — and the previous run's output is stale.
  const [prepError, setPrepError] = useState<string | null>(null);
  const { runnable, disabledReason } = useRunnableLang(lang);
  const held = Boolean(runHoldReason);
  const canRun = runnable && !held;
  const blockedReason = runHoldReason || disabledReason;
  const runningRef = useRef(running);
  runningRef.current = running;

  const triggerRun = () => {
    if (!canRun || runningRef.current) return;
    if (beforeRun && !beforeRun()) return;
    const code = getCode();
    setWarning(runWarning(code, lang));
    setOutputOpen(true);
    const prepared = prepareSnippetRun(code, lang ?? '', '');
    if (!prepared.ok) {
      setPrepError(prepared.error);
      return;
    }
    setPrepError(null);
    run({
      code: prepared.code,
      stdin: prepared.stdin,
      ...(lang !== undefined ? { lang } : {}),
      ...(meterProblemId ? { meterProblemId } : {}),
      ...(expectedProfileId ? { expectedProfileId } : {}),
    });
  };
  const triggerRunRef = useRef(triggerRun);
  triggerRunRef.current = triggerRun;

  // This bar runs code in the same metered sandbox the studio does, so it meets
  // the same refusals. It lives in `components` and cannot reach the shell's
  // wallet, so it reports the run out and lets its host raise the dialog.
  const settledRef = useRef<RunResult | null>(null);
  useEffect(() => {
    if (!result || running || settledRef.current === result) return;
    settledRef.current = result;
    onRunSettled?.(result);
    if (result.denied) setOutputOpen(false);
  }, [onRunSettled, result, running]);

  useEffect(() => {
    if (!runRef) return;
    runRef.current = () => triggerRunRef.current();
    return () => {
      runRef.current = null;
    };
  }, [runRef]);

  const exitLabel =
    result === null ? null : result.error ? 'error' : `exit ${result.exitCode ?? '?'}`;

  const safeScorePct =
    typeof scorePct === 'number' && Number.isFinite(scorePct)
      ? clamp(Math.round(scorePct), 0, 100)
      : undefined;

  const formattedTime =
    result && Math.round(result.timeMs) < 1
      ? '<1ms'
      : result
        ? `${Math.round(result.timeMs)}ms`
        : '';
  const playGlyph = <PlayIcon className="h-3 w-3" />;
  const runHint = `Run your attempt (${chordHint('⌘⏎')})`;
  const runLabel = `${runHint}${runLock?.srSuffix ?? ''}`;
  const lineHint = `ghost the next reference line under your cursor (${chordHint('⌘⌥H')})`;

  const output = !outputOpen ? null : prepError ? (
    <RecallRunOutput warning={prepError} result={null} />
  ) : result ? (
    <RecallRunOutput warning={warning} result={result} />
  ) : null;
  const portaledOutput = outputHost && output ? createPortal(output, outputHost) : null;
  const inlineOutput = outputHost ? null : output;

  return (
    <div className="recall-run-bar recall-run-bar--header min-w-0 flex-1">
      <div
        className={cn(
          'flex flex-nowrap items-center gap-1 overflow-x-auto normal-case tracking-normal',
          'h-full min-w-0 justify-end px-0',
          compact ? 'gap-1' : 'gap-1.5',
        )}
      >
        <Tooltip label={canRun ? runHint : blockedReason}>
          <button
            tabIndex={!canRun || running ? -1 : 0}
            type="button"
            className={cn(BAR_BTN, nodeText['2xs'], 'shrink-0 font-medium')}
            disabled={!canRun || running}
            aria-busy={running}
            aria-keyshortcuts="Meta+Enter Control+Enter"
            aria-label={canRun ? runLabel : blockedReason}
            onClick={triggerRun}
          >
            {running ? (
              <Loader2Icon className="h-3 w-3 animate-spin" />
            ) : runLock ? (
              runLock.wrapGlyph(playGlyph)
            ) : (
              playGlyph
            )}
            {!compact && (running ? 'Running…' : 'Run')}
          </button>
        </Tooltip>
        {result && !running && (
          <Tooltip
            label={`${result.engine === 'worker' ? 'Ran in-browser' : 'Ran on the code runner'} — ${formattedTime}`}
          >
            <button
              tabIndex={0}
              type="button"
              className={cn(BAR_BTN, nodeText['2xs'], 'shrink-0 font-mono tabular-nums')}
              aria-label={`${exitLabel} — ${result.engine === 'worker' ? 'ran in-browser' : 'ran on the code runner'} in ${formattedTime}`}
              aria-expanded={outputOpen}
              onClick={() => setOutputOpen((o) => !o)}
            >
              <span className={cn(result.ok ? 'text-good' : 'text-bad', 'font-medium')}>
                {exitLabel}
              </span>
              {outputOpen ? (
                <ChevronDownIcon className="h-3 w-3" />
              ) : (
                <ChevronUpIcon className="h-3 w-3" />
              )}
            </button>
          </Tooltip>
        )}
        {controls && <div className="min-w-0 flex-1">{controls}</div>}
        {!controls && <span className="min-w-0 flex-1" />}
        {safeScorePct !== undefined && (
          <span
            className={cn(
              'inline-flex shrink-0 items-center font-mono tabular-nums text-ink2',
              nodeText['2xs'],
            )}
            aria-label={`${safeScorePct}% match`}
          >
            {compact ? `${safeScorePct}%` : `${safeScorePct}% match`}
          </span>
        )}
        {progress && progress.total > 0 && (
          <Tooltip label="Reference lines you have matched" className="shrink-0">
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1 font-mono tabular-nums text-ink3',
                nodeText['2xs'],
              )}
              aria-label={`${progress.matched} of ${progress.total} reference lines matched`}
            >
              {!compact && (
                <span
                  role="progressbar"
                  aria-label="Reference lines matched"
                  aria-valuenow={Math.round((progress.matched / progress.total) * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="recall-progress-track relative h-1 w-16 overflow-hidden rounded-full bg-panel2"
                >
                  <span
                    className="recall-progress-fill absolute inset-y-0 left-0 rounded-full bg-accent transition-[width]"
                    style={{ width: `${Math.round((progress.matched / progress.total) * 100)}%` }}
                  />
                </span>
              )}
              {compact
                ? `${progress.matched}/${progress.total}`
                : `${progress.matched}/${progress.total} lines`}
            </span>
          </Tooltip>
        )}
        {onHint && (
          <Tooltip label={`G${lineHint.slice(1)}`}>
            <button
              tabIndex={!hintAvailable ? -1 : 0}
              type="button"
              className={cn(BAR_BTN, nodeText['2xs'], 'shrink-0')}
              disabled={!hintAvailable}
              aria-label={`Hint — ${lineHint}`}
              onClick={onHint}
            >
              <LightbulbIcon className="h-3 w-3" />
              {!compact && 'Hint'}
            </button>
          </Tooltip>
        )}
      </div>
      <span role="status" className="sr-only">
        {running ? 'Running your attempt' : exitLabel ? `Run finished: ${exitLabel}` : ''}
      </span>
      {portaledOutput}
      {inlineOutput}
    </div>
  );
}
