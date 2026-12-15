import { useEffect, useMemo } from 'react';
import { useWorkspaceNavigation, useWorkspaceNavigationActions } from '@/store/workspace';
import { resolveActiveHubPage } from '@/store/workspace/useAppNavigation';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { HubCanvasBodyProvider, type HubCanvasBodyProps } from './HubCanvasContext';
import { HubCanvasBody } from './HubCanvasBody';

/**
 * Focus stage of the learn shell: renders the active hub page full-bleed.
 * The canvas overview lives on its own route now — `M` opens the Atlas at /learn/map.
 */
export function LearningHubCanvas(props: HubCanvasBodyProps) {
  const { hubPage } = useWorkspaceNavigation();
  const { enterCourseMap } = useWorkspaceNavigationActions();

  const activePage = resolveActiveHubPage({
    hubPage,
    problemFocused: props.problemFocused,
    itemKind: props.item.kind,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // An overlay (menu, dialog) that already acted on this key owns it.
      if (e.defaultPrevented) return;
      if (e.target instanceof HTMLElement) {
        const tag = e.target.tagName;
        // SELECT too: typing "m" there is type-ahead ("Mid-level"), not a hotkey.
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          e.target.isContentEditable ||
          e.target.closest('[role="listbox"], [role="combobox"]')
        ) {
          return;
        }
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'm') {
        if (props.problemFocused) return;
        // Focus inside an open dialog: navigating would yank the route out
        // from under the overlay.
        if (document.activeElement?.closest('[role="dialog"]')) return;
        e.preventDefault();
        enterCourseMap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enterCourseMap, props.problemFocused]);

  const bodyValue = useMemo(
    () => ({
      plugin: props.plugin,
      item: props.item,
      inputId: props.inputId,
      setInputId: props.setInputId,
      customInput: props.customInput,
      setCustomInput: props.setCustomInput,
      frames: props.frames,
      player: props.player,
      frame: props.frame,
      pluginLoading: props.pluginLoading,
      runtimeError: props.runtimeError,
      problemFocused: props.problemFocused,
      backToBrowse: props.backToBrowse,
    }),
    [
      props.plugin,
      props.item,
      props.inputId,
      props.setInputId,
      props.customInput,
      props.setCustomInput,
      props.frames,
      props.player,
      props.frame,
      props.pluginLoading,
      props.runtimeError,
      props.problemFocused,
      props.backToBrowse,
    ],
  );

  // Remount only when the hub page kind changes (problem ↔ lesson ↔ gallery).
  // Item switches reuse the stage so a warm plugin/surface is not torn down;
  // ErrorBoundary still resets per item via resetKey.
  const stageKey = `${activePage}:${props.item.id}`;

  return (
    <HubCanvasBodyProvider value={bodyValue}>
      <div className="learning-hub-canvas relative h-full w-full min-h-0">
        <div key={activePage} className="learning-hub-stage absolute inset-0 min-h-0 overflow-clip">
          <ErrorBoundary resetKey={stageKey} label={`hub:${activePage}`}>
            <HubCanvasBody pageId={activePage} />
          </ErrorBoundary>
        </div>
      </div>
    </HubCanvasBodyProvider>
  );
}
