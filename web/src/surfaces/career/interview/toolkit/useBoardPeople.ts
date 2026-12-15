import { useMemo } from 'react';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';

interface Person {
  id: string;
  name: string;
}

/**
 * Everyone a tool can name: the toolkit session's people, then the people on
 * the board around it who are not in the session yet (owners, the picker's
 * hat). Matched by name, since a board seat and a session seat differ.
 */
export function useBoardPeople(peers: readonly Person[]): {
  people: Person[];
  /** On the board, not in `peers`. */
  boardOnly: Person[];
} {
  const players = useCanvasCollabOptional()?.players;
  return useMemo(() => {
    const seen = new Set(peers.map((peer) => peer.name.trim().toLowerCase()));
    const boardOnly: Person[] = [];
    for (const player of players ?? []) {
      const name = player.name?.trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      boardOnly.push({ id: `board:${player.id}`, name });
    }
    return { people: [...peers, ...boardOnly], boardOnly };
  }, [peers, players]);
}
