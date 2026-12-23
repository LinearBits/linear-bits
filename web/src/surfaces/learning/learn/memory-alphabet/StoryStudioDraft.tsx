import { useEffect, useRef } from 'react';
import { BookOpenIcon, CopyIcon, PlayIcon, PrinterIcon, SaveIcon, SquareIcon } from 'lucide-react';
import { STORY_LIMITS } from '@/store/user-prefs/memoryAlphabetStories';
import type { StoryEditor, StoryStudioWords } from './storyStudioEditor';

interface StoryStudioDraftProps {
  words: StoryStudioWords;
  formId: string;
  editor: StoryEditor;
  disabled: boolean;
  canKeep: boolean;
  pendingGeneration: boolean;
  isSignedIn: boolean;
  speechSupported: boolean;
  speaking: boolean;
  copyFallback: string;
  onEdit: (update: (current: StoryEditor) => StoryEditor) => void;
  onKeep: () => void;
  onSave: () => void;
  onCopy: () => void;
  onRead: () => void;
  onStopReading: () => void;
  onPrint: () => void;
}

/** Title and scene fields with the keep/save/copy/read/print actions. */
export function StoryStudioDraft({
  words,
  formId,
  editor,
  disabled,
  canKeep,
  pendingGeneration,
  isSignedIn,
  speechSupported,
  speaking,
  copyFallback,
  onEdit,
  onKeep,
  onSave,
  onCopy,
  onRead,
  onStopReading,
  onPrint,
}: StoryStudioDraftProps) {
  const copyRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (copyFallback) {
      copyRef.current?.focus();
      copyRef.current?.select();
    }
  }, [copyFallback]);

  return (
    <>
      <label className="mas-stories__field" htmlFor={`${formId}-title`}>
        {words.storyTitle}
        <input
          id={`${formId}-title`}
          disabled={disabled}
          dir="auto"
          value={editor.title}
          maxLength={STORY_LIMITS.maxTitleLength}
          onChange={(event) =>
            onEdit((current) => ({ ...current, title: event.target.value, titleEdited: true }))
          }
        />
      </label>
      <label className="mas-stories__field" htmlFor={`${formId}-scene`}>
        {words.scene}
        <textarea
          id={`${formId}-scene`}
          disabled={disabled}
          dir="auto"
          rows={7}
          value={editor.scene}
          maxLength={STORY_LIMITS.maxSceneLength}
          onChange={(event) => onEdit((current) => ({ ...current, scene: event.target.value }))}
        />
      </label>
      <p className="mas-stories__hint">
        {pendingGeneration ? words.needsGenerate : words.sceneHint}{' '}
        <span>
          {editor.scene.length}/{STORY_LIMITS.maxSceneLength}
        </span>
      </p>
      <div className="mas-stories__actions">
        <button
          tabIndex={disabled || !canKeep ? -1 : 0}
          className="mas-stories__primary"
          type="button"
          disabled={disabled || !canKeep}
          onClick={onKeep}
        >
          <BookOpenIcon size={16} aria-hidden />
          {words.keep}
        </button>
        <button tabIndex={disabled ? -1 : 0} type="button" disabled={disabled} onClick={onSave}>
          <SaveIcon size={16} aria-hidden />
          {isSignedIn ? words.saveAccount : words.signInSave}
        </button>
        <button
          tabIndex={disabled || !canKeep ? -1 : 0}
          type="button"
          disabled={disabled || !canKeep}
          onClick={onCopy}
        >
          <CopyIcon size={16} aria-hidden />
          {words.copy}
        </button>
        {speechSupported && (
          <button
            tabIndex={disabled || !canKeep ? -1 : 0}
            type="button"
            disabled={disabled || !canKeep}
            onClick={speaking ? onStopReading : onRead}
          >
            {speaking ? <SquareIcon size={16} aria-hidden /> : <PlayIcon size={16} aria-hidden />}
            {speaking ? words.stop : words.read}
          </button>
        )}
        <button
          tabIndex={disabled || !canKeep ? -1 : 0}
          type="button"
          disabled={disabled || !canKeep}
          onClick={onPrint}
        >
          <PrinterIcon size={16} aria-hidden />
          {words.print}
        </button>
      </div>
      {copyFallback && (
        <label className="mas-stories__field">
          {words.copyText}
          <textarea ref={copyRef} readOnly value={copyFallback} rows={4} />
        </label>
      )}
    </>
  );
}
