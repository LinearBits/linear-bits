/** @vitest-environment happy-dom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { announce } from '@linearbits/sdk/ui';
import { writeLobbyPlayerName } from '../../store/games/lobbyPrefs';
import { useAuth, type AuthApi } from '../auth';
import { GamesLocaleProvider } from '../locale';
import { Lobby } from './Lobby';

const connect = vi.fn();

vi.mock('@linearbits/sdk/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/sdk/ui')>();
  return { ...actual, announce: vi.fn() };
});

const roomStatus = vi.hoisted(() => ({ value: 'idle' }));

vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({
    connect,
    disconnect: vi.fn(),
    status: roomStatus.value,
    error: null,
    sharedState: null,
    role: null,
    publishState: vi.fn(),
  }),
}));

vi.mock('../auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../auth')>();
  return { ...actual, useAuth: vi.fn() };
});

const showRoom = vi.fn();

vi.mock('../../lib/navigation/GamesNav', () => ({
  useGamesNav: () => ({ showRoom, roomUrl: () => '/games/room/ABCD' }),
}));

const personalRoom = vi.hoisted(() => ({ code: null as string | null }));

vi.mock('../../platform', () => ({ getPersonalRoomCode: () => personalRoom.code }));

vi.mock('@linearbits/realtime', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/realtime')>();
  return { ...actual, hasConfiguredServer: () => true };
});

describe('Lobby joining', () => {
  let root: Root;
  let container: HTMLDivElement;
  let ensureSignedIn: ReturnType<typeof vi.fn>;
  let updateMyProfile: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    ensureSignedIn = vi.fn(async () => 'profile-1');
    updateMyProfile = vi.fn(async () => null);
    vi.mocked(useAuth).mockReturnValue({
      configured: true,
      isAnonymous: true,
      profile: null,
      ensureSignedIn,
      updateMyProfile,
    } as unknown as AuthApi);
    writeLobbyPlayerName('Audit player');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <GamesLocaleProvider>
          <Lobby prefillRoom="ABCD" />
        </GamesLocaleProvider>,
      );
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    roomStatus.value = 'idle';
    localStorage.clear();
    vi.clearAllMocks();
  });

  const clickJoin = async (label = 'Join room') => {
    const button = [...container.querySelectorAll('button')].find(
      (element) => element.textContent?.trim() === label,
    );
    expect(button).toBeTruthy();
    await act(async () => button?.click());
  };

  it.each([
    ['Join room', 'sign-in'],
    ['Join room', 'profile'],
    ['Watch instead', 'sign-in'],
    ['Watch instead', 'profile'],
  ])('shows a %s preparation failure from %s without joining', async (button, stage) => {
    const failure = new Error('Could not save your player identity.');
    (stage === 'sign-in' ? ensureSignedIn : updateMyProfile).mockRejectedValueOnce(failure);

    await clickJoin(button);

    expect(container.textContent).toContain(failure.message);
    expect(connect).not.toHaveBeenCalled();
    expect(showRoom).not.toHaveBeenCalled();
  });

  it('clears a previous preparation error when a retry joins successfully', async () => {
    ensureSignedIn.mockRejectedValueOnce(new Error('Try joining again.'));
    await clickJoin();
    expect(container.textContent).toContain('Try joining again.');

    await clickJoin();

    expect(container.textContent).not.toContain('Try joining again.');
    expect(connect).toHaveBeenCalledWith('ABCD', 'Audit player', { asSpectator: false });
    expect(showRoom).toHaveBeenCalledWith('ABCD');
  });

  it('keeps a signed-in account name when joining under a lobby name', async () => {
    vi.mocked(useAuth).mockReturnValue({
      configured: true,
      isAnonymous: false,
      profile: null,
      ensureSignedIn,
      updateMyProfile,
    } as unknown as AuthApi);
    await act(async () => {
      root.render(
        <GamesLocaleProvider>
          <Lobby prefillRoom="ABCD" />
        </GamesLocaleProvider>,
      );
    });

    await clickJoin();

    expect(ensureSignedIn).toHaveBeenCalled();
    expect(updateMyProfile).not.toHaveBeenCalled();
    expect(connect).toHaveBeenCalledWith('ABCD', 'Audit player', { asSpectator: false });
  });

  it('joins once however often the button is pressed while the sign-in is still running', async () => {
    let finishSignIn: (id: string) => void = () => {};
    ensureSignedIn.mockImplementationOnce(
      () => new Promise<string>((resolve) => (finishSignIn = resolve)),
    );
    const join = [...container.querySelectorAll('button')].find(
      (element) => element.textContent?.trim() === 'Join room',
    );

    await act(async () => {
      join?.click();
      join?.click();
    });
    await act(async () => finishSignIn('profile-1'));

    expect(connect).toHaveBeenCalledTimes(1);
    expect(showRoom).toHaveBeenCalledTimes(1);
  });

  it('keeps visible labels attached when name and room fields are already filled', () => {
    for (const label of ['Your name', 'Room code']) {
      const field = container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
      expect(field?.value).toBeTruthy();
      expect(
        [...container.querySelectorAll('label')].find((el) => el.htmlFor === field?.id)
          ?.textContent,
      ).toBe(label);
    }
    expect(connect).not.toHaveBeenCalled();
  });

  it('joins with Enter from the room code or the name field, once', async () => {
    const code = container.querySelector<HTMLInputElement>('input[aria-label="Room code"]');
    expect(code?.getAttribute('autocomplete')).toBe('off');
    await act(async () => {
      code?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(connect).toHaveBeenCalledWith('ABCD', 'Audit player', { asSpectator: false });

    const name = container.querySelector<HTMLInputElement>('input[aria-label="Your name"]');
    await act(async () => {
      name?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it('ignores Enter while the room is still connecting', async () => {
    roomStatus.value = 'connecting';
    await act(async () => {
      root.render(
        <GamesLocaleProvider>
          <Lobby prefillRoom="ABCD" />
        </GamesLocaleProvider>,
      );
    });

    for (const label of ['Room code', 'Your name']) {
      const input = container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
      expect(input).toBeTruthy();
      await act(async () => {
        input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      });
    }

    expect(ensureSignedIn).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });

  it('uses a join-specific fallback for a non-Error preparation rejection', async () => {
    ensureSignedIn.mockRejectedValueOnce(null);

    await clickJoin();

    expect(container.textContent).toContain('Could not join the room.');
    expect(connect).not.toHaveBeenCalled();
  });
});

describe('Lobby personal room code', () => {
  it('tells screen-reader users the code was copied', async () => {
    vi.mocked(useAuth).mockReturnValue({
      configured: true,
      isAnonymous: true,
      profile: null,
      ensureSignedIn: vi.fn(),
      updateMyProfile: vi.fn(),
    } as unknown as AuthApi);
    personalRoom.code = 'WXYZ';
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <GamesLocaleProvider>
          <Lobby />
        </GamesLocaleProvider>,
      );
    });

    const copy = container.querySelector<HTMLButtonElement>('button[aria-label="Copy code"]');
    expect(copy).toBeTruthy();
    await act(async () => copy?.click());

    expect(writeText).toHaveBeenCalledWith('/games/room/ABCD');
    expect(announce).toHaveBeenCalledWith('Copied!');
    act(() => root.unmount());
    container.remove();
    personalRoom.code = null;
    localStorage.clear();
    vi.clearAllMocks();
  });
});
