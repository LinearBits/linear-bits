/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { pullAdminContentCatalog } from '@linearbits/shared/api/contentApi';
import { invalidateAdminCatalogPull } from '../contentSelection';
import { type ApiContentCourse } from '@linearbits/shared/api/types';

const virtualizerState = vi.hoisted(() => ({ count: 0 }));
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number }) => {
    virtualizerState.count = options.count;
    return {
      getTotalSize: () => options.count * 30,
      getVirtualItems: () =>
        Array.from({ length: Math.min(options.count, 12) }, (_, index) => ({
          index,
          key: `row-${index}`,
          start: index * 30,
        })),
      measureElement: vi.fn(),
    };
  },
}));
vi.mock('./freeSetApi', () => ({ fetchFreeSet: vi.fn() }));
vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  pullAdminContentCatalog: vi.fn(),
}));

import { FreeSetPickerPanel } from './FreeSetPickerPanel';
import { useFreeSetModel } from './useFreeSetModel';
import { fetchFreeSet } from './freeSetApi';

function courseWith(problems: number): ApiContentCourse {
  return {
    id: 'course-a',
    title: 'Course A',
    group: 'curated',
    family: 'Algorithms',
    problemCount: problems,
    topics: [
      {
        id: 'topic-a',
        title: 'Arrays',
        items: [
          ...Array.from({ length: problems }, (_, index) => ({
            id: `problem-${index}`,
            kind: 'problem',
            title: `Problem ${index}`,
          })),
          { id: 'reading', kind: 'reading', title: 'Reading' },
          { id: 'archived', kind: 'problem', title: 'Archived', archived: true },
          { id: 'draft', kind: 'problem', title: 'Draft', published: false },
        ],
      },
    ],
  };
}

function Host() {
  return <FreeSetPickerPanel model={useFreeSetModel()} />;
}

beforeEach(() => {
  // The side panels reuse a settled catalog across mounts; start each test cold.
  invalidateAdminCatalogPull();
  virtualizerState.count = 0;
  vi.mocked(pullAdminContentCatalog).mockResolvedValue([courseWith(3)]);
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
      itemIds: ['problem-1'],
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

describe('FreeSetPickerPanel', () => {
  it('shows live catalog membership without add controls', async () => {
    render(<Host />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand Course A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Expand Arrays' }));
    expect(screen.getByText('Problem 1')).toBeTruthy();
    expect(screen.getByText('In set')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Add .* to the free set/ })).toBeNull();
    expect(screen.queryByText('Reading')).toBeNull();
    expect(screen.queryByText('Archived')).toBeNull();
    expect(screen.queryByText('Draft')).toBeNull();
  });

  it('expands search matches in the fixed catalog', async () => {
    render(<Host />);
    await screen.findByText(/Free Practice v1 is fixed/);
    fireEvent.change(screen.getByRole('textbox', { name: 'Search catalog problems' }), {
      target: { value: 'Problem 2' },
    });
    expect(screen.getByText('Problem 2')).toBeTruthy();
    expect(screen.queryByText('Problem 1')).toBeNull();
  });

  it('windows a large catalog', async () => {
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([courseWith(100)]);
    render(<Host />);
    fireEvent.change(await screen.findByRole('textbox', { name: 'Search catalog problems' }), {
      target: { value: 'problem' },
    });
    expect(virtualizerState.count).toBeGreaterThanOrEqual(100);
  });

  it('does not invent membership after a failed policy read', async () => {
    vi.mocked(fetchFreeSet).mockResolvedValue({
      ok: false,
      status: 503,
      error: 'policy down',
    } as never);
    render(<Host />);
    expect(await screen.findByText(/policy down/)).toBeTruthy();
    expect(screen.queryByText('In set')).toBeNull();
    expect(screen.queryByRole('tree')).toBeNull();
  });
  it('counts matching problems while the tree is still collapsed', async () => {
    render(<Host />);
    await screen.findByRole('button', { name: 'Expand Course A' });
    expect(screen.getByText(/1 curated · 3 matching problems/)).toBeTruthy();
  });
});
