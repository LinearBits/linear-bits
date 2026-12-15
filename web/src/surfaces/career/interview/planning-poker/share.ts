import { pagePath } from '@/lib/navigation/appRoute';

/** Room alphabet shared with the realtime server. */
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function normalizePokerCode(input: string): string {
  return input
    .toUpperCase()
    .split('')
    .filter((ch) => ROOM_ALPHABET.includes(ch))
    .join('');
}

export function readPokerJoinCode(): string {
  if (typeof window === 'undefined') return '';
  const searchParams = new URLSearchParams(window.location.search);
  const explicitPoker = searchParams.get('poker');
  if (explicitPoker) return normalizePokerCode(explicitPoker);
  const tool = searchParams.get('tool');
  const focus = searchParams.get('focus');
  const room = searchParams.get('room');
  if (room && (tool === 'poker' || focus === 'tools')) {
    return normalizePokerCode(room);
  }
  return '';
}

/** Invite link for a toolkit room; `tool` lands the joiner on that tool instead of Planning Poker. */
export function pokerShareUrl(code: string, tool?: string): string {
  const url = new URL(pagePath('interview'), window.location.origin);
  url.searchParams.set('poker', normalizePokerCode(code));
  if (tool && tool !== 'poker' && tool !== 'gallery') url.searchParams.set('tool', tool);
  return url.toString();
}
