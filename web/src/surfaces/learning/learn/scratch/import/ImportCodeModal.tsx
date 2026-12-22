import {
  useState,
  useRef,
  useEffect,
  useMemo,
  useDeferredValue,
  type KeyboardEvent,
  type DragEvent,
  type ChangeEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X, Code2, Play, Upload, Trash2, Search, Plus } from 'lucide-react';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { countLabel } from '@/lib/utils/plural';
import type { ScratchLang } from '@/store/persistence/scratchTemplates';
import { detectLanguage } from '@/store/learn/detectLanguage';
import {
  detectProblem,
  type ProblemDifficulty,
  preloadPublishedStatementMetadata,
} from './detectProblem';
import { detectTestCases, parseInputToArgs, type DetectedTestCase } from './detectTestCases';
import type { ScratchExample } from '@/store/persistence/multiScratchStore';
import { RunCaseTrio } from '@/surfaces/learning/panels/problem/run-studio/RunCaseConsole';
import { ensureTypeAlongCssLoaded } from '@/styles/ensureWorkspaceCss';
import { SAMPLE_IMPORT_SNIPPETS } from './sampleSnippets';
import { CANONICAL_INTERVIEW_STUBS } from '@/store/persistence/canonicalInterviewStubs';
import './importCodeStyles.css';

/**
 * One detected case as a console example: JSON arguments keyed by the detected
 * parameter names when they line up, otherwise positional. One argument is
 * passed bare, which is how the shared harness reads a single parameter.
 */
function importedExample(
  testCase: DetectedTestCase,
  paramNames: readonly string[],
): ScratchExample {
  const args = testCase.args;
  const value =
    paramNames.length === args.length && args.length > 1
      ? Object.fromEntries(paramNames.map((name, index) => [name, args[index]]))
      : args.length === 1
        ? args[0]
        : args;
  let input: string;
  try {
    input = JSON.stringify(value) ?? 'null';
  } catch {
    input = 'null';
  }
  const expected = testCase.rawOutput || JSON.stringify(testCase.expected);
  return {
    id: testCase.id,
    label: testCase.name,
    input,
    ...(expected ? { expected } : {}),
  };
}

export interface ImportCodeModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onImport: (options: {
    title: string;
    content: string;
    codeLang: ScratchLang;
    problemId?: string | undefined;
    problemTitle?: string | undefined;
    tags?: string[] | undefined;
    /** Detected cases, as example rows in the scratch's console. */
    examples?: ScratchExample[] | undefined;
    replaceCurrent?: boolean | undefined;
  }) => void;
  readonly currentScratchTitle?: string | undefined;
}

const SUPPORTED_LANGS: readonly { id: ScratchLang; label: string }[] = [
  { id: 'java', label: 'Java' },
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'javascript', label: 'JavaScript' },
];

/** A source file larger than this is not a solution; reading it whole froze the tab. */
const MAX_IMPORT_FILE_BYTES = 200 * 1024;
/** Detection reads at most this much of the editor, however much is pasted. */
const MAX_ANALYSED_CHARS = 50_000;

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

export function ImportCodeModal({
  isOpen,
  onClose,
  onImport,
  currentScratchTitle,
}: ImportCodeModalProps) {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // The trap places initial focus; an `autoFocus` textarea moved focus first, so
  // the trap took it for the trigger and had nothing to give focus back to.
  useFocusTrap(isOpen, modalRef, {
    onEscape: onClose,
    initialFocusSelector: '.scratch-import-textarea',
  });
  useEffect(() => {
    if (isOpen) void ensureTypeAlongCssLoaded();
  }, [isOpen]);

  const [code, setCode] = useState('');
  const [userLang, setUserLang] = useState<ScratchLang | null>(null);
  const [selectedProblemId, setSelectedProblemId] = useState<string | null>(null);
  const [destination, setDestination] = useState<'new_tab' | 'current_tab'>('new_tab');
  const [problemSearchQuery, setProblemSearchQuery] = useState('');
  const [isSearchingProblem, setIsSearchingProblem] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  // The three detectors scan the whole text. They read a capped, deferred copy
  // so a keystroke in a large paste is not held up by a full re-scan.
  const analysedCode = useDeferredValue(code.slice(0, MAX_ANALYSED_CHARS));

  // Auto-detect language unless explicitly picked by user
  const detectedLang = useMemo(() => detectLanguage(analysedCode), [analysedCode]);
  const activeLang = userLang || detectedLang;

  // Auto-detect problem; published statements load lazily, so detection runs
  // again once they are in.
  const [statementsReady, setStatementsReady] = useState(false);
  useEffect(() => {
    let active = true;
    void preloadPublishedStatementMetadata().then(
      () => {
        if (active) setStatementsReady(true);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);
  const detection = useMemo(() => {
    void statementsReady;
    return detectProblem(analysedCode);
  }, [analysedCode, statementsReady]);

  // Sync selected problem id with primary match when detection updates (if not manually overridden)
  // Keyed by id: `detectProblem` returns a fresh match object per keystroke, and
  // a manual pick must survive edits that do not change what is detected.
  const primaryMatchId = detection.primaryMatch?.id ?? null;
  useEffect(() => {
    setSelectedProblemId(primaryMatchId);
  }, [primaryMatchId]);

  // Resolve current active problem metadata
  const currentProblem = useMemo(() => {
    if (!selectedProblemId) return detection.primaryMatch;
    // Check detection matches first
    const fromDetection = detection.rankedMatches.find((m) => m.id === selectedProblemId);
    if (fromDetection) return fromDetection;
    // Check canonical stubs
    const fromCanonical = CANONICAL_INTERVIEW_STUBS.find((s) => s.id === selectedProblemId);
    if (fromCanonical) {
      return {
        id: fromCanonical.id,
        title: fromCanonical.title,
        difficulty: fromCanonical.difficulty,
        pattern: fromCanonical.pattern,
        summary: fromCanonical.summary,
        tags: fromCanonical.tags,
        confidence: 100,
        source: 'catalog' as const,
      };
    }
    return detection.primaryMatch;
  }, [selectedProblemId, detection]);

  // Detected test cases state (with local overrides/custom cases)
  const initialCases = useMemo(() => {
    return detectTestCases(
      analysedCode,
      currentProblem?.id,
      detection.detectedMethodName,
      detection.rawParams,
    );
  }, [analysedCode, currentProblem?.id, detection.detectedMethodName, detection.rawParams]);

  const [testCases, setTestCases] = useState<DetectedTestCase[]>([]);

  // Detection re-runs per keystroke; the learner's own cases and unchecked
  // boxes survive that, and reset only when the problem itself changes.
  const casesProblemIdRef = useRef(currentProblem?.id);
  useEffect(() => {
    const sameProblem = casesProblemIdRef.current === currentProblem?.id;
    casesProblemIdRef.current = currentProblem?.id;
    setTestCases((prev) => {
      if (!sameProblem) return initialCases;
      const disabled = new Set(prev.filter((c) => !c.enabled).map((c) => c.id));
      const custom = prev.filter((c) => c.id.startsWith('case-custom-'));
      return [
        ...initialCases.map((c) => (disabled.has(c.id) ? { ...c, enabled: false } : c)),
        ...custom,
      ];
    });
  }, [initialCases, currentProblem?.id]);

  // Toggle case enabled/disabled
  const toggleCase = (id: string) => {
    setTestCases((prev) => prev.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c)));
  };

  // Add custom test case
  const [customInput, setCustomInput] = useState('');
  const [customExpected, setCustomExpected] = useState('');
  const [addingCustomCase, setAddingCustomCase] = useState(false);

  const handleAddCustomCase = () => {
    if (!customInput.trim()) return;
    const newCase: DetectedTestCase = {
      id: `case-custom-${Date.now()}`,
      name: `Custom Case ${testCases.length + 1}`,
      rawInput: customInput.trim(),
      rawOutput: customExpected.trim(),
      args: parseInputToArgs(customInput.trim()),
      expected: customExpected.trim(),
      enabled: true,
      source: 'synthesized',
    };
    setTestCases((prev) => [...prev, newCase]);
    setCustomInput('');
    setCustomExpected('');
    setAddingCustomCase(false);
  };

  // Load sample snippet
  const handleLoadSample = (snippetId: string) => {
    const snippet = SAMPLE_IMPORT_SNIPPETS.find((s) => s.id === snippetId);
    if (!snippet) return;
    setCode(snippet.code);
    setUserLang(snippet.language);
  };

  // Drag and drop handlers
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const loadFile = (file: File) => {
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setFileError(`${file.name} is too large to import. Use a source file under 200 KB.`);
      return;
    }
    void file.text().then(
      (text) => {
        if (text.includes('\u0000')) {
          setFileError(`${file.name} is not a text source file.`);
          return;
        }
        setFileError(null);
        setCode(text);
        setUserLang(null); // re-trigger auto-detect
      },
      () => {
        setFileError(`${file.name} could not be read.`);
      },
    );
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) loadFile(file);
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Cleared so picking the same file again (after Clear) fires `change` again.
    e.target.value = '';
    if (file) loadFile(file);
  };

  // Confirm import
  const handleConfirmImport = () => {
    if (!code.trim()) return;
    const finalProblemTitle =
      currentProblem?.title || detection.detectedMethodName || 'Imported Solution';
    // The fragment is imported as written: Scratch runs it through
    // prepareSnippetRun, and each detected case becomes an example row that the
    // Run studio's own builder calls — there is no generated harness to append.
    const examples = testCases
      .filter((testCase) => testCase.enabled)
      .map((testCase) => importedExample(testCase, detection.rawParams));
    onImport({
      title: `${finalProblemTitle} - Solution`,
      content: code.trim() + '\n',
      examples,
      codeLang: activeLang,
      problemId: currentProblem?.id,
      problemTitle: currentProblem?.title,
      tags: currentProblem
        ? ['problem', currentProblem.id, ...currentProblem.tags]
        : ['imported', 'code'],
      replaceCurrent: destination === 'current_tab',
    });

    onClose();
  };

  // Keyboard shortcut: Cmd/Ctrl+Enter to import
  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleConfirmImport();
    }
  };

  if (!isOpen) return null;

  // On the body: inside the page's stacking context the header and the floating
  // AI-key card painted over the dialog and its Import button.
  return createPortal(
    <div
      className="scratch-import-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="scratch-import-heading"
        onKeyDown={handleKeyDown}
        className="scratch-import-modal"
      >
        {/* Header */}
        <header className="scratch-import-header">
          <div className="scratch-import-title-group">
            <div className="scratch-import-icon-wrap">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 id="scratch-import-heading" className="scratch-import-heading">
                Import Code to Scratch
              </h2>
              <p className="scratch-import-subheading">
                Paste code from a coding site, GitHub, or an interview. We detect the problem,
                extract test cases, and make it instantly runnable.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-ink3 hover:bg-edge hover:text-ink transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Quick Sample Snippets Strip */}
        <div className="scratch-import-samples-strip" aria-label="Sample test snippets">
          <span className="text-2xs font-semibold uppercase tracking-wider text-ink3 mr-1">
            Try a sample:
          </span>
          {SAMPLE_IMPORT_SNIPPETS.map((snippet) => (
            <button
              key={snippet.id}
              type="button"
              onClick={() => handleLoadSample(snippet.id)}
              className="scratch-import-sample-btn"
            >
              <Code2 className="h-3 w-3 text-accent" />
              <span>{snippet.label}</span>
            </button>
          ))}
        </div>

        {/* Modal Main Body (2 Columns on Desktop) */}
        <div className="scratch-import-body">
          {/* Left Column: Code Editor & Upload */}
          <div
            className={`scratch-import-editor-col ${isDragOver ? 'ring-2 ring-accent bg-accent/5' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            {/* Editor Toolbar */}
            <div className="scratch-import-editor-toolbar">
              <div className="flex items-center gap-2">
                <span className="font-mono text-2xs uppercase tracking-wide text-ink3">
                  Paste or Drop Code
                </span>
                {code ? (
                  <span className="text-2xs text-ink3">
                    ({code.split('\n').length} lines, {code.length} chars)
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                {/* Language Picker */}
                <div className="flex items-center gap-1">
                  <span className="text-2xs text-ink3">Lang:</span>
                  <select
                    value={activeLang}
                    onChange={(e) => setUserLang(e.target.value as ScratchLang)}
                    aria-label="Language selection"
                    className="h-6 rounded border border-edge/60 bg-panel px-1.5 text-2xs font-medium text-ink outline-none hover:border-accent"
                  >
                    {SUPPORTED_LANGS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label} {l.id === detectedLang && !userLang ? '(Detected)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Upload File */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".ts,.tsx,.js,.jsx,.py,.go"
                  className="hidden"
                  onChange={handleFileInput}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload source file (.ts, .js, .py, .go)"
                  aria-label="Upload code file"
                  className="flex items-center gap-1 rounded px-2 py-0.5 text-2xs text-ink3 hover:bg-edge hover:text-ink transition-colors"
                >
                  <Upload className="h-3 w-3" />
                  <span className="hidden sm:inline">Upload</span>
                </button>

                {/* Clear Code */}
                {code ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCode('');
                      setUserLang(null);
                    }}
                    title="Clear editor"
                    aria-label="Clear code"
                    className="rounded p-1 text-ink3 hover:text-bad hover:bg-edge transition-colors"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                ) : null}
              </div>
            </div>

            {fileError ? (
              <p role="alert" className="px-3 py-1 text-2xs text-bad">
                {fileError}
              </p>
            ) : null}

            {/* Code Textarea */}
            <textarea
              aria-label="Solution code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={`Paste any solution code here (a coding site, GitHub, or your own)...\n\nExample:\nfunction twoSum(nums: number[], target: number): number[] {\n  // your solution here\n}`}
              className="scratch-import-textarea"
              spellCheck={false}
            />
          </div>

          {/* Right Column: Live Detection & Test Cases Preview */}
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
                      <Sparkles className="h-2.5 w-2.5" />
                      <span>{currentProblem.confidence}% match</span>
                    </span>
                  ) : (
                    <span className="scratch-detect-badge bg-edge text-ink3">Custom Snippet</span>
                  )}
                </div>

                {/* Search / Change problem button */}
                <button
                  type="button"
                  onClick={() => setIsSearchingProblem((prev) => !prev)}
                  className="flex items-center gap-1 text-2xs font-medium text-accent hover:underline"
                >
                  <Search className="h-2.5 w-2.5" />
                  <span>{isSearchingProblem ? 'Done' : 'Change Problem'}</span>
                </button>
              </div>

              {/* Problem Search Bar if expanded */}
              {isSearchingProblem ? (
                <div className="mb-3 space-y-2">
                  <div className="relative">
                    <input
                      type="text"
                      aria-label="Search problems"
                      value={problemSearchQuery}
                      onChange={(e) => setProblemSearchQuery(e.target.value)}
                      placeholder="Search canonical interview problems..."
                      className="w-full h-7 rounded border border-edge bg-bg px-2.5 text-xs text-ink placeholder:text-ink3/60 outline-none focus:border-accent"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 rounded border border-edge/60 bg-bg/80 p-1">
                    {CANONICAL_INTERVIEW_STUBS.filter(
                      (s) =>
                        s.title.toLowerCase().includes(problemSearchQuery.toLowerCase()) ||
                        s.tags.some((t) =>
                          t.toLowerCase().includes(problemSearchQuery.toLowerCase()),
                        ),
                    )
                      .slice(0, 8)
                      .map((stub) => (
                        <button
                          key={stub.id}
                          type="button"
                          onClick={() => {
                            setSelectedProblemId(stub.id);
                            setIsSearchingProblem(false);
                          }}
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

              {/* Matched Problem Info */}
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
                    {detection.detectedMethodName ? (
                      <span className="rounded bg-bg px-1.5 py-0.5 text-3xs font-mono text-accent border border-accent/20">
                        {detection.detectedMethodName}()
                      </span>
                    ) : null}
                    {detection.detectedClassName ? (
                      <span className="rounded bg-bg px-1.5 py-0.5 text-3xs font-mono text-warn border border-warn/20">
                        class {detection.detectedClassName}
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
                  type="button"
                  onClick={() => setAddingCustomCase((prev) => !prev)}
                  className="flex items-center gap-1 text-2xs font-medium text-accent hover:underline"
                >
                  <Plus className="h-2.5 w-2.5" />
                  <span>{addingCustomCase ? 'Cancel' : 'Add Case'}</span>
                </button>
              </div>

              {/* Add Custom Test Case Form */}
              {addingCustomCase ? (
                <div className="mb-2 p-2.5 rounded-md border border-accent/40 bg-accent/5 space-y-2">
                  <div className="text-2xs font-semibold text-accent">New Test Case</div>
                  <input
                    type="text"
                    aria-label="Test input"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="Input arguments (e.g. [2, 7, 11, 15], 9)"
                    className="w-full h-6 rounded border border-edge bg-bg px-2 text-2xs text-ink font-mono outline-none focus:border-accent"
                  />
                  <input
                    type="text"
                    aria-label="Expected output"
                    value={customExpected}
                    onChange={(e) => setCustomExpected(e.target.value)}
                    placeholder="Expected return value (e.g. [0, 1])"
                    className="w-full h-6 rounded border border-edge bg-bg px-2 text-2xs text-ink font-mono outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomCase}
                    className="rounded bg-accent px-2 py-0.5 text-2xs font-semibold text-[var(--accent-contrast)] hover:brightness-110"
                  >
                    Confirm Case
                  </button>
                </div>
              ) : null}

              {/* Test Cases List */}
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
                        onChange={() => toggleCase(tc.id)}
                        aria-label={`Include ${tc.name}`}
                        className="mt-0.5 accent-accent"
                      />
                      {/* The same row the scratch console will show for it. */}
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
                    type="button"
                    onClick={() => setDestination('new_tab')}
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
                      type="button"
                      onClick={() => setDestination('current_tab')}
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
        </div>

        {/* Footer */}
        <footer className="scratch-import-footer">
          <div className="text-2xs text-ink3 hidden sm:flex items-center gap-1.5">
            <span>Detected:</span>
            <span className="font-semibold text-ink">{activeLang}</span>
            <span>•</span>
            <span className="text-accent font-medium">
              {countLabel(testCases.filter((c) => c.enabled).length, 'example')} for the console
            </span>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-edge px-3 py-1.5 text-xs font-medium text-ink2 hover:bg-edge hover:text-ink transition-colors"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={!code.trim()}
              onClick={handleConfirmImport}
              className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] shadow-md transition-all ${
                code.trim()
                  ? 'bg-accent hover:brightness-110 active:scale-95 cursor-pointer'
                  : 'bg-accent/40 opacity-60 cursor-not-allowed'
              }`}
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Import to Scratch</span>
              <kbd className="hidden sm:inline rounded bg-black/20 px-1 py-0.2 text-3xs font-mono">
                ⌘↵
              </kbd>
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
