/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { java } from '@codemirror/lang-java';
import { python } from '@codemirror/lang-python';
import { javascript } from '@codemirror/lang-javascript';
import { autoFormatExtension, formatKeepingCaret, settleAutoFormat } from './autoFormat';
import { syncDraftToEditorView } from './syncDraftToEditorView';

const ONE_LINE = 'class Solution { int search(int[] nums, int target) { int lo = 0; return lo; } }';

const views: EditorView[] = [];

function editor(doc: string, extensions = [autoFormatExtension()]): EditorView {
  const parent = document.createElement('div');
  document.body.appendChild(parent);
  const view = new EditorView({
    parent,
    state: EditorState.create({ doc, extensions: [java(), ...extensions] }),
  });
  views.push(view);
  return view;
}

afterEach(() => {
  while (views.length) views.pop()!.destroy();
  document.body.innerHTML = '';
});

describe('autoFormat', () => {
  it('formats a pasted one-liner once the paste lands', async () => {
    const view = editor('');
    view.dispatch({ changes: { from: 0, insert: ONE_LINE }, userEvent: 'input.paste' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const text = view.state.doc.toString();
    expect(text.split('\n').length).toBeGreaterThan(3);
    expect(text.replace(/\s+/g, '')).toBe(ONE_LINE.replace(/\s+/g, ''));
  });

  it('does not format a scheduled paste after the learner runs that code', async () => {
    const view = editor('');
    view.dispatch({ changes: { from: 0, insert: ONE_LINE }, userEvent: 'input.paste' });
    settleAutoFormat(view);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(view.state.doc.toString()).toBe(ONE_LINE);
  });

  it('does not format a replacement buffer on the previous buffer’s queued paste or blur', async () => {
    const view = editor('');
    view.dispatch({ changes: { from: 0, insert: ONE_LINE }, userEvent: 'input.paste' });
    const next = 'class Different { int calculate() { return 123; } }';
    syncDraftToEditorView(view, next);
    view.contentDOM.dispatchEvent(new FocusEvent('blur'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(view.state.doc.toString()).toBe(next);
  });

  it('formats an edited editor when it loses focus, and leaves an untouched one alone', () => {
    const untouched = editor(ONE_LINE);
    untouched.contentDOM.dispatchEvent(new FocusEvent('blur'));
    expect(untouched.state.doc.toString()).toBe(ONE_LINE);

    const edited = editor(ONE_LINE);
    edited.dispatch({ changes: { from: ONE_LINE.length, insert: ' ' }, userEvent: 'input.type' });
    edited.contentDOM.dispatchEvent(new FocusEvent('blur'));
    expect(edited.state.doc.toString().split('\n').length).toBeGreaterThan(3);
  });

  it('keeps the caret on the same code character', () => {
    const view = editor(ONE_LINE, []);
    const marker = ONE_LINE.indexOf('return');
    view.dispatch({ selection: EditorSelection.cursor(marker) });
    expect(formatKeepingCaret(view)).toBe(true);
    const head = view.state.selection.main.head;
    expect(view.state.doc.sliceString(head, head + 'return'.length)).toBe('return');
  });

  it('never rewrites a read-only document', () => {
    const view = editor(ONE_LINE, [EditorState.readOnly.of(true)]);
    expect(formatKeepingCaret(view)).toBe(false);
    expect(view.state.doc.toString()).toBe(ONE_LINE);
  });

  it('keeps pasted Python, whose indentation is its meaning, intact', async () => {
    const source = [
      'def search(nums, target):',
      '    lo, hi = 0, len(nums) - 1',
      '    while lo <= hi:',
      '        mid = (lo + hi) // 2',
      '        if nums[mid] == target:',
      '            return mid',
      '        if nums[mid] < target:',
      '            lo = mid + 1',
      '        else:',
      '            hi = mid - 1',
      '    return -1',
    ].join('\n');
    const parent = document.createElement('div');
    document.body.appendChild(parent);
    const view = new EditorView({
      parent,
      state: EditorState.create({ doc: '', extensions: [python(), autoFormatExtension()] }),
    });
    views.push(view);
    view.dispatch({ changes: { from: 0, insert: source }, userEvent: 'input.paste' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(view.state.doc.toString().trimEnd()).toBe(source);
  });
});

describe('autoFormat safety', () => {
  function blurAfterEdit(doc: string, lang: 'java' | 'python' | 'javascript' = 'java'): string {
    const language = lang === 'python' ? python() : lang === 'javascript' ? javascript() : java();
    const parent = document.createElement('div');
    document.body.appendChild(parent);
    const view = new EditorView({
      parent,
      state: EditorState.create({ doc, extensions: [language, autoFormatExtension()] }),
    });
    views.push(view);
    view.dispatch({ changes: { from: doc.length, insert: ' ' }, userEvent: 'input.type' });
    view.contentDOM.dispatchEvent(new FocusEvent('blur'));
    return view.state.doc.toString();
  }

  it('leaves a JS regex literal alone', () => {
    const doc = "function clean(s) { return s.toLowerCase().replace(/[^a-z0-9]/g, ''); }";
    expect(blurAfterEdit(doc, 'javascript')).toBe(`${doc} `);
  });

  it('leaves Python with a triple-quoted string alone', () => {
    const doc = 'def f():\n    """a  b\n\n    c"""\n    return -1';
    expect(blurAfterEdit(doc, 'python')).toBe(`${doc} `);
  });

  it('leaves a Java text block alone', () => {
    const doc = 'class S { String t = """\n  x  =  y\n"""; }';
    expect(blurAfterEdit(doc)).toBe(`${doc} `);
  });

  it('never rewrites the inside of a string or comment', () => {
    const doc = 'class S { String a = "x=1,y = 2"; /* keep  this */ int b=1; }';
    const out = blurAfterEdit(doc);
    expect(out).toContain('"x=1,y = 2"');
    expect(out).toContain('/* keep  this */');
  });

  it('drops the pending format once the code was run from the keyboard', () => {
    const parent = document.createElement('div');
    document.body.appendChild(parent);
    const view = new EditorView({
      parent,
      state: EditorState.create({ doc: ONE_LINE, extensions: [java(), autoFormatExtension()] }),
    });
    views.push(view);
    view.dispatch({ changes: { from: ONE_LINE.length, insert: ' ' }, userEvent: 'input.type' });
    settleAutoFormat(view);
    view.contentDOM.dispatchEvent(new FocusEvent('blur'));
    expect(view.state.doc.toString()).toBe(`${ONE_LINE} `);
  });
});
