/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import math from '@linearbits/course-math';
import {
  authoringCatalog as staticCatalog,
  buildCatalogWithMath,
} from '@/plugins/authoringCatalog.testSupport';
import type { SceneBookEntry } from '@/surfaces/learning/learn/scenes/sceneBookTypes';
import {
  FRONT_SCENE_ID,
  readPinnedDefaultScene,
  readSceneReaction,
  resetScenePreferencesForTests,
  setPinnedDefaultScene,
  setSceneReaction,
} from '@/store/persistence/scenePreferences';
import { readSceneChoice, resetSceneChoicesForTests } from '@/store/user-prefs/sceneChoicePrefs';
import {
  IllustrationPhotoGallery,
  SCENE_ILLUSTRATION_AUTOPLAY_MS,
} from './IllustrationPhotoGallery';
import type { ProblemStudioMemory } from './problemStudioMemory';

const sceneGate = vi.hoisted(() => ({
  allowed: false,
  enabled: false,
  resolved: true,
  reducedMotion: false,
  canMark: true,
  needsSignIn: false,
  pending: false,
  requireAccount: vi.fn(() => false),
  loadSceneBookEntry: vi.fn(),
}));

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({
    canMark: sceneGate.canMark,
    hideForGuest: false,
    needsSignIn: sceneGate.needsSignIn,
    pending: sceneGate.pending,
    requireAccount: sceneGate.requireAccount,
  }),
}));

vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  PROBLEM_SCENES: 'problem_scenes',
  usePremiumFeature: () => ({
    allowed: sceneGate.allowed,
    loading: false,
    resolved: sceneGate.resolved,
    minPlan: 'pro',
    sessionExpired: false,
  }),
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: () => sceneGate.enabled,
}));

vi.mock('@/lib/utils/useReducedMotion', () => ({
  useReducedMotion: () => sceneGate.reducedMotion,
}));

vi.mock('@/surfaces/learning/learn/scenes/sceneRecallLoader', () => ({
  loadSceneBookEntry: sceneGate.loadSceneBookEntry,
}));

const reactionGate = vi.hoisted(() => ({
  signedIn: false,
  impersonating: false,
  profile: null as null | {
    email: string;
    admin_role: string;
    admin_modules?: Record<string, string>;
  },
  openAuthDialog: vi.fn(),
  fetchContentReaction: vi.fn(),
  setContentReaction: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    reactionGate.signedIn || reactionGate.profile
      ? {
          userId: reactionGate.signedIn ? 'user-1' : null,
          isAnonymous: !reactionGate.signedIn,
          impersonating: reactionGate.impersonating,
          identityEpoch: 1,
          profile: reactionGate.profile,
        }
      : null,
}));

const adminSceneGate = vi.hoisted(() => ({
  readPlatformSceneDefaultVersion: vi.fn(),
  setPlatformSceneDefault: vi.fn(),
}));

vi.mock('@/surfaces/learning/learn/operator/platformSceneDefaultApi', () => ({
  readPlatformSceneDefaultVersion: adminSceneGate.readPlatformSceneDefaultVersion,
  setPlatformSceneDefault: adminSceneGate.setPlatformSceneDefault,
}));

vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => reactionGate.openAuthDialog(...args),
}));

vi.mock('@/platform/api/learningApi', async () => {
  const actual = await vi.importActual<typeof import('@/platform/api/learningApi')>(
    '@/platform/api/learningApi',
  );
  return {
    ...actual,
    fetchContentReaction: (...args: unknown[]) => reactionGate.fetchContentReaction(...args),
    setContentReaction: (...args: unknown[]) => reactionGate.setContentReaction(...args),
  };
});

vi.mock('@/surfaces/learning/learn/scenes/sceneArtwork', () => ({
  SceneArtwork: ({
    sample,
    className = '',
  }: {
    sample: { id: string; title: string };
    className?: string;
  }) => <span className={className} data-testid={`scene-art-${sample.id}`} />,
}));

const heapSortEntry = {
  problem: {
    id: 'heap-sort',
    family: 'enumeration',
    title: 'Heap Sort',
    invariant: 'Every call records one finished subset.',
    steps: ['Choose', 'Explore', 'Undo'],
    mnemonic: 'Record at every landing.',
    pitfall: 'Do not retain the live path.',
    edgeCases: ['The empty subset is valid.'],
    timeComplexity: 'O(n · 2^n)',
    spaceComplexity: 'O(n)',
    studioItemId: 'imp-26-heap-sort',
  },
  eyebrow: 'Every landing is an answer',
  method: 'Start-index recursion',
  accent: 'ice',
  requiredMotifIds: [],
  samples: [
    {
      id: 'heap-sort-three-doors',
      title: 'Three Doors',
      trigger: 'Take nums[i]',
      story: 'Three branches leave the root.',
      art: { kind: 'drawn', spec: { archetype: 'binary-tree', caption: '', values: [] } },
      motifIds: [],
    },
    {
      id: 'heap-sort-eight-landings',
      title: 'Eight Landings',
      trigger: 'Record before the loop',
      story: 'Every node is an answer.',
      art: { kind: 'drawn', spec: { archetype: 'layers', caption: '', values: [] } },
      motifIds: [],
    },
    {
      id: 'heap-sort-one-slice-eight-rows',
      title: 'One Slice, Eight Rows',
      trigger: 'Copy the path',
      story: 'Every answer needs its own copy.',
      art: { kind: 'drawn', spec: { archetype: 'cubbies', caption: '', values: [] } },
      motifIds: [],
    },
  ],
} satisfies SceneBookEntry;

const twoSumSortedEntry = {
  ...heapSortEntry,
  problem: {
    ...heapSortEntry.problem,
    id: 'two-sum-sorted',
    family: 'two-pointers',
    title: 'Sorted Two Sum',
    studioItemId: 'two-sum-sorted',
  },
  eyebrow: 'Sorted input',
  method: 'Two pointers · squeeze inward',
  samples: [
    {
      ...heapSortEntry.samples[0]!,
      id: 'pointer-penguins',
      title: 'Pointer Penguins',
    },
    {
      ...heapSortEntry.samples[1]!,
      id: 'lighthouse-pair',
      title: 'Lighthouse Penguins',
    },
    {
      ...heapSortEntry.samples[2]!,
      id: 'penguin-stone-squeeze',
      title: 'Penguin Stone Squeeze',
    },
  ],
} satisfies SceneBookEntry;

function fixtureMemory(
  id: string,
  sceneTitle: string,
  visual: ProblemStudioMemory['visual'],
): ProblemStudioMemory {
  return {
    id,
    hubId: 'memory-hub',
    sourceLabel: 'Memory Hub',
    familyTitle: 'Test',
    sceneTitle,
    storyLocation: 'Test room',
    recognitionCue: 'Recognize input',
    invariant: 'Keep the valid range',
    moves: ['Compare', 'Move', 'Stop'],
    anchor: 'A visual anchor',
    story: 'A focused story',
    storyEncoding: 'visual cue',
    edgeChecks: [],
    pitfall: 'Wrong move',
    contrast: 'Alternative',
    visual,
  };
}

beforeEach(() => {
  sceneGate.allowed = false;
  sceneGate.enabled = false;
  sceneGate.resolved = true;
  sceneGate.reducedMotion = false;
  sceneGate.canMark = true;
  sceneGate.needsSignIn = false;
  sceneGate.pending = false;
  sceneGate.requireAccount.mockClear();
  sceneGate.loadSceneBookEntry.mockReset();
  reactionGate.signedIn = false;
  reactionGate.impersonating = false;
  reactionGate.profile = null;
  reactionGate.openAuthDialog.mockReset();
  reactionGate.fetchContentReaction.mockReset();
  reactionGate.setContentReaction.mockReset();
  adminSceneGate.readPlatformSceneDefaultVersion.mockReset();
  adminSceneGate.setPlatformSceneDefault.mockReset();
  reactionGate.fetchContentReaction.mockReturnValue(new Promise(() => {}));
  localStorage.clear();
  resetSceneChoicesForTests();
  resetScenePreferencesForTests();
});

describe('IllustrationPhotoGallery', () => {
  const mathCatalog = buildCatalogWithMath();
  it.each(math.problems ?? [])(
    'shows the worked mathematics example for $meta.id',
    ({ meta, study }) => {
      const item = mathCatalog.getItem(meta.id);
      expect(item).toBeDefined();
      const sample = study?.brief?.example;
      const { container } = render(<IllustrationPhotoGallery item={item!} input={sample} />);
      const front = container.querySelector('[data-front-scene] svg.practice-example');
      expect(front?.querySelector('title')?.textContent).toContain(
        `Output ${sample?.stdout.trim()}`,
      );
    },
  );

  it('shows no gallery when its only illustration was selected for removal', () => {
    const item = staticCatalog.getItem('binary-search');
    expect(item).toBeDefined();
    render(<IllustrationPhotoGallery item={item!} input={{ nums: [1, 2, 3] }} />);
    expect(document.querySelector('[data-illustration-photo-gallery]')).toBeNull();
  });

  it('removes a selected front while keeping its unselected Scene Book plates', async () => {
    const item = staticCatalog.getItem('binary-search');
    expect(item).toBeDefined();
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue({
      ...heapSortEntry,
      problem: { ...heapSortEntry.problem, id: 'binary-search', title: item!.title },
      samples: [heapSortEntry.samples[0]],
    });

    render(<IllustrationPhotoGallery item={item!} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 1 of 1: Three Doors')).toBeTruthy();
    expect(document.querySelector('[data-front-scene]')).toBeNull();
    expect(await screen.findByTestId('scene-art-heap-sort-three-doors')).toBeTruthy();
  });

  it('shows one Scene Book widget with the problem illustration as its front scene', () => {
    const item = staticCatalog.getItem('two-sum-sorted');
    expect(item).toBeDefined();
    render(<IllustrationPhotoGallery item={item!} input={{ nums: [5, 2, 8, 1, 9, 3] }} />);

    const gallery = document.querySelector('[data-illustration-photo-gallery]');
    expect(gallery).toBeTruthy();
    expect(document.querySelector('.problem-depiction')).toBeTruthy();
    expect(document.querySelector('.algorithm-step__photo-header')).toBeNull();
    expect(document.querySelector('[data-scene-book-gallery]')).toBeTruthy();
    expect(document.querySelector('.problem-illustration-card')).toBeNull();
    expect(screen.getByLabelText(/Illustration 1 of 1: .* problem illustration/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pause illustrations' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Play illustrations' })).toBeNull();
    expect(sceneGate.loadSceneBookEntry).not.toHaveBeenCalled();
  });

  it('uses a front-only Scene Book for problems without authored scene art', () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = {
      ...base!,
      id: 'unmapped-scene-book-problem',
      pluginId: 'unmapped-scene-book-problem',
      title: 'Unmapped Problem',
    };

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);

    expect(
      screen.getByLabelText('Illustration 1 of 1: Unmapped Problem problem illustration'),
    ).toBeTruthy();
    expect(document.querySelector('[data-scene-book-gallery]')).toBeTruthy();
    expect(document.querySelector('.problem-illustration-card')).toBeNull();
    expect(sceneGate.loadSceneBookEntry).not.toHaveBeenCalled();
  });

  it('only scrubs the gallery that holds focus, and never steals focus', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);
    const outside = document.createElement('input');
    document.body.append(outside);
    outside.focus();

    render(<IllustrationPhotoGallery item={item} input={{ nums: [5, 2, 8, 1, 9, 3] }} />);
    await screen.findByLabelText('Illustration 2 of 4: Three Doors');

    // Mounting must not pull focus away from whatever the learner was using.
    expect(document.activeElement).toBe(outside);

    // An arrow key aimed elsewhere must reach its own handler: the gallery used to
    // swallow arrows app-wide from a capture-phase window listener.
    const outsideKey = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      bubbles: true,
      cancelable: true,
    });
    outside.dispatchEvent(outsideKey);
    expect(outsideKey.defaultPrevented).toBe(false);

    const gallery = await screen.findByLabelText('Heap Sort Scene Book illustration gallery');
    gallery!.focus();
    const insideKey = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      bubbles: true,
      cancelable: true,
    });
    await act(async () => {
      gallery!.dispatchEvent(insideKey);
    });
    expect(insideKey.defaultPrevented).toBe(true);
    await waitFor(() => {
      expect(screen.getByLabelText('Illustration 3 of 4: Eight Landings')).toBeTruthy();
    });

    outside.remove();
  });

  it('stays on the front scene when the Scene Book returns no extra plates', async () => {
    const item = staticCatalog.getItem('two-sum-sorted');
    expect(item).toBeDefined();
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(null);

    render(<IllustrationPhotoGallery item={item!} input={{ nums: [1, 2, 3] }} />);

    expect(document.querySelector('.problem-depiction')).toBeNull();
    await waitFor(() => {
      expect(sceneGate.loadSceneBookEntry).toHaveBeenCalled();
      expect(document.querySelector('.problem-depiction')).toBeTruthy();
    });
    expect(screen.getByLabelText(/Illustration 1 of 1: .* problem illustration/)).toBeTruthy();
    expect(screen.queryByTestId(/scene-art-/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next illustration' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pause illustrations' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Show all .* illustrations/ })).toBeNull();
  });

  it('does not load Scene Book content when entitlement exists but the feature is off', () => {
    const item = staticCatalog.getItem('two-sum-sorted');
    expect(item).toBeDefined();
    sceneGate.allowed = true;

    render(<IllustrationPhotoGallery item={item!} input={{ nums: [1, 2, 3] }} />);

    expect(document.querySelector('.problem-depiction')).toBeTruthy();
    expect(screen.getByLabelText(/Illustration 1 of 1: .* problem illustration/)).toBeTruthy();
    expect(screen.queryByTestId(/scene-art-/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next illustration' })).toBeNull();
    expect(sceneGate.loadSceneBookEntry).not.toHaveBeenCalled();
  });

  it('loads Scene Book plates when the scenes flag is on, without waiting on Pro', async () => {
    const item = staticCatalog.getItem('two-sum-sorted');
    expect(item).toBeDefined();
    sceneGate.enabled = true;
    sceneGate.resolved = false;
    sceneGate.allowed = false;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);
    const sceneItem = {
      ...item!,
      id: 'imp-26-heap-sort',
      pluginId: 'heap-sort',
      title: 'Heap Sort',
    };

    render(<IllustrationPhotoGallery item={sceneItem} input={{ nums: [1, 2, 3] }} />);

    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    expect(screen.getByTestId('scene-art-heap-sort-three-doors')).toBeTruthy();
    expect(document.querySelector('.problem-depiction')).toBeNull();
    expect(screen.getByRole('button', { name: 'Next illustration' })).toBeTruthy();
    expect(sceneGate.loadSceneBookEntry).toHaveBeenCalledTimes(1);
  });

  it('shows all illustrations in a dialog and keeps withheld artwork hidden', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue({
      ...heapSortEntry,
      samples: [
        ...heapSortEntry.samples.slice(0, 2),
        { ...heapSortEntry.samples[2]!, locked: true },
      ],
    } satisfies SceneBookEntry);

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    const trigger = screen.getByRole('button', { name: 'Show all 4 illustrations' });
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'All illustrations for Heap Sort' });
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Close all illustrations' }),
    );
    expect(dialog.querySelectorAll('.illustration-photo-gallery__overview-card')).toHaveLength(4);
    expect(
      screen
        .getByRole('button', {
          name: 'Show illustration 4: One Slice, Eight Rows (locked)',
        })
        .querySelector('[data-testid="scene-art-heap-sort-one-slice-eight-rows"]'),
    ).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show illustration 3: Eight Landings' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByLabelText('Illustration 3 of 4: Eight Landings')).toBeTruthy();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('loads every entitled Scene Book illustration through the pluginId fallback', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = {
      ...base!,
      id: 'unmapped-gallery-test-item',
      pluginId: 'heap-sort',
      title: 'Heap Sort',
    };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);

    const { unmount } = render(
      <IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />,
    );

    expect(screen.getByLabelText(/Illustration 1 of 1: .* problem illustration/)).toBeTruthy();
    expect(document.querySelector('.problem-depiction')).toBeNull();
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    expect(sceneGate.loadSceneBookEntry).toHaveBeenCalledWith('heap-sort', expect.anything());
    expect(screen.getByTestId('scene-art-heap-sort-three-doors')).toBeTruthy();
    expect(document.querySelector('.problem-depiction')).toBeNull();
    expect(document.querySelector('.illustration-photo-gallery__scene-filmstrip')).toBeNull();
    expect(document.querySelector('.illustration-photo-gallery__scene-caption')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next illustration' }));
    expect(screen.getByLabelText('Illustration 3 of 4: Eight Landings')).toBeTruthy();
    expect(screen.getByTestId('scene-art-heap-sort-eight-landings')).toBeTruthy();
    expect(readSceneChoice('heap-sort')).toBe('heap-sort-eight-landings');

    unmount();
    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);

    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    expect(readSceneChoice('heap-sort')).toBe('heap-sort-eight-landings');
    expect(screen.getByTestId('scene-art-heap-sort-three-doors')).toBeTruthy();
    expect(document.querySelector('.problem-depiction')).toBeNull();
  });

  it('keeps an unselected front when all three extra images were selected', async () => {
    const item = staticCatalog.getItem('two-sum-sorted');
    expect(item).toBeDefined();
    const memory = fixtureMemory('two-sum-sorted', 'Squeezing rail guards', {
      kind: 'array',
      problemId: 'two-sum-sorted',
    });
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(twoSumSortedEntry);

    render(
      <IllustrationPhotoGallery
        item={item!}
        input={{ numbers: [2, 4, 7, 11], target: 13 }}
        memory={memory}
      />,
    );

    expect(await screen.findByLabelText(`Illustration 1 of 1: ${memory.sceneTitle}`)).toBeTruthy();
    await waitFor(() => {
      expect(document.querySelector('[data-front-scene] [data-memory-scene]')).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: 'Next illustration' })).toBeNull();
    expect(sceneGate.loadSceneBookEntry).toHaveBeenCalledWith('two-sum-sorted', expect.anything());
  });

  it('steps from the first drawn plate into the next Scene Book plate', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = {
      ...base!,
      id: 'imp-26-heap-sort',
      pluginId: 'heap-sort',
      title: 'Heap Sort',
    };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);
    const { rerender } = render(
      <IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />,
    );
    await screen.findByLabelText('Illustration 2 of 4: Three Doors');

    const gallery = screen.getByLabelText('Heap Sort Scene Book illustration gallery');
    expect(document.querySelector('.problem-depiction')).toBeNull();
    gallery.focus();
    await act(async () => {
      gallery.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
      );
    });

    await waitFor(() => {
      expect(screen.getByLabelText('Illustration 3 of 4: Eight Landings')).toBeTruthy();
      expect(readSceneChoice('heap-sort')).toBe('heap-sort-eight-landings');
    });

    sceneGate.allowed = false;
    sceneGate.enabled = false;
    rerender(<IllustrationPhotoGallery item={base!} input={{ nums: [1, 2, 3] }} />);

    expect(screen.getByLabelText(/Illustration 1 of 1: .* problem illustration/)).toBeTruthy();
  });

  it('keeps the front scene when the gated entry is unavailable', async () => {
    const item = staticCatalog.getItem('two-sum-sorted');
    expect(item).toBeDefined();
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(null);

    render(<IllustrationPhotoGallery item={item!} input={{ nums: [1, 3, 5, 7] }} />);

    await waitFor(() => {
      expect(screen.getByLabelText(/Illustration 1 of 1: .* problem illustration/)).toBeTruthy();
    });
    expect(document.querySelector('[data-scene-book-gallery]')).toBeTruthy();
    expect(document.querySelector('.problem-illustration-card')).toBeNull();
  });

  it('stays on the current plate until the learner presses Space', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = {
      ...base!,
      id: 'imp-26-heap-sort',
      pluginId: 'heap-sort',
      title: 'Heap Sort',
    };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);

    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    expect(document.querySelector('.problem-depiction')).toBeNull();
    const gallery = screen.getByLabelText('Heap Sort Scene Book illustration gallery');
    expect(screen.queryByRole('button', { name: 'Play illustrations' })).toBeNull();
    expect(document.querySelector('[data-scene-gallery-playing]')).toBeNull();

    vi.useFakeTimers();
    try {
      await act(async () => {
        vi.advanceTimersByTime(SCENE_ILLUSTRATION_AUTOPLAY_MS * 2);
      });
      expect(screen.getByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();

      fireEvent.keyDown(gallery, { key: ' ' });
      await act(async () => {
        vi.advanceTimersByTime(SCENE_ILLUSTRATION_AUTOPLAY_MS);
      });
      expect(screen.getByLabelText('Illustration 3 of 4: Eight Landings')).toBeTruthy();

      fireEvent.keyDown(gallery, { key: ' ' });
      expect(document.querySelector('[data-scene-gallery-playing]')).toBeNull();
      await act(async () => {
        vi.advanceTimersByTime(SCENE_ILLUSTRATION_AUTOPLAY_MS * 2);
      });
      expect(screen.getByLabelText('Illustration 3 of 4: Eight Landings')).toBeTruthy();

      fireEvent.keyDown(gallery, { key: ' ' });
      await act(async () => {
        vi.advanceTimersByTime(SCENE_ILLUSTRATION_AUTOPLAY_MS);
      });
      expect(screen.getByLabelText('Illustration 4 of 4: One Slice, Eight Rows')).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Previous illustration' }));
      expect(screen.getByLabelText('Illustration 3 of 4: Eight Landings')).toBeTruthy();
      await act(async () => {
        vi.advanceTimersByTime(SCENE_ILLUSTRATION_AUTOPLAY_MS);
      });
      expect(screen.getByLabelText('Illustration 4 of 4: One Slice, Eight Rows')).toBeTruthy();
      await act(async () => {
        vi.advanceTimersByTime(SCENE_ILLUSTRATION_AUTOPLAY_MS);
      });
      expect(
        screen.getByLabelText('Illustration 1 of 4: Heap Sort problem illustration'),
      ).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('holds the current plate while the gallery is scrolled out of view', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);
    let report: ((visible: boolean) => void) | undefined;
    class FakeObserver {
      private readonly callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
      }
      observe() {
        report = (visible) =>
          this.callback(
            [
              {
                isIntersecting: visible,
                intersectionRatio: visible ? 1 : 0,
              } as IntersectionObserverEntry,
            ],
            this as unknown as IntersectionObserver,
          );
      }
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    try {
      render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
      expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
      fireEvent.keyDown(screen.getByLabelText('Heap Sort Scene Book illustration gallery'), {
        key: ' ',
      });
      expect(document.querySelector('[data-scene-gallery-playing]')).toBeTruthy();
      act(() => report?.(false));
      expect(document.querySelector('[data-scene-gallery-playing]')).toBeNull();

      vi.useFakeTimers();
      await act(async () => {
        vi.advanceTimersByTime(SCENE_ILLUSTRATION_AUTOPLAY_MS * 2);
      });
      expect(screen.getByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();

      act(() => report?.(true));
      await act(async () => {
        vi.advanceTimersByTime(SCENE_ILLUSTRATION_AUTOPLAY_MS);
      });
      expect(screen.getByLabelText('Illustration 3 of 4: Eight Landings')).toBeTruthy();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('watches visibility for a gallery that first rendered empty while its plates loaded', async () => {
    // binary-search has no front scene, so the gallery renders nothing until the
    // Scene Book entry lands: the observer has to attach to the late section.
    const item = staticCatalog.getItem('binary-search');
    expect(item).toBeDefined();
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue({
      ...heapSortEntry,
      problem: { ...heapSortEntry.problem, id: 'binary-search', title: item!.title },
    });
    const observed: Element[] = [];
    let report: ((visible: boolean) => void) | undefined;
    class FakeObserver {
      private readonly callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
      }
      observe(node: Element) {
        observed.push(node);
        report = (visible) =>
          this.callback(
            [
              {
                isIntersecting: visible,
                intersectionRatio: visible ? 1 : 0,
              } as IntersectionObserverEntry,
            ],
            this as unknown as IntersectionObserver,
          );
      }
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    try {
      render(<IllustrationPhotoGallery item={item!} input={{ nums: [1, 2, 3] }} />);
      expect(await screen.findByLabelText('Illustration 1 of 3: Three Doors')).toBeTruthy();
      const gallery = document.querySelector('[data-illustration-photo-gallery]');
      expect(gallery).toBeTruthy();
      expect(observed).toContain(gallery);

      fireEvent.keyDown(gallery!, { key: ' ' });
      expect(document.querySelector('[data-scene-gallery-playing]')).toBeTruthy();
      act(() => report?.(false));
      expect(document.querySelector('[data-scene-gallery-playing]')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('holds the current plate while the pointer rests on the gallery', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);

    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    const gallery = document.querySelector('[data-scene-book-gallery]') as HTMLElement;
    fireEvent.keyDown(gallery, { key: ' ' });

    vi.useFakeTimers();
    try {
      fireEvent.pointerEnter(gallery);
      expect(document.querySelector('[data-scene-gallery-advancing]')).toBeNull();
      expect(document.querySelector('[data-scene-gallery-playing]')).toBeTruthy();
      await act(async () => {
        vi.advanceTimersByTime(SCENE_ILLUSTRATION_AUTOPLAY_MS * 2);
      });
      expect(screen.getByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();

      fireEvent.pointerLeave(gallery);
      expect(document.querySelector('[data-scene-gallery-advancing]')).toBeTruthy();
      await act(async () => {
        vi.advanceTimersByTime(SCENE_ILLUSTRATION_AUTOPLAY_MS);
      });
      expect(screen.getByLabelText('Illustration 3 of 4: Eight Landings')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('stays still when reduced motion is on until the learner presses Space', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = {
      ...base!,
      id: 'imp-26-heap-sort',
      pluginId: 'heap-sort',
      title: 'Heap Sort',
    };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.reducedMotion = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);

    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    const gallery = screen.getByLabelText('Heap Sort Scene Book illustration gallery');
    expect(screen.queryByRole('button', { name: 'Play illustrations' })).toBeNull();
    expect(document.querySelector('[data-scene-gallery-playing]')).toBeNull();

    vi.useFakeTimers();
    try {
      fireEvent.keyDown(gallery, { key: ' ' });
      expect(document.querySelector('[data-scene-gallery-playing]')).toBeTruthy();
      await act(async () => {
        vi.advanceTimersByTime(SCENE_ILLUSTRATION_AUTOPLAY_MS);
      });
      expect(screen.getByLabelText('Illustration 3 of 4: Eight Landings')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('toggles autoplay with Space when the gallery itself holds focus', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = {
      ...base!,
      id: 'imp-26-heap-sort',
      pluginId: 'heap-sort',
      title: 'Heap Sort',
    };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);

    const gallery = await screen.findByLabelText('Heap Sort Scene Book illustration gallery');
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    expect(gallery.getAttribute('aria-keyshortcuts')).toBe('Space');
    expect(screen.queryByRole('button', { name: 'Play illustrations' })).toBeNull();
    gallery.focus();
    fireEvent.keyDown(gallery, { key: ' ' });
    expect(document.querySelector('[data-scene-gallery-playing]')).toBeTruthy();

    fireEvent.keyDown(screen.getByRole('button', { name: 'Next illustration' }), { key: ' ' });
    expect(document.querySelector('[data-scene-gallery-playing]')).toBeTruthy();
  });

  it('lets an entitled learner retry a transient scene load failure', async () => {
    const item = staticCatalog.getItem('two-sum-sorted');
    expect(item).toBeDefined();
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry
      .mockRejectedValueOnce(new Error('temporary outage'))
      .mockResolvedValueOnce(heapSortEntry);

    render(<IllustrationPhotoGallery item={item!} input={{ nums: [1, 3, 5, 7] }} />);

    const retry = await screen.findByRole('button', { name: 'Retry' });
    expect(document.querySelector('.problem-depiction')).toBeTruthy();
    fireEvent.click(retry);

    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    expect(document.querySelector('.problem-depiction')).toBeNull();
    expect(sceneGate.loadSceneBookEntry).toHaveBeenCalledTimes(2);
  });

  it('omits the selected encoded-strings front even when its memory drawing is available', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = {
      ...base!,
      id: 'imp-57-check-if-an-original-string-exists-given-two-enc',
      pluginId: 'imp-57-check-if-an-original-string-exists-given-two-enc',
      title: 'Check if An Original String Exists Given Two Encoded Strings',
    };
    const memory = fixtureMemory(item.id, 'Encoded string loom', {
      kind: 'dp',
      visualKind: 'loom',
    });
    expect(memory.visual).toMatchObject({ kind: 'dp', visualKind: 'loom' });
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue({
      ...heapSortEntry,
      problem: {
        ...heapSortEntry.problem,
        id: item!.id,
        title: item!.title,
        studioItemId: item!.id,
      },
      samples: [
        {
          ...heapSortEntry.samples[0]!,
          id: 'encoded-two-eats-the-ees',
          title: 'Two Eats The Ees',
        },
      ],
    });

    render(
      <IllustrationPhotoGallery item={item!} input={{ s1: 'l2t', s2: 'leet' }} memory={memory} />,
    );

    expect(await screen.findByLabelText('Illustration 1 of 1: Two Eats The Ees')).toBeTruthy();
    expect(document.querySelector('[data-front-scene]')).toBeNull();
    expect(document.querySelector('[data-dp-memory-scene="loom"]')).toBeNull();
    expect(document.querySelector('.problem-depiction')).toBeNull();
    expect(screen.queryByText(/scan one position, preserve the invariant/i)).toBeNull();
  });

  it('opens encoded-strings on its first remaining plate without the selected front', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = {
      ...base!,
      id: 'imp-57-check-if-an-original-string-exists-given-two-enc',
      pluginId: 'imp-57-check-if-an-original-string-exists-given-two-enc',
      title: 'Check if An Original String Exists Given Two Encoded Strings',
    };
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue({
      ...heapSortEntry,
      problem: {
        ...heapSortEntry.problem,
        id: item.id,
        title: item.title,
        studioItemId: item.id,
      },
      samples: [
        {
          ...heapSortEntry.samples[0]!,
          id: 'encoded-two-eats-the-ees',
          title: 'Two Eats The Ees',
        },
        {
          ...heapSortEntry.samples[1]!,
          id: 'encoded-three-booths',
          title: 'Three Booths',
        },
        {
          ...heapSortEntry.samples[2]!,
          id: 'encoded-a2-is-exactly-three',
          title: 'A2 Is Exactly Three',
        },
      ],
    });

    render(<IllustrationPhotoGallery item={item} input={{ s1: 'ab', s2: 'a2' }} />);

    expect(await screen.findByLabelText('Illustration 1 of 3: Two Eats The Ees')).toBeTruthy();
    expect(screen.getByTestId('scene-art-encoded-two-eats-the-ees')).toBeTruthy();
    expect(document.querySelector('.problem-depiction')).toBeNull();
    expect(screen.queryByText(/scan one position, preserve the invariant/i)).toBeNull();
    expect(screen.queryByText('A2 Is Exactly Three')).toBeNull();

    expect(screen.getByRole('button', { name: 'Previous illustration' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(document.querySelector('[data-front-scene]')).toBeNull();
  });

  it('shows a guest no reaction chips and no totals: there is no vote to cast', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue({
      ...heapSortEntry,
      samples: [
        { ...heapSortEntry.samples[0], reactionCounts: { 'over-the-top': 2 } },
        ...heapSortEntry.samples.slice(1),
      ],
    });

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();

    expect(document.querySelector('.illustration-photo-gallery__scene-reactions')).toBeNull();
    expect(screen.queryByRole('button', { name: /Over the Top/i })).toBeNull();
    expect(reactionGate.openAuthDialog).not.toHaveBeenCalled();
    expect(reactionGate.setContentReaction).not.toHaveBeenCalled();
    expect(readSceneReaction('heap-sort', 'heap-sort-three-doors')).toBeUndefined();
  });

  it('lets a signed-in learner toggle recall reactions on the active scene', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);
    reactionGate.signedIn = true;
    const counts = { 'locks-in': 0, 'over-the-top': 0, 'hard-to-picture': 0 };
    let mine: 'locks-in' | 'over-the-top' | 'hard-to-picture' | null = null;
    reactionGate.setContentReaction.mockImplementation(
      async (_entityType: string, _entityId: string, reaction: keyof typeof counts) => {
        if (mine === reaction) {
          counts[reaction] = Math.max(0, counts[reaction] - 1);
          mine = null;
        } else {
          if (mine) counts[mine] = Math.max(0, counts[mine] - 1);
          counts[reaction] += 1;
          mine = reaction;
        }
        return {
          ok: true,
          status: 200,
          data: { counts: { ...counts }, score: 0, mine },
        };
      },
    );

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();

    const overTheTop = screen.getByRole('button', { name: /Over the Top/i });
    const locksIn = screen.getByRole('button', { name: /Clicks & Solid/i });
    expect(overTheTop.querySelector('svg')).toBeTruthy();
    expect(
      overTheTop.querySelector('.illustration-photo-gallery__scene-reaction-count'),
    ).toBeNull();
    expect(overTheTop.querySelector('.illustration-photo-gallery__scene-reaction-word')).toBeNull();
    expect(overTheTop.getAttribute('aria-label')).toContain('0 people');

    fireEvent.click(overTheTop);
    expect(overTheTop.getAttribute('aria-pressed')).toBe('true');
    expect(overTheTop.getAttribute('aria-label')).toContain('1 person');
    await waitFor(() => {
      expect(readSceneReaction('heap-sort', 'heap-sort-three-doors')).toBe('over-the-top');
    });

    await waitFor(() => expect(locksIn.hasAttribute('disabled')).toBe(false));
    fireEvent.click(locksIn);
    expect(locksIn.getAttribute('aria-pressed')).toBe('true');
    expect(locksIn.getAttribute('aria-label')).toContain('1 person');
    expect(overTheTop.getAttribute('aria-pressed')).toBe('false');
    expect(overTheTop.getAttribute('aria-label')).toContain('0 people');
    await waitFor(() => {
      expect(readSceneReaction('heap-sort', 'heap-sort-three-doors')).toBe('locks-in');
    });

    await waitFor(() => expect(locksIn.hasAttribute('disabled')).toBe(false));
    fireEvent.click(locksIn);
    expect(locksIn.getAttribute('aria-pressed')).toBe('false');
    expect(locksIn.getAttribute('aria-label')).toContain('0 people');
    await waitFor(() => {
      expect(readSceneReaction('heap-sort', 'heap-sort-three-doors')).toBeUndefined();
    });
  });

  it('sorts Scene Book samples by personal reaction weight and community reactionScore', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;

    const scoredEntry: SceneBookEntry = {
      ...heapSortEntry,
      samples: [
        { ...heapSortEntry.samples[0]!, reactionScore: -2 },
        { ...heapSortEntry.samples[1]!, reactionScore: 5, reactionCounts: { 'locks-in': 2 } },
        { ...heapSortEntry.samples[2]!, reactionScore: 1 },
      ],
    };
    sceneGate.loadSceneBookEntry.mockResolvedValue(scoredEntry);

    const { unmount } = render(
      <IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />,
    );
    // Eight Landings has community score +5, so it sorts first among samples (Illustration 2 of 4).
    expect(await screen.findByLabelText('Illustration 2 of 4: Eight Landings')).toBeTruthy();

    unmount();

    // If the learner gave One Slice, Eight Rows a 'locks-in' (+2) reaction and
    // Eight Landings 'over-the-top' (-1), personal reaction weight wins on next open.
    reactionGate.signedIn = true;
    setSceneReaction('heap-sort', 'heap-sort-one-slice-eight-rows', 'locks-in', 1000);
    setSceneReaction('heap-sort', 'heap-sort-eight-landings', 'over-the-top', 1001);

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: One Slice, Eight Rows')).toBeTruthy();
  });

  it('opens on the platform default illustration before reaction-ranked scenes', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue({
      ...heapSortEntry,
      platformDefaultSceneId: 'heap-sort-one-slice-eight-rows',
      samples: [
        { ...heapSortEntry.samples[0]!, reactionScore: 1 },
        { ...heapSortEntry.samples[1]!, reactionScore: 20 },
        { ...heapSortEntry.samples[2]!, reactionScore: -5 },
      ],
    } satisfies SceneBookEntry);

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: One Slice, Eight Rows')).toBeTruthy();
    expect(readPinnedDefaultScene('heap-sort')).toBeUndefined();
  });

  it('keeps a Pro personal pin ahead of the platform default illustration', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue({
      ...heapSortEntry,
      platformDefaultSceneId: 'heap-sort-one-slice-eight-rows',
    } satisfies SceneBookEntry);
    setPinnedDefaultScene('heap-sort', 'heap-sort-three-doors', 1000);

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
  });

  it('opens on the front illustration when that is the platform default', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue({
      ...heapSortEntry,
      platformDefaultSceneId: FRONT_SCENE_ID,
    } satisfies SceneBookEntry);

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(
      await screen.findByLabelText('Illustration 1 of 4: Heap Sort problem illustration'),
    ).toBeTruthy();
  });

  it('lets a Content manager set the active illustration as the platform default', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);
    reactionGate.signedIn = true;
    reactionGate.profile = {
      email: 'editor@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'manage' },
    };
    adminSceneGate.readPlatformSceneDefaultVersion.mockResolvedValue(3);
    adminSceneGate.setPlatformSceneDefault.mockResolvedValue({
      ok: true,
      status: 200,
      data: {},
    });

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next illustration' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next illustration' }));
    const defaultButton = screen.getByRole('button', {
      name: 'Set One Slice, Eight Rows as platform default illustration',
    });
    expect(defaultButton.textContent).toBe('Default');
    fireEvent.click(defaultButton);
    await waitFor(() => {
      expect(adminSceneGate.readPlatformSceneDefaultVersion).toHaveBeenCalledWith(
        'heap-sort',
        'heap-sort-one-slice-eight-rows',
        true,
      );
      expect(adminSceneGate.setPlatformSceneDefault).toHaveBeenCalledWith(
        'heap-sort',
        'heap-sort-one-slice-eight-rows',
        3,
      );
    });
    expect(readPinnedDefaultScene('heap-sort')).toBeUndefined();
    expect(await screen.findByLabelText('Illustration 2 of 4: One Slice, Eight Rows')).toBeTruthy();
    expect(
      await screen.findByRole('button', {
        name: 'One Slice, Eight Rows is the platform default illustration',
      }),
    ).toBeTruthy();
  });

  it('keeps the saved message once the refreshed entry reports the new default', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValueOnce(heapSortEntry).mockResolvedValue({
      ...heapSortEntry,
      platformDefaultSceneId: 'heap-sort-one-slice-eight-rows',
    });
    reactionGate.signedIn = true;
    reactionGate.profile = {
      email: 'editor@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'manage' },
    };
    adminSceneGate.readPlatformSceneDefaultVersion.mockResolvedValue(3);
    adminSceneGate.setPlatformSceneDefault.mockResolvedValue({ ok: true, status: 200, data: {} });

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next illustration' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next illustration' }));
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Set One Slice, Eight Rows as platform default illustration',
      }),
    );
    expect(
      await screen.findByText('One Slice, Eight Rows is now the platform default illustration.'),
    ).toBeTruthy();
    await waitFor(() => expect(sceneGate.loadSceneBookEntry.mock.calls.length).toBeGreaterThan(1));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(
      screen.getByText('One Slice, Eight Rows is now the platform default illustration.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Illustration 2 of 4: One Slice, Eight Rows')).toBeTruthy();
  });

  it('reloads the winning illustration after a concurrent default change', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry
      .mockResolvedValueOnce({ ...heapSortEntry, platformDefaultSceneId: 'heap-sort-three-doors' })
      .mockResolvedValue({ ...heapSortEntry, platformDefaultSceneId: 'heap-sort-eight-landings' });
    reactionGate.signedIn = true;
    reactionGate.profile = {
      email: 'editor@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'manage' },
    };
    adminSceneGate.readPlatformSceneDefaultVersion.mockResolvedValue(3);
    adminSceneGate.setPlatformSceneDefault.mockResolvedValue({
      ok: false,
      status: 409,
      error: 'Conflict',
    });

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next illustration' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next illustration' }));
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Set One Slice, Eight Rows as platform default illustration',
      }),
    );
    expect(
      await screen.findByText('The illustration changed elsewhere. Reload and try again.'),
    ).toBeTruthy();
    expect(await screen.findByLabelText('Illustration 2 of 4: Eight Landings')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: /One Slice, Eight Rows is the platform default/ }),
    ).toBeNull();
  });

  it('drops a default save that finishes after the reader moved to another problem', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    const next = {
      ...item,
      id: 'imp-27-heap-sort-again',
      pluginId: 'heap-sort-again',
      title: 'Heap Sort Again',
    };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockImplementation(async (entryId: string) =>
      entryId === 'heap-sort'
        ? heapSortEntry
        : { ...heapSortEntry, problem: { ...heapSortEntry.problem, id: 'heap-sort-again' } },
    );
    reactionGate.signedIn = true;
    reactionGate.profile = {
      email: 'editor@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'manage' },
    };
    adminSceneGate.readPlatformSceneDefaultVersion.mockResolvedValue(3);
    let finishSave: (value: unknown) => void = () => undefined;
    adminSceneGate.setPlatformSceneDefault.mockReturnValue(
      new Promise((resolve) => {
        finishSave = resolve;
      }),
    );

    const view = render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next illustration' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next illustration' }));
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Set One Slice, Eight Rows as platform default illustration',
      }),
    );
    await waitFor(() => expect(adminSceneGate.setPlatformSceneDefault).toHaveBeenCalled());

    view.rerender(<IllustrationPhotoGallery item={next} input={{ nums: [1, 2, 3] }} />);
    await act(async () => {
      finishSave({ ok: true, status: 200, data: {} });
      await Promise.resolve();
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText(/is now the platform default illustration/)).toBeNull();
  });

  it('supports the front illustration and hides platform controls from view-only admins', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);
    reactionGate.signedIn = true;
    reactionGate.profile = {
      email: 'editor@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'view' },
    };
    const first = render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /platform default illustration/i })).toBeNull();
    first.unmount();

    reactionGate.profile = {
      email: 'admin@linearbits.com',
      admin_role: 'owner',
    };
    adminSceneGate.readPlatformSceneDefaultVersion.mockResolvedValue(4);
    adminSceneGate.setPlatformSceneDefault.mockResolvedValue({
      ok: true,
      status: 200,
      data: {},
    });
    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous illustration' }));
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Set Heap Sort problem illustration as platform default illustration',
      }),
    );
    await waitFor(() => {
      expect(adminSceneGate.readPlatformSceneDefaultVersion).toHaveBeenCalledWith(
        'heap-sort',
        FRONT_SCENE_ID,
        true,
      );
      expect(adminSceneGate.setPlatformSceneDefault).toHaveBeenCalledWith(
        'heap-sort',
        FRONT_SCENE_ID,
        4,
      );
    });
  });

  it('hides platform default controls from legacy editors, impersonation, and signed-out sessions', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);
    reactionGate.profile = {
      email: 'editor@linearbits.com',
      admin_role: 'editor',
    };
    reactionGate.signedIn = true;

    const editor = render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /platform default illustration/i })).toBeNull();
    editor.unmount();

    reactionGate.profile = {
      email: 'admin@linearbits.com',
      admin_role: 'owner',
    };
    reactionGate.impersonating = true;

    const first = render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /platform default illustration/i })).toBeNull();
    first.unmount();

    reactionGate.impersonating = false;
    reactionGate.signedIn = false;
    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /platform default illustration/i })).toBeNull();
  });

  it('allows a Pro user to pin a default scene (or Front scene), opening on it and disabling autoplay', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.canMark = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);

    const { unmount } = render(
      <IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />,
    );
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();

    // Step to Illustration 4 of 4 (One Slice, Eight Rows) and pin it as default.
    fireEvent.click(screen.getByRole('button', { name: 'Next illustration' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next illustration' }));
    expect(screen.getByLabelText('Illustration 4 of 4: One Slice, Eight Rows')).toBeTruthy();

    const pinBtn = screen.getByRole('button', { name: 'Pin as default scene' });
    expect(pinBtn.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(pinBtn);
    expect(readPinnedDefaultScene('heap-sort')).toBe('heap-sort-one-slice-eight-rows');
    expect(readSceneChoice('heap-sort')).toBe('heap-sort-one-slice-eight-rows');
    expect(
      screen.getByRole('button', { name: 'Unpin default scene' }).getAttribute('aria-pressed'),
    ).toBe('true');
    // Autoplay is disabled once pinned.
    expect(document.querySelector('[data-scene-gallery-playing]')).toBeNull();
    expect(document.querySelector('[data-scene-gallery-pinned]')).toBeTruthy();

    unmount();

    // Re-mounting opens on the pinned default scene (sorted to first sample slot) with autoplay paused.
    const { unmount: unmountSecond } = render(
      <IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />,
    );
    expect(await screen.findByLabelText('Illustration 2 of 4: One Slice, Eight Rows')).toBeTruthy();
    expect(document.querySelector('[data-scene-gallery-playing]')).toBeNull();
    unmountSecond();

    // Pinning the Front scene opens on Illustration 1 of 4 even when drawn plates exist.
    setPinnedDefaultScene('heap-sort', FRONT_SCENE_ID, 5000);
    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    await waitFor(() => {
      expect(sceneGate.loadSceneBookEntry).toHaveBeenCalled();
    });
    expect(
      await screen.findByLabelText('Illustration 1 of 4: Heap Sort problem illustration'),
    ).toBeTruthy();
    expect(document.querySelector('[data-scene-gallery-playing]')).toBeNull();
  });

  it('prompts non-Pro users when clicking the pin default scene button', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.canMark = false;
    sceneGate.needsSignIn = false;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();

    const pinBtn = screen.getByRole('button', { name: 'Get Pro to pin default scene' });
    // The pin keeps its own glyph and carries the corner lock.
    expect(pinBtn.querySelector('.illustration-photo-gallery__glyph')).toBeTruthy();
    expect(pinBtn.querySelector('[data-pro-lock="lock"]')).toBeTruthy();
    expect((pinBtn as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(pinBtn);
    expect(sceneGate.requireAccount).toHaveBeenCalledTimes(1);
    expect(readPinnedDefaultScene('heap-sort')).toBeUndefined();
  });

  it('holds the pin lock back while the plan is still resolving', async () => {
    const base = staticCatalog.getItem('two-sum-sorted');
    expect(base).toBeDefined();
    const item = { ...base!, id: 'imp-26-heap-sort', pluginId: 'heap-sort', title: 'Heap Sort' };
    sceneGate.allowed = true;
    sceneGate.enabled = true;
    sceneGate.canMark = false;
    sceneGate.pending = true;
    sceneGate.loadSceneBookEntry.mockResolvedValue(heapSortEntry);

    render(<IllustrationPhotoGallery item={item} input={{ nums: [1, 2, 3] }} />);
    expect(await screen.findByLabelText('Illustration 2 of 4: Three Doors')).toBeTruthy();

    const pinBtn = screen.getByRole('button', { name: 'Get Pro to pin default scene' });
    expect(pinBtn.querySelector('.illustration-photo-gallery__glyph')).toBeTruthy();
    expect(pinBtn.querySelector('[data-pro-lock]')).toBeNull();
  });
});
