import { completionStatus } from '@codemirror/autocomplete';
import {
  EditorState,
  Facet,
  Prec,
  StateEffect,
  StateField,
  type Extension,
} from '@codemirror/state';
import { Decoration, EditorView, WidgetType, keymap, type DecorationSet } from '@codemirror/view';

export interface SolutionAlignment {
  /** Adaptive ghost chunk shown inline (Tab accepts it). */
  ghost: string;
  /** Remainder of the aligned solution line (full line after the match). */
  restOfLine: string;
  /** Up to the next few solution lines after the current alignment. */
  nextLines: string;
}

const MULTI_OPS = [
  ':=',
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '<-',
  '->',
  '=>',
  '<<',
  '>>',
  '++',
  '--',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
] as const;

const LONE_PUNCT = new Set([',', ';', ':']);

function lineRemainder(remainder: string): {
  thisLine: string;
  afterNewline: string;
  followingLine: string;
  nl: number;
} {
  const nl = remainder.indexOf('\n');
  const thisLine = nl === -1 ? remainder : remainder.slice(0, nl);
  const afterNewline = nl === -1 ? '' : remainder.slice(nl + 1);
  const nextNl = afterNewline.indexOf('\n');
  const followingLine = nextNl === -1 ? afterNewline : afterNewline.slice(0, nextNl);
  return { thisLine, afterNewline, followingLine, nl };
}

function takeUpToLines(text: string, count: number): string[] {
  if (!text) return [];
  const lines: string[] = [];
  let start = 0;
  while (lines.length < count && start < text.length) {
    const nextNl = text.indexOf('\n', start);
    if (nextNl === -1) {
      lines.push(text.slice(start));
      break;
    }
    lines.push(text.slice(start, nextNl));
    start = nextNl + 1;
  }
  return lines;
}

function isLonePunctAt(text: string, index: number): boolean {
  const ch = text[index];
  if (!ch || !LONE_PUNCT.has(ch)) return false;
  if (ch === ':' && text.startsWith(':=', index)) return false;
  return true;
}

/** Consume a type-ish / identifier run: *Node, [][]int, map[string]int, foo.Bar */
function takeTypeishOrIdent(text: string, start: number): number {
  let i = start;
  let progressed = false;
  while (i < text.length) {
    const c = text[i]!;
    if (c === '*' || c === '&' || c === '[' || c === ']' || c === '.' || c === '?') {
      i += 1;
      progressed = true;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      i += 1;
      while (i < text.length && /[\w]/.test(text[i]!)) i += 1;
      progressed = true;
      continue;
    }
    break;
  }
  return progressed ? i : start;
}

function takeNumber(text: string, start: number): number {
  if (!/\d/.test(text[start] ?? '')) return start;
  let i = start + 1;
  while (i < text.length && /\d/.test(text[i]!)) i += 1;
  if (text[i] === '.' && /\d/.test(text[i + 1] ?? '')) {
    i += 1;
    while (i < text.length && /\d/.test(text[i]!)) i += 1;
  }
  return i;
}

function takeString(text: string, start: number): number {
  const quote = text[start];
  if (quote !== '"' && quote !== "'" && quote !== '`') return start;
  let i = start + 1;
  if (quote === '`') {
    while (i < text.length && text[i] !== '`') i += 1;
    return i < text.length ? i + 1 : i;
  }
  while (i < text.length) {
    if (text[i] === '\\' && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (text[i] === quote) return i + 1;
    i += 1;
  }
  return i;
}

function takeOperator(text: string, start: number): number {
  for (const op of MULTI_OPS) {
    if (text.startsWith(op, start)) return start + op.length;
  }
  const c = text[start];
  if (!c) return start;
  // Single-char operators that are practice-worthy (not lone punctuation).
  if ('+-*/%<>=!|&^~@#'.includes(c)) return start + 1;
  return start;
}

/**
 * Next meaningful mid-line token: leading whitespace + absorbed lone punctuation
 * + identifier/type/number/string/operator. If the next unit is structural
 * punctuation like `)` / `{`, ghost the rest of the line instead.
 */
export function nextMeaningfulToken(line: string): string | null {
  if (!line) return null;

  let i = 0;
  while (i < line.length && (line[i] === ' ' || line[i] === '\t' || isLonePunctAt(line, i))) {
    i += 1;
  }
  if (i >= line.length) {
    // Only trivia left — never Tab-accept pure punctuation/whitespace.
    return null;
  }

  const unitStart = i;
  let unitEnd = takeTypeishOrIdent(line, unitStart);
  if (unitEnd === unitStart) unitEnd = takeNumber(line, unitStart);
  if (unitEnd === unitStart) unitEnd = takeString(line, unitStart);
  if (unitEnd === unitStart) unitEnd = takeOperator(line, unitStart);

  if (unitEnd === unitStart) {
    // Structural punctuation (`( ) { }`) or unknown — finish the line as one chunk.
    return line;
  }

  return line.slice(0, unitEnd);
}

/** Split a solution remainder into adaptive ghost + optional multi-line metadata. */
export function nextSolutionChunk(
  remainder: string,
  opts?: { lineStart?: boolean },
): SolutionAlignment | null {
  if (!remainder) return null;

  const { thisLine, afterNewline, followingLine, nl } = lineRemainder(remainder);
  const trailingLines = takeUpToLines(afterNewline, 3);
  const nextLines =
    nl === -1 ? thisLine : [thisLine, ...trailingLines].join('\n').replace(/\n+$/, '');

  // Line mode: at column 0, or remainder begins with the next line.
  if (opts?.lineStart || remainder.startsWith('\n')) {
    const ghost = thisLine || (nl !== -1 ? `\n${followingLine}` : '');
    if (!ghost) return null;
    return { ghost, restOfLine: ghost, nextLines: nextLines || ghost };
  }

  // Mid-line token mode.
  const token = nextMeaningfulToken(thisLine);
  if (!token) {
    // Only trivia left (e.g. trailing `;`). Never Tab-skip punctuation by
    // jumping to the next line — the learner must type it.
    return null;
  }

  return {
    ghost: token,
    restOfLine: thisLine,
    nextLines: nextLines || thisLine,
  };
}

/** The reference is fixed per editor; keep its last split instead of re-splitting per keystroke. */
let lastReference = '';
let lastReferenceLines: readonly string[] = [''];
function referenceLines(reference: string): readonly string[] {
  if (reference !== lastReference) {
    lastReference = reference;
    lastReferenceLines = reference.split('\n');
  }
  return lastReferenceLines;
}

/** Match a short typed identifier against a longer name on a reference line. */
function alignIdentifierOnLine(linePrefix: string, refLine: string): { lineRest: string } | null {
  const identMatch = linePrefix.match(/([A-Za-z_]\w*)$/);
  if (!identMatch) return null;

  const typedIdent = identMatch[1]!;
  if (typedIdent.length < 1) return null;
  const beforeIdent = linePrefix.slice(0, -typedIdent.length);

  const wordRe = /[A-Za-z_]\w*/g;
  let best: { lineRest: string; typedLen: number } | null = null;
  let word: RegExpExecArray | null;
  while ((word = wordRe.exec(refLine)) !== null) {
    const name = word[0];
    if (!name.startsWith(typedIdent) || name.length <= typedIdent.length) continue;
    const before = refLine.slice(0, word.index);
    if (beforeIdent && before !== beforeIdent && !before.endsWith(beforeIdent)) continue;
    const lineRest = refLine.slice(word.index + typedIdent.length);
    if (!best || typedIdent.length > best.typedLen) {
      best = { lineRest, typedLen: typedIdent.length };
    }
  }
  return best ? { lineRest: best.lineRest } : null;
}

function remainderFromLine(
  refLines: readonly string[],
  matchIndex: number,
  lineRest: string,
  opts?: { lineStart?: boolean },
): SolutionAlignment | null {
  const following = refLines.slice(matchIndex + 1, matchIndex + 4).join('\n');
  const remainder = following ? `${lineRest}\n${following}` : lineRest;
  return nextSolutionChunk(remainder, opts);
}

/**
 * Align the draft (up to cursor) with the reference solution and return
 * adaptive ghost suggestions. Prefer whole-document prefix match; fall back
 * to line prefix, then a short function-name prefix inside a reference line.
 */
export function alignSolutionSuggestion(
  draft: string,
  cursor: number,
  reference: string,
): SolutionAlignment | null {
  if (!reference || draft === reference) return null;

  const pos = Math.max(0, Math.min(cursor, draft.length));
  const prefix = draft.slice(0, pos);
  const lineStart = prefix.length === 0 || prefix.endsWith('\n');

  if (reference.startsWith(prefix)) {
    return nextSolutionChunk(reference.slice(prefix.length), { lineStart });
  }

  const draftLineStart = draft.lastIndexOf('\n', pos - 1) + 1;
  const linePrefix = draft.slice(draftLineStart, pos);
  const draftLineIndex = draft.slice(0, draftLineStart).split('\n').length - 1;
  const refLines = referenceLines(reference);
  const atLineStart = linePrefix.length === 0;

  let matchIndex = -1;
  if (draftLineIndex >= 0 && draftLineIndex < refLines.length) {
    const candidate = refLines[draftLineIndex]!;
    if (candidate.startsWith(linePrefix)) matchIndex = draftLineIndex;
  }
  if (matchIndex < 0 && linePrefix.length > 0) {
    matchIndex = refLines.findIndex((line) => line.startsWith(linePrefix));
  }
  if (matchIndex >= 0) {
    const matchLine = refLines[matchIndex]!;
    if (matchLine.startsWith(linePrefix)) {
      return remainderFromLine(refLines, matchIndex, matchLine.slice(linePrefix.length), {
        lineStart: atLineStart,
      });
    }
  }

  // Typing a short function name (e.g. "topo" or "func topo") — ghost from the
  // matching identifier onward (token/line adaptive from that remainder).
  if (linePrefix.length > 0) {
    const prefer = draftLineIndex >= 0 && draftLineIndex < refLines.length ? draftLineIndex : -1;
    const order =
      prefer >= 0
        ? [prefer, ...refLines.map((_, i) => i).filter((i) => i !== prefer)]
        : refLines.map((_, i) => i);
    for (const i of order) {
      const aligned = alignIdentifierOnLine(linePrefix, refLines[i]!);
      if (aligned) {
        return remainderFromLine(refLines, i, aligned.lineRest, { lineStart: false });
      }
    }
  }

  return null;
}

function ghostPreview(text: string): string {
  return text.replace(/\n/g, '⏎');
}

class SolutionGhostWidget extends WidgetType {
  constructor(readonly text: string) {
    super();
  }
  override eq(other: SolutionGhostWidget): boolean {
    return other.text === this.text;
  }
  override toDOM(): HTMLElement {
    const el = document.createElement('span');
    el.className = 'cm-solution-ghost';
    el.textContent = ghostPreview(this.text);
    el.setAttribute('aria-hidden', 'true');
    return el;
  }
  override ignoreEvent(): boolean {
    return true;
  }
}

interface GhostState {
  text: string;
  pos: number;
  dismissed: boolean;
}

const setGhostDismissed = StateEffect.define<boolean>();

const solutionReferenceFacet = Facet.define<string, string>({
  combine: (values) => values[values.length - 1] ?? '',
});

function ghostStateFor(state: EditorState, dismissed: boolean): GhostState {
  const anchor = state.selection.main.to;
  const reference = state.facet(solutionReferenceFacet);
  if (!reference || dismissed) return { text: '', pos: anchor, dismissed };

  const alignment = alignSolutionSuggestion(state.doc.toString(), anchor, reference);
  if (!alignment?.ghost) return { text: '', pos: anchor, dismissed };

  return { text: alignment.ghost, pos: anchor, dismissed };
}

const solutionGhostField = StateField.define<GhostState>({
  // Compute on create so enabling Ghost (compartment reconfigure) shows a
  // suggestion immediately — not only after the next keystroke.
  create: (state) => ghostStateFor(state, false),
  update(value, tr) {
    let dismissed = value.dismissed;
    let dismissEffect = false;
    for (const effect of tr.effects) {
      if (effect.is(setGhostDismissed)) {
        dismissed = effect.value;
        dismissEffect = true;
      }
    }
    if (tr.docChanged) dismissed = false;
    // Effect-only transactions (recall decorations, twin scroll) cannot move
    // the ghost; skip the whole-document flatten and keep the decoration set.
    const referenceChanged =
      tr.startState.facet(solutionReferenceFacet) !== tr.state.facet(solutionReferenceFacet);
    if (!tr.docChanged && !tr.selection && !dismissEffect && !referenceChanged) return value;

    const next = ghostStateFor(tr.state, dismissed);
    return next.text === value.text && next.pos === value.pos && next.dismissed === value.dismissed
      ? value
      : next;
  },
  provide: (field) =>
    EditorView.decorations.from(field, (ghost): DecorationSet => {
      if (!ghost.text) return Decoration.none;
      return Decoration.set([
        Decoration.widget({
          widget: new SolutionGhostWidget(ghost.text),
          side: 1,
        }).range(ghost.pos),
      ]);
    }),
});

function acceptSolutionGhost(view: EditorView): boolean {
  if (completionStatus(view.state) === 'active') return false;
  const ghost = view.state.field(solutionGhostField, false);
  if (!ghost?.text) return false;
  const { text, pos } = ghost;
  view.dispatch({
    changes: { from: pos, to: pos, insert: text },
    selection: { anchor: pos + text.length },
    userEvent: 'input.complete',
  });
  return true;
}

function dismissSolutionGhost(view: EditorView): boolean {
  // Let the completion keymap own Escape while the popup is open.
  if (completionStatus(view.state) === 'active') return false;
  const ghost = view.state.field(solutionGhostField, false);
  if (!ghost?.text) return false;
  view.dispatch({ effects: setGhostDismissed.of(true) });
  return true;
}

/** Inline ghost + Tab/Escape bindings for solution-assisted typing. */
export function solutionGhostExtension(reference: string): Extension {
  if (!reference.trim()) return [];
  return [
    solutionReferenceFacet.of(reference),
    solutionGhostField,
    Prec.high(
      keymap.of([
        { key: 'Tab', run: acceptSolutionGhost },
        { key: 'Escape', run: dismissSolutionGhost },
      ]),
    ),
  ];
}

/** Ghost-only practice assist for a reference solution (no completion popup). */
export function solutionAutocompleteExtensions(reference: string): Extension[] {
  const ghost = solutionGhostExtension(reference);
  if (Array.isArray(ghost)) return ghost;
  return ghost ? [ghost] : [];
}
