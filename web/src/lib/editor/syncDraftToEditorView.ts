import { Annotation, EditorSelection, Transaction } from '@codemirror/state';
import type { EditorView, ViewUpdate } from '@codemirror/view';

/** Marks a doc replace that mirrors the `draft` prop into the editor (not learner input). */
const draftSyncAnnotation = Annotation.define<true>();

/**
 * True when every transaction in the update is a programmatic draft sync. Update listeners
 * must not feed these back through draft handlers: a restored or cross-tab draft is already
 * state, and re-gating it (e.g. strict recall) could reject and wipe it.
 */
export function isProgrammaticDraftSync(update: ViewUpdate): boolean {
  return (
    update.transactions.length > 0 &&
    update.transactions.every((tr) => tr.annotation(draftSyncAnnotation) === true)
  );
}

const scrollRestoreMeasureKeys = new WeakMap<EditorView, object>();

function scrollRestoreMeasureKey(view: EditorView): object {
  const existing = scrollRestoreMeasureKeys.get(view);
  if (existing) return existing;
  const key = {};
  scrollRestoreMeasureKeys.set(view, key);
  return key;
}

/** Clamp editor selection to valid range after a document replace. */
function clampSelectionAfterReplace(
  anchor: number,
  head: number,
  docLen: number,
): { anchor: number; head: number } {
  const clamp = (pos: number) => Math.max(0, Math.min(pos, docLen));
  return { anchor: clamp(anchor), head: clamp(head) };
}

/** Clamp scroll position after the document shrinks. */
export function clampScrollTop(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
): number {
  const maxScroll = Math.max(0, scrollHeight - clientHeight);
  return Math.max(0, Math.min(scrollTop, maxScroll));
}

/** Replace draft pane content from props while preserving cursor + scroll when possible. */
export function syncDraftToEditorView(view: EditorView, draft: string): boolean {
  const editorDraft = view.state.doc.toString();
  if (draft === editorDraft) return false;

  const scrollEl = view.scrollDOM;
  const scrollTop = scrollEl.scrollTop;
  const { anchor, head } = view.state.selection.main;
  const clamped = clampSelectionAfterReplace(anchor, head, draft.length);

  view.dispatch({
    changes: { from: 0, to: editorDraft.length, insert: draft },
    selection: EditorSelection.single(clamped.anchor, clamped.head),
    annotations: [draftSyncAnnotation.of(true), Transaction.addToHistory.of(false)],
  });

  view.requestMeasure({
    key: scrollRestoreMeasureKey(view),
    read: () => clampScrollTop(scrollTop, scrollEl.scrollHeight, scrollEl.clientHeight),
    write: (nextScrollTop) => {
      scrollEl.scrollTop = nextScrollTop;
    },
  });
  return true;
}
