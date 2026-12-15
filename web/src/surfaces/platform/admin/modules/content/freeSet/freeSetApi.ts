import { platformFetchStatus, requireDocument } from '@linearbits/shared/api/client';

/**
 * Category rules — the free tier stated by shape rather than by id.
 *
 * "Every Easy problem", "the whole System Design chapter". Rules and the
 * curated list are unioned: a problem is free when it is curated OR matches a
 * rule. Nothing here is subtractive, so a rule can never take a problem out of
 * the free tier.
 */
export interface FreeSetRules {
  /** Difficulties free in every course. */
  difficulties: string[];
  /** Courses free whole, at every difficulty. */
  courseIds: string[];
  /** Single cells of the course × difficulty grid; unioned with `difficulties`. */
  courseDifficulties: Record<string, string[]>;
  /** Whether rule matches are practiceable while signed out. */
  guestPreview: boolean;
}

/** Stored scalars of the curated free practice set. */
export interface FreeSetSettings {
  enabled: boolean;
  /** How many leading entries a signed-out guest may practice. */
  guestTasteCount: number;
  /** Plan template the free tier is published under. */
  templateId: string;
  /** Category rules layered on top of the curated list. */
  rules: FreeSetRules;
  /** Whether the first problem in each chapter stays free alongside this set. */
  keepStarterProblems: boolean;
}

export interface FreeSetPayload {
  settings: FreeSetSettings;
  policyVersion: string;
  editable: boolean;
  active: boolean;
  /** Curated item ids in authored order; the first guestTasteCount are the guest taster. */
  itemIds: string[];
  /**
   * How many of `itemIds` the server matched to a live catalog item. A mistyped
   * or retired id resolves to nothing and drops that problem out of the free
   * tier without any other symptom, so this count is the only signal an
   * operator gets — the panel puts it on screen rather than logging it.
   */
  resolvedCount: number;
}

/**
 * A partial response cannot be interpreted as an empty policy.
 */
const REQUIRED_FREE_SET_KEYS: (keyof FreeSetPayload)[] = [
  'settings',
  'itemIds',
  'policyVersion',
  'editable',
  'active',
  'resolvedCount',
];

export async function fetchFreeSet() {
  const res = await platformFetchStatus<FreeSetPayload>('/api/admin/learn/free-set');
  return requireDocument(res, REQUIRED_FREE_SET_KEYS);
}
