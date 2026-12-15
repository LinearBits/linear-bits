/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: vi.fn() }),
}));

import { NotFoundPanel } from './NotFoundPanel';

function metaContent(selector: string): string | null {
  return document.head.querySelector(selector)?.getAttribute('content') ?? null;
}

describe('NotFoundPanel', () => {
  it('keeps soft 404s out of the index and drops inherited page URLs', () => {
    const canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    canonical.setAttribute('href', 'https://example.test/');
    document.head.appendChild(canonical);
    const openGraphUrl = document.createElement('meta');
    openGraphUrl.setAttribute('property', 'og:url');
    openGraphUrl.setAttribute('content', 'https://example.test/');
    document.head.appendChild(openGraphUrl);

    render(<NotFoundPanel />);

    expect(metaContent('meta[name="robots"]')).toBe('noindex,nofollow');
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.head.querySelector('meta[property="og:url"]')).toBeNull();
  });

  it('shows recovery actions including Search', () => {
    const { getByRole } = render(<NotFoundPanel />);
    expect(getByRole('button', { name: 'Back to home' })).toBeTruthy();
    expect(getByRole('button', { name: /Search/i })).toBeTruthy();
  });
});
