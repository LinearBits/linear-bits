/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const { decision } = vi.hoisted(() => ({ decision: vi.fn() }));

vi.mock('@/lib/featureFlags', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/featureFlags')>();
  return { ...actual, featureFlagDecision: decision };
});
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: vi.fn(), canvasVariant: null }),
}));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ config: { featureFlags: {} }, settled: true }),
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
    decision.mockReturnValue({ state: 'disabled', enabled: false });

    render(<RouteGuard entry={productEntry} />);

    expect(screen.getByText(new RegExp(`${DOJO_HUB_TITLE} is unavailable`, 'i'))).toBeTruthy();
    expect(mounted).not.toHaveBeenCalled();
  });
});
