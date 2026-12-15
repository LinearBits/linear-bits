/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Item } from '@/content';
import { authoringCatalog as staticCatalog } from '@/plugins/authoringCatalog.testSupport';
import { SCENE_BOOK_TOPICS } from '@/surfaces/learning/learn/scenes/sceneBookData';
import { seedSceneBookVolumesForTests } from '@/surfaces/learning/learn/scenes/sceneBookVolumeLoaders';
import { UNSORTED_TWO_SUM_ID } from '@/content/unsortedTwoSumMemory';
import { resetProblemMemoryCardsForTesting } from '@/store/persistence/problemMemoryCards';
import {
  createEmptyMemorizeArrayState,
  writeMemorizeArrayState,
} from '@/store/learn/memorizeArrayState';
import { readStudioMemoryCue } from '../studioMemoryCueState';
import { readStudioMemoryScene } from '../studioMemorySceneState';
import { loadProblemStudioMemory } from '../problemStudioMemory';
import { AsideWidgetDeck, mergeReorderWithSavedOrder } from './AsideWidgetDeck';
import { __resetAsideWidgetPrefsForTests, __setAsideWidgetPrefsForTests } from './asideWidgetPrefs';
import { buildAsideWidgets } from './builtins';
import {
  buildProblemMemoryWidgets,
  PersonalMemoryCueDock,
  PROBLEM_MEMORY_WIDGET_IDS,
} from './ProblemMemoryWidgets';

const access = vi.hoisted(() => ({
  canMark: true,
  canSave: true,
  savesToAccount: true,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(() => true),
}));
const SYNCED_PRO = {
  canMark: true,
  canSave: true,
  savesToAccount: true,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
};
const FREE = { canMark: false, canSave: true, savesToAccount: false };
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));

vi.mock('@/surfaces/learning/learn/plans/PlanContext', () => ({
  usePlan: () => ({ isRunning: false }),
}));

vi.mock('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet', () => ({
  TypeAlongSnippet: ({ code }: { code: string }) => <pre data-testid="snippet">{code}</pre>,
}));

function problemItem(id: string, pluginId = id): Item {
  return {
    id,
    pluginId,
    kind: 'problem',
    title: id,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'algorithms',
    topicId: 'arrays',
    curriculumRole: 'practice',
    requiredForCompletion: false,
    skillIds: [],
    learningObjectives: [],
    contentVersion: '1',
  };
}

async function renderCueDock(item: Item) {
  const memory = await loadProblemStudioMemory(item);
  expect(memory).toBeDefined();
  render(<PersonalMemoryCueDock problemId={item.id} memory={memory!} />);
}

describe('Problem Memory Hub widgets', () => {
  beforeEach(() => {
    Object.assign(access, SYNCED_PRO);
    access.requireAccount.mockReset().mockReturnValue(true);
    writeMemorizeArrayState(createEmptyMemorizeArrayState());
    resetProblemMemoryCardsForTesting();
    __resetAsideWidgetPrefsForTests();
    seedSceneBookVolumesForTests(
      SCENE_BOOK_TOPICS.filter((topic) =>
        ['arrays', 'dp', 'binary-search', 'design'].includes(topic.id),
      ),
    );
  });

  it('enriches every covered problem and leaves unknown problems unchanged', async () => {
    const unsorted = problemItem(UNSORTED_TWO_SUM_ID);
    const sorted = problemItem('two-sum-sorted');
    const anomaly = problemItem('prep-arrays-find-duplicate-and-missing');
    const alias = problemItem('catalog-alias', UNSORTED_TWO_SUM_ID);
    expect(
      buildProblemMemoryWidgets(unsorted, await loadProblemStudioMemory(unsorted)),
    ).toHaveLength(1);
    expect(buildProblemMemoryWidgets(sorted, await loadProblemStudioMemory(sorted))).toHaveLength(
      1,
    );
    expect(buildProblemMemoryWidgets(anomaly, await loadProblemStudioMemory(anomaly))).toHaveLength(
      1,
    );
    expect(buildProblemMemoryWidgets(problemItem('not-a-memory-card'))).toEqual([]);
    expect(buildProblemMemoryWidgets(alias, await loadProblemStudioMemory(alias))).toHaveLength(1);
  });

  it('puts Scene Book first with the canonical Hub illustration as its front scene', async () => {
    const item = problemItem(UNSORTED_TWO_SUM_ID);
    const widgets = buildProblemMemoryWidgets(item, await loadProblemStudioMemory(item));
    expect(widgets.map((widget) => widget.id)).toEqual(PROBLEM_MEMORY_WIDGET_IDS);
    expect(widgets.map((widget) => widget.order)).toEqual([-40]);
    expect(widgets[0]!.title).toBe('Scene Book');

    const { container } = render(widgets[0]!.body);

    await waitFor(() => {
      expect(container.querySelector(`[data-memory-scene="${UNSORTED_TWO_SUM_ID}"]`)).toBeTruthy();
    });
    expect(container.querySelector('.two-sum-memory-scene__silhouette')).toBeNull();
    expect(container.querySelector('.two-sum-memory-scene__visual')).toBeNull();
    expect(container.querySelector('.two-sum-memory-scene__stage-rim')).toBeNull();
    expect(container.querySelector('.two-sum-memory-scene__copy')).toBeNull();
    expect(container.querySelector('.two-sum-memory-scene__anchor')).toBeNull();
    expect(container.querySelector('.two-sum-memory-scene__plinth-face')).toBeNull();
    expect(container.querySelector('[data-memory-scene-step]')).toBeNull();
    const sceneWidget = container.querySelector('[data-memory-scene-gallery]');
    expect(sceneWidget).toBeTruthy();
    expect(sceneWidget?.hasAttribute('aria-label')).toBe(false);
    expect(container.querySelector('[data-illustration-photo-gallery]')).toBeTruthy();
    expect(container.querySelector('[data-front-scene]')).toBeTruthy();
    expect(container.textContent).toContain('7 → index 0');
    expect(container.querySelector('.two-sum-memory-scene__note-dock')).toBeNull();
    expect(screen.queryByRole('button', { name: /summary note/i })).toBeNull();
  });

  it('renders one unified gallery without the old outer two-step pager', async () => {
    const item = problemItem(UNSORTED_TWO_SUM_ID);
    const { container } = render(
      buildProblemMemoryWidgets(item, await loadProblemStudioMemory(item))[0]!.body,
    );

    await waitFor(() => {
      expect(container.querySelector('[data-memory-scene]')).toBeTruthy();
    });
    expect(screen.queryByLabelText('1 / 2')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next step' })).toBeNull();
    expect(container.querySelector('[data-memory-scene-step]')).toBeNull();
    expect(container.querySelector('.two-sum-memory-scene__silhouette')).toBeNull();
    expect(container.querySelector('[data-illustration-photo-gallery]')).toBeTruthy();
    expect(container.querySelector('[data-front-scene]')).toBeTruthy();
  });

  function openMemoryCueFold() {
    fireEvent.click(screen.getByRole('button', { name: /open.*memory cue/i }));
  }

  function openMemorySceneFold() {
    fireEvent.click(
      screen.getByRole('button', { name: /create memory scene|open my memory scene/i }),
    );
  }

  it('starts folded with Cue and Create scene tabs', async () => {
    await renderCueDock(problemItem(UNSORTED_TWO_SUM_ID));

    expect(document.querySelector('.two-sum-personal-cue[data-fold="closed"]')).toBeTruthy();
    expect(document.querySelector('.two-sum-personal-cue--folded')).toBeTruthy();
    expect(screen.getByRole('button', { name: /open.*memory cue/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /create memory scene/i })).toBeTruthy();
    expect(screen.getByText('Cue')).toBeTruthy();
    expect(screen.getByText('Create scene')).toBeTruthy();

    openMemoryCueFold();
    expect(document.querySelector('.two-sum-personal-cue[data-fold="open"]')).toBeTruthy();
    expect(
      screen.getByLabelText('What will make this pattern come back under pressure?'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /close memory cue/i }));
    expect(document.querySelector('.two-sum-personal-cue[data-fold="closed"]')).toBeTruthy();
  });

  it('keeps the floating rail available after opening and closing scene', async () => {
    await renderCueDock(problemItem(UNSORTED_TWO_SUM_ID));
    openMemorySceneFold();
    expect(document.querySelector('[data-studio-memory-scene="true"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /close memory scene/i }));
    expect(document.querySelector('.two-sum-personal-cue--folded')).toBeTruthy();
    expect(screen.getByRole('button', { name: /open.*memory cue/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /create memory scene/i })).toBeTruthy();
  });

  it('opens Create scene, applies a template, and persists the scene', async () => {
    await renderCueDock(problemItem(UNSORTED_TWO_SUM_ID));
    openMemorySceneFold();

    expect(document.querySelector('[data-studio-memory-scene="true"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Dog \+ burger/ }));
    fireEvent.change(screen.getByLabelText('Scene title'), {
      target: { value: 'Ledger checkpoint' },
    });
    fireEvent.change(screen.getByLabelText('Scene note'), {
      target: { value: 'Ask the ledger before filing.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    const scene = readStudioMemoryScene(UNSORTED_TWO_SUM_ID);
    expect(scene.title).toBe('Ledger checkpoint');
    expect(scene.note).toBe('Ask the ledger before filing.');
    expect(scene.templateId).toBe('hungry-dog');
    expect(scene.shapes.some((shape) => shape.kind === 'dog')).toBe(true);
    expect(screen.getByText('Memory scene saved on this device.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dog shape' })).toBeTruthy();
  });

  it('clears a saved personal scene from the dock', async () => {
    await renderCueDock(problemItem(UNSORTED_TWO_SUM_ID));
    openMemorySceneFold();
    fireEvent.click(screen.getByRole('button', { name: /Hero \+ warning/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(readStudioMemoryScene(UNSORTED_TWO_SUM_ID).shapes.length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Clear scene' }));
    expect(readStudioMemoryScene(UNSORTED_TWO_SUM_ID).shapes).toEqual([]);
  });

  it('persists a personal cue for this problem only', async () => {
    await renderCueDock(problemItem(UNSORTED_TWO_SUM_ID));
    openMemoryCueFold();

    fireEvent.change(
      screen.getByLabelText('What will make this pattern come back under pressure?'),
      { target: { value: 'Ask the ledger before filing the ticket.' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(readStudioMemoryCue(UNSORTED_TWO_SUM_ID)).toBe(
      'Ask the ledger before filing the ticket.',
    );
    expect(screen.getByText('Personal cue saved on this device.')).toBeTruthy();
    expect(
      (
        screen.getByLabelText(
          'What will make this pattern come back under pressure?',
        ) as HTMLTextAreaElement
      ).value,
    ).toBe('Ask the ledger before filing the ticket.');
  });

  it.each([
    ['Free member', false, 'Keep it with Pro'],
    ['guest', true, 'Sign in & go Pro to keep it'],
  ])('keeps a %s cue in this browser and offers the account quietly', async (_who, guest, cta) => {
    Object.assign(access, { ...FREE, needsSignIn: guest });
    await renderCueDock(problemItem(UNSORTED_TWO_SUM_ID));
    openMemoryCueFold();

    fireEvent.change(
      screen.getByLabelText('What will make this pattern come back under pressure?'),
      { target: { value: 'Ask the ledger before filing the ticket.' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(access.requireAccount).not.toHaveBeenCalled();
    expect(readStudioMemoryCue(UNSORTED_TWO_SUM_ID)).toBe(
      'Ask the ledger before filing the ticket.',
    );
    expect(screen.getByText('Personal cue saved on this device.')).toBeTruthy();
    expect(screen.getByText('Saved in this browser, not in your account.')).toBeTruthy();
    expect(screen.getByText(cta)).toBeTruthy();
  });

  it('writes no cue and shows no upsell while identity is unsettled', async () => {
    Object.assign(access, { ...FREE, canSave: false, pending: true, planUnresolved: true });
    await renderCueDock(problemItem(UNSORTED_TWO_SUM_ID));
    openMemoryCueFold();

    const field = screen.getByLabelText('What will make this pattern come back under pressure?');
    fireEvent.change(field, { target: { value: 'Ask the ledger before filing the ticket.' } });
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(field, { key: 'Enter', metaKey: true });

    expect(access.requireAccount).not.toHaveBeenCalled();
    expect(readStudioMemoryCue(UNSORTED_TWO_SUM_ID)).toBe('');
    expect(screen.queryByText('Personal cue saved on this device.')).toBeNull();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('keeps a Free member scene in this browser without asking for Pro', async () => {
    Object.assign(access, FREE);
    await renderCueDock(problemItem(UNSORTED_TWO_SUM_ID));
    openMemorySceneFold();
    fireEvent.click(screen.getByRole('button', { name: /Dog \+ burger/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(access.requireAccount).not.toHaveBeenCalled();
    expect(readStudioMemoryScene(UNSORTED_TWO_SUM_ID).shapes.length).toBeGreaterThan(0);
    expect(screen.getByText('Memory scene saved on this device.')).toBeTruthy();
    expect(screen.queryByText(/syncing to your account/)).toBeNull();
    expect(screen.getByText('Saved in this browser, not in your account.')).toBeTruthy();
  });

  it('writes no scene and shows no upsell while identity is unsettled', async () => {
    Object.assign(access, { ...FREE, canSave: false, pending: true, planUnresolved: true });
    await renderCueDock(problemItem(UNSORTED_TWO_SUM_ID));
    openMemorySceneFold();
    fireEvent.click(screen.getByRole('button', { name: /Dog \+ burger/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(access.requireAccount).not.toHaveBeenCalled();
    expect(readStudioMemoryScene(UNSORTED_TWO_SUM_ID).shapes).toEqual([]);
    expect(screen.queryByRole('note')).toBeNull();
    // The draft stays on the canvas.
    expect(screen.getByRole('button', { name: 'Dog shape' })).toBeTruthy();
  });

  it('keys an alias cue to the current catalog problem id', async () => {
    await renderCueDock(problemItem('catalog-alias', UNSORTED_TWO_SUM_ID));
    openMemoryCueFold();

    fireEvent.change(
      screen.getByLabelText('What will make this pattern come back under pressure?'),
      { target: { value: 'Remember this alias as its own problem card.' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(readStudioMemoryCue('catalog-alias')).toBe(
      'Remember this alias as its own problem card.',
    );
    expect(readStudioMemoryCue(UNSORTED_TWO_SUM_ID)).toBe('');
  });

  it('lets you revise a saved cue in place', async () => {
    await renderCueDock(problemItem(UNSORTED_TWO_SUM_ID));
    openMemoryCueFold();

    fireEvent.change(
      screen.getByLabelText('What will make this pattern come back under pressure?'),
      { target: { value: 'First cue under pressure.' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.change(
      screen.getByLabelText('What will make this pattern come back under pressure?'),
      { target: { value: 'Revised cue under pressure.' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(readStudioMemoryCue(UNSORTED_TWO_SUM_ID)).toBe('Revised cue under pressure.');
  });

  it('renders the retained native Hub visual for two-sum-sorted', async () => {
    const itemId = 'two-sum-sorted';
    const item = staticCatalog.getItem(itemId);
    expect(item).toBeDefined();
    const memory = await loadProblemStudioMemory(item!);
    expect(memory).toBeDefined();
    const { container, unmount } = render(buildProblemMemoryWidgets(item!, memory!)[0]!.body);

    await waitFor(() => {
      expect(container.querySelector('[data-memory-scene="two-sum-sorted"]')).toBeTruthy();
    });
    unmount();
  });

  it.each(['climbing-stairs', 'lru-cache-core', 'binary-search'])(
    'starts %s at an authored sample after its front illustration is removed',
    async (itemId) => {
      const item = staticCatalog.getItem(itemId);
      expect(item).toBeDefined();
      const memory = await loadProblemStudioMemory(item!);
      expect(memory).toBeDefined();
      const { container, unmount } = render(buildProblemMemoryWidgets(item!, memory!)[0]!.body);

      await waitFor(() => {
        expect(container.querySelector('[data-scene-archetype]')).toBeTruthy();
      });
      expect(container.querySelector('[data-front-scene]')).toBeNull();
      unmount();
    },
  );

  it('leads page one even when an existing user saved the old widget order', async () => {
    __setAsideWidgetPrefsForTests({ order: ['illustrate'] });
    const item = problemItem(UNSORTED_TWO_SUM_ID);
    const memory = await loadProblemStudioMemory(item);
    expect(memory).toBeDefined();
    const widgets = buildAsideWidgets({
      item,
      illustrationInput: { nums: [2, 7, 11, 15], target: 9 },
      showLowestBit: false,
      memory: memory!,
    });

    render(<AsideWidgetDeck widgets={widgets} />);

    const pageTitles = [
      ...document.querySelectorAll('.aside-widget-deck__page .aside-widget-deck__slot'),
    ].map((node) => node.getAttribute('aria-label'));
    expect(pageTitles).toEqual(['Scene Book']);
    expect(document.querySelector('.aside-widget-deck__pinned')).toBeNull();
    expect(document.querySelector('.aside-widget-deck__transport')).toBeNull();
    expect(document.querySelector('[data-memory-scene-step]')).toBeNull();
    expect(document.querySelector('.two-sum-memory-scene__silhouette')).toBeNull();
    expect(document.querySelector('[data-illustration-photo-gallery]')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next step' })).toBeNull();

    const page = document.querySelector('.aside-widget-deck__page');
    expect(page?.className).toContain('nowheel');
    expect(page?.className).toContain('aside-widget-deck__stack');
    expect(page?.querySelectorAll('.two-sum-memory-widget').length).toBeGreaterThan(0);
    expect(page?.querySelector('.aside-widget-deck__body.overflow-y-auto')).toBeNull();
    expect(page?.querySelector('.aside-widget-deck__body.flex-1')).toBeNull();
  });

  it('stays first after widgets are reordered from a problem where memory widgets are absent', async () => {
    const globalOrder = [...PROBLEM_MEMORY_WIDGET_IDS, 'sample-code', 'lowest-bit'];
    __setAsideWidgetPrefsForTests({
      order: mergeReorderWithSavedOrder(['illustrate'], globalOrder),
    });
    const item = problemItem(UNSORTED_TWO_SUM_ID);
    const memory = await loadProblemStudioMemory(item);
    expect(memory).toBeDefined();
    const widgets = buildAsideWidgets({
      item,
      illustrationInput: { nums: [2, 7, 11, 15], target: 9 },
      showLowestBit: false,
      memory: memory!,
    });

    render(<AsideWidgetDeck widgets={widgets} />);

    const pageTitles = [
      ...document.querySelectorAll('.aside-widget-deck__page .aside-widget-deck__slot'),
    ].map((node) => node.getAttribute('aria-label'));
    expect(pageTitles).toEqual(['Scene Book']);
    expect(document.querySelector('[data-memory-scene-step]')).toBeNull();
    expect(document.querySelector('.two-sum-memory-scene__silhouette')).toBeNull();
    expect(document.querySelector('[data-illustration-photo-gallery]')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next step' })).toBeNull();
    expect(document.querySelector('.aside-widget-deck__pinned')).toBeNull();
    expect(document.querySelector('.aside-widget-deck__transport')).toBeNull();
  });

  it('stacks the memory scene and type-along as siblings instead of overlapping', async () => {
    const item = problemItem(UNSORTED_TWO_SUM_ID);
    const memory = await loadProblemStudioMemory(item);
    expect(memory).toBeDefined();
    const widgets = buildAsideWidgets({
      item,
      illustrationInput: { nums: [2, 7, 11, 15], target: 9 },
      showLowestBit: false,
      memory: memory!,
      sampleCode: { text: 'func allSubsets(a []int) [][]int { return nil }', lang: 'go' },
    });

    render(<AsideWidgetDeck widgets={widgets} />);

    const slots = [
      ...document.querySelectorAll('.aside-widget-deck__page .aside-widget-deck__slot'),
    ];
    expect(slots.map((node) => node.getAttribute('data-widget-id'))).toEqual([
      'memory-scene',
      'sample-code',
    ]);
    expect(slots[0]?.contains(slots[1]!)).toBe(false);
    expect(slots[1]?.querySelector('.two-sum-memory-scene')).toBeNull();
    expect(slots[0]?.querySelector('.problem-aside-sample-code')).toBeNull();
    expect(slots[1]?.querySelector('.problem-aside-sample-code')).toBeTruthy();
  });
});
