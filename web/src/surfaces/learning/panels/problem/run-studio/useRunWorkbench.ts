import { useCallback, useMemo, useState, type KeyboardEvent, type SetStateAction } from 'react';
import { detectShortcutPlatform } from '@linearbits/design/ui/ShortcutTooltip';
import { isImeComposing } from '@/lib/utils/keyboard';
import { createRunCursorStore } from './runCursorStore';
import { useRunSavedCases } from './useRunSavedCases';
import { useRunWorkspaceLayout } from './runWorkspaceLayout';

/** Layers that own their keys: typing in them must not reach the stage's shortcuts. */
const OWN_KEYS = '[data-code-shape-overlay="true"], [data-run-studio-sheet]';

/**
 * State of the Run stage as a workbench rather than as a problem attempt: how the
 * panes are arranged, the command palette, the caret, and the learner's own cases.
 */
export function useRunWorkbench({
  ioOpen,
  setIoOpen,
  guidedTyping,
  focusMode,
  ...savedCaseOptions
}: Parameters<typeof useRunSavedCases>[0] & {
  ioOpen: boolean;
  setIoOpen: (open: boolean) => void;
  guidedTyping: boolean;
  focusMode: boolean;
}) {
  const layoutApi = useRunWorkspaceLayout();
  const { patchLayout, problemOpen, setProblemOpen } = layoutApi;
  const savedCases = useRunSavedCases(savedCaseOptions);
  const [cursor] = useState(createRunCursorStore);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  /** The learner's own open or fold, remembered. A run opening the console is not. */
  const setConsoleOpen = useCallback(
    (update: SetStateAction<boolean>) => {
      const next = typeof update === 'function' ? update(ioOpen) : update;
      setIoOpen(next);
      patchLayout({ consoleOpen: next });
    },
    [ioOpen, patchLayout, setIoOpen],
  );

  const onKeyDownCapture = useCallback(
    (event: KeyboardEvent): boolean => {
      if (guidedTyping || event.defaultPrevented || isImeComposing(event)) return false;
      if (event.target instanceof Element && event.target.closest(OWN_KEYS)) return false;
      // Command on a Mac, Control elsewhere, never both: Ctrl+B is "back one
      // character" in a Mac text field.
      const mod =
        detectShortcutPlatform() === 'mac'
          ? event.metaKey && !event.ctrlKey
          : event.ctrlKey && !event.metaKey;
      const key = event.key.toLowerCase();
      let action: (() => void) | null = null;
      if (event.key === 'F1' || (mod && event.shiftKey && !event.altKey && key === 'p')) {
        action = openPalette;
      } else if (mod && !event.shiftKey && !event.altKey && !focusMode) {
        if (key === 'j') action = () => setConsoleOpen((open) => !open);
        else if (key === 'b') action = () => setProblemOpen(!problemOpen);
      }
      if (!action) return false;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) action();
      return true;
    },
    [focusMode, guidedTyping, openPalette, problemOpen, setConsoleOpen, setProblemOpen],
  );

  return useMemo(
    () => ({
      ...layoutApi,
      savedCases,
      cursor,
      paletteOpen,
      openPalette,
      closePalette,
      setConsoleOpen,
      onKeyDownCapture,
    }),
    [
      closePalette,
      cursor,
      layoutApi,
      onKeyDownCapture,
      openPalette,
      paletteOpen,
      savedCases,
      setConsoleOpen,
    ],
  );
}

export type RunWorkbench = ReturnType<typeof useRunWorkbench>;
