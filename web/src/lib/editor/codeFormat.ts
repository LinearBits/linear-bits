import { selectLine, selectParentSyntax } from '@codemirror/commands';
import { ensureSyntaxTree, indentRange, indentUnit, language } from '@codemirror/language';
import { Compartment, EditorSelection, EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap, type Command } from '@codemirror/view';
import { normalizeEditorLanguage } from './languageAliases';
import { languageExtension } from './languageExtension';
import { applySpacingOnly, formatCompleteSource } from './styleFormat';
import { keepingMultilineStrings } from './styleLiterals';

/** Tab for Go, four spaces for Python and Java, two for the rest: what Format writes. */
export function editorIndentForLang(lang?: string): { unit: string; size: number } {
  // Normalize first — a raw compare missed the `golang` alias and silently indented
  // Go source with two spaces, which gofmt then rejects.
  const id = normalizeEditorLanguage(lang);
  if (id === 'go') return { unit: '\t', size: 4 };
  if (id === 'python' || id === 'java') return { unit: '    ', size: 4 };
  return { unit: '  ', size: 2 };
}

export function indentExtensionsForLang(lang?: string): Extension[] {
  const { unit, size } = editorIndentForLang(lang);
  return [indentUnit.of(unit), EditorState.tabSize.of(size)];
}

const READ_ONLY_REF = [EditorState.readOnly.of(true), EditorView.editable.of(false)];

export const referencePaneReadOnly = READ_ONLY_REF;

function leadingIndentChanged(before: string, after: string): boolean {
  let posA = 0;
  let posB = 0;
  while (posA < before.length || posB < after.length) {
    let wsA = posA;
    while (wsA < before.length && (before[wsA] === ' ' || before[wsA] === '\t')) wsA++;
    let wsB = posB;
    while (wsB < after.length && (after[wsB] === ' ' || after[wsB] === '\t')) wsB++;

    const lenA = wsA - posA;
    const lenB = wsB - posB;
    if (lenA !== lenB) return true;
    for (let i = 0; i < lenA; i++) {
      if (before[posA + i] !== after[posB + i]) return true;
    }

    const nextNlA = before.indexOf('\n', wsA);
    const nextNlB = after.indexOf('\n', wsB);
    if ((nextNlA === -1) !== (nextNlB === -1)) return true;

    posA = nextNlA === -1 ? before.length : nextNlA + 1;
    posB = nextNlB === -1 ? after.length : nextNlB + 1;
  }
  return false;
}

export { braceFormat } from './styleFormat';

/**
 * Read the document's language from CodeMirror's own `language` facet, which carries the
 * real grammar name ('go' | 'javascript' | 'typescript' | 'python' | 'java').
 *
 * The indent-unit heuristic below is only a fallback: on its own it can answer nothing but
 * 'go' or 'javascript', so a Python or Java draft was formatted with brace rules — which
 * re-emits every line at brace depth and flattened the whole file's indentation.
 */
function inferLangFromState(state: EditorState): string {
  const grammar = state.facet(language)?.name;
  if (grammar) return grammar;
  return state.facet(indentUnit)[0] === '\t' ? 'go' : 'javascript';
}

/**
 * Complete format pipeline:
 *   1. `formatCompleteSource` – spacing + inline-brace expansion + brace-depth indent
 *   2. CM language service `indentRange` – replaces brace-depth indent when the
 *      parser can build a full syntax tree (handles edge cases better)
 *   3. `applySpacingOnly` – spacing-only cleanup on the final result without
 *      re-running the full re-indent (which would undo step 2)
 */
export function formatEditorText(state: EditorState, lang?: string): string {
  const resolvedLang = (lang ?? inferLangFromState(state)).trim();
  return keepingMultilineStrings(state.doc.toString(), resolvedLang, (masked) =>
    formatMaskedText(masked, resolvedLang),
  );
}

function formatMaskedText(original: string, resolvedLang: string): string {
  // Step 1 – brace-aware full format (always works, even on partial code)
  let text = formatCompleteSource(original, resolvedLang);

  // Step 2 – try the CM language service; Python's significant indentation must stay stable.
  const langExt = languageExtension(resolvedLang);
  if (langExt && normalizeEditorLanguage(resolvedLang) !== 'python') {
    try {
      const tempState = EditorState.create({
        doc: text,
        extensions: [...indentExtensionsForLang(resolvedLang), langExt],
      });
      ensureSyntaxTree(tempState, tempState.doc.length, 5000);
      const changes = indentRange(tempState, 0, tempState.doc.length);
      const cmIndented = changes.apply(tempState.doc).toString();

      // Accept CM result only when it actually changed leading whitespace
      if (leadingIndentChanged(text, cmIndented)) {
        text = cmIndented;
      }
    } catch {
      // Keep the deterministic fallback formatter.
    }
  }

  // Step 3 – re-apply spacing rules without touching indentation
  return applySpacingOnly(text, resolvedLang);
}

function applyFormattedText(view: EditorView, formatted: string): boolean {
  const current = view.state.doc.toString();
  if (formatted === current) return false;
  view.dispatch({
    changes: { from: 0, to: current.length, insert: formatted },
    userEvent: 'format.indent',
  });
  return true;
}

/** Format a line-bounded slice of the document (used for selection indent). */
export function formatSelectedText(
  state: EditorState,
  from: number,
  to: number,
  lang?: string,
): { text: string; from: number; to: number } {
  const resolvedLang = (lang ?? inferLangFromState(state)).trim();
  const safeFrom = Math.max(0, Math.min(from, state.doc.length));
  const safeTo = Math.max(safeFrom, Math.min(to, state.doc.length));
  const fromLine = state.doc.lineAt(safeFrom);
  const toLine = state.doc.lineAt(safeTo);
  const sliceFrom = fromLine.from;
  const sliceTo = toLine.to;
  const fromLineNo = fromLine.number;
  const toLineNo = toLine.number;

  const originalSlice = state.sliceDoc(sliceFrom, sliceTo);
  const langExt = languageExtension(resolvedLang);
  if (langExt) {
    try {
      const tempState = EditorState.create({
        doc: state.doc.toString(),
        extensions: [...indentExtensionsForLang(resolvedLang), langExt],
      });
      ensureSyntaxTree(tempState, tempState.doc.length, 5000);
      const changes = indentRange(tempState, sliceFrom, sliceTo);
      const newDoc = changes.apply(tempState.doc);
      const newFrom = newDoc.line(fromLineNo).from;
      const newTo = newDoc.line(toLineNo).to;
      const spaced = applySpacingOnly(newDoc.sliceString(newFrom, newTo), resolvedLang);
      // The grammar indent is preferred when it actually moves whitespace.
      // A no-op tree (partial Go, or a pack that declines the range) must
      // still fall through to the brace-depth formatter below.
      if (leadingIndentChanged(originalSlice, spaced)) {
        return { text: spaced, from: sliceFrom, to: sliceTo };
      }
    } catch {
      // Fall through to deterministic slice formatting.
    }
  }

  const formatted = formatEditorText(state, resolvedLang);
  const formattedLines = formatted.split('\n');
  if (formattedLines.length === state.doc.lines) {
    return {
      text: formattedLines.slice(fromLineNo - 1, toLineNo).join('\n'),
      from: sliceFrom,
      to: sliceTo,
    };
  }

  return {
    text: formatCompleteSource(originalSlice, resolvedLang),
    from: sliceFrom,
    to: sliceTo,
  };
}

/**
 * Auto-select the enclosing block (or current line) and re-indent it.
 * With an existing multi-line selection, indents only the selected lines.
 */
export const autoSelectAndIndent: Command = (view) => {
  if (view.state.readOnly) return false;

  if (view.state.selection.main.empty) {
    if (!selectParentSyntax(view)) {
      selectLine(view);
    }
  }

  const { state } = view;
  const range = state.selection.main;
  const { text, from, to } = formatSelectedText(state, range.from, range.to);
  const current = state.sliceDoc(from, to);
  if (text === current) return true;

  view.dispatch({
    changes: { from, to, insert: text },
    selection: EditorSelection.range(from, from + text.length),
    userEvent: 'format.indent',
  });
  return true;
};

/** Format reference + draft panes with matching indent/spacing. */
export function formatTwinViews(
  reference: EditorView,
  draft: EditorView,
  opts: {
    lang?: string;
    referenceReadOnlyComp: Compartment;
  },
): void {
  const draftFormatted = formatEditorText(draft.state, opts.lang);
  const refFormatted = formatEditorText(reference.state, opts.lang);

  // The draft dispatch's updateListener already propagates the formatted draft upward,
  // so no explicit onDraftChange call is needed here (avoids a duplicate state write).
  applyFormattedText(draft, draftFormatted);

  reference.dispatch({ effects: opts.referenceReadOnlyComp.reconfigure([]) });
  applyFormattedText(reference, refFormatted);
  reference.dispatch({ effects: opts.referenceReadOnlyComp.reconfigure(referencePaneReadOnly) });
}

/** Re-indent one editable document and trim trailing whitespace. */
export const formatDocument: Command = (view) => {
  const { state } = view;
  if (state.readOnly) return false;
  const formatted = formatEditorText(state);
  applyFormattedText(view, formatted);
  return true;
};

/** Keymap that formats both panes (draft pane only — higher precedence than `formatDocument`). */
export function formatBothKeymap(formatBoth: () => void): Extension {
  return keymap.of([{ key: 'Mod-Shift-f', run: () => (formatBoth(), true) }]);
}

export type AlignDelimiter = '=' | ':';

// String literals and comments (`//=` is Python floor-assign, not a comment).
const ALIGN_LITERAL_RE =
  /`[^`\\]*(?:\\.[^`\\]*)*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\/|\/\/(?!=).*/g;

/** Split a line into [prefix, delimiter, suffix] for column alignment. */
export function splitForAlign(
  line: string,
  delimiter: AlignDelimiter,
): [string, string, string] | null {
  // Match on a same-length copy with literals blanked, so a delimiter inside a
  // string or comment is never padded; slice the real line at the matched offsets.
  const masked = line.replace(ALIGN_LITERAL_RE, (m) => '\x00'.repeat(m.length));
  const cut = (m: RegExpMatchArray | null): [string, string, string] | null => {
    if (!m) return null;
    const at = (m[1] ?? '').length;
    const end = at + (m[2] ?? '').length;
    return [line.slice(0, at), line.slice(at, end), line.slice(end)];
  };
  if (delimiter === ':') return cut(masked.match(/^(.*?)(:)(.*)$/));
  const colonAssign = masked.match(/^(.*?)(:=)(.*)$/);
  if (colonAssign) return cut(colonAssign);
  const spaced = masked.match(/^(.*?)( = )(.*)$/);
  if (spaced) return cut(spaced);
  // The operator is captured whole, compound forms included: the old pattern
  // left `=` uncaptured, so "Align =" deleted it ("a=1" became "a 1") and
  // padded the gap inside `+=`.
  return cut(
    masked.match(
      /^(.*?)(?<![=!<>:*/&|^%+-])((?:\*\*|\/\/|<<|>>>?|&&|\|\||\?\?|[-+*/%&|^])?=)(?!=)(.*)$/,
    ),
  );
}

/** Pad prefixes so delimiters line up across `lines`. */
export function alignLineTexts(lines: string[], delimiter: AlignDelimiter = '='): string[] | null {
  // Empty input would make `Math.max(...[])` return -Infinity and blow up ' '.repeat().
  if (lines.length === 0) return lines;
  const parts: [string, string, string][] = [];
  for (const line of lines) {
    const split = splitForAlign(line, delimiter);
    if (!split) return null;
    parts.push(split);
  }
  const maxPrefix = Math.max(...parts.map((p) => p[0].length));
  return parts.map(([prefix, delim, suffix]) => {
    const pad = ' '.repeat(maxPrefix - prefix.length);
    return prefix + pad + delim + suffix;
  });
}

/** Column-align the selected lines on `=` (or `:`). */
export const alignSelection: Command = (view) => {
  const { state } = view;
  if (state.readOnly) return false;

  const range = state.selection.main;
  const fromLine = state.doc.lineAt(range.from);
  const toLine = state.doc.lineAt(range.to);
  if (fromLine.number === toLine.number) return false;

  const lines: string[] = [];
  for (let n = fromLine.number; n <= toLine.number; n++) {
    lines.push(state.doc.line(n).text);
  }

  const aligned = alignLineTexts(lines);
  if (!aligned) return false;

  const changes = [];
  for (let i = 0; i < lines.length; i++) {
    const line = state.doc.line(fromLine.number + i);
    const alignedLine = aligned[i] ?? line.text;
    if (line.text !== alignedLine) {
      changes.push({ from: line.from, to: line.to, insert: alignedLine });
    }
  }
  if (changes.length === 0) return true;
  view.dispatch({ changes, userEvent: 'format.align' });
  return true;
};

export const codeFormatKeymap = keymap.of([
  { key: 'Mod-Shift-f', run: formatDocument },
  { key: 'Mod-Shift-i', run: autoSelectAndIndent },
  { key: 'Mod-Alt-a', run: alignSelection },
]);
