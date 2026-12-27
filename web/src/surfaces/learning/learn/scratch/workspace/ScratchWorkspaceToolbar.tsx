import { chordHint } from '@/lib/utils/keyboard';
import {
  BookmarkPlusIcon,
  BugIcon,
  CheckIcon,
  CopyIcon,
  PlayIcon,
  RotateCcwIcon,
  SquareIcon,
  Trash2Icon,
  ZapIcon,
} from 'lucide-react';
import { nodeText } from '@linearbits/design/ui/typography';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { runEngineFor, type RunResult } from '@/lib/run';
import { cn } from '@/lib/utils/cn';
import type { ScratchItem } from '@/store/persistence/multiScratchStore';
import type { ScratchLang } from '@/store/persistence/scratchTemplates';
import { CodeInsightPopover } from '@/surfaces/learning/panels/problem/run-studio/CodeInsightPopover';
import type { ScratchConsoleView } from '../runner/ScratchRunConsole';
import { scratchSettledState } from '../runner/scratchConsoleModel';
import { ScratchBindingChips } from './ScratchBindingChips';

export const SCRATCH_LANGS: readonly { id: ScratchLang; label: string }[] = [
  { id: 'java', label: 'Java' },
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'javascript', label: 'JavaScript' },
];

export function buildScratchConsoleView(params: {
  selectedRunning: boolean;
  isDebugMode: boolean;
  selectedLabel: string;
  settled: RunResult | null;
  replay: { outcome?: string; checked?: boolean } | null;
  stopped: boolean;
  disabledReason: string | null;
  runCost: string | null;
  view: {
    ok: boolean;
    stdout: string;
    stderr: string;
    error?: string | null | undefined;
    timeMs: number;
  };
  expectedMatch: boolean | null;
  activeExpectedStdout: string | undefined;
  stale: boolean;
}): ScratchConsoleView {
  const {
    selectedRunning,
    isDebugMode,
    selectedLabel,
    settled,
    replay,
    stopped,
    disabledReason,
    runCost,
    view,
    expectedMatch,
    activeExpectedStdout,
    stale,
  } = params;

  if (selectedRunning) {
    return {
      state: {
        kind: 'running',
        title: isDebugMode ? 'Recording every step…' : `Running ${selectedLabel.toLowerCase()}…`,
      },
      actual: null,
      diff: null,
      timeMs: null,
      stale: false,
    };
  }
  if (!settled && !replay) {
    return {
      state: stopped
        ? { kind: 'stopped', title: 'Stopped before it finished' }
        : disabledReason
          ? { kind: 'unavailable', title: disabledReason }
          : {
              kind: 'ready',
              title: 'Run this case',
              detail: `⌘/Ctrl+Enter${runCost ? ` · each run ${runCost}` : ''}`,
            },
      actual: null,
      diff: null,
      timeMs: null,
      stale: false,
    };
  }
  const state = settled
    ? scratchSettledState(settled, expectedMatch)
    : {
        kind:
          replay?.outcome === 'pass' &&
          (typeof replay.checked === 'boolean'
            ? replay.checked
            : activeExpectedStdout !== undefined)
            ? 'passed'
            : 'ran',
        title: 'Earlier run',
        verdict: null,
      };
  const printed = view.stdout || view.stderr || view.error || 'No output';
  return {
    state: { kind: state.kind as ScratchConsoleView['state']['kind'], title: state.title },
    actual: {
      label: view.error
        ? 'Runner'
        : view.stdout
          ? 'Your output'
          : view.stderr
            ? 'stderr'
            : 'Your output',
      text: printed,
      tone:
        expectedMatch === true
          ? 'good'
          : !view.ok || view.error || expectedMatch === false
            ? 'bad'
            : 'neutral',
    },
    diff:
      expectedMatch === false && activeExpectedStdout !== undefined
        ? { actual: view.stdout, expected: activeExpectedStdout }
        : null,
    timeMs: view.timeMs || null,
    stale,
  };
}

interface ScratchWorkspaceToolbarProps {
  scratch: ScratchItem;
  lang: string;
  draft: string;
  running: boolean;
  disabledReason: string | null;
  runLabel: string;
  runCost: string | null;
  runCostValue: number | null;
  debugCost: string | null;
  quotaLabel: string | null;
  runLocked: boolean;
  debugLocked: boolean;
  chargesSandbox: boolean;
  runnable: boolean;
  debugOffered: boolean;
  traceable: readonly string[];
  traceTarget: string | null;
  autoRun: boolean;
  snapshots: readonly { id: string; label: string }[];
  lastRunMs: number | undefined;
  codeCopied: boolean;
  resetDisabled: boolean;
  onTitleChange: (title: string) => void;
  onStop: () => void;
  onRun: () => void;
  onDebug: () => void;
  onTracePick: (name: string) => void;
  onLangChange: (lang: ScratchLang) => void;
  onToggleAutoRun: () => void;
  onSaveSnapshot: () => void;
  onRestoreSnapshot: (id: string) => void;
  onCopyCode: () => void;
  onReset: () => void;
  onClearDraft: () => void;
}

export function ScratchWorkspaceToolbar({
  scratch,
  lang,
  draft,
  running,
  disabledReason,
  runLabel,
  runCost,
  runCostValue,
  debugCost,
  quotaLabel,
  runLocked,
  debugLocked,
  chargesSandbox,
  runnable,
  debugOffered,
  traceable,
  traceTarget,
  autoRun,
  snapshots,
  lastRunMs,
  codeCopied,
  resetDisabled,
  onTitleChange,
  onStop,
  onRun,
  onDebug,
  onTracePick,
  onLangChange,
  onToggleAutoRun,
  onSaveSnapshot,
  onRestoreSnapshot,
  onCopyCode,
  onReset,
  onClearDraft,
}: ScratchWorkspaceToolbarProps) {
  const { snippet } = scratch;
  return (
    <header className="tal-run__bar scratch-run__bar">
      <div className="scratch-run__identity">
        <input
          type="text"
          aria-label="Scratch title"
          value={scratch.title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="Scratch title"
          className="scratch-run__title"
        />
        <ScratchBindingChips scratch={scratch} runPage />
      </div>
      <div className="tal-run__bar-actions" role="toolbar" aria-label="Run controls">
        <div className="tal-run__launch">
          {running ? (
            <button
              tabIndex={0}
              type="button"
              className={cn(
                'tal-run__btn inline-flex items-center gap-1.5 font-semibold',
                nodeText.xs,
                'tal-run__run-button',
              )}
              aria-label="Stop the run"
              onClick={onStop}
            >
              <SquareIcon className="h-3 w-3 fill-current" aria-hidden />
              Stop
            </button>
          ) : (
            <button
              tabIndex={0}
              type="button"
              className={cn(
                'tal-run__btn inline-flex items-center gap-1.5 font-semibold transition disabled:cursor-not-allowed disabled:opacity-40',
                nodeText.xs,
                'tal-run__run-button',
              )}
              aria-label={runLocked ? `${runLabel}${PRO_LOCK_SR_SUFFIX}` : runLabel}
              title={disabledReason ?? (runCost ? `Each run ${runCost}` : 'Run (⌘/Ctrl+Enter)')}
              disabled={Boolean(disabledReason)}
              onClick={onRun}
            >
              <ProLockGlyph locked={runLocked}>
                <PlayIcon className="h-3.5 w-3.5 fill-current" aria-hidden />
              </ProLockGlyph>
              Run
              <kbd>{chordHint('⌘↵')}</kbd>
              {runCost ? (
                <span className="tabular-nums opacity-80" aria-hidden>
                  {runCostValue}
                </span>
              ) : quotaLabel && chargesSandbox ? (
                <span className="tal-run__quota-chip tabular-nums opacity-80" aria-hidden>
                  {quotaLabel.replace(/ runs? left today$/, '')}
                </span>
              ) : null}
            </button>
          )}
          {debugOffered && !running ? (
            <button
              tabIndex={0}
              type="button"
              className={cn(
                'tal-run__btn inline-flex items-center gap-1 font-semibold transition disabled:opacity-40',
                nodeText['2xs'],
              )}
              disabled={Boolean(disabledReason) || !traceTarget}
              aria-label={`Trace ${traceTarget ?? 'a function'} step by step${debugCost ? `, ${debugCost}` : ''}${debugLocked ? PRO_LOCK_SR_SUFFIX : ''}`}
              title={debugCost ? `A debug trace ${debugCost}` : 'Step through one call'}
              onClick={onDebug}
            >
              <ProLockGlyph locked={debugLocked}>
                <BugIcon className="h-3 w-3" aria-hidden />
              </ProLockGlyph>
              Debug
            </button>
          ) : null}
        </div>
        {debugOffered && traceable.length > 1 && !running ? (
          <label className="tal-run__select-wrap">
            <span className="sr-only">Function to trace</span>
            <select
              aria-label="Function to trace"
              value={traceTarget ?? ''}
              onChange={(event) => onTracePick(event.target.value)}
              className={cn('tal-run__select scratch-run__trace-select', nodeText['2xs'])}
            >
              {traceable.map((name) => (
                <option key={name} value={name}>
                  {name}()
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="tal-run__bar-trail">
          {snippet ? (
            <span
              className="scratch-run__lang"
              title="Lesson snippets run in their authored language"
            >
              {SCRATCH_LANGS.find((entry) => entry.id === lang)?.label ?? lang}
            </span>
          ) : (
            <label className="tal-run__select-wrap">
              <span className="sr-only">Language</span>
              <select
                aria-label="Language"
                value={scratch.codeLang}
                onChange={(e) => onLangChange(e.target.value as ScratchLang)}
                className={cn('tal-run__select', nodeText['2xs'])}
              >
                {SCRATCH_LANGS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                    {runEngineFor(entry.id) === null ? ' (no runner here)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!chargesSandbox && runnable ? (
            <button
              tabIndex={0}
              type="button"
              className={cn('tal-run__ctrl inline-flex items-center gap-1', nodeText['2xs'])}
              aria-pressed={autoRun}
              title="Re-run a moment after you stop typing (browser languages only)"
              onClick={onToggleAutoRun}
            >
              <ZapIcon className="h-3 w-3" aria-hidden />
              Auto
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className={cn('tal-run__ctrl inline-flex items-center gap-1', nodeText['2xs'])}
            aria-label="Save a restore point"
            title="Keep this version of the code to come back to"
            disabled={!draft.trim()}
            onClick={onSaveSnapshot}
          >
            <BookmarkPlusIcon className="h-3 w-3" aria-hidden />
            <span className="hidden sm:inline">Save point</span>
          </button>
          {snapshots.length ? (
            <label className="tal-run__select-wrap">
              <span className="sr-only">Restore a saved point</span>
              <select
                aria-label="Restore a saved point"
                value=""
                onChange={(event) => onRestoreSnapshot(event.target.value)}
                className={cn('tal-run__select', nodeText['2xs'])}
              >
                <option value="" disabled>
                  Restore…
                </option>
                {snapshots.map((snapshot) => (
                  <option key={snapshot.id} value={snapshot.id}>
                    {snapshot.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <CodeInsightPopover code={draft} lang={lang} lastRunMs={lastRunMs} />
          <button
            tabIndex={0}
            type="button"
            className={cn('tal-run__ctrl inline-flex items-center gap-1', nodeText['2xs'])}
            aria-label={codeCopied ? 'Copied' : 'Copy code to clipboard'}
            onClick={onCopyCode}
          >
            {codeCopied ? (
              <CheckIcon className="h-3 w-3 text-good" />
            ) : (
              <CopyIcon className="h-3 w-3" />
            )}
            <span className="hidden sm:inline">{codeCopied ? 'Copied' : 'Copy'}</span>
          </button>
          {snippet ? (
            <button
              tabIndex={0}
              type="button"
              className={cn('tal-run__ctrl inline-flex items-center gap-1', nodeText['2xs'])}
              aria-label="Reset to the lesson's code"
              title="Reset to the lesson's code and input"
              disabled={resetDisabled}
              onClick={onReset}
            >
              <RotateCcwIcon className="h-3 w-3" aria-hidden />
              <span className="hidden sm:inline">Reset</span>
            </button>
          ) : (
            <button
              tabIndex={0}
              type="button"
              className={cn('tal-run__ctrl inline-flex items-center gap-1', nodeText['2xs'])}
              aria-label="Clear editor code"
              title="Clear editor code"
              onClick={onClearDraft}
            >
              <Trash2Icon className="h-3 w-3" aria-hidden />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
