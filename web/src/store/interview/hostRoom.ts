import { readStorageText, removeStorageValue, writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

const ROOM_ID_PATTERN = /^[A-Z0-9-]{3,64}$/;

function normalizeRoom(room: string | null | undefined): string | null {
  const normalized = room?.trim().toUpperCase().replace(/\s+/g, '-') ?? '';
  return ROOM_ID_PATTERN.test(normalized) ? normalized : null;
}

function readPersistedHostRoom(): string | null {
  const current = readStorageText(STORAGE_KEYS.INTERVIEW_HOST_ROOM, null);
  const normalizedCurrent = normalizeRoom(current);
  if (normalizedCurrent) return normalizedCurrent;
  if (current) removeStorageValue(STORAGE_KEYS.INTERVIEW_HOST_ROOM);
  return null;
}

export function markInterviewHostRoom(room: string): void {
  const normalized = normalizeRoom(room);
  if (normalized) {
    writeStorageText(STORAGE_KEYS.INTERVIEW_HOST_ROOM, normalized);
    return;
  }
  removeStorageValue(STORAGE_KEYS.INTERVIEW_HOST_ROOM);
}

export function isPersistedInterviewHostRoom(room: string | null | undefined): boolean {
  const normalized = normalizeRoom(room);
  if (!normalized) return false;
  const saved = readPersistedHostRoom();
  return saved === normalized;
}

export function clearInterviewHostRoom(): void {
  removeStorageValue(STORAGE_KEYS.INTERVIEW_HOST_ROOM);
}
