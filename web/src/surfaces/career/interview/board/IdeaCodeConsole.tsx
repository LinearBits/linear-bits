import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { FlaskConicalIcon, PlayIcon, SquareIcon, TerminalIcon, XIcon } from 'lucide-react';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { IdeaNote } from './ideaBoardDocument';
import { EXPECTED_LIMIT, STDIN_LIMIT, type StoredRun } from './ideaCodeCardHelpers';

export function expectedVerdict(run: StoredRun, expected: string): boolean | null {
  return expected.trim() && run.stdout ? run.stdout.trim() === expected.trim() : null;
}

function ExpectedDiff({ run, expected }: { run: StoredRun; expected: string }) {
  const matches = expectedVerdict(run, expected);
  if (matches === null) return null;
  return (
    <div
      className={`idea-code__console-diff ${
        matches ? 'idea-code__console-diff--pass' : 'idea-code__console-diff--fail'
      }`}
    >
      <div className="idea-code__diff-header">
        {matches ? '✓ Matches Expected Output (PASS)' : '✕ Diff Mismatch (FAIL)'}
      </div>
      {!matches && (
        <div className="idea-code__diff-body">
          <div className="idea-code__diff-line idea-code__diff-line--exp">
            - Expected: {expected.trim()}
          </div>
          <div className="idea-code__diff-line idea-code__diff-line--act">
            + Actual: {run.stdout.trim()}
          </div>
        </div>
      )}
    </div>
  );
}

interface CodeRunConsoleProps {
  note: IdeaNote;
  board: IdeaBoardApi;
  locked: boolean;
  canRun: boolean;
  running: boolean;
  stdin: string;
  expected: string;
  lastRun: StoredRun;
  lastRunRaw: string;
  verdict: boolean | null;
  consoleTab: 'output' | 'stdin' | 'tests';
  setConsoleTab: (tab: 'output' | 'stdin' | 'tests') => void;
  handleRun: () => void | Promise<void>;
  handleCancelRun: () => void;
  setDismissedRun: (raw: string) => void;
}

export function CodeRunConsole({
  note,
  board,
  locked,
  canRun,
  running,
  stdin,
  expected,
  lastRun,
  lastRunRaw,
  verdict,
  consoleTab,
  setConsoleTab,
  handleRun,
  handleCancelRun,
  setDismissedRun,
}: CodeRunConsoleProps) {
  return (
    <div className="idea-code__console nodrag" onPointerDown={(e) => e.stopPropagation()}>
      <div className="idea-code__console-bar">
        <div
          className="idea-code__console-tabs"
          role="tablist"
          aria-label="Run console"
          onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
        >
          <button
            tabIndex={consoleTab === 'output' ? 0 : -1}
            type="button"
            role="tab"
            aria-selected={consoleTab === 'output'}
            className={`idea-code__console-tab ${consoleTab === 'output' ? 'is-active' : ''}`}
            onClick={() => setConsoleTab('output')}
            title="View execution output"
          >
            <TerminalIcon size={10} aria-hidden />
            <span>Output</span>
            <span
              className={`idea-code__console-badge ${lastRun.ok ? 'idea-code__console-badge--ok' : 'idea-code__console-badge--err'}`}
            >
              {lastRun.ok ? 'Exit 0' : `Exit ${lastRun.exitCode ?? 'err'}`}
            </span>
            <span className="idea-code__console-stat">{lastRun.timeMs}ms</span>
          </button>
          <button
            tabIndex={consoleTab === 'stdin' ? 0 : -1}
            type="button"
            role="tab"
            aria-selected={consoleTab === 'stdin'}
            className={`idea-code__console-tab ${consoleTab === 'stdin' ? 'is-active' : ''}`}
            onClick={() => setConsoleTab('stdin')}
            title="Standard input (stdin) for program execution"
          >
            <span>Stdin</span>
            {stdin.trim() ? (
              <span className="idea-code__console-tab-dot" title="Stdin provided" />
            ) : null}
          </button>
          <button
            tabIndex={consoleTab === 'tests' ? 0 : -1}
            type="button"
            role="tab"
            aria-selected={consoleTab === 'tests'}
            className={`idea-code__console-tab ${consoleTab === 'tests' ? 'is-active' : ''}`}
            onClick={() => setConsoleTab('tests')}
            title="Verify expected output diff"
          >
            <FlaskConicalIcon size={10} aria-hidden />
            <span>Tests</span>
            {verdict === true ? (
              <span className="idea-code__console-pill-pass">PASS</span>
            ) : verdict === false ? (
              <span className="idea-code__console-pill-fail">FAIL</span>
            ) : null}
          </button>
        </div>
        <div className="idea-code__console-actions">
          {running ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-code__console-btn idea-code__console-btn--cancel"
              title="Cancel execution"
              aria-label="Cancel execution"
              onClick={handleCancelRun}
            >
              <SquareIcon size={10} fill="currentColor" aria-hidden />
            </button>
          ) : (
            <button
              tabIndex={!canRun ? -1 : 0}
              type="button"
              className="idea-code__console-btn"
              title={board.canEdit ? 'Re-run code' : 'Only editors can run the code'}
              aria-label="Re-run code"
              disabled={!canRun}
              onClick={() => {
                void handleRun();
              }}
            >
              <PlayIcon size={10} fill="currentColor" aria-hidden />
            </button>
          )}
          <button
            tabIndex={0}
            type="button"
            className="idea-code__console-btn"
            title="Close console"
            aria-label="Close console"
            onClick={() => setDismissedRun(lastRunRaw)}
          >
            <XIcon size={10} aria-hidden />
          </button>
        </div>
      </div>
      {consoleTab === 'stdin' && (
        <div
          className="idea-code__console-pane idea-code__console-stdin-pane"
          role="tabpanel"
          aria-label="Stdin"
        >
          <div className="idea-code__console-pane-title">Standard Input (stdin):</div>
          <textarea
            className="idea-code__stdin-input"
            aria-label="Standard input"
            placeholder="Custom stdin text here (e.g. arguments, numbers, lines)…"
            rows={3}
            maxLength={STDIN_LIMIT}
            disabled={!board.canEdit || locked}
            value={stdin}
            onChange={(e) => board.setNoteMeta(note.id, { stdin: e.target.value || null })}
          />
        </div>
      )}
      {consoleTab === 'tests' && (
        <div className="idea-code__console-pane" role="tabpanel" aria-label="Tests">
          <div className="idea-code__console-pane-title">Expected Output Verification:</div>
          <textarea
            className="idea-code__expected-input"
            aria-label="Expected output"
            placeholder="Expected stdout for test diff verification..."
            rows={2}
            maxLength={EXPECTED_LIMIT}
            disabled={!board.canEdit || locked}
            value={expected}
            onChange={(e) => board.setNoteMeta(note.id, { expectedOutput: e.target.value || null })}
          />
          <ExpectedDiff run={lastRun} expected={expected} />
        </div>
      )}
      {consoleTab === 'output' && (
        <div className="idea-code__console-output" role="tabpanel" aria-label="Output">
          {lastRun.stdout ? (
            <pre className="idea-code__console-stdout">{lastRun.stdout}</pre>
          ) : null}
          <ExpectedDiff run={lastRun} expected={expected} />
          {lastRun.stderr ? (
            <pre className="idea-code__console-stderr">{lastRun.stderr}</pre>
          ) : null}
          {!lastRun.stdout && !lastRun.stderr && lastRun.error ? (
            <pre className="idea-code__console-stderr">{lastRun.error}</pre>
          ) : null}
          {!lastRun.stdout && !lastRun.stderr && !lastRun.error ? (
            <div className="idea-code__console-empty">(no output produced)</div>
          ) : null}
        </div>
      )}
    </div>
  );
}
