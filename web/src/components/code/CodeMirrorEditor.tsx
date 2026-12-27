import { useEffect, useRef, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Compartment,
  EditorState,
  RangeSet,
  RangeSetBuilder,
  type Extension,
} from '@codemirror/state';
import {
  Decoration,
  EditorView,
  GutterMarker,
  gutterLineClass,
  type DecorationSet,
} from '@codemirror/view';
import {
  copyCodeButton,
  coreEditorExtensions,
  lineNumberExtensions,
  languageExtension,
  loadLanguageExtension,
  syncLazyVim,
  runAutocompleteExtensions,
  vimExtensions,
  wrapExtensions,
  buildEditorTheme,
} from '@/lib/editor';
import { buildRecallFontTheme, type RecallLineHeight } from '@/lib/editor/recallEditorTheme';
import { autoFormatExtension } from '@/lib/editor/autoFormat';
import { isProgrammaticDraftSync, syncDraftToEditorView } from '@/lib/editor/syncDraftToEditorView';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { cn } from '@/lib/utils/cn';

export interface CodeMirrorEditorProps {
  value: string;
  /** Source language id (from `plugin.code.lang`). Add cases below to support more. */
  lang?: string;
  readOnly?: boolean;
  minHeight?: string;
  dark?: boolean;
  /** Changes when app theme preset changes — triggers editor chrome refresh. */
  themeKey?: string;
  vim?: boolean;
  wrap?: boolean;
  lineNumbers?: boolean;
  fontSize?: number;
  lineHeight?: RecallLineHeight;
  /** Enable language keyword/snippet completions (Run studio Completions toggle). */
  languageAutocomplete?: boolean;
  /** Enable solution ghost assist for practice (Run studio Ghost toggle). */
  solutionGhost?: boolean;
  /** Format after a paste and when an edited editor loses focus (Run studio Auto-format). */
  autoFormat?: boolean;
  /** Reference solution used for ghost-text when solutionGhost is on. */
  solutionCode?: string;
  /** Fires with the full document text on every edit (for runnable scratch panels). */
  onChange?: (value: string) => void;
  /** 1-based line number → CSS class for diff highlighting. */
  lineDecorations?: Map<number, string>;
  /** 1-based line number → problem shown after that line's code (compiler errors). */
  lineMessages?: ReadonlyMap<number, string> | undefined;
  /** Called when the editor view mounts/unmounts (sync-scroll wiring). */
  onView?: (view: EditorView | null) => void;
  /** Fires with 1-based line and column when the selection moves. */
  onSelectionLine?: (line: number, column: number) => void;
  className?: string;
}

function autocompleteExtensions(
  language: boolean,
  ghost: boolean,
  lang: string,
  solutionCode: string | undefined,
): Extension[] {
  if (!language && !ghost) return [];
  return runAutocompleteExtensions({
    lang,
    language,
    ghost,
    ...(solutionCode !== undefined ? { solutionCode } : {}),
  });
}

function buildLineDecorations(
  state: EditorState,
  lines: ReadonlyMap<number, string>,
): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  // The builder throws on out-of-order ranges, and callers insert in any order
  // (a debug line added after later diff lines).
  const sorted = [...lines].sort((a, b) => a[0] - b[0]);
  for (const [lineNum, cls] of sorted) {
    if (!Number.isInteger(lineNum) || lineNum < 1 || lineNum > state.doc.lines) continue;
    if (!cls.trim()) continue;
    const line = state.doc.line(lineNum);
    builder.add(line.from, line.from, Decoration.line({ class: cls }));
  }
  return builder.finish();
}

class LineMessageGutterMarker extends GutterMarker {
  override elementClass = 'cm-line-message-gutter';
}
const lineMessageGutterMarker = new LineMessageGutterMarker();

/** The message rides on the line as an attribute, so it adds no caret stops or text. */
function lineMessageExtension(messages: ReadonlyMap<number, string> | undefined): Extension {
  if (!messages || messages.size === 0) return [];
  const sorted = [...messages].sort((a, b) => a[0] - b[0]);
  const linesIn = (state: EditorState) =>
    sorted.filter(([line]) => Number.isInteger(line) && line >= 1 && line <= state.doc.lines);
  return [
    EditorView.decorations.compute(['doc'], (state) =>
      Decoration.set(
        linesIn(state).map(([line, message]) =>
          Decoration.line({
            class: 'cm-line-message',
            attributes: { 'data-line-message': message },
          }).range(state.doc.line(line).from),
        ),
      ),
    ),
    gutterLineClass.compute(['doc'], (state) =>
      RangeSet.of(
        linesIn(state).map(([line]) => lineMessageGutterMarker.range(state.doc.line(line).from)),
      ),
    ),
  ];
}

/**
 * Vim status bar (@replit/codemirror-vim renders `.cm-vim-panel` + `.cm-vim-message`)
 * styled as a themed status line under the editor. The block cursor gets an accent tint.
 */
const vimChromeStyles = {
  '.cm-panels.cm-panels-bottom': {
    borderTop: '0.5px solid var(--border)',
    backgroundColor: 'var(--surface-2)',
  },
  '.cm-vim-panel': {
    fontFamily: 'var(--mono)',
    fontSize: 'var(--fs-2xs, 10px)',
    lineHeight: '1.7',
    padding: '1px 8px',
    color: 'var(--text-2)',
    backgroundColor: 'var(--surface-2)',
  },
  '.cm-vim-panel input': {
    fontFamily: 'var(--mono)',
    color: 'var(--text)',
    caretColor: 'var(--accent)',
    backgroundColor: 'transparent',
    outline: 'none',
  },
  '.cm-vim-message': { color: 'var(--accent)' },
  '.cm-vimCursorLayer .cm-cursor': {
    backgroundColor: 'color-mix(in srgb, var(--accent) 45%, transparent)',
    borderColor: 'transparent',
  },
};

/** Shared editor chrome (font, gutters, diff/vim styling). */
const baseTheme = EditorView.theme({
  '&': {
    fontSize: 'var(--fs-xs, 12px)',
    borderRadius: 'var(--radius)',
  },
  '&.cm-editor': {
    overflow: 'hidden',
    height: '100%',
  },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.5' },
  '.cm-gutters': { borderRight: '0.5px solid var(--border)' },
  '.cm-foldGutter span': {
    cursor: 'pointer',
    padding: '0 2px',
    fontSize: '10px',
    color: 'var(--text-3)',
  },
  '.cm-foldPlaceholder': {
    color: 'var(--text-3)',
    fontStyle: 'italic',
    padding: '0 4px',
    borderRadius: '3px',
    backgroundColor: 'color-mix(in srgb, var(--accent) 8%, transparent)',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-diff-changed': { backgroundColor: 'color-mix(in srgb, var(--good) 12%, transparent)' },
  '.cm-diff-missing': { backgroundColor: 'color-mix(in srgb, var(--ring) 10%, transparent)' },
  ...vimChromeStyles,
});

// One theme per distinct min-height per runtime: EditorView.theme mints a new StyleModule per
// call and style-mod keeps every mounted module, so a per-mount theme leaked rules.
const MIN_HEIGHT_THEMES_TOKEN = createRuntimeToken<Map<string, Extension>>(
  'CodeMirrorMinHeightThemes',
);

function minHeightTheme(minHeightThemes: Map<string, Extension>, minHeight: string): Extension {
  let theme = minHeightThemes.get(minHeight);
  if (!theme) {
    theme = EditorView.theme({
      '.cm-content': { minHeight },
      '.cm-editor': { height: '100%' },
    });
    minHeightThemes.set(minHeight, theme);
  }
  return theme;
}

/** Recall pane chrome — line height comes from buildRecallFontTheme (must load after this). */
export const recallPaneChrome = EditorView.theme({
  '&': { borderRadius: 'var(--radius)' },
  '&.cm-editor': { height: '100%' },
  '.cm-scroller': { fontFamily: 'var(--mono)' },
  '.cm-gutters': { borderRight: '0.5px solid var(--border)' },
  '.cm-foldGutter span': {
    cursor: 'pointer',
    padding: '0 2px',
    fontSize: '10px',
    color: 'var(--text-3)',
  },
  '.cm-foldPlaceholder': {
    color: 'var(--text-3)',
    fontStyle: 'italic',
    padding: '0 4px',
    borderRadius: '3px',
    backgroundColor: 'color-mix(in srgb, var(--accent) 8%, transparent)',
  },
  '&.cm-focused': { outline: 'none' },
  ...vimChromeStyles,
});

/**
 * CodeMirror 6 for Code Studio. View created once per lang/minHeight; theme, vim, wrap,
 * readOnly, and decorations reconfigure live so toggles never discard edits.
 */
export function CodeMirrorEditor({
  value,
  lang = 'go',
  readOnly = false,
  minHeight = '320px',
  dark,
  themeKey,
  vim = false,
  wrap = false,
  lineNumbers = true,
  fontSize,
  lineHeight = 'normal',
  languageAutocomplete = true,
  solutionGhost = false,
  autoFormat = false,
  solutionCode,
  onChange,
  lineDecorations,
  lineMessages,
  onView,
  onSelectionLine,
  className,
}: CodeMirrorEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeComp = useRef(new Compartment());
  const editComp = useRef(new Compartment());
  const decoComp = useRef(new Compartment());
  const messageComp = useRef(new Compartment());
  const vimComp = useRef(new Compartment());
  const wrapComp = useRef(new Compartment());
  const gutterComp = useRef(new Compartment());
  const typographyComp = useRef(new Compartment());
  const autocompleteComp = useRef(new Compartment());
  const langComp = useRef(new Compartment());
  const formatComp = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onViewRef = useRef(onView);
  onViewRef.current = onView;
  const onSelectionLineRef = useRef(onSelectionLine);
  onSelectionLineRef.current = onSelectionLine;
  const lineDecoRef = useRef(lineDecorations);
  lineDecoRef.current = lineDecorations;
  const lineMessagesRef = useRef(lineMessages);
  lineMessagesRef.current = lineMessages;
  const valueRef = useRef(value);
  valueRef.current = value;
  const darkRef = useRef(dark);
  darkRef.current = dark;
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const vimRef = useRef(vim);
  vimRef.current = vim;
  const wrapRef = useRef(wrap);
  wrapRef.current = wrap;
  const lineNumbersRef = useRef(lineNumbers);
  lineNumbersRef.current = lineNumbers;
  const fontSizeRef = useRef(fontSize);
  fontSizeRef.current = fontSize;
  const lineHeightRef = useRef(lineHeight);
  lineHeightRef.current = lineHeight;
  const languageAutocompleteRef = useRef(languageAutocomplete);
  languageAutocompleteRef.current = languageAutocomplete;
  const solutionGhostRef = useRef(solutionGhost);
  solutionGhostRef.current = solutionGhost;
  const autoFormatRef = useRef(autoFormat);
  autoFormatRef.current = autoFormat;
  const solutionCodeRef = useRef(solutionCode);
  solutionCodeRef.current = solutionCode;

  const runtime = useAppRuntime();
  const { data: loadedLang } = useQuery(
    {
      queryKey: ['codemirror-lang', lang],
      // A grammar chunk that fails to load leaves plain text, and is asked for again next time.
      queryFn: () => loadLanguageExtension(lang),
      staleTime: Infinity,
      gcTime: Infinity,
    },
    runtime.queryClient,
  );

  useEffect(() => {
    if (!host.current) return;
    const isDark = darkRef.current ?? document.documentElement.classList.contains('dark');
    const langExt = languageExtension(lang);
    const safeMinHeight = minHeight.trim() || '320px';

    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: valueRef.current,
        extensions: [
          vimComp.current.of(vimExtensions(vimRef.current)),
          EditorView.contentAttributes.of({ 'aria-label': 'Code editor' }),
          formatComp.current.of(autoFormatRef.current ? autoFormatExtension() : []),
          ...coreEditorExtensions(langComp.current.of(langExt ?? []), { lang, lineNumbers: false }),
          gutterComp.current.of(lineNumberExtensions(lineNumbersRef.current)),
          wrapComp.current.of(wrapExtensions(wrapRef.current)),
          copyCodeButton(),
          typographyComp.current.of(
            fontSizeRef.current === undefined
              ? []
              : buildRecallFontTheme(fontSizeRef.current, lineHeightRef.current),
          ),
          autocompleteComp.current.of(
            autocompleteExtensions(
              languageAutocompleteRef.current,
              solutionGhostRef.current,
              lang,
              solutionCodeRef.current,
            ),
          ),
          editComp.current.of([
            EditorView.editable.of(!readOnlyRef.current),
            EditorState.readOnly.of(readOnlyRef.current),
          ]),
          decoComp.current.of(
            EditorView.decorations.compute(['doc'], (state) =>
              buildLineDecorations(state, lineDecoRef.current ?? new Map()),
            ),
          ),
          messageComp.current.of(lineMessageExtension(lineMessagesRef.current)),
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !isProgrammaticDraftSync(u)) {
              onChangeRef.current?.(u.state.doc.toString());
            }
            if ((u.selectionSet || u.docChanged) && onSelectionLineRef.current) {
              const head = u.state.selection.main.head;
              const line = u.state.doc.lineAt(head);
              onSelectionLineRef.current(line.number, head - line.from + 1);
            }
          }),
          minHeightTheme(
            runtime.get(MIN_HEIGHT_THEMES_TOKEN, () => new Map<string, Extension>()),
            safeMinHeight,
          ),
          baseTheme,
          themeComp.current.of(buildEditorTheme(isDark)),
        ],
      }),
    });
    viewRef.current = view;
    onViewRef.current?.(view);
    return () => {
      onViewRef.current?.(null);
      view.destroy();
      viewRef.current = null;
    };
    // Created once per lang/minHeight; other props applied live below.
  }, [lang, minHeight, runtime]);

  useEffect(() => {
    const v = viewRef.current;
    if (!v || !loadedLang) return;
    v.dispatch({ effects: langComp.current.reconfigure(loadedLang) });
  }, [loadedLang, lang, minHeight]);

  useEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    const isDark = dark ?? document.documentElement.classList.contains('dark');
    v.dispatch({ effects: themeComp.current.reconfigure(buildEditorTheme(isDark)) });
  }, [dark, themeKey]);

  useEffect(
    () => syncLazyVim(viewRef.current, vimComp.current, vim, () => viewRef.current !== null),
    [vim],
  );

  useEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    v.dispatch({
      effects: formatComp.current.reconfigure(autoFormat ? autoFormatExtension() : []),
    });
  }, [autoFormat]);

  useEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    v.dispatch({ effects: wrapComp.current.reconfigure(wrapExtensions(wrap)) });
  }, [wrap]);

  useEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    v.dispatch({ effects: gutterComp.current.reconfigure(lineNumberExtensions(lineNumbers)) });
  }, [lineNumbers]);

  useEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    v.dispatch({
      effects: typographyComp.current.reconfigure(
        fontSize === undefined ? [] : buildRecallFontTheme(fontSize, lineHeight),
      ),
    });
  }, [fontSize, lineHeight]);

  useEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    v.dispatch({
      effects: autocompleteComp.current.reconfigure(
        autocompleteExtensions(languageAutocomplete, solutionGhost, lang, solutionCode),
      ),
    });
  }, [languageAutocomplete, solutionGhost, lang, solutionCode]);

  useEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    v.dispatch({
      effects: editComp.current.reconfigure([
        EditorView.editable.of(!readOnly),
        EditorState.readOnly.of(readOnly),
      ]),
    });
  }, [readOnly]);

  useEffect(() => {
    const v = viewRef.current;
    if (v) syncDraftToEditorView(v, value);
  }, [value]);

  // Callers rebuild this map during render, so its identity changes on every
  // keystroke even when the highlighted lines are identical. Reconfiguring the
  // compartment that often re-derives every decoration and flickers the cursor,
  // so key the effect on the map's contents rather than its identity.
  const decoSignature = useMemo(() => {
    if (!lineDecorations || lineDecorations.size === 0) return '';
    return [...lineDecorations]
      .sort((a, b) => a[0] - b[0])
      .map(([line, cls]) => `${line}:${cls}`)
      .join('|');
  }, [lineDecorations]);

  useEffect(() => {
    const v = viewRef.current;
    if (!v) return;
    v.dispatch({
      effects: decoComp.current.reconfigure(
        EditorView.decorations.compute(['doc'], (state) =>
          buildLineDecorations(state, lineDecoRef.current ?? new Map()),
        ),
      ),
    });
  }, [decoSignature]);

  const messageSignature = lineMessages ? JSON.stringify([...lineMessages]) : '';
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: messageComp.current.reconfigure(lineMessageExtension(lineMessagesRef.current)),
    });
  }, [messageSignature]);

  return (
    <div className={cn('code-mirror-editor cm-host nodrag h-full min-h-0', className)} ref={host} />
  );
}
