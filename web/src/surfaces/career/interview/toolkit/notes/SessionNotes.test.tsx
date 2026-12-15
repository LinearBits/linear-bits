/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initialNotesState } from './notesLogic';

const tool = vi.hoisted(() => ({ roomCode: 'ROOMA' as string | null }));
vi.mock('../toolkitStore', () => ({
  useToolkitTool: () => ({
    state: initialNotesState(),
    dispatch: vi.fn(),
    room: {
      solo: false,
      live: true,
      isHost: true,
      role: 'host',
      selfId: 'h',
      selfName: 'Host',
      peers: [],
      roomCode: tool.roomCode,
    },
  }),
}));
vi.mock('../useBoardPeople', () => ({ useBoardPeople: () => ({ people: [] }) }));
vi.mock('../../board/PinToRailButton', () => ({ PinToRailButton: () => null }));
vi.mock('../ToBoardButton', () => ({ ToBoardButton: () => null }));

import { SessionNotes } from './SessionNotes';

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

describe('SessionNotes drafts', () => {
  it("keeps one room's unsent decision out of another room's composer", () => {
    const view = render(<SessionNotes />);
    const composer = () => screen.getByRole('textbox', { name: 'Add to Decisions' });
    fireEvent.change(composer(), { target: { value: 'Hire Ada' } });

    tool.roomCode = 'ROOMB';
    view.rerender(<SessionNotes />);
    expect((composer() as HTMLInputElement).value).toBe('');

    tool.roomCode = 'ROOMA';
    view.rerender(<SessionNotes />);
    expect((composer() as HTMLInputElement).value).toBe('Hire Ada');
    const ownerSelect = screen.getByRole('combobox', { name: 'Owner' }) as HTMLSelectElement;
    expect(ownerSelect.options[0]?.textContent).toBe('Unassigned');
  });
});
