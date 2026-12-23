import type React from 'react';
import type { SketchPoint, SketchStroke } from '../ideaSketchStrokes';
import { SKETCH_WIDTH, buildArrowPoints, strokePath } from '../ideaSketchStrokes';
import {
  SystemElementsLayer,
  type ConnectionPort,
  type ResizeHandle,
  type SystemDesignElement,
} from '../ideaSystemPrimitives';
import { StrokeLayer, StrokeShape } from './WhiteboardChrome';
import type { CollaboratorPointer } from './nativeWhiteboardModel';
import { CollaboratorsOverlay, StrokeSelectionOverlay } from './NativeWhiteboardOverlays';

export interface NativeWhiteboardCanvasProps {
  readonly viewHeight: number;
  readonly displayStrokes: readonly (SketchStroke | null)[];
  readonly erasing: ReadonlySet<number>;
  readonly selectedStrokeIndices: ReadonlySet<number>;
  readonly selectedStrokeBounds: { x: number; y: number; width: number; height: number } | null;
  readonly live: SketchStroke | null;
  readonly drawing: boolean;
  readonly readOnly: boolean;
  readonly displayElements: SystemDesignElement[];
  readonly sysElements: SystemDesignElement[];
  readonly selectedElementId: string | null;
  readonly activeNoteElementId: string | null;
  readonly linterOpen: boolean;
  readonly flaggedElementIds: ReadonlySet<string>;
  readonly chaosModeActive: boolean;
  readonly chaosFaultIds: ReadonlySet<string>;
  readonly trafficSimActive: boolean;
  readonly liveConnecting: { from: SketchPoint; to: SketchPoint } | null;
  readonly snapGuides: { vertical: number[]; horizontal: number[] } | null;
  readonly selectBox: { x: number; y: number; width: number; height: number } | null;
  readonly collaborators?: Map<string, CollaboratorPointer> | undefined;
  readonly onPointerDown: React.PointerEventHandler<SVGSVGElement>;
  readonly onPointerMove: React.PointerEventHandler<SVGSVGElement>;
  readonly onPointerUp: React.PointerEventHandler<SVGSVGElement>;
  readonly onPointerCancel: React.PointerEventHandler<SVGSVGElement>;
  readonly onStrokeResizePointerDown: (e: React.PointerEvent, handle: ResizeHandle) => void;
  readonly onElementPointerDown: (e: React.PointerEvent, elem: SystemDesignElement) => void;
  readonly onResizePointerDown: (
    e: React.PointerEvent,
    handle: ResizeHandle,
    elem: SystemDesignElement,
  ) => void;
  readonly onConnectPointerDown: (
    e: React.PointerEvent,
    port: ConnectionPort,
    elem: SystemDesignElement,
  ) => void;
  readonly setChaosFaultIds: React.Dispatch<React.SetStateAction<ReadonlySet<string>>>;
  readonly setSelectedElementId: React.Dispatch<React.SetStateAction<string | null>>;
  readonly setSelectedStrokeIdx: React.Dispatch<React.SetStateAction<number | null>>;
  readonly setActiveNoteElementId: React.Dispatch<React.SetStateAction<string | null>>;
  readonly setHoveredElementId: React.Dispatch<React.SetStateAction<string | null>>;
  readonly setEditingId: React.Dispatch<React.SetStateAction<string | null>>;
  readonly setEditingLabel: React.Dispatch<React.SetStateAction<string>>;
}

export function NativeWhiteboardCanvas({
  viewHeight,
  displayStrokes,
  erasing,
  selectedStrokeIndices,
  selectedStrokeBounds,
  live,
  drawing,
  readOnly,
  displayElements,
  sysElements,
  selectedElementId,
  activeNoteElementId,
  linterOpen,
  flaggedElementIds,
  chaosModeActive,
  chaosFaultIds,
  trafficSimActive,
  liveConnecting,
  snapGuides,
  selectBox,
  collaborators,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onStrokeResizePointerDown,
  onElementPointerDown,
  onResizePointerDown,
  onConnectPointerDown,
  setChaosFaultIds,
  setSelectedElementId,
  setSelectedStrokeIdx,
  setActiveNoteElementId,
  setHoveredElementId,
  setEditingId,
  setEditingLabel,
}: NativeWhiteboardCanvasProps) {
  return (
    <svg
      className="idea-sketch-canvas idea-whiteboard-canvas h-full w-full touch-none"
      viewBox={`0 0 ${SKETCH_WIDTH} ${viewHeight}`}
      preserveAspectRatio="xMidYMid meet"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <defs>
        <pattern id="native-wb-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="currentColor" opacity="0.12" />
        </pattern>
      </defs>

      <rect width="100%" height="100%" fill="url(#native-wb-grid)" pointerEvents="none" />

      <StrokeLayer
        strokes={displayStrokes}
        erasing={erasing}
        selectedIndices={selectedStrokeIndices}
      />

      {selectedStrokeBounds && !drawing && (
        <StrokeSelectionOverlay
          bounds={selectedStrokeBounds}
          readOnly={readOnly}
          onHandlePointerDown={onStrokeResizePointerDown}
        />
      )}

      {live && <StrokeShape stroke={live} erasing={false} />}

      <g
        className="idea-sketch__elements-container"
        style={{ pointerEvents: drawing ? 'none' : undefined }}
      >
        <SystemElementsLayer
          elements={displayElements}
          selectedId={selectedElementId}
          activeNoteElementId={activeNoteElementId}
          linterHighlightIds={linterOpen ? flaggedElementIds : undefined}
          chaosFaultIds={chaosFaultIds}
          trafficSimActive={trafficSimActive}
          onSelect={(id) => {
            if (drawing) return;
            // Chaos mode: a click takes the node down (on this screen only).
            if (
              id !== null &&
              chaosModeActive &&
              sysElements.some((el) => el.id === id && el.type !== 'zone-box')
            ) {
              setChaosFaultIds((prev) => (prev.has(id) ? prev : new Set([...prev, id])));
              return;
            }
            setSelectedElementId(id);
            setSelectedStrokeIdx(null);
          }}
          onOpenNote={(id) => {
            setSelectedElementId(id);
            setSelectedStrokeIdx(null);
            setActiveNoteElementId((prev) => (prev === id ? null : id));
          }}
          onHoverElement={setHoveredElementId}
          onPointerDown={onElementPointerDown}
          onResizePointerDown={onResizePointerDown}
          onConnectPointerDown={onConnectPointerDown}
          onDoubleClick={(_e: React.MouseEvent, elem: SystemDesignElement) => {
            if (!readOnly && !drawing) {
              setEditingId(elem.id);
              setEditingLabel(elem.label);
            }
          }}
          readOnly={readOnly}
          drawing={drawing}
        />
      </g>

      {liveConnecting && (
        <path
          d={strokePath(buildArrowPoints(liveConnecting.from, liveConnecting.to, false))}
          fill="none"
          stroke="#2563eb"
          strokeWidth={3}
          strokeDasharray="6 4"
          strokeLinecap="round"
          strokeLinejoin="round"
          pointerEvents="none"
        />
      )}

      {snapGuides && (
        <g className="idea-sketch__snap-guides" pointerEvents="none">
          {snapGuides.vertical.map((x, idx) => (
            <line
              key={`v-${idx}`}
              x1={x}
              y1={0}
              x2={x}
              y2={viewHeight}
              stroke="#3b82f6"
              strokeWidth={1}
              strokeDasharray="4 4"
            />
          ))}
          {snapGuides.horizontal.map((y, idx) => (
            <line
              key={`h-${idx}`}
              x1={0}
              y1={y}
              x2={SKETCH_WIDTH}
              y2={y}
              stroke="#3b82f6"
              strokeWidth={1}
              strokeDasharray="4 4"
            />
          ))}
        </g>
      )}

      {selectBox && selectBox.width > 2 && selectBox.height > 2 && (
        <rect
          x={selectBox.x}
          y={selectBox.y}
          width={selectBox.width}
          height={selectBox.height}
          fill="rgba(59, 130, 246, 0.08)"
          stroke="#3b82f6"
          strokeWidth={1.5}
          strokeDasharray="4 3"
          pointerEvents="none"
        />
      )}

      {collaborators && collaborators.size > 0 && (
        <CollaboratorsOverlay collaborators={collaborators} />
      )}
    </svg>
  );
}
