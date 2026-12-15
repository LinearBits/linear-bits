import { RangeSet, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import type { EditorState, Extension } from '@codemirror/state';
import { Decoration, EditorView, gutter, GutterMarker, WidgetType } from '@codemirror/view';
import type { DecorationSet } from '@codemirror/view';

/** Draft lines: match | mismatch | extra. Reference lines: done (already written) | target. */
export type RecallLineMark = 'match' | 'mismatch' | 'extra' | 'done';

export interface RecallLineData {
  /** 1-based line number → mark. */
  lines: ReadonlyMap<number, RecallLineMark>;
  /** 1-based line to highlight as the "you are here" target, or null. */
  target: number | null;
}

export const setRecallLineData = StateEffect.define<RecallLineData>();

class StatusMarker extends GutterMarker {
  constructor(readonly kind: RecallLineMark) {
    super();
  }
  override eq(other: StatusMarker): boolean {
    return other.kind === this.kind;
  }
  override toDOM(): HTMLElement {
    const el = document.createElement('span');
    el.className = `cm-recall-mark cm-recall-mark--${this.kind}`;
    return el;
  }
}

const MARKERS: Record<RecallLineMark, StatusMarker> = {
  match: new StatusMarker('match'),
  mismatch: new StatusMarker('mismatch'),
  extra: new StatusMarker('extra'),
  done: new StatusMarker('done'),
};

const LINE_DECOS: Record<RecallLineMark, Decoration> = {
  match: Decoration.line({ class: 'cm-recall-line--match' }),
  mismatch: Decoration.line({ class: 'cm-recall-line--mismatch' }),
  extra: Decoration.line({ class: 'cm-recall-line--extra' }),
  done: Decoration.line({ class: 'cm-recall-line--done' }),
};

const TARGET_DECO = Decoration.line({ class: 'cm-recall-line--target' });

interface RecallLineFieldValue {
  deco: DecorationSet;
  markers: RangeSet<GutterMarker>;
}

function buildFieldValue(state: EditorState, data: RecallLineData): RecallLineFieldValue {
  const decoBuilder = new RangeSetBuilder<Decoration>();
  const markerBuilder = new RangeSetBuilder<GutterMarker>();
  const lastLine = state.doc.lines;
  const numbers = [...data.lines.keys()].sort((a, b) => a - b);

  // Two passes share one sorted walk; the target line wins over a status wash.
  for (const n of numbers) {
    if (!Number.isInteger(n) || n < 1 || n > lastLine) continue;
    const kind = data.lines.get(n);
    if (!kind) continue;
    const line = state.doc.line(n);
    if (data.target !== n) decoBuilder.add(line.from, line.from, LINE_DECOS[kind]);
    markerBuilder.add(line.from, line.from, MARKERS[kind]);
  }

  let deco = decoBuilder.finish();
  if (data.target !== null && data.target >= 1 && data.target <= lastLine) {
    const line = state.doc.line(data.target);
    deco = deco.update({ add: [TARGET_DECO.range(line.from)] });
  }
  return { deco, markers: markerBuilder.finish() };
}

const recallLineField = StateField.define<RecallLineFieldValue>({
  create: () => ({ deco: Decoration.none, markers: RangeSet.empty }),
  update(value, tr) {
    let next = value;
    if (tr.docChanged) {
      next = {
        deco: next.deco.map(tr.changes),
        markers: next.markers.map(tr.changes),
      };
    }
    for (const effect of tr.effects) {
      if (effect.is(setRecallLineData)) next = buildFieldValue(tr.state, effect.value);
    }
    return next;
  },
});

/** Per-line status washes (toggle via the highlight pref compartment). */
export function recallLineHighlight(): Extension {
  return EditorView.decorations.from(recallLineField, (v) => v.deco);
}

/** Slim gutter with per-line status dots (toggle via the gutter pref compartment). */
export function recallStatusGutter(): Extension {
  return gutter({
    class: 'cm-recall-status-gutter',
    markers: (view) => view.state.field(recallLineField).markers,
  });
}

export interface RecallHint {
  /** 1-based line the ghost renders under. */
  line: number;
  text: string;
}

export const setRecallHint = StateEffect.define<RecallHint | null>();

class HintWidget extends WidgetType {
  constructor(readonly text: string) {
    super();
  }
  override eq(other: HintWidget): boolean {
    return other.text === this.text;
  }
  override toDOM(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'cm-recall-hint';
    el.textContent = this.text === '' ? ' ' : this.text;
    return el;
  }
  override ignoreEvent(): boolean {
    return true;
  }
}

/** Ghost of the next reference line, shown under the given line until the user types. */
const recallHintField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    // Typing dismisses the hint — the learner should recall, not copy while looking away.
    let next = tr.docChanged ? Decoration.none : value;
    for (const effect of tr.effects) {
      if (!effect.is(setRecallHint)) continue;
      if (effect.value === null) {
        next = Decoration.none;
        continue;
      }
      const { line, text } = effect.value;
      if (line < 1 || line > tr.state.doc.lines) {
        next = Decoration.none;
        continue;
      }
      const pos = tr.state.doc.line(line).to;
      next = Decoration.set([
        Decoration.widget({ widget: new HintWidget(text), block: true, side: 1 }).range(pos),
      ]);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/**
 * The reference-side current-line band (and optional shadow caret) projected from the attempt pane.
 * The driver maps the attempt caret through the line alignment before dispatching, so the reference
 * pane highlights the line the learner is reproducing — the merge-diff counterpart of their line.
 */
export interface RecallCursor {
  /** 1-based line in this pane. */
  line: number;
  /** 0-based column within that line (only used when `showBar`). */
  col: number;
  /** Draw the blinking "you are here" caret bar (gated by the linked-cursor pref). */
  showBar: boolean;
  /** Tint the band as the correct line when the learner's own line diverges. */
  diverged?: boolean;
}

export const setRecallCursor = StateEffect.define<RecallCursor | null>();

class CursorBarWidget extends WidgetType {
  override eq(): boolean {
    // Identity carries no data — position is the range, so any two bars are interchangeable.
    return true;
  }
  override toDOM(): HTMLElement {
    const el = document.createElement('span');
    el.className = 'cm-recall-cursor';
    el.setAttribute('aria-hidden', 'true');
    return el;
  }
  override ignoreEvent(): boolean {
    return true;
  }
}

const CURSOR_BAR = Decoration.widget({ widget: new CursorBarWidget(), side: 1 });
const CURSOR_LINE = Decoration.line({ class: 'cm-recall-line--cursor' });
const CURSOR_LINE_DIVERGED = Decoration.line({ class: 'cm-recall-line--cursor is-diverged' });

function buildCursorDeco(state: EditorState, cursor: RecallCursor | null): DecorationSet {
  if (cursor === null) return Decoration.none;
  const { line, col, showBar, diverged } = cursor;
  if (!Number.isInteger(line) || line < 1 || line > state.doc.lines) return Decoration.none;
  const docLine = state.doc.line(line);
  const ranges = [(diverged ? CURSOR_LINE_DIVERGED : CURSOR_LINE).range(docLine.from)];
  if (showBar) {
    const at = docLine.from + Math.max(0, Math.min(col, docLine.length));
    ranges.push(CURSOR_BAR.range(at));
  }
  return Decoration.set(ranges, true);
}

/** The reference current-line band (+ optional caret bar); position mapped through edits. */
export const recallCursorField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    let next = tr.docChanged ? value.map(tr.changes) : value;
    for (const effect of tr.effects) {
      if (effect.is(setRecallCursor)) next = buildCursorDeco(tr.state, effect.value);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/**
 * The attempt-side current-line band, colored by how the line compares to its reference counterpart:
 * `writing` (in progress / blank), `ontrack` (matches so far), `diverge` (differs). Dispatched only
 * to the draft view, decoupled from the debounced full alignment so the color is instant.
 */
export type RecallActiveState = 'writing' | 'ontrack' | 'diverge';

export const setRecallActiveLine = StateEffect.define<{
  line: number;
  state: RecallActiveState;
} | null>();

const ACTIVE_LINE_DECOS: Record<RecallActiveState, Decoration> = {
  writing: Decoration.line({ class: 'cm-recall-line--writing' }),
  ontrack: Decoration.line({ class: 'cm-recall-line--ontrack' }),
  diverge: Decoration.line({ class: 'cm-recall-line--diverge' }),
};

function buildActiveLineDeco(
  editorState: EditorState,
  data: { line: number; state: RecallActiveState } | null,
): DecorationSet {
  if (data === null) return Decoration.none;
  const { line } = data;
  if (!Number.isInteger(line) || line < 1 || line > editorState.doc.lines) return Decoration.none;
  const deco = ACTIVE_LINE_DECOS[data.state];
  if (!deco) return Decoration.none;
  return Decoration.set([deco.range(editorState.doc.line(line).from)]);
}

export const recallActiveLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    let next = tr.docChanged ? value.map(tr.changes) : value;
    for (const effect of tr.effects) {
      if (effect.is(setRecallActiveLine)) next = buildActiveLineDeco(tr.state, effect.value);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** Everything the recall panes need for line feedback (field + hint; visuals via compartments). */
export function recallLineBaseExtensions(): Extension[] {
  return [recallLineField, recallHintField, recallCursorField, recallActiveLineField];
}
