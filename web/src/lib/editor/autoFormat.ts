import type { Extension } from '@codemirror/state';
import { language } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { formatEditorText } from './codeFormat';
import { isProgrammaticDraftSync } from './syncDraftToEditorView';

const WHITESPACE = /\s/;

/** How many non-whitespace characters precede `pos`: survives any re-indent. */
function codeCharsBefore(text: string, pos: number): number {
  let count = 0;
  for (let i = 0; i < pos && i < text.length; i++) if (!WHITESPACE.test(text[i]!)) count++;
  return count;
}

/**
 * Where `count` code characters have been passed in `text`. A caret that sat
 * directly before code stays directly before that same character (not at the
 * end of the line above); one that sat after code stays right after it.
 */
function caretAfterCodeChars(text: string, count: number, beforeCode: boolean): number {
  let seen = 0;
  for (let i = 0; i < text.length; i++) {
    if (WHITESPACE.test(text[i]!)) continue;
    if (beforeCode && seen === count) return i;
    seen++;
    if (!beforeCode && seen === count) return i + 1;
  }
  return text.length;
}

/**
 * Format the whole document and keep the caret on the same code character, so
 * an automatic format never throws the learner to the end of the file the way
 * a whole-document replace would.
 */
export function formatKeepingCaret(view: EditorView, precomputed?: string): boolean {
  const { state } = view;
  if (state.readOnly) return false;
  const current = state.doc.toString();
  let formatted: string;
  try {
    formatted = precomputed ?? formatEditorText(state).replace(/[ \t]+$/gm, '');
  } catch {
    // A formatter failure on half-written code must never cost the learner a keystroke.
    return false;
  }
  if (formatted === current) return false;
  const head = state.selection.main.head;
  const passed = codeCharsBefore(current, head);
  const beforeCode = head < current.length && !WHITESPACE.test(current[head]!);
  view.dispatch({
    changes: { from: 0, to: current.length, insert: formatted },
    selection: { anchor: caretAfterCodeChars(formatted, passed, beforeCode || passed === 0) },
    userEvent: 'format.auto',
  });
  return true;
}

/**
 * Strings, chars and comments in source order. Formatting may move them and
 * change the space between them, never their insides.
 */
function literalTokens(text: string, lang: string): string[] {
  const hashComments = lang === 'python';
  const tokens: string[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    const next = text[i + 1];
    if ((hashComments && ch === '#') || (!hashComments && ch === '/' && next === '/')) {
      const end = text.indexOf('\n', i);
      tokens.push(text.slice(i, end === -1 ? text.length : end).trimEnd());
      i = end === -1 ? text.length : end;
      continue;
    }
    if (!hashComments && ch === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end === -1 ? text.length : end + 2;
      tokens.push(text.slice(i, stop));
      i = stop;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== ch && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      tokens.push(text.slice(i, j + 1));
      i = j + 1;
      continue;
    }
    i++;
  }
  return tokens;
}

/** A JS/TS regex literal in an expression position: `.replace(/[^a-z]/g, '')`. */
const REGEX_LITERAL =
  /(?:^|[=(,:[!&|?{};+\-*%<>~^]|\breturn|\btypeof)\s*\/(?![/*])(?:\\.|[^/\n\\])+\/[a-z]*/m;

/**
 * Whether an automatic format is certain to keep the program's meaning. The
 * formatter works line by line on protected one-line literals, so anything a
 * line cannot contain safely — multi-line strings, raw/template strings, regex
 * literals — opts the document out, and any change inside a string or comment
 * rejects the result. The Format button still formats on request.
 */
function safeToAutoFormat(before: string, after: string, lang: string): boolean {
  if (before.includes('"""') || before.includes("'''") || before.includes('`')) return false;
  if ((lang === 'javascript' || lang === 'typescript') && REGEX_LITERAL.test(before)) return false;
  const a = literalTokens(before, lang);
  const b = literalTokens(after, lang);
  return a.length === b.length && a.every((token, index) => token === b[index]);
}

/** Views edited since their last automatic format; shared so a run can settle one. */
const pendingFormat = new WeakSet<EditorView>();

/**
 * The learner just ran the code as it stands (a keyboard run never blurs the
 * editor). Formatting it on the next blur would count as an edit and retire
 * the result they are about to read, so the pending format is dropped.
 */
export function settleAutoFormat(view: EditorView | null | undefined): void {
  if (view) pendingFormat.delete(view);
}

function autoFormat(view: EditorView): void {
  if (view.state.readOnly) return;
  const lang = view.state.facet(language)?.name ?? '';
  const before = view.state.doc.toString();
  let after: string;
  try {
    after = formatEditorText(view.state).replace(/[ \t]+$/gm, '');
  } catch {
    return;
  }
  if (after === before || !safeToAutoFormat(before, after, lang)) return;
  formatKeepingCaret(view, after);
}

/**
 * Format by default: right after a paste or drop, and when the learner leaves
 * an editor they changed (clicking Run blurs it first, so runs see tidy code).
 * Typing itself is never interrupted.
 */
export function autoFormatExtension(): Extension {
  return [
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      const { view } = update;
      if (isProgrammaticDraftSync(update)) {
        pendingFormat.delete(view);
        return;
      }
      const userEdit = update.transactions.some(
        (tr) => tr.isUserEvent('input') || tr.isUserEvent('delete') || tr.isUserEvent('move'),
      );
      if (userEdit) pendingFormat.add(view);
      const pasted = update.transactions.some(
        (tr) => tr.isUserEvent('input.paste') || tr.isUserEvent('input.drop'),
      );
      if (!pasted) return;
      // A listener may not dispatch mid-update; format once the paste has landed.
      const pastedDoc = update.state.doc;
      setTimeout(() => {
        if (!view.dom.isConnected || !pendingFormat.has(view) || view.state.doc !== pastedDoc)
          return;
        pendingFormat.delete(view);
        autoFormat(view);
      }, 0);
    }),
    EditorView.domEventHandlers({
      blur: (_event, view) => {
        if (!pendingFormat.has(view)) return false;
        pendingFormat.delete(view);
        autoFormat(view);
        return false;
      },
    }),
  ];
}
