import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { subscribeSharedAppLocation } from '@/lib/navigation/useAppLocation';
import { reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { ensureThemeShellCssLoaded } from '@/styles/ensureThemeCss';
import { AnimationHub, type HubLocationAdapter } from '@linearbits/ext-animation-hub/AnimationHub';
import { useAppHeader } from '@/shell/AppHeaderContext';

void ensureThemeShellCssLoaded();

const HUB_LOCATION: HubLocationAdapter = {
  subscribe: subscribeSharedAppLocation,
  getSearch: () => (typeof location === 'undefined' ? '' : location.search),
  replaceUrl: replaceAppUrl,
};

export function AnimationHubRoute() {
  useDocumentTitle('Animation Hub');
  useAppHeader({ title: 'Animation Hub' });
  return (
    <AnimationHub
      location={HUB_LOCATION}
      onCrash={reportCrash}
      onStaleChunkError={reloadOnceForStaleChunk}
    />
  );
}
