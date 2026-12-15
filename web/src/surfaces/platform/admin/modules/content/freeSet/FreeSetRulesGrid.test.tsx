/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { pullAdminContentCatalog } from '@linearbits/shared/api/contentApi';
import { invalidateAdminCatalogPull } from '../contentSelection';
import { type ApiContentCourse } from '@linearbits/shared/api/types';
import { FreeSetRulesGrid } from './FreeSetRulesGrid';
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
    id: 'arrays',
    title: 'Arrays',
    group: 'curated',
    family: 'Algorithms',
    problemCount: 2,
    topics: [
      {
        id: 'topic-a',
        title: 'Arrays',
        items: [
          { id: 'a1', kind: 'problem', title: 'Easy one', difficulty: 'Easy' },
          { id: 'a2', kind: 'problem', title: 'Medium one', difficulty: 'Medium' },
        ],
      },
    ],
  },
];

const policy = {
  settings: {
    enabled: true,
    guestTasteCount: 1,
    templateId: 'free-practice',
    keepStarterProblems: false,
    rules: { difficulties: [], courseIds: [], courseDifficulties: {}, guestPreview: false },
  },
  itemIds: ['a1'],
  resolvedCount: 1,
  policyVersion: 'v1',
  editable: false,
  active: true,
};

function Host() {
  return <FreeSetRulesGrid model={useFreeSetModel()} />;
}

beforeEach(() => {
  // The side panels reuse a settled catalog across mounts; start each test cold.
  invalidateAdminCatalogPull();
  vi.mocked(pullAdminContentCatalog).mockResolvedValue(catalog);
  vi.mocked(fetchFreeSet).mockResolvedValue({ ok: true, status: 200, data: policy } as never);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('FreeSetRulesGrid', () => {
  it('shows the frozen empty rules without authoring controls', async () => {
    render(<Host />);
    expect(await screen.findByText('No category rules are stored.')).toBeTruthy();
    expect(screen.getByText(/Free Practice v1 is fixed/)).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('makes stored rule drift and orphaned courses visible', async () => {
    vi.mocked(fetchFreeSet).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ...policy,
        settings: {
          ...policy.settings,
          rules: { ...policy.settings.rules, courseIds: ['arrays', 'retired-course'] },
        },
      },
    } as never);
    render(<Host />);
    expect(await screen.findByText(/2 problem placements covered/)).toBeTruthy();
    expect(screen.getAllByText(/retired-course/)).toHaveLength(2);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('does not call every stored rule orphaned when the catalog is unavailable', async () => {
    vi.mocked(pullAdminContentCatalog).mockRejectedValue(new Error('catalog down'));
    vi.mocked(fetchFreeSet).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ...policy,
        settings: {
          ...policy.settings,
          rules: { ...policy.settings.rules, courseIds: ['arrays'] },
        },
      },
    } as never);
    render(<Host />);
    expect(await screen.findByText(/catalog could not be read/)).toBeTruthy();
    expect(screen.queryByText(/missing or archived courses/)).toBeNull();
  });
});
