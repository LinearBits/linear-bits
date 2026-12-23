/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import {
  getUserSettings,
  mergeSettingsNamespace,
  putUserSettingsOnPageHide,
} from '@/platform/api/userSettingsApi';
import {
  mergeRoomsStudioAccountState,
  ROOMS_STUDIO_LOCAL_KEY,
  useRoomsStudioAccountState,
  parseRoomsStudioAccountState,
} from './useRoomsStudioAccountState';

/** The usePersonalizationAccess verdicts this hook reads, per viewer. */
const GUEST = { canMark: false, canSave: true, savesToAccount: false, planUnresolved: false };
const FREE = GUEST;
const PRO = { canMark: true, canSave: true, savesToAccount: true, planUnresolved: false };
const PRO_DEVICE_ONLY = { ...PRO, savesToAccount: false };

const viewer = vi.hoisted(() => ({
  auth: null as null | { userId: string; isAnonymous: boolean; loading: boolean },
  access: {
    canMark: false,
    canSave: true,
    savesToAccount: false,
    planUnresolved: false,
  },
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => viewer.auth }));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => viewer.access,
}));
vi.mock('@/platform/api/userSettingsApi', () => ({
  getUserSettings: vi.fn(),
  mergeSettingsNamespace: vi.fn(),
  putUserSettingsOnPageHide: vi.fn(),
}));

/** The stored settings blob the read-modify-write merges into. */
const server = vi.hoisted(() => ({ settings: {} as Record<string, unknown> }));

/** The roomsStudio record the last account write stored. */
function lastWrite(): unknown {
  return vi.mocked(mergeSettingsNamespace).mock.results.length ? server.settings.roomsStudio : null;
}

const VERSION = 'algorithms-quest-v1';

/** Signs the viewer in the way AuthProvider does: auth state and the account session together. */
function setViewer(auth: typeof viewer.auth): void {
  viewer.auth = auth;
  const id = auth && !auth.loading ? auth.userId : null;
  publishAccountSession({ id, anonymous: !id || auth?.isAnonymous !== false });
}

function Probe() {
  const state = useRoomsStudioAccountState(VERSION, 24);
  return (
    <div>
      <output data-testid="count">{state.completedCount}</output>
      <output data-testid="room">{state.lastRoom?.roomId ?? 'none'}</output>
      <output data-testid="status">{state.status}</output>
      <button tabIndex={0} onClick={() => state.completeQuestRoom(state.completedCount + 1)}>
        Complete next room
      </button>
      <button tabIndex={0} onClick={() => state.rememberRoom('algorithms-house', 'two-pointers')}>
        Choose room
      </button>
      <button tabIndex={0} onClick={state.retry}>
        Retry
      </button>
    </div>
  );
}

beforeEach(() => {
  resetAccountSessionForTests();
  window.localStorage.clear();
  setViewer(null);
  viewer.access = GUEST;
  vi.mocked(getUserSettings).mockReset();
  server.settings = {};
  vi.mocked(mergeSettingsNamespace).mockReset();
  vi.mocked(putUserSettingsOnPageHide).mockReset();
  vi.mocked(putUserSettingsOnPageHide).mockResolvedValue({ ok: true, data: {} } as never);
  vi.mocked(mergeSettingsNamespace).mockImplementation(async (key, update) => {
    server.settings = { ...server.settings, [key]: update(server.settings[key]) };
    return { ...server.settings } as never;
  });
});

afterEach(() => cleanup());

describe('3D Rooms Studio account state', () => {
  it('keeps Guest and Free progress in this browser, per owner, without account writes', () => {
    const guest = render(<Probe />);
    expect(screen.getByTestId('status').textContent).toBe('local');
    fireEvent.click(screen.getByRole('button', { name: 'Complete next room' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose room' }));
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(screen.getByTestId('room').textContent).toBe('two-pointers');
    expect(JSON.parse(window.localStorage.getItem(ROOMS_STUDIO_LOCAL_KEY) ?? 'null')).toEqual({
      owner: 'guest',
      state: {
        version: 1,
        quest: { contentVersion: VERSION, completedCount: 1 },
        lastRoom: { palaceId: 'algorithms-house', roomId: 'two-pointers' },
      },
    });
    guest.unmount();

    // The guest's next visit in this browser resumes where it left off.
    const again = render(<Probe />);
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(screen.getByTestId('room').textContent).toBe('two-pointers');
    again.unmount();

    // A Free account never sees the guest's record, and keeps its own.
    setViewer({ userId: 'free-user', isAnonymous: false, loading: false });
    viewer.access = FREE;
    const free = render(<Probe />);
    expect(screen.getByTestId('status').textContent).toBe('local');
    expect(screen.getByTestId('count').textContent).toBe('0');
    expect(screen.getByTestId('room').textContent).toBe('none');
    fireEvent.click(screen.getByRole('button', { name: 'Complete next room' }));
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(JSON.parse(window.localStorage.getItem(ROOMS_STUDIO_LOCAL_KEY) ?? 'null')).toMatchObject(
      {
        owner: 'free:free-user',
        state: { quest: { completedCount: 1 } },
      },
    );
    free.unmount();

    // Another Free account in the same browser starts empty.
    setViewer({ userId: 'free-other', isAnonymous: false, loading: false });
    render(<Probe />);
    expect(screen.getByTestId('count').textContent).toBe('0');

    expect(getUserSettings).not.toHaveBeenCalled();
    expect(mergeSettingsNamespace).not.toHaveBeenCalled();
    expect(putUserSettingsOnPageHide).not.toHaveBeenCalled();
  });

  it('keeps a Pro learner who chose this device only off the account', () => {
    setViewer({ userId: 'pro-user', isAnonymous: false, loading: false });
    viewer.access = PRO_DEVICE_ONLY;
    render(<Probe />);
    expect(screen.getByTestId('status').textContent).toBe('local');
    fireEvent.click(screen.getByRole('button', { name: 'Complete next room' }));
    window.dispatchEvent(new Event('pagehide'));
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(JSON.parse(window.localStorage.getItem(ROOMS_STUDIO_LOCAL_KEY) ?? 'null')).toMatchObject(
      {
        owner: 'free:pro-user',
        state: { quest: { completedCount: 1 } },
      },
    );
    expect(getUserSettings).not.toHaveBeenCalled();
    expect(mergeSettingsNamespace).not.toHaveBeenCalled();
    expect(putUserSettingsOnPageHide).not.toHaveBeenCalled();
  });

  it('saves nothing anywhere while the viewer cannot save', () => {
    viewer.access = { ...GUEST, canSave: false };
    render(<Probe />);
    fireEvent.click(screen.getByRole('button', { name: 'Complete next room' }));
    expect(screen.getByTestId('status').textContent).toBe('temporary');
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(window.localStorage.getItem(ROOMS_STUDIO_LOCAL_KEY)).toBeNull();
    expect(mergeSettingsNamespace).not.toHaveBeenCalled();
  });

  it('hydrates Pro progress and saves the new count and room choice together', async () => {
    setViewer({ userId: 'pro-user', isAnonymous: false, loading: false });
    viewer.access = PRO;
    vi.mocked(getUserSettings).mockResolvedValue({
      ok: true,
      data: {
        roomsStudio: {
          version: 1,
          quest: { contentVersion: VERSION, completedCount: 1 },
          lastRoom: { palaceId: 'algorithms-house', roomId: 'sliding-window' },
        },
      },
    } as never);
    render(<Probe />);

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('saved'));
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(screen.getByTestId('room').textContent).toBe('sliding-window');
    fireEvent.click(screen.getByRole('button', { name: 'Choose room' }));
    fireEvent.click(screen.getByRole('button', { name: 'Complete next room' }));

    await waitFor(() => expect(mergeSettingsNamespace).toHaveBeenCalled(), { timeout: 1500 });
    expect(lastWrite()).toEqual({
      version: 1,
      quest: { contentVersion: VERSION, completedCount: 2 },
      lastRoom: { palaceId: 'algorithms-house', roomId: 'two-pointers' },
    });
  });

  it('never lowers progress another tab or device saved after this one loaded', async () => {
    setViewer({ userId: 'pro-user', isAnonymous: false, loading: false });
    viewer.access = PRO;
    vi.mocked(getUserSettings).mockResolvedValue({
      ok: true,
      data: {
        roomsStudio: {
          version: 1,
          quest: { contentVersion: VERSION, completedCount: 3 },
          lastRoom: null,
        },
      },
    } as never);
    render(<Probe />);
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('saved'));
    expect(screen.getByTestId('count').textContent).toBe('3');

    // Meanwhile a phone opened doors 4 and 5.
    server.settings = {
      roomsStudio: {
        version: 1,
        quest: { contentVersion: VERSION, completedCount: 5 },
        lastRoom: { palaceId: 'algorithms-house', roomId: 'sliding-window' },
      },
    };
    fireEvent.click(screen.getByRole('button', { name: 'Choose room' }));

    await waitFor(() => expect(mergeSettingsNamespace).toHaveBeenCalled(), { timeout: 1500 });
    expect(vi.mocked(mergeSettingsNamespace).mock.calls.at(-1)?.[0]).toBe('roomsStudio');
    expect(lastWrite()).toEqual({
      version: 1,
      quest: { contentVersion: VERSION, completedCount: 5 },
      lastRoom: { palaceId: 'algorithms-house', roomId: 'two-pointers' },
    });
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('5'));
    expect(screen.getByTestId('status').textContent).toBe('saved');
  });

  it('sends a door opened just before the page hides in one keepalive PUT, not a read first', async () => {
    setViewer({ userId: 'pro-user', isAnonymous: false, loading: false });
    viewer.access = PRO;
    vi.mocked(getUserSettings).mockResolvedValue({
      ok: true,
      data: {
        roomsStudio: {
          version: 1,
          quest: { contentVersion: VERSION, completedCount: 3 },
          lastRoom: null,
        },
        settingsRevisions: { roomsStudio: 7 },
      },
    } as never);
    render(<Probe />);
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('saved'));

    // Inside the save debounce, the tab closes.
    fireEvent.click(screen.getByRole('button', { name: 'Complete next room' }));
    window.dispatchEvent(new Event('pagehide'));

    expect(putUserSettingsOnPageHide).toHaveBeenCalledTimes(1);
    expect(putUserSettingsOnPageHide).toHaveBeenCalledWith(
      {
        roomsStudio: {
          version: 1,
          quest: { contentVersion: VERSION, completedCount: 4 },
          lastRoom: null,
        },
      },
      { roomsStudio: 7 },
    );
    expect(mergeSettingsNamespace).not.toHaveBeenCalled();
  });

  it('reports a failed account write instead of claiming it saved', async () => {
    setViewer({ userId: 'pro-user', isAnonymous: false, loading: false });
    viewer.access = PRO;
    vi.mocked(getUserSettings).mockResolvedValue({ ok: true, data: {} } as never);
    vi.mocked(mergeSettingsNamespace).mockResolvedValue(null);
    render(<Probe />);
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('saved'));
    fireEvent.click(screen.getByRole('button', { name: 'Complete next room' }));
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('save-error'), {
      timeout: 1500,
    });
  });

  it('ignores an old Pro read after switching accounts and clears progress for Free', async () => {
    let resolveOld!: (value: unknown) => void;
    const oldRead = new Promise((resolve) => {
      resolveOld = resolve;
    });
    setViewer({ userId: 'pro-a', isAnonymous: false, loading: false });
    viewer.access = PRO;
    vi.mocked(getUserSettings)
      .mockReturnValueOnce(oldRead as never)
      .mockResolvedValueOnce({
        ok: true,
        data: {
          roomsStudio: {
            version: 1,
            quest: { contentVersion: VERSION, completedCount: 2 },
            lastRoom: { palaceId: 'algorithms-house', roomId: 'two-pointers' },
          },
        },
      } as never);
    const page = render(<Probe />);
    await waitFor(() => expect(getUserSettings).toHaveBeenCalledTimes(1));

    setViewer({ userId: 'pro-b', isAnonymous: false, loading: false });
    page.rerender(<Probe />);
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('2'));
    await act(async () => {
      resolveOld({
        ok: true,
        data: {
          roomsStudio: {
            version: 1,
            quest: { contentVersion: VERSION, completedCount: 19 },
            lastRoom: { palaceId: 'algorithms-house', roomId: 'sliding-window' },
          },
        },
      });
      await oldRead;
    });
    expect(screen.getByTestId('count').textContent).toBe('2');
    expect(screen.getByTestId('room').textContent).toBe('two-pointers');

    setViewer({ userId: 'free-c', isAnonymous: false, loading: false });
    viewer.access = FREE;
    page.rerender(<Probe />);
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('0'));
    expect(screen.getByTestId('room').textContent).toBe('none');
    expect(mergeSettingsNamespace).not.toHaveBeenCalled();
  });

  it('does not overwrite saved state after a failed read and retries without losing local edits', async () => {
    setViewer({ userId: 'pro-user', isAnonymous: false, loading: false });
    viewer.access = PRO;
    vi.mocked(getUserSettings)
      .mockResolvedValueOnce({ ok: false, status: 503 } as never)
      .mockResolvedValueOnce({
        ok: true,
        data: {
          roomsStudio: {
            version: 1,
            quest: { contentVersion: VERSION, completedCount: 2 },
            lastRoom: null,
          },
        },
      } as never);
    render(<Probe />);
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('load-error'));
    fireEvent.click(screen.getByRole('button', { name: 'Choose room' }));
    expect(mergeSettingsNamespace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('2'));
    expect(screen.getByTestId('room').textContent).toBe('two-pointers');
  });

  it('merges a save over the stored record without lowering the quest count', () => {
    const local = {
      version: 1 as const,
      quest: { contentVersion: VERSION, completedCount: 3 },
      lastRoom: { palaceId: 'algorithms-house', roomId: 'two-pointers' },
    };
    const stored = {
      version: 1,
      quest: { contentVersion: VERSION, completedCount: 5 },
      lastRoom: { palaceId: 'algorithms-house', roomId: 'sliding-window' },
    };
    expect(mergeRoomsStudioAccountState(stored, local, VERSION, 24, true)).toEqual({
      ...local,
      quest: { contentVersion: VERSION, completedCount: 5 },
    });
    expect(mergeRoomsStudioAccountState(stored, local, VERSION, 24, false).lastRoom).toEqual(
      stored.lastRoom,
    );
    expect(mergeRoomsStudioAccountState(null, local, VERSION, 24, false).quest.completedCount).toBe(
      3,
    );
  });

  it('rejects malformed, future-version, and out-of-range saved records', () => {
    expect(parseRoomsStudioAccountState({ version: 2 }, VERSION, 24).quest.completedCount).toBe(0);
    expect(
      parseRoomsStudioAccountState(
        {
          version: 1,
          quest: { contentVersion: 'old', completedCount: 20 },
          lastRoom: { palaceId: 'bad/path', roomId: 'room' },
        },
        VERSION,
        24,
      ),
    ).toEqual({
      version: 1,
      quest: { contentVersion: VERSION, completedCount: 0 },
      lastRoom: null,
    });
    expect(
      parseRoomsStudioAccountState(
        {
          version: 1,
          quest: { contentVersion: VERSION, completedCount: 99 },
        },
        VERSION,
        24,
      ).quest.completedCount,
    ).toBe(24);
  });
});
