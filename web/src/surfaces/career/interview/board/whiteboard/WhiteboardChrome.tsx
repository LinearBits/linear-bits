import { memo } from 'react';
import {
  ArrowRightIcon,
  CheckIcon,
  CircleIcon,
  ClipboardListIcon,
  CopyIcon,
  DiamondIcon,
  EraserIcon,
  FileCode2Icon,
  Grid3x3Icon,
  HighlighterIcon,
  ImageDownIcon,
  ImagePlusIcon,
  ImageIcon as ImageIcon,
  MessageSquareIcon,
  Minimize2Icon,
  MinusIcon,
  MousePointer2Icon,
  PenLineIcon,
  PencilIcon,
  SquareIcon,
  StickyNoteIcon,
  TimerIcon,
  Trash2Icon,
  TypeIcon,
  Undo2Icon,
  UnlinkIcon,
} from 'lucide-react';
import { copyText } from '@/platform/clipboard';
import { IDEA_STROKE_LIMIT } from '../ideaBoardDocument';
import type { IdeaNodeAction, IdeaNodeBodyProps } from '../ideaNodeTypes';
import { SettingsRow, SettingsSegmented, SettingsSwitch } from '../IdeaSettingsControls';
import {
  HIGHLIGHT_OPACITY,
  SKETCH_INK,
  strokePath,
  type SketchMode,
  type SketchStroke,
} from '../ideaSketchStrokes';
import { decodeSystemElements } from '../ideaSystemPrimitives';
import { getSystemDesignTemplate } from '../ideaSystemTemplates';
import {
  exportSystemArchitectureMarkdown,
  exportSystemArchitectureMermaid,
} from '../SystemDesignStudioTools';
import {
  SIZE_LABELS,
  SKETCH_HIGHLIGHT_COLORS,
  SKETCH_PEN_COLORS,
  cardPenColor,
  cardPenSize,
  clearArmed,
  clearMyStrokes,
  myLastStrokeIndex,
  requestClear,
  undoMyStroke,
  type PenPrefs,
  type SizeIndex,
  type SketchTool,
} from './whiteboardPrefs';
import {
  cardViewHeight,
  copyAsImageCard,
  downloadSketch,
  sketchTitle,
  underlayOf,
} from './whiteboardExport';

/** Renders a single vector ink or highlighter path on the whiteboard SVG stage. */
export const StrokeShape = memo(function StrokeShape({
  stroke,
  erasing,
  selected = false,
  selectable = false,
}: {
  stroke: SketchStroke;
  erasing: boolean;
  selected?: boolean;
  selectable?: boolean;
}) {
  const ink = stroke.color.toLowerCase() === SKETCH_INK;
  const className = [
    'idea-sketch__path',
    ink ? 'idea-sketch__path--ink' : '',
    erasing ? 'idea-sketch__path--erasing' : '',
    selected ? 'idea-sketch__path--selected' : '',
    selectable ? 'idea-sketch__path--selectable' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <path
      className={className}
      d={strokePath(stroke.points)}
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

export const EMPTY_SET: ReadonlySet<number> = new Set();

/** Committed strokes; memoised so live drawing does not re-render every path. */
export const StrokeLayer = memo(function StrokeLayer({
  strokes,
  erasing,
  selectedIndices = EMPTY_SET,
  selectable = false,
}: {
  strokes: readonly (SketchStroke | null)[];
  erasing: ReadonlySet<number>;
  selectedIndices?: ReadonlySet<number>;
  selectable?: boolean;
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
        aria-label={confirmingClear ? `Confirm: clear all ${strokeCount} strokes` : 'Clear sketch'}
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

/** Displays the card header stroke count chip when strokes approach capacity. */
export function SketchBadge({ note }: IdeaNodeBodyProps) {
  const count = note.strokes.length;
  if (!count) return null;
  const full = count >= IDEA_STROKE_LIMIT;
  const nearlyFull = count >= IDEA_STROKE_LIMIT * 0.9;
  return (
    <span
      className={`idea-node__chip${full ? ' idea-node__chip--bad' : nearlyFull ? ' idea-node__chip--warn' : ''}`}
      title={`${count} of ${IDEA_STROKE_LIMIT} strokes`}
    >
      {full
        ? 'Full'
        : nearlyFull
          ? `${count}/${IDEA_STROKE_LIMIT}`
          : `${count} ${count === 1 ? 'stroke' : 'strokes'}`}
    </span>
  );
}

/** Builds node toolbar & context-menu actions for whiteboard/architecture cards. */
export function sketchActions({
  note,
  board,
  env,
  editing,
  setEditing,
}: IdeaNodeBodyProps): IdeaNodeAction[] {
  const title = sketchTitle(note);
  const count = note.strokes.length;
  const sysElementsCount = decodeSystemElements(note.meta.sysElements, cardViewHeight(note)).length;
  const empty = !count && !sysElementsCount;
  const grid = note.meta.grid !== false;
  const under = underlayOf(note.meta.under, note.meta.underAspect, board.notes);
  const armed = clearArmed(note.id);
  const actions: IdeaNodeAction[] = [
    {
      id: 'draw',
      label: editing ? 'Done drawing' : 'Draw',
      icon: editing ? CheckIcon : PenLineIcon,
      group: 'edit',
      primary: true,
      active: editing,
      shortcut: editing ? 'Esc' : 'Enter',
      disabled: !board.canEdit,
      run: () => setEditing(!editing),
    },
    {
      id: 'undo-stroke',
      label: 'Undo my last stroke',
      icon: Undo2Icon,
      group: 'edit',
      primary: true,
      shortcut: editing ? '⌫' : undefined,
      disabled: !board.canEdit || myLastStrokeIndex(note.id, note.strokes) < 0,
      run: () => {
        if (!undoMyStroke(note, board)) env.notify('No strokes of yours left to undo');
      },
    },
    ...(board.canEdit
      ? [
          {
            id: 'clear-mine',
            label: 'Clear my strokes',
            icon: EraserIcon,
            group: 'edit' as const,
            disabled: myLastStrokeIndex(note.id, note.strokes) < 0,
            run: () => {
              const removed = clearMyStrokes(note, board);
              env.notify(
                removed
                  ? `Cleared your ${removed} ${removed === 1 ? 'stroke' : 'strokes'} — undo brings them back`
                  : 'No strokes of yours left to clear',
              );
            },
          },
        ]
      : []),
    {
      id: 'copy-image-card',
      label: 'Copy as image card',
      icon: ImagePlusIcon,
      group: 'create',
      primary: true,
      disabled: !board.canEdit || (empty && !under),
      run: () => void copyAsImageCard(note, env),
    },
    {
      id: 'grid',
      label: grid ? 'Hide dot grid' : 'Show dot grid',
      icon: Grid3x3Icon,
      group: 'edit',
      active: grid,
      disabled: !board.canEdit,
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { grid: !grid });
      },
    },
    {
      id: 'clear',
      label: armed
        ? `Confirm: clear ${count} ${count === 1 ? 'stroke' : 'strokes'}`
        : 'Clear sketch',
      icon: Trash2Icon,
      group: 'edit',
      danger: true,
      disabled: !board.canEdit || empty,
      run: () => {
        if (requestClear(note, board) === 'armed') {
          env.notify(
            `Choose “Clear sketch” again to erase ${count} ${count === 1 ? 'stroke' : 'strokes'}`,
          );
        } else {
          env.notify('Sketch cleared — undo brings it back');
        }
      },
    },
    {
      id: 'download-png',
      label: 'Download PNG',
      icon: ImageDownIcon,
      group: 'share',
      disabled: empty && !under,
      run: () => void downloadSketch(note, env, 'png'),
    },
    {
      id: 'download-svg',
      label: 'Download SVG',
      icon: FileCode2Icon,
      group: 'share',
      disabled: empty && !under,
      run: () => void downloadSketch(note, env, 'svg'),
    },
    {
      id: 'copy-mermaid',
      label: 'Copy Mermaid Flowchart',
      icon: FileCode2Icon,
      group: 'share',
      disabled: !sysElementsCount,
      run: () => {
        const elems = decodeSystemElements(note.meta.sysElements, cardViewHeight(note));
        const mermaid = exportSystemArchitectureMermaid(elems, title, note.strokes);
        void copyText(mermaid).then((ok) =>
          env.notify(
            ok
              ? 'Copied Mermaid architecture flowchart to clipboard'
              : 'Could not copy the flowchart — the clipboard is blocked here',
          ),
        );
      },
    },
    {
      id: 'copy-rfc-markdown',
      label: 'Copy Staff+ RFC Markdown',
      icon: CopyIcon,
      group: 'share',
      disabled: !sysElementsCount,
      run: () => {
        const elems = decodeSystemElements(note.meta.sysElements, cardViewHeight(note));
        // A template's dossier is the answer key: a guest in a room exports their canvas only.
        const rfc = exportSystemArchitectureMarkdown(
          elems,
          board.isGuest ? undefined : getSystemDesignTemplate(title.toLowerCase()),
          undefined,
          note.strokes,
        );
        void copyText(rfc).then((ok) =>
          env.notify(
            ok
              ? 'Copied Staff+ Architecture RFC Markdown to clipboard'
              : 'Could not copy the RFC — the clipboard is blocked here',
          ),
        );
      },
    },
    {
      id: 'timebox',
      label: 'Timebox sketching 5 min',
      icon: TimerIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          { intents: [{ type: 'timebox', name: `Sketch: ${title}`, minutes: 5, start: true }] },
          `Timer running: 5 min on “${title}”`,
        ),
    },
    {
      id: 'agenda',
      label: 'Walk through it (agenda)',
      icon: ClipboardListIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          {
            intents: [{ type: 'note', list: 'agenda', text: `Walk through the sketch: ${title}` }],
          },
          'Added to the session agenda',
        ),
    },
    {
      id: 'retro',
      label: 'Share to retro',
      icon: StickyNoteIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          {
            intents: [
              {
                type: 'retro-card',
                text: `Sketch: ${title}${count ? ` (${count} ${count === 1 ? 'stroke' : 'strokes'})` : ''}`,
              },
            ],
          },
          'Added to the retro board',
        ),
    },
  ];
  if (under) {
    actions.push(
      {
        id: 'show-image',
        label: 'Go to the annotated image',
        icon: ImageIcon,
        group: 'app',
        run: () => {
          env.select(under.id);
          env.reveal(under.id);
        },
      },
      {
        id: 'detach-image',
        label: 'Detach from the image',
        icon: UnlinkIcon,
        group: 'edit',
        disabled: !board.canEdit,
        run: () => {
          board.checkpoint();
          board.setNoteMeta(note.id, { under: null, underAspect: null });
        },
      },
    );
  }
  return actions;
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
