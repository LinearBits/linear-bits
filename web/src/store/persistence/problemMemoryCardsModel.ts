import { utf8Bytes } from '@/store/persistence/sync/requestBudget';
import type { ProblemMemoryCardRow } from '@/platform';
import type { SyncResult } from '@/lib/network/syncResult';
import {
  cleanSceneText,
  hydrateStudioMemoryScene,
  isPersistableMemoryScene,
  memoryScenePayload,
} from '@/lib/memory/memoryScene';
import { isRecord } from '@/lib/utils/isRecord';
import { clampedIsoDate, normalizeCatalogItemId } from './normalize';

export interface PersonalProblemMemoryCard {
  title: string;
  body: string;
  updatedAt: number;
}

export interface SceneProblemMemoryCard {
  payload: Record<string, unknown>;
  updatedAt: number;
}

export interface ProblemMemoryCard {
  problemId: string;
  personal?: PersonalProblemMemoryCard;
  scene?: SceneProblemMemoryCard;
}

export interface ProblemMemoryCardsData {
  version: 1;
  cards: Record<string, ProblemMemoryCard>;
}

export type CardSection = 'personal' | 'scene';
export type SectionTombstones = ReadonlyMap<string, number>;

const MAX_PROBLEM_ID_LENGTH = 200;
const MAX_SCENE_BYTES = 64 * 1024;
const MAX_CARDS = 500;
const DEFAULT_PERSONAL_TITLE = 'Personal memory cue';

export function normalizeProblemId(value: unknown): string | null {
  return normalizeCatalogItemId(value, MAX_PROBLEM_ID_LENGTH);
}

function normalizeText(value: unknown, maxLength: number): string {
  return cleanSceneText(value, maxLength);
}

function normalizeUpdatedAt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

function normalizeScenePayload(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  const scene = hydrateStudioMemoryScene(value);
  if (!isPersistableMemoryScene(scene)) return null;
  const payload = memoryScenePayload(scene);
  try {
    if (utf8Bytes(JSON.stringify(payload)) > MAX_SCENE_BYTES) return null;
  } catch {
    return null;
  }
  return payload;
}

export function normalizePersonal(value: unknown): PersonalProblemMemoryCard | undefined {
  if (!isRecord(value)) return undefined;
  const rawTitle = normalizeText(value.title, 72);
  const body = normalizeText(value.body, 720);
  if (!body) return undefined;
  return {
    title: rawTitle || DEFAULT_PERSONAL_TITLE,
    body,
    updatedAt: normalizeUpdatedAt(value.updatedAt),
  };
}

export function normalizeScene(value: unknown): SceneProblemMemoryCard | undefined {
  if (!isRecord(value)) return undefined;
  const payload = normalizeScenePayload(value.payload);
  if (!payload) return undefined;
  return { payload, updatedAt: normalizeUpdatedAt(value.updatedAt) };
}

function normalizeCard(value: unknown, fallbackProblemId?: string): ProblemMemoryCard | null {
  if (!isRecord(value)) return null;
  const problemId = normalizeProblemId(value.problemId ?? fallbackProblemId);
  if (!problemId) return null;
  const personal = normalizePersonal(value.personal);
  const scene = normalizeScene(value.scene);
  if (!personal && !scene) return null;
  return {
    problemId,
    ...(personal ? { personal } : {}),
    ...(scene ? { scene } : {}),
  };
}

export function createEmptyProblemMemoryCards(): ProblemMemoryCardsData {
  return { version: 1, cards: {} };
}

export function hydrateProblemMemoryCards(value: unknown): ProblemMemoryCardsData {
  if (!isRecord(value) || !isRecord(value.cards)) return createEmptyProblemMemoryCards();
  const cards: Record<string, ProblemMemoryCard> = {};
  for (const [rawProblemId, rawCard] of Object.entries(value.cards)) {
    const card = normalizeCard(rawCard, rawProblemId);
    if (!card) continue;
    putCard(cards, card);
  }
  return { version: 1, cards: capCards(cards) };
}

function putCard(cards: Record<string, ProblemMemoryCard>, card: ProblemMemoryCard): void {
  const existing = cards[card.problemId];
  if (!existing) {
    cards[card.problemId] = card;
    return;
  }
  const personal = newerSection(existing.personal, card.personal);
  const scene = newerSection(existing.scene, card.scene);
  cards[card.problemId] = {
    problemId: card.problemId,
    ...(personal ? { personal } : {}),
    ...(scene ? { scene } : {}),
  };
}

function newerSection<T extends { updatedAt: number }>(
  local: T | undefined,
  remote: T | undefined,
): T | undefined {
  if (!local) return remote;
  if (!remote) return local;
  return remote.updatedAt > local.updatedAt ? remote : local;
}

function byRecencyThenId(a: ProblemMemoryCard, b: ProblemMemoryCard): number {
  const aAt = Math.max(a.personal?.updatedAt ?? 0, a.scene?.updatedAt ?? 0);
  const bAt = Math.max(b.personal?.updatedAt ?? 0, b.scene?.updatedAt ?? 0);
  return bAt - aAt || a.problemId.localeCompare(b.problemId);
}

export function capCards(
  cards: Record<string, ProblemMemoryCard>,
): Record<string, ProblemMemoryCard> {
  const entries = Object.values(cards);
  if (entries.length <= MAX_CARDS) return cards;
  const kept: Record<string, ProblemMemoryCard> = {};
  for (const card of entries.sort(byRecencyThenId).slice(0, MAX_CARDS)) {
    kept[card.problemId] = card;
  }
  return kept;
}

export function mergeProblemMemoryCards(
  local: ProblemMemoryCardsData,
  remote: ProblemMemoryCardsData,
): ProblemMemoryCardsData {
  const cards: Record<string, ProblemMemoryCard> = {};
  const problemIds = new Set([...Object.keys(local.cards), ...Object.keys(remote.cards)]);
  for (const problemId of problemIds) {
    const localCard = local.cards[problemId];
    const remoteCard = remote.cards[problemId];
    const personal = newerSection(localCard?.personal, remoteCard?.personal);
    const scene = newerSection(localCard?.scene, remoteCard?.scene);
    if (!personal && !scene) continue;
    cards[problemId] = {
      problemId,
      ...(personal ? { personal } : {}),
      ...(scene ? { scene } : {}),
    };
  }
  return { version: 1, cards: capCards(cards) };
}

function dateMs(value: unknown): number {
  if (typeof value !== 'string') return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function rowsToMemoryCardsData(rows: ProblemMemoryCardRow[]): ProblemMemoryCardsData {
  const cards: Record<string, ProblemMemoryCard> = {};
  for (const row of rows) {
    if (row.deletedSection) continue;
    const problemId = normalizeProblemId(row.problemId);
    if (!problemId) continue;
    const personal = row.personal
      ? normalizePersonal({
          ...row.personal,
          updatedAt: dateMs(row.personal.updatedAt),
        })
      : undefined;
    let scene: SceneProblemMemoryCard | undefined;
    if (row.scene) {
      const payload = normalizeScenePayload(row.scene);
      if (payload) {
        scene = {
          payload,
          updatedAt: dateMs(row.scene.updatedAt),
        };
      }
    }
    if (!personal && !scene) continue;
    putCard(cards, {
      problemId,
      ...(personal ? { personal } : {}),
      ...(scene ? { scene } : {}),
    });
  }
  return { version: 1, cards };
}

export function clampFutureCardTimestamps(data: ProblemMemoryCardsData): {
  data: ProblemMemoryCardsData;
  changed: boolean;
} {
  const now = Date.now();
  let changed = false;
  const cards: ProblemMemoryCardsData['cards'] = {};
  for (const [id, card] of Object.entries(data.cards)) {
    let next = card;
    if (card.personal && card.personal.updatedAt > now) {
      next = { ...next, personal: { ...card.personal, updatedAt: now } };
      changed = true;
    }
    if (card.scene && card.scene.updatedAt > now) {
      next = { ...next, scene: { ...card.scene, updatedAt: now } };
      changed = true;
    }
    cards[id] = next;
  }
  return changed ? { data: { ...data, cards }, changed } : { data, changed: false };
}

export function cardsWereCapped(cards: Record<string, ProblemMemoryCard>): boolean {
  return Object.keys(cards).length > MAX_CARDS;
}

export function memoryCardsDataToRows(data: ProblemMemoryCardsData): ProblemMemoryCardRow[] {
  return Object.values(capCards(data.cards)).map((card) => ({
    problemId: card.problemId,
    ...(card.personal
      ? {
          personal: {
            title: card.personal.title,
            body: card.personal.body,
            updatedAt: clampedIsoDate(card.personal.updatedAt),
          },
        }
      : {}),
    ...(card.scene
      ? {
          scene: {
            ...card.scene.payload,
            updatedAt: clampedIsoDate(card.scene.updatedAt),
          },
        }
      : {}),
  }));
}

export function sectionTombstoneKey(section: CardSection, problemId: string): string {
  return `${section}:${problemId}`;
}

export function rowSectionTombstones(rows: ProblemMemoryCardRow[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const row of rows) {
    const problemId = row.deletedSection ? normalizeProblemId(row.problemId) : null;
    const at = dateMs(row.deletedAt);
    if (!problemId || !row.deletedSection || at <= 0) continue;
    const key = sectionTombstoneKey(row.deletedSection, problemId);
    out.set(key, Math.max(at, out.get(key) ?? 0));
  }
  return out;
}

export function hasLockedRejections(result: SyncResult): boolean {
  if (!result.ok || !isRecord(result.value)) return false;
  const rejected = result.value.rejected;
  return (
    Array.isArray(rejected) &&
    rejected.some((row) => isRecord(row) && row.reason === 'this problem is locked')
  );
}
