import type { ProViewer } from '../hooks/useProViewer';

/** Why the Pro pages cannot say what this viewer holds, or null when they can. */
export function viewerNote(viewer: ProViewer): string | null {
  switch (viewer) {
    case 'session-expired':
      return 'Your session ended. Sign in again to use your plan.';
    case 'unconfirmed':
      return 'We could not read your plan. Reload the page to try again. Nothing was charged.';
    case 'withheld':
      return 'This account’s plan stays hidden while you view it as an admin.';
    default:
      return null;
  }
}
