/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { EditorState, StateEffect } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import {
  alignSolutionSuggestion,
  nextMeaningfulToken,
  nextSolutionChunk,
  solutionGhostExtension,
} from './solutionAutocomplete';

const SOLUTION = `func lowest(n int) int {
	return n & -n
}`;

function mountGhostEditor(doc: string, reference: string): EditorView {
  const parent = document.createElement('div');
  document.body.appendChild(parent);
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc,
      selection: { anchor: doc.length },
      extensions: [solutionGhostExtension(reference)],
    }),
  });
  // Left unfocused: happy-dom fires selectionchange synchronously inside
  // CodeMirror's own DOM selection write, and a focused view reads that back
  // as a nested update and throws. Browsers fire it later; the ghost ignores focus.
  return view;
}

function destroyGhostEditor(view: EditorView): void {
  const parent = view.dom.parentElement;
  view.destroy();
  parent?.remove();
}

/** Run a keymap command registered on the view (Tab / Escape). */
function press(view: EditorView, key: string): boolean {
  const event = new KeyboardEvent('keydown', {
    key,
    code: key === 'Tab' ? 'Tab' : key === 'Escape' ? 'Escape' : key,
    bubbles: true,
    cancelable: true,
  });
  // CM keymaps listen via EditorView.domEventHandlers; dispatch on contentDOM.
  return !view.contentDOM.dispatchEvent(event) || event.defaultPrevented;
}

describe('nextMeaningfulToken', () => {
  it('returns the next identifier including leading whitespace', () => {
    expect(nextMeaningfulToken(' lowest(n int)')).toBe(' lowest');
  });

  it('absorbs lone commas into the following token', () => {
    expect(nextMeaningfulToken(', m int')).toBe(', m');
  });

  it('keeps type-ish runs together', () => {
    expect(nextMeaningfulToken('[][]int)')).toBe('[][]int');
    expect(nextMeaningfulToken('*Node,')).toBe('*Node');
    expect(nextMeaningfulToken('map[string]int')).toBe('map[string]int');
  });

  it('returns null for pure punctuation/whitespace', () => {
    expect(nextMeaningfulToken(',')).toBeNull();
    expect(nextMeaningfulToken('  ;')).toBeNull();
  });

  it('finishes the line when remainder starts with structural punctuation', () => {
    expect(nextMeaningfulToken(') int {')).toBe(') int {');
  });
});

describe('nextSolutionChunk', () => {
  it('returns null for empty remainder', () => {
    expect(nextSolutionChunk('')).toBeNull();
  });

  it('ghosts the whole remaining line at line start', () => {
    const chunk = nextSolutionChunk('return n & -n', { lineStart: true });
    expect(chunk).not.toBeNull();
    expect(chunk!.ghost).toBe('return n & -n');
    expect(chunk!.restOfLine).toBe('return n & -n');
  });

  it('ghosts the next token mid-line', () => {
    const chunk = nextSolutionChunk('lowest(n int) int {');
    expect(chunk).not.toBeNull();
    expect(chunk!.ghost).toBe('lowest');
    expect(chunk!.restOfLine).toBe('lowest(n int) int {');
  });

  it('uses the full line when the remainder is structural punctuation', () => {
    const chunk = nextSolutionChunk('}');
    expect(chunk).not.toBeNull();
    expect(chunk!.ghost).toBe('}');
  });

  it('suggests the next line when remainder starts with a newline', () => {
    const chunk = nextSolutionChunk('\n\treturn n & -n');
    expect(chunk).not.toBeNull();
    expect(chunk!.ghost).toBe('\n\treturn n & -n');
  });

  it('includes following lines for the nextLines metadata', () => {
    const chunk = nextSolutionChunk('func lowest(n int) int {\n\treturn n & -n\n}', {
      lineStart: true,
    });
    expect(chunk).not.toBeNull();
    expect(chunk!.ghost).toBe('func lowest(n int) int {');
    expect(chunk!.nextLines).toContain('return');
    expect(chunk!.nextLines).toContain('}');
  });

  it('does not Tab-skip trailing lone punctuation onto the next line', () => {
    expect(nextSolutionChunk(';\n}')).toBeNull();
    expect(nextSolutionChunk(',\nnext()')).toBeNull();
    expect(
      alignSolutionSuggestion('return n & -n', 'return n & -n'.length, 'return n & -n;\n}'),
    ).toBeNull();
  });
});

describe('alignSolutionSuggestion', () => {
  it('returns null when reference is empty or draft equals reference', () => {
    expect(alignSolutionSuggestion('x', 1, '')).toBeNull();
    expect(alignSolutionSuggestion(SOLUTION, SOLUTION.length, SOLUTION)).toBeNull();
  });

  it('matches a whole-document prefix and ghosts the next token mid-line', () => {
    const draft = 'func ';
    const alignment = alignSolutionSuggestion(draft, draft.length, SOLUTION);
    expect(alignment).not.toBeNull();
    expect(alignment!.ghost).toBe('lowest');
    expect(alignment!.restOfLine).toBe('lowest(n int) int {');
  });

  it('matches an empty draft to the first full solution line', () => {
    const alignment = alignSolutionSuggestion('', 0, SOLUTION);
    expect(alignment).not.toBeNull();
    expect(alignment!.ghost).toBe('func lowest(n int) int {');
  });

  it('ghosts mid-signature tokens after jumping into parameters', () => {
    const draft = 'func lowest(';
    const first = alignSolutionSuggestion(draft, draft.length, SOLUTION);
    expect(first?.ghost).toBe('n');

    const afterName = draft + first!.ghost;
    const second = alignSolutionSuggestion(afterName, afterName.length, SOLUTION);
    expect(second?.ghost).toBe(' int');

    const afterType = afterName + second!.ghost;
    const third = alignSolutionSuggestion(afterType, afterType.length, SOLUTION);
    expect(third?.ghost).toBe(') int {');
  });

  it('falls back to current-line completion when the draft diverged earlier', () => {
    const draft = 'package main\n\tret';
    const reference = 'package other\n\treturn n & -n\n}';
    const cursor = draft.length;
    const alignment = alignSolutionSuggestion(draft, cursor, reference);
    expect(alignment).not.toBeNull();
    expect(alignment!.ghost).toBe('urn');
  });

  it('returns null when the current line has no reference match', () => {
    const draft = 'zzzzz';
    expect(alignSolutionSuggestion(draft, draft.length, SOLUTION)).toBeNull();
  });

  it('ghosts the next token as soon as typing starts mid-line', () => {
    const draft = 'f';
    const alignment = alignSolutionSuggestion(draft, draft.length, SOLUTION);
    expect(alignment).not.toBeNull();
    expect(alignment!.ghost).toBe('unc');
  });

  it('updates ghost from a short function name with adaptive chunks', () => {
    const reference = 'package main\n\nfunc topologicalSortWithDfs(adj [][]int) []int {\n}\n';

    const justName = alignSolutionSuggestion('topo', 4, reference);
    expect(justName?.ghost).toBe('logicalSortWithDfs');

    const partial = alignSolutionSuggestion('func topo', 9, reference);
    expect(partial?.ghost).toBe('logicalSortWithDfs');

    const afterName = 'func topologicalSortWithDfs';
    const afterParen = alignSolutionSuggestion(`${afterName}(`, `${afterName}(`.length, reference);
    expect(afterParen?.ghost).toBe('adj');

    const afterAdj = `${afterName}(adj`;
    const typeChunk = alignSolutionSuggestion(afterAdj, afterAdj.length, reference);
    expect(typeChunk?.ghost).toBe(' [][]int');
  });

  it('advances line-by-line across accepts at line boundaries', () => {
    let draft = '';
    const first = alignSolutionSuggestion(draft, 0, SOLUTION);
    expect(first?.ghost).toBe('func lowest(n int) int {');

    draft += first!.ghost;
    const second = alignSolutionSuggestion(draft, draft.length, SOLUTION);
    expect(second?.ghost).toBe('\n\treturn n & -n');

    draft += second!.ghost;
    const third = alignSolutionSuggestion(draft, draft.length, SOLUTION);
    expect(third?.ghost).toBe('\n}');
  });
});

describe('solutionGhostExtension', () => {
  it('accepts the ghost chunk with Tab', () => {
    const view = mountGhostEditor('func ', SOLUTION);
    expect(view.contentDOM.querySelector('.cm-solution-ghost')?.textContent).toBe('lowest');

    expect(press(view, 'Tab')).toBe(true);
    expect(view.state.doc.toString()).toBe('func lowest');
    expect(view.contentDOM.querySelector('.cm-solution-ghost')?.textContent).toBe('(n int) int {');
    destroyGhostEditor(view);
  });

  it('dismisses the ghost with Escape and restores it after the next edit', () => {
    const view = mountGhostEditor('func ', SOLUTION);
    expect(view.contentDOM.querySelector('.cm-solution-ghost')).toBeTruthy();

    expect(press(view, 'Escape')).toBe(true);
    expect(view.contentDOM.querySelector('.cm-solution-ghost')).toBeNull();

    view.dispatch({
      changes: { from: view.state.doc.length, insert: 'l' },
      selection: { anchor: view.state.doc.length + 1 },
    });
    expect(view.state.doc.toString()).toBe('func l');
    expect(view.contentDOM.querySelector('.cm-solution-ghost')?.textContent).toBe('owest');
    destroyGhostEditor(view);
  });

  it('keeps the ghost decoration through effect-only and no-op selection transactions', () => {
    const view = mountGhostEditor('func ', SOLUTION);
    const ghost = view.contentDOM.querySelector('.cm-solution-ghost');
    expect(ghost?.textContent).toBe('lowest');

    const unrelated = StateEffect.define<number>();
    view.dispatch({ effects: unrelated.of(1) });
    view.dispatch({ selection: { anchor: view.state.doc.length } });
    expect(view.contentDOM.querySelector('.cm-solution-ghost')).toBe(ghost);

    view.dispatch({ selection: { anchor: 0 } });
    expect(view.contentDOM.querySelector('.cm-solution-ghost')).not.toBe(ghost);
    destroyGhostEditor(view);
  });
});
