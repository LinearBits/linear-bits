/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { getAdminSiteConfig, putAdminSiteConfig } from '@linearbits/shared/api/adminUsersApi';
import { pullAdminContentCatalog } from '@linearbits/shared/api/contentApi';
import type { ApiContentCourse } from '@linearbits/shared/api/types';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { invalidateAdminCatalogPull } from '../contentSelection';
import { LibraryOrderPanel } from './LibraryOrderPanel';

const permission = vi.hoisted(() => ({ canEdit: true, canView: true }));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: (_module: string, action = 'list') =>
    action === 'list' ? permission.canView : permission.canEdit,
}));
vi.mock('@linearbits/shared/api/adminUsersApi', () => ({
  getAdminSiteConfig: vi.fn(),
  putAdminSiteConfig: vi.fn(),
}));
vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  pullAdminContentCatalog: vi.fn(),
}));

const problem = (id: string, title: string) => ({ id, kind: 'problem', title });

const catalog: ApiContentCourse[] = [
  {
    id: 'arrays',
    title: 'Arrays',
    group: 'prep',
    family: 'Algorithms',
    problemCount: 3,
    topics: [
      {
        id: 'arrays-core',
        title: 'Core',
        items: [
          problem('prep-arrays-two-sum', 'Two sum'),
          problem('two-sum-sorted', 'Two sum II (sorted)'),
          problem('three-sum-core', '3Sum'),
          problem('prep-arrays-reverse-array', 'Reverse array'),
        ],
      },
    ],
  },
];

function renderPanel() {
  return render(
    <ToastProvider>
      <LibraryOrderPanel />
    </ToastProvider>,
  );
}

const pinnedTitles = () =>
  within(screen.getByRole('list', { name: 'Pinned library problems' }))
    .getAllByRole('listitem')
    .map((row) => row.textContent ?? '');

const pinnedTitlesAsync = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((row) => row.textContent ?? '');

beforeEach(() => {
  permission.canEdit = true;
  permission.canView = true;
  invalidateAdminCatalogPull();
  vi.mocked(pullAdminContentCatalog).mockResolvedValue(catalog);
  vi.mocked(getAdminSiteConfig).mockResolvedValue({
    libraryPins: ['two-sum-sorted'],
    configVersion: 'v1',
  } as never);
  vi.mocked(putAdminSiteConfig).mockImplementation(async (patch) => ({
    ok: true as const,
    status: 200,
    data: { ...patch, configVersion: 'v2' },
  }));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('LibraryOrderPanel', () => {
  it('shows the stored pins and what their family pulls in', async () => {
    renderPanel();
    expect(
      pinnedTitlesAsync(await screen.findByRole('list', { name: 'Pinned library problems' })),
    ).toEqual([expect.stringContaining('Two sum II (sorted)')]);
    const preview = within(screen.getByRole('list', { name: 'Library lead preview' }));
    const rows = preview.getAllByRole('listitem').map((row) => row.textContent ?? '');
    expect(rows[0]).toContain('Two sum II (sorted)');
    expect(rows[1]).toContain('Two sum');
    expect(rows[2]).toContain('3Sum');
  });

  it('pins, reorders and saves with the loaded version', async () => {
    renderPanel();
    await screen.findByRole('list', { name: 'Pinned library problems' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Find a problem to pin' }), {
      target: { value: 'two sum' },
    });
    const results = within(screen.getByRole('list', { name: 'Problems to pin' }));
    fireEvent.click(results.getAllByRole('button', { name: /^Pin/ })[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Move Two sum up' }));
    expect(pinnedTitles()[0]).toContain('Two sum');
    expect(pinnedTitles()[1]).toContain('Two sum II');

    fireEvent.click(screen.getByRole('button', { name: 'Save order' }));
    expect(await screen.findByText('Library order saved')).toBeTruthy();
    expect(putAdminSiteConfig).toHaveBeenCalledWith({
      libraryPins: ['prep-arrays-two-sum', 'two-sum-sorted'],
      expectedVersion: 'v1',
    });
  });

  it('keeps the draft and the fresh version after a save conflict', async () => {
    vi.mocked(putAdminSiteConfig).mockResolvedValueOnce({
      ok: false as const,
      status: 409,
      error: 'conflict',
    } as never);
    renderPanel();
    await screen.findByRole('list', { name: 'Pinned library problems' });
    fireEvent.click(screen.getByRole('button', { name: 'Unpin Two sum II (sorted)' }));
    vi.mocked(getAdminSiteConfig).mockResolvedValueOnce({
      libraryPins: ['two-sum-sorted'],
      configVersion: 'v9',
    } as never);
    fireEvent.click(screen.getByRole('button', { name: 'Save order' }));
    expect(await screen.findByText(/Loaded the latest/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Save order' }));
    expect(await screen.findByText('Library order saved')).toBeTruthy();
    expect(putAdminSiteConfig).toHaveBeenLastCalledWith({ libraryPins: [], expectedVersion: 'v9' });
  });

  it('shows the public list read-only without site config view', async () => {
    permission.canView = false;
    permission.canEdit = false;
    renderPanel();
    // No provider in the test: the public config is the built-in default.
    await screen.findByRole('list', { name: 'Pinned library problems' });
    expect(pinnedTitles()).toHaveLength(3);
    expect(getAdminSiteConfig).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save order' })).toBeNull();
  });

  it('is read-only without site config edit access', async () => {
    permission.canEdit = false;
    renderPanel();
    await screen.findByRole('list', { name: 'Pinned library problems' });
    expect(screen.queryByRole('button', { name: 'Save order' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Find a problem to pin' })).toBeNull();
  });
});
