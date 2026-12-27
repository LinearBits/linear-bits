import { normalizeRoomCode } from '@linearbits/realtime';
import { pagePath } from '@/lib/navigation/appRoute';

/** The two catalog screens: party games vs. team tools. */
export type GamesSection = 'games' | 'tools';
export type GamesTool = 'shared-timer';

/** Which arcade screen a page opens on. */
export type GamesEntry =
  | { readonly screen: 'games' }
  | { readonly screen: 'tools' }
  | { readonly screen: 'tool'; readonly tool: GamesTool }
  | { readonly screen: 'room'; readonly room: string | undefined }
  | { readonly screen: 'play'; readonly gameId: string | undefined };

const MIN_ROOM_CODE = 4;
/** The arcade's home: Learn's `/games` route (`/erp/games/*` redirects there). */
const ROOT = pagePath('games');

/** Canonical links for the arcade and its tools. */
export const GAMES_PATHS = {
  games: ROOT,
  tools: `${ROOT}/tools`,
  poker: `${ROOT}/poker`,
  timer: `${ROOT}/timer`,
  room: (code: string) => `${ROOT}/room/${encodeURIComponent(code)}`,
  play: (gameId: string) => `${ROOT}/play/${encodeURIComponent(gameId)}`,
} as const;

/** The query key that keeps a live room in the address bar on any arcade screen. */
export const ROOM_PARAM = 'room';

/**
 * A room code from a URL segment or query value, or undefined. An unfilled
 * route pattern (`:roomId`, as a recent-screens link carries it) is not a code.
 */
export function roomCodeFrom(raw: string | null | undefined): string | undefined {
  if (!raw || raw.includes(':')) return undefined;
  const code = normalizeRoomCode(raw);
  return code.length >= MIN_ROOM_CODE ? code : undefined;
}

/** The in-app path of a catalog section or tool. */
export function sectionPath(section: GamesSection): string {
  return section === 'tools' ? GAMES_PATHS.tools : GAMES_PATHS.games;
}

export function toolPath(_tool: GamesTool): string {
  return GAMES_PATHS.timer;
}

/** The platform's Planning Poker (the interview board's tools surface), opened solo. */
export function planningPokerHref(): string {
  return `${pagePath('interview')}?tool=poker`;
}

/** The platform's Retro Board, on the same tools surface. */
export function retroBoardHref(): string {
  return `${pagePath('interview')}?tool=retro`;
}

/** The catalog section a screen belongs to. */
export function entrySection(entry: GamesEntry): GamesSection {
  return entry.screen === 'tools' || entry.screen === 'tool' ? 'tools' : 'games';
}

/**
 * Absolute link for invites and QR codes. `base` is the app router's root href.
 */
export function buildRoomUrl(origin: string, base: string, room: string): string {
  const code = normalizeRoomCode(room);
  return `${origin}${base.replace(/\/+$/, '')}${GAMES_PATHS.room(code)}`;
}
