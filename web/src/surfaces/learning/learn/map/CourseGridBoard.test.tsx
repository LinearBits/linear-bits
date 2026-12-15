/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type {
  MapCardFlowNode,
  MapGraph,
  MapLabelFlowNode,
  MapNodeStatus,
} from '@/domain/learn/mapTypes';

import { CourseGridBoard } from './CourseGridBoard';
import { cardAriaLabel } from './statusMeta';

function label(id: string, title: string, index: number, count: number): MapLabelFlowNode {
  return {
    id: `map:label:${id}`,
    type: 'mapLabel',
    position: { x: 0, y: 0 },
    data: { title, index, count, completed: 0, progress: 0 },
  };
}

function card(
  id: string,
  title: string,
  status: MapNodeStatus,
  extra: Partial<MapCardFlowNode['data']> = {},
): MapCardFlowNode {
  return {
    id: `map:item:${id}`,
    type: 'mapCard',
    position: { x: 0, y: 0 },
    data: {
      variant: 'item',
      refId: id,
      title,
      status,
      progress: 0,
      ...extra,
    },
  };
}

function makeGraph(): MapGraph {
  return {
    nodes: [
      label('values', 'Values & Types', 0, 2),
      card('a', 'A complete Go program', 'mastered', { topicId: 'values' }),
      card('b', 'Variables start with var', 'available', { topicId: 'values', beacon: true }),
      label('arrays', 'Arrays & Slices', 1, 2),
      card('c', 'Arrays and two-pointer', 'locked', {
        topicId: 'arrays',
        blockedBy: ['Variables start with var'],
      }),
      card('d', 'Build and copy slices', 'locked', { topicId: 'arrays' }),
    ],
    edges: [],
    beaconNodeId: 'map:item:b',
  };
}

/** A graph whose cards carry the facet inputs: difficulty and tags. */
function makeFacetGraph(): MapGraph {
  return {
    nodes: [
      label('arrays', 'Arrays', 0, 3),
      card('easy-pair', 'Two Sum', 'available', { difficulty: 'Easy', tags: ['hash-map'] }),
      card('med-pair', 'Three Sum', 'available', {
        difficulty: 'Medium',
        tags: ['two-pointers'],
      }),
      card('hard-pair', 'Trapping Rain Water', 'mastered', {
        difficulty: 'Hard',
        tags: ['two-pointers'],
      }),
    ],
    edges: [],
    beaconNodeId: null,
  };
}

const STATUS_VALUES: Record<string, string> = {
  All: 'all',
  Next: 'next',
  'In progress': 'in-progress',
  'Review due': 'review-due',
  Available: 'available',
  Mastered: 'mastered',
  Locked: 'locked',
};

function setStatusFilter(label: keyof typeof STATUS_VALUES): void {
  fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), {
    target: { value: STATUS_VALUES[label] },
  });
}

function setDifficultyFilter(level: string): void {
  fireEvent.change(screen.getByRole('combobox', { name: 'Difficulty' }), {
    target: { value: level },
  });
}

function cardTitles(): string[] {
  return Array.from(document.querySelectorAll('.grid-card__title-text')).map(
    (el) => el.textContent ?? '',
  );
}

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

describe('CourseGridBoard', () => {
  it('renders one section per topic label with its cards', () => {
    render(<CourseGridBoard graph={makeGraph()} scopeKey="test" onOpenNode={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Values & Types' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Arrays & Slices' })).toBeTruthy();
    expect(document.querySelectorAll('.grid-card')).toHaveLength(4);
    expect(cardTitles()).toEqual([
      'A complete Go program',
      'Variables start with var',
      'Arrays and two-pointer',
      'Build and copy slices',
    ]);
  });

  it('opens unlocked cards and gates locked ones', () => {
    const onOpenNode = vi.fn();
    render(<CourseGridBoard graph={makeGraph()} scopeKey="test" onOpenNode={onOpenNode} />);
    fireEvent.click(screen.getByRole('button', { name: /A complete Go program/ }));
    expect(onOpenNode).toHaveBeenCalledTimes(1);
    expect(onOpenNode.mock.calls[0]![0].id).toBe('map:item:a');

    fireEvent.click(screen.getByRole('button', { name: /Arrays and two-pointer/ }));
    expect(onOpenNode).toHaveBeenCalledTimes(1);
  });

  it('names each card from the label its graph builder composed', () => {
    const graph = makeGraph();
    const node = graph.nodes.find((n) => n.id === 'map:item:a') as MapCardFlowNode;
    node.ariaLabel = 'Composed by the graph';
    render(<CourseGridBoard graph={graph} scopeKey="test" onOpenNode={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Composed by the graph' })).toBeTruthy();
  });

  it('marks locked cards with aria-disabled and their unlock reason', () => {
    render(<CourseGridBoard graph={makeGraph()} scopeKey="test" onOpenNode={vi.fn()} />);
    const lockedCard = screen.getByRole('button', { name: /Arrays and two-pointer/ });
    expect(lockedCard.getAttribute('aria-disabled')).toBe('true');
    expect((lockedCard as HTMLButtonElement).tabIndex).toBe(-1);
    expect(lockedCard.getAttribute('aria-label')).toContain(
      'unlocks after Variables start with var',
    );
  });

  it('makes paywall cards one focusable trigger that delegates to centralized navigation', () => {
    const graph = makeGraph();
    const readable = graph.nodes.find((n) => n.id === 'map:item:d') as MapCardFlowNode;
    readable.data.status = 'locked';
    readable.data.paywallLocked = true;
    readable.data.unlock = { min_plan: 'pro', required_entitlement: 'premium_content' };
    readable.data.kind = 'problem';
    readable.ariaLabel = cardAriaLabel(readable.data);
    const onOpenNode = vi.fn();
    render(<CourseGridBoard graph={graph} scopeKey="test" onOpenNode={onOpenNode} />);

    const card = screen.getByRole('button', { name: /Build and copy slices/ });
    expect(card.getAttribute('aria-disabled')).toBeNull();
    expect(card.getAttribute('data-lock')).toBe('plan');
    expect((card as HTMLButtonElement).tabIndex).toBe(0);
    expect(card.getAttribute('aria-label')).toContain('locked — Pro plan');
    const chip = within(card).getByTestId('grid-card-lock');
    expect(chip.textContent).toBe('Pro');
    expect(chip.getAttribute('data-lock')).toBe('plan');
    expect(card.querySelector('button')).toBeNull();
    card.focus();
    expect(document.activeElement).toBe(card);
    fireEvent.click(card);
    expect(onOpenNode).toHaveBeenCalledOnce();
    expect(onOpenNode).toHaveBeenCalledWith(readable);
  });

  it('paints a guest paywall as sign-in, not as Pro', () => {
    const graph = makeGraph();
    const readable = graph.nodes.find((n) => n.id === 'map:item:d') as MapCardFlowNode;
    readable.data.status = 'locked';
    readable.data.paywallLocked = true;
    readable.data.unlock = { min_plan: 'free', requires_auth: true };
    readable.ariaLabel = cardAriaLabel(readable.data);
    render(<CourseGridBoard graph={graph} scopeKey="test" onOpenNode={vi.fn()} />);

    const card = screen.getByRole('button', { name: /Build and copy slices/ });
    expect(card.getAttribute('data-lock')).toBe('sign-in');
    const chip = within(card).getByTestId('grid-card-lock');
    expect(chip.textContent).toContain('Sign in');
    expect(chip.getAttribute('data-lock')).toBe('sign-in');
    expect(card.getAttribute('aria-label')).toContain('locked — sign in to unlock');
  });

  it('shows every prereq on a locked card, not a "+N" overflow', () => {
    const graph = makeGraph();
    const locked = graph.nodes.find((n) => n.id === 'map:item:c') as MapCardFlowNode;
    locked.data.blockedBy = ['Variables start with var', 'A complete Go program'];
    render(<CourseGridBoard graph={graph} scopeKey="test" onOpenNode={vi.fn()} />);
    const blocked = document.querySelector('.grid-card__blocked');
    expect(blocked?.textContent).toBe('After Variables start with var, A complete Go program');
  });

  it('describes cards by their visible subtitle and meta, which aria-label hides', () => {
    const graph = makeGraph();
    const card = graph.nodes.find((n) => n.id === 'map:item:a') as MapCardFlowNode;
    card.data.subtitle = 'Package, imports, func main';
    card.data.meta = '7 min';
    render(<CourseGridBoard graph={graph} scopeKey="test" onOpenNode={vi.fn()} />);
    const button = screen.getByRole('button', { name: /A complete Go program/ });
    const ids = button.getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(ids).toHaveLength(2);
    const described = ids.map((id) => document.getElementById(id)?.textContent).join(' ');
    expect(described).toContain('Package, imports, func main');
    expect(described).toContain('7 min');
  });

  it('renders a page heading for the breakpoints where the rail is hidden', () => {
    render(
      <CourseGridBoard
        graph={makeGraph()}
        scopeKey="test"
        heading="Go (Micro)"
        onOpenNode={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Go (Micro)' })).toBeTruthy();
  });

  it('filters cards by status and hides empty sections', () => {
    render(<CourseGridBoard graph={makeGraph()} scopeKey="test" onOpenNode={vi.fn()} />);
    setStatusFilter('Locked');
    expect(document.querySelectorAll('.grid-card')).toHaveLength(2);
    expect(screen.queryByRole('heading', { name: 'Values & Types' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Arrays & Slices' })).toBeTruthy();
  });

  it('search narrows cards and the empty state clears filters', () => {
    render(<CourseGridBoard graph={makeGraph()} scopeKey="test" onOpenNode={vi.fn()} />);
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'zzz-no-match' } });
    expect(document.querySelectorAll('.grid-card')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(document.querySelectorAll('.grid-card')).toHaveLength(4);
  });

  it('renders the single beacon card with its Up next tag', () => {
    render(<CourseGridBoard graph={makeGraph()} scopeKey="test" onOpenNode={vi.fn()} />);
    const beacon = document.querySelectorAll('.grid-card--beacon');
    expect(beacon).toHaveLength(1);
    expect(beacon[0]!.textContent).toContain('Up next');
  });

  it('N clears a filter that hides the beacon instead of dying silently', () => {
    render(<CourseGridBoard graph={makeGraph()} scopeKey="test" onOpenNode={vi.fn()} />);
    // 'Mastered' can never contain the beacon — it is by definition unmastered.
    setStatusFilter('Mastered');
    expect(document.querySelectorAll('.grid-card--beacon')).toHaveLength(0);

    fireEvent.keyDown(window, { key: 'n' });
    const beacon = document.querySelectorAll('.grid-card--beacon');
    expect(beacon).toHaveLength(1);
    expect(document.activeElement).toBe(beacon[0]);
  });

  it('binds the board shortcuts once and reads the live filter through them', () => {
    const listen = vi.spyOn(window, 'addEventListener');
    render(<CourseGridBoard graph={makeGraph()} scopeKey="test" onOpenNode={vi.fn()} />);
    const bound = () => listen.mock.calls.filter(([type]) => String(type) === 'keydown').length;
    const atMount = bound();

    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'zzz-no-match' } });
    expect(document.querySelectorAll('.grid-card')).toHaveLength(0);
    // The filter re-made the callbacks the handler closes over; the window
    // listener stayed put and still sees the current board.
    expect(bound()).toBe(atMount);

    search.focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.querySelectorAll('.grid-card')).toHaveLength(4);
    listen.mockRestore();
  });

  it('ignores keys an overlay already handled', () => {
    const onEscape = vi.fn();
    render(
      <CourseGridBoard
        graph={makeGraph()}
        scopeKey="test"
        onOpenNode={vi.fn()}
        onEscape={onEscape}
      />,
    );
    const handled = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    handled.preventDefault();
    window.dispatchEvent(handled);
    expect(onEscape).not.toHaveBeenCalled();
  });

  it('leaves shortcuts alone while focus sits outside the board', () => {
    const onEscape = vi.fn();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    render(
      <CourseGridBoard
        graph={makeGraph()}
        scopeKey="test"
        onOpenNode={vi.fn()}
        onEscape={onEscape}
      />,
    );
    outside.focus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onEscape).not.toHaveBeenCalled();
    outside.remove();
  });

  it('combines the difficulty facet with the status filter', () => {
    render(<CourseGridBoard graph={makeFacetGraph()} scopeKey="facets" onOpenNode={vi.fn()} />);
    setDifficultyFilter('Medium');
    expect(cardTitles()).toEqual(['Three Sum']);

    // Mastered + Medium is empty; the empty state names the facet doing it.
    setStatusFilter('Mastered');
    expect(cardTitles()).toEqual([]);
    expect(screen.getByText(/status filter “Mastered”/)).toBeTruthy();
  });

  it('clears one facet from its chip and all of them from Clear all', () => {
    render(<CourseGridBoard graph={makeFacetGraph()} scopeKey="facets" onOpenNode={vi.fn()} />);
    setDifficultyFilter('Hard');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Rain' } });
    const chips = screen.getByRole('group', { name: 'Active filters' });
    expect(within(chips).getAllByRole('button')).toHaveLength(3);

    fireEvent.click(within(chips).getByRole('button', { name: 'Clear Difficulty: Hard' }));
    expect(cardTitles()).toEqual(['Trapping Rain Water']);

    fireEvent.click(within(chips).getByRole('button', { name: 'Clear all' }));
    expect(screen.queryByRole('group', { name: 'Active filters' })).toBeNull();
    expect(cardTitles()).toHaveLength(3);
  });

  it('sorts cards by difficulty and by title without filtering them out', () => {
    render(<CourseGridBoard graph={makeFacetGraph()} scopeKey="facets" onOpenNode={vi.fn()} />);
    const sort = screen.getByRole('combobox', { name: 'Sort' });
    fireEvent.change(sort, { target: { value: 'title' } });
    expect(cardTitles()).toEqual(['Three Sum', 'Trapping Rain Water', 'Two Sum']);

    fireEvent.change(sort, { target: { value: 'difficulty' } });
    expect(cardTitles()).toEqual(['Two Sum', 'Three Sum', 'Trapping Rain Water']);
    // Sorting is not filtering — no chip, nothing to clear.
    expect(screen.queryByRole('group', { name: 'Active filters' })).toBeNull();
  });

  it('announces the visible count to assistive tech', () => {
    render(<CourseGridBoard graph={makeFacetGraph()} scopeKey="facets" onOpenNode={vi.fn()} />);
    expect(screen.getByRole('status').textContent).toBe('3 cards');
    setDifficultyFilter('Easy');
    expect(screen.getByRole('status').textContent).toBe('1 of 3 cards shown');
  });

  it('restores the surface facets after leaving and coming back', () => {
    const { unmount } = render(
      <CourseGridBoard graph={makeFacetGraph()} scopeKey="facets" onOpenNode={vi.fn()} />,
    );
    setDifficultyFilter('Easy');
    unmount();

    render(<CourseGridBoard graph={makeFacetGraph()} scopeKey="facets" onOpenNode={vi.fn()} />);
    expect(cardTitles()).toEqual(['Two Sum']);
    expect((screen.getByRole('combobox', { name: 'Difficulty' }) as HTMLSelectElement).value).toBe(
      'Easy',
    );
  });

  it('picks a random card from the unlocked cards the filter left visible', () => {
    // Pin the draw to the last of the pool, so landing on the right card
    // proves what the pool contained rather than "it focused something".
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    render(<CourseGridBoard graph={makeGraph()} scopeKey="test" onOpenNode={vi.fn()} />);
    const shuffle = screen.getByRole('button', { name: 'Pick a random card (R)' });

    fireEvent.click(shuffle);
    // Last of the two unlocked cards — the two locked ones are never drawn.
    expect(document.activeElement?.getAttribute('aria-label')).toContain(
      'Variables start with var',
    );

    setStatusFilter('Mastered');
    fireEvent.click(shuffle);
    expect(document.activeElement?.getAttribute('aria-label')).toContain('A complete Go program');

    // Nothing openable left: the action goes dead rather than silently no-op.
    setStatusFilter('Locked');
    expect(shuffle.hasAttribute('disabled')).toBe(true);
    random.mockRestore();
  });

  it('hides the difficulty controls on a board that carries none', () => {
    render(<CourseGridBoard graph={makeGraph()} scopeKey="test" onOpenNode={vi.fn()} />);
    expect(screen.queryByRole('combobox', { name: 'Difficulty' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Tag' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Company' })).toBeNull();
  });

  it('quotes the search back in the casing it was typed', () => {
    render(<CourseGridBoard graph={makeGraph()} scopeKey="test" onOpenNode={vi.fn()} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Zzz No Match' } });
    expect(screen.getByText(/search “Zzz No Match”/)).toBeTruthy();
  });

  it('Escape clears an active filter before escaping the board', () => {
    const onEscape = vi.fn();
    render(
      <CourseGridBoard
        graph={makeGraph()}
        scopeKey="test"
        onOpenNode={vi.fn()}
        onEscape={onEscape}
      />,
    );
    setStatusFilter('Mastered');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onEscape).not.toHaveBeenCalled();
    expect(document.querySelectorAll('.grid-card')).toHaveLength(4);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it('jumps to a beacon whose virtualized row is not mounted yet', async () => {
    const cards = Array.from({ length: 60 }, (_, index) =>
      card(`row-${index}`, `Row ${String(index).padStart(2, '0')}`, 'available', {
        topicId: 'big',
        ...(index === 50 ? { beacon: true } : {}),
      }),
    );
    const graph: MapGraph = {
      nodes: [label('big', 'Big section', 0, cards.length), ...cards],
      edges: [],
      beaconNodeId: 'map:item:row-50',
    };
    let scrollTop = 0;
    const isBoard = (el: Element) => el.classList.contains('course-board');
    const restore = [
      vi.spyOn(HTMLElement.prototype, 'scrollTop', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return isBoard(this) ? scrollTop : 0;
      }),
      // The virtualizer sizes its viewport from the scroller's clientHeight.
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return isBoard(this) ? 800 : 0;
      }),
      // The virtualizer clamps a jump to scrollHeight - clientHeight.
      vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (
        this: Element,
      ) {
        return isBoard(this) ? 60 * 194 + 800 : 0;
      }),
      vi.spyOn(HTMLElement.prototype, 'scrollTo').mockImplementation(function (
        this: HTMLElement,
        options?: ScrollToOptions | number,
      ) {
        if (!isBoard(this) || typeof options !== 'object' || options.top === undefined) return;
        scrollTop = options.top;
        fireEvent.scroll(this);
      }),
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        const height = isBoard(this) ? 800 : 0;
        const top = this.classList.contains('course-board__grid--virtual') ? -scrollTop : 0;
        return DOMRect.fromRect({ x: 0, y: top, width: 0, height });
      }),
    ];
    vi.stubGlobal('ResizeObserver', undefined);
    try {
      render(<CourseGridBoard graph={graph} scopeKey="virtual-jump" onOpenNode={vi.fn()} />);
      fireEvent.scroll(document.querySelector('.course-board')!);
      expect(document.querySelectorAll('.grid-card--beacon')).toHaveLength(0);

      fireEvent.click(screen.getByRole('button', { name: 'Jump to Up next (N)' }));
      await waitFor(() => {
        expect(document.activeElement?.getAttribute('aria-label')).toContain('Row 50');
      });
      expect(scrollTop).toBeGreaterThan(0);
      expect(document.querySelectorAll('.grid-card--beacon')).toHaveLength(1);
    } finally {
      for (const spy of restore) spy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('virtualizes a lower section from its own offset inside the board', () => {
    const big = Array.from({ length: 60 }, (_, index) =>
      card(`row-${index}`, `Row ${String(index).padStart(2, '0')}`, 'available', {
        topicId: 'big',
      }),
    );
    const graph: MapGraph = {
      nodes: [
        label('intro', 'Intro', 0, 1),
        card('intro-a', 'Intro card', 'available', { topicId: 'intro' }),
        label('big', 'Big section', 1, big.length),
        ...big,
      ],
      edges: [],
      beaconNodeId: null,
    };
    // The grid starts 1200px into the board; the board is scrolled to row 20.
    const gridTop = 1200;
    const scrollTop = gridTop + 20 * 194;
    const isBoard = (el: Element) => el.classList.contains('course-board');
    const restore = [
      vi.spyOn(HTMLElement.prototype, 'scrollTop', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return isBoard(this) ? scrollTop : 0;
      }),
      // The virtualizer sizes its viewport from the scroller's clientHeight.
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return isBoard(this) ? 800 : 0;
      }),
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        const top = this.classList.contains('course-board__grid--virtual')
          ? gridTop - scrollTop
          : 0;
        return DOMRect.fromRect({ x: 0, y: top, width: 0, height: 0 });
      }),
    ];
    vi.stubGlobal('ResizeObserver', undefined);
    try {
      render(<CourseGridBoard graph={graph} scopeKey="virtual" onOpenNode={vi.fn()} />);
      fireEvent.scroll(document.querySelector('.course-board')!);
      const rows = Array.from(document.querySelectorAll<HTMLElement>('.course-board__virtual-row'));
      const first = rows[0]!;
      expect(first.textContent).toContain('Row 16');
      expect(first.style.transform).toBe(`translateY(${16 * 194}px)`);
      expect(rows.some((row) => row.textContent?.includes('Row 20'))).toBe(true);
      expect(rows.some((row) => row.textContent?.includes('Row 00'))).toBe(false);
    } finally {
      for (const spy of restore) spy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
