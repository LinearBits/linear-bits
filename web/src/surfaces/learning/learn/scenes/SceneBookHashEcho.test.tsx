// @vitest-environment happy-dom

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { SCENE_BOOK_TOPICS } from './sceneBookData';
import { SceneBookContent } from './SceneBookContent';
import { seedSceneBookVolumesForTests } from './sceneBookVolumeLoaders';

const locate = vi.hoisted(() => vi.fn());

vi.mock('./sceneBookVolumeLoaders', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./sceneBookVolumeLoaders')>();
  locate.mockImplementation(actual.locateSceneBookProblem);
  return { ...actual, locateSceneBookProblem: locate };
});

vi.mock('@/store/user-prefs/bookAppearancePrefs', () => ({
  useBookAppearancePrefs: () => [{ theme: 'paper', typeSize: 2 }],
}));

beforeEach(() => {
  window.history.replaceState(null, '', '/learn/scenes');
  seedSceneBookVolumesForTests(SCENE_BOOK_TOPICS);
  locate.mockClear();
});

/**
 * The page-turn hash rewrite goes through the synchronous URL emitter, which
 * re-enters the deep-link resolver. Resolving the book's OWN write re-located
 * the spread already on screen (and refetched the volume once its cache lapsed).
 */
describe('Scene Book page-turn hash rewrite', () => {
  it('does not re-locate the spread it just wrote to the url', async () => {
    render(
      <AppHeaderProvider>
        <SceneBookContent />
      </AppHeaderProvider>,
    );
    await screen.findByText('1 / 21');
    await waitFor(() =>
      expect(decodeURIComponent(window.location.hash)).toBe('#p/prep-arrays-two-sum'),
    );
    locate.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Next scene spread' }));

    expect(await screen.findByText('2 / 21')).toBeTruthy();
    expect(decodeURIComponent(window.location.hash)).toBe(
      '#p/prep-arrays-find-intersection-of-two-sorted',
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(locate).not.toHaveBeenCalled();
  });

  it('still lands a url change that did not come from the page turn', async () => {
    render(
      <AppHeaderProvider>
        <SceneBookContent />
      </AppHeaderProvider>,
    );
    await screen.findByText('1 / 21');
    await waitFor(() =>
      expect(decodeURIComponent(window.location.hash)).toBe('#p/prep-arrays-two-sum'),
    );
    locate.mockClear();

    window.history.replaceState(null, '', '/learn/scenes#p/prep-arrays-jump-game');
    fireEvent.popState(window, {});

    expect(await screen.findByText('8 / 21')).toBeTruthy();
    expect(locate).toHaveBeenCalledWith('prep-arrays-jump-game');
  });
});
