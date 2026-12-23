import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react';
import type { MemoryAlphabetStory } from '@/store/user-prefs/memoryAlphabetStories';
import { NUMBER_PEGS } from './pegs';
import { PegPlate } from './PegPlate';
import type { StoryFrame } from './storyStudioModel';
import type { StoryStudioWords } from './storyStudioEditor';

interface StoryStudioFramesProps {
  words: StoryStudioWords;
  frames: readonly StoryFrame[];
  index: number;
  chunkSize: MemoryAlphabetStory['chunkSize'];
  recall: boolean;
  active: boolean;
  disabled: boolean;
  onStep: (index: number) => void;
  onPictureChange: (pegId: string, optionId: string) => void;
}

/** Frame strip plus the focused frame, with its picture picker and step arrows. */
export function StoryStudioFrames({
  words,
  frames,
  index,
  chunkSize,
  recall,
  active,
  disabled,
  onStep,
  onPictureChange,
}: StoryStudioFramesProps) {
  const frame = frames[index];
  const framePeg = frame ? NUMBER_PEGS.find((peg) => peg.id === frame.pegId) : undefined;
  return (
    <>
      <div className="mas-stories__frames" role="group" aria-label={words.frames} dir="ltr">
        {frames.map((item) => (
          <button
            tabIndex={disabled ? -1 : 0}
            type="button"
            key={item.index}
            disabled={disabled}
            className="mas-stories__frame"
            aria-pressed={index === item.index}
            aria-label={`${words.frame} ${item.index + 1}: ${item.option.name}`}
            data-chunk-start={item.index > 0 && item.index % chunkSize === 0}
            onClick={() => onStep(item.index)}
          >
            {active ? <PegPlate option={item.option} size="sm" /> : null}
            <span>{recall ? `${words.step} ${item.index + 1}` : item.digit}</span>
          </button>
        ))}
      </div>
      {frame && (
        <div className="mas-stories__focus">
          <div className="mas-stories__focus-art">
            {active ? <PegPlate option={frame.option} size="sm" /> : null}
          </div>
          <div className="mas-stories__focus-copy">
            <span className="mas-stories__hint">
              {words.frame} {index + 1} {words.of} {frames.length}
            </span>
            <strong dir="auto">{frame.option.name}</strong>
            {!recall && framePeg && (
              <label className="mas-stories__picture-select">
                <span className="sr-only">
                  {words.choosePicture} {frame.digit}
                </span>
                <select
                  aria-label={`${words.choosePicture} ${frame.digit}`}
                  disabled={disabled}
                  value={frame.option.id}
                  onChange={(event) => onPictureChange(frame.pegId, event.target.value)}
                >
                  {frame.option.system === 'personal' && (
                    <option value={frame.option.id}>{frame.option.name}</option>
                  )}
                  {framePeg.options.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="mas-stories__step-actions">
            <button
              tabIndex={0}
              type="button"
              aria-label={words.previous}
              disabled={disabled || index <= 0}
              onClick={() => onStep(index - 1)}
            >
              <ArrowLeftIcon size={17} aria-hidden />
            </button>
            <button
              tabIndex={0}
              type="button"
              aria-label={words.next}
              disabled={disabled || index >= frames.length - 1}
              onClick={() => onStep(index + 1)}
            >
              <ArrowRightIcon size={17} aria-hidden />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
