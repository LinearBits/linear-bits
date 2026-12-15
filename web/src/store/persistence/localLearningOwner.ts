/**
 * Which account owns the learning data (progress, notes, readings, reviews,
 * code drafts) a Free session left in this browser. That copy is local-only,
 * so its sign-out sets it aside under the account rather than wiping it, and
 * neither a guest nor a guest→account import may ever see it. Data no account
 * wrote is a guest's and imports.
 */
import { readStorageText, removeStorageValue, writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

const KEY = STORAGE_KEYS.LOCAL_LEARNING_OWNER;
/** Two accounts wrote into one set: it belongs to neither, so nobody imports it. */
export const SHARED_LEARNING_OWNER = '*';

let writer: string | null = null;

/** The account whose local learning writes are tagged (a Free session); null for none. */
export function setLocalLearningWriter(accountId: string | null | undefined): void {
  writer = accountId?.trim() || null;
}

/** Tag a local learning-store write with the signed-in account that made it. */
export function noteLocalLearningWrite(): void {
  if (!writer) return;
  const owner = readStorageText(KEY);
  if (owner === writer || owner === SHARED_LEARNING_OWNER) return;
  writeStorageText(KEY, owner ? SHARED_LEARNING_OWNER : writer);
}

/** The owning account id, `'*'` for a set two accounts wrote, or null for guest data. */
export function localLearningOwner(): string | null {
  return readStorageText(KEY) || null;
}

/** Tag the local learning set as one account's (its set-aside copy came back). */
export function setLocalLearningOwner(accountId: string): void {
  writeStorageText(KEY, accountId);
}

export function clearLocalLearningOwner(): void {
  removeStorageValue(KEY);
}
