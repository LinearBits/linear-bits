const KEY = 'lp-planning-poker-name';
const EVENT = 'lp-poker-name';

export function readPlayerName(): string {
  try {
    return localStorage.getItem(KEY)?.trim().slice(0, 24) ?? '';
  } catch {
    return '';
  }
}

export function writePlayerName(name: string): void {
  const clean = name.trim().slice(0, 24);
  try {
    if (clean) localStorage.setItem(KEY, clean);
    else localStorage.removeItem(KEY);
  } catch {
    // Persistence is best-effort.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

export function subscribePlayerName(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}
