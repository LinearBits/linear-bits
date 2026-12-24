// Editor setup and chrome.
export { copyCodeButton } from './copyCodeButton';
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
export { buildRecallFontTheme } from './recallEditorTheme';
export { languageExtension, loadLanguageExtension } from './languageExtension';
export { runAutocompleteExtensions } from './languageCompletions';

// Source formatting and read-only highlighting.
export { collapseSections, expandSections } from './codeFold';
export { formatBothKeymap, formatTwinViews, referencePaneReadOnly } from './codeFormat';
export { highlightSnippet } from './highlightSnippet';
export { isProgrammaticDraftSync, syncDraftToEditorView } from './syncDraftToEditorView';

// Recall twin-pane feedback (line status, hints, linked scrolling).
export {
  recallLineBaseExtensions,
  recallLineHighlight,
  recallStatusGutter,
  setRecallActiveLine,
  setRecallCursor,
  setRecallHint,
  setRecallLineData,
} from './recallLineStatus';
export type { RecallActiveState, RecallLineMark } from './recallLineStatus';
export { connectTwinScroll } from './twinScrollSync';
export type { TwinScrollSync } from './twinScrollSync';
