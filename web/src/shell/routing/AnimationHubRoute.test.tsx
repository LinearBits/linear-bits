/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { subscribeSharedAppLocation } from '@/lib/navigation/useAppLocation';
import { reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { AnimationHubRoute } from './AnimationHubRoute';

interface HubProps {
  location: {
    subscribe: unknown;
    getSearch: () => string;
    replaceUrl: unknown;
  };
  onCrash: unknown;
  onStaleChunkError: unknown;
}

// A plain counter, not a spy: the route asks for the theme shell at import
// time, before any per-test mock reset would run.
const hub = vi.hoisted(() => ({
  props: null as HubProps | null,
  themeShellLoads: 0,
}));

vi.mock('@linearbits/ext-animation-hub/AnimationHub', () => ({
  AnimationHub: (props: HubProps) => {
    hub.props = props;
    return <main aria-label="Animation Hub" />;
  },
}));

vi.mock('@/styles/ensureThemeCss', () => ({
  ensureThemeShellCssLoaded: async () => {
    hub.themeShellLoads += 1;
  },
}));

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

describe('AnimationHubRoute', () => {
  it('hands the hub the host location, crash, and stale-chunk adapters', () => {
    window.history.replaceState(null, '', '/learn/animation-hub?panel=timeline');

    render(<AnimationHubRoute />);

    expect(screen.getByRole('main', { name: 'Animation Hub' })).toBeTruthy();
    // The extracted hub no longer loads the host theme shell; the route does.
    expect(hub.themeShellLoads).toBe(1);
    expect(hub.props?.location.getSearch()).toBe('?panel=timeline');
    expect(hub.props?.location.subscribe).toBe(subscribeSharedAppLocation);
    expect(hub.props?.location.replaceUrl).toBe(replaceAppUrl);
    expect(hub.props?.onCrash).toBe(reportCrash);
    expect(hub.props?.onStaleChunkError).toBe(reloadOnceForStaleChunk);
  });
});
