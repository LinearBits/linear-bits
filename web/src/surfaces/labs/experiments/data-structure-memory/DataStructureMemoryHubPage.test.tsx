/**
 * @vitest-environment happy-dom
 */
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render as rtlRender, screen, waitFor, within } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { DATA_STRUCTURE_MEMORY_HUB_IDS } from '@/content/dataStructureMemoryHubSpecs';
import { setLiveCatalog } from '@/content/catalogStore';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import {
  createEmptyDataStructureMemoryHubState,
  readDataStructureMemoryHubState,
  writeDataStructureMemoryHubState,
} from './dataStructureMemoryHubState';
import { DataStructureMemoryHubPage } from './DataStructureMemoryHubPage';

vi.mock('@/store/study', () => ({
  useMasteryPort: () => ({
    proficiencyFor: () => 0,
    bandFor: () => 'New',
  }),
}));

async function waitForHubDeck() {
  await screen.findByLabelText('Memory progress indicators', {}, { timeout: 8_000 });
}

describe('DataStructureMemoryHubPage', () => {
  let runtime = createTestRuntime();
  const render = (ui: ReactElement) =>
    rtlRender(<RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>);

  beforeEach(() => {
    runtime = createTestRuntime();
    setLiveCatalog(authoringCatalog, 'static', runtime);
    localStorage.clear();
    writeDataStructureMemoryHubState(
      runtime,
      'memory-hub-strings',
      createEmptyDataStructureMemoryHubState(),
    );
    writeDataStructureMemoryHubState(
      runtime,
      'memory-hub-heaps',
      createEmptyDataStructureMemoryHubState(),
    );
  });

  it('renders a standalone DP-style structure deck and opens its problem in Studio', async () => {
    const onOpenProblem = vi.fn();
    render(
      <DataStructureMemoryHubPage
        hubId="memory-hub-strings"
        onBack={vi.fn()}
        onOpenProblem={onOpenProblem}
      />,
    );
    await waitForHubDeck();

    expect(screen.getByRole('heading', { name: 'String Memory Hub' })).toBeTruthy();
    expect(
      within(screen.getByLabelText('Memory progress indicators')).getByText('33 cards'),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Valid Palindrome' })).toBeTruthy();
    expect(document.querySelectorAll('.dp-hub-card__recipe-step')).toHaveLength(4);
    expect(screen.getByRole('region', { name: 'Memory recall guide' })).toBeTruthy();
    expect(screen.getByLabelText('Memory progress indicators')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: /Strings deck position/ })).toBeTruthy();
    const cabinButton = screen.getByRole('button', {
      name: 'Open Data Structures Cabin scenes',
    });
    fireEvent.click(cabinButton);
    expect(screen.getByRole('dialog', { name: 'One Twine, Fixed Order' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close Data Structures Cabin scenes' }));
    const districts = screen.getByRole('navigation', { name: 'Strings memory districts' });
    expect(districts.children.length).toBeGreaterThan(1);
    expect(
      within(districts)
        .getAllByRole('button')
        .find((button) => button.getAttribute('aria-pressed') === 'true')?.textContent,
    ).toContain('03');
    expect(screen.getByLabelText('Mirror Hall district').textContent).toBe('3');
    expect(screen.getByRole('button', { name: /Guided mode/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(
      document.querySelector('[data-guide-target="cue"][data-guide-active="true"]'),
    ).toBeTruthy();
    const root = screen.getByTestId('data-structure-memory-hub-page');
    expect(root.classList.contains('memorize-dp-page')).toBe(true);
    expect(root.classList.contains('memory-hub-page')).toBe(false);
    expect([...root.children].map((node) => node.classList[0])).toEqual([
      'memorize-dp-page__masthead',
      'dp-primer',
      'dp-family-nav',
      'dp-memory-deck',
      'dp-character-scene-card',
      'dp-memory-composer',
    ]);

    const parityDeck = screen.getByRole('region', { name: 'Strings memory hub deck' });
    expect([...parityDeck.children].map((node) => node.classList[0])).toEqual([
      'dp-memory-deck__chrome',
      'dp-hub-card',
      'dp-memory-deck__controls',
      'dp-memory-deck__gesture',
    ]);
    expect(
      [...(parityDeck.querySelector('.dp-hub-card')?.children ?? [])].map(
        (node) => node.classList[0],
      ),
    ).toEqual([
      'dp-hub-card__header',
      'dp-hub-card__hero',
      'dp-hub-card__recipe',
      'dp-hub-card__footer',
    ]);
    expect(root.querySelector('.memory-hub-story')).toBeNull();
    expect(root.querySelector('.data-memory-progress')).toBeNull();
    const story = screen.getByRole('button', {
      name: /Valid palindrome.*visual memory anchor/i,
    });
    expect(story.classList.contains('dp-character-scene-card')).toBe(true);
    expect(story.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(story);
    expect(story.getAttribute('aria-pressed')).toBe('true');
    expect(story.querySelector('[data-data-structure-memory-scene]')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Open in Studio' }));
    expect(onOpenProblem).toHaveBeenCalledWith('valid-palindrome-core');

    const deck = screen.getByRole('region', { name: 'Strings memory hub deck' });
    fireEvent.keyDown(deck, { key: 'ArrowRight' });
    expect(screen.getByText('Card 2 of 33')).toBeTruthy();
    fireEvent.keyDown(deck, { key: 'ArrowLeft' });
    expect(screen.getByText('Card 1 of 33')).toBeTruthy();
  });

  it('resumes on the saved card without marking the first card seen', async () => {
    const first = render(
      <DataStructureMemoryHubPage
        hubId="memory-hub-strings"
        onBack={vi.fn()}
        onOpenProblem={vi.fn()}
      />,
    );
    await waitForHubDeck();
    // The deck can paint before its restore effect runs; a click before that
    // moves past the first card without ever marking it seen.
    await waitFor(() =>
      expect(
        readDataStructureMemoryHubState(runtime, 'memory-hub-strings').seenCardIds,
      ).toHaveLength(1),
    );
    fireEvent.click(screen.getByRole('button', { name: /^Next .* memory card$/ }));
    // The seen list is written by an effect, which can commit after the click.
    await waitFor(() =>
      expect(
        readDataStructureMemoryHubState(runtime, 'memory-hub-strings').seenCardIds.length,
      ).toBeGreaterThanOrEqual(2),
    );
    const [firstId, secondId] = readDataStructureMemoryHubState(
      runtime,
      'memory-hub-strings',
    ).seenCardIds;
    expect(firstId).toBeTruthy();
    expect(secondId).toBeTruthy();
    first.unmount();

    writeDataStructureMemoryHubState(runtime, 'memory-hub-strings', {
      ...createEmptyDataStructureMemoryHubState(),
      lastCardId: secondId!,
    });
    render(
      <DataStructureMemoryHubPage
        hubId="memory-hub-strings"
        onBack={vi.fn()}
        onOpenProblem={vi.fn()}
      />,
    );
    await waitForHubDeck();
    await waitFor(() =>
      expect(readDataStructureMemoryHubState(runtime, 'memory-hub-strings').seenCardIds).toEqual([
        secondId,
      ]),
    );
    expect(readDataStructureMemoryHubState(runtime, 'memory-hub-strings').lastCardId).toBe(
      secondId,
    );
  });

  it('renders the Design course as a first-class 24-card memory canvas', async () => {
    const onOpenProblem = vi.fn();
    writeDataStructureMemoryHubState(
      runtime,
      'memory-hub-design',
      createEmptyDataStructureMemoryHubState(),
    );
    render(
      <DataStructureMemoryHubPage
        hubId="memory-hub-design"
        onBack={vi.fn()}
        onOpenProblem={onOpenProblem}
      />,
    );
    await waitForHubDeck();

    expect(screen.getByRole('heading', { name: 'Design Memory Hub' })).toBeTruthy();
    expect(
      within(screen.getByLabelText('Memory progress indicators')).getByText('24 cards'),
    ).toBeTruthy();
    expect(screen.getByText('Experiments / design memory canvas')).toBeTruthy();
    expect(
      screen.getByRole('navigation', { name: 'Design memory districts' }).children,
    ).toHaveLength(7);
    expect(document.querySelector('[data-data-structure-memory-scene="design"]')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'LRU Cache' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Open in Studio' }));
    expect(onOpenProblem).toHaveBeenCalledWith('lru-cache-core');
  });

  it('guides important landmarks, isolates nested keys, and records recall signals', async () => {
    render(
      <DataStructureMemoryHubPage
        hubId="memory-hub-strings"
        onBack={vi.fn()}
        onOpenProblem={vi.fn()}
      />,
    );
    await waitForHubDeck();
    await waitFor(() =>
      expect(
        readDataStructureMemoryHubState(runtime, 'memory-hub-strings').seenCardIds.length,
      ).toBeGreaterThan(0),
    );

    const invariantStep = screen.getByRole('button', {
      name: 'Invariant, step 2: Protect the rule that stays true.',
    });
    fireEvent.click(invariantStep);
    await waitFor(() => expect(invariantStep.getAttribute('aria-current')).toBe('step'));
    expect(
      document.querySelector('[data-guide-target="invariant"][data-guide-active="true"]'),
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Anchor, step 4: Lock in the visual landmark.',
      }),
    );
    expect(document.querySelector('[data-guided-memory-focus]')).toBeTruthy();
    fireEvent.click(invariantStep);

    fireEvent.keyDown(invariantStep, { key: 'ArrowRight' });
    expect(screen.getByText('Card 1 of 33')).toBeTruthy();

    const deck = screen.getByRole('region', { name: 'Strings memory hub deck' });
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
    expect(screen.getByText('Card 1 of 33')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Solid recall' }));
    expect(readDataStructureMemoryHubState(runtime, 'memory-hub-strings')).toMatchObject({
      seenCardIds: ['valid-palindrome-core'],
      recallByCardId: {
        'valid-palindrome-core': { level: 'solid', attempts: 1 },
      },
    });
    expect(
      within(screen.getByLabelText('Memory progress indicators')).getByText('1 solid'),
    ).toBeTruthy();

    const guidedToggle = screen.getByRole('button', { name: /Guided mode/ });
    fireEvent.click(guidedToggle);
    expect(guidedToggle.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('[data-guide-active="true"]')).toBeNull();
  });

  it('keeps personal cards isolated and restores them for the same structure hub', async () => {
    const view = render(
      <DataStructureMemoryHubPage
        hubId="memory-hub-heaps"
        onBack={vi.fn()}
        onOpenProblem={vi.fn()}
      />,
    );
    await waitForHubDeck();

    fireEvent.change(screen.getByLabelText('Card title'), {
      target: { value: 'Bubble the winner' },
    });
    fireEvent.change(screen.getByLabelText('What do you want to remember?'), {
      target: { value: 'Swap only along the parent chain until the heap order returns.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add to deck' }));

    expect(screen.getByRole('heading', { name: 'Bubble the winner' })).toBeTruthy();
    expect(screen.getByText(/Linked to Heap Operations/)).toBeTruthy();
    expect(readDataStructureMemoryHubState(runtime, 'memory-hub-heaps').notes).toHaveLength(1);
    expect(readDataStructureMemoryHubState(runtime, 'memory-hub-strings').notes).toHaveLength(0);

    view.unmount();
    render(
      <DataStructureMemoryHubPage
        hubId="memory-hub-heaps"
        onBack={vi.fn()}
        onOpenProblem={vi.fn()}
      />,
    );
    await waitForHubDeck();
    // Before the hub module loads, the deck is the note alone, so its heading
    // is visible and then replaced when the built-in cards arrive.
    await waitFor(() => {
      expect(
        screen
          .getByRole('progressbar', { name: /Heaps deck position/ })
          .getAttribute('aria-valuemax'),
      ).not.toBe('1');
    });
    await waitFor(() => {
      if (!screen.queryByRole('heading', { name: 'Bubble the winner' })) {
        fireEvent.click(screen.getByRole('button', { name: 'Next Heaps memory card' }));
      }
      expect(screen.getByRole('button', { name: 'Edit card' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Edit card' }));
    // A blank title is not saved, so it must not be reported as saved either.
    fireEvent.change(screen.getByLabelText('Card title'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.queryByText('Personal memory card updated.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Card title'), {
      target: { value: 'Bubble the best candidate' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('heading', { name: 'Bubble the best candidate' })).toBeTruthy();
    expect(readDataStructureMemoryHubState(runtime, 'memory-hub-heaps').notes[0]).toMatchObject({
      title: 'Bubble the best candidate',
      problemId: 'heap-operations',
      familyId: 'heap-priority-dock',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove card' }));
    expect(readDataStructureMemoryHubState(runtime, 'memory-hub-heaps').notes).toHaveLength(0);
  });

  it.each(DATA_STRUCTURE_MEMORY_HUB_IDS)(
    'renders complete indicators and a guided scene for %s',
    async (hubId) => {
      writeDataStructureMemoryHubState(runtime, hubId, createEmptyDataStructureMemoryHubState());
      const view = render(
        <DataStructureMemoryHubPage hubId={hubId} onBack={vi.fn()} onOpenProblem={vi.fn()} />,
      );
      await waitForHubDeck();

      expect(screen.getByLabelText('Memory progress indicators')).toBeTruthy();
      expect(screen.getByRole('region', { name: 'Memory recall guide' })).toBeTruthy();
      expect(document.querySelector('[data-data-structure-memory-scene]')).toBeTruthy();
      expect(screen.getByRole('group', { name: 'Canvas recall signal' })).toBeTruthy();

      view.unmount();
    },
  );
});
