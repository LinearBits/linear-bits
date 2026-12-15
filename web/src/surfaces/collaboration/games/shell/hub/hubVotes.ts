/**
 * Suggestion votes — pure reducers. Guests broadcast `__hub suggest` frames;
 * only the HOST folds them into `RoomState.votes` (one active vote per player,
 * re-suggesting the same game retracts it) and publishes, so late joiners and
 * reconnects inherit badges from the welcome state. The host clears votes in
 * the same patch that stages a game — never as a follow-up publish.
 */

/** gameId → voter peer ids (players only; spectators are never counted). */
export type HubVotes = Record<string, string[]>;

export function applySuggestVote(votes: HubVotes, gameId: string, voterId: string): HubVotes {
  const next: HubVotes = {};
  let hadSameVote = false;
  for (const [id, voters] of Object.entries(votes)) {
    if (voters.includes(voterId) && id === gameId) hadSameVote = true;
    const kept = voters.filter((v) => v !== voterId);
    if (kept.length > 0) next[id] = kept;
  }
  // Re-suggesting your current vote retracts it; otherwise the vote moves.
  if (!hadSameVote) next[gameId] = [...(next[gameId] ?? []), voterId];
  return next;
}

/** Drop voters who left their player seat (and games left with no voters). */
export function pruneVotes(votes: HubVotes, activePlayerIds: ReadonlySet<string>): HubVotes {
  const next: HubVotes = {};
  for (const [id, voters] of Object.entries(votes)) {
    const kept = voters.filter((v) => activePlayerIds.has(v));
    if (kept.length > 0) next[id] = kept;
  }
  return next;
}

export function parseVotes(value: unknown): HubVotes {
  if (typeof value !== 'object' || value === null) return {};
  const out: HubVotes = {};
  for (const [id, voters] of Object.entries(value as Record<string, unknown>)) {
    if (!Array.isArray(voters)) continue;
    const kept = voters.filter((v): v is string => typeof v === 'string');
    if (kept.length > 0) out[id] = kept;
  }
  return out;
}

export function votesEqual(a: HubVotes, b: HubVotes): boolean {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => {
    const va = a[k] ?? [];
    const vb = b[k] ?? [];
    return vb.length === va.length && va.every((v, i) => vb[i] === v);
  });
}

/** Live vote badges: each game's votes from players still seated (games with none drop out). */
export function countVotesByGame(
  votes: HubVotes,
  playerIds: ReadonlySet<string>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [gameId, voters] of Object.entries(votes)) {
    const n = voters.filter((v) => playerIds.has(v)).length;
    if (n > 0) out[gameId] = n;
  }
  return out;
}
