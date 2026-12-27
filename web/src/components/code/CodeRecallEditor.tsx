import { useCallback, useEffect, useRef, useState } from 'react';
import { Prec } from '@codemirror/state';
import { createRecallCompartments, type RecallCompartments } from './recallCompartments';
import { EditorView, keymap } from '@codemirror/view';
import { draftLineFor, refLineFor, type RecallAlignment } from '@/lib/code';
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
  syncDraftToEditorView,
  vimExtensions,
  wrapExtensions,
  type TwinScrollSync,
} from '@/lib/editor';
import { CODE_SPLIT_MAX, CODE_SPLIT_MIN } from '@/lib/editor/resizeSplit';
import { nodeText } from '@linearbits/design/ui/typography';
import { useResizeSplit, type UseResizeSplitOptions } from '@/lib/hooks/useResizeSplit';
import { cn } from '@/lib/utils/cn';
import { recallPaneChrome } from './CodeMirrorEditor';
import { RecallRunBar, type RecallRunProgress } from './RecallRunBar';
import type { CodeRecallEditorProps } from './codeRecallEditorProps';
export type { CodeRecallEditorProps } from './codeRecallEditorProps';
import {
  applyRecallAlignment,
  followRecallReference,
  showRecallHint,
  syncRecallCurrentLine,
  useCodeRecallPaneEffects,
  type RecallSyncRefs,
} from './recallEditorSync';

const ALIGN_DEBOUNCE_MS = 100;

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

  const compartmentsRef = useRef<RecallCompartments | null>(null);
  const getCompartments = useCallback(
    () => (compartmentsRef.current ??= createRecallCompartments()),
    [],
  );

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

  const syncRefs: RecallSyncRefs = {
    refViewRef,
    editViewRef,
    alignmentRef,
    scrollSyncRef,
    hintTimerRef,
    lastFocusKeyRef,
    showLeftRef,
    ignoreWhitespaceRef,
    highlightChangesRef,
    linkedCursorRef,
    followTypingRef,
    setProgress,
  };

  const followReferenceRef = useRef(() => followRecallReference(syncRefs));
  followReferenceRef.current = () => followRecallReference(syncRefs);

  const syncCurrentLineRef = useRef(() => syncRecallCurrentLine(syncRefs));
  syncCurrentLineRef.current = () => syncRecallCurrentLine(syncRefs);

  const applyAlignmentRef = useRef(() => applyRecallAlignment(syncRefs));
  applyAlignmentRef.current = () => applyRecallAlignment(syncRefs);

  const scheduleAlign = () => {
    if (alignTimerRef.current !== null) window.clearTimeout(alignTimerRef.current);
    alignTimerRef.current = window.setTimeout(() => {
      alignTimerRef.current = null;
      applyAlignmentRef.current();
    }, ALIGN_DEBOUNCE_MS);
  };

  const flushAlign = useCallback(() => {
    if (alignTimerRef.current !== null) {
      window.clearTimeout(alignTimerRef.current);
      alignTimerRef.current = null;
    }
    applyAlignmentRef.current();
  }, []);

  const showHintRef = useRef(() => showRecallHint(syncRefs));
  showHintRef.current = () => showRecallHint(syncRefs);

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
    const comps = getCompartments();
    const isDark = darkRef.current ?? document.documentElement.classList.contains('dark');
    const langExt = languageExtension(lang);
    const langOf = comps.lang.of(langExt ?? []);
    const coreOptions = lang ? { lineNumbers: false, lang } : { lineNumbers: false };

    const refView = new EditorView({
      parent: leftHost,
      doc: referenceRef.current,
      extensions: [
        comps.readOnly.of(referencePaneReadOnly),
        EditorView.contentAttributes.of({ 'aria-label': 'Reference solution' }),
        // Line numbers before the fold gutter (matches the plain Studio editor's column
        // order — @codemirror/view lays out gutters in extension-priority order).
        comps.lineNumA.of(lineNumberExtensions(showLineNumbersRef.current)),
        ...referencePaneExtensions(langOf, coreOptions),
        ...recallLineBaseExtensions(),
        comps.highlightA.of(highlightChangesRef.current ? recallLineHighlight() : []),
        comps.gutterA.of(lineStatusGutterRef.current ? recallStatusGutter() : []),
        recallPaneChrome,
        comps.themeA.of(buildEditorTheme(isDark)),
        comps.fontA.of(buildRecallFontTheme(fontSizeRef.current, lineHeightRef.current)),
      ],
    });

    const editView = new EditorView({
      parent: rightHost,
      doc: draftRef.current,
      extensions: [
        comps.vim.of(vimExtensions(vimRef.current ?? false)),
        EditorView.contentAttributes.of({ 'aria-label': 'Your attempt' }),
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
        comps.lineNumB.of([]),
        ...coreEditorExtensions(langOf, { ...coreOptions, closeBrackets: false }),
        comps.closeBrackets.of(closeBracketsExtensions(!strictRecallRef.current)),
        comps.wrap.of(wrapExtensions(wrapRef.current ?? false)),
        // The attempt pane only: the reference stays uncopyable, or recall is a paste.
        copyCodeButton(),
        ...recallLineBaseExtensions(),
        comps.highlightB.of(highlightChangesRef.current ? recallLineHighlight() : []),
        comps.gutterB.of(lineStatusGutterRef.current ? recallStatusGutter() : []),
        recallPaneChrome,
        comps.themeB.of(buildEditorTheme(isDark)),
        comps.fontB.of(buildRecallFontTheme(fontSizeRef.current, lineHeightRef.current)),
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
        referenceReadOnlyComp: comps.readOnly,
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
        refView.dispatch({ effects: comps.lang.reconfigure(loaded) });
        editView.dispatch({ effects: comps.lang.reconfigure(loaded) });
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
  }, [lang, draftViewRef, formatBothRef, foldBothRef, flushAlign, getCompartments]);

  useCodeRecallPaneEffects({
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
  });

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
