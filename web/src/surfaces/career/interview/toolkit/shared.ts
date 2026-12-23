/** Small validation and id helpers shared by every Session Toolkit reducer. */
import { copyText as copyToClipboard } from '@/platform/clipboard';

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\x00-\x1F\x7F]/g;

/** Who the solo (roomless) session acts as; a room's seat id replaces it on joining. */
export const LOCAL_SELF_ID = 'toolkit-local-self';

export function isObj(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Trimmed, control-char-free string clamped to `max`; null when not a usable string. */
export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.replace(CONTROL_CHARS, ' ').trim().slice(0, max);
  return clean.length > 0 ? clean : null;
}

/** Like {@link cleanText} but an empty string is allowed (optional fields). */
export function cleanOptionalText(value: unknown, max: number): string {
  return cleanText(value, max) ?? '';
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

const ID_PATTERN = /^[A-Za-z0-9_:.-]{1,64}$/;
const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * An id a guest may put in a frame: short, plain characters, and never a key
 * that reaches `Object.prototype` when a reducer indexes a record with it.
 */
export function isId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value) && !RESERVED_KEYS.has(value);
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/** Client-side id — reducers accept ids from dispatchers so host and guest actions look alike. */
export function newId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return uuid.replace(/-/g, '');
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

// Per tab, and never on the wire: guests cannot recompute an anonymous key from
// a peer id. It outlives a reload so a host taking its room back publishes the
// same stand-ins the room already holds (see the toolkit store's `mergeTree`).
const ANON_SALT_KEY = 'linear-pad:toolkit-anon-salt';
const ANON_SALT = (() => {
  const fresh = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  try {
    const kept = sessionStorage.getItem(ANON_SALT_KEY);
    if (kept) return kept;
    sessionStorage.setItem(ANON_SALT_KEY, fresh);
  } catch {
    // Private mode: a reload mints a new salt.
  }
  return fresh;
})();

/**
 * A stand-in key for a peer inside one anonymous scope (a poll, a pulse
 * round), so the published tree carries counts without who-picked-what.
 */
export function anonKey(scope: string, peerId: string): string {
  const seed = `${ANON_SALT}|${scope}|${peerId}`;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `anon-${(h >>> 0).toString(36)}`;
}

/** Stable hue for a peer, matching the poker palette. */
export function peerHue(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `hsl(${(h >>> 0) % 360} 70% 46%)`;
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + second).toUpperCase();
}

/**
 * Through the shared clipboard path: the bare Clipboard API is refused inside
 * an iframe without `clipboard-write`, and every toolkit copy button failed
 * there with no fallback.
 */
export function copyText(text: string): Promise<boolean> {
  return copyToClipboard(text);
}

export function downloadText(filename: string, text: string, type = 'text/markdown'): void {
  if (typeof document === 'undefined') return;
  try {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    // download is best-effort (sandboxed iframes, tests)
  }
}
