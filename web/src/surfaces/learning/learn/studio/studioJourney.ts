import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { guestSignInsFromThisPage } from '@/hooks/guestMigrationGate';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export interface StudioReflection {
  takeaway: string;
  friction: string;
  confidence: number;
  updatedAt: number;
  reviewDue?: number;
}

export interface StudioJourneyRecord {
  version: 1;
  completed: string[];
  reflection?: StudioReflection;
  reflectionDraft?: StudioReflection;
}

const EMPTY_JOURNEY: StudioJourneyRecord = { version: 1, completed: [] };

type TemporaryJourneyEntry = { record: StudioJourneyRecord; guestSignIns: number | undefined };

const TEMPORARY_JOURNEYS_TOKEN = createRuntimeToken<Map<string, TemporaryJourneyEntry>>(
  'learning/studioJourney/temporary',
);

function temporaryJourneysOf(runtime: AppRuntime): Map<string, TemporaryJourneyEntry> {
  return runtime.get(TEMPORARY_JOURNEYS_TOKEN, (rt) => {
    const map = new Map<string, TemporaryJourneyEntry>();
    // Visit-only journeys belong to whoever is signed in now. A sign-out does
    // not reload the tab, so without this the next account opened the last
    // one's reflections and stage marks.
    onAccountDeparture(rt, () => map.clear());
    return map;
  });
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 600) : '';
}

function normalizeReflection(value: unknown): StudioReflection | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Partial<StudioReflection>;
  return {
    takeaway: cleanText(raw.takeaway),
    friction: cleanText(raw.friction),
    confidence: Math.max(1, Math.min(5, Math.round(Number(raw.confidence) || 3))),
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt! : 0,
    ...(Number.isFinite(raw.reviewDue) ? { reviewDue: raw.reviewDue! } : {}),
  };
}

export function normalizeStudioJourney(value: unknown): StudioJourneyRecord {
  if (!value || typeof value !== 'object') return { ...EMPTY_JOURNEY };
  const candidate = value as Partial<StudioJourneyRecord>;
  const completed = Array.isArray(candidate.completed)
    ? [...new Set(candidate.completed.filter((id): id is string => typeof id === 'string'))].slice(
        0,
        32,
      )
    : [];
  const reflection = normalizeReflection(candidate.reflection);
  const reflectionDraft = normalizeReflection(candidate.reflectionDraft);
  return {
    version: 1,
    completed,
    ...(reflection ? { reflection } : {}),
    ...(reflectionDraft ? { reflectionDraft } : {}),
  };
}

function temporaryJourneyKey(itemId: string, accountId: string | null): string {
  return JSON.stringify([accountId, itemId]);
}

export function loadStudioJourney(
  itemId: string,
  savePersonalization = true,
  accountId: string | null = null,
  runtime: AppRuntime = currentAppRuntime(),
): StudioJourneyRecord {
  if (savePersonalization) {
    return normalizeStudioJourney(readStorageJson(STORAGE_KEYS.STUDIO_JOURNEY(itemId), null));
  }
  return (
    temporaryJourneysOf(runtime).get(temporaryJourneyKey(itemId, accountId))?.record ?? {
      ...EMPTY_JOURNEY,
    }
  );
}

function saveStudioJourney(
  itemId: string,
  record: StudioJourneyRecord,
  savePersonalization: boolean,
  accountId: string | null,
  reflectionWrite = false,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const normalized = normalizeStudioJourney(record);
  if (savePersonalization) {
    writeStorageJson(STORAGE_KEYS.STUDIO_JOURNEY(itemId), normalized);
    return;
  }
  const temporaryJourneys = temporaryJourneysOf(runtime);
  const key = temporaryJourneyKey(itemId, accountId);
  temporaryJourneys.set(key, {
    record: normalized,
    guestSignIns:
      reflectionWrite && accountId === null
        ? guestSignInsFromThisPage(runtime)
        : temporaryJourneys.get(key)?.guestSignIns,
  });
}

export function completeStudioStage(
  itemId: string,
  stageId: string,
  savePersonalization = true,
  accountId: string | null = null,
  runtime: AppRuntime = currentAppRuntime(),
): StudioJourneyRecord {
  const current = loadStudioJourney(itemId, savePersonalization, accountId, runtime);
  const next = normalizeStudioJourney({
    ...current,
    completed: [...current.completed, stageId],
  });
  saveStudioJourney(itemId, next, savePersonalization, accountId, false, runtime);
  return next;
}

export function saveStudioReflection(
  itemId: string,
  reflection: Omit<StudioReflection, 'updatedAt'>,
  savePersonalization = true,
  accountId: string | null = null,
  runtime: AppRuntime = currentAppRuntime(),
): StudioJourneyRecord {
  const current = loadStudioJourney(itemId, savePersonalization, accountId, runtime);
  const next = normalizeStudioJourney({
    ...current,
    reflection: { ...reflection, updatedAt: Date.now() },
    reflectionDraft: undefined,
  });
  saveStudioJourney(itemId, next, savePersonalization, accountId, true, runtime);
  return next;
}

export function saveStudioReflectionDraft(
  itemId: string,
  reflection: Omit<StudioReflection, 'updatedAt'>,
  savePersonalization = true,
  accountId: string | null = null,
  runtime: AppRuntime = currentAppRuntime(),
): StudioJourneyRecord {
  const current = loadStudioJourney(itemId, savePersonalization, accountId, runtime);
  const next = normalizeStudioJourney({
    ...current,
    completed: current.completed.filter((stage) => stage !== 'reflect'),
    reflectionDraft: { ...reflection, updatedAt: Date.now() },
  });
  saveStudioJourney(itemId, next, savePersonalization, accountId, true, runtime);
  return next;
}

/**
 * Carry a visit-only reflection into the saved journey once this tab can save
 * for the item (a guest or Free learner upgraded in place). The panel remounts
 * on that flip and read only the saved journey, dropping what was typed. It
 * lands as a draft, so finishing it is what grades and schedules the review,
 * and a reflection the saved journey already holds always wins.
 */
export function adoptTemporaryReflection(
  itemId: string,
  accountId: string | null = null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const temporaryJourneys = temporaryJourneysOf(runtime);
  const ownerKey = temporaryJourneyKey(itemId, accountId);
  const ownRecord = temporaryJourneys.get(ownerKey)?.record;
  const own = ownRecord?.reflectionDraft ?? ownRecord?.reflection;
  const guestKey = temporaryJourneyKey(itemId, null);
  const guest = accountId === null || own ? undefined : temporaryJourneys.get(guestKey);
  const eligibleGuest =
    guest?.guestSignIns !== undefined && guestSignInsFromThisPage(runtime) > guest.guestSignIns
      ? guest.record
      : undefined;
  const carried = own ?? eligibleGuest?.reflectionDraft ?? eligibleGuest?.reflection;
  if (!carried) return;
  temporaryJourneys.delete(own ? ownerKey : guestKey);
  if (!carried.takeaway && !carried.friction) return;
  const saved = loadStudioJourney(itemId, true);
  if (saved.reflection || saved.reflectionDraft) return;
  saveStudioReflectionDraft(
    itemId,
    { takeaway: carried.takeaway, friction: carried.friction, confidence: carried.confidence },
    true,
  );
}

export function reflectionRecommendation(confidence: number): string {
  if (confidence <= 2) return 'Revisit the walkthrough, then retry Build without hints.';
  if (confidence === 3) return 'Schedule a short Build (Implement) attempt tomorrow.';
  return 'Apply the same pattern to a harder problem while the reasoning is fresh.';
}
