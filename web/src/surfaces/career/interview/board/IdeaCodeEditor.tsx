import { chordHint } from '@/lib/utils/keyboard';
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type FocusEvent,
  type KeyboardEvent,
  type WheelEvent,
} from 'react';
import { CheckIcon, CopyIcon, Loader2Icon, PlayIcon, SquareIcon, WrapTextIcon } from 'lucide-react';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { ideaBodyLimit } from './ideaBoardDocument';
import { dropTypedStart, typedStartFor } from './ideaTypedStart';
import { blurLeavesCard, focusCard } from './ideaCardBodyKit';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import {
  BIG_O_PRESETS,
  CODE_LANGUAGES,
  backspaceEdit,
  codeLanguageOf,
  commentEdit,
  countLines,
  detectCodeLanguage,
  highlightCode,
  indentEdit,
  indentUnit,
  languageInfo,
  lineComment,
  newlineEdit,
  pairEdit,
  syncProblemMeta,
  tabSizeOf,
  type CodeEdit,
  type CodeToken,
} from './ideaCodeCardHelpers';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { pendingFocusOf, tokenSignature } from './ideaCodeShared';

const CodeRow = memo(
  function CodeRow({ n, tokens }: { n: number; tokens: CodeToken[]; sig: string }) {
    return (
      <span className="idea-code__row">
        <span className="idea-code__ln" aria-hidden>
          {n}
        </span>
        <span className="idea-code__src">
          {tokens.map((token, index) =>
            token.t === 'txt' ? (
              token.v
            ) : (
              <span key={index} className={`idea-code__t-${token.t}`}>
                {token.v}
              </span>
            ),
          )}
        </span>
      </span>
    );
  },
  (a, b) => a.n === b.n && a.sig === b.sig,
);

// Memoised: `lines` is memoised upstream, so board re-renders skip re-tokenising.
export const CodeRows = memo(function CodeRows({ lines }: { lines: CodeToken[][] }) {
  return (
    <>
      {lines.map((tokens, index) => (
        <CodeRow key={index} n={index + 1} tokens={tokens} sig={tokenSignature(tokens)} />
      ))}
    </>
  );
});

function CodeCopyButton({ code }: { code: string }) {
  const { copied, copy } = useCopyFeedback();
  return (
    <button
      tabIndex={0}
      type="button"
      className="idea-code__copy nodrag nopan"
      data-copied={copied || undefined}
      aria-label={copied ? 'Code copied' : 'Copy code'}
      title="Copy code"
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        void copy(code);
      }}
    >
      {copied ? <CheckIcon size={11} aria-hidden /> : <CopyIcon size={11} aria-hidden />}
      <span>{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

export function CodeEditor({
  note,
  board,
  env,
  setEditing,
  running,
  onRun,
  onCancel,
}: IdeaNodeBodyProps & { running?: boolean; onRun?: () => void; onCancel?: () => void }) {
  const runtime = useAppRuntime();
  const shared = note.body;
  // The textarea reads this draft, never the board directly: the board's echo of
  // a keystroke can land a render (or several) late, and a controlled textarea
  // handed a stale value snaps its caret to the end, scattering the next keys.
  const [code, setCode] = useState(shared);
  const codeRef = useRef(code);
  codeRef.current = code;
  /** Values this editor wrote that the board may still echo back, oldest first. */
  const sent = useRef<string[]>([]);
  /** Caret to restore after the next draft change (a teammate's edit, a fallback write). */
  const pendingCaret = useRef<[number, number] | null>(null);
  const language = codeLanguageOf(note);
  const limit = ideaBodyLimit('code');
  const wrap = note.meta.wrap === true;
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const langRef = useRef<HTMLSelectElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  /** Where the caret should be; re-applied when the code changes under it. */
  const selection = useRef<[number, number]>([code.length, code.length]);
  const lines = useMemo(() => highlightCode(code, language), [code, language]);
  const tab = tabSizeOf(note);
  const unit = useMemo(() => indentUnit(code, language, tab), [code, language, tab]);
  const listId = `idea-code-bigo-${note.id}`;

  useEffect(() => {
    board.checkpoint();
    const pendingFocus = pendingFocusOf(runtime);
    const target = pendingFocus?.get(note.id) ?? 'code';
    pendingFocus?.delete(note.id);
    // A typed first key (type-to-edit) lands at the end of the code; read once.
    const typed = target === 'code' ? typedStartFor(note.id, runtime) : '';
    dropTypedStart(note.id, runtime);
    if (target === 'lang') langRef.current?.focus({ preventScroll: true });
    else if (target === 'time') timeRef.current?.focus({ preventScroll: true });
    else if (inputRef.current) {
      const input = inputRef.current;
      input.focus({ preventScroll: true });
      input.setSelectionRange(input.value.length, input.value.length);
      if (typed) {
        const next = (input.value + typed).slice(0, limit);
        commit(next);
        selection.current = [next.length, next.length];
      }
    }
    // Mount only: one undo step and one focus per editing session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The board's value changed: our own echo (possibly a stale one) is dropped;
  // anything else is a teammate's edit, adopted with our caret kept on the same
  // text, shifted when their change landed before it.
  useLayoutEffect(() => {
    const echo = sent.current.indexOf(shared);
    if (echo >= 0) {
      sent.current = sent.current.slice(echo + 1);
      return;
    }
    sent.current = [];
    const before = codeRef.current;
    if (before === shared) return;
    const input = inputRef.current;
    if (input && document.activeElement === input) {
      let prefix = 0;
      const limitPrefix = Math.min(before.length, shared.length);
      while (prefix < limitPrefix && before[prefix] === shared[prefix]) prefix++;
      const shift = shared.length - before.length;
      const move = (at: number) =>
        Math.max(0, Math.min(shared.length, at > prefix ? at + shift : at));
      pendingCaret.current = [move(input.selectionStart), move(input.selectionEnd)];
    }
    setCode(shared);
  }, [shared]);

  useLayoutEffect(() => {
    const caret = pendingCaret.current;
    const input = inputRef.current;
    if (!caret || !input) return;
    pendingCaret.current = null;
    selection.current = caret;
    input.setSelectionRange(caret[0], caret[1]);
  }, [code]);

  const commit = (value: string) => {
    const next = value.slice(0, limit);
    setCode(next);
    sent.current.push(next);
    if (sent.current.length > 64) sent.current.shift();
    board.updateNote(note.id, { body: next });
    env.reportActivity?.('code', note.id);
  };

  const [caretLine, setCaretLine] = useState(-1);
  const remember = (input: HTMLTextAreaElement) => {
    selection.current = [input.selectionStart, input.selectionEnd];
    const collapsed = input.selectionStart === input.selectionEnd;
    let line = 0;
    if (collapsed)
      for (let i = 0; i < input.selectionStart; i++) if (input.value[i] === '\n') line++;
    setCaretLine(collapsed ? line : -1);
  };

  const finish = (refocusCard: boolean) => {
    if (finished.current) return;
    finished.current = true;
    syncProblemMeta(note, board);
    setEditing(false);
    if (refocusCard) focusCard(rootRef.current);
  };

  const apply = (edit: CodeEdit) => {
    const input = inputRef.current;
    if (!input) return;
    // Nothing to write (stepping over a closer): only the caret moves.
    if (edit.from === edit.to && !edit.insert) {
      selection.current = [edit.selStart, edit.selEnd];
      input.setSelectionRange(edit.selStart, edit.selEnd);
      remember(input);
      return;
    }
    const expected = input.value.slice(0, edit.from) + edit.insert + input.value.slice(edit.to);
    input.setSelectionRange(edit.from, edit.to);
    let native = false;
    try {
      // insertText keeps the browser's own undo stack; fall back to a direct write.
      native =
        typeof document.execCommand === 'function' &&
        document.execCommand('insertText', false, edit.insert);
    } catch {
      native = false;
    }
    if (!native || input.value !== expected) {
      // The draft re-render rewrites the value; put the caret back after it.
      if (expected.slice(0, limit) !== codeRef.current)
        pendingCaret.current = [edit.selStart, edit.selEnd];
      commit(expected);
    }
    selection.current = [edit.selStart, edit.selEnd];
    input.setSelectionRange(edit.selStart, edit.selEnd);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    const mod = event.metaKey || event.ctrlKey;
    if (event.key === 'Enter' && mod) {
      event.preventDefault();
      event.stopPropagation();
      if (onRun) {
        onRun();
      } else {
        finish(true);
      }
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      finish(true);
      return;
    }
    const input = event.currentTarget;
    const state = { value: input.value, start: input.selectionStart, end: input.selectionEnd };
    let edit: CodeEdit | null = null;
    if (event.key === 'Tab' && !mod && !event.altKey)
      edit = indentEdit(state, unit, event.shiftKey);
    else if (event.key === 'Enter' && !event.shiftKey && !event.altKey)
      edit = newlineEdit(state, unit, language);
    else if (event.key === 'Backspace' && !mod && !event.altKey && !event.shiftKey)
      edit = backspaceEdit(state, unit);
    else if (event.key === '/' && mod) edit = commentEdit(state, lineComment(language));
    else if (event.key.length === 1 && !mod && !event.altKey)
      edit = pairEdit(state, event.key, unit);
    if (!edit) return;
    event.preventDefault();
    apply(edit);
  };

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (code.trim()) return;
    const guess = detectCodeLanguage(event.clipboardData.getData('text/plain'));
    if (!guess || guess === language || (guess === 'javascript' && language === 'typescript'))
      return;
    board.updateNote(note.id, { language: guess });
    env.notify(`Detected ${languageInfo(guess).label}`);
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (blurLeavesCard(event)) finish(false);
  };

  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey) return;
    const scroller = event.currentTarget;
    // Scroll the code, not the board, when there is somewhere to scroll.
    if (
      scroller.scrollHeight > scroller.clientHeight + 1 ||
      scroller.scrollWidth > scroller.clientWidth + 1
    )
      event.stopPropagation();
  };

  const complexityField = (key: 'time' | 'space') => (
    <input
      ref={key === 'time' ? timeRef : undefined}
      className="idea-code__bigo"
      aria-label={key === 'time' ? 'Time complexity' : 'Space complexity'}
      title={key === 'time' ? 'Time complexity' : 'Space complexity'}
      placeholder={key === 'time' ? 'Time' : 'Space'}
      list={listId}
      maxLength={24}
      spellCheck={false}
      value={typeof note.meta[key] === 'string' ? (note.meta[key] as string) : ''}
      onChange={(event) =>
        board.setNoteMeta(note.id, {
          [key]: event.target.value.trim() ? event.target.value.slice(0, 24) : null,
        })
      }
      onKeyDown={(event) => {
        if (event.key === 'Escape' || event.key === 'Enter') {
          event.preventDefault();
          if (event.key === 'Escape') finish(true);
          else inputRef.current?.focus({ preventScroll: true });
        }
      }}
    />
  );

  const length = code.length;
  return (
    <div ref={rootRef} className="idea-code__editor" onBlur={onBlur}>
      <div
        className="idea-code__bar"
        // Buttons here must not steal focus from the editor (Safari/Firefox
        // blur it first), and their keys must not reach board shortcuts.
        onMouseDown={(event) => {
          if ((event.target as Element).closest('button')) event.preventDefault();
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          // Esc saves from anywhere in the editor, the language picker included.
          if (event.key === 'Escape' && !event.defaultPrevented) {
            event.preventDefault();
            finish(true);
          }
        }}
      >
        <select
          ref={langRef}
          className="idea-code__select"
          aria-label="Code language"
          value={language}
          onChange={(event) => {
            board.checkpoint();
            board.updateNote(note.id, { language: event.target.value });
          }}
        >
          {CODE_LANGUAGES.map((lang) => (
            <option key={lang.id} value={lang.id}>
              {lang.label}
            </option>
          ))}
        </select>
        {complexityField('time')}
        {complexityField('space')}
        <datalist id={listId}>
          {BIG_O_PRESETS.map((value) => (
            <option key={value} value={value} />
          ))}
        </datalist>
        <button
          tabIndex={0}
          type="button"
          className="idea-code__tool"
          aria-label="Word wrap"
          aria-pressed={wrap}
          title="Word wrap"
          onClick={() => {
            board.checkpoint();
            board.setNoteMeta(note.id, { wrap: wrap ? null : true });
          }}
        >
          <WrapTextIcon size={12} aria-hidden />
        </button>
        <span
          className="idea-code__count"
          data-near={length > limit * 0.9 || undefined}
          title={`${length} of ${limit} characters`}
        >
          {countLines(code)} ln
          {length > limit / 2 ? ` · ${length}/${Math.round(limit / 1000)}k` : ''}
        </span>
        {code.trim().length > 0 && onRun ? (
          running && onCancel ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-code__run-btn idea-code__run-btn--cancel"
              title="Cancel execution"
              aria-label="Cancel execution"
              onClick={onCancel}
            >
              <SquareIcon size={11} fill="currentColor" aria-hidden />
              <span>Stop</span>
            </button>
          ) : (
            <button
              tabIndex={running ? -1 : 0}
              type="button"
              className="idea-code__run-btn"
              title="Run code with Piston"
              aria-label="Run code"
              disabled={running}
              onClick={onRun}
            >
              {running ? (
                <Loader2Icon size={11} className="idea-code__spin" aria-hidden />
              ) : (
                <PlayIcon size={11} fill="currentColor" aria-hidden />
              )}
              <span>{running ? 'Running…' : 'Run'}</span>
            </button>
          )
        ) : null}
        <button
          tabIndex={0}
          type="button"
          className="idea-code__done"
          title={`Done (Esc · ${chordHint('⌘⏎')})`}
          onClick={() => finish(true)}
        >
          <CheckIcon size={11} aria-hidden />
          <span>Done</span>
        </button>
      </div>
      <div className="idea-code__scroll" onWheel={onWheel}>
        <div className="idea-code__layer">
          {caretLine >= 0 && !wrap ? (
            <span
              className="idea-code__active-line"
              aria-hidden
              style={{ ['--ic-at' as string]: String(caretLine) }}
            />
          ) : null}
          <pre className="idea-code__pre" aria-hidden>
            <CodeRows lines={lines} />
          </pre>
          <textarea
            ref={inputRef}
            className="idea-code__input"
            aria-label="Code editor"
            value={code}
            maxLength={limit}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap={wrap ? 'soft' : 'off'}
            placeholder="Write or paste code…"
            onChange={(event) => {
              commit(event.target.value);
              remember(event.target);
            }}
            onSelect={(event) => remember(event.currentTarget)}
            onFocus={(event) => remember(event.currentTarget)}
            onBlur={() => setCaretLine(-1)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
          />
        </div>
      </div>
      {code.trim() ? <CodeCopyButton code={code} /> : null}
    </div>
  );
}
