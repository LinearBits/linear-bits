import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { EditorView } from '@codemirror/view';
import {
  alignRecallLines,
  focusRefLine,
  nextRefLineText,
  normLine,
  type RecallAlignment,
} from '@/lib/code';
import {
  buildEditorTheme,
  buildRecallFontTheme,
  closeBracketsExtensions,
  lineNumberExtensions,
  recallLineHighlight,
  recallStatusGutter,
  setRecallActiveLine,
  setRecallCursor,
  setRecallHint,
  setRecallLineData,
  syncDraftToEditorView,
  syncLazyVim,
  wrapExtensions,
  type RecallActiveState,
  type RecallLineMark,
  type TwinScrollSync,
} from '@/lib/editor';
import type { RecallLineHeight } from '@/lib/editor/recallEditorTheme';
import type { RecallCompartments } from './recallCompartments';
import type { RecallRunProgress } from './RecallRunBar';

export const HINT_MS = 6000;

export interface RecallSyncRefs {
  refViewRef: MutableRefObject<EditorView | null>;
  editViewRef: MutableRefObject<EditorView | null>;
  alignmentRef: MutableRefObject<RecallAlignment | null>;
  scrollSyncRef: MutableRefObject<TwinScrollSync | null>;
  hintTimerRef: MutableRefObject<number | null>;
  lastFocusKeyRef: MutableRefObject<string | null>;
  showLeftRef: MutableRefObject<boolean>;
  ignoreWhitespaceRef: MutableRefObject<boolean>;
  highlightChangesRef: MutableRefObject<boolean>;
  linkedCursorRef: MutableRefObject<boolean>;
  followTypingRef: MutableRefObject<boolean>;
  setProgress: Dispatch<SetStateAction<RecallRunProgress | null>>;
}

export function followRecallReference(refs: RecallSyncRefs): void {
  const refView = refs.refViewRef.current;
  const editView = refs.editViewRef.current;
  const alignment = refs.alignmentRef.current;
  const sync = refs.scrollSyncRef.current;
  if (!refView || !editView || !alignment || !sync || !refs.showLeftRef.current) return;
  const caretLine = editView.state.doc.lineAt(editView.state.selection.main.head);
  // Scroll to the same focus line the current-line band uses, so scroll and highlight agree.
  const target = Math.min(
    focusRefLine(alignment, caretLine.number, caretLine.text),
    refView.state.doc.lines,
  );
  // Scroll directly (not via dispatch) so the sync can record the exact scrollTop it set and
  // recognize the resulting scroll event as its own echo, however late it arrives.
  sync.centerOnLine(refView, target);
}

/**
 * Merge-diff current-line sync. Anchors the reference focus to the line the caret is *reproducing*
 * (focusRefLine — stable across a fresh Enter), colors that reference line as the current band
 * (plus the optional linked-cursor bar), and colors the draft's caret line by how it compares:
 * 'writing' (in progress/blank), 'ontrack' (matches so far), 'diverge' (differs). Keyed on both
 * panes' resulting state so caret moves, typing, and realignment redispatch while a stale repeat
 * is skipped. Runs on every selection/edit, decoupled from the debounced full alignment.
 */
export function syncRecallCurrentLine(refs: RecallSyncRefs): void {
  const refView = refs.refViewRef.current;
  const editView = refs.editViewRef.current;
  if (!refView || !editView) return;
  const alignment = refs.alignmentRef.current;
  const head = editView.state.selection.main.head;
  const draftLine = editView.state.doc.lineAt(head);
  const focus = alignment
    ? focusRefLine(alignment, draftLine.number, draftLine.text)
    : draftLine.number;
  const refLineN = Math.min(Math.max(focus, 1), refView.state.doc.lines);
  const refText = normLine(refView.state.doc.line(refLineN).text, refs.ignoreWhitespaceRef.current);
  const dNorm = normLine(draftLine.text, refs.ignoreWhitespaceRef.current);
  const compared: RecallActiveState =
    dNorm === refText
      ? 'ontrack'
      : dNorm === '' || refText.startsWith(dNorm)
        ? 'writing'
        : 'diverge';
  // Correctness coloring (ontrack/diverge) is suppressed in blind mode and when mismatch
  // highlights are off — both mean "no correctness feedback"; the current line still shows as the
  // neutral 'writing' band so "color the line I'm on" stays on. (The old target wash was gated the
  // same way, via the highlightChanges compartment.)
  const revealCorrectness = refs.highlightChangesRef.current && refs.showLeftRef.current;
  const state = revealCorrectness ? compared : ('writing' as RecallActiveState);
  const diverged = state === 'diverge';

  const showBar = refs.linkedCursorRef.current && refs.showLeftRef.current;
  const projectedCol = Math.min(head - draftLine.from, refView.state.doc.line(refLineN).length);
  // `projectedCol` only affects output when the bar is shown, so it only belongs in the key then —
  // otherwise a horizontal caret move with the bar hidden would force redundant no-op dispatches.
  const key = `${refs.showLeftRef.current ? refLineN : 0}:${showBar ? projectedCol : 0}:${
    showBar ? 1 : 0
  }:${diverged ? 1 : 0}|${draftLine.number}:${state}`;
  if (key === refs.lastFocusKeyRef.current) return;
  refs.lastFocusKeyRef.current = key;

  refView.dispatch({
    effects: setRecallCursor.of(
      refs.showLeftRef.current ? { line: refLineN, col: projectedCol, showBar, diverged } : null,
    ),
  });
  editView.dispatch({ effects: setRecallActiveLine.of({ line: draftLine.number, state }) });
}

export function applyRecallAlignment(refs: RecallSyncRefs): void {
  const refView = refs.refViewRef.current;
  const editView = refs.editViewRef.current;
  if (!refView || !editView) return;
  const alignment = alignRecallLines(
    refView.state.doc.toString(),
    editView.state.doc.toString(),
    refs.ignoreWhitespaceRef.current,
  );
  refs.alignmentRef.current = alignment;

  const refMarks = new Map<number, RecallLineMark>();
  for (const line of alignment.matchedRef) refMarks.set(line, 'done');
  // The reference "current line" is now the caret-anchored focus band (see syncCurrentLine), not
  // the alignment's nextRefLine target — so pass target: null and let the band own that role.
  refView.dispatch({
    effects: setRecallLineData.of({ lines: refMarks, target: null }),
  });
  editView.dispatch({
    effects: setRecallLineData.of({ lines: new Map(alignment.draftStatus), target: null }),
  });

  refs.setProgress((prev) =>
    prev && prev.matched === alignment.contentMatched && prev.total === alignment.contentTotal
      ? prev
      : { matched: alignment.contentMatched, total: alignment.contentTotal },
  );
  if (refs.followTypingRef.current && editView.hasFocus) followRecallReference(refs);
  syncRecallCurrentLine(refs);
}

export function showRecallHint(refs: RecallSyncRefs): void {
  const refView = refs.refViewRef.current;
  const editView = refs.editViewRef.current;
  const alignment = refs.alignmentRef.current;
  if (!refView || !editView || !alignment) return;
  const text = nextRefLineText(alignment, refView.state.doc.toString());
  if (text === null) return;
  const line = editView.state.doc.lineAt(editView.state.selection.main.head).number;
  editView.dispatch({ effects: setRecallHint.of({ line, text }) });
  if (refs.hintTimerRef.current !== null) window.clearTimeout(refs.hintTimerRef.current);
  refs.hintTimerRef.current = window.setTimeout(() => {
    refs.hintTimerRef.current = null;
    refs.editViewRef.current?.dispatch({ effects: setRecallHint.of(null) });
  }, HINT_MS);
}

export interface UseCodeRecallPaneEffectsArgs {
  refViewRef: MutableRefObject<EditorView | null>;
  editViewRef: MutableRefObject<EditorView | null>;
  scrollSyncRef: MutableRefObject<TwinScrollSync | null>;
  lastLocalValueRef: MutableRefObject<string>;
  getCompartments: () => RecallCompartments;
  flushAlign: () => void;
  syncCurrentLineRef: MutableRefObject<() => void>;
  reference: string;
  draft: string;
  dark: boolean | undefined;
  themeKey: string | undefined;
  vim: boolean | undefined;
  wrap: boolean | undefined;
  strictRecall: boolean;
  fontSize: number;
  lineHeight: RecallLineHeight;
  showLineNumbers: boolean;
  highlightChanges: boolean;
  lineStatusGutter: boolean;
  ignoreWhitespace: boolean;
  splitPct: number;
  showLeft: boolean;
  linkedCursor: boolean;
}

export function useCodeRecallPaneEffects({
  refViewRef,
  editViewRef,
  scrollSyncRef,
  lastLocalValueRef,
  getCompartments,
  flushAlign,
  syncCurrentLineRef,
  reference,
  draft,
  dark,
  themeKey,
  vim,
  wrap,
  strictRecall,
  fontSize,
  lineHeight,
  showLineNumbers,
  highlightChanges,
  lineStatusGutter,
  ignoreWhitespace,
  splitPct,
  showLeft,
  linkedCursor,
}: UseCodeRecallPaneEffectsArgs): void {
  useEffect(() => {
    const view = refViewRef.current;
    if (!view) return;
    if (reference !== view.state.doc.toString()) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: reference } });
      flushAlign();
    }
  }, [reference, refViewRef, flushAlign]);

  useEffect(() => {
    const view = editViewRef.current;
    if (!view) return;
    // Skip only when the prop is exactly what this editor last emitted; any genuinely
    // external change (clear, item/variant switch, cross-tab storage, strict reset) syncs.
    if (draft === lastLocalValueRef.current) return;
    if (syncDraftToEditorView(view, draft)) {
      lastLocalValueRef.current = draft;
      flushAlign();
    }
  }, [draft, editViewRef, lastLocalValueRef, flushAlign]);

  useEffect(() => {
    const refView = refViewRef.current;
    const editView = editViewRef.current;
    if (!refView || !editView) return;
    const isDark = dark ?? document.documentElement.classList.contains('dark');
    const comps = getCompartments();
    const theme = buildEditorTheme(isDark);
    refView.dispatch({ effects: comps.themeA.reconfigure(theme) });
    editView.dispatch({ effects: comps.themeB.reconfigure(theme) });
  }, [dark, themeKey, refViewRef, editViewRef, getCompartments]);

  useEffect(
    () =>
      syncLazyVim(
        editViewRef.current,
        getCompartments().vim,
        vim ?? false,
        () => editViewRef.current !== null,
      ),
    [vim, editViewRef, getCompartments],
  );

  useEffect(() => {
    const view = editViewRef.current;
    if (!view) return;
    view.dispatch({ effects: getCompartments().wrap.reconfigure(wrapExtensions(wrap ?? false)) });
  }, [wrap, editViewRef, getCompartments]);

  useEffect(() => {
    const view = editViewRef.current;
    if (!view) return;
    view.dispatch({
      effects: getCompartments().closeBrackets.reconfigure(closeBracketsExtensions(!strictRecall)),
    });
  }, [strictRecall, editViewRef, getCompartments]);

  useEffect(() => {
    const refView = refViewRef.current;
    const editView = editViewRef.current;
    if (!refView || !editView) return;
    const comps = getCompartments();
    const fontTheme = buildRecallFontTheme(fontSize, lineHeight);
    refView.dispatch({ effects: comps.fontA.reconfigure(fontTheme) });
    editView.dispatch({ effects: comps.fontB.reconfigure(fontTheme) });
  }, [fontSize, lineHeight, refViewRef, editViewRef, getCompartments]);

  useEffect(() => {
    const refView = refViewRef.current;
    if (!refView) return;
    // The pref governs the reference gutter only; the attempt pane stays numberless.
    refView.dispatch({
      effects: getCompartments().lineNumA.reconfigure(lineNumberExtensions(showLineNumbers)),
    });
  }, [showLineNumbers, refViewRef, getCompartments]);

  useEffect(() => {
    const refView = refViewRef.current;
    const editView = editViewRef.current;
    if (!refView || !editView) return;
    const comps = getCompartments();
    const ext = highlightChanges ? recallLineHighlight() : [];
    refView.dispatch({ effects: comps.highlightA.reconfigure(ext) });
    editView.dispatch({ effects: comps.highlightB.reconfigure(ext) });
  }, [highlightChanges, refViewRef, editViewRef, getCompartments]);

  useEffect(() => {
    const refView = refViewRef.current;
    const editView = editViewRef.current;
    if (!refView || !editView) return;
    const comps = getCompartments();
    const ext = lineStatusGutter ? recallStatusGutter() : [];
    refView.dispatch({ effects: comps.gutterA.reconfigure(ext) });
    editView.dispatch({ effects: comps.gutterB.reconfigure(ext) });
  }, [lineStatusGutter, refViewRef, editViewRef, getCompartments]);

  useEffect(() => {
    flushAlign();
  }, [ignoreWhitespace, flushAlign]);

  useEffect(() => {
    refViewRef.current?.requestMeasure();
    editViewRef.current?.requestMeasure();
    if (showLeft) scrollSyncRef.current?.syncFromRight();
    syncCurrentLineRef.current();
  }, [splitPct, showLeft, refViewRef, editViewRef, scrollSyncRef, syncCurrentLineRef]);

  useEffect(() => {
    syncCurrentLineRef.current();
  }, [linkedCursor, syncCurrentLineRef]);
}
