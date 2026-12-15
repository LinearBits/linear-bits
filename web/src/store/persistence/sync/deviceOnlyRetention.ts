import { learningEventQueueScope } from '../learningEventQueue';
import { readStorageText, removeStorageValue, writeStorageText } from '../storage';
import { utf8Bytes } from './requestBudget';

export function createDeviceOnlyRetention(storeKey: string, maxBytes: number) {
  const marker = `${storeKey}:device-only`;
  const exceedsCap = (text: string) => utf8Bytes(text) > maxBytes;

  function mark(present: boolean): void {
    if (!present) {
      removeStorageValue(marker);
      return;
    }
    const owner = learningEventQueueScope();
    if (readStorageText(marker) !== owner) writeStorageText(marker, owner);
  }

  function forPull() {
    if (readStorageText(marker) !== learningEventQueueScope()) return null;
    return (text: string, updatedAt: number, remoteAt?: number, deletedAt?: number) =>
      (remoteAt === undefined || updatedAt > remoteAt) &&
      (deletedAt === undefined || updatedAt > deletedAt) &&
      exceedsCap(text);
  }

  return { mark, exceedsCap, forPull };
}
