import {
  decodeMemoryAlphabetPersonal,
  isMemoryAlphabetOptionId,
} from '@/lib/memory/memoryAlphabetPersonal';
import { isRecord } from '@/lib/utils/isRecord';

export const ROOM_LIMITS = Object.freeze({
  maxItems: 6,
  maxIdLength: 80,
  maxTitleLength: 60,
  maxMemoryLength: 120,
});

export const ROOM_LOCI = [
  'entry',
  'left-wall',
  'back-wall',
  'right-wall',
  'center',
  'floor',
] as const;
export const ROOM_CUE_IDS = [
  'inside',
  'under',
  'on-top',
  'above',
  'behind',
  'in-front',
  'between',
  'beside',
  'entry',
  'corner',
  'near',
  'far',
] as const;
export const ROOM_PRESET_TIMES = Object.freeze({
  dawn: '06:00',
  noon: '12:00',
  dusk: '18:00',
  night: '00:00',
});
type MemoryAlphabetRoomLocus = (typeof ROOM_LOCI)[number];
type MemoryAlphabetRoomCueId = (typeof ROOM_CUE_IDS)[number];
type MemoryAlphabetRoomTimeCue = keyof typeof ROOM_PRESET_TIMES | 'custom';

export interface MemoryAlphabetRoomItem {
  id: string;
  locus: MemoryAlphabetRoomLocus;
  cueId: MemoryAlphabetRoomCueId;
  pegId: string;
  optionId: string;
  memory: string;
  timeCue: MemoryAlphabetRoomTimeCue;
  time: string;
}

export interface MemoryAlphabetRoom {
  version: 1;
  title: string;
  items: readonly MemoryAlphabetRoomItem[];
}

export const EMPTY_MEMORY_ALPHABET_ROOM: MemoryAlphabetRoom = Object.freeze({
  version: 1,
  title: 'My memory room',
  items: Object.freeze([]),
});

const ITEM_FIELDS = new Set([
  'id',
  'locus',
  'cueId',
  'pegId',
  'optionId',
  'memory',
  'timeCue',
  'time',
]);

export function validRoomCueLocus(cueId: unknown, locus: unknown): boolean {
  if (!ROOM_LOCI.some((candidate) => candidate === locus)) return false;
  if (!ROOM_CUE_IDS.some((candidate) => candidate === cueId)) return false;
  if (cueId === 'near') return locus === 'entry' || locus === 'floor';
  if (cueId === 'far') return locus === 'back-wall';
  if (cueId === 'entry') return locus === 'entry';
  if (cueId === 'corner') return locus === 'left-wall' || locus === 'right-wall';
  return true;
}

export function normalizeMemoryAlphabetRoomItem(value: unknown): MemoryAlphabetRoomItem | null {
  if (!isRecord(value) || Object.keys(value).some((key) => !ITEM_FIELDS.has(key))) return null;
  if (
    typeof value.id !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(value.id) ||
    value.id.length > ROOM_LIMITS.maxIdLength ||
    typeof value.pegId !== 'string' ||
    !/^(?:n[0-9]|[a-z])$/.test(value.pegId) ||
    !isMemoryAlphabetOptionId(value.optionId) ||
    typeof value.memory !== 'string' ||
    typeof value.time !== 'string' ||
    !/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value.time)
  )
    return null;
  const locus = ROOM_LOCI.find((candidate) => candidate === value.locus);
  const cueId = ROOM_CUE_IDS.find((candidate) => candidate === value.cueId);
  const timeCue = (['dawn', 'noon', 'dusk', 'night', 'custom'] as const).find(
    (candidate) => candidate === value.timeCue,
  );
  const memory = value.memory.trim();
  if (!locus || !cueId || !timeCue || !validRoomCueLocus(cueId, locus)) return null;
  if (!memory || memory.length > ROOM_LIMITS.maxMemoryLength) return null;
  if (timeCue !== 'custom' && value.time !== ROOM_PRESET_TIMES[timeCue]) return null;
  const personal = decodeMemoryAlphabetPersonal(value.optionId);
  if (personal ? personal.pegId !== value.pegId : !value.optionId.startsWith(`${value.pegId}-`))
    return null;
  return Object.freeze({
    id: value.id,
    locus,
    cueId,
    pegId: value.pegId,
    optionId: value.optionId,
    memory,
    timeCue,
    time: value.time,
  });
}

export function normalizeMemoryAlphabetRoom(value: unknown): MemoryAlphabetRoom | null {
  if (
    !isRecord(value) ||
    Object.keys(value).some((key) => !['version', 'title', 'items'].includes(key)) ||
    value.version !== 1 ||
    typeof value.title !== 'string' ||
    !Array.isArray(value.items) ||
    value.items.length > ROOM_LIMITS.maxItems
  )
    return null;
  const title = value.title.trim();
  if (!title || title.length > ROOM_LIMITS.maxTitleLength) return null;
  const items: MemoryAlphabetRoomItem[] = [];
  for (const candidate of value.items) {
    const item = normalizeMemoryAlphabetRoomItem(candidate);
    if (!item || items.some((existing) => existing.id === item.id || existing.locus === item.locus))
      return null;
    items.push(item);
  }
  items.sort((a, b) => ROOM_LOCI.indexOf(a.locus) - ROOM_LOCI.indexOf(b.locus));
  return Object.freeze({ version: 1, title, items: Object.freeze(items) });
}
