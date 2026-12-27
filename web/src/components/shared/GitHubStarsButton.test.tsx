/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatGitHubStars } from '@/components/shared/GitHubStarsButton';
import { GitHubStarsButton } from '@/hooks/GitHubStarsButton';
import { GITHUB_REPO_URL } from '@/lib/chrome/githubRepo';
import { resetGitHubStarsCache } from '@/platform/api/queries/githubStarsQueries';

describe('formatGitHubStars', () => {
  it('formats small, thousands, and millions counts cleanly', () => {
    expect(formatGitHubStars(0)).toBe('0');
    expect(formatGitHubStars(42)).toBe('42');
    expect(formatGitHubStars(999)).toBe('999');
    expect(formatGitHubStars(1000)).toBe('1K');
    expect(formatGitHubStars(1250)).toBe('1.3K');
    expect(formatGitHubStars(116100)).toBe('116.1K');
    expect(formatGitHubStars(1_500_000)).toBe('1.5M');
    expect(formatGitHubStars(999_949)).toBe('999.9K');
    expect(formatGitHubStars(999_950)).toBe('1M');
  });
});

describe('GitHubStarsButton', () => {
  beforeEach(() => {
    resetGitHubStarsCache();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders a compact external link with Star fallback when fetch is disabled', () => {
    render(<GitHubStarsButton />);
    const link = screen.getByRole('link', { name: 'Star LinearBits on GitHub' });
    expect(link.getAttribute('href')).toBe(GITHUB_REPO_URL);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.getAttribute('data-size')).toBe('tiny');
    expect(link.textContent).toBe('Star');
  });

  it('renders live formatted star count when GitHub API returns positive stars', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ stargazers_count: 1420 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(<GitHubStarsButton fetchStars />);
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'LinearBits on GitHub (1.4K stars)' })).toBeTruthy();
    });
    expect(screen.getByText('1.4K')).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps the Star label cleanly when GitHub API returns 0 stars or fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ stargazers_count: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(<GitHubStarsButton fetchStars />);
    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });
    const link = screen.getByRole('link', { name: 'Star LinearBits on GitHub' });
    expect(link.textContent).toBe('Star');
  });

  it('supports iconOnly mode while preserving the accessible name', () => {
    render(<GitHubStarsButton compact iconOnly />);
    const link = screen.getByRole('link', { name: 'Star LinearBits on GitHub' });
    expect(link.className).toContain('lb-gh-btn--compact');
    expect(link.className).toContain('lb-gh-btn--icon-only');
    expect(link.textContent).toBe('');
  });
});
