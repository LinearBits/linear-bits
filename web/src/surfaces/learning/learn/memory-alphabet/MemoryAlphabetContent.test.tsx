/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetMemoryAlphabetPrefsForTests } from '@/store/user-prefs/memoryAlphabetPrefs';
import {
  EMPTY_MEMORY_ALPHABET_ROOM,
  type MemoryAlphabetRoom,
} from '@/store/user-prefs/memoryAlphabetRoom';
import { ALL_PEGS } from './pegs';
const { openAuthDialog, auth, getSettings, mergeSettings } = vi.hoisted(() => ({
  openAuthDialog: vi.fn(),
  auth: {
    current: null as {
      userId: string;
      isAnonymous: boolean;
      loading: boolean;
      identityEpoch: number;
      profile?: { plan_id: string; subscription_status: string };
    } | null,
  },
  getSettings: vi.fn(),
  mergeSettings: vi.fn(),
}));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.current }));
vi.mock('@/platform/api/userSettingsApi', () => ({
  getUserSettings: getSettings,
  mergeUserSettings: mergeSettings,
}));
const { MemoryAlphabetContent } = await import('./MemoryAlphabetContent');
/** The browser copy guests and Free accounts keep, tagged with its owner. */
const LOCAL_CHOICES_KEY = 'linear-pad:memory-alphabet:choices:v1';
const editor = () => screen.getByTestId('peg-inspector');
const board = () => screen.getByRole('tabpanel', { name: 'My alphabet' });
const openZero = () => fireEvent.click(within(board()).getByRole('button', { name: /^0:/ }));
const closePicker = () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
const pick = () => {
  openZero();
  fireEvent.click(within(editor()).getAllByRole('radio')[0]!);
};
const progress = () => screen.getByRole('progressbar').getAttribute('value');
/** Every panel but Build is a lazy chunk: click its tab, then wait for it to paint. */
const showTab = async (name: string) => {
  const tab = screen.getByRole('tab', { name });
  fireEvent.click(tab);
  const panel = document.getElementById(tab.getAttribute('aria-controls')!)!;
  await waitFor(() => expect(panel.firstElementChild).toBeTruthy());
};
beforeEach(() => {
  vi.clearAllMocks();
  auth.current = null;
  getSettings.mockReset().mockResolvedValue({ ok: true, data: {} });
  mergeSettings.mockReset().mockImplementation(async (patch) => patch);
  localStorage.clear();
  sessionStorage.clear();
  resetMemoryAlphabetPrefsForTests();
  window.history.replaceState(null, '', '/learn/memory-alphabet');
});
afterEach(() => vi.restoreAllMocks());

const setSignedIn = () => {
  auth.current = {
    userId: 'alice',
    isAnonymous: false,
    loading: false,
    identityEpoch: 0,
    profile: { plan_id: 'pro', subscription_status: 'active' },
  };
};
const waitForAccount = async () => {
  await waitFor(() =>
    expect(
      (screen.getByRole('button', { name: 'Save my alphabet' }) as HTMLButtonElement).disabled,
    ).toBe(false),
  );
};
const roomWithCenter: MemoryAlphabetRoom = {
  ...EMPTY_MEMORY_ALPHABET_ROOM,
  items: [
    {
      id: 'account-center',
      locus: 'center',
      cueId: 'inside',
      pegId: 'n0',
      optionId: 'n0-ring',
      memory: 'Account reminder',
      timeCue: 'noon',
      time: '12:00',
    },
  ],
};
describe('Memory Alphabet studio', () => {
  it("keeps a signed-in Free learner's alphabet in this browser and offers Pro for the account", () => {
    auth.current = {
      userId: 'free',
      isAnonymous: false,
      loading: false,
      identityEpoch: 0,
      profile: { plan_id: 'free', subscription_status: 'active' },
    };
    render(<MemoryAlphabetContent />);
    pick();
    closePicker();
    expect(progress()).toBe('1');
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(JSON.parse(localStorage.getItem(LOCAL_CHOICES_KEY) ?? 'null')).toMatchObject({
      owner: 'account:free',
    });

    const save = document.querySelector<HTMLElement>('header .mas-button--primary')!;
    expect(save.textContent).toBe('Get Pro to save');
    expect(save.querySelector('[data-pro-lock]')).toBeTruthy();
    expect(
      screen.getAllByText(
        'Your choices are saved in this browser. Get Pro to save them to your account.',
      ).length,
    ).toBeGreaterThan(0);
    expect(
      (screen.getByRole('button', { name: 'Download backup' }) as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(
      (screen.getByRole('button', { name: 'Print alphabet' }) as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(getSettings).not.toHaveBeenCalled();
    expect(mergeSettings).not.toHaveBeenCalled();
  });
  it('uses a free account prompt for the guest Save action', () => {
    const headerSave = () => document.querySelector<HTMLElement>('header .mas-button--primary')!;
    auth.current = {
      userId: '',
      isAnonymous: true,
      loading: true,
      identityEpoch: 0,
    };
    const view = render(<MemoryAlphabetContent />);
    expect(headerSave().querySelector('[data-pro-lock]')).toBeNull();

    auth.current = { ...auth.current, loading: false };
    view.rerender(<MemoryAlphabetContent />);
    expect(headerSave().textContent).toBe('Sign in to save to account');
    expect(headerSave().querySelector('.lucide-check')).toBeTruthy();
    expect(headerSave().querySelector('[data-pro-lock]')).toBeNull();
  });
  it('shows a Pro member Save without a lock', async () => {
    setSignedIn();
    render(<MemoryAlphabetContent />);
    await waitForAccount();
    const save = screen.getByRole('button', { name: 'Save my alphabet' });
    expect(save.querySelector('.lucide-check')).toBeTruthy();
    expect(save.querySelector('[data-pro-lock]')).toBeNull();
  });
  it('offers 36 symbols and a clear guest-save boundary', () => {
    render(<MemoryAlphabetContent />);
    expect(
      screen.getByRole('heading', { name: 'One picture for every digit and letter.', level: 1 }),
    ).toBeTruthy();
    expect(within(board()).getByRole('button', { name: '0: Choose a picture' })).toBeTruthy();
    expect(within(board()).getByRole('button', { name: 'Z: Choose a picture' })).toBeTruthy();
    expect(board().querySelector('.mas-grid[data-density="atlas"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Focus' }));
    expect(document.getElementById('alphabet-card-n0')?.hasAttribute('data-front')).toBe(true);
    expect(document.querySelector('[data-testid="mas-deck-number"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Chart' }));
    expect(board().querySelector('.mas-grid[data-density="chart"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Recall' }));
    expect(board().querySelector('.mas-grid[data-hide-names]')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Atlas' }));
    expect(
      screen.getByText(
        'Try the alphabet now. It is saved in this browser, and you can back it up or print it for free. Sign in and get Pro to save it to your account.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Your draft is saved in this browser. Sign in and get Pro to keep your alphabet across devices.',
      ),
    ).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Download backup' }) as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(
      (screen.getByRole('button', { name: 'Print alphabet' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });
  it('separates digits from letters and gives each collection its own progress', () => {
    render(<MemoryAlphabetContent />);
    const numbers = screen.getByRole('region', { name: 'Numbers 0–9' });
    const letters = screen.getByRole('region', { name: 'Letters A–Z' });
    expect(within(numbers).getAllByRole('button', { name: /^\d:/ })).toHaveLength(10);
    expect(within(letters).getAllByRole('button', { name: /^[A-Z]:/ })).toHaveLength(26);
    pick();
    closePicker();
    expect(within(numbers).getByLabelText('Numbers 0–9: 1 / 10 pictures chosen')).toBeTruthy();
    expect(within(letters).getByLabelText('Letters A–Z: 0 / 26 pictures chosen')).toBeTruthy();
    fireEvent.click(within(numbers).getByRole('button', { name: 'Connect numbers' }));
    expect(screen.getByRole('tabpanel', { name: 'Number stories' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Number stories' }));
  });
  it('opens the picture picker from a tap on the front stack card', () => {
    render(<MemoryAlphabetContent />);
    fireEvent.click(screen.getByRole('radio', { name: 'Focus' }));
    const trigger = within(board()).getByRole('button', { name: '0: Choose a picture' });
    fireEvent.pointerDown(trigger, { button: 0, clientX: 240, clientY: 90 });
    fireEvent.pointerUp(trigger, { button: 0, clientX: 242, clientY: 91 });
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
  });

  it('opens the chosen card in a dialog and returns keyboard focus when dismissed', () => {
    render(<MemoryAlphabetContent />);
    expect(screen.queryByRole('dialog')).toBeNull();
    const trigger = within(board()).getByRole('button', { name: 'A: Choose a picture' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(within(editor()).getAllByRole('radio')).toHaveLength(8);
    closePicker();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });
  it('keeps guest choices in this browser without unexpected selection movement', () => {
    render(<MemoryAlphabetContent />);
    pick();
    expect(progress()).toBe('1');
    expect(
      within(board()).getByRole('button', { name: `0: ${ALL_PEGS[0]!.options[0]!.name}` }),
    ).toBeTruthy();
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(JSON.parse(localStorage.getItem(LOCAL_CHOICES_KEY) ?? 'null')).toMatchObject({
      owner: 'guest',
    });
    expect(sessionStorage.length).toBe(0);
    expect(getSettings).not.toHaveBeenCalled();
    expect(mergeSettings).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Choose a picture for 0' })).toBeTruthy();
    closePicker();
    fireEvent.click(screen.getByRole('button', { name: 'Next empty' }));
    expect(screen.getByRole('dialog', { name: 'Choose a picture for 1' })).toBeTruthy();
  });
  it('keeps the typed word in view while filling its missing pictures', async () => {
    render(<MemoryAlphabetContent />);
    await showTab('Try a word');
    const word = (await screen.findByRole('textbox', {
      name: /spell it out/i,
    })) as HTMLInputElement;
    fireEvent.change(word, { target: { value: 'CODE' } });

    fireEvent.click(screen.getByRole('button', { name: 'C has no picture yet — choose one' }));
    expect(screen.getByRole('dialog', { name: 'Choose a picture for C' })).toBeTruthy();
    fireEvent.click(within(editor()).getByRole('radio', { name: 'Cat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next peg' }));
    expect(screen.getByRole('dialog', { name: 'Choose a picture for O' })).toBeTruthy();

    closePicker();
    expect(screen.getByRole('tab', { name: 'Try a word' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(word.value).toBe('CODE');
    expect(window.location.hash).toBe('#spell');
    expect(screen.getByRole('img', { name: 'C is Cat' })).toBeTruthy();
  });
  it('creates an explicit temporary draft handoff when sign-in is requested', () => {
    render(<MemoryAlphabetContent />);
    pick();
    closePicker();
    fireEvent.click(screen.getAllByRole('button', { name: 'Sign in to save to account' })[0]!);
    expect(openAuthDialog).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'memory-alphabet', tab: 'signup' }),
    );
    expect(sessionStorage.length).toBe(1);
    expect(localStorage.getItem(LOCAL_CHOICES_KEY)).toBeNull();
  });
  it('stages an edited story before the header sign-in handoff and warns about an unkept draft', async () => {
    render(<MemoryAlphabetContent />);
    await showTab('Number stories');
    fireEvent.change(screen.getByRole('textbox', { name: 'Story title' }), {
      target: { value: 'A code worth remembering' },
    });
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: 'Numbers to remember' }), {
      target: { value: '0010' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create story' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Sign in to save to account' })[0]!);
    expect(openAuthDialog).toHaveBeenCalled();
    const handoff = JSON.parse(sessionStorage.getItem(sessionStorage.key(0)!)!);
    expect(handoff.document.stories).toEqual([
      expect.objectContaining({ title: 'A code worth remembering', digits: '0010' }),
    ]);
    expect(localStorage.getItem(LOCAL_CHOICES_KEY)).toBeNull();
  });
  it('backs up the synchronously staged room and story drafts together', async () => {
    setSignedIn();
    const createObjectURL = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:alphabet-backup');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<MemoryAlphabetContent />);
    await waitForAccount();
    await showTab('Number stories');
    fireEvent.change(screen.getByRole('textbox', { name: 'Numbers to remember' }), {
      target: { value: '0010' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create story' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Story title' }), {
      target: { value: 'Backup story' },
    });
    await showTab('Memory House');
    fireEvent.click(screen.getByText('Your custom memory room', { exact: true }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Room name' }), {
      target: { value: 'Backup kitchen' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'What do you want to remember?' }), {
      target: { value: 'Backup keys' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Download backup' }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0]![0] as Blob;
    const document = JSON.parse(await blob.text());
    expect(document.stories).toEqual([
      expect.objectContaining({ title: 'Backup story', digits: '0010' }),
    ]);
    expect(document.room).toEqual(
      expect.objectContaining({
        title: 'Backup kitchen',
        items: [expect.objectContaining({ memory: 'Backup keys' })],
      }),
    );
    expect(mergeSettings).not.toHaveBeenCalled();
  });
  it('stages dirty room edits before merging a guest room and preserves both on the next save', async () => {
    const view = render(<MemoryAlphabetContent />);
    await showTab('Memory House');
    fireEvent.click(screen.getByText('Your custom memory room', { exact: true }));
    fireEvent.change(screen.getByRole('textbox', { name: 'What do you want to remember?' }), {
      target: { value: 'Guest keys' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Place item' }));
    getSettings.mockResolvedValue({ ok: true, data: { memoryAlphabetRoom: roomWithCenter } });
    setSignedIn();
    view.rerender(<MemoryAlphabetContent />);
    await waitForAccount();
    fireEvent.click(await screen.findByRole('button', { name: 'Center table: Account reminder' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'What do you want to remember?' }), {
      target: { value: 'Edited account reminder' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Use my draft' }));
    expect(screen.queryByRole('button', { name: 'Use my draft' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save my alphabet' }));
    await waitFor(() => expect(mergeSettings).toHaveBeenCalledTimes(1));
    expect(mergeSettings.mock.calls[0]![0].memoryAlphabetRoom.items).toEqual([
      expect.objectContaining({ locus: 'entry', memory: 'Guest keys' }),
      expect.objectContaining({ locus: 'center', memory: 'Edited account reminder' }),
    ]);
  });
  it('leaves the previous Undo available when a guest room import conflicts', async () => {
    const view = render(<MemoryAlphabetContent />);
    await showTab('Memory House');
    fireEvent.click(screen.getByText('Your custom memory room', { exact: true }));
    fireEvent.change(screen.getByRole('textbox', { name: 'What do you want to remember?' }), {
      target: { value: 'Guest keys' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Place item' }));
    getSettings.mockResolvedValue({
      ok: true,
      data: {
        memoryAlphabetRoom: {
          ...roomWithCenter,
          items: [{ ...roomWithCenter.items[0]!, locus: 'entry' }],
        },
      },
    });
    setSignedIn();
    view.rerender(<MemoryAlphabetContent />);
    await waitForAccount();
    fireEvent.click(screen.getByRole('tab', { name: 'My alphabet' }));
    pick();
    closePicker();
    expect(progress()).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'Use my draft' }));
    expect(screen.getByRole('button', { name: 'Use my draft' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(progress()).toBe('0');
  });
  it('stages new room edits before retrying a failed account save', async () => {
    setSignedIn();
    mergeSettings.mockResolvedValueOnce(null);
    render(<MemoryAlphabetContent />);
    await waitForAccount();
    await showTab('Memory House');
    fireEvent.click(screen.getByText('Your custom memory room', { exact: true }));
    fireEvent.change(screen.getByRole('textbox', { name: 'What do you want to remember?' }), {
      target: { value: 'First reminder' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save my alphabet' }));
    await screen.findByRole('button', { name: 'Try again' });
    fireEvent.change(screen.getByRole('textbox', { name: 'What do you want to remember?' }), {
      target: { value: 'Corrected reminder' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(mergeSettings).toHaveBeenCalledTimes(2));
    expect(mergeSettings.mock.calls[1]![0].memoryAlphabetRoom.items[0].memory).toBe(
      'Corrected reminder',
    );
  });
  it('keeps unsaved account edits while auth re-checks the same session', async () => {
    setSignedIn();
    const view = render(<MemoryAlphabetContent />);
    await waitForAccount();
    pick();
    closePicker();
    expect(progress()).toBe('1');
    // A backend flap: the identity is kept but marked unverified.
    auth.current = { ...auth.current!, authUnavailable: true } as typeof auth.current;
    view.rerender(<MemoryAlphabetContent />);
    expect(progress()).toBe('1');
    auth.current = { ...auth.current!, authUnavailable: false } as typeof auth.current;
    view.rerender(<MemoryAlphabetContent />);
    await waitForAccount();
    expect(progress()).toBe('1');
    expect(getSettings).toHaveBeenCalledTimes(1);
  });
  it('drops the account document when the learner signs out during an auth flap', async () => {
    setSignedIn();
    const view = render(<MemoryAlphabetContent />);
    await waitForAccount();
    pick();
    closePicker();
    auth.current = { ...auth.current!, authUnavailable: true } as typeof auth.current;
    view.rerender(<MemoryAlphabetContent />);
    expect(progress()).toBe('1');
    auth.current = {
      userId: null,
      isAnonymous: true,
      loading: false,
      identityEpoch: 0,
    } as unknown as typeof auth.current;
    view.rerender(<MemoryAlphabetContent />);
    expect(progress()).toBe('0');
    expect(screen.queryByRole('button', { name: 'Save my alphabet' })).toBeNull();
  });
  it('does not hold a signed-out account for its unverified return', async () => {
    setSignedIn();
    const view = render(<MemoryAlphabetContent />);
    await waitForAccount();
    auth.current = { ...auth.current!, authUnavailable: true } as typeof auth.current;
    view.rerender(<MemoryAlphabetContent />);
    auth.current = {
      userId: null,
      isAnonymous: true,
      loading: true,
      identityEpoch: 0,
    } as unknown as typeof auth.current;
    view.rerender(<MemoryAlphabetContent />);
    setSignedIn();
    auth.current = { ...auth.current!, authUnavailable: true } as typeof auth.current;
    view.rerender(<MemoryAlphabetContent />);
    await act(async () => {});
    expect(getSettings).toHaveBeenCalledTimes(1);
  });
  it('retries failed account hydration without trying to stage disabled editors', async () => {
    setSignedIn();
    getSettings
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true, data: { memoryAlphabetRoom: roomWithCenter } });
    render(<MemoryAlphabetContent />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitForAccount();
    expect(getSettings).toHaveBeenCalledTimes(2);
    expect(mergeSettings).not.toHaveBeenCalled();
  });
  it('includes edits made during a backup read in the import Undo snapshot', async () => {
    setSignedIn();
    render(<MemoryAlphabetContent />);
    await waitForAccount();
    await showTab('Memory House');
    fireEvent.click(screen.getByText('Your custom memory room', { exact: true }));
    fireEvent.change(screen.getByRole('textbox', { name: 'What do you want to remember?' }), {
      target: { value: 'Before choosing a backup' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Import backup' }));
    let resolveText!: (text: string) => void;
    const pendingText = new Promise<string>((resolve) => {
      resolveText = resolve;
    });
    fireEvent.change(screen.getByLabelText('Import backup'), {
      target: { files: [{ size: 100, text: () => pendingText }] },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'What do you want to remember?' }), {
      target: { value: 'Edited while the backup loads' },
    });
    await act(async () =>
      resolveText(JSON.stringify({ version: 1, choices: { a: 'a-anchor' }, hooks: {} })),
    );
    expect(
      (screen.getByRole('textbox', { name: 'What do you want to remember?' }) as HTMLInputElement)
        .value,
    ).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(
      (screen.getByRole('textbox', { name: 'What do you want to remember?' }) as HTMLInputElement)
        .value,
    ).toBe('Edited while the backup loads');
    expect(mergeSettings).not.toHaveBeenCalled();
  });
  it('imports the current entries of a backup and says how many outdated ones it skipped', async () => {
    setSignedIn();
    render(<MemoryAlphabetContent />);
    await waitForAccount();
    fireEvent.click(screen.getByRole('button', { name: 'Import backup' }));
    const backup = { version: 1, choices: { a: 'a-anchor', b: 'b-retired-picture' }, hooks: {} };
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Import backup'), {
        target: { files: [{ size: 100, text: () => Promise.resolve(JSON.stringify(backup)) }] },
      });
    });

    expect(await screen.findByText(/Outdated entries skipped: 1\./)).toBeTruthy();
    expect(screen.queryByText(/not a valid Memory Alphabet backup/)).toBeNull();
  });
  it('applies a starter set without replacing personal choices and supports undo', () => {
    render(<MemoryAlphabetContent />);
    openZero();
    fireEvent.click(within(editor()).getAllByRole('radio')[2]!);
    closePicker();
    fireEvent.click(screen.getByText('A head start'));
    fireEvent.click(screen.getByRole('button', { name: 'Use this set' }));
    expect(progress()).toBe('36');
    expect(
      within(board()).getByRole('button', { name: `0: ${ALL_PEGS[0]!.options[2]!.name}` }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(progress()).toBe('1');
  });
  it('filters and searches while preserving choices', () => {
    render(<MemoryAlphabetContent />);
    pick();
    closePicker();
    fireEvent.click(screen.getByRole('button', { name: /To choose/ }));
    expect(within(board()).queryByRole('button', { name: /^0:/ })).toBeNull();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ZZZZ-nothing' } });
    expect(screen.getByText('No matches yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(within(board()).getByRole('button', { name: /^0:/ })).toBeTruthy();
  });
  it('steps the picker to a peg the connection filter hides instead of closing it', () => {
    render(<MemoryAlphabetContent />);
    const connection = screen.getByRole('combobox', {
      name: 'Connection type',
    }) as HTMLSelectElement;
    fireEvent.change(connection, { target: { value: 'shape' } });
    fireEvent.click(within(board()).getByRole('button', { name: 'A: Choose a picture' }));
    expect(within(board()).queryByRole('button', { name: /^B:/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next peg' }));
    expect(screen.getByRole('dialog', { name: 'Choose a picture for B' })).toBeTruthy();
    expect(connection.value).toBe('all');
  });
  it('dismisses a picker whose card leaves the current filter and keeps focus in the board', () => {
    render(<MemoryAlphabetContent />);
    fireEvent.click(screen.getByRole('button', { name: /To choose/ }));
    pick();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(board()).queryByRole('button', { name: /^0:/ })).toBeNull();
    expect(document.activeElement?.id).toBe('alphabet-card-n1');
  });
  it('requires clear confirmation and can undo the result', () => {
    render(<MemoryAlphabetContent />);
    pick();
    closePicker();
    fireEvent.click(screen.getByRole('button', { name: 'Clear alphabet' }));
    expect(progress()).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(progress()).toBe('0');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(progress()).toBe('1');
  });
  it('supports keyboard tab navigation with matching panels', () => {
    render(<MemoryAlphabetContent />);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'My alphabet' }), { key: 'ArrowRight' });
    const spell = screen.getByRole('tab', { name: 'Memory House' });
    expect(spell.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(spell);
    expect(screen.getByRole('tabpanel', { name: 'Memory House' })).toBeTruthy();
    fireEvent.keyDown(spell, { key: 'End' });
    expect(screen.getByRole('tab', { name: 'How it works' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });
  it('localizes the studio and reverses tab navigation in Arabic', () => {
    render(<MemoryAlphabetContent />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Page language' }), {
      target: { value: 'ar' },
    });
    expect(
      screen
        .getByRole('heading', { name: 'أبجدية الذاكرة', level: 1 })
        .closest('.ma-studio')
        ?.getAttribute('dir'),
    ).toBe('rtl');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'أبجديتي' }), { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'بيت الذاكرة' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(localStorage.getItem('linear-pad:memory-alphabet:language:v1')).toBe('"ar"');
  });
  it('releases hidden panel artwork and restores it on return', async () => {
    render(<MemoryAlphabetContent />);
    const build = document.getElementById('alphabet-panel-build');
    const stories = document.getElementById('alphabet-panel-stories');
    const house = document.getElementById('alphabet-panel-room');
    expect(build?.querySelector('.peg-plate')).toBeTruthy();
    expect(stories?.querySelector('.peg-plate')).toBeNull();
    expect(house?.querySelector('.memory-house__art')).toBeNull();

    await showTab('Number stories');
    expect(build?.querySelector('.peg-plate')).toBeNull();
    expect(stories?.querySelector('.peg-plate')).toBeTruthy();
    await showTab('Memory House');
    expect(stories?.querySelector('.peg-plate')).toBeNull();
    expect(house?.querySelector('.memory-house__art')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'My alphabet' }));
    expect(build?.querySelector('.peg-plate')).toBeTruthy();
    expect(stories?.querySelector('.peg-plate')).toBeNull();
    expect(house?.querySelector('.memory-house__art')).toBeNull();
    await showTab('Number stories');
    expect(stories?.querySelector('.peg-plate')).toBeTruthy();
    expect(house?.querySelector('.memory-house__art')).toBeNull();
    await showTab('Memory House');
    expect(house?.querySelector('.memory-house__art')).toBeTruthy();
  });
  it('releases starter pictures when their details close or their tab is hidden', async () => {
    render(<MemoryAlphabetContent />);
    const details = document.querySelector<HTMLDetailsElement>('.mas-starters')!;
    act(() => {
      details.open = true;
      fireEvent(details, new Event('toggle'));
    });
    expect(details.querySelector('.peg-plate')).toBeTruthy();
    await showTab('Number stories');
    expect(details.querySelector('.peg-plate')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'My alphabet' }));
    expect(details.querySelector('.peg-plate')).toBeTruthy();
    act(() => {
      details.open = false;
      fireEvent(details, new Event('toggle'));
    });
    expect(details.querySelector('.peg-plate')).toBeNull();
  });
  it('keeps hidden print PegPlates unmounted until print', () => {
    render(<MemoryAlphabetContent />);
    pick();
    closePicker();
    const printRoot = document.querySelector('.mas-print');
    expect(printRoot?.querySelector('.peg-plate')).toBeNull();
    act(() => {
      window.dispatchEvent(new Event('beforeprint'));
    });
    expect(printRoot?.querySelector('.peg-plate')).toBeTruthy();
    act(() => {
      window.dispatchEvent(new Event('afterprint'));
    });
    expect(printRoot?.querySelector('.peg-plate')).toBeNull();
  });

  it('keeps the open studio in the URL hash', () => {
    window.history.replaceState(null, '', '/learn/memory-alphabet#spell');
    render(<MemoryAlphabetContent />);
    expect(screen.getByRole('tab', { name: 'Try a word' }).getAttribute('aria-selected')).toBe(
      'true',
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Number stories' }));
    expect(window.location.hash).toBe('#stories');

    fireEvent.click(screen.getByRole('tab', { name: 'My alphabet' }));
    expect(window.location.hash).toBe('');
  });

  it('follows hashchange to another studio mode', () => {
    render(<MemoryAlphabetContent />);
    window.history.replaceState(null, '', '/learn/memory-alphabet#drill');
    fireEvent(window, new Event('hashchange'));
    const practiceTab = screen.getByRole('tab', { name: 'Practice' });
    expect(practiceTab.getAttribute('aria-selected')).toBe('true');
  });

  it('closes the picture picker when history moves to another studio mode', () => {
    render(<MemoryAlphabetContent />);
    openZero();
    expect(screen.getByRole('dialog', { name: 'Choose a picture for 0' })).toBeTruthy();

    window.history.replaceState(null, '', '/learn/memory-alphabet#drill');
    fireEvent(window, new PopStateEvent('popstate'));
    expect(screen.getByRole('tab', { name: 'Practice' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.queryByRole('dialog', { name: 'Choose a picture for 0' })).toBeNull();

    window.history.replaceState(null, '', '/learn/memory-alphabet');
    fireEvent(window, new PopStateEvent('popstate'));
    expect(screen.getByRole('tab', { name: 'My alphabet' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.queryByRole('dialog', { name: 'Choose a picture for 0' })).toBeNull();
  });

  it('adds each new tab to history without adding entries for repeated clicks', () => {
    render(<MemoryAlphabetContent />);
    const length = window.history.length;
    const practice = screen.getByRole('tab', { name: 'Practice' });
    fireEvent.click(practice);
    expect(window.history.length).toBe(length + 1);
    fireEvent.click(practice);
    expect(window.history.length).toBe(length + 1);
  });
});
