import type { InterviewSession } from '@/platform/api/interviewApi';

/**
 * One-shot hand-off of a session a resume flow has just read, so the
 * StudioSessionProvider's hydrate can use it instead of fetching the whole row
 * (whiteboard and timeline included) again right after the id binds.
 */
const SEED_TTL_MS = 15_000;

let seed: { session: InterviewSession; at: number } | null = null;

export function seedStudioSession(session: InterviewSession): void {
  seed = { session, at: Date.now() };
}

/** The seeded session for `id` if it is still fresh; consumed either way. */
export function takeStudioSessionSeed(id: string): InterviewSession | null {
  const current = seed;
  if (!current || current.session.id !== id) return null;
  seed = null;
  return Date.now() - current.at <= SEED_TTL_MS ? current.session : null;
}
