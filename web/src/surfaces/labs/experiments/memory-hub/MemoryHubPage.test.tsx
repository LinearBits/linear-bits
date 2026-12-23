/**
 * @vitest-environment happy-dom
 */
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render as rtlRender, screen } from '@testing-library/react';
import { Rating } from 'ts-fsrs';
import { buildCatalog } from '@/content/catalog';
import type { CourseDef } from '@/content/types';
import { MEMORY_GALLERY_TOUR_ITEM_IDS } from '@/content/publicProblemPreviewContract';
import { setLiveCatalog } from '@/content/catalogStore';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { resetBriefGuidedPrefsForTests } from '@/store/user-prefs/briefGuidedPrefs';
import {
  createEmptyMemorizeArrayState,
  readMemorizeArrayState,
  writeMemorizeArrayState,
} from '@/store/learn/memorizeArrayState';
import {
  createEmptyAlgorithmMemoryState,
  readAlgorithmMemoryState,
  writeAlgorithmMemoryState,
} from './memoryHubState';
import { algorithmMemoryFamilyFor } from '@/surfaces/learning/learn/memory-scenes/memoryHubRegistry';
import { MEMORY_HUB_ALGORITHM_IDS } from '@/surfaces/learning/learn/memory-scenes/memoryHubTypes';
import { MemoryHubPage } from './MemoryHubPage';

const { scheduleReviewRating } = vi.hoisted(() => ({
  scheduleReviewRating: vi.fn(),
}));

vi.mock('@/store/persistence/srs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/persistence/srs')>()),
  scheduleReviewRating,
}));

const tourIds = new Set<string>(MEMORY_GALLERY_TOUR_ITEM_IDS);
const tourCatalog = buildCatalog(
  authoringCatalog.courses.flatMap((course) => {
    const topics = course.topics.flatMap((topic) => {
      const items = topic.items.filter((item) => tourIds.has(item.id));
      return items.length ? [{ ...topic, items }] : [];
    });
    return topics.length ? [{ ...course, topics }] : [];
  }) as unknown as readonly CourseDef[],
);

describe('MemoryHubPage', () => {
  let runtime = createTestRuntime();
  const render = (ui: ReactElement) =>
    rtlRender(<RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>);

  beforeEach(() => {
    runtime = createTestRuntime();
    setLiveCatalog(tourCatalog, 'static', runtime);
    localStorage.clear();
    scheduleReviewRating.mockClear();
    resetBriefGuidedPrefsForTests();
    history.replaceState(null, '', '/experiments/memory-hub');
    writeMemorizeArrayState(createEmptyMemorizeArrayState());
    for (const familyId of MEMORY_HUB_ALGORITHM_IDS) {
      writeAlgorithmMemoryState(runtime, familyId, createEmptyAlgorithmMemoryState());
    }
  });

  it('presents the Array deck as a standalone experiment and hands a card to recall', () => {
    const onBack = vi.fn();
    const onRecallProblem = vi.fn();
    render(<MemoryHubPage onBack={onBack} onRecallProblem={onRecallProblem} />);

    expect(screen.getByRole('heading', { name: 'Memory Hub' })).toBeTruthy();
    expect(screen.getByText('Unsorted Two Sum')).toBeTruthy();
    expect(screen.getByText('Cue → invariant → moves → anchor')).toBeTruthy();
    expect(screen.getByTestId('memory-hub-page').classList.contains('memorize-dp-page')).toBe(true);
    expect(document.querySelectorAll('.dp-hub-card__recipe-step')).toHaveLength(4);
    expect(
      screen.getByRole('navigation', { name: 'Jump to memory district' }).children,
    ).toHaveLength(8);
    expect(screen.getByText('Card 1 of 29')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Recall card' }));
    expect(onRecallProblem).toHaveBeenCalledWith('prep-arrays-two-sum');

    fireEvent.click(screen.getByRole('button', { name: 'All experiments' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('retains the deck interactions and personal cards after extraction', () => {
    render(<MemoryHubPage onBack={vi.fn()} onRecallProblem={vi.fn()} />);

    const deck = screen.getByRole('region', { name: 'Array memory hub deck' });
    fireEvent.pointerDown(deck, { clientX: 260 });
    fireEvent.pointerUp(deck, { clientX: 120 });
    expect(screen.getByText('Sorted Two Sum')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Card title'), {
      target: { value: 'My pointer rule' },
    });
    fireEvent.change(screen.getByLabelText('What do you want to remember?'), {
      target: { value: 'Only move the boundary that can improve the answer.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add to deck' }));

    expect(screen.getByRole('heading', { name: 'My pointer rule' })).toBeTruthy();
    expect(readMemorizeArrayState().hubNotes).toMatchObject([
      {
        title: 'My pointer rule',
        body: 'Only move the boundary that can improve the answer.',
      },
    ]);
  });

  it('restores the selected Array card and keeps keyboard navigation aligned with DP', () => {
    writeMemorizeArrayState({
      ...createEmptyMemorizeArrayState(),
      lastProblem: 'two-sum-sorted',
    });
    const onRecallProblem = vi.fn();
    render(<MemoryHubPage onBack={vi.fn()} onRecallProblem={onRecallProblem} />);

    const deck = screen.getByRole('region', { name: 'Array memory hub deck' });
    expect(screen.getByText('Sorted Two Sum')).toBeTruthy();

    fireEvent.keyDown(deck, { key: 'ArrowRight' });
    expect(screen.getByText('Intersection of Two Sorted Arrays')).toBeTruthy();

    fireEvent.keyDown(deck, { key: 'ArrowLeft' });
    expect(screen.getByText('Sorted Two Sum')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Recall card' }));
    expect(onRecallProblem).toHaveBeenCalledWith('two-sum-sorted');
  });

  it('opens a nested algorithm family with reveal, swipe, Studio, and personal memory flows', () => {
    history.replaceState(null, '', '/experiments/memory-hub/sorting');
    const onOpenProblem = vi.fn();
    render(
      <MemoryHubPage onBack={vi.fn()} onRecallProblem={vi.fn()} onOpenProblem={onOpenProblem} />,
    );

    expect(screen.getByRole('heading', { name: 'Memorize Sorting' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Choose a memory hub' }).children).toHaveLength(
      12,
    );
    expect(screen.getByRole('region', { name: 'Sorting memory hub deck' })).toBeTruthy();
    expect(screen.getByText('Card 1 of 1')).toBeTruthy();

    const scene = screen.getByRole('button', {
      name: '3Sum: A penguin marshal finds one inverted pair in a scrambled parade. Activate to predict the move.',
    });
    expect(scene.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(scene);
    expect(scene.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(scene);
    expect(scene.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Open in Studio' }));
    expect(onOpenProblem).toHaveBeenCalledWith('three-sum-core');

    fireEvent.change(screen.getByLabelText('Memory title'), {
      target: { value: 'My sorting checkpoint' },
    });
    fireEvent.change(screen.getByLabelText('What should future-you remember?'), {
      target: { value: 'The invariant must survive every swap.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add to deck' }));

    expect(screen.getByRole('heading', { name: 'My sorting checkpoint' })).toBeTruthy();
    expect(readAlgorithmMemoryState(runtime, 'sorting').notes).toMatchObject([
      {
        title: 'My sorting checkpoint',
        body: 'The invariant must survive every swap.',
      },
    ]);
  });

  it('never captures a press that starts on a deck control, so its click still lands', () => {
    history.replaceState(null, '', '/experiments/memory-hub/sorting');
    render(<MemoryHubPage onBack={vi.fn()} onRecallProblem={vi.fn()} onOpenProblem={vi.fn()} />);
    const deck = screen.getByRole('region', { name: 'Sorting memory hub deck' });
    const capture = vi.fn();
    deck.setPointerCapture = capture;

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open in Studio' }), {
      pointerId: 1,
      isPrimary: true,
    });
    expect(capture).not.toHaveBeenCalled();

    fireEvent.pointerDown(deck, { pointerId: 2, isPrimary: true });
    expect(capture).toHaveBeenCalledWith(2);
  });

  it('guides Spot, Predict, Reveal with scratch circles, memory status, and one review grade', () => {
    history.replaceState(null, '', '/experiments/memory-hub/sorting');
    render(<MemoryHubPage onBack={vi.fn()} onRecallProblem={vi.fn()} />);

    const card = document.querySelector<HTMLElement>('[data-memory-hub-card="three-sum-core"]');
    if (!card) throw new Error('Missing 3Sum memory card');
    expect(card.dataset.memoryPhase).toBe('spot');
    expect(card.querySelectorAll('[data-status]')).toHaveLength(3);
    expect(document.querySelectorAll('[data-algorithm-memory-scene]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-algorithm-memory-world]')).toHaveLength(1);
    expect(screen.getByRole('region', { name: '3Sum animal hero schema' })).toBeTruthy();
    expect(screen.getByRole('img', { name: /3Sum animal-hero memory map/i })).toBeTruthy();

    const good = screen.getByRole('button', { name: 'Good Remembered' }) as HTMLButtonElement;
    expect(good.disabled).toBe(true);

    expect(card.querySelector('[data-memory-indicator="scratch-circle"]')).toBeTruthy();
    expect(card.querySelectorAll('.brief-guided-word--circled').length).toBeGreaterThan(0);
    expect(card.querySelector('.problem-brief-guided__toggle--on')).toBeTruthy();

    const scene = card.querySelector<HTMLButtonElement>('.algorithm-memory-card__scene button');
    if (!scene) throw new Error('Missing guided scene button');
    fireEvent.click(scene);
    expect(card.dataset.memoryPhase).toBe('predict');
    expect(scene.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(scene);
    expect(card.dataset.memoryPhase).toBe('reveal');
    expect(scene.getAttribute('aria-pressed')).toBe('true');
    expect(good.disabled).toBe(false);

    fireEvent.click(good);
    expect(scheduleReviewRating).toHaveBeenCalledTimes(1);
    expect(scheduleReviewRating).toHaveBeenCalledWith('three-sum-core', Rating.Good);
    expect(screen.getByText('Memory saved')).toBeTruthy();
    expect(good.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Next memory card' }));
    expect(document.querySelector<HTMLElement>('[data-memory-hub-card]')?.dataset.memoryPhase).toBe(
      'spot',
    );
  });

  it('switches nested family routes and hands DP back to its bespoke canvas', () => {
    const onOpenDp = vi.fn();
    render(<MemoryHubPage onBack={vi.fn()} onRecallProblem={vi.fn()} onOpenDp={onOpenDp} />);

    fireEvent.click(screen.getByRole('button', { name: 'Graphs 2 cards' }));
    expect(location.pathname).toBe('/experiments/memory-hub/graphs');
    expect(screen.getByRole('heading', { name: 'Memorize Graphs' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Dynamic Programming 16 cards' }));
    expect(onOpenDp).toHaveBeenCalledTimes(1);
  });

  it('does not carry a half-typed memory card into the next family', () => {
    history.replaceState(null, '', '/experiments/memory-hub/sorting');
    render(<MemoryHubPage onBack={vi.fn()} onRecallProblem={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Memory title'), {
      target: { value: 'Sorting draft' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Graphs 2 cards' }));
    expect(screen.getByRole('heading', { name: 'Memorize Graphs' })).toBeTruthy();
    expect((screen.getByLabelText('Memory title') as HTMLInputElement).value).toBe('');
  });

  it('disables empty districts instead of presenting inert navigation', () => {
    history.replaceState(null, '', '/experiments/memory-hub/greedy');
    render(<MemoryHubPage onBack={vi.fn()} onRecallProblem={vi.fn()} />);

    expect(
      (screen.getByRole('button', { name: 'Deadline Dock: 1 card' }) as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(
      (screen.getByRole('button', { name: 'Reach Relay: 0 cards' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Exchange Market: 0 cards' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Frontier Mint: 0 cards' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it('resets reveals on navigation and ignores diagonal swipes and nested arrow keys', () => {
    history.replaceState(null, '', '/experiments/memory-hub/graphs');
    render(<MemoryHubPage onBack={vi.fn()} onRecallProblem={vi.fn()} />);

    const deck = screen.getByRole('region', { name: 'Graphs memory hub deck' });
    const firstCard = document.querySelector<HTMLElement>('[data-memory-hub-card]');
    const reveal = document.querySelector<HTMLButtonElement>(
      '.algorithm-memory-card__scene button',
    );
    if (!firstCard || !reveal) throw new Error('Missing Graphs memory card');
    const firstId = firstCard.dataset.memoryHubCard;

    fireEvent.click(reveal);
    fireEvent.click(reveal);
    expect(reveal.getAttribute('aria-pressed')).toBe('true');

    fireEvent.keyDown(reveal, { key: 'ArrowRight' });
    expect(
      document.querySelector<HTMLElement>('[data-memory-hub-card]')?.dataset.memoryHubCard,
    ).toBe(firstId);

    fireEvent.keyDown(deck, { key: 'ArrowRight' });
    const secondId =
      document.querySelector<HTMLElement>('[data-memory-hub-card]')?.dataset.memoryHubCard;
    expect(secondId).not.toBe(firstId);
    expect(
      document
        .querySelector<HTMLButtonElement>('.algorithm-memory-card__scene button')
        ?.getAttribute('aria-pressed'),
    ).toBe('false');

    fireEvent.pointerDown(deck, {
      pointerId: 1,
      isPrimary: true,
      clientX: 250,
      clientY: 90,
    });
    fireEvent.pointerUp(deck, {
      pointerId: 1,
      isPrimary: true,
      clientX: 100,
      clientY: 280,
    });
    expect(
      document.querySelector<HTMLElement>('[data-memory-hub-card]')?.dataset.memoryHubCard,
    ).toBe(secondId);

    fireEvent.pointerDown(deck, {
      pointerId: 2,
      isPrimary: true,
      clientX: 250,
      clientY: 90,
    });
    fireEvent.pointerUp(deck, {
      pointerId: 2,
      isPrimary: true,
      clientX: 100,
      clientY: 100,
    });
    expect(
      document.querySelector<HTMLElement>('[data-memory-hub-card]')?.dataset.memoryHubCard,
    ).not.toBe(secondId);
  });

  it.each(MEMORY_HUB_ALGORITHM_IDS)(
    'renders the complete %s family canvas from its direct route',
    (familyId) => {
      history.replaceState(null, '', `/experiments/memory-hub/${familyId}`);
      const family = algorithmMemoryFamilyFor(familyId);
      if (!family) throw new Error(`Missing memory family ${familyId}`);

      render(<MemoryHubPage onBack={vi.fn()} onRecallProblem={vi.fn()} />);

      expect(screen.getByRole('heading', { name: `Memorize ${family.shortTitle}` })).toBeTruthy();
      expect(
        screen.getByRole('region', { name: `${family.shortTitle} memory hub deck` }),
      ).toBeTruthy();
      expect(
        screen.getByRole('navigation', { name: `${family.shortTitle} memory districts` }).children,
      ).toHaveLength(family.districts.length);
      expect(document.querySelector(`[data-family-id="${familyId}"]`)).toBeTruthy();
    },
  );
});
