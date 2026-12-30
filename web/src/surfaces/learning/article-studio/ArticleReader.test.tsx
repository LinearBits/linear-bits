/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('@/components/shared/surfaceSlots', () => ({
  AddToBoardButton: () => null,
  OrbitDiscussion: () => null,
}));

vi.mock('./generated', async (importActual) => {
  const actual = await importActual<typeof import('./generated')>();
  const loaders = Object.entries(actual.GENERATED_SERIES_LOADERS).map(
    ([seriesId, load]) => [seriesId, vi.fn(load)] as const,
  );
  return { ...actual, GENERATED_SERIES_LOADERS: Object.fromEntries(loaders) };
});

import { ALL_ARTICLES } from './catalog';
import { GENERATED_SERIES_LOADERS } from './generated';
import { Reader } from './ArticleReader';

afterEach(cleanup);

describe('Article reader', () => {
  it('retries a failed article load without a page reload', async () => {
    const summary = ALL_ARTICLES[0]!;
    const loadSeries = vi.mocked(GENERATED_SERIES_LOADERS[summary.seriesId]!);
    loadSeries.mockClear();
    loadSeries.mockRejectedValueOnce(new Error('chunk failed'));
    render(<Reader summary={summary} />);

    expect((await screen.findByRole('alert')).textContent).toContain('Article unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Sources' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(loadSeries).toHaveBeenCalledTimes(2);
  });

  it('hides the side outline from the reading settings and remembers it', async () => {
    window.localStorage.clear();
    render(<Reader summary={ALL_ARTICLES[0]!} />);
    await screen.findByRole('heading', { level: 2, name: 'Sources' });
    const layout = document.querySelector('.article-reader__layout');
    expect(layout?.querySelector('.article-reader__rail')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    const outline = screen.getByRole('switch', { name: 'Show the side outline' });
    expect(outline.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(outline);

    expect(layout?.getAttribute('data-rail')).toBe('off');
    expect(layout?.querySelector('.article-reader__rail')).toBeNull();
    expect(JSON.parse(window.localStorage.getItem('article-studio:reader-prefs') ?? '{}')).toEqual({
      size: 'm',
      face: 'serif',
      outline: false,
    });
    window.localStorage.clear();
  });

  it('disables the outline switch in recall mode, where the rail is already hidden', async () => {
    window.history.replaceState(null, '', '?recall=1');
    try {
      render(<Reader summary={ALL_ARTICLES[0]!} />);
      fireEvent.click(screen.getByRole('button', { name: 'Text' }));
      const outline = screen.getByRole('switch', { name: 'Show the side outline' });
      expect(outline.hasAttribute('disabled')).toBe(true);
      expect(outline.getAttribute('aria-describedby')).toBeTruthy();
      expect(screen.getByText('Recall mode hides the side rail.')).toBeTruthy();
    } finally {
      window.history.replaceState(null, '', window.location.pathname);
    }
  });

  it('searches the outline without hiding the prose and keeps the section links available', async () => {
    render(<Reader summary={ALL_ARTICLES[0]!} />);
    await screen.findByRole('heading', { level: 2, name: 'Sources' });
    const search = screen.getByRole('searchbox', { name: 'Search article sections' });
    const section = screen.getAllByRole('link', { name: /^(Next|Previous) section$/ })[0]!;
    expect(section.getAttribute('href')).toMatch(/^#/);
    const outline = screen.getByRole('navigation', { name: 'In this article' });
    const heading = outline.querySelector('a[data-kind]')!;
    const text = heading.lastChild!.textContent!;
    fireEvent.change(search, { target: { value: 'unmatched-sections' } });
    expect(screen.getByText('No matching sections.')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Sources' })).toBeTruthy();
    fireEvent.change(search, { target: { value: text } });
    expect(outline.querySelector('a[data-kind]')?.getAttribute('href')).toBe(
      heading.getAttribute('href'),
    );
  });

  it('collapses the outline while keeping reading progress available', async () => {
    render(<Reader summary={ALL_ARTICLES[0]!} />);
    await screen.findByRole('heading', { level: 2, name: 'Sources' });
    const toggle = screen.getByRole('button', { name: 'On this page' });
    const outline = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    expect(outline?.querySelector('a')).toBeTruthy();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(outline?.hidden).toBe(true);
    expect(screen.getByRole('progressbar', { name: 'Reading progress' })).toBeTruthy();
    fireEvent.click(toggle);
    expect(outline?.hidden).toBe(false);
  });

  it('resets reading preferences and restores focus from the Done button', async () => {
    window.localStorage.clear();
    render(<Reader summary={ALL_ARTICLES[0]!} />);
    await screen.findByRole('heading', { level: 2, name: 'Sources' });
    const toggle = screen.getByRole('button', { name: 'Text' });
    fireEvent.click(toggle);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /A medium/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Sans' }));
    fireEvent.click(screen.getByRole('button', { name: /A large/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset reading settings' }));
    expect(screen.getByRole('button', { name: 'Serif' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /A medium/i }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(document.activeElement).toBe(toggle);
    expect(screen.queryByRole('group', { name: 'Reading settings' })).toBeNull();
    window.localStorage.clear();
  });

  it('discloses the reading settings and returns focus to Text on Escape', async () => {
    render(<Reader summary={ALL_ARTICLES[0]!} />);
    await screen.findByRole('heading', { level: 2, name: 'Sources' });
    const toggle = screen.getByRole('button', { name: 'Text' });
    expect(toggle.hasAttribute('aria-haspopup')).toBe(false);
    fireEvent.click(toggle);
    const panel = screen.getByRole('group', { name: 'Reading settings' });
    expect(toggle.getAttribute('aria-controls')).toBe(panel.id);
    const serif = screen.getByRole('button', { name: 'Serif' });
    serif.focus();
    fireEvent.keyDown(serif, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Reading settings' })).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });

  it('opens a shared link whose #section hash is malformed', async () => {
    window.history.replaceState(null, '', '#%E0%A4');
    try {
      render(<Reader summary={ALL_ARTICLES[0]!} />);
      expect(await screen.findByRole('heading', { level: 2, name: 'Sources' })).toBeTruthy();
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      expect(screen.queryByRole('alert')).toBeNull();
    } finally {
      window.history.replaceState(null, '', window.location.pathname);
    }
  });
});
