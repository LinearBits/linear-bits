import { canonicalItemId } from '@/lib/content/itemAliases';
import { createSyncStore } from '@/store/createSyncStore';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export type ConfidenceLevel = 'solid' | 'shaky' | 'revisit' | 'tricky-edge';

export interface ProblemConfidenceEntry {
  readonly level: ConfidenceLevel;
  readonly gotcha: string;
  readonly updatedAt: number;
}

export interface ProblemConfidenceData {
  readonly entries: Readonly<Record<string, ProblemConfidenceEntry>>;
}

export const CONFIDENCE_META: Readonly<
  Record<
    ConfidenceLevel,
    {
      readonly label: string;
      readonly shortLabel: string;
      readonly hint: string;
      readonly tone: 'good' | 'warn' | 'bad' | 'accent';
    }
  >
> = {
  solid: {
    label: 'Solid',
    shortLabel: 'Solid',
    hint: 'Can explain invariants and write bug-free under interview time pressure.',
    tone: 'good',
  },
  shaky: {
    label: 'Shaky',
    shortLabel: 'Shaky',
    hint: 'Know the idea, but hesitated or needed a hint — schedule another pass.',
    tone: 'warn',
  },
  revisit: {
    label: 'Needs Revisit',
    shortLabel: 'Revisit',
    hint: 'Hit a wall or suboptimal complexity — re-solve from scratch soon.',
    tone: 'accent',
  },
  'tricky-edge': {
    label: 'Tricky Edge Case',
    shortLabel: 'Tricky edge',
    hint: 'Subtle boundary condition or invariant trap worth reviewing before onsite.',
    tone: 'bad',
  },
};

export const CONFIDENCE_LEVELS: readonly ConfidenceLevel[] = [
  'solid',
  'shaky',
  'revisit',
  'tricky-edge',
];

const KEY = STORAGE_KEYS.PROBLEM_CONFIDENCE;
const EMPTY: ProblemConfidenceData = { entries: {} };
const MAX_GOTCHA_CHARS = 180;

function isConfidenceLevel(value: unknown): value is ConfidenceLevel {
  return value === 'solid' || value === 'shaky' || value === 'revisit' || value === 'tricky-edge';
}

function isConfidenceData(value: unknown): value is ProblemConfidenceData {
  if (!value || typeof value !== 'object') return false;
  const entries = (value as ProblemConfidenceData).entries;
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return false;
  return true;
}

function load(): ProblemConfidenceData {
  const raw = readStorageJson<ProblemConfidenceData>(KEY, EMPTY, isConfidenceData);
  const cleaned: Record<string, ProblemConfidenceEntry> = {};
  for (const [rawId, entry] of Object.entries(raw.entries)) {
    if (!entry || typeof entry !== 'object' || !isConfidenceLevel(entry.level)) continue;
    const id = canonicalItemId(rawId.trim());
    if (!id) continue;
    cleaned[id] = {
      level: entry.level,
      gotcha: typeof entry.gotcha === 'string' ? entry.gotcha.slice(0, MAX_GOTCHA_CHARS) : '',
      updatedAt:
        typeof entry.updatedAt === 'number' && Number.isFinite(entry.updatedAt)
          ? entry.updatedAt
          : 0,
    };
  }
  return { entries: cleaned };
}

const store = createSyncStore<ProblemConfidenceData>(KEY, load);

export function getProblemConfidenceMap(): Readonly<Record<string, ProblemConfidenceEntry>> {
  return store.get().entries;
}

export function useProblemConfidenceMap(): Readonly<Record<string, ProblemConfidenceEntry>> {
  return store.use().entries;
}

export function useProblemConfidence(itemId: string): ProblemConfidenceEntry | null {
  const id = canonicalItemId(itemId.trim());
  return store.useSelector((state) => (id ? (state.entries[id] ?? null) : null));
}

export function setProblemConfidence(
  itemId: string,
  level: ConfidenceLevel,
  gotcha?: string,
): void {
  const id = canonicalItemId(itemId.trim());
  if (!id) return;
  store.update((prev) => {
    const existing = prev.entries[id];
    const nextGotcha =
      gotcha !== undefined ? gotcha.trim().slice(0, MAX_GOTCHA_CHARS) : (existing?.gotcha ?? '');
    return {
      entries: {
        ...prev.entries,
        [id]: {
          level,
          gotcha: nextGotcha,
          updatedAt: Date.now(),
        },
      },
    };
  });
}

export function clearProblemConfidence(itemId: string): void {
  const id = canonicalItemId(itemId.trim());
  if (!id) return;
  store.update((prev) => {
    if (!(id in prev.entries)) return prev;
    const next = { ...prev.entries };
    delete next[id];
    return { entries: next };
  });
}

export function countNeedsAttention(entries: Readonly<Record<string, ProblemConfidenceEntry>>): {
  shaky: number;
  revisit: number;
  trickyEdge: number;
  solid: number;
  totalFlagged: number;
} {
  let shaky = 0;
  let revisit = 0;
  let trickyEdge = 0;
  let solid = 0;
  for (const entry of Object.values(entries)) {
    if (entry.level === 'shaky') shaky++;
    else if (entry.level === 'revisit') revisit++;
    else if (entry.level === 'tricky-edge') trickyEdge++;
    else if (entry.level === 'solid') solid++;
  }
  return {
    shaky,
    revisit,
    trickyEdge,
    solid,
    totalFlagged: shaky + revisit + trickyEdge,
  };
}
