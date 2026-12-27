import { safeLocal } from '@/lib/persistence/safeStorage';

const KEY = 'lp-planning-poker-name';
const EVENT = 'lp-poker-name';

export function readPlayerName(): string {
  return safeLocal.getItem(KEY)?.trim().slice(0, 24) ?? '';
}

export function writePlayerName(name: string): void {
  const clean = name.trim().slice(0, 24);
  if (clean) safeLocal.setItem(KEY, clean);
  else safeLocal.removeItem(KEY);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

export function subscribePlayerName(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}
