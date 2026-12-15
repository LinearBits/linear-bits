import { memo, useMemo, type ReactNode } from 'react';
import {
  Bot,
  Braces,
  Bug,
  Check,
  ChevronDown,
  Copy,
  Eye,
  FileDown,
  FlaskConical,
  Info,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  TerminalSquare,
  TriangleAlert,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { nodeText } from '@linearbits/design/ui/typography';
import { CaseLabPopover } from './CaseLabPopover';
import {
  RUN_CASE_KIND_LABEL,
  RunCaseList,
  type RunCaseKind,
  type RunCaseRowModel,
} from './RunCaseConsole';
import { RunStudioFooter } from './RunStudioFooter';
import {
  displayOutput,
  isShapeOnlyCase,
  isWithheldCase,
  CUSTOM_CASE_ID,
  type RunTestCase,
  type SuiteReport,
} from './runStudioShared';

/** Which inspector the console's lower half is showing. */
export type RunConsoleTab = 'result' | 'debug' | 'coach';

/** Colour of the always-visible verdict pill in the console head. */
export type RunConsoleTone = 'idle' | 'busy' | 'ok' | 'bad';

const TONE_ICON: Record<RunConsoleTone, typeof Check | null> = {
  idle: null,
  busy: Loader2,
  ok: Check,
  bad: TriangleAlert,
};

/** What kind of case a visible test case is, in the console's vocabulary. */
function runCaseKindOf(testCase: RunTestCase): RunCaseKind {
  if (isWithheldCase(testCase)) return 'held-out';
  return testCase.runnerCase !== undefined ? 'check' : 'example';
}

function caseRows(
  testCases: RunTestCase[],
  passedCaseIds: ReadonlySet<string>,
  suiteReport: SuiteReport | null,
): RunCaseRowModel[] {
  const suiteById = suiteReport
    ? new Map(suiteReport.cases.map((item) => [item.testCase.id, item]))
    : null;
  const rows = testCases.map((testCase): RunCaseRowModel => {
    const suiteCase = suiteById?.get(testCase.id);
    const passed = passedCaseIds.has(testCase.id) || suiteCase?.passed === true;
    const failed = suiteCase?.passed === false;
    return {
      id: testCase.id,
      label: testCase.label,
      detail: testCase.detail,
      kind: runCaseKindOf(testCase),
      status: passed ? (isShapeOnlyCase(testCase) ? 'ran' : 'passed') : failed ? 'failed' : 'idle',
      // Only a per-case run produced a per-case number; a combined suite
      // run has one measurement for the whole program.
      ms:
        suiteCase && suiteReport?.measurement === 'per-case'
          ? Math.round(suiteCase.result.timeMs)
          : null,
    };
  });
  return [...rows, { id: CUSTOM_CASE_ID, label: 'Custom', kind: 'custom', status: 'idle' }];
}

/**
 * The run console: the instrument under the editor on the Run stage.
 *
 * One surface. The command row holds the cases and the verdict; the workbench
 * is the JSON the next run will use beside a tabbed inspector (result, debug
 * trace, coach); the dock is the toggle that folds the console away plus the
 * spine's next stage. The verdict pill stays visible from every tab — and on
 * the collapsed dock — so "did it pass?" never depends on which pane is open.
 */
export const RunIoSection = memo(function RunIoSection({
  problemId,
  variant = 'drawer',
  ioOpen,
  setIoOpen,
  ioExpanded,
  setIoExpanded,
  inputOpen,
  setInputOpen,
  tab,
  setTab,
  debugAvailable,
  coachAvailable,
  narrowBody,
  resultStatus,
  tone,
  testCases,
  completionTracked,
  caseId,
  selectCase,
  passedCaseIds,
  suiteReport,
  selectedCase,
  selectedInputText,
  onCustomChange,
  labInput,
  onLabPick,
  hasOutput,
  outputCopied,
  onCopyOutput,
  markdownCopied,
  onCopyMarkdown,
  onClearOutput,
  resultsPane,
  debugPane,
  coachPane,
}: {
  problemId: string;
  variant?: 'drawer' | 'sidebar';
  ioOpen: boolean;
  setIoOpen: (update: (open: boolean) => boolean) => void;
  ioExpanded: boolean;
  setIoExpanded: (update: (expanded: boolean) => boolean) => void;
  /** The input half collapses so a long result can use the whole column. */
  inputOpen: boolean;
  setInputOpen: (update: (open: boolean) => boolean) => void;
  tab: RunConsoleTab;
  setTab: (tab: RunConsoleTab) => void;
  /** Debug is only offered on languages whose traces this runner can record. */
  debugAvailable: boolean;
  /**
   * Whether the Coach pane has anything to show. While `ai_coach` is dark the
   * tab stays hidden so it never opens onto an empty panel.
   */
  coachAvailable: boolean;
  narrowBody: boolean;
  resultStatus: string;
  tone: RunConsoleTone;
  testCases: RunTestCase[];
  /**
   * Whether at least one graded case (held-out included) carries a real
   * expectation — the exact condition the completion latch uses. False renders
   * the practice-only note.
   */
  completionTracked: boolean;
  caseId: string;
  selectCase: (id: string) => void;
  passedCaseIds: ReadonlySet<string>;
  suiteReport: SuiteReport | null;
  selectedCase: RunTestCase | null;
  selectedInputText: string;
  onCustomChange: (value: string) => void;
  labInput: unknown;
  onLabPick: (value: unknown) => void;
  hasOutput: boolean;
  outputCopied: boolean;
  onCopyOutput: () => void;
  markdownCopied: boolean;
  onCopyMarkdown: () => void;
  onClearOutput: () => void;
  resultsPane: ReactNode;
  debugPane: ReactNode;
  coachPane: ReactNode;
}) {
  const selectedOutcome =
    selectedCase?.expected !== undefined
      ? { label: 'Expected output', value: selectedCase.expected }
      : selectedCase?.workedOutcome !== undefined
        ? { label: 'Worked-example outcome', value: selectedCase.workedOutcome }
        : null;

  const rows = useMemo(
    () => caseRows(testCases, passedCaseIds, suiteReport),
    [passedCaseIds, suiteReport, testCases],
  );
  const selectedKind: RunCaseKind = selectedCase ? runCaseKindOf(selectedCase) : 'custom';
  const inputPanelId = `run-case-input-${problemId}`;

  const ToneIcon = TONE_ICON[tone];
  const tabs: {
    id: RunConsoleTab;
    label: string;
    ariaLabel: string;
    icon: ReactNode;
    hidden?: boolean;
  }[] = [
    {
      id: 'result',
      label: 'Result',
      ariaLabel: 'Result',
      icon: <TerminalSquare className="h-3 w-3" aria-hidden />,
    },
    {
      id: 'debug',
      label: 'Debug',
      ariaLabel: 'Debug',
      icon: <Bug className="h-3 w-3" aria-hidden />,
      hidden: !debugAvailable,
    },
    {
      id: 'coach',
      label: 'Coach',
      ariaLabel: 'Coach',
      icon: <Bot className="h-3 w-3" aria-hidden />,
      hidden: !coachAvailable,
    },
  ];
  const visibleTabs = tabs.filter((entry) => !entry.hidden);
  const activeTab = visibleTabs.some((entry) => entry.id === tab) ? tab : 'result';

  const toggle = (
    <button
      type="button"
      className={cn('tal-run__io-toggle', nodeText['2xs'])}
      aria-label="Testcases & results"
      aria-expanded={ioOpen}
      onClick={() => setIoOpen((open) => !open)}
    >
      <ChevronDown
        className={cn(
          'h-3.5 w-3.5 shrink-0 transition-transform duration-200',
          !ioOpen && '-rotate-90',
        )}
      />
      <FlaskConical className="h-3.5 w-3.5 shrink-0" />
      <span>Testcases</span>
      <span className="tal-run__dock-count">{testCases.length}</span>
    </button>
  );

  const verdict = (
    <span className={cn('tal-run__io-verdict', nodeText['2xs'])} data-tone={tone} role="status">
      {ToneIcon ? (
        <ToneIcon
          className={cn('h-3 w-3 shrink-0', tone === 'busy' && 'animate-spin')}
          aria-hidden
        />
      ) : null}
      <strong>{resultStatus}</strong>
      <em>{selectedCase?.label ?? 'Custom'}</em>
    </span>
  );

  return (
    <section
      className={cn(
        'tal-run__io flex shrink-0 overflow-hidden flex-col',
        variant !== 'sidebar' && 'border-t border-edge',
        variant === 'sidebar' && 'tal-run__io--sidebar',
        ioOpen && (ioExpanded ? 'tal-run__io--expanded' : 'tal-run__io--compact'),
        !ioOpen && 'tal-run__io--collapsed',
      )}
      aria-label="Testcase runner"
      data-variant={variant}
      data-open={ioOpen}
    >
      <RunStudioFooter className={cn(!ioOpen && 'tal-run__io-dock')}>
        <div className="tal-run__io-dock-lead">
          {toggle}
          <RunCaseList
            mode={ioOpen ? 'tablist' : 'listbox'}
            ariaLabel={ioOpen ? 'Input testcases' : 'Testcase selector'}
            cases={rows}
            selectedId={caseId}
            onSelect={(id) => {
              selectCase(id);
              if (!ioOpen) setIoOpen(() => true);
            }}
            controls={ioOpen ? inputPanelId : undefined}
          />
          {!ioOpen ? verdict : null}
        </div>
        {ioOpen ? (
          <>
            <div className="tal-run__console-tabs" role="tablist" aria-label="Run inspector">
              {visibleTabs.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="tab"
                  id={`run-console-tab-${entry.id}`}
                  aria-selected={activeTab === entry.id}
                  aria-controls={`run-console-panel-${entry.id}`}
                  tabIndex={activeTab === entry.id ? 0 : -1}
                  aria-label={entry.ariaLabel}
                  data-console-tab={entry.id}
                  className={cn(
                    'tal-run__console-tab',
                    activeTab === entry.id && 'tal-run__console-tab--active',
                  )}
                  onClick={() => setTab(entry.id)}
                  onKeyDown={(event) => {
                    const delta =
                      event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                    if (!delta) return;
                    event.preventDefault();
                    const index = visibleTabs.findIndex((item) => item.id === activeTab);
                    const next =
                      visibleTabs[(index + delta + visibleTabs.length) % visibleTabs.length];
                    if (next) {
                      setTab(next.id);
                      event.currentTarget.parentElement
                        ?.querySelector<HTMLElement>(`[data-console-tab="${next.id}"]`)
                        ?.focus();
                    }
                  }}
                >
                  {entry.icon}
                  <span>{entry.label}</span>
                </button>
              ))}
            </div>
            {verdict}
            {/* No Tooltip wrappers: `.tal-run__io-actions > button` styling and its
                container-query compaction require the buttons as direct children. */}
            <div className="tal-run__io-actions">
              {hasOutput ? (
                <>
                  <button type="button" aria-label="Copy run output" onClick={onCopyOutput}>
                    {outputCopied ? (
                      <Check className="h-3 w-3 text-good" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {!narrowBody && (outputCopied ? 'Copied' : 'Copy')}
                  </button>
                  <button
                    type="button"
                    aria-label="Copy a Markdown run report (code + input + result)"
                    onClick={onCopyMarkdown}
                  >
                    {markdownCopied ? (
                      <Check className="h-3 w-3 text-good" />
                    ) : (
                      <FileDown className="h-3 w-3" />
                    )}
                    {!narrowBody && (markdownCopied ? 'Copied' : 'Report')}
                  </button>
                  <button type="button" aria-label="Clear run output" onClick={onClearOutput}>
                    <RotateCcw className="h-3 w-3" />
                    {!narrowBody && 'Clear'}
                  </button>
                </>
              ) : null}
              <button
                type="button"
                aria-label={ioExpanded ? 'Compact testcase panel' : 'Expand testcase panel'}
                title={ioExpanded ? 'Compact testcase panel' : 'Expand testcase panel'}
                onClick={() => setIoExpanded((expanded) => !expanded)}
              >
                {ioExpanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
              </button>
              <button
                type="button"
                aria-label="Collapse testcase panel"
                title="Collapse testcase panel"
                className="tal-run__io-action-collapse"
                onClick={() => setIoOpen(() => false)}
              >
                <ChevronDown className="h-3.5 w-3.5" />
                {!narrowBody && <span>Collapse</span>}
              </button>
            </div>
          </>
        ) : null}
      </RunStudioFooter>

      {ioOpen ? (
        <div className="tal-run__io-main">
          {/* Said BEFORE the first run, not only after: a learner deciding where
              to invest should know a green suite here cannot mark the problem
              solved. Derived from the SAME graded set as suiteIsAccepted (held-out
              cases included), so this note and the latch can never contradict. */}
          {!completionTracked ? (
            <div
              className={cn('tal-run__practice-note', nodeText['2xs'])}
              data-testid="run-practice-only-note"
            >
              <Info className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
              <span>
                Practice problem — no case here can verify a specific correct answer, so runs are
                checked for shape at most and completion isn’t tracked.
              </span>
            </div>
          ) : null}

          <div className="tal-run__io-grid min-h-0 flex-1" data-input-open={inputOpen}>
            <div
              id={inputPanelId}
              role="tabpanel"
              aria-label={selectedCase ? `${selectedCase.label} input` : 'Your input'}
              className="tal-run__input flex min-h-0 min-w-0 flex-col"
              data-kind={selectedKind}
            >
              <div className="tal-run__pane-head">
                <button
                  type="button"
                  className="tal-run__pane-head-toggle"
                  aria-label={inputOpen ? 'Collapse the input pane' : 'Expand the input pane'}
                  aria-expanded={inputOpen}
                  onClick={() => setInputOpen((open) => !open)}
                >
                  <ChevronDown
                    className={cn(
                      'h-3 w-3 shrink-0 transition-transform',
                      !inputOpen && '-rotate-90',
                    )}
                    aria-hidden
                  />
                  <Braces className="h-3 w-3" aria-hidden />
                  Input
                  <small>JSON</small>
                </button>
                <div className="tal-run__pane-head-trail">
                  <em className="tal-run__case-kind" data-kind={selectedKind}>
                    {RUN_CASE_KIND_LABEL[selectedKind]}
                  </em>
                  <span className="tal-run__pane-head-detail">
                    {selectedCase ? selectedCase.detail : 'Not an official case — never graded'}
                  </span>
                  <CaseLabPopover key={problemId} input={labInput} onPick={onLabPick} />
                  <div className="tal-run__expected-peek">
                    <button
                      type="button"
                      className="tal-run__expected-peek-btn"
                      // The visible label is "Output"; the accessible name said
                      // "Show expected output" / "No output guidance", so the two
                      // named different things.
                      aria-label={
                        selectedOutcome
                          ? `Output — show ${selectedOutcome.label.toLowerCase()}`
                          : 'Output — nothing to show'
                      }
                      disabled={!selectedOutcome}
                    >
                      <Eye className="h-3 w-3" aria-hidden />
                      Output
                    </button>
                    {selectedOutcome ? (
                      <div className="tal-run__expected-peek-panel" role="tooltip">
                        <span className="tal-run__result-label">{selectedOutcome.label}</span>
                        <pre className="tal-run__result-value">
                          {displayOutput(selectedOutcome.value)}
                        </pre>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
              {inputOpen ? (
                <textarea
                  value={selectedInputText}
                  onChange={(event) => onCustomChange(event.target.value)}
                  readOnly={selectedCase !== null}
                  spellCheck={false}
                  placeholder={'{\n  "nums": [2, 7, 11, 15],\n  "target": 9\n}'}
                  className={cn(
                    'ws-scroll min-h-0 flex-1 resize-none bg-transparent px-3 py-2 font-mono text-ink outline-none placeholder:text-ink3/70',
                    selectedCase && 'cursor-default text-ink2',
                  )}
                  style={{ fontSize: 'var(--fs-xs, 12px)' }}
                  aria-label={selectedCase ? 'Selected testcase input' : 'Custom testcase input'}
                />
              ) : null}
            </div>
            <div className="tal-run__output flex min-h-0 min-w-0 flex-col">
              <div
                role="tabpanel"
                id={`run-console-panel-${activeTab}`}
                aria-labelledby={`run-console-tab-${activeTab}`}
                className="tal-run__console-panel flex min-h-0 flex-1 flex-col"
              >
                {activeTab === 'result' ? resultsPane : null}
                {activeTab === 'debug' ? debugPane : null}
                {activeTab === 'coach' ? coachPane : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
});
