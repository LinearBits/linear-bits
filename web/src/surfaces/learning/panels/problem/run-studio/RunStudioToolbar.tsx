import type { ReactNode } from 'react';
import {
  Boxes,
  Braces,
  Bug,
  Coins,
  Keyboard,
  ListChecks,
  Loader2,
  Minimize2,
  Play,
  Puzzle,
  Sparkles,
  Square,
  TerminalSquare,
  TextCursorInput,
  Timer,
  X,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { cn, CTRL_BTN, nodeText, RUN_BTN } from './runStudioStyles';
import { RunMenuButton, type RunMenuEntry } from './RunMenuButton';
import {
  codeVariantDisplayLabel,
  codeVariantIdentity,
  type CodeVariant,
} from '@/surfaces/learning/panels/shared/codeVariants';
import { ProSolutionLanguageGate } from '@/surfaces/learning/panels/shared/ProSolutionLanguageGate';
import { PUZZLE_DRILLS, type RunPuzzleDrill } from './runPuzzleDrills';
import type { SuiteReport } from './runStudioShared';
import type { TrustedVerificationState } from './useRunStudioController';
import { countLabel } from '@/lib/utils/plural';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';

const DRILL_ICON: Record<RunPuzzleDrill, typeof Boxes> = {
  blocks: Boxes,
  blanks: TextCursorInput,
  parsons: Puzzle,
};

const NO_CHECKS_LABEL = 'No automatic checks';
const NO_CHECKS_HINT =
  'Run examples one at a time; automatic checks are unavailable for this problem.';

type RunWorkspaceMode = 'code' | 'debug' | 'guide' | 'puzzle';

export interface RunStudioToolbarProps {
  guidedTyping: boolean;
  debugMode: boolean;
  puzzleMode: boolean;
  runnable: boolean;
  /**
   * Why Run is off for this language / deployment. Spoken on the launch
   * buttons when `runnable` is false — the launch group cannot host a Tooltip.
   */
  runDisabledReason?: string;
  running: boolean;
  suiteRunning: boolean;
  /** >0 while the code runner has asked us to back off (rate limit / outage). */
  cooldownSeconds: number;
  canonicalCaseCount: number;
  suiteReport: SuiteReport | null;
  verificationState?: TrustedVerificationState;
  /**
   * Site-config kill switch. When false the Debug workspace row is omitted
   * entirely (language support only applies when this is on).
   */
  debugOffered?: boolean;
  debugSupported: boolean;
  /**
   * What one run and one trace cost THIS viewer, from the server's price
   * sheet. Null or undefined for an unlimited plan, an anonymous visitor, and
   * any moment before the prices have loaded — the controls then read plainly,
   * because a made-up price is worse than no price.
   */
  runTokenCost?: number | null;
  debugTokenCost?: number | null;
  /**
   * Run stays clickable when the viewer needs to sign in or upgrade.
   */
  runLocked?: boolean;
  /** A guest can sign in to check their hosted execution plan. */
  runNeedsSignIn?: boolean;
  /**
   * The viewer's plan holds debug tracing (resolved, never while loading): the
   * Debug row keeps its glyph and wears the small Pro lock.
   */
  debugLocked?: boolean;
  /**
   * This problem is in a library the viewer lacks (resolved): every workspace
   * that works on its solution — Debug, Guided typing, the puzzles — wears the
   * lock and its click opens the problem's upgrade prompt.
   */
  problemLocked?: boolean;
  /** "7 of 10 runs left today" for a Free member on the daily allowance. */
  runQuotaLabel?: string | null;
  debugUnsupportedReason: string;
  independentMode: boolean;
  timerRunning: boolean;
  setTimerRunning: (running: boolean) => void;
  timerLabel: string;
  variants: readonly CodeVariant[];
  proSolutionLanguages?: readonly string[];
  active: number;
  setActive: (index: number) => void;
  lang: string;
  narrowBody: boolean;
  focusMode: boolean;
  /** False when this problem's source cannot be split into puzzle pieces. */
  puzzleSupported: boolean;
  puzzleDrill: RunPuzzleDrill;
  setPuzzleDrill: (drill: RunPuzzleDrill) => void;
  onEnterPuzzleMode: () => void;
  onTriggerRun: () => void;
  onTriggerRunAll: () => void | Promise<void>;
  onSubmit?: () => void;
  submitLocked?: boolean;
  submitLimitReached?: boolean;
  onCancelSuite: () => void;
  onEnterCodeMode: () => void;
  onEnterDebugMode: () => void;
  onEnterGuidedTyping: () => void;
  onToggleFocusMode: () => void;
  onResetDraft: () => void;
  onStartFresh?: (() => void) | undefined;
  /** Outline, history, submissions, notes, focus — pinned to the right of this bar. */
  studyTools?: ReactNode;
  /** The editor's own settings gear, beside the language on this bar. */
  editorTools?: ReactNode;
}

/**
 * Run stage chrome for the code column: the launch group (Run · All · a
 * dropdown that owns every other workspace) on the left; language, timer and
 * the editor's settings gear on the right, then the study tools
 * (`RunStudyRail`). Problem identity lives in the first column
 * (`RunProblemInfo`); the verdict lives on the console, not here.
 *
 * The launch group is deliberately three segments and no more — Debug, Guided
 * typing and the assemble puzzles live in the dropdown because they are chosen
 * once a session, while Run and Run-all are pressed constantly.
 */
function formatTokenCostClause(cost: number | null | undefined): string | null {
  if (typeof cost !== 'number' || cost <= 0) return null;
  return `costs ${cost} ${cost === 1 ? 'token' : 'tokens'}`;
}

export function RunStudioToolbar({
  guidedTyping,
  debugMode,
  puzzleMode,
  runnable,
  runDisabledReason,
  running,
  suiteRunning,
  cooldownSeconds,
  canonicalCaseCount,
  suiteReport,
  verificationState = { status: 'idle' },
  debugOffered = true,
  debugSupported,
  runTokenCost = null,
  debugTokenCost = null,
  runLocked = false,
  runNeedsSignIn = false,
  debugLocked = false,
  problemLocked = false,
  runQuotaLabel = null,
  debugUnsupportedReason,
  independentMode,
  timerRunning,
  setTimerRunning,
  timerLabel,
  variants,
  proSolutionLanguages,
  active,
  setActive,
  lang,
  focusMode,
  puzzleSupported,
  puzzleDrill,
  setPuzzleDrill,
  onEnterPuzzleMode,
  onTriggerRun,
  onTriggerRunAll,
  onSubmit,
  submitLocked = false,
  submitLimitReached = false,
  onCancelSuite,
  onEnterCodeMode,
  onEnterDebugMode,
  onEnterGuidedTyping,
  onToggleFocusMode,
  studyTools,
  editorTools,
}: RunStudioToolbarProps) {
  const guideOffered = useFeatureFlag('typealong');
  const coolingDown = cooldownSeconds > 0;
  // Only ever spoken when the server has actually priced the action for this
  // viewer; unlimited plans and unmetered deployments send nothing.
  const runCostLabel = formatTokenCostClause(runTokenCost);
  const debugCostLabel = formatTokenCostClause(debugTokenCost);
  const runCostHint = runCostLabel
    ? `Each run ${runCostLabel}`
    : runQuotaLabel
      ? `${runQuotaLabel[0]?.toUpperCase()}${runQuotaLabel.slice(1)}`
      : undefined;
  const verifying = verificationState.status === 'verifying';
  const codeMode = !guidedTyping && !debugMode && !puzzleMode;
  const mode: RunWorkspaceMode = guidedTyping
    ? 'guide'
    : debugMode
      ? 'debug'
      : puzzleMode
        ? 'puzzle'
        : 'code';

  const workspaceEntries: RunMenuEntry[] = [
    { kind: 'group', id: 'g-workspace', label: 'Workspace' },
    {
      kind: 'radio',
      id: 'w-code',
      label: 'Code',
      ariaLabel: 'Code workspace',
      hint: 'Write and run your solution',
      icon: <TerminalSquare />,
      checked: mode === 'code',
      onSelect: onEnterCodeMode,
    },
    ...(debugOffered
      ? ([
          {
            kind: 'radio',
            id: 'w-debug',
            label: 'Debug',
            ariaLabel: debugCostLabel
              ? `Debug workspace, ${debugCostLabel} per trace`
              : 'Debug workspace',
            hint: !debugSupported
              ? debugUnsupportedReason
              : debugCostLabel
                ? `Step through a recorded trace · ${debugCostLabel}`
                : 'Step through a recorded trace',
            icon: <Bug />,
            locked: debugLocked || problemLocked,
            checked: mode === 'debug',
            disabled:
              mode !== 'debug' &&
              (!runnable || !debugSupported || running || suiteRunning || verifying),
            onSelect: () => {
              if (mode !== 'debug') onEnterDebugMode();
            },
          },
        ] satisfies RunMenuEntry[])
      : []),
    ...(guideOffered
      ? ([
          {
            kind: 'radio',
            id: 'w-guide',
            label: 'Guided typing',
            ariaLabel: 'Guided typing workspace',
            hint: 'Type the solution for rhythm and recall',
            icon: <Keyboard />,
            locked: problemLocked,
            checked: mode === 'guide',
            disabled: mode !== 'guide' && (running || suiteRunning || verifying),
            onSelect: onEnterGuidedTyping,
          },
        ] satisfies RunMenuEntry[])
      : []),
  ];

  if (puzzleSupported) {
    workspaceEntries.push({
      kind: 'radio',
      id: 'w-puzzle',
      label: 'Assemble puzzle',
      ariaLabel: 'Assemble puzzle workspace',
      hint: 'Rebuild the solution from shuffled blocks',
      icon: <Puzzle />,
      locked: problemLocked,
      checked: mode === 'puzzle',
      disabled: mode !== 'puzzle' && (running || suiteRunning || verifying),
      onSelect: onEnterPuzzleMode,
    });
    for (const drill of PUZZLE_DRILLS) {
      const Icon = DRILL_ICON[drill.id];
      workspaceEntries.push({
        kind: 'radio',
        id: `w-puzzle-${drill.id}`,
        indent: true,
        label: drill.label,
        ariaLabel: `${drill.label} puzzle`,
        hint: drill.hint,
        icon: <Icon />,
        locked: problemLocked,
        checked: mode === 'puzzle' && puzzleDrill === drill.id,
        disabled: running || suiteRunning || verifying,
        onSelect: () => {
          setPuzzleDrill(drill.id);
          if (mode !== 'puzzle') onEnterPuzzleMode();
        },
      });
    }
  }

  const menuEntries: RunMenuEntry[] = workspaceEntries;

  const modeChip =
    mode === 'code' ? null : (
      <button
        type="button"
        className={cn('tal-run__mode-chip', nodeText['2xs'])}
        data-mode={mode}
        aria-label={`Leave ${mode === 'guide' ? 'guided typing' : mode} and return to the code workspace`}
        onClick={onEnterCodeMode}
      >
        {mode === 'debug' ? (
          <Bug className="h-3 w-3" aria-hidden />
        ) : mode === 'guide' ? (
          <Keyboard className="h-3 w-3" aria-hidden />
        ) : (
          <Puzzle className="h-3 w-3" aria-hidden />
        )}
        <span>{mode === 'debug' ? 'Debug' : mode === 'guide' ? 'Guided typing' : 'Puzzle'}</span>
        <X className="h-3 w-3" aria-hidden />
      </button>
    );

  return (
    <header className="tal-run__bar">
      <div className="tal-run__bar-actions" role="toolbar" aria-label="Run controls">
        {codeMode ? (
          <div className="tal-run__launch">
            {/* No Tooltip inside this group: its overflow:hidden (corner clipping) would
                clip the bubble, and .tal-run__launch styling expects direct children. */}
            <button
              type="button"
              className={cn(RUN_BTN, nodeText.xs, 'tal-run__run-button')}
              aria-label={
                coolingDown
                  ? 'Run code, paused by the code runner'
                  : runLocked
                    ? runNeedsSignIn
                      ? 'Run code on LinearBits, sign in to continue'
                      : 'Run code, requires Pro'
                    : !runnable && runDisabledReason
                      ? runDisabledReason
                      : runCostLabel
                        ? `Run code, ${runCostLabel}`
                        : runQuotaLabel
                          ? `Run code, ${runQuotaLabel}`
                          : 'Run code'
              }
              title={!runnable ? runDisabledReason : runCostHint}
              aria-description={
                coolingDown
                  ? `The code runner asked us to wait. Runs resume in ${countLabel(cooldownSeconds, 'second')}.`
                  : undefined
              }
              disabled={!runnable || running || suiteRunning || verifying || coolingDown}
              onClick={onTriggerRun}
            >
              {running ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ProLockGlyph locked={runLocked}>
                  <Play className="h-3.5 w-3.5 fill-current" />
                </ProLockGlyph>
              )}
              {coolingDown ? `Retry in ${cooldownSeconds}s` : running ? 'Running' : 'Run'}
              {runLocked ? (
                <span className="tal-run__pro-chip" aria-hidden>
                  {runNeedsSignIn ? 'Sign in' : 'Pro'}
                </span>
              ) : coolingDown ? null : (
                <kbd>⌘↵</kbd>
              )}
              {runCostLabel && !coolingDown ? (
                <span
                  className="inline-flex items-center gap-0.5 tabular-nums opacity-80"
                  title={`Each run ${runCostLabel}`}
                  aria-hidden
                >
                  <Coins className="h-3 w-3" />
                  {runTokenCost}
                </span>
              ) : runQuotaLabel && !coolingDown && !runLocked ? (
                <span
                  className="tal-run__quota-chip tabular-nums opacity-80"
                  data-testid="run-quota-chip"
                  aria-hidden
                >
                  {runQuotaLabel.replace(/ runs? left today$/, '')}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              className={cn(
                RUN_BTN,
                nodeText['2xs'],
                'tal-run__suite-button',
                suiteRunning && 'tal-run__suite-button--stop',
              )}
              disabled={
                !suiteRunning &&
                (!runnable || running || verifying || coolingDown || canonicalCaseCount === 0)
              }
              aria-label={
                suiteRunning
                  ? 'Stop test suite after the current testcase'
                  : runLocked
                    ? runNeedsSignIn
                      ? 'Run all testcases on LinearBits, sign in to continue'
                      : 'Run all testcases, requires Pro'
                    : !runnable && runDisabledReason
                      ? runDisabledReason
                      : canonicalCaseCount > 0
                        ? // The price is spoken only on the branch that actually
                          // spends, and only when a run is possible — announcing a
                          // cost while the button is disabled or the viewer is on
                          // an unlimited plan would be quoting a charge nobody is
                          // about to pay. The whole suite is one execution, so
                          // this is one token, not one per case.
                          `Run all testcases (⌘⇧ Enter)${
                            runCostLabel && runnable && !coolingDown ? `, ${runCostLabel}` : ''
                          }`
                        : NO_CHECKS_LABEL
              }
              title={!runnable && !suiteRunning ? runDisabledReason : undefined}
              aria-description={
                !suiteRunning && canonicalCaseCount === 0 ? NO_CHECKS_HINT : undefined
              }
              onClick={() => {
                if (suiteRunning) onCancelSuite();
                else void onTriggerRunAll();
              }}
            >
              {suiteRunning ? (
                <Square className="h-3 w-3 fill-current" />
              ) : (
                <ProLockGlyph locked={runLocked}>
                  <ListChecks className="h-3 w-3" />
                </ProLockGlyph>
              )}
              {suiteRunning
                ? `Stop ${suiteReport?.cases.length ?? 0}/${canonicalCaseCount}`
                : canonicalCaseCount > 0
                  ? `All ${canonicalCaseCount}`
                  : 'No checks'}
            </button>
            {onSubmit ? (
              <button
                type="button"
                className={cn(RUN_BTN, nodeText['2xs'])}
                aria-label={
                  submitLocked
                    ? 'Submit for verified grading, requires Pro'
                    : 'Submit for verified grading'
                }
                title={
                  submitLimitReached
                    ? 'Your hosted runs are used'
                    : 'Verify against the hosted judge. Uses one hosted run.'
                }
                disabled={running || suiteRunning || verifying || coolingDown || submitLimitReached}
                onClick={onSubmit}
              >
                <ProLockGlyph locked={submitLocked}>
                  <ListChecks className="h-3 w-3" />
                </ProLockGlyph>
                Submit
              </button>
            ) : null}
            <RunMenuButton
              label="More run options"
              entries={menuEntries}
              triggerClassName="tal-run__launch-more"
            />
          </div>
        ) : (
          <div className="tal-run__launch tal-run__launch--mode">
            {modeChip}
            <RunMenuButton
              label="More run options"
              entries={menuEntries}
              triggerClassName="tal-run__launch-more"
            />
          </div>
        )}

        <div className="tal-run__bar-status">
          {verifying ? (
            <span
              className={cn('tal-run__status', nodeText['2xs'])}
              role="status"
              aria-live="polite"
            >
              <Loader2 className="h-3 w-3 animate-spin" />
              Verifying
            </span>
          ) : null}
          {codeMode && independentMode ? (
            <Tooltip
              label="You are writing your own solution — runs can count for completion."
              side="bottom"
            >
              <span
                className={cn('tal-run__status', nodeText['2xs'], 'tal-run__status--good')}
                aria-label="Independent attempt active"
              >
                <Sparkles className="h-3 w-3" />
                Recall
              </span>
            </Tooltip>
          ) : null}
        </div>

        <div className="tal-run__bar-trail">
          {variants.length > 1 ? (
            <label className="tal-run__select-wrap">
              <span className="sr-only">Solution method</span>
              <Braces className="h-3 w-3" aria-hidden />
              <select
                value={active}
                onChange={(event) => setActive(Number(event.target.value))}
                className={cn('tal-run__select', nodeText['2xs'])}
                aria-label="Solution method"
              >
                {variants.map((variant, index) => (
                  <option key={codeVariantIdentity(variant, index)} value={index}>
                    {codeVariantDisplayLabel(variant, index)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className={cn('tal-run__language', nodeText['2xs'])}>{lang}</span>
          )}
          {proSolutionLanguages?.length ? (
            <ProSolutionLanguageGate languages={proSolutionLanguages} />
          ) : null}
          {!guidedTyping ? (
            <Tooltip label={timerRunning ? 'Pause timer' : 'Start timer'} side="bottom">
              <button
                type="button"
                className={cn('tal-run__status tal-run__timer', nodeText['2xs'])}
                aria-label={timerRunning ? 'Pause timer' : 'Start timer'}
                aria-pressed={timerRunning}
                onClick={() => setTimerRunning(!timerRunning)}
              >
                <Timer className="h-3 w-3" aria-hidden />
                {timerLabel}
              </button>
            </Tooltip>
          ) : null}
          {editorTools}
          {focusMode ? (
            <Tooltip label="Exit focus mode (Esc)" side="bottom">
              <button
                type="button"
                className={cn(
                  CTRL_BTN,
                  nodeText['2xs'],
                  'tal-run__focus-toggle',
                  'tal-run__control--active',
                )}
                aria-label="Exit focus mode"
                aria-pressed={true}
                onClick={onToggleFocusMode}
              >
                <Minimize2 className="h-3 w-3" aria-hidden />
                Exit
              </button>
            </Tooltip>
          ) : null}
        </div>
      </div>
      {studyTools}
    </header>
  );
}
