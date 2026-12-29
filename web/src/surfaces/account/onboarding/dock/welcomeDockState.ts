/**
 * Where the welcome dock stands on this browser, and whether it wants the
 * screen.
 *
 * Leaf module — storage only — so the boot gate in `App.tsx` can ask "does the
 * dock want this problem?" without an edge into the dock's chunk.
 *
 * The dock auto-shows only on the free room, and only for an explicit request
 * (a "Try free room" CTA, `/start`) or a run left mid-way, so a reload carries
 * on. Closing or finishing it is permanent until the next request.
 */
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { readStorageJson, readStorageText, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { FREE_ROOM_ITEM_ID, hasWelcomeDockRequest, type LandingRecall } from '../freeRoom';

export const WELCOME_DOCK_STEPS = [
  'welcome',
  'read',
  'watch',
  'remember',
  'recall',
  'pace',
  'finish',
] as const;

export type WelcomeDockStep = (typeof WELCOME_DOCK_STEPS)[number];

/** `open` shows on the free room; `closed` and `finished` never auto-show again. */
type WelcomeDockStatus = 'open' | 'closed' | 'finished';

/** The `/start` funnel screens a dock step reports as (`onboarding_step_view`). */
type WelcomeDockReportedStep = 'room' | 'when' | 'done';

const REPORTED_STEPS: readonly WelcomeDockReportedStep[] = ['room', 'when', 'done'];

export interface WelcomeDockState {
  step: WelcomeDockStep;
  status: WelcomeDockStatus;
  /** Option picked on the recall check, or null before an answer. */
  recall: number | null;
  landingRecall?: LandingRecall;
  /**
   * Funnel screens this run already reported. Kept with the run so a reload, a
   * return to Two Sum or a step Back does not count the same screen twice.
   */
  reported?: readonly WelcomeDockReportedStep[];
}

export const FRESH_WELCOME_DOCK: WelcomeDockState = {
  step: 'welcome',
  status: 'open',
  recall: null,
};

const STATUSES: readonly WelcomeDockStatus[] = ['open', 'closed', 'finished'];

interface WelcomeDockRuntimeState {
  visitState: WelcomeDockState | null;
}

const WELCOME_DOCK_STATE_TOKEN = createRuntimeToken<WelcomeDockRuntimeState>(
  'account/welcomeDockState',
);

function dockRuntimeState(runtime: AppRuntime): WelcomeDockRuntimeState {
  return runtime.get(WELCOME_DOCK_STATE_TOKEN, (rt) => {
    const state: WelcomeDockRuntimeState = { visitState: null };
    onAccountDeparture(rt, () => {
      state.visitState = null;
    });
    return state;
  });
}

function isStep(value: unknown): value is WelcomeDockStep {
  return typeof value === 'string' && (WELCOME_DOCK_STEPS as readonly string[]).includes(value);
}

/** Tolerant reader: an unreadable record is no record, never a half-open dock. */
function normalizeWelcomeDockState(value: unknown): WelcomeDockState | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<WelcomeDockState>;
  if (!isStep(raw.step) || !STATUSES.includes(raw.status as WelcomeDockStatus)) return null;
  const recall =
    typeof raw.recall === 'number' && Number.isInteger(raw.recall) && raw.recall >= 0
      ? raw.recall
      : null;
  const listed: readonly unknown[] = Array.isArray(raw.reported) ? raw.reported : [];
  const reported = REPORTED_STEPS.filter((step) => listed.includes(step));
  return {
    step: raw.step,
    status: raw.status as WelcomeDockStatus,
    recall,
    ...(raw.landingRecall === 'correct' || raw.landingRecall === 'wrong'
      ? { landingRecall: raw.landingRecall }
      : {}),
    ...(reported.length > 0 ? { reported } : {}),
  };
}

export function readWelcomeDockState(runtime: AppRuntime): WelcomeDockState | null {
  return (
    dockRuntimeState(runtime).visitState ??
    normalizeWelcomeDockState(readStorageJson<unknown>(STORAGE_KEYS.WELCOME_DOCK_STATE, null))
  );
}

export function writeWelcomeDockState(runtime: AppRuntime, state: WelcomeDockState): void {
  writeStorageJson(STORAGE_KEYS.WELCOME_DOCK_STATE, state);
  dockRuntimeState(runtime).visitState =
    readStorageText(STORAGE_KEYS.WELCOME_DOCK_STATE) === JSON.stringify(state) ? null : state;
}

/** The dock wants this problem: it is the free room, and a CTA asked or a run is mid-way. */
export function welcomeDockWanted(runtime: AppRuntime, itemId: string): boolean {
  if (itemId !== FREE_ROOM_ITEM_ID) return false;
  return hasWelcomeDockRequest(runtime) || readWelcomeDockState(runtime)?.status === 'open';
}
