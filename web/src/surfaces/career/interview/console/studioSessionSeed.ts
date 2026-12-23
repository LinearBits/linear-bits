import type { InterviewSession } from '@/platform/api/interviewApi';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/**
 * One-shot hand-off of a session a resume flow has just read, so the
 * StudioSessionProvider's hydrate can use it instead of fetching the whole row
 * (whiteboard and timeline included) again right after the id binds.
 */
const SEED_TTL_MS = 15_000;

interface SeedSlot {
  value: { session: InterviewSession; at: number } | null;
}

const STUDIO_SEED_TOKEN = createRuntimeToken<SeedSlot>('career/studio-session-seed');

function seedSlotOf(runtime: AppRuntime): SeedSlot {
  return runtime.get(STUDIO_SEED_TOKEN, (rt) => {
    const slot: SeedSlot = { value: null };
    rt.onAccountReset(() => {
      slot.value = null;
    });
    return slot;
  });
}

export function seedStudioSession(
  session: InterviewSession,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  seedSlotOf(runtime).value = { session, at: Date.now() };
}

/** The seeded session for `id` if it is still fresh; consumed either way. */
export function takeStudioSessionSeed(
  id: string,
  runtime: AppRuntime = currentAppRuntime(),
): InterviewSession | null {
  const slot = seedSlotOf(runtime);
  const current = slot.value;
  if (!current || current.session.id !== id) return null;
  slot.value = null;
  return Date.now() - current.at <= SEED_TTL_MS ? current.session : null;
}
