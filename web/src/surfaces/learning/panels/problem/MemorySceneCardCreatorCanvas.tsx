import type { KeyboardEvent, PointerEvent, RefObject } from 'react';
import {
  SCENE_HEIGHT,
  SCENE_WIDTH,
  SHAPE_COLORS,
  shapeLabel,
  shapeTransform,
} from './memorySceneCardCreatorModel';
import { SceneBackground, ShapeSymbol } from './MemorySceneCardCreatorShapes';
import type { MemorySceneShape, StudioMemorySceneDraft } from './studioMemorySceneState';

export function MemorySceneCardCreatorCanvas({
  canvasRef,
  scene,
  selectedId,
  patternId,
  onSelect,
  onShapePointerDown,
  onShapeKeyDown,
  onPointerMove,
  onPointerEnd,
}: {
  canvasRef: RefObject<SVGSVGElement | null>;
  scene: StudioMemorySceneDraft;
  selectedId: string | null;
  patternId: string;
  onSelect: (id: string | null) => void;
  onShapePointerDown: (event: PointerEvent<SVGGElement>, shape: MemorySceneShape) => void;
  onShapeKeyDown: (event: KeyboardEvent<SVGGElement>, shape: MemorySceneShape) => void;
  onPointerMove: (event: PointerEvent<SVGSVGElement>) => void;
  onPointerEnd: (event: PointerEvent<SVGSVGElement>) => void;
}) {
  return (
    <div className="memory-scene-creator__canvas-shell">
      <svg
        ref={canvasRef}
        className="memory-scene-creator__canvas"
        viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`}
        role="group"
        aria-label="Memory scene canvas"
        data-studio-memory-scene="true"
        data-background={scene.background}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <SceneBackground background={scene.background} patternId={patternId} />
        <rect
          width={SCENE_WIDTH}
          height={SCENE_HEIGHT}
          rx="22"
          fill="transparent"
          onPointerDown={() => onSelect(null)}
        />
        {scene.shapes.map((shape) => (
          <g
            key={shape.id}
            role="button"
            tabIndex={0}
            aria-label={`${shapeLabel(shape.kind)} shape`}
            aria-pressed={selectedId === shape.id}
            className="memory-scene-creator__shape"
            data-selected={selectedId === shape.id || undefined}
            transform={shapeTransform(shape)}
            style={{ color: SHAPE_COLORS[shape.color] }}
            onPointerDown={(event) => onShapePointerDown(event, shape)}
            onKeyDown={(event) => onShapeKeyDown(event, shape)}
          >
            {selectedId === shape.id ? (
              <rect
                className="memory-scene-creator__selection-ring"
                x="-5"
                y="-5"
                width="74"
                height="74"
                rx="14"
              />
            ) : null}
            <ShapeSymbol shape={shape} />
          </g>
        ))}
        {scene.shapes.length === 0 ? (
          <g className="memory-scene-creator__empty-canvas" aria-hidden>
            <circle cx="320" cy="148" r="34" />
            <path d="M304 148h32M320 132v32" />
            <text x="320" y="210" textAnchor="middle">
              Add a shape or choose a scene template
            </text>
          </g>
        ) : null}
      </svg>
      <span className="memory-scene-creator__canvas-hint">
        Drag pieces · arrow keys nudge · Shift moves faster
      </span>
    </div>
  );
}
