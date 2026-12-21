import { memoizedImport } from '@/shell/memoizedImport';

/** The sign-in panel and the account menu share one chunk; hover and focus warm it. */
export const loadAuthPopover = memoizedImport(() => import('./AuthPopover'));

export function warmAuthPopover(): void {
  void loadAuthPopover();
}
