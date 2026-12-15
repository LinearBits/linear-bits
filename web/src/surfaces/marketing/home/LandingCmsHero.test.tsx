/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pageState = vi.hoisted(() => ({
  slug: '',
  loading: false,
  data: null as { content?: { root?: unknown[] } } | null,
}));

vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ config: { homeHeroPageSlug: pageState.slug } }),
}));

vi.mock('@/surfaces/marketing/pages/usePublicPage', () => ({
  usePublicPage: () => ({
    loading: pageState.loading,
    data: pageState.data,
    error: false,
    retry: () => undefined,
  }),
}));

vi.mock('@linearbits/shared', () => ({
  PageRenderer: () => <p>CMS hero block</p>,
}));

import { LandingCmsHero } from './LandingCmsHero';

describe('LandingCmsHero', () => {
  beforeEach(() => {
    pageState.slug = '';
    pageState.loading = false;
    pageState.data = null;
  });

  it('renders nothing while the optional CMS page is loading', () => {
    pageState.slug = 'home-hero';
    pageState.loading = true;
    const { container } = render(<LandingCmsHero />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByText(/loading hero/i)).toBeNull();
  });

  it('renders nothing when no CMS slug is configured', () => {
    const { container } = render(<LandingCmsHero />);
    expect(container.firstChild).toBeNull();
  });
});
