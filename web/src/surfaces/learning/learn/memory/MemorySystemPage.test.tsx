/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  attached: true,
  navigateToAppUrl: vi.fn(),
}));

vi.mock('@/lib/memory/memoryLanguageAttached', () => ({
  memoryLanguageAttached: () => mocks.attached,
}));

vi.mock('@/lib/navigation/appRoute', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/navigation/appRoute')>();
  return {
    ...actual,
    navigateToAppUrl: mocks.navigateToAppUrl,
  };
});

vi.mock('@/hooks/useDocumentTitle', () => ({
  usePageSeo: vi.fn(),
}));

vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: vi.fn(),
}));

import { MemorySystemPage } from './MemorySystemPage';

describe('MemorySystemPage', () => {
  beforeEach(() => {
    mocks.attached = true;
    mocks.navigateToAppUrl.mockClear();
    window.localStorage.clear();
  });

  afterEach(cleanup);

  it('renders the four core Memory System pillars and local progress counts', () => {
    window.localStorage.setItem('lb.erp.big-o-city.visited', JSON.stringify(['r1', 'r2']));
    window.localStorage.setItem('lb.erp.big-o-city.bookmarks', JSON.stringify(['b1']));
    window.localStorage.setItem('lb.erp.palaces.progress.algo-city', JSON.stringify(['w1', 'w2', 'w3']));

    render(<MemorySystemPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Memory System' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Big O City 3D' }).getAttribute('href')).toBe(
      '/learn/memory/city',
    );
    expect(screen.getByRole('link', { name: 'Open Memory Palaces 2D' }).getAttribute('href')).toBe(
      '/learn/memory/palaces',
    );
    expect(screen.getByRole('link', { name: 'Open Memory House' }).getAttribute('href')).toBe(
      '/learn/memory-rooms',
    );
    expect(screen.getByRole('link', { name: 'Open Mind Maps' }).getAttribute('href')).toBe(
      '/learn/mind-maps',
    );

    const counts = screen.getAllByRole('definition').map((node) => node.textContent);
    expect(counts).toEqual(['2', '1', '3']);
  });

  it('reveals companion tools including LeetCode and Job Companion extensions when expanded', () => {
    render(<MemorySystemPage />);

    const toggle = screen.getByRole('button', { name: /Tools, Grammar & Companion Studios/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('link', { name: /LeetCode Memory Overlay/i })).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    const leetcodeLink = screen.getByRole('link', { name: /LeetCode Memory Overlay/i });
    expect(leetcodeLink.getAttribute('href')).toBe('/learn/memory-rooms');
    fireEvent.click(leetcodeLink);
    expect(mocks.navigateToAppUrl).toHaveBeenCalledWith('/learn/memory-rooms');

    const companionLink = screen.getByRole('link', { name: /Job Companion Extension/i });
    expect(companionLink.getAttribute('href')).toBe('/jobs/support/browser-extension');
  });

  it('shows the unavailable message when Memory Language is detached', () => {
    mocks.attached = false;
    render(<MemorySystemPage />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Memory System unavailable' }),
    ).toBeTruthy();
  });
});
