/**
 * A card's size, one glance: preset tiles drawn to scale (S · M · L · Wide ·
 * Tall), exact width × height fields, fit-to-content and maximize. Shared by
 * the selection toolbar's resize menu and the note type popover.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Maximize2Icon, Minimize2Icon, MoveVerticalIcon } from 'lucide-react';
import { isLocked } from './ideaBoardNavigation';
import {
  nodeSizeBounds,
  presetNodeSize,
  resizeNodePreset,
  resizeNodeTo,
  type NodeSizePreset,
} from './ideaNodeCommonActions';
import { storedNoteSize } from './ideaNodeKinds';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import './idea-node-note.css';

const PRESETS: readonly { id: NodeSizePreset; short: string; label: string }[] = [
  { id: 's', short: 'S', label: 'Small (S)' },
  { id: 'm', short: 'M', label: 'Medium (M)' },
  { id: 'l', short: 'L', label: 'Large (L)' },
  { id: 'wide', short: 'Wide', label: 'Wide' },
  { id: 'tall', short: 'Tall', label: 'Tall' },
];

/** Glyph frame (px): every preset is drawn inside it at one shared scale. */
const GLYPH = { width: 26, height: 18 };

export function IdeaNodeSizePicker({
  props,
  onDone,
}: {
  props: Pick<IdeaNodeBodyProps, 'note' | 'board' | 'env'>;
  /** After a preset, fit or maximize (the toolbar closes its menu). */
  onDone?: (() => void) | undefined;
}) {
  const { note, board } = props;
  const disabled = !board.canEdit || isLocked(note);
  const size = storedNoteSize(note);
  const { min, max } = nodeSizeBounds(note);
  const maximized = note.meta.maximized === true;
  const presets = PRESETS.map((preset) => ({ ...preset, size: presetNodeSize(note, preset.id) }));
  const scale = Math.min(
    GLYPH.width / Math.max(...presets.map((preset) => preset.size.width)),
    GLYPH.height / Math.max(...presets.map((preset) => preset.size.height)),
  );
  const done = () => onDone?.();
  // Bounds can make two presets the same size: only the first one lights up.
  const activeId = maximized
    ? null
    : (presets.find(
        (preset) => preset.size.width === size.width && preset.size.height === size.height,
      )?.id ?? null);

  return (
    <div className="idea-size" role="group" aria-label="Card size">
      <div className="idea-size__presets">
        {presets.map((preset) => {
          const active = preset.id === activeId;
          return (
            <button
              tabIndex={disabled ? -1 : 0}
              key={preset.id}
              type="button"
              role="menuitem"
              className="idea-size__preset"
              data-active={active || undefined}
              aria-label={preset.label}
              title={`${preset.label} · ${preset.size.width} × ${preset.size.height}`}
              disabled={disabled}
              onClick={(event) => {
                event.stopPropagation();
                resizeNodePreset(props, preset.id);
                done();
              }}
            >
              <span className="idea-size__glyph" aria-hidden>
                <span
                  style={{
                    width: `${Math.max(4, Math.round(preset.size.width * scale))}px`,
                    height: `${Math.max(4, Math.round(preset.size.height * scale))}px`,
                  }}
                />
              </span>
              <span className="idea-size__short" aria-hidden>
                {preset.short}
              </span>
            </button>
          );
        })}
      </div>
      <div className="idea-size__row">
        <SizeField
          axis="Width"
          value={size.width}
          min={min.width}
          max={max.width}
          disabled={disabled}
          onCommit={(width) => resizeNodeTo(props, { width })}
        />
        <span className="idea-size__times" aria-hidden>
          ×
        </span>
        <SizeField
          axis="Height"
          value={size.height}
          min={min.height}
          max={max.height}
          disabled={disabled}
          onCommit={(height) => resizeNodeTo(props, { height })}
        />
        <span className="idea-size__spacer" />
        <button
          tabIndex={disabled ? -1 : 0}
          type="button"
          role="menuitem"
          className="idea-size__action"
          aria-label="Fit to content"
          title="Fit height to content"
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            resizeNodePreset(props, 'fit');
            done();
          }}
        >
          <MoveVerticalIcon size={13} aria-hidden />
        </button>
        <button
          tabIndex={disabled ? -1 : 0}
          type="button"
          role="menuitem"
          className="idea-size__action"
          data-active={maximized || undefined}
          aria-label={maximized ? 'Restore size' : 'Maximize (Max)'}
          title={maximized ? 'Restore the size it had' : 'Maximize'}
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            resizeNodePreset(props, 'max');
            done();
          }}
        >
          {maximized ? (
            <Minimize2Icon size={13} aria-hidden />
          ) : (
            <Maximize2Icon size={13} aria-hidden />
          )}
        </button>
      </div>
    </div>
  );
}

/**
 * One size field. Typing waits for Enter or leaving the field — or the menu
 * closing under it (a press outside removes the field before it can blur;
 * Escape drops it);
 * ↑/↓ step by 10 (Shift: 50) and resize as they go. Keys stay in the field
 * (no board shortcuts, no menu navigation).
 */
function SizeField({
  axis,
  value,
  min,
  max,
  disabled,
  onCommit,
}: {
  axis: 'Width' | 'Height';
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);
  // What was typed and not yet committed, and how to commit it after unmount.
  const typed = useRef<string | null>(null);
  const latest = useRef({ min, max, value, onCommit });
  latest.current = { min, max, value, onCommit };
  // Escape closes the menu (its listener stops the key before the field sees
  // it): what was typed is dropped, not committed by the unmount below.
  useEffect(() => {
    const cancel = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') typed.current = null;
    };
    window.addEventListener('keydown', cancel, true);
    return () => window.removeEventListener('keydown', cancel, true);
  }, []);
  useEffect(
    () => () => {
      const raw = typed.current;
      const { min: low, max: high, value: was, onCommit: write } = latest.current;
      const next = Number(raw);
      if (raw === null || !raw.trim() || !Number.isFinite(next)) return;
      const size = Math.min(high, Math.max(low, Math.round(next)));
      if (size !== was) write(size);
    },
    [],
  );

  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next)));
  const commit = (raw: string) => {
    typed.current = null;
    const next = Number(raw);
    if (!raw.trim() || !Number.isFinite(next)) {
      setDraft(String(value));
      return;
    }
    setDraft(String(clamp(next)));
    onCommit(clamp(next));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.key === 'Enter') {
      event.preventDefault();
      commit(event.currentTarget.value);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const base = Number(event.currentTarget.value);
      const step = (event.shiftKey ? 50 : 10) * (event.key === 'ArrowUp' ? 1 : -1);
      const next = clamp((Number.isFinite(base) ? base : value) + step);
      typed.current = null;
      setDraft(String(next));
      onCommit(next);
    }
  };

  return (
    <label className="idea-size__field" title={`${axis}: ${min}–${max} px`}>
      <span aria-hidden>{axis[0]}</span>
      <input
        type="number"
        inputMode="numeric"
        aria-label={`Card ${axis.toLowerCase()}`}
        min={min}
        max={max}
        step={10}
        value={draft}
        disabled={disabled}
        onChange={(event) => {
          typed.current = event.target.value;
          setDraft(event.target.value);
        }}
        onFocus={(event) => {
          setFocused(true);
          event.currentTarget.select();
        }}
        onBlur={(event) => {
          setFocused(false);
          commit(event.currentTarget.value);
        }}
        onKeyDown={onKeyDown}
      />
    </label>
  );
}
