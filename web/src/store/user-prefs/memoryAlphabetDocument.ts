import {
  decodeMemoryAlphabetPersonal,
  isMemoryAlphabetOptionId,
} from '@/lib/memory/memoryAlphabetPersonal';
import {
  EMPTY_MEMORY_ALPHABET_STORIES,
  normalizeMemoryAlphabetStories,
  type MemoryAlphabetStory,
} from './memoryAlphabetStories';
import {
  EMPTY_MEMORY_ALPHABET_ROOM,
  normalizeMemoryAlphabetRoom,
  type MemoryAlphabetRoom,
} from './memoryAlphabetRoom';
import { isRecord } from '@/lib/utils/isRecord';

export const MEMORY_ALPHABET_ACCOUNT_MAX_BYTES = 56_000;

export type MemoryAlphabetChoices = Readonly<Record<string, string>>;

export interface MemoryAlphabetHook {
  text: string;
  scene: string;
}

export interface MemoryAlphabetDocument {
  version: 1 | 2;
  choices: MemoryAlphabetChoices;
  hooks: Readonly<Record<string, MemoryAlphabetHook>>;
  stories?: readonly MemoryAlphabetStory[];
  room?: MemoryAlphabetRoom;
}

const PEG_ID = /^(?:n[0-9]|[a-z])$/;
const EMPTY_CHOICES: MemoryAlphabetChoices = Object.freeze(
  Object.create(null) as Record<string, string>,
);
export const EMPTY_MEMORY_ALPHABET: MemoryAlphabetDocument = Object.freeze({
  version: 1,
  choices: EMPTY_CHOICES,
  hooks: Object.freeze(Object.create(null) as Record<string, MemoryAlphabetHook>),
});

export function memoryAlphabetAccountPatch(document: MemoryAlphabetDocument) {
  return {
    memoryAlphabet: { version: 1, choices: document.choices, hooks: document.hooks },
    memoryAlphabetStories: {
      version: 1,
      stories: document.stories ?? EMPTY_MEMORY_ALPHABET_STORIES,
    },
    memoryAlphabetRoom: document.room ?? EMPTY_MEMORY_ALPHABET_ROOM,
  };
}

export function memoryAlphabetAccountBytes(document: MemoryAlphabetDocument): number {
  return new TextEncoder().encode(JSON.stringify(memoryAlphabetAccountPatch(document))).length;
}

export function normalizeMemoryAlphabetChoices(value: unknown): MemoryAlphabetChoices {
  if (!isRecord(value)) return EMPTY_CHOICES;
  const choices: Record<string, string> = Object.create(null);
  for (const [pegId, optionId] of Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) {
    if (!PEG_ID.test(pegId) || !isMemoryAlphabetOptionId(optionId)) continue;
    const personal = decodeMemoryAlphabetPersonal(optionId);
    if (personal && personal.pegId !== pegId) continue;
    choices[pegId] = optionId;
  }
  return Object.freeze(choices);
}

export function normalizeMemoryAlphabetHook(value: unknown): MemoryAlphabetHook | null {
  if (!isRecord(value) || typeof value.text !== 'string' || typeof value.scene !== 'string')
    return null;
  const text = value.text.trim().slice(0, 120);
  const scene = value.scene.trim().slice(0, 400);
  return text || scene ? Object.freeze({ text, scene }) : null;
}

export function normalizeMemoryAlphabetDocument(
  value: unknown,
  rejectInvalid = false,
): MemoryAlphabetDocument | null {
  if (!isRecord(value) || (value.version !== 1 && value.version !== 2) || !isRecord(value.choices))
    return null;
  if (value.version === 1 && (value.stories !== undefined || value.room !== undefined)) return null;
  if (value.version === 2 && value.stories === undefined) return null;
  if (value.hooks !== undefined && !isRecord(value.hooks)) return null;
  const stories =
    value.stories === undefined
      ? undefined
      : normalizeMemoryAlphabetStories(value.stories, rejectInvalid);
  if (stories === null) return null;
  const room = value.room === undefined ? undefined : normalizeMemoryAlphabetRoom(value.room);
  if (room === null) return null;
  const choices = normalizeMemoryAlphabetChoices(value.choices);
  if (rejectInvalid && Object.keys(choices).length !== Object.keys(value.choices).length)
    return null;
  const hooks: Record<string, MemoryAlphabetHook> = Object.create(null);
  for (const [pegId, valueHook] of Object.entries(value.hooks ?? {}).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    if (!PEG_ID.test(pegId) || !choices[pegId]) {
      if (rejectInvalid) return null;
      continue;
    }
    const hook = normalizeMemoryAlphabetHook(valueHook);
    if (
      rejectInvalid &&
      (!hook ||
        !isRecord(valueHook) ||
        hook.text !== String(valueHook.text).trim() ||
        hook.scene !== String(valueHook.scene).trim())
    )
      return null;
    if (hook) hooks[pegId] = hook;
  }
  return Object.freeze({
    version: value.version,
    choices,
    hooks: Object.freeze(hooks),
    ...(stories ? { stories } : null),
    ...(room ? { room } : null),
  });
}
