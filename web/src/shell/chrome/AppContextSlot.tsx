import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { useExtensionViewerAccess } from '@/hooks/useExtensionViewerAccess';
import { ExtensionAccessProvider } from '@/lib/extensions/access';
import { ErrorBoundary } from '@/shell/ErrorBoundary';

interface AppContextIdentityProps {
  fallbackLabel?: string | null | undefined;
  pageTitle?: string | null | undefined;
  sectionsInline?: boolean | undefined;
}

interface AppContextEntries {
  AppContextIdentityEntry?: ComponentType<AppContextIdentityProps>;
  AppContextSectionsEntry?: ComponentType;
}

async function loadAppContextEntries(): Promise<AppContextEntries> {
  const entry = await import('@erp/shell/ErpShellEntry');
  return entry as typeof entry & AppContextEntries;
}

function locationLabel(label: string | null | undefined): ReactNode {
  return label ? (
    <span className="app-header__location" title={label}>
      {label}
    </span>
  ) : null;
}

const AppContextIdentityEntry = lazy(async () => ({
  default:
    (await loadAppContextEntries()).AppContextIdentityEntry ??
    (({ fallbackLabel }: AppContextIdentityProps) => locationLabel(fallbackLabel)),
}));
const AppContextSectionsEntry = lazy(async () => ({
  default: (await loadAppContextEntries()).AppContextSectionsEntry ?? (() => null),
}));

/**
 * The app the viewer is in, read from the one platform registry the sidebar
 * and launcher use: name, hue and a menu of its sections. While the suite
 * loads, or where it cannot, the header keeps the plain page label.
 */
export function AppContextIdentitySlot({
  fallbackLabel,
  pageTitle,
  sectionsInline,
}: AppContextIdentityProps) {
  const access = useExtensionViewerAccess();
  const fallback = locationLabel(fallbackLabel);
  return (
    <ErrorBoundary label="app-context" fallback={fallback}>
      <ExtensionAccessProvider value={access}>
        <Suspense fallback={fallback}>
          <AppContextIdentityEntry
            fallbackLabel={fallbackLabel}
            pageTitle={pageTitle}
            sectionsInline={sectionsInline}
          />
        </Suspense>
      </ExtensionAccessProvider>
    </ErrorBoundary>
  );
}

/** The current app's sections as tabs in the header's centre. */
export function AppContextSectionsSlot() {
  const access = useExtensionViewerAccess();
  return (
    <ErrorBoundary label="app-context-sections" fallback={null}>
      <ExtensionAccessProvider value={access}>
        <Suspense fallback={null}>
          <AppContextSectionsEntry />
        </Suspense>
      </ExtensionAccessProvider>
    </ErrorBoundary>
  );
}
