import { chordHint } from '@/lib/utils/keyboard';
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
import { SparklesIcon, XIcon, Code2Icon, PlayIcon, UploadIcon, Trash2Icon } from 'lucide-react';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import type { PublishedStatementMetadata } from '@/content/publicStatementMetadataContract';
import { countLabel } from '@/lib/utils/plural';
import type { ScratchLang } from '@/store/persistence/scratchTemplates';
import { detectLanguage } from '@/store/learn/detectLanguage';
import { detectProblem, preloadPublishedStatementMetadata } from './detectProblem';
import { detectTestCases, parseInputToArgs, type DetectedTestCase } from './detectTestCases';
import { importedExample } from './importedExample';
import type { ScratchExample } from '@/store/persistence/multiScratchStore';
import { ensureTypeAlongCssLoaded } from '@/styles/ensureWorkspaceCss';
import { SAMPLE_IMPORT_SNIPPETS } from './sampleSnippets';
import { CANONICAL_INTERVIEW_STUBS } from '@/store/persistence/canonicalInterviewStubs';
import { ImportProblemPreview } from './ImportProblemPreview';
import './importCodeStyles.css';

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

const EMPTY_PUBLISHED_STATEMENTS: Readonly<Record<string, PublishedStatementMetadata>> =
  Object.freeze({});

const publishedStatementsMetadataQuery = accountQuery<
  Readonly<Record<string, PublishedStatementMetadata>>
>(
  ['learning', 'published-statement-metadata'],
  async () => {
    try {
      return await preloadPublishedStatementMetadata();
    } catch {
      return EMPTY_PUBLISHED_STATEMENTS;
    }
  },
  { staleTime: Infinity },
);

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
  const statementsQuery = useAccountQuery(publishedStatementsMetadataQuery);
  const publishedStatements = statementsQuery.data ?? EMPTY_PUBLISHED_STATEMENTS;
  const detection = useMemo(
    () => detectProblem(analysedCode, publishedStatements),
    [analysedCode, publishedStatements],
  );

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
              <SparklesIcon className="h-5 w-5" />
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
            tabIndex={0}
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-ink3 hover:bg-edge hover:text-ink transition-colors"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </header>

        {/* Quick Sample Snippets Strip */}
        <div className="scratch-import-samples-strip" aria-label="Sample test snippets">
          <span className="text-2xs font-semibold uppercase tracking-wider text-ink3 mr-1">
            Try a sample:
          </span>
          {SAMPLE_IMPORT_SNIPPETS.map((snippet) => (
            <button
              tabIndex={0}
              key={snippet.id}
              type="button"
              onClick={() => handleLoadSample(snippet.id)}
              className="scratch-import-sample-btn"
            >
              <Code2Icon className="h-3 w-3 text-accent" />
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
                    ({countLabel(code.split('\n').length, 'line')},{' '}
                    {countLabel(code.length, 'char')})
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
                  tabIndex={0}
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload source file (.ts, .js, .py, .go)"
                  aria-label="Upload code file"
                  className="flex items-center gap-1 rounded px-2 py-0.5 text-2xs text-ink3 hover:bg-edge hover:text-ink transition-colors"
                >
                  <UploadIcon className="h-3 w-3" />
                  <span className="hidden sm:inline">Upload</span>
                </button>

                {/* Clear Code */}
                {code ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => {
                      setCode('');
                      setUserLang(null);
                    }}
                    title="Clear editor"
                    aria-label="Clear code"
                    className="rounded p-1 text-ink3 hover:text-bad hover:bg-edge transition-colors"
                  >
                    <Trash2Icon className="h-3 w-3" />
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
          <ImportProblemPreview
            currentProblem={currentProblem}
            selectedProblemId={selectedProblemId}
            detectedMethodName={detection.detectedMethodName}
            detectedClassName={detection.detectedClassName}
            isSearchingProblem={isSearchingProblem}
            problemSearchQuery={problemSearchQuery}
            testCases={testCases}
            addingCustomCase={addingCustomCase}
            customInput={customInput}
            customExpected={customExpected}
            destination={destination}
            currentScratchTitle={currentScratchTitle}
            onToggleSearch={() => setIsSearchingProblem((prev) => !prev)}
            onProblemSearchQueryChange={setProblemSearchQuery}
            onSelectProblem={(id) => {
              setSelectedProblemId(id);
              setIsSearchingProblem(false);
            }}
            onToggleAddCustomCase={() => setAddingCustomCase((prev) => !prev)}
            onCustomInputChange={setCustomInput}
            onCustomExpectedChange={setCustomExpected}
            onAddCustomCase={handleAddCustomCase}
            onToggleCase={toggleCase}
            onDestinationChange={setDestination}
          />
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
              tabIndex={0}
              type="button"
              onClick={onClose}
              className="rounded-md border border-edge px-3 py-1.5 text-xs font-medium text-ink2 hover:bg-edge hover:text-ink transition-colors"
            >
              Cancel
            </button>

            <button
              tabIndex={0}
              type="button"
              disabled={!code.trim()}
              onClick={handleConfirmImport}
              className={`flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] shadow-md transition-all ${
                code.trim()
                  ? 'bg-accent hover:brightness-110 active:scale-95 cursor-pointer'
                  : 'bg-accent/40 opacity-60 cursor-not-allowed'
              }`}
            >
              <PlayIcon className="h-3.5 w-3.5 fill-current" />
              <span>Import to Scratch</span>
              <kbd className="hidden sm:inline rounded bg-black/20 px-1 py-0.2 text-3xs font-mono">
                {chordHint('⌘↵')}
              </kbd>
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
