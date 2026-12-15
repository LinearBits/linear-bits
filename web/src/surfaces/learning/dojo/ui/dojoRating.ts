export type DojoStars = 1 | 2 | 3;

/** Star rating for a completed level: 3 at or under par, 2 within 1.5x par, 1 otherwise. */
export function starsForMoves(moves: number, parMoves?: number | null): DojoStars {
  if (parMoves == null) return 3;
  if (moves <= parMoves) return 3;
  if (moves <= Math.ceil(parMoves * 1.5)) return 2;
  return 1;
}
