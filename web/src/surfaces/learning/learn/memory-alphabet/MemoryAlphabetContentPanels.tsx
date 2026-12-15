import { Suspense, lazy } from 'react';
import { Lightbulb, Sparkles } from 'lucide-react';
import type { MemoryAlphabetMode } from '@/lib/navigation/memoryAlphabetRoute';
import type {
  MemoryAlphabetChoices,
  MemoryAlphabetLanguage,
} from '@/store/user-prefs/memoryAlphabetPrefs';
import type { MemoryAlphabetRoom } from '@/store/user-prefs/memoryAlphabetRoom';
import type { MemoryAlphabetStory } from '@/store/user-prefs/memoryAlphabetStories';
import type { StudioText } from './memoryAlphabetContentModel';
import { ALL_PEGS } from './pegs';
import { drillPictureCount, drillPool, memoryAlphabetRulesDestination } from './drillQuestions';
import { MEMORY_HOUSE_TEXT } from './memoryHouseText';

type Mode = MemoryAlphabetMode;

/**
 * Every panel but Build loads the first time its tab is shown (or hovered), so
 * the default tab does not parse the story, room, house, drill and speller
 * modules. A shown panel stays mounted: the story and room drafts live in it.
 */
const PANEL_MODULES = {
  room: () => Promise.all([import('./MemoryHouseStudio'), import('./SpatialRoomStudio')]),
  stories: () => import('./StoryStudio'),
  spell: () => import('./PegSpeller'),
  drill: () => import('./PegDrill'),
  rules: () => import('./PegRules'),
} satisfies Partial<Record<Mode, () => Promise<unknown>>>;
const MemoryHouseStudio = lazy(() =>
  import('./MemoryHouseStudio').then((m) => ({ default: m.MemoryHouseStudio })),
);
const SpatialRoomStudio = lazy(() =>
  import('./SpatialRoomStudio').then((m) => ({ default: m.SpatialRoomStudio })),
);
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
  selectedId: string;
  onChooseHousePeg: (pegId: string, anchor: HTMLButtonElement) => void;
  customRoomOpen: boolean;
  onCustomRoomOpenChange: (open: boolean) => void;
  room: MemoryAlphabetRoom;
  onReplaceRoom: (room: MemoryAlphabetRoom) => boolean;
  onRoomSavePreparationChange: (prepare: (() => boolean) | null) => void;
  onRoomDraftDirtyChange: (dirty: boolean) => void;
  stories: readonly MemoryAlphabetStory[];
  onKeepStory: (story: MemoryAlphabetStory) => boolean;
  onRemoveStory: (id: string) => void;
  onApplyCast: (cast: MemoryAlphabetChoices, preserve: boolean) => void;
  onStorySavePreparationChange: (prepare: (() => boolean) | null) => void;
  onStoryDraftDirtyChange: (dirty: boolean) => void;
  onSelectSpelledPeg: (id: string, queue?: readonly string[]) => void;
  total: number;
  onGoToMode: (mode: Mode) => void;
}

/** The lazily loaded Room, Stories, Spell, Practice and Rules tab panels. */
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
  selectedId,
  onChooseHousePeg,
  customRoomOpen,
  onCustomRoomOpenChange,
  room,
  onReplaceRoom,
  onRoomSavePreparationChange,
  onRoomDraftDirtyChange,
  stories,
  onKeepStory,
  onRemoveStory,
  onApplyCast,
  onStorySavePreparationChange,
  onStoryDraftDirtyChange,
  onSelectSpelledPeg,
  total,
  onGoToMode,
}: MemoryAlphabetContentPanelsProps) {
  const readyPictureCount = drillPictureCount(drillPool(ALL_PEGS, choices));
  return (
    <>
      <section
        role="tabpanel"
        id="alphabet-panel-room"
        aria-labelledby="alphabet-tab-room"
        hidden={mode !== 'room'}
      >
        {shownModes.has('room') ? (
          <Suspense fallback={null}>
            <MemoryHouseStudio
              requestedPegId={selectedId}
              choices={choices}
              language={language}
              active={mode === 'room'}
              disabled={disabled}
              onChoose={onChooseHousePeg}
            />
            <details
              className="memory-house-custom"
              open={customRoomOpen}
              onToggle={(event) => onCustomRoomOpenChange(event.currentTarget.open)}
            >
              <summary>{MEMORY_HOUSE_TEXT[language].custom}</summary>
              <p>{MEMORY_HOUSE_TEXT[language].customHint}</p>
              <SpatialRoomStudio
                key={editorRevision}
                active={mode === 'room' && customRoomOpen}
                room={room}
                choices={choices}
                onReplaceRoom={onReplaceRoom}
                onRequestSave={onRequestSave}
                isSignedIn={isSignedIn}
                disabled={disabled}
                language={language}
                onSavePreparationChange={onRoomSavePreparationChange}
                onDraftDirtyChange={onRoomDraftDirtyChange}
              />
            </details>
          </Suspense>
        ) : null}
      </section>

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
          <Sparkles aria-hidden />
          <h2>{t.tryTitle}</h2>
          <p>{t.tryDetail}</p>
        </div>
        {shownModes.has('spell') ? (
          <Suspense fallback={null}>
            <PegSpeller choices={choices} onSelect={onSelectSpelledPeg} active={mode === 'spell'} />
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
          <Lightbulb aria-hidden />
          <h2>{t.practiceTitle}</h2>
          <p>{t.practiceDetail}</p>
        </div>
        {shownModes.has('drill') ? (
          <Suspense fallback={null}>
            <PegDrill choices={choices} active={mode === 'drill'} />
          </Suspense>
        ) : null}
      </section>
      <section
        className="mas-tool-panel"
        role="tabpanel"
        id="alphabet-panel-rules"
        aria-labelledby="alphabet-tab-rules"
        hidden={mode !== 'rules'}
      >
        <div className="mas-steps">
          {[
            [t.step1, t.step1Detail],
            [t.step2, t.step2Detail],
            [t.step3, t.step3Detail],
          ].map(([title, detail], index) => (
            <div key={title}>
              <span>{index + 1}</span>
              <h2>{title}</h2>
              <p>{detail}</p>
            </div>
          ))}
        </div>
        {shownModes.has('rules') ? (
          <Suspense fallback={null}>
            <PegRules
              chosenCount={total}
              readyPictureCount={readyPictureCount}
              onAction={() => onGoToMode(memoryAlphabetRulesDestination(total, readyPictureCount))}
            />
          </Suspense>
        ) : null}
      </section>
    </>
  );
}
