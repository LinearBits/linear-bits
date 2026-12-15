import { pagePath } from '@/lib/navigation/appRoute';

/** Absolute-path URL of the standalone interview canvas. */
function interviewCanvasPath(): string {
  return pagePath('interview');
}

/**
 * Open the interview canvas in its own browser tab. The console is a live
 * session surface — opening it beside the learning workspace keeps an
 * in-progress study session intact instead of navigating away from it.
 * Falls back to same-tab navigation when the popup is blocked.
 */
export function openInterviewCanvasTab(): void {
  if (typeof window === 'undefined') return;
  // `noopener` in the features makes window.open return null even when the tab
  // opens, which read as a blocked popup and navigated this tab away too.
  const opened = window.open(interviewCanvasPath(), '_blank');
  if (!opened) {
    window.location.assign(interviewCanvasPath());
    return;
  }
  opened.opener = null;
}
