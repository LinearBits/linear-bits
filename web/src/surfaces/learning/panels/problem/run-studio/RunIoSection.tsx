import { memo, useMemo, type ReactNode } from 'react';
import {
  CheckIcon,
  ChevronDownIcon,
  Columns2Icon,
  CopyIcon,
  EraserIcon,
  FileDownIcon,
  InfoIcon,
  Loader2Icon,
  Maximize2Icon,
  Minimize2Icon,
  PanelBottomIcon,
  PlusIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { nodeText } from '@linearbits/design/ui/typography';
import { RunCaseList, type RunCaseKind, type RunCaseRowModel } from './RunCaseConsole';
import { RunInputPane } from './RunInputPane';
import { inspectorTabs, RunInspectorTabs, type RunConsoleTab } from './RunInspectorTabs';
import type { RunConsolePlacement } from './runWorkspaceLayout';
import {
  isShapeOnlyCase,
  isWithheldCase,
  CUSTOM_CASE_ID,
  type RunTestCase,
  type SuiteReport,
} from './runStudioShared';
import {
  MAX_SAVED_CASES,
  savedCaseMatches,
  savedCaseRowId,
  type RunSavedCase,
  type RunSavedCasesApi,
} from './useRunSavedCases';

export type { RunConsoleTab } from './RunInspectorTabs';

/** Colour of the always-visible verdict pill in the console head. */
export type RunConsoleTone = 'idle' | 'busy' | 'ok' | 'bad';

const TONE_ICON: Record<RunConsoleTone, typeof CheckIcon | null> = {
  idle: null,
  busy: Loader2Icon,
  ok: CheckIcon,
  bad: TriangleAlertIcon,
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
  /** The case whose own run just failed; a suite answers for itself. */
  failedCaseId: string | null,
  saved: { cases: readonly RunSavedCase[]; activeId: string | null; matches: boolean | null },
): RunCaseRowModel[] {
  const suiteById = suiteReport
    ? new Map(suiteReport.cases.map((item) => [item.testCase.id, item]))
    : null;
  const rows = testCases.map((testCase): RunCaseRowModel => {
    const suiteCase = suiteById?.get(testCase.id);
    const failed = suiteCase?.passed === false || testCase.id === failedCaseId;
    const passed = !failed && (passedCaseIds.has(testCase.id) || suiteCase?.passed === true);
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
  const savedRows = saved.cases.map((item): RunCaseRowModel => {
    const matches = item.id === saved.activeId ? saved.matches : null;
    return {
      id: savedCaseRowId(item.id),
      label: item.name || 'Untitled case',
      kind: 'custom',
      status: matches === null ? 'idle' : matches ? 'passed' : 'failed',
    };
  });
  return [
    ...rows,
    ...savedRows,
    { id: CUSTOM_CASE_ID, label: 'Custom', kind: 'custom', status: 'idle' },
  ];
}

const NO_SAVED: readonly RunSavedCase[] = [];

/**
 * The run console: the instrument under (or beside) the editor on the Run stage.
 *
 * The head holds every case in view and the verdict; below it, the JSON the next
 * run will use sits next to a tabbed inspector (result, debug trace, coach). The
 * verdict stays visible from every tab — and on the folded console — so "did it
 * pass?" never depends on which pane is open.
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
  savedCases = null,
  runOutput = null,
  placement = 'bottom',
  onPlacementChange,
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
  /** The learner's kept cases; null where the host does not offer them. */
  savedCases?: RunSavedCasesApi | null;
  /** Clean stdout of the single run on screen, for comparing with a kept case. */
  runOutput?: string | null;
  placement?: RunConsolePlacement;
  /** Omitted where there is no room for the console beside the editor. */
  onPlacementChange?: ((placement: RunConsolePlacement) => void) | undefined;
}) {
  const saved = savedCases?.active ?? null;
  const savedMatches = saved ? savedCaseMatches(saved.expected, runOutput) : null;
  const keptCases = savedCases?.cases ?? NO_SAVED;
  const savedId = saved?.id ?? null;
  const failedCaseId = !suiteReport && tone === 'bad' ? caseId : null;
  const rows = useMemo(
    () =>
      caseRows(testCases, passedCaseIds, suiteReport, failedCaseId, {
        cases: keptCases,
        activeId: savedId,
        matches: savedMatches,
      }),
    [failedCaseId, keptCases, passedCaseIds, savedId, savedMatches, suiteReport, testCases],
  );
  const selectedRowId = saved ? savedCaseRowId(saved.id) : caseId;
  const selectRow = savedCases?.select ?? selectCase;
  const inputPanelId = `run-case-input-${problemId}`;

  const ToneIcon = TONE_ICON[tone];
  const tabs = inspectorTabs({ debugAvailable, coachAvailable });
  const activeTab = tabs.some((entry) => entry.id === tab) ? tab : 'result';

  const verdict = (
    <span className={cn('tal-run__io-verdict', nodeText['2xs'])} data-tone={tone} role="status">
      {ToneIcon ? (
        <ToneIcon
          className={cn('h-3 w-3 shrink-0', tone === 'busy' && 'animate-spin')}
          aria-hidden
        />
      ) : null}
      <strong>{resultStatus}</strong>
      <em>{selectedCase?.label ?? (saved ? saved.name || 'Untitled case' : 'Custom')}</em>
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
      <div className="tal-run__io-head nodrag nowheel">
        <button
          tabIndex={0}
          type="button"
          className={cn('tal-run__io-toggle', nodeText['2xs'])}
          aria-label="Testcases & results"
          aria-expanded={ioOpen}
          onClick={() => setIoOpen((open) => !open)}
        >
          <ChevronDownIcon className={cn(!ioOpen && '-rotate-90')} aria-hidden />
          Testcases
        </button>
        {ioOpen ? (
          <div className="tal-run__case-strip">
            <RunCaseList
              mode="tablist"
              dropdown={false}
              ariaLabel="Input testcases"
              cases={rows}
              selectedId={selectedRowId}
              onSelect={selectRow}
              controls={inputPanelId}
            />
            {savedCases ? (
              <Tooltip
                label={
                  savedCases.full
                    ? `You can keep ${MAX_SAVED_CASES} testcases per problem`
                    : 'Keep this input as a testcase'
                }
                side="top"
              >
                <button
                  tabIndex={savedCases.full ? -1 : 0}
                  type="button"
                  className="tal-run__case-add"
                  aria-label="Add testcase"
                  disabled={savedCases.full}
                  onClick={savedCases.add}
                >
                  <PlusIcon aria-hidden />
                  <span>Add</span>
                </button>
              </Tooltip>
            ) : null}
          </div>
        ) : (
          <RunCaseList
            ariaLabel="Testcase selector"
            cases={rows}
            selectedId={selectedRowId}
            onSelect={(id) => {
              selectRow(id);
              setIoOpen(() => true);
            }}
          />
        )}
        {verdict}
        {ioOpen ? (
          <div className="tal-run__io-actions">
            {onPlacementChange ? (
              <button
                tabIndex={0}
                type="button"
                aria-label={
                  placement === 'right'
                    ? 'Move console below the editor'
                    : 'Move console beside the editor'
                }
                title={placement === 'right' ? 'Dock below' : 'Dock beside'}
                onClick={() => onPlacementChange(placement === 'right' ? 'bottom' : 'right')}
              >
                {placement === 'right' ? (
                  <PanelBottomIcon aria-hidden />
                ) : (
                  <Columns2Icon aria-hidden />
                )}
              </button>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              aria-label={ioExpanded ? 'Compact testcase panel' : 'Expand testcase panel'}
              title={ioExpanded ? 'Compact testcase panel' : 'Expand testcase panel'}
              onClick={() => setIoExpanded((expanded) => !expanded)}
            >
              {ioExpanded ? <Minimize2Icon aria-hidden /> : <Maximize2Icon aria-hidden />}
            </button>
            <button
              tabIndex={0}
              type="button"
              aria-label="Collapse testcase panel"
              title="Collapse testcase panel"
              onClick={() => setIoOpen(() => false)}
            >
              <ChevronDownIcon aria-hidden />
            </button>
          </div>
        ) : null}
      </div>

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
              <InfoIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
              <span>
                Practice problem — no case here can verify a specific correct answer, so runs are
                checked for shape at most and completion isn’t tracked.
              </span>
            </div>
          ) : null}

          <div className="tal-run__io-grid" data-input-open={inputOpen}>
            <RunInputPane
              panelId={inputPanelId}
              problemId={problemId}
              kind={selectedCase ? runCaseKindOf(selectedCase) : 'custom'}
              selectedCase={selectedCase}
              saved={saved}
              savedMatches={savedMatches}
              inputText={selectedInputText}
              onInputChange={savedCases?.changeInput ?? onCustomChange}
              onUpdateSaved={savedCases?.update}
              onRemoveSaved={savedCases?.remove}
              open={inputOpen}
              setOpen={setInputOpen}
              labInput={labInput}
              onLabPick={savedCases?.pickLab ?? onLabPick}
            />
            <div className="tal-run__output">
              <div className="tal-run__pane-head">
                <RunInspectorTabs tabs={tabs} active={activeTab} onSelect={setTab} />
                {/* No Tooltip wrappers: `.tal-run__io-actions > button` styling
                    requires the buttons as direct children. */}
                {hasOutput ? (
                  <div className="tal-run__io-actions">
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label="Copy run output"
                      title="Copy output"
                      onClick={onCopyOutput}
                    >
                      {outputCopied ? <CheckIcon className="text-good" /> : <CopyIcon />}
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label="Copy a Markdown run report (code + input + result)"
                      title="Copy run report"
                      onClick={onCopyMarkdown}
                    >
                      {markdownCopied ? <CheckIcon className="text-good" /> : <FileDownIcon />}
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label="Clear run output"
                      title="Clear output"
                      onClick={onClearOutput}
                    >
                      <EraserIcon />
                    </button>
                  </div>
                ) : null}
              </div>
              <div
                role="tabpanel"
                id={`run-console-panel-${activeTab}`}
                aria-labelledby={`run-console-tab-${activeTab}`}
                className="tal-run__console-panel"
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
