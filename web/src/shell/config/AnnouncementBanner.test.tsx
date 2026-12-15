/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { STORAGE_KEYS } from '@/store/storageKeys';
import type { SiteAnnouncement } from '@/lib/siteConfig';

const state = vi.hoisted(() => ({
  announcement: {
    enabled: true,
    id: 'launch-1',
    message: 'The new Run stage is live.',
    href: '',
    tone: 'info',
    dismissible: true,
  } as Required<SiteAnnouncement>,
  route: 'learn' as string,
  navigateToAppUrl: vi.fn(),
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useSiteAnnouncement: () => state.announcement,
}));
vi.mock('@/store/workspace/useWorkspace', () => ({
  useOptionalWorkspaceNavigation: () => ({
    route: state.route,
    navigateToAppUrl: state.navigateToAppUrl,
  }),
}));

import { AnnouncementBanner } from './AnnouncementBanner';

describe('AnnouncementBanner', () => {
  beforeEach(() => {
    localStorage.clear();
    state.route = 'learn';
    state.navigateToAppUrl.mockClear();
    state.announcement = {
      enabled: true,
      id: 'launch-1',
      message: 'The new Run stage is live.',
      href: '',
      tone: 'info',
      dismissible: true,
    };
  });

  afterEach(cleanup);

  it('shows an enabled announcement in its tone', () => {
    render(<AnnouncementBanner />);
    const bar = screen.getByRole('status');
    expect(bar.textContent).toContain('The new Run stage is live.');
    expect(bar.getAttribute('data-tone')).toBe('info');
    expect(bar.className).toContain('bg-accentbg');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('renders nothing while disabled or empty', () => {
    state.announcement = { ...state.announcement, enabled: false };
    const { container, rerender } = render(<AnnouncementBanner />);
    expect(container.innerHTML).toBe('');
    state.announcement = { ...state.announcement, enabled: true, message: '   ' };
    rerender(<AnnouncementBanner />);
    expect(container.innerHTML).toBe('');
  });

  it('dismisses and remembers the id on this device', () => {
    const { container, unmount } = render(<AnnouncementBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss announcement' }));
    expect(container.innerHTML).toBe('');
    expect(localStorage.getItem(STORAGE_KEYS.ANNOUNCEMENT_DISMISSED)).toBe('launch-1');
    unmount();

    // A fresh mount reads the dismissal back.
    const again = render(<AnnouncementBanner />);
    expect(again.container.innerHTML).toBe('');
    again.unmount();

    // A new announcement carries a new id and is seen.
    state.announcement = { ...state.announcement, id: 'launch-2', message: 'Another one.' };
    render(<AnnouncementBanner />);
    expect(screen.getByRole('status').textContent).toContain('Another one.');
  });

  it('cannot be dismissed when the operator says so', () => {
    localStorage.setItem(STORAGE_KEYS.ANNOUNCEMENT_DISMISSED, 'launch-1');
    state.announcement = { ...state.announcement, dismissible: false, tone: 'warning' };
    render(<AnnouncementBanner />);
    const bar = screen.getByRole('status');
    expect(bar.className).toContain('bg-warnbg');
    expect(screen.queryByRole('button', { name: 'Dismiss announcement' })).toBeNull();
  });

  it('links out when the announcement carries a destination', () => {
    state.announcement = {
      ...state.announcement,
      tone: 'success',
      href: 'https://example.com/changelog',
    };
    render(<AnnouncementBanner />);
    const link = screen.getByRole('link', { name: 'Learn more' });
    expect(link.getAttribute('href')).toBe('https://example.com/changelog');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noreferrer');
    expect(screen.getByRole('status').className).toContain('bg-goodbg');

    state.announcement = { ...state.announcement, href: '/pricing' };
    cleanup();
    render(<AnnouncementBanner />);
    expect(screen.getByRole('link', { name: 'Learn more' }).getAttribute('target')).toBeNull();
  });

  it('opens an in-app link without reloading the app', () => {
    state.announcement = { ...state.announcement, href: `${window.location.origin}/pricing?x=1` };
    render(<AnnouncementBanner />);
    const link = screen.getByRole('link', { name: 'Learn more' });
    fireEvent.click(link, { metaKey: true });
    expect(state.navigateToAppUrl).not.toHaveBeenCalled();
    expect(fireEvent.click(link)).toBe(false);
    expect(state.navigateToAppUrl).toHaveBeenCalledWith('/pricing?x=1');
  });

  it('lets the browser load a same-origin file or server path', () => {
    for (const href of ['/capture-extension.html', '/articles/feed.xml', '/downloads/book']) {
      state.announcement = { ...state.announcement, href };
      cleanup();
      render(<AnnouncementBanner />);
      expect(fireEvent.click(screen.getByRole('link', { name: 'Learn more' }))).toBe(true);
    }
    expect(state.navigateToAppUrl).not.toHaveBeenCalled();
  });

  it('judges the destination by origin, not by string prefix', () => {
    const external = (href: string) => {
      state.announcement = { ...state.announcement, href };
      cleanup();
      render(<AnnouncementBanner />);
      const link = screen.getByRole('link', { name: 'Learn more' });
      expect(link.getAttribute('href')).toBe(href);
      return link.getAttribute('target') === '_blank' && link.getAttribute('rel') === 'noreferrer';
    };
    expect(external(`${window.location.origin}/pricing`)).toBe(false);
    // A host that merely starts with ours is another origin.
    expect(external(`https://${window.location.hostname}.evil.example/x`)).toBe(true);
    expect(external('//evil.example')).toBe(true);
  });

  it('drops a link whose scheme is not http or https', () => {
    state.announcement = { ...state.announcement, href: 'javascript:alert(1)' };
    render(<AnnouncementBanner />);
    expect(screen.getByRole('status').textContent).toContain('The new Run stage is live.');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('stays off the admin console', () => {
    state.route = 'admin';
    const { container } = render(<AnnouncementBanner />);
    expect(container.innerHTML).toBe('');
  });
});
