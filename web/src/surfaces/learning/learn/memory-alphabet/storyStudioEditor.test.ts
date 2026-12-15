import { describe, expect, it } from 'vitest';
import type { MemoryAlphabetStory } from '@/store/user-prefs/memoryAlphabetStories';
import {
  filterStories,
  generatedStoryTitle,
  initialStoryEditor,
  storyDraftState,
  storyEditorFromStory,
  storyEditorKey,
  storyEditorSnapshot,
} from './storyStudioEditor';
import { resolveStoryCast } from './storyStudioModel';

function story(overrides: Partial<MemoryAlphabetStory> = {}): MemoryAlphabetStory {
  return {
    id: 'saved-1',
    title: 'Saved',
    digits: '01',
    themeId: 'moon-diner',
    scene: 'A saved scene.',
    chunkSize: 1,
    intensity: 'silly',
    cast: resolveStoryCast('moon-diner', {}),
    favorite: false,
    ...overrides,
  };
}

describe('storyStudioEditor', () => {
  it('starts with a generated, keepable draft', () => {
    const editor = initialStoryEditor({}, 'en');
    expect(editor.title).toBe('Moon Diner · 007314');
    expect(editor.scene).not.toBe('');
    expect(storyDraftState(editor)).toMatchObject({
      digits: '007314',
      invalidCast: false,
      pendingGeneration: false,
      canKeep: true,
    });
  });

  it('ignores generation bookkeeping in the dirty key', () => {
    const editor = initialStoryEditor({}, 'en');
    const key = storyEditorKey(editor);
    expect(storyEditorKey({ ...editor, remix: 3, titleEdited: true, generatedKey: 'x' })).toBe(key);
    expect(storyEditorKey({ ...editor, scene: 'changed' })).not.toBe(key);
  });

  it('requires regeneration once digits change and rejects invalid digits', () => {
    const editor = initialStoryEditor({}, 'en');
    expect(storyDraftState({ ...editor, input: '12' })).toMatchObject({
      digits: '12',
      pendingGeneration: true,
      canKeep: false,
    });
    expect(storyDraftState({ ...editor, input: 'abc' })).toMatchObject({
      digits: null,
      frames: [],
      invalidCast: false,
      canKeep: false,
    });
  });

  it('flags a cast whose picture no longer exists', () => {
    const editor = storyEditorFromStory(story({ cast: { n0: 'gone' } }));
    expect(storyDraftState(editor)).toMatchObject({ invalidCast: true, canKeep: false });
  });

  it('round-trips a saved story through the editor', () => {
    const saved = story({ title: '  Saved  ', favorite: true });
    const editor = storyEditorFromStory(saved);
    expect(editor.titleEdited).toBe(true);
    expect(editor.cast).not.toBe(saved.cast);
    expect(storyDraftState(editor).pendingGeneration).toBe(false);
    expect(storyEditorSnapshot(editor, '01')).toEqual({ ...saved, title: 'Saved' });
  });

  it('keeps manual titles and names automatic ones after the world', () => {
    const editor = initialStoryEditor({}, 'en');
    expect(generatedStoryTitle(editor, '42', 'Mine')).toBe('Moon Diner · 42');
    expect(generatedStoryTitle({ ...editor, themeId: 'personal' }, '42', 'Mine')).toBe('Mine · 42');
    expect(generatedStoryTitle({ ...editor, title: 'Own', titleEdited: true }, '42', 'Mine')).toBe(
      'Own',
    );
    expect(generatedStoryTitle({ ...editor, title: ' ', titleEdited: true }, '42', 'Mine')).toBe(
      'Moon Diner · 42',
    );
  });

  it('filters the library by text and favorites', () => {
    const stories = [
      story({ id: 'a', title: 'Rocket', favorite: true }),
      story({ id: 'b', title: 'Pancake', digits: '99' }),
    ];
    expect(filterStories(stories, '  ROCK ', false, 'en').map((item) => item.id)).toEqual(['a']);
    expect(filterStories(stories, '99', false, 'en').map((item) => item.id)).toEqual(['b']);
    expect(filterStories(stories, '', true, 'en').map((item) => item.id)).toEqual(['a']);
  });
});
