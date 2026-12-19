/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const { decision, refresh } = vi.hoisted(() => ({ decision: vi.fn(), refresh: vi.fn() }));

vi.mock('@/lib/featureFlags', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/featureFlags')>();
  return { ...actual, featureFlagDecision: decision };
});
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: vi.fn(), canvasVariant: null }),
}));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ config: { featureFlags: {} }, settled: true, refresh }),
}));
vi.mock('@/lib/siteConfig', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/siteConfig')>();
  return { ...actual, isFeatureEnabled: () => false };
});

import { DOJO_HUB_TITLE } from '@/surfaces/learning/dojo/dojoHubCopy';
import { RouteGuard, type RouteEntry } from './routes';

const mounted = vi.fn();
const body = () => {
  mounted();
  return <div>route body</div>;
};

/** `experiments` is a `development`-lifecycle sandbox — internal tooling. */
const labEntry: RouteEntry = {
  Component: body,
  label: 'Experiment Project',
  requiredFlags: { keys: ['experiments'], feature: 'Experiments Lab' },
};

/** `dojo` is an `operator`-lifecycle product surface learners are promised. */
const productEntry: RouteEntry = {
  Component: body,
  label: DOJO_HUB_TITLE,
  requiredFlags: { keys: ['dojo'], feature: DOJO_HUB_TITLE },
};

describe('RouteGuard build availability', () => {
  it('404s a surface the build does not contain, instead of advertising it', () => {
    // The Experiments Lab is compiled into DEV builds only. Answering
    // "Experiments Lab is unavailable" told anyone who guessed the URL that an
    // internal lab exists and is merely switched off.
    decision.mockReturnValue({ state: 'unavailable', enabled: false });

    render(<RouteGuard entry={labEntry} />);

    expect(screen.queryByText(/Experiments Lab is unavailable/i)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
    expect(mounted).not.toHaveBeenCalled();
  });

  it('404s a development sandbox that is merely switched off', () => {
    // Same reasoning as the build case: an internal lab has no public promise,
    // so "paused for maintenance" would still advertise that it exists.
    decision.mockReturnValue({ state: 'disabled', enabled: false });

    render(<RouteGuard entry={labEntry} />);

    expect(screen.queryByText(/Experiments Lab is unavailable/i)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
    expect(mounted).not.toHaveBeenCalled();
  });

  it('still shows the maintenance notice for a product surface an operator switched off', () => {
    decision.mockReturnValue({ state: 'disabled', enabled: false, source: 'stored' });

    render(<RouteGuard entry={productEntry} />);

    expect(screen.getByText(new RegExp(`${DOJO_HUB_TITLE} is unavailable`, 'i'))).toBeTruthy();
    expect(screen.getByText(/paused for maintenance/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(mounted).not.toHaveBeenCalled();
  });

  it('explains config outage and offers retry when a fail-closed surface cannot verify access', async () => {
    refresh.mockReset().mockResolvedValue(undefined);
    decision.mockReturnValue({ state: 'disabled', enabled: false, source: 'failsafe' });

    render(<RouteGuard entry={productEntry} />);

    expect(screen.getByText(new RegExp(`${DOJO_HUB_TITLE} is unavailable`, 'i'))).toBeTruthy();
    expect(screen.getByText(/couldn't reach the server to verify access/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(mounted).not.toHaveBeenCalled();
  });
});
