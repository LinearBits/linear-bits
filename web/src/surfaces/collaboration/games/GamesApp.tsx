import { useEffect, useMemo } from 'react';
import { Route, Routes, useParams } from 'react-router-dom';
import {
  GAMES_PATHS,
  planningPokerHref,
  roomCodeFrom,
  type GamesEntry,
} from './lib/navigation/gamesRoute';
import { GamesRoot } from './shell/GamesRoot';

const CATALOG: GamesEntry = { screen: 'games' };
const TOOLS: GamesEntry = { screen: 'tools' };
const TIMER: GamesEntry = { screen: 'tool', tool: 'shared-timer' };

/** `/games/room/:roomId`: an invite link. The room decides what it shows. */
function RoomScreen() {
  const { roomId } = useParams();
  const room = roomCodeFrom(roomId);
  const entry = useMemo<GamesEntry>(() => ({ screen: 'room', room }), [room]);
  return <GamesRoot key={room ?? ''} entry={entry} />;
}

/** `/games/play/:gameId`: one game's page, opened into a new room. */
function PlayScreen() {
  const { gameId } = useParams();
  const entry = useMemo<GamesEntry>(() => ({ screen: 'play', gameId }), [gameId]);
  return <GamesRoot key={gameId ?? ''} entry={entry} />;
}

/**
 * `/games/poker`: the platform has one Planning Poker, the interview board's
 * (`/interview?tool=poker`); old arcade links land there.
 */
function PokerRedirect() {
  useEffect(() => {
    window.location.replace(planningPokerHref());
  }, []);
  return null;
}

/**
 * The LinearBits arcade at `/games`: party games, board classics, and the
 * shared timer in live rooms. Mounted under the app's one router by the route
 * table; `/erp/games/*` redirects here.
 */
export function GamesApp() {
  const root = GAMES_PATHS.games;
  useEffect(() => {
    const previous = document.title;
    document.title = 'Games · LinearBits';
    return () => {
      document.title = previous;
    };
  }, []);
  return (
    <Routes>
      <Route path={root} element={<GamesRoot entry={CATALOG} />} />
      <Route path={`${root}/tools`} element={<GamesRoot entry={TOOLS} />} />
      <Route path={`${root}/timer`} element={<GamesRoot entry={TIMER} />} />
      <Route path={`${root}/poker`} element={<PokerRedirect />} />
      <Route path={`${root}/room/:roomId`} element={<RoomScreen />} />
      <Route path={`${root}/play/:gameId`} element={<PlayScreen />} />
      <Route path="*" element={<GamesRoot entry={CATALOG} />} />
    </Routes>
  );
}
