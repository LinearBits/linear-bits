import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  Code2Icon,
  CopyIcon,
  DownloadIcon,
  ListOrderedIcon,
  LockIcon,
  MinusIcon,
  MoreHorizontalIcon,
  PlusIcon,
  Redo2Icon,
  SearchIcon,
  Undo2Icon,
  UnlockIcon,
  WandSparklesIcon,
} from 'lucide-react';
import { redo, undo } from '@codemirror/commands';
import { openSearchPanel } from '@codemirror/search';
import { Transaction } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { LanguageDropdown } from '@/components/shared/LanguageCardStrip';
import { COLLAB_LANGUAGES, resolveLanguageMeta } from '@/lib/editor/languageCatalog';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { formatDocument } from '@/lib/editor/codeFormat';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useCanvasSubDocs } from '@/surfaces/collaboration/collab/canvasCollabContext';
import {
  SUBDOC_TAG,
  type EditorPayload,
} from '@/surfaces/collaboration/collab/protocol/subdocProtocol';
import { textSpanChange } from '@/surfaces/collaboration/collab/protocol/textDiff';
import { useSubDocSyncContext } from '@/surfaces/collaboration/collab/sync/SubDocSyncProvider';
import { ConsolePopover } from '@/surfaces/career/interview/console/overlays';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import './collab-code-studio.css';

interface CodeDisplay {
  wrap: boolean;
  lineNumbers: boolean;
  fontSize: number;
}

const DEFAULT_DISPLAY: CodeDisplay = { wrap: true, lineNumbers: true, fontSize: 14 };

function readCodeDisplay(): CodeDisplay {
  try {
    const raw = safeLocalStorage()?.getItem(STORAGE_KEYS.INTERVIEW_CODE_DISPLAY);
    if (!raw) return DEFAULT_DISPLAY;
    const parsed = JSON.parse(raw) as Partial<CodeDisplay>;
    return {
      wrap: typeof parsed.wrap === 'boolean' ? parsed.wrap : true,
      lineNumbers: typeof parsed.lineNumbers === 'boolean' ? parsed.lineNumbers : true,
      fontSize:
        typeof parsed.fontSize === 'number' && Number.isFinite(parsed.fontSize)
          ? Math.max(12, Math.min(20, Math.round(parsed.fontSize)))
          : 14,
    };
  } catch {
    return DEFAULT_DISPLAY;
  }
}

const EXTENSIONS: Record<string, string> = {
  javascript: 'js',
  typescript: 'ts',
  python: 'py',
  go: 'go',
  cpp: 'cpp',
  c: 'c',
  java: 'java',
  rust: 'rs',
  kotlin: 'kt',
  csharp: 'cs',
  ruby: 'rb',
  swift: 'swift',
};

export function codeFilename(language: string): string {
  return `interview-solution.${EXTENSIONS[language] ?? 'txt'}`;
}

const CodeMirrorEditor = lazy(() =>
  import('@/components/code/CodeMirrorEditor').then((module) => ({
    default: module.CodeMirrorEditor,
  })),
);

function ActiveLangBadge({ language }: { language: string }) {
  const meta = resolveLanguageMeta(language);
  return (
    <span
      className={cn(
        'collab-code-toolbar__lang-badge inline-flex shrink-0 items-center gap-1 rounded-md border border-dashed px-1.5 py-0.5',
        'border-accent/35 bg-accentbg/40 text-accent',
      )}
      aria-label={`${meta.title} · ${meta.subtitle}`}
    >
      <span className="font-mono text-[length:var(--fs-2xs)] font-semibold tracking-wide">
        {meta.short}
      </span>
    </span>
  );
}

export function CollabCodeStudioToolbar() {
  const sync = useSubDocSyncContext();
  const { isHost, session } = useCanvasCollab();
  const lockLabel = sync.locked
    ? 'Unlock editor'
    : session.boardPurpose === 'study'
      ? 'Lock editor for teammates'
      : 'Lock editor for candidates';
  const payload = sync.payload as EditorPayload;
  const { copied, copy: copyText } = useCopyFeedback();
  const [copyFailed, setCopyFailed] = useState(false);

  const copy = async () => {
    setCopyFailed(!(await copyText(payload.text)));
  };

  return (
    <div className="collab-code-toolbar nodrag flex min-w-0 flex-1 flex-nowrap items-center gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <ActiveLangBadge language={payload.language} />
      <span className="collab-code-toolbar__divider mx-0.5 h-3 w-px bg-edge" aria-hidden />
      <Tooltip label="Copy code">
        <button
          tabIndex={0}
          type="button"
          onClick={() => void copy()}
          className="collab-code-toolbar__action rounded-md p-1 text-ink3 transition-colors hover:text-ink"
          aria-label="Copy code"
        >
          <CopyIcon className="h-3 w-3" />
        </button>
      </Tooltip>
      {copied && (
        <span className={cn('collab-code-toolbar__copied text-good', chromeText.xs)}>Copied</span>
      )}
      {copyFailed ? (
        <span className={cn('collab-code-toolbar__copied text-bad', chromeText.xs)} role="status">
          Couldn’t copy
        </span>
      ) : null}
      {isHost && (
        <Tooltip label={lockLabel}>
          <button
            tabIndex={0}
            type="button"
            onClick={() => sync.setLocked(!sync.locked)}
            className={cn(
              'rounded-md p-1 text-ink3 transition-colors hover:text-ink',
              'collab-code-toolbar__action',
              sync.locked && 'text-bad',
            )}
            aria-label={lockLabel}
          >
            {sync.locked ? <LockIcon className="h-3 w-3" /> : <UnlockIcon className="h-3 w-3" />}
          </button>
        </Tooltip>
      )}
      {sync.isLive && (
        <span
          className={cn('collab-code-toolbar__live ml-auto font-medium text-good', chromeText.xs)}
        >
          Live
        </span>
      )}
    </div>
  );
}

/** Language selector row above the collab editor. */
function CollabLanguageRack({
  language,
  onChange,
  disabled,
}: {
  language: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const active = resolveLanguageMeta(language);
  return (
    <div className="collab-code-head nodrag">
      <div className="collab-code-head__identity">
        <span className="collab-code-head__mark">
          <Code2Icon size={17} />
        </span>
        <span>
          <strong>Shared editor</strong>
          <small>{codeFilename(active.id)}</small>
        </span>
      </div>
      <LanguageDropdown
        languages={COLLAB_LANGUAGES}
        value={active.id}
        onChange={onChange}
        {...(disabled ? { disabled: true } : {})}
        className="collab-code-head__language"
      />
    </div>
  );
}

export function CollabCodeStudioBody() {
  const sync = useSubDocSyncContext();
  const { isCollaborating } = useCanvasCollab();
  const { emitSubDoc } = useCanvasSubDocs();
  const payload = sync.payload as EditorPayload;
  const [display, setDisplay] = useState(readCodeDisplay);
  const [goToOpen, setGoToOpen] = useState(false);
  const [lineInput, setLineInput] = useState('');
  const lineInputId = useId();
  const [caret, setCaret] = useState({ line: 1, column: 1 });
  const [actionStatus, setActionStatus] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const compact = useMediaQuery('(max-width: 599px)');
  const viewRef = useRef<EditorView | null>(null);
  const lastCursorEmit = useRef(0);

  useEffect(() => {
    try {
      safeLocalStorage()?.setItem(STORAGE_KEYS.INTERVIEW_CODE_DISPLAY, JSON.stringify(display));
    } catch {
      // Display preferences are optional when storage is unavailable.
    }
  }, [display]);

  const emitCursorLine = useCallback(
    (line: number) => {
      if (!isCollaborating) return;
      const now = Date.now();
      if (now - lastCursorEmit.current < 100) return;
      lastCursorEmit.current = now;
      emitSubDoc({
        [SUBDOC_TAG]: 'cursor',
        nodeId: 'collab-code',
        kind: 'collab-code',
        x: 0,
        y: 0,
        line,
      });
    },
    [isCollaborating, emitSubDoc],
  );

  const onChange = useCallback(
    (text: string) => sync.setPayload({ ...payload, text }),
    [sync, payload],
  );

  const setLanguage = useCallback(
    (id: string) => sync.setPayload({ ...payload, language: id }),
    [sync, payload],
  );

  // A peer's edit lands as the one span it changed, kept out of local undo.
  // CodeMirrorEditor's own value sync (a passive effect, so it runs after this)
  // replaces the whole document: a full re-parse, the caret dropped into the
  // replaced range, and a whole-document step in undo history.
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const change = textSpanChange(view.state.doc.toString(), payload.text);
    if (!change) return;
    view.dispatch({ changes: change, annotations: Transaction.addToHistory.of(false) });
  }, [payload.text]);

  const remoteCursorLines = sync.remoteCursors
    .filter((c) => c.line != null)
    .map((c) => ({ peerId: c.peerId, name: c.name, color: c.color, line: c.line! }));

  const lineCount = payload.text.split('\n').length;
  const openFind = () => {
    const view = viewRef.current;
    if (view) openSearchPanel(view);
  };
  const jumpToLine = () => {
    const view = viewRef.current;
    const target = Number(lineInput);
    if (!view || !Number.isInteger(target) || target < 1 || target > view.state.doc.lines) {
      setActionStatus(`Enter a line from 1 to ${lineCount}`);
      return;
    }
    const line = view.state.doc.line(target);
    view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
    });
    view.focus();
    setCaret({ line: target, column: 1 });
    setGoToOpen(false);
    setActionStatus('');
  };
  const formatCode = () => {
    const view = viewRef.current;
    if (!view || sync.readOnly) return;
    const before = view.state.doc.toString();
    formatDocument(view);
    setActionStatus(view.state.doc.toString() === before ? 'Already formatted' : 'Formatted');
  };
  const downloadCode = () => {
    const url = URL.createObjectURL(new Blob([payload.text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = codeFilename(payload.language);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setActionStatus(`Downloaded ${link.download}`);
  };

  return (
    <div className="collab-code-body nowheel" aria-label="Collaborative code editor">
      <CollabLanguageRack
        language={payload.language}
        onChange={setLanguage}
        disabled={sync.readOnly}
      />
      <div className="collab-code-commands nodrag" role="toolbar" aria-label="Code tools">
        <button tabIndex={0} type="button" onClick={openFind} aria-label="Find and replace in code">
          <SearchIcon size={15} /> <span>Find</span>
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => setGoToOpen((open) => !open)}
          aria-label="Go to code line"
          aria-expanded={goToOpen}
        >
          <ListOrderedIcon size={15} /> <span>Go to</span>
        </button>
        {compact ? (
          <div className="relative ml-auto">
            <button
              tabIndex={0}
              type="button"
              onClick={() => setMoreOpen((open) => !open)}
              aria-label="More code tools"
              aria-expanded={moreOpen}
            >
              <MoreHorizontalIcon size={16} /> More
            </button>
            <ConsolePopover
              open={moreOpen}
              onClose={() => setMoreOpen(false)}
              align="right"
              width="w-56"
              label="More code tools"
            >
              <div className="collab-code-mobile-menu">
                <strong>Editor</strong>
                <button
                  tabIndex={sync.readOnly ? -1 : 0}
                  type="button"
                  onClick={() => {
                    formatCode();
                    setMoreOpen(false);
                  }}
                  disabled={sync.readOnly}
                  aria-label="Format code"
                >
                  <WandSparklesIcon size={15} /> Format
                </button>
                <button
                  tabIndex={sync.readOnly ? -1 : 0}
                  type="button"
                  onClick={() => {
                    if (viewRef.current) undo(viewRef.current);
                    setMoreOpen(false);
                  }}
                  disabled={sync.readOnly}
                  aria-label="Undo code edit"
                >
                  <Undo2Icon size={15} /> Undo
                </button>
                <button
                  tabIndex={sync.readOnly ? -1 : 0}
                  type="button"
                  onClick={() => {
                    if (viewRef.current) redo(viewRef.current);
                    setMoreOpen(false);
                  }}
                  disabled={sync.readOnly}
                  aria-label="Redo code edit"
                >
                  <Redo2Icon size={15} /> Redo
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => {
                    downloadCode();
                    setMoreOpen(false);
                  }}
                  aria-label="Download code file"
                >
                  <DownloadIcon size={15} /> Download
                </button>
                <strong>Display</strong>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() =>
                    setDisplay((current) => ({ ...current, lineNumbers: !current.lineNumbers }))
                  }
                  aria-pressed={display.lineNumbers}
                  aria-label={display.lineNumbers ? 'Hide line numbers' : 'Show line numbers'}
                >
                  <ListOrderedIcon size={15} /> Line numbers {display.lineNumbers ? 'on' : 'off'}
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => setDisplay((current) => ({ ...current, wrap: !current.wrap }))}
                  aria-pressed={display.wrap}
                >
                  Wrap {display.wrap ? 'on' : 'off'}
                </button>
                <div className="collab-code-mobile-menu__font">
                  <span>Font size</span>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() =>
                      setDisplay((current) => ({
                        ...current,
                        fontSize: Math.max(12, current.fontSize - 1),
                      }))
                    }
                    disabled={display.fontSize <= 12}
                    aria-label="Decrease code font size"
                  >
                    <MinusIcon size={14} />
                  </button>
                  <span>{display.fontSize}</span>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() =>
                      setDisplay((current) => ({
                        ...current,
                        fontSize: Math.min(20, current.fontSize + 1),
                      }))
                    }
                    disabled={display.fontSize >= 20}
                    aria-label="Increase code font size"
                  >
                    <PlusIcon size={14} />
                  </button>
                </div>
              </div>
            </ConsolePopover>
          </div>
        ) : (
          <>
            <button
              tabIndex={sync.readOnly ? -1 : 0}
              type="button"
              onClick={formatCode}
              disabled={sync.readOnly}
              aria-label="Format code"
            >
              <WandSparklesIcon size={15} /> <span>Format</span>
            </button>
            <span className="collab-code-commands__divider" aria-hidden />
            <button
              tabIndex={sync.readOnly ? -1 : 0}
              type="button"
              onClick={() => {
                if (viewRef.current) undo(viewRef.current);
              }}
              disabled={sync.readOnly}
              aria-label="Undo code edit"
              title="Undo (⌘Z)"
            >
              <Undo2Icon size={15} />
            </button>
            <button
              tabIndex={sync.readOnly ? -1 : 0}
              type="button"
              onClick={() => {
                if (viewRef.current) redo(viewRef.current);
              }}
              disabled={sync.readOnly}
              aria-label="Redo code edit"
              title="Redo (⇧⌘Z)"
            >
              <Redo2Icon size={15} />
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={downloadCode}
              aria-label="Download code file"
              title={codeFilename(payload.language)}
            >
              <DownloadIcon size={15} /> <span>Download</span>
            </button>
          </>
        )}
      </div>
      {goToOpen ? (
        <form
          className="collab-code-goto nodrag"
          onSubmit={(event) => {
            event.preventDefault();
            jumpToLine();
          }}
        >
          <label htmlFor={lineInputId}>Go to line</label>
          <input
            id={lineInputId}
            type="number"
            min={1}
            max={lineCount}
            value={lineInput}
            onChange={(event) => setLineInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              setGoToOpen(false);
              // The field unmounts under the keyboard; hand focus back to the code.
              viewRef.current?.focus();
            }}
            placeholder={`1–${lineCount}`}
            autoFocus
          />
          <button tabIndex={0} type="submit">
            Go
          </button>
        </form>
      ) : null}
      <div className="collab-code-editor">
        <Suspense fallback={<div className="h-full min-h-0 flex-1" aria-hidden="true" />}>
          <CodeMirrorEditor
            value={payload.text}
            lang={payload.language}
            readOnly={sync.readOnly}
            wrap={display.wrap}
            lineNumbers={display.lineNumbers}
            dark={sync.dark}
            minHeight="0"
            fontSize={display.fontSize}
            lineHeight="relaxed"
            onChange={onChange}
            onSelectionLine={(line, column) => {
              setCaret({ line, column });
              emitCursorLine(line);
            }}
            onView={(view) => {
              viewRef.current = view;
              if (view) {
                const head = view.state.selection.main.head;
                const line = view.state.doc.lineAt(head);
                setCaret({ line: line.number, column: head - line.from + 1 });
              }
            }}
            className="h-full min-h-0 flex-1"
          />
        </Suspense>
      </div>
      <footer className="collab-code-status nodrag">
        <div
          className="collab-code-status__position"
          aria-label={`Line ${caret.line}, column ${caret.column}`}
        >
          Ln {caret.line}, Col {caret.column}
          <span aria-hidden>·</span>
          {lineCount} {lineCount === 1 ? 'line' : 'lines'}
        </div>
        {remoteCursorLines.length > 0 ? (
          <div className="collab-code-status__peers" aria-label="Teammate cursors">
            {remoteCursorLines.map((cursor) => (
              <span key={cursor.peerId} style={{ color: cursor.color }}>
                {cursor.name} · L{cursor.line}
              </span>
            ))}
          </div>
        ) : null}
        <span className="collab-code-status__message" role="status">
          {actionStatus}
        </span>
        {!compact ? (
          <div className="collab-code-status__display" role="group" aria-label="Code display">
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                setDisplay((current) => ({ ...current, lineNumbers: !current.lineNumbers }))
              }
              aria-label={display.lineNumbers ? 'Hide line numbers' : 'Show line numbers'}
              aria-pressed={display.lineNumbers}
            >
              <ListOrderedIcon size={14} /> <span>Lines</span>
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setDisplay((current) => ({ ...current, wrap: !current.wrap }))}
              aria-pressed={display.wrap}
              className="collab-code-body__wrap"
            >
              Wrap {display.wrap ? 'on' : 'off'}
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                setDisplay((current) => ({
                  ...current,
                  fontSize: Math.max(12, current.fontSize - 1),
                }))
              }
              disabled={display.fontSize <= 12}
              aria-label="Decrease code font size"
            >
              <MinusIcon className="size-3.5" />
            </button>
            <span
              className="collab-code-status__font"
              aria-label={`Code font size ${display.fontSize} pixels`}
            >
              {display.fontSize}
            </span>
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                setDisplay((current) => ({
                  ...current,
                  fontSize: Math.min(20, current.fontSize + 1),
                }))
              }
              disabled={display.fontSize >= 20}
              aria-label="Increase code font size"
            >
              <PlusIcon className="size-3.5" />
            </button>
          </div>
        ) : null}
      </footer>
    </div>
  );
}

/** Panel body entry — toolbar lives in PanelNode header for collab-code. */
export function CollabEditorPanelBody() {
  return <CollabCodeStudioBody />;
}
