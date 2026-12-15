import { Redo2, Sparkles, Undo2, X } from 'lucide-react';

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
            <Sparkles aria-hidden /> Visual memory studio
          </span>
          <h2>Build a memory scene</h2>
          <p>Start from a template or arrange your own visual hook.</p>
        </div>
      )}
      <div className="memory-scene-creator__history" aria-label="Scene history">
        <button type="button" onClick={onUndo} disabled={!canUndo} aria-label="Undo">
          <Undo2 aria-hidden />
        </button>
        <button type="button" onClick={onRedo} disabled={!canRedo} aria-label="Redo">
          <Redo2 aria-hidden />
        </button>
        {compact && onClose ? (
          <button
            type="button"
            className="two-sum-personal-cue__close"
            aria-label="Close memory scene"
            aria-expanded="true"
            {...(panelId ? { 'aria-controls': panelId } : {})}
            onClick={onClose}
          >
            <X className="two-sum-personal-cue__close-icon" aria-hidden strokeWidth={2.4} />
          </button>
        ) : null}
      </div>
    </header>
  );
}
