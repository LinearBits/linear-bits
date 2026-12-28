/**
 * @vitest-environment happy-dom
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamesLocaleProvider } from '../locale';
import { getGame } from '../registry';
import { useAuth, type AuthApi } from '../auth';
import { fetchNewRoomCode } from '@linearbits/realtime';
import { OpenGameSheet } from './OpenGameSheet';

const connect = vi.fn();

vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({
    connect,
    status: 'idle',
    error: null,
    sharedState: null,
    role: null,
    publishState: vi.fn(),
  }),
}));

vi.mock('@linearbits/realtime', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/realtime')>();
  return { ...actual, fetchNewRoomCode: vi.fn(async () => 'ABCD') };
});

vi.mock('../auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../auth')>();
  return { ...actual, useAuth: vi.fn() };
});

describe('OpenGameSheet', () => {
  let root: Root;
  let container: HTMLDivElement;
  let ensureSignedIn: ReturnType<typeof vi.fn>;
  const ticTacToe = getGame('tic-tac-toe')!;

  beforeEach(() => {
    ensureSignedIn = vi.fn(async () => 'profile-1');
    vi.mocked(useAuth).mockReturnValue({
      configured: false,
      ensureSignedIn,
      updateMyProfile: vi.fn(async () => null),
    } as unknown as AuthApi);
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

  const render = (onOpening = vi.fn()) => {
    const done = act(() => {
      root.render(
        <GamesLocaleProvider>
          <OpenGameSheet game={ticTacToe} onOpening={onOpening} onBack={vi.fn()} />
        </GamesLocaleProvider>,
      );
    });
    return { onOpening, done };
  };

  const clickOpen = async () => {
    // Matches the idle label and the in-flight one, so a second tap still lands
    // on the same button.
    const button = [...container.querySelectorAll('button')].find(
      (b) =>
        b.textContent?.includes('Open and wait for others') || b.textContent?.includes('Opening'),
    );
    expect(button).toBeTruthy();
    await act(async () => button?.click());
  };

  const typeName = async (value: string) => {
    const input = container.querySelector<HTMLInputElement>('input');
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, value);
      input?.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('opens a room for one player and reports the staged game', async () => {
    const { onOpening, done } = render();
    await done;

    await typeName('Ada');
    await clickOpen();

    expect(fetchNewRoomCode).toHaveBeenCalled();
    expect(onOpening).toHaveBeenCalledWith(ticTacToe);
    expect(connect).toHaveBeenCalledWith('ABCD', 'Ada', { capacity: 2 });
    expect(ensureSignedIn).not.toHaveBeenCalled();
  });

  it('says the room waits for the missing players', async () => {
    const { done } = render();
    await done;

    expect(container.textContent).toContain('Needs 2 players');
  });

  it('needs a name before it can open anything', async () => {
    const { done } = render();
    await done;

    await clickOpen();

    expect(connect).not.toHaveBeenCalled();
  });

  it('creates a single room even when tapped twice during a slow code fetch', async () => {
    let releaseCode: (code: string) => void = () => {};
    vi.mocked(fetchNewRoomCode).mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          releaseCode = resolve;
        }),
    );

    const { done } = render();
    await done;

    await typeName('Ada');
    await clickOpen();
    await clickOpen();
    await act(async () => releaseCode('ABCD'));

    expect(fetchNewRoomCode).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('opens one room when Enter is pressed twice before the screen updates', async () => {
    const { done } = render();
    await done;
    await typeName('Ada');

    const input = container.querySelector<HTMLInputElement>('input');
    expect(input?.getAttribute('enterkeyhint')).toBe('go');
    await act(async () => {
      input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    expect(fetchNewRoomCode).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('surfaces a failed open and allows a retry', async () => {
    vi.mocked(fetchNewRoomCode).mockRejectedValueOnce(new Error('game server unreachable'));

    const { done } = render();
    await done;

    await typeName('Ada');
    await clickOpen();

    expect(container.textContent).toContain('game server unreachable');
    expect(connect).not.toHaveBeenCalled();

    await clickOpen();

    expect(connect).toHaveBeenCalledWith('ABCD', 'Ada', { capacity: 2 });
  });
});
