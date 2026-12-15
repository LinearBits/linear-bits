import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { Compartment, Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import {
  alignRecallLines,
  focusRefLine,
  nextRefLineText,
  normLine,
  draftLineFor,
  refLineFor,
  type RecallAlignment,
} from '@/lib/code';
import {
  buildEditorTheme,
  buildRecallFontTheme,
  closeBracketsExtensions,
  collapseSections,
  connectTwinScroll,
  copyCodeButton,
  coreEditorExtensions,
  expandSections,
  formatBothKeymap,
  formatTwinViews,
  ignoreHeldRunChord,
  isProgrammaticDraftSync,
  languageExtension,
  loadLanguageExtension,
  lineNumberExtensions,
  recallLineBaseExtensions,
  recallLineHighlight,
  recallStatusGutter,
  referencePaneExtensions,
  referencePaneReadOnly,
  setRecallActiveLine,
  setRecallCursor,
  setRecallHint,
  setRecallLineData,
  syncDraftToEditorView,
  vimExtensions,
  wrapExtensions,
  type RecallActiveState,
  type RecallLineMark,
  type TwinScrollSync,
} from '@/lib/editor';
import type { RecallLineHeight } from '@/lib/editor/recallEditorTheme';
import { CODE_SPLIT_MAX, CODE_SPLIT_MIN } from '@/lib/editor/resizeSplit';
import { nodeText } from '@linearbits/design/ui/typography';
import { useResizeSplit, type UseResizeSplitOptions } from '@/lib/hooks/useResizeSplit';
import { cn } from '@/lib/utils/cn';
import { recallPaneChrome } from './CodeMirrorEditor';
import { RecallRunBar, type RecallRunLock, type RecallRunProgress } from './RecallRunBar';

const ALIGN_DEBOUNCE_MS = 100;
const HINT_MS = 6000;

export interface CodeRecallEditorProps {
  /**
   * Forwarded to the run bar: one call per settled run, so a shell host holding
   * the wallet can repaint the balance and answer a refusal with the right
   * dialog rather than letting it print as program output.
   */
  onRunSettled?: (result: import('@/lib/run').RunResult) => void;
  /**
   * Asked before a sandbox run. False stops the click — the host's wallet
   * check — so an empty balance never reaches the runner.
   */
  beforeRun?: () => boolean;
  /** Disables the recall Run control while the wallet has not answered. */
  runHoldReason?: string;
  /** The host's Pro lock for Run, set only once the plan holds it. */
  runLock?: RecallRunLock;
  /** Problem id sent with runs so the server enforces its problem lock. */
  runProblemId?: string;
  /** Signed-in account a run is bought for. */
  runExpectedProfileId?: string;
  reference: string;
  draft: string;
  lang?: string;
  dark?: boolean;
  themeKey?: string;
  vim?: boolean;
  wrap?: boolean;
  /** Disable auto-closing brackets/quotes while strict recall resets on mismatch. */
  strictRecall?: boolean;
  /** Hide the reference pane (blind mode). */
  hideLeft?: boolean;
  /** Temporarily show reference while in blind mode (peek). */
  peekLeft?: boolean;
  splitPct?: number;
  onSplitPctChange?: (pct: number) => void;
  /**
   * Fires with the typed value on every edit. May return a corrected value (e.g. strict
   * recall's reset-to-empty) — the editor resyncs to it immediately rather than waiting for
   * the `draft` prop to change, since an external state update to the same value (two resets
   * in a row) can be a React same-value no-op that never re-renders this component.
   */
  onDraftChange: (value: string) => string | void;
  /** Show per-line status dots in both gutters. */
  lineStatusGutter?: boolean;
  /** Wash mismatched / extra draft lines and tint completed reference lines. */
  highlightChanges?: boolean;
  /** When false, indentation / whitespace differences count as mismatches. */
  ignoreWhitespace?: boolean;
  /** Keep the reference pane scrolled to the line being typed. */
  followTyping?: boolean;
  /** Link manual scrolling between the panes line-by-line. */
  syncScroll?: boolean;
  /** Project the attempt caret onto the aligned reference line as a live shadow pointer. */
  linkedCursor?: boolean;
  /** Denser pane chrome (labels + editor padding). */
  compact?: boolean;
  fontSize?: number;
  lineHeight?: RecallLineHeight;
  showLineNumbers?: boolean;
  /** Run + progress strip in the attempt header (on by default). */
  showRunBar?: boolean;
  /**
   * Replaces the run bar — and with it the only way to execute anything from
   * this editor — when practice is withheld. Typing stays free, so the panes
   * are untouched. The host decides; this component owns no access rules.
   */
  practiceLockedNotice?: ReactNode;
  /**
   * Shown under the panes WITHOUT withholding the run bar — for a refusal the
   * host has to explain (an empty wallet) while Run itself stays where it was,
   * because the very next click may be allowed again.
   */
  runNotice?: ReactNode;
  /** Editor controls rendered inside the run bar (blind/peek/vim/menus). */
  runBarControls?: ReactNode;
  /** Overall line-match score shown in the run bar. */
  scorePct?: number;
  /** Receives the editable draft editor view for toolbar format/align actions. */
  draftViewRef?: MutableRefObject<EditorView | null>;
  /** Formats both reference + draft panes with matching spacing. */
  formatBothRef?: MutableRefObject<(() => void) | null>;
  /** Collapse / expand top-level sections in both panes. */
  foldBothRef?: MutableRefObject<{
    collapse: () => void;
    expand: () => void;
  } | null>;
  /** Focus the draft pane once on mount (so entering Recall is type-ready). */
  autoFocusDraft?: boolean;
  className?: string;
}

/**
 * The Code Recall practice editor: two independent CodeMirror panes — read-only reference on
 * the left, free-typing attempt on the right — kept in step by line-aware linked scrolling
 * instead of a merge view, so the draft can diverge, scroll, fold, and run on its own.
 */
export function CodeRecallEditor({
  reference,
  draft,
  lang,
  dark,
  themeKey,
  vim,
  wrap,
  strictRecall = false,
  hideLeft,
  peekLeft,
  splitPct: splitPctProp = 50,
  onSplitPctChange,
  onDraftChange,
  lineStatusGutter = true,
  highlightChanges = true,
  ignoreWhitespace = true,
  followTyping = true,
  syncScroll = true,
  linkedCursor = true,
  compact = false,
  fontSize = 12,
  lineHeight = 'normal',
  showLineNumbers = true,
  showRunBar = true,
  practiceLockedNotice,
  runNotice,
  runBarControls,
  scorePct,
  draftViewRef,
  formatBothRef,
  foldBothRef,
  autoFocusDraft = false,
  className,
  onRunSettled,
  beforeRun,
  runHoldReason,
  runLock,
  runProblemId,
  runExpectedProfileId,
}: CodeRecallEditorProps) {
  const showLeft = !hideLeft || Boolean(peekLeft);
  // Withholding the bar also unbinds ⌘⏎: the keymap fires through runTriggerRef,
  // which only the bar ever fills in.
  const runBarWithheld = practiceLockedNotice != null;
  const leftHostRef = useRef<HTMLDivElement>(null);
  const rightHostRef = useRef<HTMLDivElement>(null);
  const refViewRef = useRef<EditorView | null>(null);
  const editViewRef = useRef<EditorView | null>(null);
  const scrollSyncRef = useRef<TwinScrollSync | null>(null);
  const alignmentRef = useRef<RecallAlignment | null>(null);
  const alignTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const runTriggerRef = useRef<(() => void) | null>(null);
  const formatBothFnRef = useRef<(() => void) | null>(null);
  const lastLocalValueRef = useRef(draft);
  const [progress, setProgress] = useState<RecallRunProgress | null>(null);
  const [runOutputHost, setRunOutputHost] = useState<HTMLDivElement | null>(null);

  const referenceRef = useRef(reference);
  referenceRef.current = reference;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const darkRef = useRef(dark);
  darkRef.current = dark;
  const vimRef = useRef(vim);
  vimRef.current = vim;
  const wrapRef = useRef(wrap);
  wrapRef.current = wrap;
  const strictRecallRef = useRef(strictRecall);
  strictRecallRef.current = strictRecall;

  const readOnlyComp = useRef(new Compartment());
  const vimComp = useRef(new Compartment());
  const wrapComp = useRef(new Compartment());
  const closeBracketsComp = useRef(new Compartment());
  const themeCompA = useRef(new Compartment());
  const themeCompB = useRef(new Compartment());
  const fontCompA = useRef(new Compartment());
  const fontCompB = useRef(new Compartment());
  const lineNumCompA = useRef(new Compartment());
  const lineNumCompB = useRef(new Compartment());
  const highlightCompA = useRef(new Compartment());
  const highlightCompB = useRef(new Compartment());
  const gutterCompA = useRef(new Compartment());
  const gutterCompB = useRef(new Compartment());
  const langComp = useRef(new Compartment());

  const onDraftChangeRef = useRef(onDraftChange);
  onDraftChangeRef.current = onDraftChange;
  const langRef = useRef(lang);
  langRef.current = lang;
  const ignoreWhitespaceRef = useRef(ignoreWhitespace);
  ignoreWhitespaceRef.current = ignoreWhitespace;
  const followTypingRef = useRef(followTyping);
  followTypingRef.current = followTyping;
  const syncScrollRef = useRef(syncScroll);
  syncScrollRef.current = syncScroll;
  const linkedCursorRef = useRef(linkedCursor);
  linkedCursorRef.current = linkedCursor;
  const lastFocusKeyRef = useRef<string | null>(null);
  const showLeftRef = useRef(showLeft);
  showLeftRef.current = showLeft;
  const showLineNumbersRef = useRef(showLineNumbers);
  showLineNumbersRef.current = showLineNumbers;
  const highlightChangesRef = useRef(highlightChanges);
  highlightChangesRef.current = highlightChanges;
  const lineStatusGutterRef = useRef(lineStatusGutter);
  lineStatusGutterRef.current = lineStatusGutter;
  const fontSizeRef = useRef(fontSize);
  fontSizeRef.current = fontSize;
  const lineHeightRef = useRef(lineHeight);
  lineHeightRef.current = lineHeight;
  const autoFocusDraftRef = useRef(autoFocusDraft);
  autoFocusDraftRef.current = autoFocusDraft;

  const followReference = () => {
    const refView = refViewRef.current;
    const editView = editViewRef.current;
    const alignment = alignmentRef.current;
    const sync = scrollSyncRef.current;
    if (!refView || !editView || !alignment || !sync || !showLeftRef.current) return;
    const caretLine = editView.state.doc.lineAt(editView.state.selection.main.head);
    // Scroll to the same focus line the current-line band uses, so scroll and highlight agree.
    const target = Math.min(
      focusRefLine(alignment, caretLine.number, caretLine.text),
      refView.state.doc.lines,
    );
    // Scroll directly (not via dispatch) so the sync can record the exact scrollTop it set and
    // recognize the resulting scroll event as its own echo, however late it arrives.
    sync.centerOnLine(refView, target);
  };
  const followReferenceRef = useRef(followReference);
  followReferenceRef.current = followReference;

  // Merge-diff current-line sync. Anchors the reference focus to the line the caret is *reproducing*
  // (focusRefLine — stable across a fresh Enter), colors that reference line as the current band
  // (plus the optional linked-cursor bar), and colors the draft's caret line by how it compares:
  // 'writing' (in progress/blank), 'ontrack' (matches so far), 'diverge' (differs). Keyed on both
  // panes' resulting state so caret moves, typing, and realignment redispatch while a stale repeat
  // is skipped. Runs on every selection/edit, decoupled from the debounced full alignment.
  const syncCurrentLine = () => {
    const refView = refViewRef.current;
    const editView = editViewRef.current;
    if (!refView || !editView) return;
    const alignment = alignmentRef.current;
    const head = editView.state.selection.main.head;
    const draftLine = editView.state.doc.lineAt(head);
    const focus = alignment
      ? focusRefLine(alignment, draftLine.number, draftLine.text)
      : draftLine.number;
    const refLineN = Math.min(Math.max(focus, 1), refView.state.doc.lines);
    const refText = normLine(refView.state.doc.line(refLineN).text, ignoreWhitespaceRef.current);
    const dNorm = normLine(draftLine.text, ignoreWhitespaceRef.current);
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
    const revealCorrectness = highlightChangesRef.current && showLeftRef.current;
    const state = revealCorrectness ? compared : ('writing' as RecallActiveState);
    const diverged = state === 'diverge';

    const showBar = linkedCursorRef.current && showLeftRef.current;
    const projectedCol = Math.min(head - draftLine.from, refView.state.doc.line(refLineN).length);
    // `projectedCol` only affects output when the bar is shown, so it only belongs in the key then —
    // otherwise a horizontal caret move with the bar hidden would force redundant no-op dispatches.
    const key = `${showLeftRef.current ? refLineN : 0}:${showBar ? projectedCol : 0}:${
      showBar ? 1 : 0
    }:${diverged ? 1 : 0}|${draftLine.number}:${state}`;
    if (key === lastFocusKeyRef.current) return;
    lastFocusKeyRef.current = key;

    refView.dispatch({
      effects: setRecallCursor.of(
        showLeftRef.current ? { line: refLineN, col: projectedCol, showBar, diverged } : null,
      ),
    });
    editView.dispatch({ effects: setRecallActiveLine.of({ line: draftLine.number, state }) });
  };
  const syncCurrentLineRef = useRef(syncCurrentLine);
  syncCurrentLineRef.current = syncCurrentLine;

  const applyAlignment = () => {
    const refView = refViewRef.current;
    const editView = editViewRef.current;
    if (!refView || !editView) return;
    const alignment = alignRecallLines(
      refView.state.doc.toString(),
      editView.state.doc.toString(),
      ignoreWhitespaceRef.current,
    );
    alignmentRef.current = alignment;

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

    setProgress((prev) =>
      prev && prev.matched === alignment.contentMatched && prev.total === alignment.contentTotal
        ? prev
        : { matched: alignment.contentMatched, total: alignment.contentTotal },
    );
    if (followTypingRef.current && editView.hasFocus) followReferenceRef.current();
    syncCurrentLineRef.current();
  };
  const applyAlignmentRef = useRef(applyAlignment);
  applyAlignmentRef.current = applyAlignment;

  const scheduleAlign = () => {
    if (alignTimerRef.current !== null) window.clearTimeout(alignTimerRef.current);
    alignTimerRef.current = window.setTimeout(() => {
      alignTimerRef.current = null;
      applyAlignmentRef.current();
    }, ALIGN_DEBOUNCE_MS);
  };

  const flushAlign = () => {
    if (alignTimerRef.current !== null) {
      window.clearTimeout(alignTimerRef.current);
      alignTimerRef.current = null;
    }
    applyAlignmentRef.current();
  };

  const showHint = () => {
    const refView = refViewRef.current;
    const editView = editViewRef.current;
    const alignment = alignmentRef.current;
    if (!refView || !editView || !alignment) return;
    const text = nextRefLineText(alignment, refView.state.doc.toString());
    if (text === null) return;
    const line = editView.state.doc.lineAt(editView.state.selection.main.head).number;
    editView.dispatch({ effects: setRecallHint.of({ line, text }) });
    if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => {
      hintTimerRef.current = null;
      editViewRef.current?.dispatch({ effects: setRecallHint.of(null) });
    }, HINT_MS);
  };
  const showHintRef = useRef(showHint);
  showHintRef.current = showHint;

  const resizeSplitOptions: UseResizeSplitOptions = {
    direction: 'horizontal',
    splitPct: splitPctProp,
    minPct: CODE_SPLIT_MIN,
    maxPct: CODE_SPLIT_MAX,
    defaultPct: 50,
    ...(onSplitPctChange !== undefined ? { onSplitPctChange } : {}),
  };
  const { containerRef, splitPct, handleProps } = useResizeSplit(resizeSplitOptions);

  useEffect(() => {
    const leftHost = leftHostRef.current;
    const rightHost = rightHostRef.current;
    if (!leftHost || !rightHost) return;
    const isDark = darkRef.current ?? document.documentElement.classList.contains('dark');
    const langExt = languageExtension(lang);
    const langOf = langComp.current.of(langExt ?? []);
    const coreOptions = lang ? { lineNumbers: false, lang } : { lineNumbers: false };

    const refView = new EditorView({
      parent: leftHost,
      doc: referenceRef.current,
      extensions: [
        readOnlyComp.current.of(referencePaneReadOnly),
        // Line numbers before the fold gutter (matches the plain Studio editor's column
        // order — @codemirror/view lays out gutters in extension-priority order).
        lineNumCompA.current.of(lineNumberExtensions(showLineNumbersRef.current)),
        ...referencePaneExtensions(langOf, coreOptions),
        ...recallLineBaseExtensions(),
        highlightCompA.current.of(highlightChangesRef.current ? recallLineHighlight() : []),
        gutterCompA.current.of(lineStatusGutterRef.current ? recallStatusGutter() : []),
        recallPaneChrome,
        themeCompA.current.of(buildEditorTheme(isDark)),
        fontCompA.current.of(buildRecallFontTheme(fontSizeRef.current, lineHeightRef.current)),
      ],
    });

    const editView = new EditorView({
      parent: rightHost,
      doc: draftRef.current,
      extensions: [
        vimComp.current.of(vimExtensions(vimRef.current ?? false)),
        // Holding ⌘⏎ must run once, not once per auto-repeat.
        ignoreHeldRunChord,
        Prec.high(
          keymap.of([
            {
              key: 'Mod-Enter',
              run: () => {
                runTriggerRef.current?.();
                return true;
              },
            },
            {
              key: 'Mod-Alt-h',
              run: () => {
                showHintRef.current();
                return true;
              },
            },
          ]),
        ),
        // The attempt pane is intentionally numberless (a clean writing surface); its status-dot
        // gutter is the position map. Only the reference keeps a numeric gutter (see effect below).
        lineNumCompB.current.of([]),
        ...coreEditorExtensions(langOf, { ...coreOptions, closeBrackets: false }),
        closeBracketsComp.current.of(closeBracketsExtensions(!strictRecallRef.current)),
        wrapComp.current.of(wrapExtensions(wrapRef.current ?? false)),
        // The attempt pane only: the reference stays uncopyable, or recall is a paste.
        copyCodeButton(),
        ...recallLineBaseExtensions(),
        highlightCompB.current.of(highlightChangesRef.current ? recallLineHighlight() : []),
        gutterCompB.current.of(lineStatusGutterRef.current ? recallStatusGutter() : []),
        recallPaneChrome,
        themeCompB.current.of(buildEditorTheme(isDark)),
        fontCompB.current.of(buildRecallFontTheme(fontSizeRef.current, lineHeightRef.current)),
        // Prec.high so this wins over codeFormatKeymap's Mod-Shift-f (bound inside
        // coreEditorExtensions) — otherwise the draft-only formatDocument runs first and
        // "Format both panes" never touches the reference pane or re-aligns.
        Prec.high(formatBothKeymap(() => formatBothFnRef.current?.())),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && isProgrammaticDraftSync(update)) {
            // Mirrors of the `draft` prop (restore, item switch, cross-tab, strict reset) are
            // already state; gating them through onDraftChange could wipe a restored draft.
            syncCurrentLineRef.current();
          } else if (update.docChanged) {
            const typed = update.state.doc.toString();
            const applied = onDraftChangeRef.current(typed);
            if (applied !== undefined && applied !== typed) {
              // Rejected by strict recall — resync to the corrected value ourselves instead
              // of relying on the `draft` prop to change (see onDraftChange doc comment).
              lastLocalValueRef.current = applied;
              queueMicrotask(() => {
                const view = editViewRef.current;
                if (view && syncDraftToEditorView(view, applied)) flushAlign();
              });
            } else {
              lastLocalValueRef.current = typed;
              scheduleAlign();
            }
            syncCurrentLineRef.current();
          } else if (update.selectionSet) {
            if (followTypingRef.current && update.view.hasFocus) followReferenceRef.current();
            syncCurrentLineRef.current();
          }
        }),
      ],
    });

    refViewRef.current = refView;
    editViewRef.current = editView;
    // Anchor the sync baseline to the doc this view was created with (handles the [lang] remount).
    lastLocalValueRef.current = editView.state.doc.toString();
    // Fresh views carry no current-line decorations, so forget the last focus key — otherwise a
    // remount (lang switch, StrictMode) whose key is unchanged would skip the first dispatch and
    // leave the new panes with no current-line band.
    lastFocusKeyRef.current = null;
    if (draftViewRef) draftViewRef.current = editView;

    formatBothFnRef.current = () => {
      formatTwinViews(refView, editView, {
        referenceReadOnlyComp: readOnlyComp.current,
        ...(langRef.current ? { lang: langRef.current } : {}),
      });
      flushAlign();
    };
    if (formatBothRef) formatBothRef.current = formatBothFnRef.current;
    if (foldBothRef) {
      foldBothRef.current = {
        collapse: () => {
          collapseSections(refView, langRef.current);
          collapseSections(editView, langRef.current);
        },
        expand: () => {
          expandSections(refView);
          expandSections(editView);
        },
      };
    }

    scrollSyncRef.current = connectTwinScroll({
      left: refView,
      right: editView,
      enabled: () => syncScrollRef.current && showLeftRef.current,
      mapRightToLeft: (line) =>
        alignmentRef.current ? refLineFor(alignmentRef.current, line) : line,
      mapLeftToRight: (line) =>
        alignmentRef.current ? draftLineFor(alignmentRef.current, line) : line,
    });

    flushAlign();

    void loadLanguageExtension(lang)
      .then((loaded) => {
        if (!loaded) return;
        if (refViewRef.current !== refView || editViewRef.current !== editView) return;
        refView.dispatch({ effects: langComp.current.reconfigure(loaded) });
        editView.dispatch({ effects: langComp.current.reconfigure(loaded) });
      })
      .catch(() => {
        // Grammar chunk failed to load; both panes stay usable as plain text.
      });

    // Type-ready on entry: focus the attempt pane after layout settles. A single rAF
    // loses to the spine click (button keeps focus) and to React Flow's deferred
    // node swap when opening Recall — retry briefly until the draft view holds focus.
    let focusCancelled = false;
    let focusRaf = 0;
    let focusRetryTimer: number | null = null;
    if (autoFocusDraftRef.current) {
      const tryFocus = (attempt: number) => {
        if (focusCancelled || editViewRef.current !== editView) return;
        if (!editView.hasFocus) editView.focus();
        if (editView.hasFocus || attempt >= 6) return;
        focusRetryTimer = window.setTimeout(() => tryFocus(attempt + 1), 40);
      };
      focusRaf = requestAnimationFrame(() => {
        focusRaf = requestAnimationFrame(() => tryFocus(0));
      });
    }

    return () => {
      focusCancelled = true;
      cancelAnimationFrame(focusRaf);
      if (focusRetryTimer !== null) {
        window.clearTimeout(focusRetryTimer);
        focusRetryTimer = null;
      }
      if (alignTimerRef.current !== null) {
        window.clearTimeout(alignTimerRef.current);
        alignTimerRef.current = null;
      }
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
        hintTimerRef.current = null;
      }
      scrollSyncRef.current?.dispose();
      scrollSyncRef.current = null;
      alignmentRef.current = null;
      refViewRef.current = null;
      editViewRef.current = null;
      formatBothFnRef.current = null;
      if (draftViewRef) draftViewRef.current = null;
      if (formatBothRef) formatBothRef.current = null;
      if (foldBothRef) foldBothRef.current = null;
      refView.destroy();
      editView.destroy();
    };
  }, [lang, draftViewRef, formatBothRef, foldBothRef]);

  useEffect(() => {
    const view = refViewRef.current;
    if (!view) return;
    if (reference !== view.state.doc.toString()) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: reference } });
      flushAlign();
    }
  }, [reference]);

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
  }, [draft]);

  useEffect(() => {
    const refView = refViewRef.current;
    const editView = editViewRef.current;
    if (!refView || !editView) return;
    const isDark = dark ?? document.documentElement.classList.contains('dark');
    const theme = buildEditorTheme(isDark);
    refView.dispatch({ effects: themeCompA.current.reconfigure(theme) });
    editView.dispatch({ effects: themeCompB.current.reconfigure(theme) });
  }, [dark, themeKey]);

  useEffect(() => {
    const view = editViewRef.current;
    if (!view) return;
    view.dispatch({ effects: vimComp.current.reconfigure(vimExtensions(vim ?? false)) });
  }, [vim]);

  useEffect(() => {
    const view = editViewRef.current;
    if (!view) return;
    view.dispatch({ effects: wrapComp.current.reconfigure(wrapExtensions(wrap ?? false)) });
  }, [wrap]);

  useEffect(() => {
    const view = editViewRef.current;
    if (!view) return;
    view.dispatch({
      effects: closeBracketsComp.current.reconfigure(closeBracketsExtensions(!strictRecall)),
    });
  }, [strictRecall]);

  useEffect(() => {
    const refView = refViewRef.current;
    const editView = editViewRef.current;
    if (!refView || !editView) return;
    const fontTheme = buildRecallFontTheme(fontSize, lineHeight);
    refView.dispatch({ effects: fontCompA.current.reconfigure(fontTheme) });
    editView.dispatch({ effects: fontCompB.current.reconfigure(fontTheme) });
  }, [fontSize, lineHeight]);

  useEffect(() => {
    const refView = refViewRef.current;
    if (!refView) return;
    // The pref governs the reference gutter only; the attempt pane stays numberless.
    refView.dispatch({
      effects: lineNumCompA.current.reconfigure(lineNumberExtensions(showLineNumbers)),
    });
  }, [showLineNumbers]);

  useEffect(() => {
    const refView = refViewRef.current;
    const editView = editViewRef.current;
    if (!refView || !editView) return;
    const ext = highlightChanges ? recallLineHighlight() : [];
    refView.dispatch({ effects: highlightCompA.current.reconfigure(ext) });
    editView.dispatch({ effects: highlightCompB.current.reconfigure(ext) });
  }, [highlightChanges]);

  useEffect(() => {
    const refView = refViewRef.current;
    const editView = editViewRef.current;
    if (!refView || !editView) return;
    const ext = lineStatusGutter ? recallStatusGutter() : [];
    refView.dispatch({ effects: gutterCompA.current.reconfigure(ext) });
    editView.dispatch({ effects: gutterCompB.current.reconfigure(ext) });
  }, [lineStatusGutter]);

  useEffect(() => {
    flushAlign();
  }, [ignoreWhitespace]);

  useEffect(() => {
    refViewRef.current?.requestMeasure();
    editViewRef.current?.requestMeasure();
    if (showLeft) scrollSyncRef.current?.syncFromRight();
    syncCurrentLineRef.current();
  }, [splitPct, showLeft]);

  useEffect(() => {
    syncCurrentLineRef.current();
  }, [linkedCursor]);

  return (
    <div
      className={cn(
        'recall-split-editor flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-edge',
        compact && 'cm-recall-compact-chrome',
        className,
      )}
    >
      <div
        className={cn(
          'recall-split-header flex shrink-0 border-b border-edge bg-panel2',
          compact ? 'h-6' : 'h-7',
        )}
      >
        {showLeft && (
          <div
            style={{ flex: `0 0 ${splitPct}%`, maxWidth: `${splitPct}%` }}
            className={cn(
              'recall-pane-label truncate border-r border-edge font-mono uppercase tracking-wide text-ink3',
              compact ? 'px-2 py-0.5' : 'px-2.5 py-1',
              nodeText['2xs'],
            )}
          >
            Reference
          </div>
        )}
        <div
          style={
            showLeft
              ? { flex: `0 0 ${100 - splitPct}%`, maxWidth: `${100 - splitPct}%` }
              : { flex: '1 1 100%' }
          }
          className={cn(
            'recall-pane-label recall-pane-label--attempt flex min-w-0 items-center gap-1 font-mono text-ink3',
            compact ? 'px-1.5 py-0.5' : 'px-2.5 py-1',
            nodeText['2xs'],
          )}
        >
          <span
            className={cn(
              'truncate uppercase tracking-wide',
              compact ? 'shrink-0' : 'min-w-0 max-w-[7rem] shrink',
            )}
          >
            {compact ? 'Attempt' : 'Your attempt'}
          </span>
          {showRunBar && runBarWithheld ? (
            // The bar hosts the editor's own controls (blind, vim, format) as
            // well as Run; withholding practice must not cost a reader those.
            runBarControls
          ) : showRunBar ? (
            <RecallRunBar
              outputHost={runOutputHost}
              {...(onRunSettled ? { onRunSettled } : {})}
              {...(beforeRun ? { beforeRun } : {})}
              {...(runHoldReason ? { runHoldReason } : {})}
              {...(runLock ? { runLock } : {})}
              {...(runProblemId ? { meterProblemId: runProblemId } : {})}
              {...(runExpectedProfileId ? { expectedProfileId: runExpectedProfileId } : {})}
              {...(lang !== undefined ? { lang } : {})}
              getCode={() => editViewRef.current?.state.doc.toString() ?? ''}
              runRef={runTriggerRef}
              progress={progress}
              onHint={() => showHintRef.current()}
              hintAvailable={progress !== null && progress.matched < progress.total}
              compact={compact}
              {...(runBarControls !== undefined ? { controls: runBarControls } : {})}
              {...(scorePct !== undefined ? { scorePct } : {})}
            />
          ) : null}
        </div>
      </div>
      <div
        ref={containerRef}
        className="recall-split-editor__body relative min-h-0 flex-1 overflow-hidden"
      >
        <div className="flex h-full min-h-0">
          <div
            style={
              showLeft
                ? { flex: `0 0 ${splitPct}%`, maxWidth: `${splitPct}%` }
                : { display: 'none' }
            }
            className="recall-twin-pane recall-twin-pane--reference h-full min-h-0 overflow-hidden border-r border-edge"
          >
            <div
              ref={leftHostRef}
              className={cn('cm-recall-host nodrag h-full min-h-0', compact && 'cm-recall-compact')}
            />
          </div>
          <div
            style={
              showLeft
                ? { flex: `0 0 ${100 - splitPct}%`, maxWidth: `${100 - splitPct}%` }
                : { flex: '1 1 100%' }
            }
            className="recall-twin-pane recall-twin-pane--attempt h-full min-h-0 overflow-hidden"
          >
            <div
              ref={rightHostRef}
              className={cn('cm-recall-host nodrag h-full min-h-0', compact && 'cm-recall-compact')}
            />
          </div>
        </div>
        {/* Kept mounted (visually hidden when blind) so tab order stays stable across blind
            toggles. Inline display:none beats the `flex` utility class that `[hidden]` can't. */}
        <div
          {...handleProps}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize reference and attempt panes"
          aria-valuenow={Math.round(splitPct)}
          aria-valuemin={CODE_SPLIT_MIN}
          aria-valuemax={CODE_SPLIT_MAX}
          tabIndex={showLeft ? 0 : -1}
          aria-hidden={showLeft ? undefined : true}
          className="recall-split-editor__handle nodrag group absolute top-0 z-10 flex h-full w-2 -translate-x-1/2 cursor-col-resize items-stretch justify-center"
          style={{ left: `${splitPct}%`, ...(showLeft ? {} : { display: 'none' }) }}
        >
          <div className="split-handle h-full w-px bg-edge transition-colors hover:bg-accent" />
        </div>
      </div>
      {runBarWithheld ? (
        <div className="recall-run-locked shrink-0 border-t border-edge p-2">
          {practiceLockedNotice}
        </div>
      ) : showRunBar ? (
        <>
          {runNotice ? <div className="shrink-0 border-t border-edge p-2">{runNotice}</div> : null}
          <div ref={setRunOutputHost} className="recall-run-output-host shrink-0" />
        </>
      ) : null}
    </div>
  );
}
