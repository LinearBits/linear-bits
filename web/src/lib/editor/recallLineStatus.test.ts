import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { Decoration } from '@codemirror/view';
import type { DecorationSet } from '@codemirror/view';
import {
  recallActiveLineField,
  recallCursorField,
  setRecallActiveLine,
  setRecallCursor,
} from './recallLineStatus';

const DOC = 'package main\n\nfunc find() int {\n\treturn 0\n}';

function cursorState(): EditorState {
  return EditorState.create({ doc: DOC, extensions: [recallCursorField] });
}
function activeState(): EditorState {
  return EditorState.create({ doc: DOC, extensions: [recallActiveLineField] });
}

/** Flatten a decoration set into [from, to, kind] triples for easy assertions. */
function ranges(set: DecorationSet): Array<{ from: number; to: number; kind: string }> {
  const out: Array<{ from: number; to: number; kind: string }> = [];
  set.between(0, DOC.length, (from, to, deco) => {
    const spec = deco.spec as { class?: string; widget?: unknown };
    out.push({ from, to, kind: spec.class ?? (spec.widget ? 'widget' : 'other') });
  });
  return out;
}

describe('recallCursorField — reference current-line band + optional caret bar', () => {
  it('starts empty', () => {
    expect(ranges(cursorState().field(recallCursorField))).toEqual([]);
  });

  it('paints the band + caret bar at the given line and column when showBar', () => {
    const state = cursorState();
    const next = state.update({
      effects: setRecallCursor.of({ line: 3, col: 5, showBar: true }),
    }).state;
    const line3 = next.doc.line(3);
    const marks = ranges(next.field(recallCursorField));

    expect(marks.find((m) => m.kind === 'cm-recall-line--cursor')?.from).toBe(line3.from);
    // Caret bar sits at the projected column within that line.
    expect(marks.find((m) => m.kind === 'widget')?.from).toBe(line3.from + 5);
  });

  it('paints the band but NO bar when showBar is false', () => {
    const next = cursorState().update({
      effects: setRecallCursor.of({ line: 3, col: 5, showBar: false }),
    }).state;
    const marks = ranges(next.field(recallCursorField));
    expect(marks.find((m) => m.kind === 'cm-recall-line--cursor')).toBeDefined();
    expect(marks.find((m) => m.kind === 'widget')).toBeUndefined();
  });

  it('marks the band as diverged when the attempt line differs', () => {
    const next = cursorState().update({
      effects: setRecallCursor.of({ line: 3, col: 0, showBar: false, diverged: true }),
    }).state;
    expect(ranges(next.field(recallCursorField))[0]?.kind).toBe(
      'cm-recall-line--cursor is-diverged',
    );
  });

  it('clamps the column to the line length', () => {
    const next = cursorState().update({
      effects: setRecallCursor.of({ line: 2, col: 99, showBar: true }),
    }).state;
    const line2 = next.doc.line(2); // empty line
    const bar = ranges(next.field(recallCursorField)).find((m) => m.kind === 'widget');
    expect(bar?.from).toBe(line2.from + line2.length);
  });

  it('clears on a null cursor', () => {
    let state = cursorState();
    state = state.update({ effects: setRecallCursor.of({ line: 1, col: 0, showBar: true }) }).state;
    expect(ranges(state.field(recallCursorField)).length).toBeGreaterThan(0);
    state = state.update({ effects: setRecallCursor.of(null) }).state;
    expect(ranges(state.field(recallCursorField))).toEqual([]);
  });

  it('ignores out-of-range lines', () => {
    const next = cursorState().update({
      effects: setRecallCursor.of({ line: 999, col: 0, showBar: true }),
    }).state;
    expect(next.field(recallCursorField)).toBe(Decoration.none);
  });

  it('maps its position through document edits', () => {
    let state = cursorState();
    state = state.update({
      effects: setRecallCursor.of({ line: 3, col: 0, showBar: false }),
    }).state;
    const before = state.doc.line(3).from;
    // Insert a whole new line at the very top — the marked line shifts down by that length.
    const inserted = 'x\n';
    state = state.update({ changes: { from: 0, insert: inserted } }).state;
    const lineMark = ranges(state.field(recallCursorField)).find(
      (m) => m.kind === 'cm-recall-line--cursor',
    );
    expect(lineMark?.from).toBe(before + inserted.length);
  });
});

describe('recallActiveLineField — attempt current-line band', () => {
  it('starts empty', () => {
    expect(ranges(activeState().field(recallActiveLineField))).toEqual([]);
  });

  it.each(['writing', 'ontrack', 'diverge'] as const)('paints the %s band at the line', (s) => {
    const next = activeState().update({
      effects: setRecallActiveLine.of({ line: 4, state: s }),
    }).state;
    const marks = ranges(next.field(recallActiveLineField));
    expect(marks).toHaveLength(1);
    expect(marks[0]?.kind).toBe(`cm-recall-line--${s}`);
    expect(marks[0]?.from).toBe(next.doc.line(4).from);
  });

  it('clears on null and ignores out-of-range lines', () => {
    let state = activeState();
    state = state.update({ effects: setRecallActiveLine.of({ line: 2, state: 'writing' }) }).state;
    expect(ranges(state.field(recallActiveLineField)).length).toBe(1);
    state = state.update({ effects: setRecallActiveLine.of(null) }).state;
    expect(ranges(state.field(recallActiveLineField))).toEqual([]);
    state = state.update({
      effects: setRecallActiveLine.of({ line: 999, state: 'ontrack' }),
    }).state;
    expect(state.field(recallActiveLineField)).toBe(Decoration.none);
  });
});
