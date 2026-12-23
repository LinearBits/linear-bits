import { useEffect } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';
import {
  closeOverlay,
  openOverlay,
  readOverlayParam,
  updateOverlay,
} from '@/lib/navigation/overlayRoute';
import {
  getActiveScratchId,
  getScratch,
  useActiveScratchId,
  useMultiScratchScope,
  useScratchScopeReady,
} from '@/store/persistence/multiScratchStore';
import { useAuthOptional } from '@/shell/auth';
import { isScratchViewId } from '@/store/persistence/scratchViews';
import {
  closeQuickScratch,
  getQuickScratchState,
  openQuickScratch,
  subscribeQuickScratch,
} from '@/store/learn/quickScratchStore';

/** Address bar → drawer: boot with `?scratch=`, Back over the drawer, Forward onto it. */
function syncQuickScratchFromUrl(runtime: AppRuntime, scopeReady = true): void {
  const scratchId = readOverlayParam('scratch');
  const { open } = getQuickScratchState(runtime);
  if (scratchId) {
    const scratch = getScratch(scratchId);
    if (!scratch && !isScratchViewId(scratchId) && scratchId !== 'open' && !scopeReady) {
      return;
    }
    if (open && (!scratch || getActiveScratchId() === scratchId)) return;
    const title = scratch?.lesson?.lessonTitle ?? scratch?.problemTitle;
    // A library view (`view-bookmarks`, …) reopens like a pad, without a title.
    openQuickScratch(
      scratch
        ? { scratchId, ...(title ? { problemTitle: title } : {}) }
        : isScratchViewId(scratchId)
          ? { scratchId }
          : {},
      runtime,
    );
    return;
  }
  if (open) closeQuickScratch(runtime);
}

/** Drawer → address bar: `?scratch={the pad on screen}`; opening pushes, switching pads replaces. */
function syncUrlFromQuickScratch(runtime: AppRuntime): void {
  const { open, scratchId } = getQuickScratchState(runtime);
  const inUrl = readOverlayParam('scratch');
  if (!open) {
    if (inUrl) closeOverlay('scratch');
    return;
  }
  const shown = getActiveScratchId() || scratchId || 'open';
  if (inUrl === null) openOverlay('scratch', shown);
  else if (inUrl !== shown) updateOverlay({ scratch: shown });
}

/** Keeps the Quick Scratch drawer in the URL so a refresh reopens it on the same pad. */
export function useQuickScratchUrlSync(): void {
  const runtime = useAppRuntime();
  const activeScratchId = useActiveScratchId();
  const scope = useMultiScratchScope();
  const scopeReady = useScratchScopeReady();
  const authLoading = useAuthOptional()?.loading ?? false;
  const ready = scopeReady || !authLoading;

  useEffect(() => {
    if (typeof window === 'undefined' || !ready) return;
    const onUrl = () => syncQuickScratchFromUrl(runtime, scopeReady);
    const onDrawer = () => syncUrlFromQuickScratch(runtime);
    window.addEventListener('popstate', onUrl);
    const unsubscribeUrl = subscribeAppUrl(onUrl);
    const unsubscribeDrawer = subscribeQuickScratch(runtime, onDrawer);
    onUrl();
    return () => {
      window.removeEventListener('popstate', onUrl);
      unsubscribeUrl();
      unsubscribeDrawer();
    };
  }, [ready, runtime, scope, scopeReady]);

  useEffect(() => {
    if (ready && getQuickScratchState(runtime).open) syncUrlFromQuickScratch(runtime);
  }, [activeScratchId, ready, runtime]);
}
