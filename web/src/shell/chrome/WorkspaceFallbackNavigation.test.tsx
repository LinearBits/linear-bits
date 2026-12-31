/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BookOpenIcon } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LearnHeaderDestinationsProvider } from '@/shell/learnHeaderDestinations';
import { WorkspaceFallbackNavigation } from './WorkspaceFallbackNavigation';

const navigateToAppUrl = vi.hoisted(() => vi.fn());

vi.mock('@/lib/navigation/appRoute', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/navigation/appRoute')>()),
  navigateToAppUrl,
}));
vi.mock('@/shell/navRegistryContext', () => ({
  useNavRegistry: () => ({
    primary: [
      { id: 'courses', label: 'Courses', icon: BookOpenIcon, active: false, onSelect: vi.fn() },
      { id: 'memory', label: 'Memory', icon: BookOpenIcon, active: false, onSelect: vi.fn() },
    ],
  }),
}));

afterEach(() => {
  cleanup();
  navigateToAppUrl.mockReset();
  window.history.replaceState(null, '', '/');
});

describe('WorkspaceFallbackNavigation', () => {
  it('shows ERP links instead of Learn pills on /erp/*', () => {
    window.history.replaceState(null, '', '/erp/sales');
    render(<WorkspaceFallbackNavigation />);
    expect(screen.getByRole('navigation', { name: 'Linear ERP' })).toBeTruthy();
    expect(screen.queryByText('Courses')).toBeNull();
    expect(screen.queryByText('Memory')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'All apps' }));
    expect(navigateToAppUrl).toHaveBeenCalledWith('/erp/apps');
  });

  it('shows Jobs links instead of Learn pills on /jobs/*', () => {
    window.history.replaceState(null, '', '/jobs/pipeline');
    render(<WorkspaceFallbackNavigation />);
    expect(screen.getByRole('navigation', { name: 'Linear Jobs' })).toBeTruthy();
    expect(screen.queryByText('Courses')).toBeNull();
    expect(screen.getByRole('link', { name: 'Pipeline' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('keeps the detached rail from repeating visible Learn header buttons', () => {
    window.history.replaceState(null, '', '/learn');
    render(
      <LearnHeaderDestinationsProvider visible>
        <WorkspaceFallbackNavigation />
      </LearnHeaderDestinationsProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Courses' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Apps' })).toBeNull();
  });

  it('keeps Learn links on Learn routes', () => {
    window.history.replaceState(null, '', '/learn');
    render(<WorkspaceFallbackNavigation />);
    expect(screen.getByRole('navigation', { name: 'Apps' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Courses' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Memory' })).toBeTruthy();
  });
});
