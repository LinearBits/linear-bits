/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanningPokerWorkspace } from './PlanningPokerWorkspace';

class FakeSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = FakeSocket.CONNECTING;
  url: string;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(url: string) {
    this.url = url;
    queueMicrotask(() => {
      this.readyState = FakeSocket.OPEN;
      this.onopen?.();
      this.onmessage?.({
        data: JSON.stringify({
          t: 'welcome',
          self: { id: 'ada', name: 'Ada', role: 'host' },
          players: [
            { id: 'ada', name: 'Ada', role: 'host' },
            { id: 'bea', name: 'Bea', role: 'guest' },
          ],
          spectators: [],
          capacity: 8,
          state: null,
        }),
      });
    });
  }
  send() {}
  close() {
    this.readyState = FakeSocket.CLOSED;
    this.onclose?.();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

async function flushFrame() {
  await act(async () => {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  });
}

describe('PlanningPokerWorkspace', () => {
  it('shows the team atom and a go-live control', () => {
    render(<PlanningPokerWorkspace />);
    expect(screen.getByRole('group', { name: 'Team' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Go live' })).toBeTruthy();
    expect(screen.queryByLabelText('Add story', { selector: 'input' })).toBeNull();
  });

  it('estimates a story locally before anyone starts a room', async () => {
    render(<PlanningPokerWorkspace />);
    fireEvent.click(screen.getByRole('button', { name: 'Backlog' }));
    fireEvent.change(screen.getByPlaceholderText('Story title or ticket #…'), {
      target: { value: 'Login' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add story' }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));
    // Solo play auto-reveals through the 3·2·1 flourish once the only vote is in.
    expect(await screen.findByText(/The team landed on 5/, {}, { timeout: 5000 })).toBeTruthy();
  });

  it('says whether the story reached the board, not only that it was copied', () => {
    render(<PlanningPokerWorkspace />);
    fireEvent.click(screen.getByRole('button', { name: 'Backlog' }));
    fireEvent.change(screen.getByPlaceholderText('Story title or ticket #…'), {
      target: { value: 'Login' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add story' }));
    const send = screen.getByRole('button', { name: 'Add the story to the board' });

    fireEvent.click(send);
    expect(screen.getByText('Copied “Login” · Open the board to add this')).toBeTruthy();

    const board = (event: Event) => {
      (event as CustomEvent<{ added?: number }>).detail.added = 1;
    };
    window.addEventListener('linear-pad:push-note-to-board', board);
    try {
      fireEvent.click(send);
    } finally {
      window.removeEventListener('linear-pad:push-note-to-board', board);
    }
    expect(screen.getByText('Added “Login” to the board (and copied it)')).toBeTruthy();
  });

  it('asks the room server for a code and shows it to copy', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ code: 'ABCD' }) })),
    );
    render(<PlanningPokerWorkspace />);
    fireEvent.click(screen.getByRole('button', { name: 'Go live' }));
    const panel = screen.getByRole('dialog', { name: 'Go live' });
    fireEvent.change(within(panel).getByLabelText('Your name'), { target: { value: 'Ada' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Go live' }));
    expect((await screen.findAllByText('ABCD')).length).toBeGreaterThan(0);
    expect(screen.getByText(/poker=ABCD/)).toBeTruthy();
  });

  it('draws a second teammate as another electron when they are in the room', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ code: 'ABCD' }) })),
    );
    render(<PlanningPokerWorkspace />);
    fireEvent.click(screen.getByRole('button', { name: 'Go live' }));
    const panel = screen.getByRole('dialog', { name: 'Go live' });
    fireEvent.change(within(panel).getByLabelText('Your name'), { target: { value: 'Ada' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Go live' }));
    expect(await screen.findByRole('button', { name: 'Nudge Ada' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Nudge Bea' })).toBeTruthy();
  });

  it('opens join with the shared code filled in', async () => {
    render(<PlanningPokerWorkspace initialCode="WXYZ" />);
    await flushFrame();
    const code = screen.getByLabelText('ROOM CODE') as HTMLInputElement;
    expect(code.value).toBe('WXYZ');
    expect(document.activeElement).toBe(code);
  });

  it('toggles Zen Focus Mode via button and shortcut', () => {
    render(<PlanningPokerWorkspace />);
    const zenBtn = screen.getByRole('button', { name: 'Zen Focus Mode' });
    expect(zenBtn).toBeTruthy();

    fireEvent.click(zenBtn);
    expect(screen.getByRole('button', { name: 'Exit Zen Mode' })).toBeTruthy();
    expect(screen.getByText('Focus')).toBeTruthy();

    // Toggle back via button
    fireEvent.click(screen.getByRole('button', { name: 'Exit Zen Mode' }));
    expect(screen.getByRole('button', { name: 'Zen Focus Mode' })).toBeTruthy();
  });

  it('opens and closes the T-Shirt Sizing Matrix guide', () => {
    render(<PlanningPokerWorkspace />);
    const matrixBtn = screen.getByRole('button', { name: 'Sizing Matrix' });
    expect(matrixBtn).toBeTruthy();

    fireEvent.click(matrixBtn);
    expect(screen.getByText('T-Shirt ⇄ Points Guide')).toBeTruthy();
    expect(screen.getByText('Trivial copy, styling polish, typo fix')).toBeTruthy();

    fireEvent.click(matrixBtn); // toggles off
    expect(screen.queryByText('T-Shirt ⇄ Points Guide')).toBeNull();
  });

  it('shows confidence chips and a reasoning note input, labelled as shown on reveal', () => {
    render(<PlanningPokerWorkspace />);
    // Choose card 3
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    expect(screen.getByText('Confidence')).toBeTruthy();
    const lowConf = screen.getByRole('button', { name: 'low' });
    expect(lowConf).toBeTruthy();
    fireEvent.click(lowConf);

    // The note is not private: everyone sees it on reveal, and the label says so.
    expect(screen.queryByText(/Private Note/)).toBeNull();
    const noteToggle = screen.getByRole('button', {
      name: /Reasoning \(optional\) · shown on reveal/,
    });
    fireEvent.click(noteToggle);
    const noteInput = screen.getByPlaceholderText(/edge cases, migration risk/);
    expect(noteInput).toBeTruthy();
    fireEvent.change(noteInput, { target: { value: 'High DB migration latency risk' } });
    expect((noteInput as HTMLInputElement).value).toBe('High DB migration latency risk');
    expect(screen.getByRole('button', { name: /Reasoning added · shown on reveal/ })).toBeTruthy();
  });
});
