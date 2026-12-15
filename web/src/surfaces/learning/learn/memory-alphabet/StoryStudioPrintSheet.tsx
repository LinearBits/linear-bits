import { createPortal } from 'react-dom';
import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import type { MemoryAlphabetStory } from '@/store/user-prefs/memoryAlphabetStories';
import { PegPlate } from './PegPlate';
import { chunkStoryDigits, storyFrames } from './storyStudioModel';

interface StoryStudioPrintSheetProps {
  story: MemoryAlphabetStory;
  language: MemoryAlphabetLanguage;
  direction: 'rtl' | 'ltr';
}

/** Print-only copy of a story, portaled to the body so print CSS can isolate it. */
export function StoryStudioPrintSheet({ story, language, direction }: StoryStudioPrintSheetProps) {
  return createPortal(
    <article className="mas-story-print" lang={language} dir={direction}>
      <h1>{story.title}</h1>
      <p className="mas-story-print__digits" dir="ltr">
        {chunkStoryDigits(story.digits, story.chunkSize).join(' ')}
      </p>
      <div className="mas-story-print__frames" dir="ltr">
        {storyFrames(story.digits, story.cast, story.chunkSize).map((item) => (
          <figure key={item.index}>
            <PegPlate option={item.option} size="sm" />
            <figcaption>
              {item.digit} · {item.option.name}
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mas-story-print__scene" dir="auto">
        {story.scene}
      </p>
    </article>,
    document.body,
  );
}
