import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { EditorView } from '@codemirror/view';
import { clampRecallFontSize } from '@/lib/editor/recallEditorSettings';
import type { EditorPrefs } from '@/store/user-prefs';
import { useToast, type ToastApi } from '@/shell/ToastProvider';

export type RecallShortcutAction =
  | 'toggle-blind'
  | 'toggle-vim'
  | 'clear-draft'
  | 'font-increase'
  | 'font-decrease';

/** Label of the clear-draft chord, for menus and hints. */
export const CLEAR_DRAFT_CHORD_LABEL = '⌘⌥⌫';

/**
 * Clear the recall draft with a one-step restore. The empty row syncs to every
 * device, so the toast's Undo is the way back once the editor's history is gone.
 *
 * `currentPersistDraft` reads the host's live `persistDraft`. A host that stays
 * mounted across a problem or method switch keeps the same editor view, so the
 * view alone cannot tell the cleared attempt from the next one; `persistDraft`
 * is rebuilt per draft key, so Undo only restores while it is still the one
 * that cleared.
 */
export function clearRecallDraft(
  view: EditorView | null | undefined,
  persistDraft: (v: string) => void,
  pushToast?: ToastApi['push'],
  currentPersistDraft?: () => ((v: string) => void) | undefined,
): void {
  const previous = view?.state.doc.toString() ?? '';
  persistDraft('');
  if (!view || !previous || !pushToast) return;
  pushToast('Draft cleared.', 'info', {
    label: 'Undo',
    onClick: () => {
      // Only back into the same, still-empty editor: never over new typing or
      // into another item's attempt.
      if (currentPersistDraft && currentPersistDraft() !== persistDraft) return;
      if (view.dom.isConnected && view.state.doc.length === 0) persistDraft(previous);
    },
  });
}

/**
 * Pure resolver for recall window-level shortcuts. Matches on `e.code` (physical key,
 * layout- and modifier-independent) rather than `e.key`, because the shifted character
 * for R/=/- is 'R'/'+'/'_' — the previous `e.key` checks silently never fired.
 *
 *   ⌘/Ctrl + \              toggle blind mode
 *   ⌘/Ctrl + Alt + V        toggle Vim keybindings
 *   ⌘/Ctrl + Alt + ⌫        clear the draft editor (⌘⇧R is the browser's hard reload)
 *   ⌘/Ctrl + Shift + = (+)  increase font size
 *   ⌘/Ctrl + Shift + -      decrease font size
 */
export function resolveRecallShortcut(e: KeyboardEvent): RecallShortcutAction | null {
  if (!(e.metaKey || e.ctrlKey)) return null;
  if (e.code === 'Backslash' || e.key === '\\') return 'toggle-blind';
  if (e.altKey && e.code === 'KeyV') return 'toggle-vim';
  if (e.altKey && e.code === 'Backspace') return 'clear-draft';
  if (e.shiftKey && e.code === 'Equal') return 'font-increase';
  if (e.shiftKey && e.code === 'Minus') return 'font-decrease';
  return null;
}

/**
 * Recall-phase keyboard shortcuts (window-level; editor shortcuts live in CodeMirror).
 * See {@link resolveRecallShortcut} for the chords.
 *
 * CodeMirror (draft pane) also binds: ⌘⇧F format both panes, ⌘⇧I auto-select+indent,
 * ⌘⌥A align on =, ⌘⌥[ / ⌘⌥] collapse/expand sections, Ctrl⇧[ fold line at cursor.
 */
export function useCodeStudioRecallShortcuts({
  vim,
  persistDraft,
  setBlind,
  fontSize,
  setEditorPrefs,
  draftViewRef,
}: {
  vim: boolean;
  persistDraft: (v: string) => void;
  setBlind: Dispatch<SetStateAction<boolean>>;
  fontSize: EditorPrefs['fontSize'];
  setEditorPrefs: (patch: Partial<EditorPrefs>) => void;
  /** The draft editor this provider's shortcuts belong to. Nothing is handled
   *  while it is unbound — see the gate below. That gate, not the phase, decides:
   *  a RecallPane binds it while the provider still sits on Structure. */
  draftViewRef?: MutableRefObject<EditorView | null>;
}) {
  const { push: pushToast } = useToast();
  const persistDraftRef = useRef(persistDraft);
  persistDraftRef.current = persistDraft;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const action = resolveRecallShortcut(e);
      if (!action) return;

      // Providers also wrap whole problem canvases and run/build panels that
      // bind no draft editor. Handling the chord there cleared the learner's
      // recall draft from anywhere on a problem page, and the cleared row
      // synced to every device.
      const view = draftViewRef?.current;
      const el = view?.dom;
      if (!el) return;
      const active = document.activeElement;
      const inEditor = !!active && el.contains(active);
      // Clearing and zoom chords act only from inside the draft editor: one is
      // destructive and both shadow browser shortcuts. The mode toggles keep
      // working with nothing focused, but never from another field.
      if (action === 'clear-draft' || action === 'font-increase' || action === 'font-decrease') {
        if (!inEditor) return;
      } else if (active && active !== document.body && !inEditor) {
        return;
      }

      e.preventDefault();
      switch (action) {
        case 'toggle-blind':
          setBlind((b) => !b);
          break;
        case 'toggle-vim':
          setEditorPrefs({ vim: !vim });
          break;
        case 'clear-draft':
          clearRecallDraft(view, persistDraft, pushToast, () => persistDraftRef.current);
          break;
        case 'font-increase':
          setEditorPrefs({ fontSize: clampRecallFontSize(fontSize + 1) });
          break;
        case 'font-decrease':
          setEditorPrefs({ fontSize: clampRecallFontSize(fontSize - 1) });
          break;
      }
    };
    // Capture phase, so the chord is settled before any bubbling window handler;
    // the editor gate above is what keeps it from reaching unrelated surfaces.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [vim, persistDraft, setBlind, fontSize, setEditorPrefs, draftViewRef, pushToast]);
}
