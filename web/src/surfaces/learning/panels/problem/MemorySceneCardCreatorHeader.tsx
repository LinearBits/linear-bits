import { Redo2Icon, SparklesIcon, Undo2Icon, XIcon } from 'lucide-react';

export function MemorySceneCardCreatorHeader({
  compact,
  hasScene,
  canUndo,
  canRedo,
  panelId,
  onUndo,
  onRedo,
  onClose,
}: {
  compact: boolean;
  hasScene: boolean;
  canUndo: boolean;
  canRedo: boolean;
  panelId: string | undefined;
  onUndo: () => void;
  onRedo: () => void;
  onClose: (() => void) | undefined;
}) {
  return (
    <header className="memory-scene-creator__intro">
      {compact ? (
        <div>
          <h3 className="two-sum-personal-cue__title">{hasScene ? 'My scene' : 'Create scene'}</h3>
        </div>
      ) : (
        <div>
          <span>
            <SparklesIcon aria-hidden /> Visual memory studio
          </span>
          <h2>Build a memory scene</h2>
          <p>Start from a template or arrange your own visual hook.</p>
        </div>
      )}
      <div className="memory-scene-creator__history" aria-label="Scene history">
        <button
          tabIndex={!canUndo ? -1 : 0}
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo"
        >
          <Undo2Icon aria-hidden />
        </button>
        <button
          tabIndex={!canRedo ? -1 : 0}
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo"
        >
          <Redo2Icon aria-hidden />
        </button>
        {compact && onClose ? (
          <button
            type="button"
            className="two-sum-personal-cue__close"
            aria-label="Close memory scene"
            aria-expanded="true"
            tabIndex={0}
            {...(panelId ? { 'aria-controls': panelId } : {})}
            onClick={onClose}
          >
            <XIcon className="two-sum-personal-cue__close-icon" aria-hidden strokeWidth={2.4} />
          </button>
        ) : null}
      </div>
    </header>
  );
}
