import { lazy, Suspense, useEffect, useRef, type FocusEvent } from 'react';
import type { BlockEditorHandle } from '@linearbits/block-editor';
import { CodeLanguageDetectorProvider } from '@/hooks/useCodeLanguageDetector';
import { flushPendingMultiScratchPersistence } from '@/store/persistence/multiScratchStore';
import { flushNotesPersistence } from '@/store/persistence/notes';

// The block editor (and its block plugins) loads with the first note on screen,
// not with the scratch chunk.
const BlockNotesEditor = lazy(() =>
  Promise.all([
    import('@linearbits/block-editor'),
    import('@/surfaces/learning/article-studio/articleBlockPlugins'),
  ]).then(([module, plugins]) => {
    plugins.registerArticleBlocks();
    return { default: module.BlockNotesEditor };
  }),
);

/**
 * One scratch note body: the block editor, sized to fill its pane. Whitespace,
 * checklists, and code blocks are the editor's own, not a markdown dialect.
 * `onFocusLeave` fires once focus leaves the whole document — not when it moves
 * between blocks — so a parent can reconcile a pull it skipped while typing.
 */
export function ScratchBlockNote({
  value,
  onChange,
  onFocusLeave,
  label,
  readOnly = false,
}: {
  value: string;
  /** Return `false` to refuse the edit (a note at its size cap); the editor shows the saved note again. */
  onChange: (json: string) => boolean | void;
  onFocusLeave?: () => void;
  label: string;
  readOnly?: boolean;
}) {
  const editorRef = useRef<BlockEditorHandle>(null);
  useEffect(() => {
    const flushNote = () => {
      editorRef.current?.flush();
      flushPendingMultiScratchPersistence();
      flushNotesPersistence();
    };
    window.addEventListener('beforeunload', flushNote, true);
    window.addEventListener('pagehide', flushNote, true);
    return () => {
      window.removeEventListener('beforeunload', flushNote, true);
      window.removeEventListener('pagehide', flushNote, true);
    };
  }, []);

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    onFocusLeave?.();
  };
  return (
    <div
      className="scratch-block-note ws-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2"
      role="group"
      aria-label={label}
      data-scratch-note-editor="true"
      onBlur={onBlur}
    >
      <Suspense
        fallback={
          <p role="status" className="p-2 text-xs text-ink3">
            Opening the note editor…
          </p>
        }
      >
        {/* Code blocks offer a language switch when a pasted snippet reads as another one. */}
        <CodeLanguageDetectorProvider>
          <BlockNotesEditor
            ref={editorRef}
            value={value}
            onChange={(json) => onChange(json)}
            readOnly={readOnly}
            flushOnBlur
          />
        </CodeLanguageDetectorProvider>
      </Suspense>
    </div>
  );
}

/** Whether focus is inside a mounted scratch note editor (a pull must not land there). */
export function noteEditorHasFocus(root: HTMLElement | null): boolean {
  if (!root || typeof document === 'undefined') return false;
  const active = document.activeElement;
  return active instanceof Node && root.contains(active);
}

export function utf8Bytes(value: string): number {
  return new TextEncoder().encode(value).length;
}
