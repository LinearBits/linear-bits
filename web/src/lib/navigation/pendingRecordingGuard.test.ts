/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetPendingRecordingGuardForTests,
  confirmPendingRecordingNavigation,
  setPendingRecordingRisk,
} from './pendingRecordingGuard';

describe('pendingRecordingGuard', () => {
  beforeEach(() => {
    __resetPendingRecordingGuardForTests();
  });

  afterEach(() => {
    __resetPendingRecordingGuardForTests();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps the unload guard active until every pending source clears', () => {
    setPendingRecordingRisk('recorder', true);
    setPendingRecordingRisk('failed-save', true);

    const firstUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(firstUnload);
    expect(firstUnload.defaultPrevented).toBe(true);

    setPendingRecordingRisk('recorder', false);
    const secondUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(secondUnload);
    expect(secondUnload.defaultPrevented).toBe(true);

    setPendingRecordingRisk('failed-save', false);
    const safeUnload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(safeUnload);
    expect(safeUnload.defaultPrevented).toBe(false);
  });

  it('blocks in-app navigation until the user explicitly accepts the risk', () => {
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
    vi.stubGlobal('confirm', confirm);
    setPendingRecordingRisk('recorder', true);

    expect(confirmPendingRecordingNavigation()).toBe(false);
    expect(confirmPendingRecordingNavigation()).toBe(true);
    expect(confirmPendingRecordingNavigation()).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(3);
  });
});
