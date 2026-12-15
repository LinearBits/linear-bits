import { lazy, Suspense } from 'react';
import { useExtensionViewerAccess } from '@/hooks/useExtensionViewerAccess';
import { ExtensionAccessProvider } from '@/lib/extensions/access';
import { ErrorBoundary } from '@/shell/ErrorBoundary';

const AppLauncherEntry = lazy(() =>
  import('@erp/shell/ErpShellEntry').then((m) => ({ default: m.AppLauncherEntry })),
);

/**
 * The app switcher: every app of the platform, one click from any of them.
 * The suite owns the button and its menu; this holds the button's place while
 * that chunk loads, and leaves the chrome standing if it cannot. `onOpen`
 * replaces in-place navigation where leaving needs a check first (the admin
 * console's unsaved-changes guard).
 */
export function AppLauncherSlot({ onOpen }: { onOpen?: ((href: string) => void) | undefined }) {
  const access = useExtensionViewerAccess();
  return (
    <ErrorBoundary label="app-launcher" fallback={null}>
      <ExtensionAccessProvider value={access}>
        <Suspense fallback={<span aria-hidden="true" className="app-header__icon-btn shrink-0" />}>
          <AppLauncherEntry onOpen={onOpen} />
        </Suspense>
      </ExtensionAccessProvider>
    </ErrorBoundary>
  );
}
