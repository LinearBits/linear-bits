import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { ArrowUpRightIcon, Code2Icon } from 'lucide-react';
import {
  analyzeCodeSnippet,
  MAX_CODE_TO_PATTERN_CHARS,
  type PatternAnalysisResult,
} from '@/lib/ast/codeToPattern';
import { buildAppUrl } from '@/lib/navigation/appRoute';
import { memoryHubPath } from '@/lib/navigation/memoryHubRoute';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';
import { isImeComposing } from '@/lib/utils/keyboard';
import './codeToPattern.css';

const SAMPLE_SNIPPETS = {
  nested: `for (let i = 0; i < nums.length; i++) {
  for (let j = i + 1; j < nums.length; j++) {
    if (nums[i] + nums[j] === target) return [i, j];
  }
}`,
  recursion: `function fib(n) {
  if (n <= 1) return n;
  return fib(n - 1) + fib(n - 2);
}`,
  monotonic: `const stack = [];
for (let i = 0; i < temps.length; i++) {
  while (stack.length > 0 && temps[stack[stack.length - 1]] < temps[i]) {
    const prev = stack.pop();
    res[prev] = i - prev;
  }
  stack.push(i);
}`,
};

/** The problem's Memory House door, or a pattern lesson's page in the studio. */
function roomHref(analysis: PatternAnalysisResult): string {
  const id = encodeURIComponent(analysis.roomSlug);
  return analysis.roomIsLesson
    ? buildAppUrl('workspace', '', `item=${id}`)
    : `${memoryHubPath('rooms')}#p/${id}`;
}

export function CodeToPatternTool({ embedded = false }: { embedded?: boolean } = {}) {
  const [code, setCode] = useState(SAMPLE_SNIPPETS.nested);
  const [draft, setDraft] = useState('');
  const [baseline, setBaseline] = useState<PatternAnalysisResult | null>(null);
  const { copiedKey, copy } = useKeyedCopyFeedback<PatternAnalysisResult>();
  const [copyFailure, setCopyFailure] = useState<PatternAnalysisResult | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const deferredCode = useDeferredValue(code);
  const hasInput = Boolean(code.trim());
  const analysis = useMemo(() => analyzeCodeSnippet(deferredCode), [deferredCode]);
  const pending = code !== deferredCode;
  const showResult = () => {
    result.current?.focus();
    result.current?.scrollIntoView?.({ block: 'start' });
  };
  const copyAnalysis = async () => {
    const summary = [
      analysis.patternName,
      `Estimated complexity: ${analysis.currentComplexity} → ${analysis.optimizedComplexity}`,
      analysis.antiPatternDiagnosis,
      analysis.tactileInvariant,
      analysis.recommendedRoom,
    ].join('\n');
    setCopyFailure((await copy(analysis, summary)) ? null : analysis);
  };
  const preview = (sample: string) => {
    if (!draft && hasInput && !Object.values(SAMPLE_SNIPPETS).includes(code)) setDraft(code);
    setCode(sample);
  };

  return (
    <div className="lb-c2p-container" data-testid="code-to-pattern-tool">
      <div className="lb-c2p-wrap">
        {embedded ? (
          <header>
            <p className="lb-c2p-subtitle">
              Paste code to find a pattern to practice in BigO City. Suggestions and complexity
              estimates come from matching text, so check that they fit your code.
            </p>
          </header>
        ) : (
          <header>
            <span className="lb-c2p-badge">Coding interview practice</span>
            <h1 className="lb-c2p-title">Code to Pattern</h1>
            <p className="lb-c2p-subtitle">
              Paste code to find a pattern to practice in BigO City. Suggestions and complexity
              estimates come from matching text, so check that they fit your code.
            </p>
          </header>
        )}

        <section className="lb-c2p-editor-card" aria-label="Code editor">
          <div className="lb-c2p-preset-bar" role="group" aria-labelledby="c2p-preset-label">
            <span id="c2p-preset-label" className="lb-c2p-preset-label">
              Try an example
            </span>
            <button
              tabIndex={0}
              type="button"
              className="lb-c2p-preset-btn"
              aria-pressed={code === SAMPLE_SNIPPETS.nested}
              onClick={() => preview(SAMPLE_SNIPPETS.nested)}
            >
              Nested Loops O(N²)
            </button>
            <button
              tabIndex={0}
              type="button"
              className="lb-c2p-preset-btn"
              aria-pressed={code === SAMPLE_SNIPPETS.recursion}
              onClick={() => preview(SAMPLE_SNIPPETS.recursion)}
            >
              Un-memoized Recursion O(2ᴺ)
            </button>
            <button
              tabIndex={0}
              type="button"
              className="lb-c2p-preset-btn"
              aria-pressed={code === SAMPLE_SNIPPETS.monotonic}
              onClick={() => preview(SAMPLE_SNIPPETS.monotonic)}
            >
              Monotonic Stack Scan
            </button>
            {draft && draft !== code ? (
              <button
                tabIndex={0}
                type="button"
                className="lb-c2p-preset-btn"
                onClick={() => {
                  setCode(draft);
                  setDraft('');
                  editor.current?.focus();
                }}
              >
                Restore my code
              </button>
            ) : null}
          </div>

          <div className="lb-c2p-editor-header">
            <label htmlFor="c2p-textarea">
              <Code2Icon size={16} aria-hidden /> Algorithm Code Input
            </label>
            {code ? (
              <button
                tabIndex={0}
                type="button"
                className="lb-c2p-preset-btn"
                onClick={() => {
                  if (code === draft) setDraft('');
                  setCode('');
                  editor.current?.focus();
                }}
              >
                Clear
              </button>
            ) : null}
          </div>

          <textarea
            ref={editor}
            id="c2p-textarea"
            className="lb-c2p-textarea"
            dir="ltr"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(event) => {
              if (
                event.key !== 'Enter' ||
                !(event.metaKey || event.ctrlKey) ||
                !hasInput ||
                isImeComposing(event)
              ) {
                return;
              }
              event.preventDefault();
              event.stopPropagation();
              showResult();
            }}
            maxLength={MAX_CODE_TO_PATTERN_CHARS}
            placeholder="// Paste your code here..."
            aria-describedby="c2p-length"
          />
          <div className="lb-c2p-summary">
            {hasInput ? (
              <button
                tabIndex={0}
                type="button"
                className="lb-c2p-preset-btn lb-c2p-jump"
                aria-controls="c2p-result"
                aria-keyshortcuts="Control+Enter Meta+Enter"
                title="View analysis (Ctrl or ⌘ + Enter)"
                onClick={showResult}
              >
                View analysis
              </button>
            ) : null}
            <span className="lb-c2p-length" id="c2p-length">
              {code.length} / {MAX_CODE_TO_PATTERN_CHARS} characters
            </span>
          </div>
        </section>

        <section
          className="lb-c2p-results-card"
          data-testid="analysis-results"
          aria-labelledby="c2p-result"
          aria-busy={pending}
        >
          <header className="lb-c2p-result-header">
            <h2
              ref={result}
              tabIndex={-1}
              className="lb-c2p-result-title"
              id="c2p-result"
              aria-live="polite"
            >
              {hasInput ? analysis.patternName : 'No code to analyze'}
            </h2>
            {hasInput ? (
              <div className="lb-c2p-complexity-pills">
                <span className="lb-c2p-pill current">Current: {analysis.currentComplexity}</span>
                <span className="lb-c2p-pill target">Target: {analysis.optimizedComplexity}</span>
              </div>
            ) : null}
          </header>

          {hasInput ? (
            <>
              <p className="lb-c2p-diagnosis-text">{analysis.antiPatternDiagnosis}</p>
              <div className="lb-c2p-preset-bar">
                <button
                  tabIndex={0}
                  type="button"
                  className="lb-c2p-preset-btn"
                  disabled={pending}
                  onClick={() => setBaseline(baseline ? null : analysis)}
                >
                  {baseline ? 'End comparison' : 'Compare with next snippet'}
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className="lb-c2p-preset-btn"
                  disabled={pending}
                  onClick={() => void copyAnalysis()}
                >
                  {copiedKey === analysis ? 'Copied' : 'Copy analysis'}
                </button>
              </div>
              {copyFailure === analysis && (
                <p role="alert" className="text-sm text-bad">
                  Could not copy the analysis. Try again.
                </p>
              )}
              {baseline && (
                <div className="lb-c2p-room-anchor" role="group" aria-label="Pattern comparison">
                  <p className="text-sm font-medium">Baseline · {baseline.patternName}</p>
                  <p className="text-sm text-ink2">
                    {baseline.currentComplexity} → {baseline.optimizedComplexity} ·{' '}
                    {baseline.recommendedRoom}
                  </p>
                </div>
              )}

              <div className="lb-c2p-room-anchor">
                <div className="lb-c2p-anchor-header">
                  <span>District: {analysis.recommendedDistrict}</span>
                  <span>Room: {analysis.recommendedRoom}</span>
                </div>
                <p className="lb-c2p-invariant-rule">&ldquo;{analysis.tactileInvariant}&rdquo;</p>
              </div>

              <footer className="lb-c2p-cta-bar">
                <a
                  href={roomHref(analysis)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="lb-c2p-cta-btn"
                >
                  <span>
                    {analysis.roomIsLesson
                      ? `Open the ${analysis.recommendedRoom} lesson`
                      : `Walk ${analysis.recommendedRoom} in BigO City`}
                  </span>
                  <ArrowUpRightIcon className="size-4 shrink-0" aria-hidden />
                </a>
              </footer>
              <button
                tabIndex={0}
                type="button"
                className="lb-c2p-preset-btn lb-c2p-jump"
                aria-controls="c2p-textarea"
                onClick={() => editor.current?.focus()}
              >
                Back to code
              </button>
            </>
          ) : (
            <p className="lb-c2p-diagnosis-text">
              Paste a snippet or choose a sample to see its likely pattern and a related memory
              room.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
