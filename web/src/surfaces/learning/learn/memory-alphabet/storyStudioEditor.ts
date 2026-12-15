import type {
  MemoryAlphabetChoices,
  MemoryAlphabetLanguage,
} from '@/store/user-prefs/memoryAlphabetPrefs';
import {
  normalizeStoryDigits,
  STORY_LIMITS,
  type MemoryAlphabetStory,
} from '@/store/user-prefs/memoryAlphabetStories';
import { STORY_WORLDS } from './storyWorlds';
import {
  generateStoryScene,
  resolveStoryCast,
  storyConfigKey,
  storyFrames,
  type StoryFrame,
} from './storyStudioModel';
import type { STORY_STUDIO_TEXT } from './storyStudioText';

export type StoryStudioWords = (typeof STORY_STUDIO_TEXT)[MemoryAlphabetLanguage];

export type StoryEditor = Omit<MemoryAlphabetStory, 'digits'> & {
  input: string;
  generatedKey: string;
  remix: number;
  titleEdited: boolean;
};

export type StoryEditorRequest = { kind: 'new' } | { kind: 'open'; story: MemoryAlphabetStory };

/** Identity of the user-visible draft; generation bookkeeping never makes it dirty. */
export function storyEditorKey(editor: StoryEditor) {
  const {
    generatedKey: _generatedKey,
    remix: _remix,
    titleEdited: _titleEdited,
    ...draft
  } = editor;
  return JSON.stringify(draft);
}

function newId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `story-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  );
}

export function initialStoryEditor(
  choices: MemoryAlphabetChoices,
  language: MemoryAlphabetLanguage,
): StoryEditor {
  const themeId = 'moon-diner';
  const digits = '007314';
  const cast = resolveStoryCast(themeId, choices);
  return {
    id: newId(),
    title: `${STORY_WORLDS[0]!.name} · ${digits}`,
    input: digits,
    themeId,
    cast,
    chunkSize: 2,
    intensity: 'silly',
    favorite: false,
    remix: 0,
    titleEdited: false,
    scene: generateStoryScene({ digits, themeId, cast, intensity: 'silly', language }) ?? '',
    generatedKey: storyConfigKey(digits, themeId, cast, 'silly'),
  };
}

export function storyEditorFromStory(story: MemoryAlphabetStory): StoryEditor {
  return {
    ...story,
    cast: { ...story.cast },
    input: story.digits,
    remix: 0,
    titleEdited: true,
    generatedKey: storyConfigKey(story.digits, story.themeId, story.cast, story.intensity),
  };
}

interface StoryDraftState {
  digits: string | null;
  frames: StoryFrame[];
  /** The digits parse but at least one peg in the cast has no picture. */
  invalidCast: boolean;
  /** The scene was not generated for the current digits/world/cast/intensity. */
  pendingGeneration: boolean;
  canKeep: boolean;
}

export function storyDraftState(editor: StoryEditor): StoryDraftState {
  const digits = normalizeStoryDigits(editor.input);
  const frames = storyFrames(digits ?? '', editor.cast, editor.chunkSize);
  const invalidCast = Boolean(digits && frames.length !== digits.length);
  const pendingGeneration =
    !digits ||
    editor.generatedKey !== storyConfigKey(digits, editor.themeId, editor.cast, editor.intensity);
  const canKeep = Boolean(
    digits &&
    !pendingGeneration &&
    !invalidCast &&
    editor.title.trim() &&
    editor.scene.trim() &&
    editor.title.trim().length <= STORY_LIMITS.maxTitleLength &&
    editor.scene.length <= STORY_LIMITS.maxSceneLength,
  );
  return { digits, frames, invalidCast, pendingGeneration, canKeep };
}

export function storyEditorSnapshot(editor: StoryEditor, digits: string): MemoryAlphabetStory {
  return {
    id: editor.id,
    title: editor.title.trim(),
    digits,
    themeId: editor.themeId,
    scene: editor.scene.trim(),
    chunkSize: editor.chunkSize,
    intensity: editor.intensity,
    cast: { ...editor.cast },
    favorite: editor.favorite,
  };
}

/** Keeps a manually named title; otherwise names the story after its world and number. */
export function generatedStoryTitle(editor: StoryEditor, digits: string, personalName: string) {
  if (editor.titleEdited && editor.title.trim()) return editor.title;
  const world = STORY_WORLDS.find((item) => item.id === editor.themeId);
  return `${world?.name ?? personalName} · ${digits}`;
}

export function filterStories(
  stories: readonly MemoryAlphabetStory[],
  search: string,
  favoritesOnly: boolean,
  language: MemoryAlphabetLanguage,
) {
  const needle = search.trim().toLocaleLowerCase(language);
  return stories.filter(
    (story) =>
      (!favoritesOnly || story.favorite) &&
      `${story.title} ${story.digits} ${story.scene}`.toLocaleLowerCase(language).includes(needle),
  );
}
