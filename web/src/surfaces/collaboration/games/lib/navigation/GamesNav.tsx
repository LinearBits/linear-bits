import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useHref, useLocation, useNavigate } from 'react-router-dom';
import { normalizeRoomCode } from '@linearbits/realtime';
import {
  buildRoomUrl,
  GAMES_PATHS,
  ROOM_PARAM,
  roomCodeFrom,
  sectionPath,
  toolPath,
  type GamesEntry,
  type GamesSection,
  type GamesTool,
} from './gamesRoute';

/** Where the arcade can send the viewer, between rooms. */
type GamesTarget =
  | { readonly section: GamesSection }
  | { readonly tool: GamesTool }
  | { readonly gameId: string };

export interface GamesNav {
  readonly entry: GamesEntry;
  /** The room this address names (`?room=` first, then a room link), if any. */
  readonly linkedRoom: string | undefined;
  /**
   * Records the live room in the address bar without leaving the screen: a
   * new screen would unmount the room's connection.
   */
  showRoom: (code: string) => void;
  /** Drops the room from the address bar; the screen stays. */
  clearRoom: () => void;
  /** Opens another arcade screen. Only between rooms: it ends the current one. */
  go: (target: GamesTarget) => void;
  /** Absolute link that opens a room (copy link, QR). */
  roomUrl: (code: string) => string;
}

const GamesNavContext = createContext<GamesNav | null>(null);

function targetPath(target: GamesTarget): string {
  if ('section' in target) return sectionPath(target.section);
  if ('tool' in target) return toolPath(target.tool);
  return GAMES_PATHS.play(target.gameId);
}

export function GamesNavProvider({
  entry,
  children,
}: {
  readonly entry: GamesEntry;
  readonly children: ReactNode;
}) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const base = useHref('/');
  const queryRoom = roomCodeFrom(new URLSearchParams(search).get(ROOM_PARAM));
  const pathRoom = entry.screen === 'room' ? entry.room : undefined;
  const linkedRoom = queryRoom ?? pathRoom;

  const value = useMemo<GamesNav>(() => {
    const withRoom = (code: string | null) => {
      const params = new URLSearchParams(search);
      if (code) params.set(ROOM_PARAM, code);
      else params.delete(ROOM_PARAM);
      const next = params.toString();
      return next ? `?${next}` : '';
    };
    return {
      entry,
      linkedRoom,
      showRoom: (raw) => {
        const code = normalizeRoomCode(raw);
        if (!code || code === queryRoom || (code === pathRoom && !queryRoom)) return;
        void navigate({ pathname, search: code === pathRoom ? withRoom(null) : withRoom(code) });
      },
      clearRoom: () => {
        if (!queryRoom) return;
        void navigate({ pathname, search: withRoom(null) }, { replace: true });
      },
      go: (target) => {
        const path = targetPath(target);
        if (path === pathname) {
          if (queryRoom) void navigate({ pathname, search: withRoom(null) }, { replace: true });
          return;
        }
        void navigate(path);
      },
      roomUrl: (code) =>
        buildRoomUrl(typeof location === 'undefined' ? '' : location.origin, base, code),
    };
  }, [entry, linkedRoom, navigate, pathname, search, base, queryRoom, pathRoom]);

  return <GamesNavContext.Provider value={value}>{children}</GamesNavContext.Provider>;
}

const DETACHED: GamesNav = {
  entry: { screen: 'games' },
  linkedRoom: undefined,
  showRoom: () => {},
  clearRoom: () => {},
  go: () => {},
  roomUrl: (code) => buildRoomUrl('', '/', code),
};

/** The arcade's router seam. Outside a games page (tests) it navigates nowhere. */
export function useGamesNav(): GamesNav {
  return useContext(GamesNavContext) ?? DETACHED;
}
