import { safeLocal } from '@/lib/persistence/safeStorage';
import { canonicalItemId } from '@/lib/content/itemAliases';
import type {
  CreateStudyListInput,
  StudyListColor,
  StudyListRecord,
} from '@/platform/api/studyListsApi';

export const STUDY_LIST_COLORS: readonly { id: StudyListColor; label: string; dot: string }[] = [
  { id: 'blue', label: 'Blue', dot: '#3b82f6' },
  { id: 'emerald', label: 'Emerald', dot: '#10b981' },
  { id: 'amber', label: 'Amber', dot: '#f59e0b' },
  { id: 'rose', label: 'Rose', dot: '#f43f5e' },
  { id: 'violet', label: 'Violet', dot: '#8b5cf6' },
  { id: 'slate', label: 'Slate', dot: '#64748b' },
];

export const LOCAL_STORAGE_KEY = 'linear-pad:study-lists:v1';
export const MAX_LOCAL_LISTS = 40;
export const MAX_ITEMS_PER_LIST = 250;

export const EMPTY_STUDY_LIST_IDS: ReadonlySet<string> = Object.freeze(new Set<string>());
export const EMPTY_MEMBER_INDEX: ReadonlyMap<string, ReadonlySet<string>> = Object.freeze(
  new Map<string, ReadonlySet<string>>(),
);

export function normalizeIds(ids: readonly string[] | undefined): string[] {
  if (!ids?.length) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    const id = canonicalItemId(raw.trim());
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_ITEMS_PER_LIST) break;
  }
  return out;
}

export function isValidColor(c: unknown): c is StudyListColor {
  return (
    c === 'blue' ||
    c === 'emerald' ||
    c === 'amber' ||
    c === 'rose' ||
    c === 'violet' ||
    c === 'slate'
  );
}

export function normalizeRecord(raw: StudyListRecord): StudyListRecord {
  return {
    id: String(raw.id),
    title: String(raw.title).trim().slice(0, 80) || 'Untitled list',
    description: String(raw.description ?? '')
      .trim()
      .slice(0, 400),
    color: isValidColor(raw.color) ? raw.color : 'blue',
    itemIds: normalizeIds(raw.itemIds),
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

export function readLocalLists(): StudyListRecord[] {
  const raw = safeLocal.getItem(LOCAL_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is StudyListRecord =>
        Boolean(entry && typeof entry === 'object' && 'id' in entry && 'title' in entry),
      )
      .slice(0, MAX_LOCAL_LISTS)
      .map(normalizeRecord);
  } catch {
    return [];
  }
}

export function writeLocalLists(lists: readonly StudyListRecord[]): void {
  safeLocal.setItem(LOCAL_STORAGE_KEY, JSON.stringify(lists));
}

export function makeLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `local-list-${crypto.randomUUID()}`;
  }
  return `local-list-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function setsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const id of a) {
    if (!b.has(id)) return false;
  }
  return true;
}

export function buildMemberListsByItem(
  lists: readonly StudyListRecord[],
  prev?: ReadonlyMap<string, ReadonlySet<string>>,
): ReadonlyMap<string, ReadonlySet<string>> {
  if (lists.length === 0) return EMPTY_MEMBER_INDEX;
  const next = new Map<string, ReadonlySet<string>>();
  for (const list of lists) {
    for (const itemId of list.itemIds) {
      let set = next.get(itemId) as Set<string> | undefined;
      if (!set) {
        set = new Set<string>();
        next.set(itemId, set);
      }
      set.add(list.id);
    }
  }
  if (prev && prev.size > 0) {
    for (const [itemId, set] of next) {
      const prevSet = prev.get(itemId);
      if (prevSet && setsEqual(prevSet, set)) {
        next.set(itemId, prevSet);
      }
    }
  }
  return next;
}

/** Serialize a list into a compact JSON string for sharing/importing. */
export function exportStudyListJson(list: StudyListRecord): string {
  return JSON.stringify(
    {
      format: 'linearbits-study-list-v1',
      title: list.title,
      description: list.description,
      color: list.color,
      itemIds: list.itemIds,
    },
    null,
    2,
  );
}

export function parseStudyListJson(raw: string): CreateStudyListInput | null {
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (!data || typeof data.title !== 'string' || !Array.isArray(data.itemIds)) return null;
    const itemIds = normalizeIds(data.itemIds.filter((v): v is string => typeof v === 'string'));
    const title = data.title.trim().slice(0, 80);
    if (!title) return null;
    return {
      title,
      description:
        typeof data.description === 'string' ? data.description.trim().slice(0, 400) : '',
      color: isValidColor(data.color) ? data.color : 'blue',
      itemIds,
    };
  } catch {
    return null;
  }
}
