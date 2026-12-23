import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ImagesIcon, XIcon, type LucideIcon } from 'lucide-react';
import type { Item } from '@/content';
import { isPersistableMemoryScene } from '@/lib/memory/memoryScene';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import { type ProblemStudioMemory } from '../problemStudioMemory';
import { MemorySceneCardCreator } from '../MemorySceneCardCreator';
import { useStudioMemoryCue } from '../studioMemoryCueState';
import { useStudioMemoryScene } from '../studioMemorySceneState';
import type { AsideWidget } from './types';
import { PROBLEM_MEMORY_WIDGET_IDS } from './widgetIds';
import { IllustrationPhotoGallery } from '../IllustrationPhotoGallery';
import '../two-sum-steps.css';
import './ProblemMemoryWidgets.css';

export { PROBLEM_MEMORY_WIDGET_IDS } from './widgetIds';

const PERSONAL_CUE_MAX = 280;

type DockPanel = 'cue' | 'scene' | null;

function MemoryWidgetPreview({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="aside-widget-preview">
      <div className="aside-widget-preview__thumb" aria-hidden>
        <Icon className="aside-widget-preview__icon" />
      </div>
      <div className="aside-widget-preview__copy">
        <span className="aside-widget-preview__title">{title}</span>
        <span className="aside-widget-preview__desc">{description}</span>
      </div>
    </div>
  );
}

function MemoryWidgetLoadingBody({ label }: { label: string }) {
  return (
    <div
      className="two-sum-memory-widget problem-memory-widget-loading"
      aria-label={`Loading ${label}`}
      aria-busy="true"
    >
      <span />
      <span />
      <span />
    </div>
  );
}

function MemorySceneBody({
  memory,
  item,
  illustrationInput,
}: {
  memory: ProblemStudioMemory;
  item: Item;
  illustrationInput: unknown;
}) {
  return (
    <div className="two-sum-memory-widget two-sum-memory-scene" data-memory-scene-gallery="">
      <div className="two-sum-memory-scene__stage">
        <div className="two-sum-memory-scene__photo-gallery">
          <IllustrationPhotoGallery item={item} input={illustrationInput} memory={memory} />
        </div>
      </div>
    </div>
  );
}

/** Personal cue / scene floating on the brief page edge (not an aside widget). */
export function PersonalMemoryCueDock({
  problemId,
  memory,
  problemTitle,
}: {
  problemId: string;
  /** Hub memory when available; dock still works with empty anchor/title when load fails. */
  memory?: ProblemStudioMemory;
  problemTitle?: string;
}) {
  const [persistedCue, setPersistedCue] = useStudioMemoryCue(problemId);
  const [persistedScene] = useStudioMemoryScene(problemId);
  // Cues share the scene's store: kept in this browser for guests and Free
  // accounts, and in the account with Pro.
  const { canSave } = usePersonalizationAccess();
  const [cueDraft, setCueDraft] = useState(persistedCue);
  const [panel, setPanel] = useState<DockPanel>(null);
  const [justSaved, setJustSaved] = useState(false);
  const cueFieldId = useId();
  const cuePanelId = useId();
  const scenePanelId = useId();
  const cueInputRef = useRef<HTMLTextAreaElement>(null);
  const saveFlashRef = useRef<number | null>(null);
  const sceneTitle = memory?.sceneTitle || problemTitle || problemId;
  const memoryAnchor = memory?.anchor ?? '';

  useEffect(() => {
    setCueDraft(persistedCue);
  }, [persistedCue]);

  useEffect(() => {
    return () => {
      if (saveFlashRef.current != null) window.clearTimeout(saveFlashRef.current);
    };
  }, []);

  const flashSaved = () => {
    setJustSaved(true);
    if (saveFlashRef.current != null) window.clearTimeout(saveFlashRef.current);
    saveFlashRef.current = window.setTimeout(() => setJustSaved(false), 1800);
  };

  const closePanel = () => {
    setCueDraft(persistedCue);
    setJustSaved(false);
    setPanel(null);
  };

  const trimmedCue = cueDraft.trim();
  const hasCue = Boolean(persistedCue);
  const cueDirty = trimmedCue !== persistedCue && (trimmedCue.length > 0 || hasCue);
  const hasScene = isPersistableMemoryScene(persistedScene);

  const commitCue = (nextRaw: string) => {
    const next = nextRaw.trim().slice(0, PERSONAL_CUE_MAX);
    if (!next && !hasCue) return;
    // Clearing a cue removes the learner's own data and stays open; adding or
    // revising one waits only on an unsettled identity or a read-only view.
    if (next && !canSave) return;
    setPersistedCue(next);
    setCueDraft(next);
    flashSaved();
  };

  const saveCue = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    commitCue(cueDraft);
  };

  const onCueKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      if (cueDirty) commitCue(cueDraft);
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      closePanel();
    }
  };

  if (panel === null) {
    return (
      <div
        className="two-sum-memory-widget two-sum-personal-cue two-sum-personal-cue--folded"
        aria-label={`Personal ${problemId} memory tools`}
        data-fold="closed"
        data-has-cue={hasCue ? 'true' : undefined}
        data-has-scene={hasScene ? 'true' : undefined}
      >
        <div className="two-sum-personal-cue__fold-tabs" role="group" aria-label="Memory tools">
          <button
            tabIndex={0}
            type="button"
            className="two-sum-personal-cue__fold-tab"
            aria-expanded="false"
            aria-controls={cuePanelId}
            aria-label={hasCue ? 'Open my memory cue' : 'Open and add memory cue'}
            onClick={() => setPanel('cue')}
          >
            <span className="two-sum-personal-cue__fold-tab-mark" aria-hidden />
            <span className="two-sum-personal-cue__fold-tab-label" aria-hidden>
              Cue
            </span>
          </button>
          <button
            tabIndex={0}
            type="button"
            className="two-sum-personal-cue__fold-tab two-sum-personal-cue__fold-tab--scene"
            aria-expanded="false"
            aria-controls={scenePanelId}
            aria-label={hasScene ? 'Open my memory scene' : 'Create memory scene'}
            onClick={() => setPanel('scene')}
          >
            <span className="two-sum-personal-cue__fold-tab-label" aria-hidden>
              {hasScene ? 'Scene' : 'Create scene'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  if (panel === 'scene') {
    return (
      <MemorySceneCardCreator
        problemId={problemId}
        problemTitle={sceneTitle}
        memoryAnchor={memoryAnchor}
        compact
        panelId={scenePanelId}
        onClose={closePanel}
        onSaved={flashSaved}
      />
    );
  }

  return (
    <form
      id={cuePanelId}
      className="two-sum-memory-widget two-sum-personal-cue two-sum-personal-cue--open"
      aria-label={`Personal ${problemId} memory cue`}
      data-fold="open"
      data-panel="cue"
      data-saved={justSaved ? 'true' : undefined}
      onSubmit={saveCue}
    >
      <header className="two-sum-personal-cue__header">
        <h3 className="two-sum-personal-cue__title">My cue</h3>
        <button
          tabIndex={0}
          type="button"
          className="two-sum-personal-cue__close"
          aria-label="Close memory cue"
          aria-expanded="true"
          aria-controls={cuePanelId}
          onClick={closePanel}
        >
          <XIcon className="two-sum-personal-cue__close-icon" aria-hidden strokeWidth={2.4} />
        </button>
      </header>

      <div className="two-sum-personal-cue__row">
        <label className="two-sum-personal-cue__field" htmlFor={cueFieldId}>
          <span className="sr-only">What will make this pattern come back under pressure?</span>
          <textarea
            ref={cueInputRef}
            id={cueFieldId}
            className="two-sum-personal-cue__input"
            value={cueDraft}
            maxLength={PERSONAL_CUE_MAX}
            rows={1}
            placeholder={memoryAnchor || 'What will make this pattern stick?'}
            spellCheck
            onChange={(event) => {
              setCueDraft(event.target.value.slice(0, PERSONAL_CUE_MAX));
              setJustSaved(false);
            }}
            onKeyDown={onCueKeyDown}
          />
        </label>
        <button
          tabIndex={0}
          type="submit"
          className="two-sum-personal-cue__save"
          disabled={!cueDirty || (!canSave && trimmedCue.length > 0)}
          data-state={justSaved ? 'saved' : cueDirty ? 'ready' : 'idle'}
        >
          {justSaved ? 'Saved' : 'Save'}
        </button>
      </div>
      {hasCue ? <SaveToAccountHint source="memory-cue" what="memory cues" /> : null}
      <span className="sr-only" aria-live="polite">
        {justSaved ? 'Personal cue saved on this device.' : ''}
      </span>
    </form>
  );
}

export function buildProblemMemoryWidgets(
  item: Item,
  resolvedMemory?: ProblemStudioMemory,
  loading = false,
  illustrationInput: unknown = undefined,
): AsideWidget[] {
  const memory = resolvedMemory;
  if (!memory) {
    if (!loading) return [];
    return [
      {
        id: PROBLEM_MEMORY_WIDGET_IDS[0],
        title: 'Scene Book',
        icon: ImagesIcon,
        order: -40,
        description: `Loading ${item.title}'s illustration gallery.`,
        body: <MemoryWidgetLoadingBody label="Scene Book" />,
        Preview: () => (
          <MemoryWidgetPreview
            icon={ImagesIcon}
            title="Scene Book"
            description={`Loading ${item.title}'s illustration gallery.`}
          />
        ),
      },
    ];
  }
  return [
    {
      id: PROBLEM_MEMORY_WIDGET_IDS[0],
      title: 'Scene Book',
      icon: ImagesIcon,
      order: -40,
      description: 'Front scene followed by Scene Book illustrations.',
      body: <MemorySceneBody memory={memory} item={item} illustrationInput={illustrationInput} />,
      Preview: () => (
        <MemoryWidgetPreview
          icon={ImagesIcon}
          title="Scene Book"
          description="Front scene followed by Scene Book illustrations."
        />
      ),
    },
  ];
}
