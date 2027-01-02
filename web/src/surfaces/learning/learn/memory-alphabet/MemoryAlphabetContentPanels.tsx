import { Suspense, lazy, useEffect, useState } from 'react';
import { LightbulbIcon, SparklesIcon, XIcon } from 'lucide-react';
import type { MemoryAlphabetMode } from '@/lib/navigation/memoryAlphabetRoute';
import type {
  MemoryAlphabetChoices,
  MemoryAlphabetLanguage,
} from '@/store/user-prefs/memoryAlphabetPrefs';
import type { MemoryAlphabetStory } from '@/store/user-prefs/memoryAlphabetStories';
import type { StudioText } from './memoryAlphabetContentModel';
import { InterviewMnemonicPresets } from './InterviewMnemonicPresets';
import { ALL_PEGS } from './pegs';
import { drillPictureCount, drillPool, memoryAlphabetRulesDestination } from './drillQuestions';

type Mode = MemoryAlphabetMode;

/**
 * Every panel besides Build loads the first time its tab is shown (or hovered).
 * A shown panel stays mounted so story drafts survive tab switches.
 */
const PANEL_MODULES = {
  stories: () => import('./StoryStudio'),
  spell: () => import('./PegSpeller'),
  drill: () => import('./PegDrill'),
  rules: () => import('./PegRules'),
} satisfies Partial<Record<Mode, () => Promise<unknown>>>;
const StoryStudio = lazy(() => import('./StoryStudio').then((m) => ({ default: m.StoryStudio })));
const PegSpeller = lazy(() => import('./PegSpeller').then((m) => ({ default: m.PegSpeller })));
const PegDrill = lazy(() => import('./PegDrill').then((m) => ({ default: m.PegDrill })));
const PegRules = lazy(() => import('./PegRules').then((m) => ({ default: m.PegRules })));

export function prefetchPanel(mode: Mode): void {
  if (mode in PANEL_MODULES)
    void PANEL_MODULES[mode as keyof typeof PANEL_MODULES]().catch(() => {});
}

interface MemoryAlphabetContentPanelsProps {
  t: StudioText;
  language: MemoryAlphabetLanguage;
  mode: Mode;
  shownModes: ReadonlySet<Mode>;
  choices: MemoryAlphabetChoices;
  isSignedIn: boolean;
  /** Editing is off or a load/save is in flight. */
  disabled: boolean;
  /** Bumped to remount the draft editors after the document is replaced. */
  editorRevision: number;
  onRequestSave: () => void;
  stories: readonly MemoryAlphabetStory[];
  onKeepStory: (story: MemoryAlphabetStory) => boolean;
  onRemoveStory: (id: string) => void;
  onApplyCast: (cast: MemoryAlphabetChoices, preserve: boolean) => void;
  onStorySavePreparationChange: (prepare: (() => boolean) | null) => void;
  onStoryDraftDirtyChange: (dirty: boolean) => void;
  onSelectSpelledPeg: (id: string, queue?: readonly string[]) => void;
  onStartBuilding: () => void;
  total: number;
  onGoToMode: (mode: Mode) => void;
}

/** The lazily loaded Stories, Spell, Drill tabs and the Rules slide-over drawer. */
export function MemoryAlphabetContentPanels({
  t,
  language,
  mode,
  shownModes,
  choices,
  isSignedIn,
  disabled,
  editorRevision,
  onRequestSave,
  stories,
  onKeepStory,
  onRemoveStory,
  onApplyCast,
  onStorySavePreparationChange,
  onStoryDraftDirtyChange,
  onSelectSpelledPeg,
  onStartBuilding,
  total,
  onGoToMode,
}: MemoryAlphabetContentPanelsProps) {
  const readyPictureCount = drillPictureCount(drillPool(ALL_PEGS, choices));
  const rulesOpen = mode === 'rules';
  const [spellerPreset, setSpellerPreset] = useState<
    { readonly value: string; readonly nonce: number } | undefined
  >(undefined);

  useEffect(() => {
    if (!rulesOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onGoToMode('build');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onGoToMode, rulesOpen]);

  return (
    <>
      <section
        role="tabpanel"
        id="alphabet-panel-stories"
        aria-labelledby="alphabet-tab-stories"
        hidden={mode !== 'stories'}
      >
        {shownModes.has('stories') ? (
          <Suspense fallback={null}>
            <StoryStudio
              key={editorRevision}
              active={mode === 'stories'}
              onSavePreparationChange={onStorySavePreparationChange}
              onDraftDirtyChange={onStoryDraftDirtyChange}
              choices={choices}
              stories={stories}
              onKeepStory={onKeepStory}
              onRemoveStory={onRemoveStory}
              onApplyCast={onApplyCast}
              isSignedIn={isSignedIn}
              disabled={disabled}
              onRequestSave={onRequestSave}
              language={language}
            />
          </Suspense>
        ) : null}
      </section>

      <section
        className="mas-tool-panel"
        role="tabpanel"
        id="alphabet-panel-spell"
        aria-labelledby="alphabet-tab-spell"
        hidden={mode !== 'spell'}
      >
        <div className="mas-tool-intro">
          <SparklesIcon aria-hidden />
          <h2>{t.tryTitle}</h2>
          <p>{t.tryDetail}</p>
        </div>
        {shownModes.has('spell') ? (
          <Suspense fallback={null}>
            <InterviewMnemonicPresets
              onSelectPreset={(value) =>
                setSpellerPreset((prev) => ({ value, nonce: (prev?.nonce ?? 0) + 1 }))
              }
            />
            <PegSpeller
              choices={choices}
              onSelect={onSelectSpelledPeg}
              active={mode === 'spell'}
              presetWord={spellerPreset}
            />
          </Suspense>
        ) : null}
      </section>

      <section
        className="mas-tool-panel"
        role="tabpanel"
        id="alphabet-panel-drill"
        aria-labelledby="alphabet-tab-drill"
        hidden={mode !== 'drill'}
      >
        <div className="mas-tool-intro">
          <LightbulbIcon aria-hidden />
          <h2>{t.practiceTitle}</h2>
          <p>{t.practiceDetail}</p>
        </div>
        {shownModes.has('drill') ? (
          <Suspense fallback={null}>
            <PegDrill choices={choices} active={mode === 'drill'} />
          </Suspense>
        ) : null}
      </section>

      {rulesOpen ? (
        <div
          className="fixed inset-0 z-[var(--z-modal,100)] flex justify-end bg-black/50 backdrop-blur-[2px]"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) onGoToMode('build');
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={t.rules}
            id="alphabet-panel-rules"
            className="flex h-full w-full max-w-2xl flex-col border-l border-edge bg-studio text-ink shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-edge bg-panel px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">{t.rules}</h2>
              <button
                tabIndex={0}
                type="button"
                aria-label="Close rules drawer"
                onClick={() => onGoToMode('build')}
                className="grid size-8 place-items-center rounded-md border border-edge bg-studio text-ink hover:bg-panel-2"
              >
                <XIcon size={16} aria-hidden="true" />
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="mas-steps mb-4">
                {[
                  [t.step1, t.step1Detail],
                  [t.step2, t.step2Detail],
                  [t.step3, t.step3Detail],
                ].map(([title, detail], index) => (
                  <div key={title}>
                    <span>{index + 1}</span>
                    <h3>{title}</h3>
                    <p>{detail}</p>
                  </div>
                ))}
              </div>
              <Suspense fallback={null}>
                <PegRules
                  chosenCount={total}
                  readyPictureCount={readyPictureCount}
                  onAction={() => {
                    const destination = memoryAlphabetRulesDestination(total, readyPictureCount);
                    if (destination === 'build') onStartBuilding();
                    else onGoToMode(destination);
                  }}
                />
              </Suspense>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
