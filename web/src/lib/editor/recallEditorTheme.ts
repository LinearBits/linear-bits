import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { memoizePure } from '@/lib/utils/pureMemo';
import { cursorScrollMarginExtension } from './cursorScroll';
import {
  clampRecallFontSize,
  isRecallLineHeight,
  RECALL_LINE_HEIGHTS,
  type RecallLineHeight,
} from './recallEditorSettings';

export {
  clampRecallFontSize,
  cycleRecallLineHeight,
  recallLineHeightLabel,
  RECALL_FONT_DEFAULT,
  RECALL_FONT_MAX,
  RECALL_FONT_MIN,
  type RecallLineHeight,
} from './recallEditorSettings';

// EditorView.theme mints a new StyleModule per call and style-mod never unmounts
// one, so rebuilding per mount/font click grew the document stylesheet forever.
const memoizedRecallFontTheme = memoizePure<string, Extension>((key) => {
  const [sizeText, lineHeight] = key.split('|');
  return defineRecallFontTheme(
    Number(sizeText),
    RECALL_LINE_HEIGHTS[lineHeight as RecallLineHeight],
  );
});

/** Live font size + uniform line height for recall merge editors. */
export function buildRecallFontTheme(fontSize: number, lineHeight: RecallLineHeight): Extension {
  const safeLineHeight = isRecallLineHeight(lineHeight) ? lineHeight : 'normal';
  const size = clampRecallFontSize(fontSize);
  return memoizedRecallFontTheme(`${size}|${safeLineHeight}`);
}

function defineRecallFontTheme(size: number, lh: string): Extension {
  return [
    EditorView.theme({
      '&': {
        fontSize: `${size}px`,
        '--recall-line-height': lh,
        '--recall-line-step': `calc(${size}px * ${lh})`,
      },
      '.cm-scroller': { lineHeight: lh },
      '.cm-content': { lineHeight: lh },
      '.cm-line': {
        lineHeight: lh,
        minHeight: `calc(${size}px * ${lh})`,
        paddingTop: '0',
        paddingBottom: '0',
      },
      '.cm-gutters': { lineHeight: lh },
      '.cm-gutterElement': { lineHeight: lh },
    }),
    // 3 lines / 4 columns of air so long lines and tall files don't glue the caret to an edge.
    cursorScrollMarginExtension({ fontPx: size, lineHeight: Number(lh) }),
  ];
}
