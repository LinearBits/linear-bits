import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { subscribeSharedAppLocation } from '@/lib/navigation/useAppLocation';
import { reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { ensureThemeShellCssLoaded } from '@/styles/ensureThemeCss';
import {
  AnimationHub,
  type HubLocationAdapter,
  type HubToolbarHost,
} from '@linearbits/ext-animation-hub/AnimationHub';
import { AppHeaderPageBar, useAppHeader } from '@/shell/AppHeaderContext';

void ensureThemeShellCssLoaded();

const HUB_LOCATION: HubLocationAdapter = {
  subscribe: subscribeSharedAppLocation,
  getSearch: () => (typeof location === 'undefined' ? '' : location.search),
  replaceUrl: replaceAppUrl,
};

/** The Hub's toolbar rides in the app header's page bar rather than under it. */
const HUB_TOOLBAR_HOST: HubToolbarHost = (toolbar) => (
  <AppHeaderPageBar>{toolbar}</AppHeaderPageBar>
);

export function AnimationHubRoute() {
  useDocumentTitle('Animation Hub');
  useAppHeader({ title: 'Animation Hub' });
  return (
    <AnimationHub
      location={HUB_LOCATION}
      toolbarHost={HUB_TOOLBAR_HOST}
      onCrash={reportCrash}
      onStaleChunkError={reloadOnceForStaleChunk}
    />
  );
}
