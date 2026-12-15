/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Item } from '@/content/types';
import BINARY_SEARCH from './specs/binary-search/binary-search';
import TWO_SUM_SORTED from './specs/arrays/two-sum-sorted';
import PER_INDEX from './specs/arrays/two-sum-sorted/per-index-complement-search';
import { ScribbleExplainerButton } from './ScribbleExplainerButton';

const { pullProblemDoodlesResult, promptLockedAccess } = vi.hoisted(() => ({
  pullProblemDoodlesResult: vi.fn(),
  promptLockedAccess: vi.fn(),
}));

const flagsOff = vi.hoisted(() => new Set<string>());
const itemAccess = vi.hoisted(() => ({
  current: { state: 'open' } as { state: 'open' } | { state: 'locked'; reason: 'plan' | 'sign-in' },
}));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return { ...actual, useFeatureFlag: (key: string) => !flagsOff.has(key) };
});
vi.mock('@/platform/api/contentApi', () => ({ pullProblemDoodlesResult }));
const audienceClearers = vi.hoisted(() => new Set<() => void>());
vi.mock('@/platform/api/contentBodyCache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/contentBodyCache')>()),
  registerContentAudienceCacheClearer: (clear: () => void) => {
    audienceClearers.add(clear);
    return () => audienceClearers.delete(clear);
  },
}));
vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess }),
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemAccess: () => itemAccess.current,
  useCatalogItemVerdict: () => () => ({
    locked: true,
    read: true,
    practice: false,
    reason: 'plan',
  }),
}));

const item = (id: string, title: string) => ({ id, title }) as unknown as Item;
const scribbleParam = () => new URLSearchParams(window.location.search).get('scribble');

describe('ScribbleExplainerButton', () => {
  beforeEach(() => {
    pullProblemDoodlesResult.mockReset();
    promptLockedAccess.mockReset();
  });
  afterEach(() => {
    cleanup();
    flagsOff.clear();
    itemAccess.current = { state: 'open' };
    window.history.replaceState(null, '', '/');
  });

  it('offers the doodles only while scribble explainers are switched on', () => {
    const on = render(<ScribbleExplainerButton item={item('binary-search', 'Binary Search')} />);
    expect(screen.getByTestId('problem-scribble-trigger')).toBeTruthy();
    on.unmount();

    flagsOff.add('scribble_explainers');
    window.history.replaceState(null, '', '/?scribble=binary-search');
    const { container } = render(
      <ScribbleExplainerButton item={item('binary-search', 'Binary Search')} />,
    );
    expect(container.innerHTML).toBe('');
    expect(pullProblemDoodlesResult).not.toHaveBeenCalled();
  });

  it('renders nothing for a problem without a doodle explainer', () => {
    const { container } = render(<ScribbleExplainerButton item={item('two-sum', 'Two Sum')} />);
    expect(container.innerHTML).toBe('');
  });

  it('opens the explainer the API serves, through the URL, and closes it again', async () => {
    pullProblemDoodlesResult.mockResolvedValue({ ok: true, status: 200, data: BINARY_SEARCH });
    render(<ScribbleExplainerButton item={item('binary-search', 'Binary Search')} />);
    fireEvent.click(screen.getByRole('button', { name: 'Doodle explainer for Binary Search' }));
    expect(scribbleParam()).toBe('binary-search');

    expect(await screen.findByRole('dialog', { name: BINARY_SEARCH.title })).toBeTruthy();
    expect(pullProblemDoodlesResult).toHaveBeenCalledWith('binary-search', undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Close the doodle explainer' }));
    expect(scribbleParam()).toBeNull();
  });

  it('asks the API again once the viewer changes instead of reopening a cached explainer', async () => {
    for (const clear of audienceClearers) clear();
    pullProblemDoodlesResult.mockResolvedValue({ ok: true, status: 200, data: BINARY_SEARCH });
    render(<ScribbleExplainerButton item={item('binary-search', 'Binary Search')} />);
    const trigger = screen.getByRole('button', { name: 'Doodle explainer for Binary Search' });
    fireEvent.click(trigger);
    expect(await screen.findByRole('dialog', { name: BINARY_SEARCH.title })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close the doodle explainer' }));

    // Signed out (or another account): the cached body belonged to the last viewer.
    for (const clear of audienceClearers) clear();
    pullProblemDoodlesResult.mockResolvedValue({ ok: false, status: 403, error: 'forbidden' });
    fireEvent.click(trigger);

    await waitFor(() => expect(promptLockedAccess).toHaveBeenCalledTimes(1));
    expect(pullProblemDoodlesResult).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes again and opens the access prompt when the API withholds it', async () => {
    pullProblemDoodlesResult.mockResolvedValue({ ok: false, status: 403, error: 'forbidden' });
    render(<ScribbleExplainerButton item={item('binary-search-recursive', 'Recursive')} />);
    fireEvent.click(screen.getByRole('button', { name: 'Doodle explainer for Recursive' }));

    await waitFor(() => expect(promptLockedAccess).toHaveBeenCalledTimes(1));
    expect(promptLockedAccess.mock.calls[0]?.[0]).toMatchObject({ reason: 'plan' });
    expect(scribbleParam()).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('wears the Pro lock on a locked problem and asks before loading anything', () => {
    itemAccess.current = { state: 'locked', reason: 'sign-in' };
    render(<ScribbleExplainerButton item={item('binary-search', 'Binary Search')} />);
    const trigger = screen.getByRole('button', {
      name: 'Doodle explainer for Binary Search — locked',
    });
    expect(trigger.querySelector('[data-pro-lock="lock"]')).toBeTruthy();
    expect(trigger.querySelector('svg:not([data-pro-lock])')).toBeTruthy();

    fireEvent.click(trigger);
    expect(promptLockedAccess).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'sign-in', source: 'locked-doodles' }),
    );
    expect(scribbleParam()).toBeNull();
    expect(pullProblemDoodlesResult).not.toHaveBeenCalled();
  });

  it('draws no lock while the problem is open', () => {
    render(<ScribbleExplainerButton item={item('binary-search', 'Binary Search')} />);
    expect(document.querySelector('[data-pro-lock]')).toBeNull();
  });

  describe('a problem with another solution', () => {
    const reference = {
      ...TWO_SUM_SORTED,
      methods: [
        { label: 'Opposing two pointers' },
        { approachId: PER_INDEX.solution!.approachId, label: PER_INDEX.solution!.label },
      ],
    };
    const open = async () => {
      render(<ScribbleExplainerButton item={item('two-sum-sorted', 'Two Sum II')} />);
      fireEvent.click(screen.getByRole('button', { name: 'Doodle explainer for Two Sum II' }));
      return screen.findByRole('dialog', { name: TWO_SUM_SORTED.title });
    };

    // Loads are cached once they succeed, so the withheld case runs first.
    it('asks a signed-out viewer to sign in when that solution is withheld', async () => {
      pullProblemDoodlesResult.mockImplementation((_id: string, method?: string) =>
        Promise.resolve(
          method
            ? { ok: false, status: 403, error: 'forbidden' }
            : { ok: true, status: 200, data: reference },
        ),
      );
      await open();
      fireEvent.click(screen.getByRole('button', { name: /Per-index complement search/ }));

      await waitFor(() => expect(promptLockedAccess).toHaveBeenCalledTimes(1));
      expect(promptLockedAccess.mock.calls[0]?.[0]).toMatchObject({ reason: 'sign-in' });
      expect(scribbleParam()).toBeNull();
    });

    it('switches the open dialog to that solution and back', async () => {
      pullProblemDoodlesResult.mockImplementation((_id: string, method?: string) =>
        Promise.resolve({ ok: true, status: 200, data: method ? PER_INDEX : reference }),
      );
      await open();
      const ways = screen.getByRole('group', { name: 'Ways to solve it' });
      fireEvent.click(screen.getByRole('button', { name: /Per-index complement search/ }));

      expect(await screen.findByRole('dialog', { name: PER_INDEX.title })).toBeTruthy();
      expect(pullProblemDoodlesResult).toHaveBeenLastCalledWith(
        'two-sum-sorted',
        'per-index-complement-search',
      );
      expect(
        screen
          .getByRole('button', { name: /Per-index complement search/ })
          .getAttribute('aria-pressed'),
      ).toBe('true');
      expect(ways.isConnected).toBe(true);

      fireEvent.click(screen.getByRole('button', { name: /Opposing two pointers/ }));
      expect(await screen.findByRole('dialog', { name: TWO_SUM_SORTED.title })).toBeTruthy();
      expect(scribbleParam()).toBe('two-sum-sorted');
    });
  });
});
