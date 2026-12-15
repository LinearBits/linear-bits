import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import {
  enterFullscreen,
  exitFullscreen,
  fullscreenAvailable,
  fullscreenElement,
} from '@linearbits/shared/browser/fullscreen';

export function useMemoryRoomPresentation(panelRef: RefObject<HTMLElement | null>, open: boolean) {
  const [expanded, setExpanded] = useState(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [fullscreenMessage, setFullscreenMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) return;
    setExpanded(false);
    setNativeFullscreen(false);
    setFullscreenMessage(null);
  }, [open]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onChange = () => {
      const panel = panelRef.current;
      setNativeFullscreen(Boolean(panel && fullscreenElement() === panel));
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, [panelRef]);

  const exitNativeFullscreen = useCallback(() => {
    const exit = fullscreenElement() ? exitFullscreen() : null;
    if (!exit) return Promise.resolve();
    return exit.catch(() => {
      setFullscreenMessage("Couldn't exit computer fullscreen.");
    });
  }, []);

  const enterNativeFullscreen = useCallback(() => {
    const panel = panelRef.current;
    setExpanded(true);
    setFullscreenMessage(null);
    // fullscreenAvailable() covers both refusals with one answer: an engine
    // without the API, and an embedded document whose policy forbids it — the
    // second of which reports a console violation if asked anyway.
    const request = panel && fullscreenAvailable(panel) ? enterFullscreen(panel) : null;
    if (!request) {
      setFullscreenMessage("Computer fullscreen isn't available here.");
      return;
    }
    void request.catch(() => {
      setFullscreenMessage("Couldn't enter computer fullscreen.");
    });
  }, [panelRef]);

  const toggleNativeFullscreen = useCallback(() => {
    if (nativeFullscreen) void exitNativeFullscreen();
    else enterNativeFullscreen();
  }, [enterNativeFullscreen, exitNativeFullscreen, nativeFullscreen]);

  // One object per state change: the shell's collapse/close/escape callbacks
  // hang off it, and a fresh object per render made them fresh too.
  return useMemo(
    () => ({
      expanded,
      nativeFullscreen,
      showExpandedContent: expanded || nativeFullscreen,
      fullscreenMessage,
      setExpanded,
      toggleNativeFullscreen,
      exitNativeFullscreen,
    }),
    [exitNativeFullscreen, expanded, fullscreenMessage, nativeFullscreen, toggleNativeFullscreen],
  );
}
