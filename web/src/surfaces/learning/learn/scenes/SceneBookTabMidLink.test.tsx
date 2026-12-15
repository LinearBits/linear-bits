// @vitest-environment happy-dom

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { SCENE_BOOK_TOPICS } from './sceneBookData';
import { SceneBookContent } from './SceneBookContent';
import { seedSceneBookVolumesForTests } from './sceneBookVolumeLoaders';

vi.mock('@/store/user-prefs/bookAppearancePrefs', () => ({
  useBookAppearancePrefs: () => [{ theme: 'paper', typeSize: 2 }],
}));

/**
 * A cross-volume deep link resolves in two slow steps — the locator, then the
 * linked volume. A volume tab clicked between them must win: the link is
 * abandoned and the URL follows the volume the reader chose.
 */
vi.mock('./sceneBookVolumeLoaders', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./sceneBookVolumeLoaders')>();
  return {
    ...actual,
    locateSceneBookProblem: (problemId: string) =>
      new Promise((resolve) => {
        setTimeout(() => resolve(actual.locateSceneBookProblem(problemId)), 20);
      }),
    loadSceneBookTopicEntries: (topicId: Parameters<typeof actual.loadSceneBookTopicEntries>[0]) =>
      topicId === 'dp'
        ? new Promise((resolve) => {
            setTimeout(() => resolve(actual.loadSceneBookTopicEntries(topicId)), 80);
          })
        : actual.loadSceneBookTopicEntries(topicId),
  };
});

beforeEach(() => {
  window.history.replaceState(null, '', '/learn/scenes');
  seedSceneBookVolumesForTests(SCENE_BOOK_TOPICS);
});

describe('Scene Book volume tab during a deep link', () => {
  it('abandons the link and lets the url follow the chosen volume', async () => {
    const graphs = SCENE_BOOK_TOPICS.find((topic) => topic.id === 'graphs')!;
    const graphsFirst = graphs.entries[0]!.problem;
    window.history.replaceState(null, '', '/learn/scenes#p/climbing-stairs');

    render(
      <AppHeaderProvider>
        <SceneBookContent />
      </AppHeaderProvider>,
    );

    // The locator has landed on dp and its volume is still loading.
    expect(await screen.findByText('Loading volume')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Graphs' }));

    expect(
      await screen.findByRole('region', { name: `${graphsFirst.title} scene page` }),
    ).toBeTruthy();
    await waitFor(() =>
      expect(decodeURIComponent(window.location.hash)).toBe(`#p/${graphsFirst.id}`),
    );
    // The abandoned dp volume must not pop in once it resolves.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.getByRole('region', { name: `${graphsFirst.title} scene page` })).toBeTruthy();
    expect(decodeURIComponent(window.location.hash)).toBe(`#p/${graphsFirst.id}`);
  });
});
