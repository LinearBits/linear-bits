import { StarIcon, Trash2Icon } from 'lucide-react';
import { STORY_LIMITS, type MemoryAlphabetStory } from '@/store/user-prefs/memoryAlphabetStories';
import { PegPlate } from './PegPlate';
import { chunkStoryDigits, storyFrames } from './storyStudioModel';
import type { StoryStudioWords } from './storyStudioEditor';

interface StoryStudioLibraryProps {
  words: StoryStudioWords;
  stories: readonly MemoryAlphabetStory[];
  filteredStories: readonly MemoryAlphabetStory[];
  isSignedIn: boolean;
  active: boolean;
  disabled: boolean;
  search: string;
  onSearchChange: (search: string) => void;
  favoritesOnly: boolean;
  onFavoritesOnlyChange: (favoritesOnly: boolean) => void;
  removeId: string | null;
  onRemoveIdChange: (id: string | null) => void;
  onToggleFavorite: (story: MemoryAlphabetStory) => void;
  onOpen: (story: MemoryAlphabetStory) => void;
  onRemove: (story: MemoryAlphabetStory) => void;
}

/** Saved-story library: search, favorites filter, and per-story open/star/remove. */
export function StoryStudioLibrary({
  words,
  stories,
  filteredStories,
  isSignedIn,
  active,
  disabled,
  search,
  onSearchChange,
  favoritesOnly,
  onFavoritesOnlyChange,
  removeId,
  onRemoveIdChange,
  onToggleFavorite,
  onOpen,
  onRemove,
}: StoryStudioLibraryProps) {
  return (
    <section className="mas-stories__library" aria-label={words.library}>
      <div className="mas-stories__library-heading">
        <div>
          <h3>
            {words.library}{' '}
            <span>
              {stories.length}/{STORY_LIMITS.maxStories}
            </span>
          </h3>
          <p>{isSignedIn ? words.libraryHint : words.guestLibrary}</p>
        </div>
        <label className="mas-stories__check">
          <input
            type="checkbox"
            checked={favoritesOnly}
            onChange={(event) => onFavoritesOnlyChange(event.target.checked)}
          />
          {words.favorites}
        </label>
      </div>
      <input
        type="search"
        aria-label={words.search}
        placeholder={words.search}
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
      />
      <div className="mas-stories__library-grid">
        {filteredStories.map((story) => (
          <article className="mas-stories__saved" key={story.id}>
            <div className="mas-stories__saved-top">
              <h4 dir="auto">{story.title}</h4>
              <button
                tabIndex={disabled ? -1 : 0}
                type="button"
                disabled={disabled}
                aria-pressed={story.favorite}
                aria-label={story.favorite ? words.unfavorite : words.favorite}
                onClick={() => onToggleFavorite(story)}
              >
                <StarIcon size={17} aria-hidden fill={story.favorite ? 'currentColor' : 'none'} />
              </button>
            </div>
            <p className="mas-stories__saved-digits" dir="ltr">
              {chunkStoryDigits(story.digits, story.chunkSize).join(' ')}
            </p>
            <div className="mas-stories__saved-art" aria-hidden>
              {active
                ? storyFrames(story.digits, story.cast, story.chunkSize)
                    .slice(0, 5)
                    .map((item) => <PegPlate key={item.index} option={item.option} size="sm" />)
                : null}
            </div>
            <p className="mas-stories__saved-scene" dir="auto">
              {story.scene}
            </p>
            {removeId === story.id ? (
              <div className="mas-stories__confirm" role="group" aria-label={words.confirmRemove}>
                <p>{words.confirmRemove}</p>
                <button
                  tabIndex={disabled ? -1 : 0}
                  type="button"
                  disabled={disabled}
                  onClick={() => onRemove(story)}
                >
                  {words.remove}
                </button>
                <button tabIndex={0} type="button" onClick={() => onRemoveIdChange(null)}>
                  {words.cancel}
                </button>
              </div>
            ) : (
              <div className="mas-stories__actions">
                <button
                  tabIndex={disabled ? -1 : 0}
                  type="button"
                  disabled={disabled}
                  onClick={() => onOpen(story)}
                >
                  {words.open}
                </button>
                <button
                  tabIndex={disabled ? -1 : 0}
                  type="button"
                  disabled={disabled}
                  aria-label={words.remove}
                  onClick={() => onRemoveIdChange(story.id)}
                >
                  <Trash2Icon size={16} aria-hidden />
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
      {!filteredStories.length && (
        <p className="mas-stories__empty">
          {stories.length ? words.noMatches : words.emptyLibrary}
        </p>
      )}
    </section>
  );
}
