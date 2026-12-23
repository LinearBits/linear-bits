// Editor setup and chrome.
export { copyCodeButton } from './copyCodeButton';
export {
  CURSOR_SCROLL_COLS,
  CURSOR_SCROLL_LINES,
  cursorScrollMarginExtension,
  cursorScrollMargins,
} from './cursorScroll';
export type { CursorScrollOpts } from './cursorScroll';
export {
  closeBracketsExtensions,
  coreEditorExtensions,
  ignoreHeldRunChord,
  lineNumberExtensions,
  referencePaneExtensions,
  syncLazyVim,
  vimExtensions,
  wrapExtensions,
} from './editorSetup';
export { buildEditorTheme } from './editorTheme';
export {
  RECALL_FONT_DEFAULT,
  RECALL_FONT_MAX,
  RECALL_FONT_MIN,
  buildRecallFontTheme,
  clampRecallFontSize,
  cycleRecallLineHeight,
  recallLineHeightLabel,
} from './recallEditorTheme';
export type { RecallLineHeight } from './recallEditorTheme';
export { LANGUAGE_ALIASES, normalizeEditorLanguage } from './languageAliases';
export { languageExtension, loadLanguageExtension } from './languageExtension';
export {
  bracketAwareCompletionSource,
  dotMethodCompletionSource,
  emptyBracketCompletionSource,
  isAfterBracketOrComma,
  isInsideListCompletionNode,
  languageAutocompleteExtensions,
  runAutocompleteExtensions,
  shouldOfferEmptyBracketCompletions,
} from './languageCompletions';
export {
  alignSolutionSuggestion,
  nextMeaningfulToken,
  nextSolutionChunk,
  solutionAutocompleteExtensions,
  solutionGhostExtension,
} from './solutionAutocomplete';
export type { SolutionAlignment } from './solutionAutocomplete';

// Source formatting and read-only highlighting.
export {
  allSectionFoldRanges,
  collapseSections,
  expandSections,
  sectionFoldBindings,
  sectionFoldExtensions,
  sectionFoldRange,
} from './codeFold';
export type { SectionFoldRange } from './codeFold';
export {
  applySpacingOnly,
  braceFormat,
  formatCompleteSource,
  formatLineSpacing,
  styleLangFromId,
} from './styleFormat';
export type { StyleLang } from './styleFormat';
export {
  alignLineTexts,
  alignSelection,
  autoSelectAndIndent,
  codeFormatKeymap,
  editorIndentForLang,
  formatBothKeymap,
  formatDocument,
  formatEditorText,
  formatSelectedText,
  formatTwinViews,
  indentExtensionsForLang,
  referencePaneReadOnly,
  splitForAlign,
} from './codeFormat';
export type { AlignDelimiter } from './codeFormat';
export {
  funcLineTone,
  highlightSnippet,
  highlightSnippetShiki,
  pieceHasEntrySignature,
} from './highlightSnippet';
export {
  clampScrollTop,
  isProgrammaticDraftSync,
  syncDraftToEditorView,
} from './syncDraftToEditorView';

// Recall twin-pane feedback (line status, hints, linked scrolling).
export {
  recallActiveLineField,
  recallCursorField,
  recallLineBaseExtensions,
  recallLineHighlight,
  recallStatusGutter,
  setRecallActiveLine,
  setRecallCursor,
  setRecallHint,
  setRecallLineData,
} from './recallLineStatus';
export type {
  RecallActiveState,
  RecallCursor,
  RecallHint,
  RecallLineData,
  RecallLineMark,
} from './recallLineStatus';
export { connectTwinScroll } from './twinScrollSync';
export type { TwinScrollOptions, TwinScrollSync } from './twinScrollSync';
