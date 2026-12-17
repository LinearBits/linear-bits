import type { PeerLocationPayload, PeerWire } from '../protocol/collabProtocol';
import { CURSOR_CHAT_MAX } from '../protocol/collabProtocol';

/** Points of a laser trail sent or drawn; a fast pointer reports far more. */
export const LASER_MAX_POINTS = 48;

export const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** One grapheme-ish emoji token, never markup or a sentence. */
export function cleanReactionEmoji(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 16 || /[<>&"'\s]/.test(trimmed)) return null;
  return trimmed;
}

export function cleanCursorChat(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\x00-\x1F\x7F]/g, ' ').slice(0, CURSOR_CHAT_MAX);
}

/** Flow coordinates a peer may draw a wire to: finite and on any sane board. */
const WIRE_COORD_MAX = 1e7;
const wireCoord = (v: unknown): v is number => finite(v) && Math.abs(v) <= WIRE_COORD_MAX;

/** A peer's in-progress wire, or undefined (ended, or malformed). */
export function cleanPeerWire(value: unknown): (PeerWire & { at: number }) | undefined {
  const w = value as Partial<PeerWire> | null;
  if (!w || typeof w !== 'object') return undefined;
  if (!wireCoord(w.fx) || !wireCoord(w.fy) || !wireCoord(w.tx) || !wireCoord(w.ty)) {
    return undefined;
  }
  const valid = typeof w.valid === 'boolean' ? w.valid : null;
  return { fx: w.fx, fy: w.fy, tx: w.tx, ty: w.ty, valid, at: Date.now() };
}

export function cleanPeerLocation(value: unknown): PeerLocationPayload | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<PeerLocationPayload>;
  if (
    typeof raw.url !== 'string' ||
    typeof raw.title !== 'string' ||
    typeof raw.surface !== 'string'
  ) {
    return null;
  }
  const cleanStr = (s: string, max: number) =>
    Array.from(s, (ch) => {
      const code = ch.charCodeAt(0);
      return code < 0x20 || code === 0x7f ? ' ' : ch;
    })
      .join('')
      .trim()
      .slice(0, max);
  const url = cleanStr(raw.url, 320);
  const title = cleanStr(raw.title, 120);
  const surface = cleanStr(raw.surface, 48);
  if (!url.startsWith('/') || !surface) return null;
  const section =
    typeof raw.section === 'string' && raw.section.trim() ? cleanStr(raw.section, 64) : undefined;
  const itemId =
    typeof raw.itemId === 'string' && raw.itemId.trim() ? cleanStr(raw.itemId, 96) : undefined;
  return {
    url,
    title: title || surface,
    surface,
    ...(section ? { section } : {}),
    ...(itemId ? { itemId } : {}),
  };
}

/** At most `max` points of a trail, spread along it, the newest always kept. */
export function thinTrail<T>(points: readonly T[], max = LASER_MAX_POINTS): T[] {
  if (points.length <= max) return [...points];
  const step = (points.length - 1) / (max - 1);
  const out: T[] = [];
  for (let i = 0; i < max - 1; i++) out.push(points[Math.round(i * step)]!);
  out.push(points[points.length - 1]!);
  return out;
}
