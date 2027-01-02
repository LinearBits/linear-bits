import { countLabel } from '@/lib/utils/plural';
import { memo } from 'react';
import {
  ArrowRightIcon,
  CheckIcon,
  CircleIcon,
  DiamondIcon,
  EraserIcon,
  HighlighterIcon,
  MessageSquareIcon,
  Minimize2Icon,
  MinusIcon,
  MousePointer2Icon,
  PencilIcon,
  SquareIcon,
  Trash2Icon,
  TypeIcon,
  Undo2Icon,
} from 'lucide-react';
import { IDEA_STROKE_LIMIT } from '../ideaBoardDocument';
import { decodeSystemElements } from '../ideaSystemModel';
import type { IdeaNodeBodyProps } from '../ideaNodeTypes';
import { SettingsRow, SettingsSegmented, SettingsSwitch } from '../IdeaSettingsControls';
import {
  HIGHLIGHT_OPACITY,
  SKETCH_INK,
  sketchStrokeRenderSpec,
  type SketchMode,
  type SketchStroke,
} from '../ideaSketchStrokes';
import {
  SIZE_LABELS,
  SKETCH_HIGHLIGHT_COLORS,
  SKETCH_PEN_COLORS,
  cardPenColor,
  cardPenSize,
  type PenPrefs,
  type SizeIndex,
  type SketchTool,
} from './whiteboardPrefs';
export { sketchActions } from './whiteboardActions';

/** Renders a single vector ink or highlighter path on the whiteboard SVG stage. */
export const StrokeShape = memo(function StrokeShape({
  stroke,
  erasing,
  selected = false,
  selectable = false,
  roughShapes = false,
}: {
  stroke: SketchStroke;
  erasing: boolean;
  selected?: boolean;
  selectable?: boolean;
  roughShapes?: boolean;
}) {
  const ink = stroke.color.toLowerCase() === SKETCH_INK;
  const spec = sketchStrokeRenderSpec(stroke, { roughShapes });
  const className = [
    'idea-sketch__path',
    ink ? 'idea-sketch__path--ink' : '',
    spec.filled ? 'idea-sketch__path--filled' : '',
    erasing ? 'idea-sketch__path--erasing' : '',
    selected ? 'idea-sketch__path--selected' : '',
    selectable ? 'idea-sketch__path--selectable' : '',
  ]
    .filter(Boolean)
    .join(' ');
  if (spec.filled) {
    return (
      <path
        className={className}
        d={spec.d}
        fill={ink ? undefined : stroke.color}
        stroke="none"
        data-mode={stroke.mode}
      />
    );
  }
  return (
    <path
      className={className}
      d={spec.d}
      fill="none"
      stroke={ink ? undefined : stroke.color}
      strokeWidth={stroke.size}
      strokeOpacity={stroke.mode === 'highlight' ? HIGHLIGHT_OPACITY : undefined}
      strokeLinecap="round"
      strokeLinejoin="round"
      data-mode={stroke.mode}
    />
  );
});

export const EMPTY_SET: ReadonlySet<number> = new Set<number>([]);

/** Committed strokes; memoised so live drawing does not re-render every path. */
export const StrokeLayer = memo(function StrokeLayer({
  strokes,
  erasing,
  selectedIndices = EMPTY_SET,
  selectable = false,
  roughShapes = false,
}: {
  strokes: readonly (SketchStroke | null)[];
  erasing: ReadonlySet<number>;
  selectedIndices?: ReadonlySet<number>;
  selectable?: boolean;
  roughShapes?: boolean;
}) {
  return (
    <g>
      {strokes.map((stroke, index) =>
        stroke ? (
          <StrokeShape
            key={index}
            stroke={stroke}
            erasing={erasing.has(index)}
            selected={selectedIndices.has(index)}
            selectable={selectable}
            roughShapes={roughShapes}
          />
        ) : null,
      )}
    </g>
  );
});

export interface PenBarProps {
  prefs: PenPrefs;
  setPrefs: (patch: Partial<PenPrefs>) => void;
  onColorPick?: ((color: string, mode: SketchMode) => void) | undefined;
  onSizePick?: ((sizeIndex: SizeIndex) => void) | undefined;
  canUndo: boolean;
  onUndo: () => void;
  confirmingClear: boolean;
  strokeCount: number;
  onClear: () => void;
  onDone: () => void;
  annotatedNodeCount?: number;
  notesOverviewOpen?: boolean;
  onToggleNotesOverview?: () => void;
  compactBar?: boolean;
  onToggleCompactBar?: () => void;
}

export const SKETCH_TOOLS: readonly { tool: SketchTool; label: string; icon: typeof PencilIcon }[] =
  [
    { tool: 'select', label: 'Select (V)', icon: MousePointer2Icon },
    { tool: 'pen', label: 'Pen (P)', icon: PencilIcon },
    { tool: 'highlight', label: 'Highlighter (H)', icon: HighlighterIcon },
    { tool: 'rectangle', label: 'Rectangle (R)', icon: SquareIcon },
    { tool: 'diamond', label: 'Diamond (D)', icon: DiamondIcon },
    { tool: 'ellipse', label: 'Circle (O)', icon: CircleIcon },
    { tool: 'arrow', label: 'Arrow (A)', icon: ArrowRightIcon },
    { tool: 'line', label: 'Line (L)', icon: MinusIcon },
    { tool: 'text', label: 'Text (T)', icon: TypeIcon },
    { tool: 'eraser', label: 'Eraser (E)', icon: EraserIcon },
  ];

/** Floating pen/shape/size toolbar rendered above a whiteboard card in draw mode. */
export function PenBar({
  prefs,
  setPrefs,
  onColorPick,
  onSizePick,
  canUndo,
  onUndo,
  confirmingClear,
  strokeCount,
  onClear,
  onDone,
  annotatedNodeCount = 0,
  notesOverviewOpen = false,
  onToggleNotesOverview,
  compactBar = false,
  onToggleCompactBar,
}: PenBarProps) {
  const inkMode: SketchMode | null =
    prefs.tool === 'eraser' ? null : prefs.tool === 'highlight' ? 'highlight' : 'pen';
  const palette = inkMode === 'highlight' ? SKETCH_HIGHLIGHT_COLORS : SKETCH_PEN_COLORS;
  const activeColor = inkMode === 'highlight' ? prefs.highlight : prefs.pen;
  const tools = SKETCH_TOOLS;
  return (
    <div
      className={`idea-sketch__bar${compactBar ? ' idea-sketch__bar--compact' : ''}`}
      role="toolbar"
      aria-label="Pen tools"
      data-compact={compactBar || undefined}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {tools.map(({ tool, label, icon: Icon }) => (
        <button
          tabIndex={0}
          key={tool}
          type="button"
          className="idea-sketch__btn"
          aria-label={label}
          title={label}
          aria-pressed={prefs.tool === tool}
          onClick={() => setPrefs({ tool })}
        >
          <Icon size={12} aria-hidden />
        </button>
      ))}
      {inkMode ? (
        <>
          <span className="idea-sketch__sep" aria-hidden />
          {palette.map((option) => (
            <button
              tabIndex={0}
              key={option.color}
              type="button"
              className="idea-sketch__swatch"
              aria-label={`${option.label} ${inkMode === 'highlight' ? 'highlighter' : 'pen'}`}
              title={option.label}
              aria-pressed={activeColor === option.color}
              data-ink={option.color === SKETCH_INK || undefined}
              onClick={() => {
                setPrefs(
                  inkMode === 'highlight' ? { highlight: option.color } : { pen: option.color },
                );
                onColorPick?.(option.color, inkMode);
              }}
            >
              <span style={{ background: option.color }} />
            </button>
          ))}
          <span className="idea-sketch__sep" aria-hidden />
          {SIZE_LABELS.map((label, index) => (
            <button
              tabIndex={0}
              key={label}
              type="button"
              className="idea-sketch__btn idea-sketch__size"
              aria-label={`${label} stroke (${index + 1})`}
              title={`${label} (${index + 1})`}
              aria-pressed={prefs.size === index}
              onClick={() => {
                setPrefs({ size: index as SizeIndex });
                onSizePick?.(index as SizeIndex);
              }}
            >
              <span style={{ width: 3 + index * 2.5, height: 3 + index * 2.5 }} />
            </button>
          ))}
        </>
      ) : null}
      <span className="idea-sketch__sep" aria-hidden />
      {onToggleNotesOverview ? (
        <button
          tabIndex={0}
          type="button"
          className="idea-sketch__btn idea-sketch__btn--notes"
          aria-label="All node notes"
          title="View all annotated nodes & comments"
          aria-pressed={notesOverviewOpen}
          data-testid="sketch-notes-overview-btn"
          onClick={onToggleNotesOverview}
        >
          <MessageSquareIcon size={12} aria-hidden />
          {annotatedNodeCount > 0 ? (
            <span className="idea-sketch__bar-badge">{annotatedNodeCount}</span>
          ) : null}
        </button>
      ) : null}
      <button
        tabIndex={!canUndo ? -1 : 0}
        type="button"
        className="idea-sketch__btn"
        aria-label="Undo my last stroke (Backspace)"
        title="Undo my last stroke (⌫)"
        disabled={!canUndo}
        onClick={onUndo}
      >
        <Undo2Icon size={12} aria-hidden />
      </button>
      <button
        tabIndex={!strokeCount ? -1 : 0}
        type="button"
        className="idea-sketch__btn"
        data-confirm={confirmingClear || undefined}
        aria-label={
          confirmingClear ? `Confirm: clear ${countLabel(strokeCount, 'stroke')}` : 'Clear sketch'
        }
        title={confirmingClear ? 'Click again to clear everything' : 'Clear sketch'}
        disabled={!strokeCount}
        onClick={onClear}
      >
        {confirmingClear ? 'Clear?' : <Trash2Icon size={12} aria-hidden />}
      </button>
      {onToggleCompactBar ? (
        <button
          tabIndex={0}
          type="button"
          className="idea-sketch__btn"
          aria-label="Toggle compact tools"
          title={compactBar ? 'Expand tool bar' : 'Compact tool bar'}
          aria-pressed={compactBar}
          data-testid="sketch-compact-bar-toggle"
          onClick={onToggleCompactBar}
        >
          <Minimize2Icon size={11} aria-hidden />
        </button>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        className="idea-sketch__btn idea-sketch__done"
        aria-label="Done drawing (Esc)"
        title="Done (Esc)"
        onClick={onDone}
      >
        <CheckIcon size={12} aria-hidden />
        Done
      </button>
    </div>
  );
}

/** Displays the card header architecture node & stroke count chip. */
export function SketchBadge({ note }: IdeaNodeBodyProps) {
  const strokeCount = note.strokes.length;
  const nodeCount =
    typeof note.meta.sysElements === 'string' && note.meta.sysElements
      ? decodeSystemElements(note.meta.sysElements).length
      : 0;
  if (!strokeCount && !nodeCount) return null;
  const full = strokeCount >= IDEA_STROKE_LIMIT;
  const nearlyFull = strokeCount >= IDEA_STROKE_LIMIT * 0.9;
  const parts: string[] = [];
  if (nodeCount) parts.push(`${nodeCount} ${nodeCount === 1 ? 'node' : 'nodes'}`);
  if (strokeCount) parts.push(`${strokeCount} ${strokeCount === 1 ? 'stroke' : 'strokes'}`);
  const title = nodeCount
    ? `${parts.join(' · ')} (${strokeCount} of ${IDEA_STROKE_LIMIT} strokes)`
    : `${strokeCount} of ${IDEA_STROKE_LIMIT} strokes`;
  const label = full
    ? 'Full'
    : nearlyFull
      ? `${strokeCount}/${IDEA_STROKE_LIMIT}`
      : parts.join(' · ');
  return (
    <span
      className={`idea-node__chip${full ? ' idea-node__chip--bad' : nearlyFull ? ' idea-node__chip--warn' : ''}`}
      title={title}
    >
      {label}
    </span>
  );
}

const PEN_SIZE_OPTIONS = [
  { value: 'mine', label: 'Mine' },
  { value: '0', label: 'S' },
  { value: '1', label: 'M' },
  { value: '2', label: 'L' },
] as const;

/** Inspector settings panel for dot grid visibility and per-card default pen options. */
export function SketchSettings({ note, board }: IdeaNodeBodyProps) {
  const disabled = !board.canEdit;
  const write = (patch: Record<string, string | number | boolean | null>) => {
    board.checkpoint();
    board.setNoteMeta(note.id, patch);
  };
  const penColor = cardPenColor(note);
  const penSize = cardPenSize(note);
  return (
    <>
      <SettingsRow label="Dot grid">
        <SettingsSwitch
          label="Dot grid"
          checked={note.meta.grid !== false}
          disabled={disabled}
          onChange={(on) => write({ grid: on })}
        />
      </SettingsRow>
      <SettingsRow
        label="Hand-drawn shapes"
        hint="Sketch rectangles, circles, and lines with rough edges"
      >
        <SettingsSwitch
          label="Hand-drawn shapes"
          checked={note.meta.roughShapes === true}
          disabled={disabled}
          onChange={(on) => write({ roughShapes: on })}
        />
      </SettingsRow>
      <SettingsRow label="Pen colour" hint="Starts the pen here; Mine keeps each person's own">
        <div className="idea-settings__swatches" role="group" aria-label="Default pen colour">
          <button
            tabIndex={disabled ? -1 : 0}
            type="button"
            className="idea-settings__swatch idea-settings__swatch--auto"
            aria-pressed={penColor === null}
            aria-label="Default pen colour: each person's own"
            title="Each person's own pen"
            disabled={disabled}
            onClick={() => write({ penColor: null })}
          >
            A
          </button>
          {SKETCH_PEN_COLORS.map((option) => (
            <button
              tabIndex={disabled ? -1 : 0}
              key={option.color}
              type="button"
              className="idea-settings__swatch"
              aria-pressed={penColor === option.color}
              aria-label={`Default pen colour: ${option.label}`}
              title={option.label}
              style={{ backgroundColor: option.color }}
              disabled={disabled}
              onClick={() => write({ penColor: option.color })}
            />
          ))}
        </div>
      </SettingsRow>
      <SettingsRow label="Pen size">
        <SettingsSegmented
          label="Default pen size"
          value={penSize === null ? 'mine' : (String(penSize) as '0' | '1' | '2')}
          options={PEN_SIZE_OPTIONS}
          disabled={disabled}
          onChange={(value) => write({ penSize: value === 'mine' ? null : Number(value) })}
        />
      </SettingsRow>
    </>
  );
}
