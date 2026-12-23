import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PlayIcon, PlusIcon, SparklesIcon } from 'lucide-react';
import { writeClipboardText } from '@/platform/clipboard';
import type {
  MemoryAlphabetChoices,
  MemoryAlphabetLanguage,
} from '@/store/user-prefs/memoryAlphabetPrefs';
import {
  normalizeStoryDigits,
  type MemoryAlphabetStory,
} from '@/store/user-prefs/memoryAlphabetStories';
import {
  chunkStoryDigits,
  generateStoryScene,
  resolveStoryCast,
  storyConfigKey,
  storyCopyText,
  type StoryThemeId,
} from './storyStudioModel';
import {
  filterStories,
  generatedStoryTitle,
  initialStoryEditor,
  storyDraftState,
  storyEditorFromStory,
  storyEditorKey,
  storyEditorSnapshot,
  type StoryEditor,
  type StoryEditorRequest,
} from './storyStudioEditor';
import { useStoryPrint, useStorySpeech } from './storyStudioHooks';
import { StoryStudioControls } from './StoryStudioControls';
import { StoryStudioDraft } from './StoryStudioDraft';
import { StoryStudioFrames } from './StoryStudioFrames';
import { StoryStudioLibrary } from './StoryStudioLibrary';
import { StoryStudioPrintSheet } from './StoryStudioPrintSheet';
import { StoryStudioRecall } from './StoryStudioRecall';
import { STORY_STUDIO_TEXT } from './storyStudioText';
import './memory-alphabet-stories.css';

export interface StoryStudioProps {
  choices: MemoryAlphabetChoices;
  stories: readonly MemoryAlphabetStory[];
  onKeepStory: (story: MemoryAlphabetStory) => boolean;
  onRemoveStory: (id: string) => void;
  onApplyCast: (choices: MemoryAlphabetChoices, keepExisting: boolean) => void;
  isSignedIn: boolean;
  disabled: boolean;
  onRequestSave: () => void;
  language: MemoryAlphabetLanguage;
  active?: boolean;
  onSavePreparationChange?: (prepare: (() => boolean) | null) => void;
  onDraftDirtyChange?: (dirty: boolean) => void;
}

// Memoized: the alphabet studio keeps every tab mounted and re-renders on each
// search keystroke and picture-size tick, none of which reach this panel.
export const StoryStudio = memo(function StoryStudio({
  choices,
  stories,
  onKeepStory,
  onRemoveStory,
  onApplyCast,
  isSignedIn,
  disabled,
  onRequestSave,
  language,
  active = true,
  onSavePreparationChange,
  onDraftDirtyChange,
}: StoryStudioProps) {
  const words = STORY_STUDIO_TEXT[language];
  const direction = language === 'ar' ? 'rtl' : 'ltr';
  const formId = useId();
  const [editor, setEditor] = useState(() => initialStoryEditor(choices, language));
  const [cleanKey, setCleanKey] = useState(() => storyEditorKey(editor));
  const cleanKeyRef = useRef(cleanKey);
  const dirty = storyEditorKey(editor) !== cleanKey;
  const [pendingEditor, setPendingEditor] = useState<StoryEditorRequest | null>(null);
  const cancelDiscardRef = useRef<HTMLButtonElement>(null);
  /** The control that raised the discard prompt; answering it unmounts the prompt. */
  const discardReturnRef = useRef<HTMLElement | null>(null);
  const prepareRef = useRef<() => boolean>(() => true);
  const [keepExisting, setKeepExisting] = useState(true);
  const [notice, setNotice] = useState('');
  const [step, setStep] = useState(0);
  const [recall, setRecall] = useState(false);
  const [answer, setAnswer] = useState('');
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const [search, setSearch] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [copyFallback, setCopyFallback] = useState('');
  const copyEpoch = useRef(0);
  const [printStory, setPrintStory] = useState<MemoryAlphabetStory | null>(null);
  const { digits, frames, invalidCast, pendingGeneration, canKeep } = storyDraftState(editor);
  const index = Math.max(0, Math.min(step, frames.length - 1));
  // Keyed off the library, not the editor: typing a scene re-renders this panel
  // on every keystroke, and each saved scene can run to thousands of characters.
  const filteredStories = useMemo(
    () => filterStories(stories, search, favoritesOnly, language),
    [favoritesOnly, language, search, stories],
  );

  const { speechSupported, speaking, stopSpeech, speak } = useStorySpeech(active);
  useLayoutEffect(() => {
    copyEpoch.current += 1;
  }, [editor, active, recall]);
  useEffect(
    () => () => {
      copyEpoch.current += 1;
    },
    [],
  );
  useStoryPrint(printStory, formId, setPrintStory);

  function snapshot(): MemoryAlphabetStory | null {
    if (!canKeep || !digits) return null;
    return storyEditorSnapshot(editor, digits);
  }

  function markClean(next: StoryEditor) {
    cleanKeyRef.current = storyEditorKey(next);
    setCleanKey(cleanKeyRef.current);
  }

  useLayoutEffect(() => {
    prepareRef.current = () => {
      if (storyEditorKey(editor) === cleanKeyRef.current) return true;
      return keepStory();
    };
  });
  useLayoutEffect(() => {
    onSavePreparationChange?.(() => prepareRef.current());
    return () => onSavePreparationChange?.(null);
  }, [onSavePreparationChange]);
  useLayoutEffect(() => {
    onDraftDirtyChange?.(dirty);
  }, [dirty, onDraftDirtyChange]);
  useEffect(() => {
    if (pendingEditor) {
      cancelDiscardRef.current?.focus();
      return;
    }
    const back = discardReturnRef.current;
    discardReturnRef.current = null;
    if (back?.isConnected && document.activeElement === document.body) back.focus();
  }, [pendingEditor]);

  function editEditor(update: (current: StoryEditor) => StoryEditor) {
    stopSpeech();
    setEditor(update);
    setNotice('');
  }

  function generate(remix: boolean) {
    if (disabled || !digits) {
      setNotice(words.invalidDigits);
      return;
    }
    stopSpeech();
    const variation = remix ? editor.remix + 1 : editor.remix;
    const scene = generateStoryScene({
      digits,
      themeId: editor.themeId,
      cast: editor.cast,
      intensity: editor.intensity,
      remix: variation,
      language,
    });
    if (!scene) {
      setNotice(words.keepFailed);
      return;
    }
    setEditor((current) => ({
      ...current,
      input: digits,
      scene,
      remix: variation,
      title: generatedStoryTitle(current, digits, words.personal),
      generatedKey: storyConfigKey(digits, current.themeId, current.cast, current.intensity),
    }));
    setNotice('');
    setCopyFallback('');
    setRecall(false);
    setVerdict(null);
  }

  function selectWorld(themeId: StoryThemeId) {
    if (disabled) return;
    stopSpeech();
    setEditor((current) => ({ ...current, themeId, cast: resolveStoryCast(themeId, choices) }));
    setStep(0);
    setNotice('');
  }

  function keepStory() {
    if (disabled) return false;
    const story = snapshot();
    if (!story || !onKeepStory(story)) {
      setNotice(words.keepFailed);
      return false;
    }
    markClean(editor);
    setNotice(isSignedIn ? words.kept : words.guestKept);
    return true;
  }

  function saveStory() {
    if (keepStory()) onRequestSave();
  }

  function requestEditor(next: StoryEditorRequest) {
    if (disabled) return;
    if (dirty) {
      discardReturnRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setPendingEditor(next);
      return;
    }
    replaceEditor(next);
  }

  function replaceEditor(next: StoryEditorRequest) {
    if (disabled) return;
    if (next.kind === 'open') openStory(next.story);
    else {
      stopSpeech();
      const fresh = initialStoryEditor(choices, language);
      setEditor(fresh);
      markClean(fresh);
      setRecall(false);
      setNotice('');
      setStep(0);
      setCopyFallback('');
      setAnswer('');
      setVerdict(null);
    }
    setPendingEditor(null);
  }

  function openStory(story: MemoryAlphabetStory) {
    if (disabled) return;
    stopSpeech();
    const next = storyEditorFromStory(story);
    setEditor(next);
    markClean(next);
    setRecall(false);
    setAnswer('');
    setVerdict(null);
    setStep(0);
    setCopyFallback('');
    setNotice('');
  }

  async function copyStory() {
    const story = snapshot();
    if (!story || disabled) return;
    const text = storyCopyText(story);
    const epoch = ++copyEpoch.current;
    try {
      await writeClipboardText(text);
      if (epoch !== copyEpoch.current) return;
      setNotice(words.copied);
      setCopyFallback('');
    } catch {
      if (epoch !== copyEpoch.current) return;
      setCopyFallback(text);
      setNotice(words.copyFallback);
    }
  }

  function readStory() {
    if (!speechSupported || disabled || !active || !canKeep) return;
    speak(`${editor.title}. ${editor.scene}`, language);
  }

  function printCurrentStory() {
    const story = snapshot();
    if (story) setPrintStory(story);
  }

  function toggleFavorite(story: MemoryAlphabetStory) {
    if (!onKeepStory({ ...story, favorite: !story.favorite })) setNotice(words.keepFailed);
    else if (editor.id === story.id) {
      const next = { ...editor, favorite: !story.favorite };
      if (storyEditorKey(editor) === cleanKeyRef.current) markClean(next);
      setEditor(next);
    }
  }

  function removeStory(story: MemoryAlphabetStory) {
    if (disabled) return;
    onRemoveStory(story.id);
    if (editor.id === story.id) replaceEditor({ kind: 'new' });
    setRemoveId(null);
    setNotice(words.deleted);
  }

  return (
    <section className="mas-stories" lang={language} dir={direction} aria-label={words.title}>
      <header className="mas-stories__header">
        <div>
          <span className="mas-stories__eyebrow">
            <SparklesIcon size={15} aria-hidden /> {words.world}
          </span>
          <h2>{words.title}</h2>
          <p>{words.intro}</p>
        </div>
        <button
          tabIndex={disabled ? -1 : 0}
          type="button"
          disabled={disabled}
          onClick={() => requestEditor({ kind: 'new' })}
        >
          <PlusIcon size={16} aria-hidden />
          {words.newStory}
        </button>
      </header>
      {pendingEditor && (
        <div className="mas-stories__discard" role="alert">
          <p>{words.discardDraft}</p>
          <button
            tabIndex={disabled ? -1 : 0}
            type="button"
            disabled={disabled}
            onClick={() => replaceEditor(pendingEditor)}
          >
            {words.discard}
          </button>
          <button
            tabIndex={0}
            type="button"
            ref={cancelDiscardRef}
            onClick={() => setPendingEditor(null)}
          >
            {words.cancel}
          </button>
        </div>
      )}
      {disabled && (
        <p role="status" className="mas-stories__notice">
          {words.unavailable}
        </p>
      )}
      <div className={`mas-stories__layout${recall ? ' mas-stories__layout--recall' : ''}`}>
        {!recall && (
          <StoryStudioControls
            words={words}
            formId={formId}
            editor={editor}
            digits={digits}
            choices={choices}
            active={active}
            disabled={disabled}
            keepExisting={keepExisting}
            onKeepExistingChange={setKeepExisting}
            onSelectWorld={selectWorld}
            onInputChange={(input) => {
              editEditor((current) => ({ ...current, input }));
              setStep(0);
              setVerdict(null);
            }}
            onEdit={editEditor}
            onGenerate={generate}
            onApplyCast={() => {
              if (!disabled) {
                onApplyCast({ ...editor.cast }, keepExisting);
                setNotice(words.castApplied);
              }
            }}
          />
        )}
        <div className="mas-stories__workspace">
          <div className="mas-stories__sequence-header">
            <strong>{words.frames}</strong>
            {!recall ? (
              <button
                tabIndex={!canKeep || disabled ? -1 : 0}
                type="button"
                disabled={!canKeep || disabled}
                onClick={() => {
                  stopSpeech();
                  setRecall(true);
                  setAnswer('');
                  setVerdict(null);
                  setCopyFallback('');
                }}
              >
                <PlayIcon size={15} aria-hidden />
                {words.recall}
              </button>
            ) : (
              <button tabIndex={0} type="button" onClick={() => setRecall(false)}>
                {words.reveal}
              </button>
            )}
          </div>
          {!recall && digits && (
            <p className="mas-stories__number" dir="ltr">
              {chunkStoryDigits(digits, editor.chunkSize).map((chunk, chunkIndex) => (
                <span key={chunkIndex}>{chunk}</span>
              ))}
            </p>
          )}
          {invalidCast && (
            <p role="alert" className="mas-stories__error">
              {words.invalidCast}
            </p>
          )}
          {recall && <p className="mas-stories__hint">{words.recallHint}</p>}
          <StoryStudioFrames
            words={words}
            frames={frames}
            index={index}
            chunkSize={editor.chunkSize}
            recall={recall}
            active={active}
            disabled={disabled}
            onStep={setStep}
            onPictureChange={(pegId, optionId) =>
              editEditor((current) => ({
                ...current,
                cast: { ...current.cast, [pegId]: optionId },
              }))
            }
          />
          {recall ? (
            <StoryStudioRecall
              words={words}
              formId={formId}
              disabled={disabled}
              answer={answer}
              verdict={verdict}
              onAnswerChange={(value) => {
                setAnswer(value);
                setVerdict(null);
              }}
              onCheck={() => setVerdict(normalizeStoryDigits(answer) === digits)}
            />
          ) : (
            <StoryStudioDraft
              words={words}
              formId={formId}
              editor={editor}
              disabled={disabled}
              canKeep={canKeep}
              pendingGeneration={pendingGeneration}
              isSignedIn={isSignedIn}
              speechSupported={speechSupported}
              speaking={speaking}
              copyFallback={copyFallback}
              onEdit={editEditor}
              onKeep={keepStory}
              onSave={saveStory}
              onCopy={() => {
                void copyStory();
              }}
              onRead={readStory}
              onStopReading={stopSpeech}
              onPrint={printCurrentStory}
            />
          )}
        </div>
      </div>
      {notice && (
        <p className="mas-stories__notice" role="status">
          {notice}
        </p>
      )}
      {!recall && (
        <StoryStudioLibrary
          words={words}
          stories={stories}
          filteredStories={filteredStories}
          isSignedIn={isSignedIn}
          active={active}
          disabled={disabled}
          search={search}
          onSearchChange={setSearch}
          favoritesOnly={favoritesOnly}
          onFavoritesOnlyChange={setFavoritesOnly}
          removeId={removeId}
          onRemoveIdChange={setRemoveId}
          onToggleFavorite={toggleFavorite}
          onOpen={(story) => requestEditor({ kind: 'open', story })}
          onRemove={removeStory}
        />
      )}
      {printStory && (
        <StoryStudioPrintSheet story={printStory} language={language} direction={direction} />
      )}
    </section>
  );
});
