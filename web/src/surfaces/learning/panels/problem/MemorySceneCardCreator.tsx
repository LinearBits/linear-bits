import { useCallback, useId, useSyncExternalStore } from 'react';
import { SaveIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { useAuthOptional } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import {
  isPersistableMemoryScene,
  MEMORY_SCENE_NOTE_MAX,
  MEMORY_SCENE_TITLE_MAX,
} from '@/lib/memory/memoryScene';
import { getSyncStatus, subscribeSyncStatus } from '@/store/persistence/sync';
import type {
  MemorySceneColorId,
  MemorySceneShape,
  MemorySceneShapeKind,
  MemorySceneTemplateId,
} from './studioMemorySceneState';
import { sceneSyncMessage, type MemorySceneTemplate } from './memorySceneCardCreatorModel';
import { useMemorySceneCardCreatorEditor } from './memorySceneCardCreatorEditor';
import { GUEST_DRAFT_SCOPE } from './memorySceneUnsavedDrafts';
import { MemorySceneCardCreatorHeader } from './MemorySceneCardCreatorHeader';
import { MemorySceneCardCreatorLibrary } from './MemorySceneCardCreatorLibrary';
import { MemorySceneCardCreatorSelection } from './MemorySceneCardCreatorSelection';
import { MemorySceneCardCreatorCanvas } from './MemorySceneCardCreatorCanvas';
import './MemorySceneCardCreator.css';

// The footer CSS sizes its button's direct svg; inside the lock glyph the icon
// is no longer direct, so it carries the same size inline.
const SAVE_ICON_SIZE = { width: '0.92rem', height: '0.92rem' } as const;
const COMPACT_SAVE_ICON_SIZE = { width: '0.78rem', height: '0.78rem' } as const;

function useSyncStatus() {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: (value: ReturnType<typeof getSyncStatus>) => void) =>
      subscribeSyncStatus(listener, runtime),
    [runtime],
  );
  const getSnapshot = useCallback(() => getSyncStatus(runtime), [runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function templateShape(
  id: string,
  kind: MemorySceneShapeKind,
  x: number,
  y: number,
  scale: number,
  color: MemorySceneColorId,
  rotation = 0,
  text?: string,
): MemorySceneShape {
  return {
    id,
    kind,
    x,
    y,
    scale,
    rotation,
    color,
    ...(text ? { text } : {}),
  };
}

export const MEMORY_SCENE_TEMPLATES: readonly MemorySceneTemplate[] = [
  {
    id: 'blank',
    title: 'Blank canvas',
    subtitle: 'Build your own visual hook',
    background: 'grid',
    cardTitle: '',
    note: '',
    shapes: [],
  },
  {
    id: 'hungry-dog',
    title: 'Dog + burger',
    subtitle: 'A vivid chase for the bigger bite',
    background: 'dots',
    cardTitle: 'The hungry clue hunter',
    note: 'The dog spots the decisive clue, chooses the right burger, and races toward the answer.',
    shapes: [
      templateShape('dog', 'dog', 220, 190, 1.85, 'amber'),
      templateShape('burger', 'burger', 430, 190, 1.35, 'rose'),
      templateShape('arrow', 'arrow', 332, 185, 1.25, 'mint'),
      templateShape('heart', 'heart', 330, 94, 0.78, 'rose'),
      templateShape('label', 'label', 330, 292, 1.1, 'ink', 0, 'BIGGER?'),
    ],
  },
  {
    id: 'rear-loader',
    title: 'Rear-loading crane',
    subtitle: 'Protect unread crates by filling back',
    background: 'grid',
    cardTitle: 'Fill the spare room from the back',
    note: 'The crane compares the two largest remaining crates and lowers the larger one into the last open shelf.',
    shapes: [
      templateShape('shelf', 'shelf', 500, 208, 1.85, 'blue'),
      templateShape('crane', 'crane', 320, 102, 1.65, 'amber'),
      templateShape('crate-a', 'crate', 178, 238, 1.05, 'violet'),
      templateShape('crate-b', 'crate', 260, 238, 0.88, 'mint'),
      templateShape('arrow', 'arrow', 390, 228, 1.2, 'rose'),
      templateShape('label', 'label', 488, 305, 0.95, 'ink', 0, 'BACK'),
    ],
  },
  {
    id: 'hero-signal',
    title: 'Hero + warning',
    subtitle: 'A vivid danger signal stops a bad move',
    background: 'night',
    cardTitle: 'The warning signal',
    note: 'The hero spots the danger signal, pauses, and chooses the safe move before acting.',
    shapes: [
      templateShape('hero', 'hero', 220, 206, 1.8, 'blue'),
      templateShape('warning', 'warning', 430, 155, 1.45, 'rose'),
      templateShape('star', 'star', 330, 82, 0.86, 'amber'),
      templateShape('arrow', 'arrow', 335, 210, 1.18, 'mint'),
      templateShape('label', 'label', 427, 286, 1, 'ink', 0, 'CHECK'),
    ],
  },
  {
    id: 'treasure-route',
    title: 'Treasure route',
    subtitle: 'Follow the key moves to the answer',
    background: 'dots',
    cardTitle: 'The route to the answer',
    note: 'Each arrow captures one deliberate move, and the star marks the final check.',
    shapes: [
      templateShape('crate', 'crate', 172, 220, 1.2, 'violet'),
      templateShape('arrow-a', 'arrow', 275, 205, 1.08, 'mint'),
      templateShape('arrow-b', 'arrow', 390, 165, 1.08, 'mint', -18),
      templateShape('star', 'star', 500, 118, 1.25, 'amber'),
      templateShape('bubble', 'bubble', 410, 275, 1.1, 'blue'),
      templateShape('label', 'label', 410, 275, 0.78, 'ink', 0, 'LAST SLOT'),
    ],
  },
];

export function MemorySceneCardCreator({
  problemId,
  problemTitle,
  memoryAnchor,
  starterTemplateId = 'blank',
  compact = false,
  panelId,
  onClose,
  onSaved,
}: {
  problemId: string;
  problemTitle: string;
  memoryAnchor: string;
  starterTemplateId?: Exclude<MemorySceneTemplateId, 'custom'>;
  /** Docked brief-column layout with tighter chrome. */
  compact?: boolean;
  panelId?: string;
  onClose?: () => void;
  onSaved?: () => void;
}) {
  const auth = useAuthOptional();
  // Scenes are kept in this browser for guests and Free accounts, and in the
  // account with Pro.
  const { canSave, savesToAccount } = usePersonalizationAccess();
  const signedIn = !!auth?.userId && !auth.isAnonymous;
  const syncsToAccount = signedIn && savesToAccount;
  const sync = useSyncStatus();
  const syncMessage = sceneSyncMessage(syncsToAccount, sync.health);
  const starter =
    MEMORY_SCENE_TEMPLATES.find(({ id }) => id === starterTemplateId) ?? MEMORY_SCENE_TEMPLATES[0]!;
  const editor = useMemorySceneCardCreatorEditor(
    problemId,
    starter,
    signedIn && auth?.userId ? auth.userId : GUEST_DRAFT_SCOPE,
  );
  const { persisted, scene, dirty, hasScene, setStatus } = editor;
  const titleId = useId();
  const noteId = useId();
  const canvasPatternId = useId().replace(/:/g, '');

  const save = () => {
    if (!isPersistableMemoryScene({ ...persisted, ...scene })) return;
    // Only an unsettled identity (or a read-only staff view) cannot keep it;
    // the draft stays on the canvas until it can.
    if (!canSave) return;
    editor.setPersisted(scene);
    // Only promise an account sync when one is actually possible. The push is async, so
    // the live status below corrects this the moment the server accepts or rejects it.
    setStatus(
      syncsToAccount
        ? 'Scene saved on this device — syncing to your account…'
        : compact
          ? 'Memory scene saved on this device.'
          : 'Scene card saved on this device.',
    );
    onSaved?.();
  };

  // Closing the docked creator on purpose discards its draft, so it asks first;
  // an untouched starter (nothing to undo) closes without asking. Any other
  // unmount (a panel switch) keeps the draft for the next open.
  const unsavedWork = dirty && editor.canUndo && scene.shapes.length > 0;
  const requestClose = onClose
    ? () => {
        if (!unsavedWork) {
          editor.discardDraft();
          onClose();
          return;
        }
        void requestConfirm({
          title: 'Discard memory scene?',
          body: 'Close and discard your unsaved memory scene?',
          confirmLabel: 'Discard',
        }).then((accepted) => {
          if (!accepted) return;
          editor.discardDraft();
          onClose();
        });
      }
    : undefined;

  return (
    <section
      id={panelId}
      className={[
        'memory-scene-creator',
        compact ? 'memory-scene-creator--compact' : '',
        compact
          ? 'two-sum-memory-widget two-sum-personal-cue two-sum-personal-cue--open two-sum-personal-cue--scene'
          : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={compact ? `Personal ${problemId} memory scene` : 'Memory scene card creator'}
      data-fold={compact ? 'open' : undefined}
      data-panel={compact ? 'scene' : undefined}
      onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
          if (dirty && scene.shapes.length > 0) {
            event.preventDefault();
            save();
          }
          return;
        }
        if (!compact || event.key !== 'Escape' || !requestClose) return;
        if (isEditableTarget(event.target)) return;
        event.preventDefault();
        requestClose();
      }}
    >
      <MemorySceneCardCreatorHeader
        compact={compact}
        hasScene={hasScene}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        panelId={panelId}
        onUndo={editor.undo}
        onRedo={editor.redo}
        onClose={requestClose}
      />

      <div className="memory-scene-creator__body">
        <MemorySceneCardCreatorLibrary
          headingId={titleId}
          templates={MEMORY_SCENE_TEMPLATES}
          activeTemplateId={scene.templateId}
          shapeCount={scene.shapes.length}
          onApplyTemplate={editor.applyTemplate}
          onAddShape={editor.addShape}
        />

        <div className="memory-scene-creator__canvas-tools">
          <div className="memory-scene-creator__backgrounds" aria-label="Canvas background">
            {(['grid', 'dots', 'night'] as const).map((background) => (
              <button
                tabIndex={0}
                key={background}
                type="button"
                aria-pressed={scene.background === background}
                onClick={() => editor.setBackground(background)}
              >
                {background}
              </button>
            ))}
          </div>
          <button
            tabIndex={0}
            type="button"
            className="memory-scene-creator__clear"
            disabled={scene.shapes.length === 0 && !hasScene}
            onClick={editor.clearCanvas}
          >
            {hasScene ? 'Clear scene' : 'Clear'}
          </button>
        </div>

        <MemorySceneCardCreatorSelection
          selected={editor.selected}
          onUpdate={editor.updateSelected}
          onDuplicate={editor.duplicateSelected}
          onBringForward={editor.bringSelectedForward}
          onDelete={editor.deleteSelected}
        />

        <MemorySceneCardCreatorCanvas
          canvasRef={editor.canvasRef}
          scene={scene}
          selectedId={editor.selectedId}
          patternId={canvasPatternId}
          onSelect={editor.setSelectedId}
          onShapePointerDown={editor.startDrag}
          onShapeKeyDown={editor.handleShapeKeyDown}
          onPointerMove={editor.moveDrag}
          onPointerEnd={editor.endDrag}
        />

        <div className="memory-scene-creator__caption">
          <label htmlFor={titleId}>
            <span>{compact ? 'Scene title' : 'Card title'}</span>
            <input
              id={titleId}
              value={scene.title}
              maxLength={MEMORY_SCENE_TITLE_MAX}
              placeholder={
                compact ? 'Name this scene' : `Name this visual hook for ${problemTitle}`
              }
              onChange={(event) => {
                editor.commit({ ...scene, title: event.target.value }, 'title');
              }}
            />
          </label>
          <label htmlFor={noteId}>
            <span>{compact ? 'Scene note' : 'Memory note'}</span>
            <textarea
              id={noteId}
              value={scene.note}
              maxLength={MEMORY_SCENE_NOTE_MAX}
              rows={compact ? 2 : 3}
              placeholder={
                compact
                  ? memoryAnchor || 'What will make this scene stick?'
                  : memoryAnchor
                    ? `Connect the scene to the rule: ${memoryAnchor}`
                    : `Explain how this scene helps you recall ${problemTitle}.`
              }
              onChange={(event) => {
                editor.commit({ ...scene, note: event.target.value }, 'note');
              }}
            />
          </label>
        </div>
      </div>

      <footer className="memory-scene-creator__footer">
        <span aria-live="polite">
          {syncMessage ||
            editor.status ||
            (compact
              ? 'Pick a template or add stamps, then save.'
              : syncsToAccount
                ? 'Save once to sync this scene across your devices.'
                : 'Scenes you save stay in this browser.')}
        </span>
        <SaveToAccountHint source="memory-scene" what="memory scenes" />
        <button
          tabIndex={0}
          type="button"
          disabled={!canSave || !dirty || scene.shapes.length === 0}
          onClick={save}
        >
          <SaveIcon aria-hidden style={compact ? COMPACT_SAVE_ICON_SIZE : SAVE_ICON_SIZE} />
          {compact ? (hasScene ? 'Save' : 'Create') : 'Save scene card'}
        </button>
      </footer>
    </section>
  );
}
