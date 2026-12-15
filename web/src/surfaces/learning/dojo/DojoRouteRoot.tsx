import { DojoShellProvider } from '@/store/dojo/dojoShell';
import { DojoHubPage } from './DojoHubPage';

/**
 * Entry point for the `/learn/dojo` route. Scopes the Dojo theme/accent/sound
 * shell state (`DojoShellProvider`) to this subtree only — separate from the
 * app-wide `useWorkspace` in `@/store/workspace`.
 */
export function DojoRouteRoot() {
  return (
    <DojoShellProvider>
      <DojoHubPage />
    </DojoShellProvider>
  );
}
