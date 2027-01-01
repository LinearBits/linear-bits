import { PlusIcon, SearchIcon, SparklesIcon } from 'lucide-react';
import { CANONICAL_INTERVIEW_STUBS } from '@/store/persistence/canonicalInterviewStubs';
import { RunCaseTrio } from '@/surfaces/learning/panels/problem/run-studio/RunCaseConsole';
import type { ProblemDetectionResult, ProblemDifficulty } from './detectProblem';
import type { DetectedTestCase } from './detectTestCases';

function difficultyBadgeColor(diff: ProblemDifficulty) {
  switch (diff) {
    case 'Easy':
      return 'border-good/30 bg-good/15 text-good';
    case 'Medium':
      return 'border-warn/30 bg-warn/15 text-warn';
    case 'Hard':
      return 'border-bad/30 bg-bad/15 text-bad';
  }
}

interface ImportPreviewProblem {
  readonly id: string;
  readonly title: string;
  readonly difficulty: ProblemDifficulty;
  readonly pattern: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly confidence: number;
  readonly source: NonNullable<ProblemDetectionResult['primaryMatch']>['source'] | 'catalog';
}

interface ImportProblemPreviewProps {
  currentProblem: ImportPreviewProblem | null;
  selectedProblemId: string | null;
  detectedMethodName: string | null;
  detectedClassName: string | null;
  isSearchingProblem: boolean;
  problemSearchQuery: string;
  testCases: DetectedTestCase[];
  addingCustomCase: boolean;
  customInput: string;
  customExpected: string;
  destination: 'new_tab' | 'current_tab';
  currentScratchTitle: string | undefined;
  onToggleSearch: () => void;
  onProblemSearchQueryChange: (q: string) => void;
  onSelectProblem: (id: string) => void;
  onToggleAddCustomCase: () => void;
  onCustomInputChange: (val: string) => void;
  onCustomExpectedChange: (val: string) => void;
  onAddCustomCase: () => void;
  onToggleCase: (id: string) => void;
  onDestinationChange: (dest: 'new_tab' | 'current_tab') => void;
}

export function ImportProblemPreview({
  currentProblem,
  selectedProblemId,
  detectedMethodName,
  detectedClassName,
  isSearchingProblem,
  problemSearchQuery,
  testCases,
  addingCustomCase,
  customInput,
  customExpected,
  destination,
  currentScratchTitle,
  onToggleSearch,
  onProblemSearchQueryChange,
  onSelectProblem,
  onToggleAddCustomCase,
  onCustomInputChange,
  onCustomExpectedChange,
  onAddCustomCase,
  onToggleCase,
  onDestinationChange,
}: ImportProblemPreviewProps) {
  return (
    <div className="scratch-import-preview-col">
      {/* Detected Problem Card */}
      <div className="rounded-lg border border-edge/80 bg-panel/60 p-3.5 backdrop-blur-sm">
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-2xs font-semibold uppercase tracking-wider text-ink3">
              Problem Match
            </span>
            {currentProblem ? (
              <span className="scratch-detect-badge bg-accent/15 border border-accent/30 text-accent">
                <SparklesIcon className="h-2.5 w-2.5" />
                <span>{currentProblem.confidence}% match</span>
              </span>
            ) : (
              <span className="scratch-detect-badge bg-edge text-ink3">Custom Snippet</span>
            )}
          </div>

          <button
            tabIndex={0}
            type="button"
            onClick={onToggleSearch}
            className="flex items-center gap-1 text-2xs font-medium text-accent hover:underline"
          >
            <SearchIcon className="h-2.5 w-2.5" />
            <span>{isSearchingProblem ? 'Done' : 'Change Problem'}</span>
          </button>
        </div>

        {isSearchingProblem ? (
          <div className="mb-3 space-y-2">
            <div className="relative">
              <input
                type="text"
                aria-label="Search problems"
                value={problemSearchQuery}
                onChange={(e) => onProblemSearchQueryChange(e.target.value)}
                placeholder="Search canonical interview problems..."
                className="w-full h-7 rounded border border-edge bg-bg px-2.5 text-[12px] text-ink placeholder:text-ink3 outline-none focus:border-accent"
              />
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1 rounded border border-edge/60 bg-bg/80 p-1">
              {CANONICAL_INTERVIEW_STUBS.filter(
                (s) =>
                  s.title.toLowerCase().includes(problemSearchQuery.toLowerCase()) ||
                  s.tags.some((t) => t.toLowerCase().includes(problemSearchQuery.toLowerCase())),
              )
                .slice(0, 8)
                .map((stub) => (
                  <button
                    tabIndex={0}
                    key={stub.id}
                    type="button"
                    onClick={() => onSelectProblem(stub.id)}
                    className={`w-full flex items-center justify-between rounded px-2 py-1 text-left text-xs transition-colors ${
                      stub.id === selectedProblemId
                        ? 'bg-accent/15 text-accent font-semibold'
                        : 'text-ink2 hover:bg-edge hover:text-ink'
                    }`}
                  >
                    <span>{stub.title}</span>
                    <span
                      className={`rounded px-1.5 py-0.2 text-3xs font-medium border ${difficultyBadgeColor(
                        stub.difficulty,
                      )}`}
                    >
                      {stub.difficulty}
                    </span>
                  </button>
                ))}
            </div>
          </div>
        ) : null}

        {currentProblem ? (
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink leading-snug">
                {currentProblem.title}
              </h3>
              <span
                className={`rounded px-1.5 py-0.5 text-2xs font-semibold border ${difficultyBadgeColor(
                  currentProblem.difficulty,
                )}`}
              >
                {currentProblem.difficulty}
              </span>
            </div>

            <p className="mt-1 text-xs text-ink3 line-clamp-2 leading-relaxed">
              {currentProblem.summary}
            </p>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-bg px-1.5 py-0.5 text-3xs font-mono font-medium text-ink2 border border-edge/60">
                {currentProblem.pattern}
              </span>
              {detectedMethodName ? (
                <span className="rounded bg-bg px-1.5 py-0.5 text-3xs font-mono text-accent border border-accent/20">
                  {detectedMethodName}()
                </span>
              ) : null}
              {detectedClassName ? (
                <span className="rounded bg-bg px-1.5 py-0.5 text-3xs font-mono text-warn border border-warn/20">
                  class {detectedClassName}
                </span>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="py-2 text-xs text-ink3">
            No standard problem match detected. We will import your code as a custom runnable
            scratch snippet.
          </div>
        )}
      </div>

      {/* Test Cases Detection Section */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-2xs font-semibold uppercase tracking-wider text-ink3">
              Detected Test Cases
            </span>
            <span className="rounded-full bg-accent/20 text-accent px-1.5 py-0.2 text-3xs font-mono font-bold">
              {testCases.length}
            </span>
          </div>

          <button
            tabIndex={0}
            type="button"
            onClick={onToggleAddCustomCase}
            className="flex items-center gap-1 text-2xs font-medium text-accent hover:underline"
          >
            <PlusIcon className="h-2.5 w-2.5" />
            <span>{addingCustomCase ? 'Cancel' : 'Add Case'}</span>
          </button>
        </div>

        {addingCustomCase ? (
          <div className="mb-2 p-2.5 rounded-md border border-accent/40 bg-accent/5 space-y-2">
            <div className="text-2xs font-semibold text-accent">New Test Case</div>
            <input
              type="text"
              aria-label="Test input"
              value={customInput}
              onChange={(e) => onCustomInputChange(e.target.value)}
              placeholder="Input arguments (e.g. [2, 7, 11, 15], 9)"
              className="w-full h-6 rounded border border-edge bg-bg px-2 text-2xs text-ink font-mono outline-none focus:border-accent"
            />
            <input
              type="text"
              aria-label="Expected output"
              value={customExpected}
              onChange={(e) => onCustomExpectedChange(e.target.value)}
              placeholder="Expected return value (e.g. [0, 1])"
              className="w-full h-6 rounded border border-edge bg-bg px-2 text-2xs text-ink font-mono outline-none focus:border-accent"
            />
            <button
              tabIndex={0}
              type="button"
              onClick={onAddCustomCase}
              className="rounded bg-accent px-2 py-0.5 text-2xs font-semibold text-[var(--accent-contrast)] hover:brightness-110"
            >
              Confirm Case
            </button>
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
          {testCases.length > 0 ? (
            testCases.map((tc) => (
              <div
                key={tc.id}
                className={`scratch-case-card flex items-start gap-2.5 ${
                  tc.enabled ? 'opacity-100' : 'opacity-40'
                }`}
              >
                <input
                  type="checkbox"
                  checked={tc.enabled}
                  onChange={() => onToggleCase(tc.id)}
                  aria-label={`Include ${tc.name}`}
                  className="mt-0.5 accent-accent"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-ink">{tc.name}</span>
                    <em className="tal-run__case-kind" data-kind="example">
                      Example · {tc.source.replace('_', ' ')}
                    </em>
                  </div>
                  <RunCaseTrio
                    caseLabel={tc.name}
                    input={{ label: 'Input', text: tc.rawInput }}
                    outcome={{
                      kind: 'value',
                      label: 'Expected (from your import)',
                      text: tc.rawOutput || JSON.stringify(tc.expected) || 'Not provided',
                    }}
                    actual={null}
                  />
                </div>
              </div>
            ))
          ) : (
            <div className="p-3 text-center text-xs text-ink3 italic rounded border border-edge/40">
              Paste solution code with example comments to automatically extract test cases.
            </div>
          )}
        </div>
      </div>

      {/* Options Toggle Bar */}
      <div className="pt-2 border-t border-edge/60 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-ink3">Destination:</span>
          <div className="flex items-center gap-1">
            <button
              tabIndex={0}
              type="button"
              onClick={() => onDestinationChange('new_tab')}
              className={`rounded px-2 py-0.5 text-2xs font-medium transition-colors ${
                destination === 'new_tab'
                  ? 'bg-accent/20 text-accent font-semibold border border-accent/40'
                  : 'text-ink3 hover:text-ink'
              }`}
            >
              New Scratch Tab
            </button>
            {currentScratchTitle ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => onDestinationChange('current_tab')}
                className={`rounded px-2 py-0.5 text-2xs font-medium transition-colors ${
                  destination === 'current_tab'
                    ? 'bg-accent/20 text-accent font-semibold border border-accent/40'
                    : 'text-ink3 hover:text-ink'
                }`}
              >
                Replace Current
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
