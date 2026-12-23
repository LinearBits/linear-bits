import type { ComponentProps, CSSProperties } from 'react';
import {
  CircleDotIcon,
  EraserIcon,
  EyeOffIcon,
  FocusIcon,
  HighlighterIcon,
  Maximize2Icon,
  Minimize2Icon,
  MousePointer2Icon,
  Redo2Icon,
  ScanIcon,
  Undo2Icon,
  VideoIcon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from 'lucide-react';
import { HIGHLIGHT_COLORS, HIGHLIGHT_COLOR_NAMES } from '../useRecordingToolsRemote';
import { RecordingDeckTabs } from './RecordingDeckTabs';

interface RecordingHudPanelProps extends ComponentProps<typeof RecordingDeckTabs> {
  remote: boolean;
  open: boolean;
  showLauncher: boolean;
  hudVisible: boolean;
  compactHud: boolean;
  color: string;
  canUndo: boolean;
  canRedo: boolean;
  totalMarks: number;
  hasSpotlight: boolean;
  onOpen: () => void;
  onToggleCompact: () => void;
  onHideHud: () => void;
  onClose: () => void;
  onSelectColor: (color: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
}

/** Floating launcher button and docked 50+ studio controls panel for on-page takes. */
export function RecordingHudPanel({
  remote,
  open,
  showLauncher,
  hudVisible,
  compactHud,
  color,
  canUndo,
  canRedo,
  totalMarks,
  hasSpotlight,
  onOpen,
  onToggleCompact,
  onHideHud,
  onClose,
  onSelectColor,
  onUndo,
  onRedo,
  onClear,
  ...deckProps
}: RecordingHudPanelProps) {
  if (remote) return null;
  if (!open) {
    return showLauncher ? (
      <button
        tabIndex={0}
        type="button"
        className="recording-tools-launcher recording-tools-hud"
        onClick={onOpen}
        aria-label="Open recording tools"
        title="Recording tools · Alt+Shift+R"
      >
        <VideoIcon size={17} />
        <span>Record tools</span>
      </button>
    ) : null;
  }
  if (!hudVisible) return null;

  return (
    <div
      className={`recording-tools-panel recording-tools-hud ${compactHud ? 'is-compact-pill' : ''}`}
      role="toolbar"
      aria-label="Recording tools"
    >
      <div className="recording-tools-panel-heading">
        <span className="recording-tools-live-dot" />
        <strong>Recording tools</strong>
        <span className="recording-tools-badge-chip">50+ Studio Suite</span>
        {deckProps.zoom ? (
          <span className="recording-tools-zoom-label">
            {Math.round(deckProps.zoom.scale * 100)}%
          </span>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          onClick={onToggleCompact}
          aria-label={compactHud ? 'Expand tools deck' : 'Compact mini-pill mode'}
          title={compactHud ? 'Expand 5-tab Studio Deck' : 'Collapse to compact mini-pill'}
        >
          {compactHud ? <Maximize2Icon size={14} /> : <Minimize2Icon size={14} />}
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={onHideHud}
          aria-label="Hide recording controls"
          title="Hide controls · Alt+Shift+R"
        >
          <EyeOffIcon size={16} />
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={onClose}
          aria-label="Close recording tools"
          title="Close and clear"
        >
          <XIcon size={16} />
        </button>
      </div>

      {/* Primary 6-Tool Quick Strip (Always visible) */}
      <div className="recording-tools-actions">
        {(
          [
            ['pointer', MousePointer2Icon, 'Interact'],
            ['laser', CircleDotIcon, 'Laser'],
            ['highlight', HighlighterIcon, 'Highlight'],
            ['erase', EraserIcon, 'Erase'],
            ['zoom', ZoomInIcon, 'Zoom region'],
            ['spotlight', FocusIcon, 'Spotlight'],
          ] as const
        ).map(([name, Icon, label]) => (
          <button
            tabIndex={0}
            key={name}
            type="button"
            className={deckProps.tool === name ? 'is-active' : ''}
            onClick={() => deckProps.runCommand({ type: 'select', tool: name })}
            aria-label={label}
            aria-pressed={deckProps.tool === name}
            title={`${label}${{ laser: ' · Alt+Shift+L', highlight: ' · Alt+Shift+H', erase: ' · Alt+Shift+E', zoom: ' · Alt+Shift+Z', spotlight: ' · Alt+Shift+S', pointer: '' }[name]}`}
          >
            <Icon size={17} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* 5-Category Studio Deck (Hidden when collapsed to compact mini-pill) */}
      {!compactHud ? <RecordingDeckTabs {...deckProps} /> : null}

      <div className="recording-tools-options">
        <div className="recording-tools-colors" role="group" aria-label="Highlight color">
          {HIGHLIGHT_COLORS.map((option, index) => (
            <button
              tabIndex={0}
              key={option}
              type="button"
              className={color === option ? 'is-active' : ''}
              style={{ '--mark-color': option } as CSSProperties}
              onClick={() => onSelectColor(option)}
              aria-label={`${HIGHLIGHT_COLOR_NAMES[index]} highlight`}
              aria-pressed={color === option}
            />
          ))}
        </div>
        <button
          tabIndex={!canUndo ? -1 : 0}
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo last action · Ctrl/⌘+Z or Alt+Shift+U"
          aria-label="Undo last action"
        >
          <Undo2Icon size={15} /> Undo
        </button>
        <button
          tabIndex={!canRedo ? -1 : 0}
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo last action · Ctrl/⌘+Shift+Z or Alt+Shift+Y"
          aria-label="Redo last action"
        >
          <Redo2Icon size={15} /> Redo
        </button>
        {deckProps.zoom ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => deckProps.runCommand({ type: 'reset-zoom' })}
            aria-label="Reset zoom"
          >
            <ZoomOutIcon size={15} /> Reset zoom
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          onClick={onClear}
          disabled={totalMarks === 0 && !hasSpotlight && !deckProps.zoom}
          title="Clear highlights, spotlight, and zoom"
          aria-label="Clear recording marks"
        >
          <ScanIcon size={15} /> Clear
        </button>
      </div>
      {!compactHud ? (
        <p className="recording-tools-hint">
          Drag to mark or frame. Ctrl/⌘+Z undoes; Ctrl/⌘+Shift+Z redoes; Alt+Shift+R hides controls;
          Esc exits a tool.
        </p>
      ) : null}
    </div>
  );
}
