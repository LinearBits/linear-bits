/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { LearningStorageState } from '@/surfaces/account/profile/useLearningStorage';
import { LearningDataSection } from './LearningDataSection';

const storage = vi.hoisted(() => ({ current: {} as LearningStorageState }));
const access = vi.hoisted(() => ({ needsSignIn: false, requireAccount: vi.fn(() => false) }));
vi.mock('@/surfaces/account/profile/useLearningStorage', () => ({
  useLearningStorage: () => storage.current,
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({ usePersonalizationAccess: () => access }));

function state(overrides: Partial<LearningStorageState>): LearningStorageState {
  return {
    where: 'account',
    reason: null,
    canSaveToAccount: true,
    mode: 'account',
    setMode: vi.fn(),
    accountId: 'user-1',
    syncing: true,
    health: 'synced',
    readOnly: false,
    ...overrides,
  };
}

const option = (name: RegExp) => screen.getByRole('radio', { name });

describe('LearningDataSection', () => {
  afterEach(cleanup);
  beforeEach(() => {
    access.needsSignIn = false;
    access.requireAccount.mockClear();
  });

  it('shows a Pro account synced, and lets it keep learning on this device', () => {
    storage.current = state({});
    render(<LearningDataSection />);
    expect(screen.getByText('Saved to your account')).toBeTruthy();
    expect(option(/Your account/).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(option(/This device only/));
    expect(storage.current.setMode).toHaveBeenCalledWith('device');
    expect(screen.getByText(/Keeping learning on this device/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Save it with Pro/ })).toBeNull();
  });

  it('lists scratch pads, run history and type-along records as following the choice', () => {
    render(<LearningDataSection />);
    const follows = screen.getByText('Follows your choice').parentElement!;
    expect(within(follows).getByText('Scratch pads and run history')).toBeTruthy();
    expect(within(follows).getByText(/Type-along records, per-problem bests/)).toBeTruthy();
    expect(screen.queryByText('Always on this device')).toBeNull();
  });

  it('switches a device-only Pro account back with the arrow keys', () => {
    storage.current = state({ where: 'device', reason: 'chosen', mode: 'device' });
    render(<LearningDataSection />);
    expect(screen.getByText('Kept on this device')).toBeTruthy();
    const device = option(/This device only/);
    expect(device.getAttribute('aria-checked')).toBe('true');
    expect(device.tabIndex).toBe(0);
    fireEvent.keyDown(device, { key: 'ArrowLeft' });
    expect(storage.current.setMode).toHaveBeenCalledWith('account');
  });

  it('keeps a Free account in this browser and offers Pro for the account', () => {
    storage.current = state({
      where: 'device',
      reason: 'free',
      canSaveToAccount: false,
      syncing: false,
      health: 'idle',
    });
    render(<LearningDataSection />);
    expect(screen.getByText('Saved in this browser')).toBeTruthy();
    expect(option(/This device only/).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(option(/Your account/));
    expect(access.requireAccount).toHaveBeenCalledOnce();
    expect(storage.current.setMode).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Save it with Pro/ }));
    expect(access.requireAccount).toHaveBeenCalledTimes(2);
    // Arrowing onto the locked option never opens a dialog uninvited.
    fireEvent.keyDown(option(/This device only/), { key: 'ArrowRight' });
    expect(access.requireAccount).toHaveBeenCalledTimes(2);
  });

  it('names a sync failure instead of claiming the work is saved', () => {
    storage.current = state({ health: 'error' });
    render(<LearningDataSection />);
    expect(screen.getByText('Some changes could not be saved')).toBeTruthy();
    expect(screen.queryByText('Saved to your account')).toBeNull();
  });

  it('never moves data for a read-only staff view', () => {
    storage.current = state({ readOnly: true });
    render(<LearningDataSection />);
    fireEvent.click(option(/This device only/));
    expect(storage.current.setMode).not.toHaveBeenCalled();
  });

  it('waits for the plan before claiming anything', () => {
    storage.current = state({ where: 'pending' });
    render(<LearningDataSection />);
    expect(screen.getByText(/Checking where your learning is saved/)).toBeTruthy();
    expect(option(/Your account/).getAttribute('aria-checked')).toBe('false');
    expect(option(/This device only/).getAttribute('aria-checked')).toBe('false');
  });
});
