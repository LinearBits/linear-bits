import type { CSSProperties } from 'react';
import {
  CopyIcon,
  LayersIcon,
  MinusIcon,
  PlusIcon,
  RotateCcwIcon,
  RotateCwIcon,
  Trash2Icon,
} from 'lucide-react';
import { MEMORY_SCENE_LABEL_MAX } from '@/lib/memory/memoryScene';
import { clamp } from '@/lib/utils/clamp';
import { SHAPE_COLORS, shapeLabel } from './memorySceneCardCreatorModel';
import type { MemorySceneColorId, MemorySceneShape } from './studioMemorySceneState';

/** Controls for the selected piece, or the arrange hint when nothing is selected. */
export function MemorySceneCardCreatorSelection({
  selected,
  onUpdate,
  onDuplicate,
  onBringForward,
  onDelete,
}: {
  selected: MemorySceneShape | undefined;
  onUpdate: (patch: Partial<MemorySceneShape>, coalesceKey?: string) => void;
  onDuplicate: () => void;
  onBringForward: () => void;
  onDelete: () => void;
}) {
  if (!selected) {
    return (
      <div className="memory-scene-creator__selection memory-scene-creator__selection--empty">
        Tap a piece to edit it · drag to arrange
      </div>
    );
  }

  return (
    <div className="memory-scene-creator__selection" aria-label="Selected shape controls">
      <strong>{shapeLabel(selected.kind)}</strong>
      <div>
        <button
          tabIndex={0}
          type="button"
          aria-label="Rotate left"
          onClick={() => onUpdate({ rotation: selected.rotation - 15 })}
        >
          <RotateCcwIcon aria-hidden />
        </button>
        <button
          tabIndex={0}
          type="button"
          aria-label="Rotate right"
          onClick={() => onUpdate({ rotation: selected.rotation + 15 })}
        >
          <RotateCwIcon aria-hidden />
        </button>
        <button
          tabIndex={0}
          type="button"
          aria-label="Make smaller"
          onClick={() => onUpdate({ scale: clamp(selected.scale - 0.1, 0.55, 2.2) })}
        >
          <MinusIcon aria-hidden />
        </button>
        <button
          tabIndex={0}
          type="button"
          aria-label="Make larger"
          onClick={() => onUpdate({ scale: clamp(selected.scale + 0.1, 0.55, 2.2) })}
        >
          <PlusIcon aria-hidden />
        </button>
        <button tabIndex={0} type="button" aria-label="Duplicate shape" onClick={onDuplicate}>
          <CopyIcon aria-hidden />
        </button>
        <button tabIndex={0} type="button" aria-label="Bring to front" onClick={onBringForward}>
          <LayersIcon aria-hidden />
        </button>
        <button tabIndex={0} type="button" aria-label="Delete shape" onClick={onDelete}>
          <Trash2Icon aria-hidden />
        </button>
      </div>
      <div className="memory-scene-creator__colors" aria-label="Shape color">
        {(Object.keys(SHAPE_COLORS) as MemorySceneColorId[]).map((color) => (
          <button
            tabIndex={0}
            key={color}
            type="button"
            aria-label={`${color} shape color`}
            aria-pressed={selected.color === color}
            style={{ '--shape-color': SHAPE_COLORS[color] } as CSSProperties}
            onClick={() => onUpdate({ color })}
          />
        ))}
      </div>
      {selected.kind === 'label' ? (
        <input
          aria-label="Sticker text"
          value={selected.text || ''}
          maxLength={MEMORY_SCENE_LABEL_MAX}
          // Coalesced per piece, so undo reverts a typed word in one step rather than
          // walking back through it a character at a time.
          onChange={(event) => onUpdate({ text: event.target.value }, `sticker:${selected.id}`)}
          onBlur={(event) => {
            // Same key as the typing run, so the tidy-up joins its undo step.
            const key = `sticker:${selected.id}`;
            const next = event.target.value.trim();
            if (next) {
              if (next !== selected.text) onUpdate({ text: next }, key);
              return;
            }
            onUpdate({ text: 'REMEMBER' }, key);
          }}
        />
      ) : null}
    </div>
  );
}
