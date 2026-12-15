import { listUnclaimedGuestPrepPlans } from './prepPlansStore';
import type { GuestPendingCounts } from './types';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export function getPendingGuestCounts(): GuestPendingCounts {
  return {
    prepPlans: listUnclaimedGuestPrepPlans().length,
  };
}

export function hasPendingGuestData(): boolean {
  return getPendingGuestCounts().prepPlans > 0;
}

export function formatPendingSummary(counts: GuestPendingCounts): string {
  if (counts.prepPlans === 0) return '';
  return `${counts.prepPlans} prep plan${counts.prepPlans === 1 ? '' : 's'}`;
}

function pendingNoticeKey(counts: GuestPendingCounts): string {
  return String(counts.prepPlans);
}

export function isGuestSaveNoticeDismissed(): boolean {
  const counts = getPendingGuestCounts();
  const stored = readStorageJson(
    STORAGE_KEYS.GUEST_SYNC_REMINDER_DISMISSED,
    '',
    (v): v is string => typeof v === 'string',
  );
  return stored === pendingNoticeKey(counts);
}

export function dismissGuestSaveNotice(): void {
  writeStorageJson(
    STORAGE_KEYS.GUEST_SYNC_REMINDER_DISMISSED,
    pendingNoticeKey(getPendingGuestCounts()),
  );
}
