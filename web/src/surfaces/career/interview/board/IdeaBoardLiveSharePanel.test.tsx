/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { CanvasCollabApi } from '@/surfaces/collaboration/collab/state/collabTypes';
import { saveInterviewSettings } from '@/platform/api/interviewApi';
import type { IdeaNote, IdeaSection } from './ideaBoardDocument';
import { IdeaBoardLiveSharePanel } from './IdeaBoardLiveSharePanel';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const { collab } = vi.hoisted(() => ({ collab: { current: null as unknown } }));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', () => ({
  useCanvasCollabOptional: () => collab.current,
}));

const section = (id: string, title: string, page: string, patch: Partial<IdeaSection> = {}) =>
  ({ id, title, page, visibility: undefined, ...patch }) as unknown as IdeaSection;
const note = (id: string, page: string, visibility?: 'private' | 'host') =>
  ({ id, page, visibility }) as unknown as IdeaNote;

function makeBoard(patch: Partial<IdeaBoardApi> = {}): IdeaBoardApi {
  const allSections = [
    section('s1', 'Plan', 'p1'),
    section('s2', 'Notes', 'p2', { visibility: 'host' } as Partial<IdeaSection>),
  ];
  return {
    canEdit: true,
    notes: [note('a', 'p1')],
    sections: [allSections[0]!],
    allNotes: [note('a', 'p1'), note('b', 'p2', 'private'), note('c', 'p2', 'host')],
    allSections,
    pages: [
      { id: 'p1', title: 'Warm-up', order: 0 },
      { id: 'p2', title: 'Deep dive', order: 1 },
    ],
    pageOf: (item: { page?: string }) => item.page ?? 'p1',
    setVisibility: vi.fn(() => true),
    ...patch,
  } as unknown as IdeaBoardApi;
}

vi.mock('../console/sessionTimeline', () => ({ recordEvent: vi.fn() }));
vi.mock('@/platform/api/interviewApi', () => ({ saveInterviewSettings: vi.fn() }));

const hostOf = (kind: 'interview' | 'collab', runtime: Record<string, unknown> = {}) =>
  ({
    isCollaborating: true,
    isHost: true,
    session: { kind, interviewRuntime: runtime },
    players: [{ role: 'host' }, { role: 'guest' }],
    patchInterviewRuntime: vi.fn(),
    updateInterviewSettings: vi.fn(),
    setHostFollow: vi.fn(),
    setLocked: vi.fn(),
  }) as unknown as CanvasCollabApi;

afterEach(() => {
  cleanup();
  collab.current = null;
  localStorage.clear();
  vi.mocked(saveInterviewSettings).mockClear();
});

const POLICY = { presence: true, hideInterviewCards: true, hiddenTools: [] };

describe('IdeaBoardLiveSharePanel', () => {
  it('lists sections and local cards from every page, grouped by page', () => {
    render(<IdeaBoardLiveSharePanel board={makeBoard()} />);
    const warmUp = screen.getByRole('list', { name: 'Warm-up' });
    const deepDive = screen.getByRole('list', { name: 'Deep dive' });
    expect(within(warmUp).getByRole('button', { name: 'Plan: shared' })).toBeTruthy();
    expect(within(deepDive).getByRole('button', { name: 'Notes: host only' })).toBeTruthy();
    expect(
      screen.getByText('1 private and 1 host-only cards stay on this device, across every page.'),
    ).toBeTruthy();
    expect(screen.getByText('Applies to your next room')).toBeTruthy();
  });

  it('keeps one ungrouped list on a one-page board', () => {
    render(
      <IdeaBoardLiveSharePanel
        board={makeBoard({ pages: [{ id: 'p1', title: 'Board', order: 0 }] })}
      />,
    );
    expect(screen.queryByRole('list', { name: 'Board' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Notes: host only' })).toBeTruthy();
  });

  it('publishes the policy in a hosted interview room', () => {
    const host = hostOf('interview');
    collab.current = host;
    render(<IdeaBoardLiveSharePanel board={makeBoard()} />);
    expect(screen.getByText('Live · 1 guest')).toBeTruthy();
    screen.getByRole('radio', { name: 'Comment' }).click();
    expect(host.patchInterviewRuntime).toHaveBeenCalled();
  });

  it('offers the same controls in a collab room, and they publish there too', () => {
    const host = hostOf('collab');
    collab.current = host;
    render(<IdeaBoardLiveSharePanel board={makeBoard()} />);
    expect(screen.getByText('Live · 1 guest')).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'Guests can' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: /Follow me/ })).toBeTruthy();
    expect(screen.getByText('Tools guests see')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Comment' }));
    expect(host.patchInterviewRuntime).toHaveBeenCalled();
    expect(host.updateInterviewSettings).not.toHaveBeenCalled();
  });

  it('offers Edit and Comment, and points to Lock for guests who should only look', () => {
    const host = hostOf('collab');
    collab.current = host;
    render(<IdeaBoardLiveSharePanel board={makeBoard()} />);
    const choices = within(screen.getByRole('radiogroup', { name: 'Guests can' }));
    expect(choices.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      'Edit',
      'Comment',
    ]);
    const lock = screen.getByRole('switch', { name: /Lock the board/ });
    expect(lock.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('To have guests only look, lock the board.')).toBeTruthy();
    fireEvent.click(lock);
    expect(host.setLocked).toHaveBeenCalledWith(true);
  });

  it('keeps Lock off until the room is live', () => {
    render(<IdeaBoardLiveSharePanel board={makeBoard()} />);
    expect(screen.getByRole('switch', { name: /Lock the board/ }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('shows the host’s choice under a lock, and publishes from it rather than from the lock', () => {
    const host = hostOf('interview', {
      locked: true,
      boardShare: { ...POLICY, guestAccess: 'comment' },
    });
    collab.current = host;
    render(<IdeaBoardLiveSharePanel board={makeBoard()} />);
    expect(screen.getByRole('radio', { name: 'Comment' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(
      screen.getByRole('switch', { name: /Lock the board/ }).getAttribute('aria-checked'),
    ).toBe('true');
    expect(screen.getByText(/Guests only look until you unlock it/)).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: /Cursors and presence/ }));
    const reduce = vi.mocked(host.patchInterviewRuntime).mock.calls[0]![0];
    const next = reduce({
      locked: true,
      boardShare: { ...POLICY, guestAccess: 'comment' },
    } as never);
    expect(next.boardShare).toMatchObject({ guestAccess: 'comment', presence: false });
    // The board-edit setting is untouched: comment access edits, and the lock is separate.
    expect(host.updateInterviewSettings).not.toHaveBeenCalled();
  });

  it('tells a guest what they may do', () => {
    collab.current = {
      isCollaborating: true,
      isHost: false,
      role: 'guest',
      session: {
        kind: 'interview',
        interviewRuntime: { boardShare: { ...POLICY, guestAccess: 'comment' } },
      },
      players: [],
    } as unknown as CanvasCollabApi;
    render(<IdeaBoardLiveSharePanel board={makeBoard()} />);
    expect(screen.getByText('You can comment')).toBeTruthy();
    expect(screen.queryByRole('radiogroup', { name: 'Guests can' })).toBeNull();
  });

  it('tells a guest the board is locked, and a spectator that they are watching', () => {
    const guestIn = (role: string, locked: boolean) =>
      ({
        isCollaborating: true,
        isHost: false,
        role,
        session: {
          kind: 'collab',
          interviewRuntime: { locked, boardShare: { ...POLICY, guestAccess: 'edit' } },
        },
        players: [],
      }) as unknown as CanvasCollabApi;
    collab.current = guestIn('guest', true);
    render(<IdeaBoardLiveSharePanel board={makeBoard()} />);
    expect(screen.getByText('Board locked')).toBeTruthy();
    cleanup();
    collab.current = guestIn('spectator', false);
    render(<IdeaBoardLiveSharePanel board={makeBoard()} />);
    expect(screen.getByText('Watching')).toBeTruthy();
  });
});
