// @vitest-environment happy-dom

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { readSceneChoice, resetSceneChoicesForTests } from '@/store/user-prefs/sceneChoicePrefs';
import { SCENE_BOOK_TOPICS } from './sceneBookData';
import { SceneBookContent } from './SceneBookContent';
import { seedSceneBookVolumesForTests } from './sceneBookVolumeLoaders';

vi.mock('@/store/user-prefs/bookAppearancePrefs', () => ({
  useBookAppearancePrefs: () => [{ theme: 'paper', typeSize: 2 }],
}));

function renderSceneBook(ui: ReactElement = <SceneBookContent />) {
  return render(<AppHeaderProvider>{ui}</AppHeaderProvider>);
}

beforeEach(() => {
  window.history.replaceState(null, '', '/learn/scenes');
  seedSceneBookVolumesForTests(SCENE_BOOK_TOPICS);
});

afterEach(() => {
  localStorage.clear();
  resetSceneChoicesForTests();
});

describe('Scene Book deep links', () => {
  it('opens the spread holding the linked problem', async () => {
    window.history.replaceState(null, '', '/learn/scenes#p/prep-arrays-jump-game');
    renderSceneBook();

    expect(await screen.findByRole('region', { name: 'Jump Game scene page' })).toBeTruthy();
    expect(await screen.findByText('8 / 21')).toBeTruthy();
  });

  it('falls back to the first spread for an unknown or absent target', async () => {
    window.history.replaceState(null, '', '/learn/scenes#p/not-a-problem');
    renderSceneBook();

    expect(await screen.findByRole('region', { name: 'Unsorted Two Sum scene page' })).toBeTruthy();
    expect(await screen.findByText('1 / 21')).toBeTruthy();
  });

  it('leaves a right-hand deep link alone instead of canonicalising it', async () => {
    window.history.replaceState(null, '', '/learn/scenes#p/two-sum-sorted');
    renderSceneBook();

    expect(await screen.findByRole('region', { name: 'Sorted Two Sum scene page' })).toBeTruthy();
    expect(decodeURIComponent(window.location.hash)).toBe('#p/two-sum-sorted');
  });

  it('leaves a right-hand alias deep link alone too', async () => {
    // `imp-78-decode-ways` is the catalog alias of the dp spread `decode-ways`,
    // which faces Climbing Stairs on the right.
    window.history.replaceState(null, '', '/learn/scenes#p/imp-78-decode-ways');
    renderSceneBook();

    expect(await screen.findByRole('region', { name: 'Decode Ways scene page' })).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(decodeURIComponent(window.location.hash)).toBe('#p/imp-78-decode-ways');
  });

  it('rewrites a target that is not on the open spread', async () => {
    window.history.replaceState(null, '', '/learn/scenes#p/not-a-problem');
    renderSceneBook();

    await screen.findByRole('region', { name: 'Unsorted Two Sum scene page' });
    // The spread rendering and the URL rewrite are separate effects: the link
    // settles first, and only then may the writer speak. Asserting the hash the
    // moment the region appears races that second effect (~1 run in 3).
    await waitFor(() =>
      expect(decodeURIComponent(window.location.hash)).toBe('#p/prep-arrays-two-sum'),
    );
  });

  it('follows browser back and forward', async () => {
    renderSceneBook();
    await screen.findByText('1 / 21');
    fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));
    expect(await screen.findByText('2 / 21')).toBeTruthy();

    // Let the page-turn URL rewrite finish before staging the popstate. Left
    // in flight, that rewrite bumps linkTokenRef and the popstate's land()
    // fails its own stale() check, so the book never returns to spread 1.
    await waitFor(() =>
      expect(decodeURIComponent(window.location.hash)).toBe(
        '#p/prep-arrays-find-intersection-of-two-sorted',
      ),
    );

    window.history.replaceState(null, '', '/learn/scenes#p/prep-arrays-two-sum');
    fireEvent.popState(window, {});

    expect(await screen.findByText('1 / 21')).toBeTruthy();
  });

  it('keeps the url on the open spread as pages turn', async () => {
    renderSceneBook();
    await screen.findByRole('region', { name: 'Unsorted Two Sum scene page' });
    // Same two-effect race as the deep-link case above.
    await waitFor(() =>
      expect(decodeURIComponent(window.location.hash)).toBe('#p/prep-arrays-two-sum'),
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));

    expect(decodeURIComponent(window.location.hash)).toBe(
      '#p/prep-arrays-find-intersection-of-two-sorted',
    );
    expect(window.location.pathname).toBe('/learn/scenes');
  });
});

describe('Scene Book guard rails', () => {
  it('shows the invariant, the pitfall and every edge case a picture cannot hold', async () => {
    renderSceneBook();
    const sorted = await screen.findByRole('region', { name: 'Sorted Two Sum scene page' });

    expect(within(sorted).getByText(/uses an index outside \[left, right\]/)).toBeTruthy();
    expect(within(sorted).getByText('Trap')).toBeTruthy();
    const edges = within(sorted).getByText(/edge cases?$/);
    fireEvent.click(edges);
    expect(within(sorted).getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(
      within(sorted).queryByRole('button', { name: /Choose .* for Sorted Two Sum/ }),
    ).toBeNull();
    expect(within(sorted).queryByText('Selected scene')).toBeNull();
  });
});

describe('Scene Book choices', () => {
  it('persists the chosen scene per problem across remounts', async () => {
    window.history.replaceState(null, '', '/learn/scenes#p/prep-arrays-move-all-zeros-to-end');
    const first = renderSceneBook();
    const move = await screen.findByRole('region', { name: 'Move Zeroes scene page' });

    fireEvent.click(
      within(move).getByRole('button', { name: 'Choose Forward-Packing Crane for Move Zeroes' }),
    );

    expect(readSceneChoice('prep-arrays-move-all-zeros-to-end')).toBe('move-zeroes-crane-drop');
    first.unmount();

    renderSceneBook();
    const reopened = await screen.findByRole('region', { name: 'Move Zeroes scene page' });
    expect(
      within(reopened)
        .getByRole('button', { name: 'Choose Forward-Packing Crane for Move Zeroes' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('ignores a stored scene id that no longer exists', async () => {
    window.history.replaceState(null, '', '/learn/scenes#p/prep-arrays-move-all-zeros-to-end');
    localStorage.setItem(
      'linear-pad:scene-choices',
      JSON.stringify({ 'prep-arrays-move-all-zeros-to-end': 'retired-scene' }),
    );
    resetSceneChoicesForTests();

    renderSceneBook();
    const move = await screen.findByRole('region', { name: 'Move Zeroes scene page' });
    expect(
      within(move)
        .getByRole('button', { name: 'Choose Zero-Crate Conveyor for Move Zeroes' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });
});
