import { BookOpenIcon, ShuffleIcon, SparklesIcon } from 'lucide-react';
import type { MemoryAlphabetChoices } from '@/store/user-prefs/memoryAlphabetPrefs';
import type { MemoryAlphabetStory } from '@/store/user-prefs/memoryAlphabetStories';
import { NUMBER_PEGS, pegOption } from './pegs';
import { PegPlate } from './PegPlate';
import { STORY_WORLDS } from './storyWorlds';
import type { StoryThemeId } from './storyStudioModel';
import type { StoryEditor, StoryStudioWords } from './storyStudioEditor';

interface StoryStudioControlsProps {
  words: StoryStudioWords;
  formId: string;
  editor: StoryEditor;
  digits: string | null;
  choices: MemoryAlphabetChoices;
  active: boolean;
  disabled: boolean;
  keepExisting: boolean;
  onKeepExistingChange: (keep: boolean) => void;
  onSelectWorld: (themeId: StoryThemeId) => void;
  onInputChange: (input: string) => void;
  onEdit: (update: (current: StoryEditor) => StoryEditor) => void;
  onGenerate: (remix: boolean) => void;
  onApplyCast: () => void;
}

/** World picker, number entry, generation settings and cast export for the draft. */
export function StoryStudioControls({
  words,
  formId,
  editor,
  digits,
  choices,
  active,
  disabled,
  keepExisting,
  onKeepExistingChange,
  onSelectWorld,
  onInputChange,
  onEdit,
  onGenerate,
  onApplyCast,
}: StoryStudioControlsProps) {
  return (
    <fieldset className="mas-stories__controls" disabled={disabled}>
      <legend className="sr-only">{words.world}</legend>
      <div className="mas-stories__worlds" role="group" aria-label={words.world}>
        {STORY_WORLDS.map((world) => (
          <button
            tabIndex={0}
            type="button"
            key={world.id}
            className="mas-stories__world"
            data-world={world.id}
            aria-pressed={editor.themeId === world.id}
            onClick={() => onSelectWorld(world.id)}
          >
            <span className="mas-stories__world-art" aria-hidden>
              {active
                ? NUMBER_PEGS.slice(0, 3).map((peg) => {
                    const option = pegOption(peg, world.choices[peg.id]);
                    return option ? <PegPlate key={peg.id} option={option} size="sm" /> : null;
                  })
                : null}
            </span>
            <strong>{world.name}</strong>
            <span>{world.tagline}</span>
          </button>
        ))}
        <button
          tabIndex={0}
          type="button"
          className="mas-stories__world"
          data-world="personal"
          aria-pressed={editor.themeId === 'personal'}
          onClick={() => onSelectWorld('personal')}
        >
          <span className="mas-stories__personal-icon">
            <BookOpenIcon size={27} aria-hidden />
          </span>
          <strong>{words.personal}</strong>
          <span>{words.personalHint}</span>
        </button>
      </div>
      <label htmlFor={`${formId}-digits`}>{words.numbers}</label>
      <input
        id={`${formId}-digits`}
        className="mas-stories__digits-input"
        inputMode="numeric"
        autoComplete="off"
        dir="ltr"
        value={editor.input}
        maxLength={128}
        aria-invalid={!digits}
        aria-describedby={`${formId}-digits-hint`}
        onChange={(event) => onInputChange(event.target.value)}
      />
      <p
        id={`${formId}-digits-hint`}
        className={!digits ? 'mas-stories__error' : 'mas-stories__hint'}
      >
        {digits ? words.numberHint : words.invalidDigits}
      </p>
      <div className="mas-stories__settings">
        <label>
          {words.chunk}
          <select
            value={editor.chunkSize}
            onChange={(event) =>
              onEdit((current) => ({
                ...current,
                chunkSize: Number(event.target.value) as MemoryAlphabetStory['chunkSize'],
              }))
            }
          >
            {([1, 2, 3, 4] as const).map((size) => (
              <option key={size} value={size}>
                {size} {words.chunkUnit}
              </option>
            ))}
          </select>
        </label>
        <label>
          {words.intensity}
          <select
            value={editor.intensity}
            onChange={(event) =>
              onEdit((current) => ({
                ...current,
                intensity: event.target.value as MemoryAlphabetStory['intensity'],
              }))
            }
          >
            {(['gentle', 'silly', 'wild'] as const).map((value) => (
              <option key={value} value={value}>
                {words[value]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mas-stories__actions">
        <button
          tabIndex={!digits ? -1 : 0}
          className="mas-stories__primary"
          type="button"
          disabled={!digits}
          onClick={() => onGenerate(false)}
        >
          <SparklesIcon size={16} aria-hidden />
          {words.generate}
        </button>
        <button
          tabIndex={!digits ? -1 : 0}
          type="button"
          disabled={!digits}
          title={words.remixHint}
          onClick={() => onGenerate(true)}
        >
          <ShuffleIcon size={16} aria-hidden />
          {words.remix}
        </button>
      </div>
      <div className="mas-stories__cast-tools">
        <strong>{words.cast}</strong>
        <p className="mas-stories__hint">{words.castHint}</p>
        {editor.themeId === 'personal' && NUMBER_PEGS.some((peg) => !choices[peg.id]) && (
          <p className="mas-stories__hint">{words.missingCast}</p>
        )}
        <label className="mas-stories__check">
          <input
            type="checkbox"
            checked={keepExisting}
            onChange={(event) => onKeepExistingChange(event.target.checked)}
          />
          {words.keepExisting}
        </label>
        <button tabIndex={0} type="button" onClick={onApplyCast}>
          {words.applyCast}
        </button>
      </div>
    </fieldset>
  );
}
