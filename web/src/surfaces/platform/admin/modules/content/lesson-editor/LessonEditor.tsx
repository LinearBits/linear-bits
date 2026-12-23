import { useEffect, useRef, type MutableRefObject } from 'react';
import EditorJS from '@editorjs/editorjs';
import type { API, OutputData } from '@editorjs/editorjs';
import Undo from 'editorjs-undo';
import DragDrop from 'editorjs-drag-drop';
import {
  editorDataToLessonBodyString,
  lessonBodyStringToEditorData,
  type EditorData,
} from './lessonAdapter';
import { buildLessonTools, type ProblemOption } from './tools';
import './lessonEditor.css';

type LessonEditorProps = {
  /** Current `lesson_body` JSON string (the same value the raw textarea edits). */
  value: string;
  /** Called with the re-serialized `{ blocks: [...] }` JSON on every edit. */
  onChange: (jsonString: string) => void;
  /** Catalog items offered in the problem-link picker. */
  problems: ProblemOption[];
  onSaveBlockedChange?: (blocked: boolean) => void;
};

function mountLessonEditor({
  container,
  initialData,
  onChangeRef,
  problemsRef,
  onSaveBlockedChangeRef,
}: {
  container: HTMLDivElement;
  initialData: EditorData;
  onChangeRef: MutableRefObject<(jsonString: string) => void>;
  problemsRef: MutableRefObject<ProblemOption[]>;
  onSaveBlockedChangeRef: MutableRefObject<((blocked: boolean) => void) | undefined>;
}) {
  // Give each instance its own holder child so StrictMode's mount/unmount/mount
  // (and its pending async destroy) can never wipe the live editor's DOM.
  const holder = document.createElement('div');
  container.appendChild(holder);

  let cancelled = false;
  let saveSeq = 0;
  let saving = 0;
  const blockedTools = new Set<object>();
  const notifyBlocked = () => {
    if (!cancelled) onSaveBlockedChangeRef.current?.(blockedTools.size > 0 || saving > 0);
  };
  const saveFromEditor = () => {
    const seq = ++saveSeq;
    saving++;
    notifyBlocked();
    void (async () => {
      try {
        const out = (await editor.saver.save()) as unknown as EditorData;
        if (cancelled || seq !== saveSeq) return;
        onChangeRef.current(editorDataToLessonBodyString(out));
      } catch {
        // The tool shows validation and upload errors beside its field.
      } finally {
        saving--;
        notifyBlocked();
      }
    })();
  };
  const editor = new EditorJS({
    holder,
    autofocus: false,
    minHeight: 160,
    placeholder: 'Write the lesson — click + or press Tab to add blocks',
    data: { blocks: initialData.blocks } as OutputData,
    tools: buildLessonTools(problemsRef.current, (tool, blocked) => {
      if (cancelled) return;
      if (blocked) blockedTools.add(tool);
      else blockedTools.delete(tool);
      if (!blocked && blockedTools.size === 0) saveFromEditor();
      else notifyBlocked();
    }),
    onReady: () => {
      if (cancelled) return;
      new Undo({ editor });
      new DragDrop(editor);
    },
    onChange: (_api: API) => {
      if (cancelled) return;
      saveFromEditor();
    },
  });

  return () => {
    cancelled = true;
    onSaveBlockedChangeRef.current?.(false);
    Promise.resolve(editor.isReady)
      .then(() => {
        if (typeof editor.destroy === 'function') editor.destroy();
      })
      .catch(() => {})
      .finally(() => holder.remove());
  };
}

/**
 * Editor.js wrapped as a controlled-output React block editor. It seeds once from
 * `value`, then reports LessonBlock JSON out on change. The parent remounts it (via a
 * `key`) when the selected item changes, so we never fight Editor.js over re-init.
 *
 * Companion plugins: Undo (⌘Z / ⌘Y) and DragDrop (reorder via the block handle).
 */
export function LessonEditor({
  value,
  onChange,
  problems,
  onSaveBlockedChange,
}: LessonEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const problemsRef = useRef(problems);
  problemsRef.current = problems;
  const onSaveBlockedChangeRef = useRef(onSaveBlockedChange);
  onSaveBlockedChangeRef.current = onSaveBlockedChange;

  // Parse the seed exactly once for this mount; later edits flow outward, not in.
  const initialDataRef = useRef<EditorData | null>(null);
  if (initialDataRef.current === null) initialDataRef.current = lessonBodyStringToEditorData(value);

  useEffect(() => {
    const container = containerRef.current;
    const initialData = initialDataRef.current;
    if (!container || !initialData) return;
    return mountLessonEditor({
      container,
      initialData,
      onChangeRef,
      problemsRef,
      onSaveBlockedChangeRef,
    });
  }, []);

  return (
    <div className="lesson-editor">
      <div ref={containerRef} className="lesson-editor__holder" />
    </div>
  );
}
