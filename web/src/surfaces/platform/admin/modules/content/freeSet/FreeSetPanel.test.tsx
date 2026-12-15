/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { pullAdminContentCatalog } from '@linearbits/shared/api/contentApi';
import { invalidateAdminCatalogPull } from '../contentSelection';
import { type ApiContentCourse } from '@linearbits/shared/api/types';
import { FreeSetPanel } from './FreeSetPanel';
import { useFreeSetModel } from './useFreeSetModel';
import { fetchFreeSet } from './freeSetApi';

vi.mock('./freeSetApi', () => ({ fetchFreeSet: vi.fn() }));
vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  pullAdminContentCatalog: vi.fn(),
}));

const catalog: ApiContentCourse[] = [
  {
    id: 'course-a',
    title: 'Course A',
    group: 'curated',
    family: 'Algorithms',
    problemCount: 1,
    topics: [
      {
        id: 'topic-a',
        title: 'Arrays',
        items: [{ id: 'two-sum', kind: 'problem', title: 'Two Sum' }],
      },
    ],
  },
];

function Host() {
  return <FreeSetPanel model={useFreeSetModel()} />;
}

beforeEach(() => {
  // The side panels reuse a settled catalog across mounts; start each test cold.
  invalidateAdminCatalogPull();
  vi.mocked(pullAdminContentCatalog).mockResolvedValue(catalog);
  vi.mocked(fetchFreeSet).mockResolvedValue({
    ok: true,
    status: 200,
    data: {
      settings: {
        enabled: true,
        guestTasteCount: 1,
        templateId: 'free-practice',
        keepStarterProblems: false,
      },
      itemIds: ['two-sum', 'missing-item'],
      resolvedCount: 1,
      policyVersion: 'v1',
      editable: false,
      active: true,
    },
  } as never);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('FreeSetPanel', () => {
  it('shows the fixed policy, guest order, and server-resolved gap without edit controls', async () => {
    render(<Host />);
    expect(await screen.findByText('Two Sum')).toBeTruthy();
    expect(screen.getAllByText('missing-item')).toHaveLength(2);
    expect(screen.getByText(/1 of 2/)).toBeTruthy();
    expect(screen.getByText(/parent, or linked problem/)).toBeTruthy();
    expect(screen.getByText('Guest')).toBeTruthy();
    expect(screen.getByText(/Free Practice v1 is fixed/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('does not treat a failed policy read as an empty set', async () => {
    vi.mocked(fetchFreeSet).mockResolvedValue({
      ok: false,
      status: 503,
      error: 'unavailable',
    } as never);
    render(<Host />);
    expect((await screen.findByRole('alert')).textContent).toContain('unavailable');
    expect(screen.queryByText('Two Sum')).toBeNull();
  });

  it('announces the load and retries a failed policy read in place', async () => {
    vi.mocked(fetchFreeSet).mockResolvedValueOnce({
      ok: false,
      status: 503,
      error: 'unavailable',
    } as never);
    render(<Host />);
    expect(screen.getByRole('status').textContent).toContain('Loading');
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Two Sum')).toBeTruthy();
    expect(fetchFreeSet).toHaveBeenCalledTimes(2);
  });
});
