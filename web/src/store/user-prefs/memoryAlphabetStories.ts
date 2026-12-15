import {
  decodeMemoryAlphabetPersonal,
  isMemoryAlphabetOptionId,
} from '@/lib/memory/memoryAlphabetPersonal';
import { isRecord } from '@/lib/utils/isRecord';

export const STORY_LIMITS = Object.freeze({
  maxStories: 12,
  maxDigits: 32,
  maxTitleLength: 60,
  maxSceneLength: 8000,
  maxIdLength: 80,
});

export interface MemoryAlphabetStory {
  id: string;
  title: string;
  digits: string;
  themeId: 'moon-diner' | 'undersea-heist' | 'cloud-circus' | 'personal';
  scene: string;
  chunkSize: 1 | 2 | 3 | 4;
  intensity: 'gentle' | 'silly' | 'wild';
  cast: Readonly<Record<string, string>>;
  favorite: boolean;
}

export const EMPTY_MEMORY_ALPHABET_STORIES: readonly MemoryAlphabetStory[] = Object.freeze([]);

const STORY_FIELDS = new Set([
  'id',
  'title',
  'digits',
  'themeId',
  'scene',
  'chunkSize',
  'intensity',
  'cast',
  'favorite',
]);
const THEMES: readonly MemoryAlphabetStory['themeId'][] = [
  'moon-diner',
  'undersea-heist',
  'cloud-circus',
  'personal',
];
const INTENSITIES: readonly MemoryAlphabetStory['intensity'][] = ['gentle', 'silly', 'wild'];

export function normalizeStoryDigits(input: unknown): string | null {
  if (typeof input !== 'string' || !/^[0-9\u0660-\u0669\u06f0-\u06f9\s-]+$/u.test(input))
    return null;
  const digits = input
    .replace(/[\s-]/gu, '')
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/gu, (char) =>
      String(char.charCodeAt(0) - (char.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)),
    );
  return digits.length > 0 && digits.length <= STORY_LIMITS.maxDigits ? digits : null;
}

export function normalizeMemoryAlphabetStory(
  value: unknown,
  rejectInvalid = true,
): MemoryAlphabetStory | null {
  if (!isRecord(value)) return null;
  if (rejectInvalid && Object.keys(value).some((key) => !STORY_FIELDS.has(key))) return null;
  if (
    typeof value.id !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(value.id) ||
    value.id.length > STORY_LIMITS.maxIdLength ||
    typeof value.title !== 'string' ||
    typeof value.scene !== 'string' ||
    typeof value.favorite !== 'boolean' ||
    !isRecord(value.cast)
  )
    return null;
  const themeId = THEMES.find((theme) => theme === value.themeId);
  const intensity = INTENSITIES.find((item) => item === value.intensity);
  const chunkSize = ([1, 2, 3, 4] as const).find((size) => size === value.chunkSize);
  const digits = normalizeStoryDigits(value.digits);
  const title = value.title.trim();
  const scene = value.scene.trim();
  if (!themeId || !intensity || !chunkSize || !digits || !title || !scene) return null;
  if (title.length > STORY_LIMITS.maxTitleLength || scene.length > STORY_LIMITS.maxSceneLength)
    return null;
  const cast: Record<string, string> = Object.create(null);
  for (const [pegId, optionId] of Object.entries(value.cast).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    if (!/^n[0-9]$/.test(pegId) || !isMemoryAlphabetOptionId(optionId)) return null;
    const personal = decodeMemoryAlphabetPersonal(optionId);
    if (personal ? personal.pegId !== pegId : !optionId.startsWith(`${pegId}-`)) return null;
    cast[pegId] = optionId;
  }
  if ([...digits].some((digit) => !cast[`n${digit}`])) return null;
  return Object.freeze({
    id: value.id,
    title,
    digits,
    themeId,
    scene,
    chunkSize,
    intensity,
    cast: Object.freeze(cast),
    favorite: value.favorite,
  });
}

export function normalizeMemoryAlphabetStories(
  value: unknown,
  rejectInvalid = false,
): readonly MemoryAlphabetStory[] | null {
  if (!Array.isArray(value) || value.length > STORY_LIMITS.maxStories) return null;
  const stories: MemoryAlphabetStory[] = [];
  const ids = new Set<string>();
  for (const candidate of value) {
    const story = normalizeMemoryAlphabetStory(candidate, rejectInvalid);
    if (!story || ids.has(story.id)) return null;
    stories.push(story);
    ids.add(story.id);
  }
  return stories.length ? Object.freeze(stories) : EMPTY_MEMORY_ALPHABET_STORIES;
}

export function normalizeMemoryAlphabetStoryLibrary(
  value: unknown,
): readonly MemoryAlphabetStory[] | null {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    Object.keys(value).some((key) => key !== 'version' && key !== 'stories')
  )
    return null;
  return normalizeMemoryAlphabetStories(value.stories, true);
}
