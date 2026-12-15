import type {
  MemoryAlphabetChoices,
  MemoryAlphabetLanguage,
} from '@/store/user-prefs/memoryAlphabetPrefs';
import {
  normalizeStoryDigits,
  STORY_LIMITS,
  type MemoryAlphabetStory,
} from '@/store/user-prefs/memoryAlphabetStories';
import { NUMBER_PEGS, pegOption, type PegOption } from './pegs';
import { STORY_WORLDS } from './storyWorlds';
import { STORY_STUDIO_TEXT } from './storyStudioText';

export type StoryThemeId = MemoryAlphabetStory['themeId'];
export type StoryIntensity = MemoryAlphabetStory['intensity'];

export interface StoryFrame {
  index: number;
  digit: string;
  pegId: string;
  group: number;
  option: PegOption;
}

export function resolveStoryCast(
  themeId: StoryThemeId,
  choices: MemoryAlphabetChoices,
  overrides: Readonly<Record<string, string>> = {},
): MemoryAlphabetChoices {
  const world = STORY_WORLDS.find((item) => item.id === themeId);
  return Object.freeze(
    Object.fromEntries(
      NUMBER_PEGS.map((peg) => {
        const option =
          pegOption(peg, overrides[peg.id]) ??
          pegOption(peg, world?.choices[peg.id]) ??
          pegOption(peg, choices[peg.id]) ??
          peg.options[0]!;
        return [peg.id, option.id];
      }),
    ),
  );
}

export function storyFrames(
  digits: string,
  cast: Readonly<Record<string, string>>,
  chunkSize: MemoryAlphabetStory['chunkSize'],
): StoryFrame[] {
  const normalized = normalizeStoryDigits(digits);
  if (!normalized) return [];
  const resolved = [...normalized].map((digit) => {
    const peg = NUMBER_PEGS.find((item) => item.id === `n${digit}`)!;
    return pegOption(peg, cast[peg.id]);
  });
  if (resolved.some((option) => !option)) return [];
  return [...normalized].map((digit, index) => {
    const pegId = `n${digit}`;
    return {
      index,
      digit,
      pegId,
      group: Math.floor(index / chunkSize),
      option: resolved[index]!,
    };
  });
}

export function chunkStoryDigits(digits: string, size: MemoryAlphabetStory['chunkSize']): string[] {
  const result: string[] = [];
  for (let index = 0; index < digits.length; index += size)
    result.push(digits.slice(index, index + size));
  return result;
}

export function storyConfigKey(
  digits: string,
  themeId: StoryThemeId,
  cast: Readonly<Record<string, string>>,
  intensity: StoryIntensity,
): string {
  return JSON.stringify([
    digits,
    themeId,
    Object.entries(cast).sort(([a], [b]) => a.localeCompare(b)),
    intensity,
  ]);
}

export function generateStoryScene({
  digits,
  themeId,
  cast,
  intensity,
  remix = 0,
  language = 'en',
}: {
  digits: string;
  themeId: StoryThemeId;
  cast: Readonly<Record<string, string>>;
  intensity: StoryIntensity;
  remix?: number;
  language?: MemoryAlphabetLanguage;
}): string | null {
  const frames = storyFrames(digits, cast, 1);
  if (!frames.length) return null;
  const world = STORY_WORLDS.find((item) => item.id === themeId);
  const words = STORY_STUDIO_TEXT[language].narrative;
  const variation = Math.abs(Math.floor(Number.isFinite(remix) ? remix : 0));
  const setting = world
    ? language === 'en'
      ? world.setting
      : words.settings[world.id]
    : words.personalSetting;
  const ending = world
    ? language === 'en'
      ? world.ending
      : words.endings[world.id]
    : words.personalEnding;
  const actions = world && language === 'en' ? world.actions : words.handoff;
  const lines = frames.map((frame, index) => {
    if (index === frames.length - 1) return `${frame.option.name} ${words.finales[intensity]}.`;
    const nextName = frames[index + 1]!.option.name;
    const next =
      frame.option.name === nextName ? words.repeatName.replace('{name}', nextName) : nextName;
    const action = (actions[(index + variation) % actions.length] ?? words.handoff[0]!).replaceAll(
      '{next}',
      next,
    );
    const detail = index === 0 ? `, ${words.actionDetails[intensity]}` : '';
    const sentence = `${frame.option.name} ${action.replace(/[.!?؟]+$/, '')}${detail}`;
    return /[.!?؟]$/.test(sentence) ? sentence : `${sentence}.`;
  });
  const scene = `${words.starts[variation % words.starts.length]}${setting} ${words.moods[intensity]}\n\n${lines.join('\n')}\n\n${ending}`;
  return scene.length <= STORY_LIMITS.maxSceneLength ? scene : null;
}

export function storyCopyText(story: MemoryAlphabetStory): string {
  return `${story.title}\n${chunkStoryDigits(story.digits, story.chunkSize).join(' ')}\n\n${story.scene}`;
}
