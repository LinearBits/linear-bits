/** @vitest-environment happy-dom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NumberDuel } from './NumberDuel';
import type { NdMsg, NdSharedState } from './useNumberDuelGame';

const { announce, view } = vi.hoisted(() => ({
  announce: vi.fn(),
  view: { locale: 'en' as 'en' | 'ar', reducedMotion: false },
}));
const send = vi.fn();
const publishState = vi.fn();
let receive: (message: NdMsg, fromId: string) => void;
const subscribe = vi.fn((handler: typeof receive) => {
  receive = handler;
  return vi.fn();
});
let sharedState: { game: string; nduel: NdSharedState };
let spectator = false;

vi.mock('../../net/useGameRoom', () => ({
  useGameRoom: () => ({
    self: { id: 'peer', name: 'Peer', role: spectator ? 'spectator' : 'guest' },
    peer: { id: 'host', name: 'Host', role: 'host' },
    players: [
      { id: 'host', name: 'Host', role: 'host' },
      { id: 'peer', name: 'Peer', role: 'guest' },
    ],
    connected: true,
    isSpectator: spectator,
    role: spectator ? 'spectator' : 'guest',
    sharedState,
    publishState,
    send,
    subscribe,
  }),
}));

vi.mock('@linearbits/sdk/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/sdk/ui')>()),
  announce,
}));

vi.mock('../../net/useMatchReporter', () => ({
  useMatchReporter: () => ({ report: vi.fn() }),
}));

vi.mock('../../locale', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../locale')>();
  return { ...actual, useGamesLocale: () => ({ locale: view.locale }) };
});

vi.mock('../../ui/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../ui/hooks')>()),
  usePrefersReducedMotion: () => view.reducedMotion,
}));

describe('Number Duel guest snapshots', () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    spectator = false;
    view.locale = 'en';
    view.reducedMotion = false;
    sharedState = {
      game: 'number-duel',
      nduel: {
        round: 1,
        phase: 'setup',
        attempts: [],
        counts: {},
        keeperName: 'Host',
        guesserName: 'Peer',
      },
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
    vi.clearAllMocks();
  });

  const render = async (snapshot?: Partial<NdSharedState>) => {
    if (snapshot) sharedState = { ...sharedState, nduel: { ...sharedState.nduel, ...snapshot } };
    await act(async () => root.render(<NumberDuel />));
  };

  const button = (label: string) =>
    [...container.querySelectorAll('button')].find(
      (element) => element.textContent?.trim() === label,
    );

  it('keeps the guest waiting during host setup, then allows a guess when the host locks', async () => {
    await render();
    expect(container.textContent).toContain('Host is thinking of a number');
    expect(button('Lock it in')).toBeUndefined();

    await render({ phase: 'watching' });

    expect(button('Guess 50')).toBeTruthy();
    expect(container.textContent).not.toContain('Your secret');
    await act(async () => button('Guess 50')?.click());
    expect(send).toHaveBeenCalledWith({ kind: 'guess', round: 1, value: 50 });
  });

  it('guesses with Enter from the slider, which holds focus', async () => {
    await render({ phase: 'watching' });

    const slider = container.querySelector<HTMLInputElement>('input[type="range"]');
    expect(document.activeElement).toBe(slider);
    await act(async () => {
      slider?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    expect(send).toHaveBeenCalledWith({ kind: 'guess', round: 1, value: 50 });
  });

  it("reads the keeper's answer to the guesser", async () => {
    await render({ phase: 'watching' });
    await act(async () => button('Guess 50')?.click());

    await act(async () =>
      receive(
        {
          kind: 'feedback',
          round: 1,
          value: 50,
          result: 'higher',
          heat: 'warm',
          frac: 0.6,
          count: 1,
        },
        'host',
      ),
    );

    expect(announce).toHaveBeenCalledWith('50: higher, Warm ☀️');
    expect(container.querySelector('ol[aria-label="Guess feed"]')?.children).toHaveLength(1);
  });

  it('hands focus back to the slider when the answer lands after a button guess', async () => {
    await render({ phase: 'watching' });
    await act(async () => button('Guess 50')?.click());
    const dropped = document.createElement('button');
    document.body.append(dropped);
    dropped.focus();
    dropped.remove();
    expect(document.activeElement).toBe(document.body);

    await act(async () =>
      receive(
        {
          kind: 'feedback',
          round: 1,
          value: 50,
          result: 'lower',
          heat: 'cold',
          frac: 0.2,
          count: 1,
        },
        'host',
      ),
    );

    expect(document.activeElement).toBe(container.querySelector('input[type="range"]'));
  });

  it('lets the guest keep the second-round secret while the host guesses', async () => {
    await render({
      round: 2,
      phase: 'waitingKeeper',
      keeperName: 'Peer',
      guesserName: 'Host',
    });
    expect(button('Lock it in')).toBeTruthy();
    await act(async () => button('Lock it in')?.click());
    expect(send).toHaveBeenCalledWith({ kind: 'ready' });

    await render({ phase: 'guessing' });

    expect(container.textContent).toContain('Your secret');
    expect(button('Guess 50')).toBeUndefined();
    await act(async () => receive({ kind: 'guess', round: 2, value: 50 }, 'host'));
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'feedback',
        round: 2,
        value: 50,
        result: 'correct',
        count: 1,
      }),
    );
  });

  it('shows the score chip and the still turn timer in the room language', async () => {
    view.reducedMotion = true;
    await render({ phase: 'watching' });
    expect(container.textContent).toContain('vs');
    expect(container.textContent).toContain('25s');

    view.locale = 'ar';
    await render();
    expect(container.textContent).toContain('ضد');
    expect(container.textContent).toContain('25 ث');
    expect(container.textContent).not.toContain('25s');
  });

  it('leaves spectator snapshots read-only', async () => {
    spectator = true;
    await render({ phase: 'watching' });

    expect(button('Lock it in')).toBeUndefined();
    expect(button('Guess 50')).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
    expect(publishState).not.toHaveBeenCalled();
  });
});
