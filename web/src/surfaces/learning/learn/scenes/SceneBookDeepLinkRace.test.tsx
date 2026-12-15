// @vitest-environment happy-dom

import { render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { SCENE_BOOK_TOPICS } from './sceneBookData';
import { buildSceneSpreads } from './sceneBookSpreads';
import { SceneBookContent } from './SceneBookContent';
import { seedSceneBookVolumesForTests } from './sceneBookVolumeLoaders';

function renderSceneBook(ui: ReactElement = <SceneBookContent />) {
  return render(<AppHeaderProvider>{ui}</AppHeaderProvider>);
}

vi.mock('@/store/user-prefs/bookAppearancePrefs', () => ({
  useBookAppearancePrefs: () => [{ theme: 'paper', typeSize: 2 }],
}));

/**
 * On a cold cache the deep-link locator is strictly slower than the volume it
 * points at: it imports the whole sync book, a superset of any one volume's
 * chunks. The seeded caches everywhere else hide that ordering, so this file
 * pushes the locator behind the volume load and holds the book to its target.
 */
vi.mock('./sceneBookVolumeLoaders', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./sceneBookVolumeLoaders')>();
  return {
    ...actual,
    locateSceneBookProblem: (problemId: string) =>
      new Promise((resolve) => {
        setTimeout(() => resolve(actual.locateSceneBookProblem(problemId)), 20);
      }),
  };
});

function spreadOf(topicId: string, problemId: string) {
  const topic = SCENE_BOOK_TOPICS.find((candidate) => candidate.id === topicId)!;
  const spreads = buildSceneSpreads(topic.entries);
  const index = spreads.findIndex((entries) =>
    entries.some((entry) => entry.problem.id === problemId),
  );
  const entry = topic.entries.find((candidate) => candidate.problem.id === problemId)!;
  return { index, total: spreads.length, title: entry.problem.title };
}

beforeEach(() => {
  window.history.replaceState(null, '', '/learn/scenes');
  seedSceneBookVolumesForTests(SCENE_BOOK_TOPICS);
});

describe('Scene Book deep links under a slow locator', () => {
  it('lands on the linked spread instead of being rewritten to the first one', async () => {
    const target = spreadOf('arrays', 'prep-arrays-jump-game');
    window.history.replaceState(null, '', '/learn/scenes#p/prep-arrays-jump-game');

    renderSceneBook();

    expect(await screen.findByRole('region', { name: `${target.title} scene page` })).toBeTruthy();
    expect(await screen.findByText(`${target.index + 1} / ${target.total}`)).toBeTruthy();
    // The rewrite must not have fired while the locate was in flight.
    expect(decodeURIComponent(window.location.hash)).toBe('#p/prep-arrays-jump-game');
  });

  it('opens a link into another volume rather than stalling on Loading volume', async () => {
    const target = spreadOf('dp', 'climbing-stairs');
    window.history.replaceState(null, '', '/learn/scenes#p/climbing-stairs');

    renderSceneBook();

    // The old code queued arrays→dp→arrays in one updater, leaving entries null
    // with no load in flight — the footer sat on "Loading volume" forever.
    expect(await screen.findByRole('region', { name: `${target.title} scene page` })).toBeTruthy();
    expect(await screen.findByText(`${target.index + 1} / ${target.total}`)).toBeTruthy();
    expect(screen.queryByText('Loading volume')).toBeNull();
    // The rewrite must also stay quiet across the volume swap — the link is
    // not landed until the NEW volume is on screen, not when it is scheduled.
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(decodeURIComponent(window.location.hash)).toBe('#p/climbing-stairs');
  });

  it('still canonicalises the hash once an unknown target settles', async () => {
    window.history.replaceState(null, '', '/learn/scenes#p/not-a-problem');

    renderSceneBook();

    await screen.findByRole('region', { name: 'Unsorted Two Sum scene page' });
    await waitFor(() => {
      expect(decodeURIComponent(window.location.hash)).toBe('#p/prep-arrays-two-sum');
    });
  });
});
