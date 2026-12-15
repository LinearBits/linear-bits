/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initialRetroState, type RetroState } from './retroLogic';

const tool = vi.hoisted(() => ({
  dispatch: vi.fn(),
  state: null as RetroState | null,
}));
vi.mock('../toolkitStore', () => ({
  useToolkitTool: () => ({
    state: tool.state,
    dispatch: tool.dispatch,
    room: {
      solo: false,
      live: true,
      isHost: false,
      role: 'guest',
      selfId: 'me',
      selfName: 'Me',
      peers: [],
      roomCode: 'ROOMA',
    },
  }),
}));

import { RetroBoard } from './RetroBoard';

function withCard(text: string): RetroState {
  const state = initialRetroState();
  return {
    ...state,
    cards: [
      {
        id: 'c1',
        columnId: state.columns[0]!.id,
        text,
        authorId: 'me',
        authorName: 'Me',
        createdAt: 1,
      },
    ],
  };
}

afterEach(() => {
  cleanup();
  tool.dispatch.mockClear();
  tool.state = null;
  sessionStorage.clear();
});

describe('RetroBoard card editing', () => {
  it("opens the editor on the card's current words after someone else reworded it", () => {
    tool.state = withCard('First draft');
    const view = render(<RetroBoard />);
    tool.state = withCard('Reworded by the host');
    view.rerender(<RetroBoard />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit card' }));
    const editor = screen.getByRole('textbox', { name: 'Edit card' }) as HTMLTextAreaElement;
    expect(editor.value).toBe('Reworded by the host');
  });
});
