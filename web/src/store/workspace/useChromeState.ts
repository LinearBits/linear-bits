import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BOTTOM_RAIL_H,
  SIDEBAR_RAIL_W,
  SIDEBAR_W,
  SIDEBAR_WIDE_W,
} from '@linearbits/design/sidebarMetrics';
import { isEmbedMode } from '@/lib/navigation/embedMode';
import type { LayoutDir, RightSidebarTab } from './workspace';

export interface ChromeStateOptions {
  requestFitCanvas: () => void;
  isMobile: boolean;
  initialDir: LayoutDir;
}

/** Sidebar / chrome layout state plus the chrome-dimension CSS-variable sync. */
export function useChromeState({ requestFitCanvas, isMobile, initialDir }: ChromeStateOptions) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [rightWide, setRightWide] = useState(false);
  const [present, setPresent] = useState(() => isEmbedMode());
  const [focusCanvas, setFocusCanvas] = useState(false);
  const [dir, setDir] = useState<LayoutDir>(initialDir);
  const [sidePanelTab, setSidePanelTab] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<RightSidebarTab>('analysis');

  const toggleFocusCanvas = useCallback(() => {
    setFocusCanvas((f) => {
      const next = !f;
      if (next) {
        setMenuOpen(false);
        setRightOpen(false);
      }
      requestFitCanvas();
      return next;
    });
  }, [requestFitCanvas]);

  // Sync chrome dimension CSS variables for viewport-fill layouts.
  useEffect(() => {
    const root = document.documentElement;
    if (present) {
      root.style.setProperty('--chrome-left', '0px');
      root.style.setProperty('--chrome-right', '0px');
      root.style.setProperty('--chrome-bottom', '0px');
      return;
    }
    root.style.setProperty('--chrome-left', '0px');
    let right = `${SIDEBAR_RAIL_W}px`;
    if (!isMobile && rightOpen && !focusCanvas) {
      right = `${rightWide ? SIDEBAR_WIDE_W : SIDEBAR_W}px`;
    }
    root.style.setProperty('--chrome-right', right);
    root.style.setProperty('--chrome-bottom', '0px');
    root.style.setProperty('--bottom-rail-h', `${BOTTOM_RAIL_H}px`);
  }, [present, rightOpen, rightWide, focusCanvas, isMobile]);

  // Stable context value — only re-notify chrome consumers when a chrome
  // slice actually changes (useState setters are stable).
  return useMemo(
    () => ({
      menuOpen,
      setMenuOpen,
      rightOpen,
      setRightOpen,
      rightWide,
      setRightWide,
      present,
      setPresent,
      focusCanvas,
      setFocusCanvas,
      toggleFocusCanvas,
      dir,
      setDir,
      sidePanelTab,
      setSidePanelTab,
      rightTab,
      setRightTab,
    }),
    [
      menuOpen,
      rightOpen,
      rightWide,
      present,
      focusCanvas,
      toggleFocusCanvas,
      dir,
      sidePanelTab,
      rightTab,
    ],
  );
}
