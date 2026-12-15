/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { IdeaLink, IdeaNote, IdeaSection } from './ideaBoardDocument';
import {
  IdeaBoardOutlinePanel,
  OUTLINE_HEADER_HEIGHT,
  OUTLINE_HEIGHT_KEY,
} from './IdeaBoardOutlinePanel';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const { copy, downloadMarkdown } = vi.hoisted(() => ({
  copy: vi.fn(async (_text: string) => true),
  downloadMarkdown: vi.fn(),
}));
vi.mock('../interviewControls', () => ({ copyTextToClipboard: copy }));
vi.mock('./ideaBoardExport', () => ({ downloadBoardMarkdown: downloadMarkdown }));
const markdownCalls = vi.hoisted(() => ({ count: 0 }));
vi.mock('./ideaBoardShare', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ideaBoardShare')>();
  return {
    ...actual,
    boardMarkdown: (...args: Parameters<typeof actual.boardMarkdown>) => {
      markdownCalls.count++;
      return actual.boardMarkdown(...args);
    },
  };
});
vi.mock('./ideaNodeKinds', async () => {
  const { Lightbulb } = await import('lucide-react');
  return {
    nodeKind: (kind: string) => ({
      kind,
      label: kind.charAt(0).toUpperCase() + kind.slice(1),
      icon: Lightbulb,
    }),
    cardSummary: (note: { body: string }) => note.body,
  };
});

function card(id: string, patch: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id,
    title: id,
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sun',
    kind: 'idea',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: '',
    shape: 'card',
    meta: {},
    media: '',
    strokes: [],
    x: 0,
    y: 0,
    sectionId: null,
    author: 'me',
    createdAt: 0,
    ...patch,
  };
}

function section(id: string, patch: Partial<IdeaSection> = {}): IdeaSection {
  return {
    id,
    title: id,
    color: 'sky',
    x: 0,
    y: 0,
    width: 660,
    height: 460,
    collapsed: false,
    label: '',
    description: '',
    createdAt: 0,
    ...patch,
  };
}

function link(source: string, target: string): IdeaLink {
  return {
    id: `${source}-${target}`,
    source,
    target,
    label: '',
    path: 'bezier',
    color: 'accent',
    dash: 'solid',
    marker: 'end',
    animated: false,
    weight: null,
    relation: 'none',
  };
}

function makeBoard(): IdeaBoardApi {
  return {
    canEdit: true,
    sections: [
      section('plan', { title: 'Plan', label: '10 min' }),
      section('code', { title: 'Code' }),
    ],
    notes: [
      // Out of reading order on purpose: Brute force sits right of Clarify.
      card('brute', { title: 'Brute force', sectionId: 'plan', x: 300, y: 80, status: 'working' }),
      card('clarify', {
        title: 'Clarify',
        sectionId: 'plan',
        x: 20,
        y: 80,
        kind: 'question',
        assignee: 'Ada',
        meta: { minutes: 5 },
      }),
      card('solution', {
        title: 'Solution',
        sectionId: 'code',
        kind: 'code',
        status: 'done',
        meta: { minutes: 20 },
      }),
      card('signal', {
        title: 'Hire signal',
        kind: 'metric',
        meta: { tier: 'north-star', value: 3.2, goal: 3 },
      }),
    ],
    links: [link('clarify', 'brute'), link('brute', 'solution'), link('solution', 'signal')],
  } as unknown as IdeaBoardApi;
}

function setup(
  patch: { selectedId?: string | null; open?: boolean; onHeightChange?: (h: number) => void } = {},
) {
  const props = {
    open: patch.open ?? true,
    onClose: vi.fn(),
    onReveal: vi.fn(),
    board: makeBoard(),
    selectedId: patch.selectedId ?? null,
    title: 'Loop',
    onHeightChange: patch.onHeightChange,
  };
  const { rerender } = render(<IdeaBoardOutlinePanel {...props} />);
  return { ...props, props, rerender };
}

const rows = () =>
  [...document.querySelectorAll<HTMLElement>('[data-outline-row]')].map(
    (row) => row.dataset.outlineRow,
  );

beforeEach(() => {
  window.localStorage.clear();
  copy.mockClear();
  downloadMarkdown.mockClear();
});

describe('IdeaBoardOutlinePanel', () => {
  it('renders nothing while closed and reports zero height', () => {
    const onHeightChange = vi.fn();
    setup({ open: false, onHeightChange });
    expect(screen.queryByRole('region', { name: 'Board outline' })).toBeNull();
    expect(onHeightChange).toHaveBeenLastCalledWith(0);
  });

  it('lists sections then unsorted cards, each in reading order', () => {
    setup();
    expect(rows()).toEqual(['clarify', 'brute', 'solution', 'signal']);
    const plan = screen.getByRole('button', { name: /Plan/, expanded: true });
    expect(within(plan).getByText('10 min')).toBeTruthy();
    expect(within(plan).getByText('0/2 done · 5 min')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Unsorted cards/ })).toBeTruthy();
  });

  it('shows kind, status, owner, minutes, metric values and link counts', () => {
    setup();
    const clarify = screen.getByRole('button', { name: /Clarify/ });
    expect(within(clarify).getByText('Question')).toBeTruthy();
    expect(within(clarify).getByText('Open')).toBeTruthy();
    expect(within(clarify).getByText('@Ada')).toBeTruthy();
    expect(clarify.textContent).toContain('5 min');
    const brute = screen.getByRole('button', { name: /Brute force/ });
    expect(brute.querySelector('[data-status="working"]')).toBeTruthy();
    expect(brute.textContent).toContain('2 links');
    const signal = screen.getByRole('button', { name: /Hire signal/ });
    expect(signal.querySelector('.idea-chrome-outline__metric')?.textContent).toBe('3.2');
    expect(signal.querySelector('.idea-chrome-outline__metric')?.getAttribute('title')).toBe(
      'Goal · 3 · 107% complete',
    );
    expect(screen.getByText(/2 sections · 3 links · 25 min/)).toBeTruthy();
  });

  it('shows rolled-up metric values from linked inputs', () => {
    const board = {
      ...makeBoard(),
      sections: [],
      notes: [
        card('in-a', { kind: 'metric', title: 'Signups', meta: { tier: 'input', value: 40 } }),
        card('in-b', { kind: 'metric', title: 'Referrals', meta: { tier: 'input', value: 2 } }),
        card('kpi', { kind: 'metric', title: 'New users', meta: { tier: 'kpi', agg: 'sum' } }),
      ],
      links: [link('in-a', 'kpi'), link('in-b', 'kpi')],
    } as unknown as IdeaBoardApi;
    render(
      <IdeaBoardOutlinePanel
        open
        onClose={vi.fn()}
        onReveal={vi.fn()}
        board={board}
        selectedId={null}
      />,
    );
    const kpi = screen.getByRole('button', { name: /New users/ });
    expect(kpi.querySelector('.idea-chrome-outline__metric')?.textContent).toBe('42');
  });

  it('filters by status with counts', () => {
    setup();
    const working = screen.getByRole('button', { name: 'Working 1' });
    fireEvent.click(working);
    expect(working.getAttribute('aria-pressed')).toBe('true');
    expect(rows()).toEqual(['brute']);
    // Sections with nothing matching drop out.
    expect(screen.queryByRole('button', { name: /^Code/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Done 1' }));
    expect(rows()).toEqual(['solution']);
    fireEvent.click(screen.getByRole('button', { name: 'Open 2' }));
    expect(rows()).toEqual(['clarify', 'signal']);
    fireEvent.click(screen.getByRole('button', { name: 'All 4' }));
    expect(rows()).toHaveLength(4);
  });

  it('says no card has votes instead of crashing on an empty Voted filter', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Voted 0' }));
    expect(rows()).toEqual([]);
    expect(screen.getByText('No cards have votes yet.')).toBeTruthy();
  });

  it('reveals a card on click and marks the selected one', () => {
    const { props, rerender } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Solution/ }));
    expect(props.onReveal).toHaveBeenCalledWith('solution');
    rerender(<IdeaBoardOutlinePanel {...props} selectedId="solution" />);
    expect(screen.getByRole('button', { name: /Solution/ }).getAttribute('aria-current')).toBe(
      'true',
    );
  });

  it('folds a section, and unfolds it when its card gets selected', () => {
    const { props, rerender } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Plan/ }));
    expect(screen.getByRole('button', { name: /Plan/ }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(rows()).toEqual(['solution', 'signal']);
    rerender(<IdeaBoardOutlinePanel {...props} selectedId="clarify" />);
    expect(rows()).toContain('clarify');
  });

  it('moves between rows with the arrow keys', () => {
    setup();
    const clarify = screen.getByRole('button', { name: /Clarify/ });
    clarify.focus();
    fireEvent.keyDown(clarify, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Brute force/ }));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(clarify);
  });

  it('shows the board as Markdown with copy and download', async () => {
    setup();
    fireEvent.click(screen.getByRole('tab', { name: 'Markdown' }));
    const panel = screen.getByRole('tabpanel');
    expect(panel.textContent).toContain('# Loop');
    expect(panel.textContent).toContain('## Plan');
    expect(panel.textContent).toContain('- Clarify → Brute force');
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(copy).toHaveBeenCalledWith(panel.textContent));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    expect(downloadMarkdown).toHaveBeenCalledWith('Loop', panel.textContent);
  });

  it('rebuilds the Markdown only when the board content changes', () => {
    const { props, rerender } = setup();
    fireEvent.click(screen.getByRole('tab', { name: 'Markdown' }));
    const before = markdownCalls.count;
    // The hook hands out a new board object each render; same arrays, no rebuild.
    rerender(<IdeaBoardOutlinePanel {...props} board={{ ...props.board }} />);
    expect(markdownCalls.count).toBe(before);
    rerender(
      <IdeaBoardOutlinePanel
        {...props}
        board={{ ...props.board, notes: [...props.board.notes, card('extra')] }}
      />,
    );
    expect(markdownCalls.count).toBe(before + 1);
  });

  it('keeps Space, Enter, arrows and Home/End away from the board shortcuts', () => {
    const boardKeys = vi.fn();
    const props = {
      open: true,
      onClose: vi.fn(),
      onReveal: vi.fn(),
      board: makeBoard(),
      selectedId: null,
      title: 'Loop',
    };
    render(
      <div onKeyDown={(event) => boardKeys(event.key)}>
        <IdeaBoardOutlinePanel {...props} />
      </div>,
    );
    const row = screen.getByRole('button', { name: /Clarify/ });
    for (const key of [' ', 'Enter', 'ArrowLeft', 'Home', 'End']) fireEvent.keyDown(row, { key });
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Markdown' }), { key: ' ' });
    expect(boardKeys).not.toHaveBeenCalled();
    fireEvent.keyDown(row, { key: 'n' });
    expect(boardKeys).toHaveBeenCalledWith('n');
  });

  it('resizes from the grip, remembers the height and reports it', () => {
    const onHeightChange = vi.fn();
    setup({ onHeightChange });
    const panel = screen.getByRole('region', { name: 'Board outline' });
    expect(panel.style.height).toBe('260px');
    expect(onHeightChange).toHaveBeenLastCalledWith(260);
    const grip = screen.getByRole('separator', { name: 'Resize outline' });
    fireEvent.keyDown(grip, { key: 'ArrowUp' });
    expect(panel.style.height).toBe('276px');
    expect(window.localStorage.getItem(OUTLINE_HEIGHT_KEY)).toBe('276');
    expect(onHeightChange).toHaveBeenLastCalledWith(276);

    fireEvent.pointerDown(grip, { button: 0, clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(grip, { clientY: 400, pointerId: 1 });
    fireEvent.pointerUp(grip, { clientY: 400, pointerId: 1 });
    expect(panel.style.height).toBe('376px');
    expect(window.localStorage.getItem(OUTLINE_HEIGHT_KEY)).toBe('376');
  });

  it('opens at the remembered height', () => {
    window.localStorage.setItem(OUTLINE_HEIGHT_KEY, '320');
    setup();
    expect(screen.getByRole('region', { name: 'Board outline' }).style.height).toBe('320px');
  });

  it('minimizes to its header and closes on the close button or Escape', () => {
    const onHeightChange = vi.fn();
    const { onClose } = setup({ onHeightChange });
    fireEvent.click(screen.getByRole('button', { name: 'Minimize outline' }));
    expect(onHeightChange).toHaveBeenLastCalledWith(OUTLINE_HEADER_HEIGHT);
    expect(screen.queryByRole('tabpanel')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand outline' }));
    expect(screen.getByRole('tabpanel')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close outline' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole('button', { name: /Clarify/ }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
