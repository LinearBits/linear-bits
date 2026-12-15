/** @vitest-environment happy-dom */
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MemoryAlphabetStory } from '@/store/user-prefs/memoryAlphabetStories';
import { StoryStudio, type StoryStudioProps } from './StoryStudio';
import { STORY_STUDIO_TEXT } from './storyStudioText';
import { resolveStoryCast } from './storyStudioModel';

vi.mock('./PegPlate', () => ({
  PegPlate: ({ option }: { option: { name: string } }) => (
    <span className="peg-plate" aria-hidden>
      {option.name}
    </span>
  ),
}));
const flags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: (key: string) => !flags.off.has(key),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  flags.off.clear();
});
const text = STORY_STUDIO_TEXT.en;
function fixture(): MemoryAlphabetStory {
  return {
    id: 'saved-1',
    title: 'My saved scene',
    digits: '01',
    themeId: 'moon-diner',
    scene: 'A saved scene.',
    chunkSize: 1,
    intensity: 'silly',
    cast: resolveStoryCast('moon-diner', {}),
    favorite: false,
  };
}
function setup(overrides: Partial<StoryStudioProps> = {}) {
  const keep = vi.fn((_story: MemoryAlphabetStory) => true);
  const save = vi.fn();
  const remove = vi.fn();
  const apply = vi.fn();
  const prepare = vi.fn((_prepare: (() => boolean) | null) => {});
  const dirty = vi.fn();
  const props: StoryStudioProps = {
    choices: {},
    stories: [],
    onKeepStory: keep,
    onRemoveStory: remove,
    onApplyCast: apply,
    isSignedIn: true,
    disabled: false,
    onRequestSave: save,
    language: 'en',
    onSavePreparationChange: prepare,
    onDraftDirtyChange: dirty,
    ...overrides,
  };
  const view = render(<StoryStudio {...props} />);
  return { ...view, props, keep, save, remove, apply, prepare, dirty };
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const change = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });

describe('StoryStudio', () => {
  it('releases hidden artwork while preserving the story draft', () => {
    const view = setup({ stories: [fixture()] });
    change(text.storyTitle, 'Unfinished draft');
    expect(view.container.querySelectorAll('.peg-plate').length).toBeGreaterThan(0);
    view.rerender(<StoryStudio {...view.props} active={false} />);
    expect(view.container.querySelectorAll('.peg-plate')).toHaveLength(0);
    expect((screen.getByLabelText(text.storyTitle) as HTMLInputElement).value).toBe(
      'Unfinished draft',
    );
    view.rerender(<StoryStudio {...view.props} active />);
    expect(view.container.querySelectorAll('.peg-plate').length).toBeGreaterThan(0);
    expect((screen.getByLabelText(text.storyTitle) as HTMLInputElement).value).toBe(
      'Unfinished draft',
    );
  });

  it('stages the current story before signed-in Save and guest sign-in handoff', () => {
    const view = setup();
    click(text.saveAccount);
    expect(view.keep).toHaveBeenCalledOnce();
    expect(view.keep.mock.calls[0]?.[0]).toMatchObject({ digits: '007314' });
    expect(view.keep.mock.invocationCallOrder[0]).toBeLessThan(
      view.save.mock.invocationCallOrder[0]!,
    );
    view.unmount();
    const guest = setup({ isSignedIn: false });
    change(text.storyTitle, 'Guest draft');
    click(text.signInSave);
    expect(guest.keep).toHaveBeenCalledWith(expect.objectContaining({ title: 'Guest draft' }));
    expect(guest.save).toHaveBeenCalledOnce();
  });
  it('prepares only dirty drafts for header Save, rejects invalid drafts, and never saves a failed Keep', () => {
    const view = setup();
    const prepare = view.prepare.mock.calls.at(-1)![0] as () => boolean;
    expect(prepare()).toBe(true);
    expect(view.keep).not.toHaveBeenCalled();
    change(text.storyTitle, 'Latest typed title');
    act(() => expect(prepare()).toBe(true));
    expect(view.keep).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Latest typed title' }),
    );
    expect(view.dirty).toHaveBeenLastCalledWith(false);
    change(text.numbers, '12x');
    act(() => expect(prepare()).toBe(false));
    expect(view.keep).toHaveBeenCalledOnce();
    click(text.saveAccount);
    expect(view.save).not.toHaveBeenCalled();
    view.rerender(<StoryStudio {...view.props} onKeepStory={() => false} />);
    change(text.numbers, '12');
    click(text.generate);
    click(text.saveAccount);
    expect(view.save).not.toHaveBeenCalled();
  });
  it('guards dirty New and Open and preserves manually named stories while updating automatic titles', () => {
    setup({ stories: [fixture()] });
    change(text.numbers, '0002');
    click(text.generate);
    expect((screen.getByLabelText(text.storyTitle) as HTMLInputElement).value).toBe(
      'Moon Diner · 0002',
    );
    change(text.storyTitle, 'Keep this name');
    change(text.numbers, '005');
    click(text.generate);
    expect((screen.getByLabelText(text.storyTitle) as HTMLInputElement).value).toBe(
      'Keep this name',
    );
    click(text.newStory);
    expect(screen.getByRole('alert').textContent).toContain(text.discardDraft);
    click(text.cancel);
    expect((screen.getByLabelText(text.storyTitle) as HTMLInputElement).value).toBe(
      'Keep this name',
    );
    click(text.open);
    click(text.discard);
    expect((screen.getByLabelText(text.storyTitle) as HTMLInputElement).value).toBe(
      'My saved scene',
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('returns focus to the control that raised the discard prompt once it is answered', () => {
    setup();
    change(text.numbers, '0002');
    click(text.generate);
    const newStory = screen.getByRole('button', { name: text.newStory });
    newStory.focus();
    fireEvent.click(newStory);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: text.cancel }));
    click(text.cancel);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(newStory);
  });
  it('requires regeneration for changed digits and changes all repeated-digit pictures together', () => {
    const view = setup();
    change(text.numbers, '000');
    expect((screen.getByRole('button', { name: text.keep }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    change(`${text.choosePicture} 0`, 'n0-undersea-heist');
    click(text.generate);
    click(text.keep);
    expect(view.keep).toHaveBeenCalledWith(
      expect.objectContaining({
        digits: '000',
        cast: expect.objectContaining({ n0: 'n0-undersea-heist' }),
      }),
    );
    const frames = screen.getByRole('group', { name: text.frames });
    expect(within(frames).getAllByRole('button')).toHaveLength(3);
    expect(
      new Set(
        within(frames)
          .getAllByRole('button')
          .map((button) => button.getAttribute('aria-label')!.split(': ')[1]),
      ).size,
    ).toBe(1);
    click(text.applyCast);
    expect(view.apply).toHaveBeenCalledWith(
      expect.objectContaining({ n0: 'n0-undersea-heist' }),
      true,
    );
  });
  it('hides the number, story and library during recall and checks leading zeros exactly', () => {
    setup();
    click(text.recall);
    expect(screen.queryByLabelText(text.numbers)).toBeNull();
    expect(screen.queryByLabelText(text.storyTitle)).toBeNull();
    expect(screen.queryByRole('region', { name: text.library })).toBeNull();
    expect(screen.getByText('Step 1')).toBeTruthy();
    change(text.answer, '7314');
    click(text.check);
    expect(screen.getByRole('status').textContent).toContain(text.incorrect);
    change(text.answer, '٠٠٧٣١٤');
    click(text.check);
    expect(screen.getByRole('status').textContent).toContain(text.correct);
    click(text.reveal);
    expect((screen.getByLabelText(text.numbers) as HTMLInputElement).value).toBe('007314');
  });
  it('keeps an unedited open story clean when it is starred from the library', () => {
    const view = setup({ stories: [fixture()] });
    click(text.open);
    expect(view.dirty).toHaveBeenLastCalledWith(false);
    click(text.favorite);
    expect(view.keep).toHaveBeenCalledWith(expect.objectContaining({ favorite: true }));
    expect(view.dirty).toHaveBeenLastCalledWith(false);
    expect(view.dirty).not.toHaveBeenCalledWith(true);
  });
  it('keeps library search/favorites and confirmation deletion separate from account saving', () => {
    function Harness() {
      const [stories, setStories] = useState([fixture()]);
      return (
        <StoryStudio
          choices={{}}
          stories={stories}
          onKeepStory={(story) => {
            setStories([story]);
            return true;
          }}
          onRemoveStory={() => setStories([])}
          onApplyCast={vi.fn()}
          isSignedIn
          disabled={false}
          onRequestSave={vi.fn()}
          language="en"
        />
      );
    }
    render(<Harness />);
    click(text.open);
    change(text.scene, 'Unkept edited scene');
    click(text.favorite);
    fireEvent.click(screen.getByLabelText(text.favorites));
    expect(screen.getByRole('heading', { name: 'My saved scene' })).toBeTruthy();
    change(text.search, 'no match');
    expect(screen.getByText(text.noMatches)).toBeTruthy();
    change(text.search, '');
    click(text.remove);
    const confirmation = screen.getByRole('group', { name: text.confirmRemove });
    fireEvent.click(within(confirmation).getByRole('button', { name: text.remove }));
    expect(screen.getByText(text.emptyLibrary)).toBeTruthy();
    expect((screen.getByLabelText(text.storyTitle) as HTMLInputElement).value).toBe(
      'Moon Diner · 007314',
    );
  });
  it('offers selectable clipboard text and ignores late failures after switching editors', async () => {
    let reject!: (error: Error) => void;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn(
          () =>
            new Promise((_resolve, failed) => {
              reject = failed;
            }),
        ),
      },
    });
    setup();
    click(text.copy);
    click(text.newStory);
    await act(async () => reject(new Error('Denied')));
    expect(screen.queryByLabelText(text.copyText)).toBeNull();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    click(text.copy);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(text.copyText)));
    expect((screen.getByLabelText(text.copyText) as HTMLTextAreaElement).value).toEqual(
      expect.stringContaining('00 73 14'),
    );
  });
  it('stops owned speech on edits, inactive tabs and unmount', () => {
    const cancel = vi.fn();
    const speak = vi.fn();
    vi.stubGlobal('speechSynthesis', { cancel, speak });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        constructor(public text: string) {}
      },
    );
    const view = setup();
    click(text.read);
    expect(speak).toHaveBeenCalledOnce();
    change(text.scene, 'My edited story');
    expect(cancel).toHaveBeenCalledOnce();
    click(text.read);
    view.rerender(<StoryStudio {...view.props} active={false} />);
    expect(cancel).toHaveBeenCalledTimes(2);
    view.rerender(<StoryStudio {...view.props} active />);
    click(text.read);
    view.unmount();
    expect(cancel).toHaveBeenCalledTimes(3);
  });
  it('offers no Read button while the narration flag is off', () => {
    vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), speak: vi.fn() });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        constructor(public text: string) {}
      },
    );
    const view = setup();
    expect(screen.getByRole('button', { name: text.read })).toBeTruthy();
    view.unmount();

    flags.off.add('narration');
    setup();
    expect(screen.queryByRole('button', { name: text.read })).toBeNull();
  });
  it('prints for guests without saving and restores the isolated print surface', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const guest = setup({ isSignedIn: false });
    click(text.print);
    expect(guest.save).not.toHaveBeenCalled();
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
    fireEvent(window, new Event('afterprint'));
    guest.unmount();
    setup();
    click(text.print);
    await waitFor(() => expect(print).toHaveBeenCalledTimes(2));
    expect(document.body.dataset.memoryStoryPrint).toBeTruthy();
    expect(document.querySelectorAll('.mas-story-print figure')).toHaveLength(6);
    fireEvent(window, new Event('afterprint'));
    expect(document.body.dataset.memoryStoryPrint).toBeUndefined();
    expect(document.querySelector('.mas-story-print')).toBeNull();
  });
  it.each(['es', 'fr', 'ar'] as const)(
    'renders translated controls and direction for %s',
    (language) => {
      setup({ language });
      const words = STORY_STUDIO_TEXT[language];
      expect(screen.getByRole('region', { name: words.title }).getAttribute('dir')).toBe(
        language === 'ar' ? 'rtl' : 'ltr',
      );
      expect(screen.getByRole('button', { name: words.generate })).toBeTruthy();
      expect(screen.getByLabelText(words.numbers).getAttribute('dir')).toBe('ltr');
    },
  );
  it('fails closed for unavailable saved pictures and account guards', () => {
    const view = setup({
      stories: [{ ...fixture(), cast: { n0: 'n0-unknown', n1: 'n1-unknown' } }],
    });
    click(text.open);
    expect(screen.getByRole('alert').textContent).toContain(text.invalidCast);
    expect((screen.getByRole('button', { name: text.keep }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('button', { name: text.print }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    view.rerender(<StoryStudio {...view.props} disabled />);
    click(text.saveAccount);
    expect(view.save).not.toHaveBeenCalled();
  });
});
