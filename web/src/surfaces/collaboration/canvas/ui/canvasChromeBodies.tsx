import { useCallback, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, PaletteIcon } from 'lucide-react';
import { MaximizeIcon, Maximize2Icon } from 'lucide-react';
import {
  useWorkspaceAppearance,
  useWorkspaceCanvasProject,
  useWorkspaceChrome,
  tweakMeta,
  type ThemePreset,
  type CanvasHudProps,
} from '@/store/workspace';
import { THEME_META } from '@/styles/themes/registry';
import { cn } from '@/lib/utils/cn';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { chromeText } from '../../../../shell/chromeUi';
import { Toggle } from '@/components/shared/Toggle';
import { HudBtn } from './CanvasTools';
import { PresetPopover } from './PresetPopover';
import { WorkflowPresetPopover } from './WorkflowPresetPopover';
import { Field, RADIUS_CTRL } from '@/components/shared/nodeui';
import type { BgVariant, EdgePathType } from '../layout/layout';

const CANVAS_TWEAKS = new Set(['moveLog', 'caption', 'controls']);

function Segmented<T extends string>({
  value,
  label,
  options,
  onChange,
  cols = 2,
}: {
  value: T;
  label: string;
  options: { v: T; label: string }[];
  onChange: (v: T) => void;
  cols?: 2 | 4;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'canvas-segmented grid gap-0.5 rounded-md bg-panel2 p-0.5',
        cols === 4 ? 'grid-cols-4' : 'grid-cols-2',
      )}
    >
      {options.map((o) => (
        <button
          tabIndex={0}
          key={o.v}
          type="button"
          aria-pressed={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            RADIUS_CTRL,
            chromeText.sm,
            'canvas-segmented__button min-h-8 min-w-0 break-words px-1 py-0.5 font-medium transition-colors focus-visible:outline-accent pointer-coarse:min-h-11',
            value === o.v
              ? 'canvas-segmented__button--active bg-panel text-ink shadow-sm'
              : 'text-ink2 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ThemePicker({
  value,
  onChange,
}: {
  value: ThemePreset;
  onChange: (v: ThemePreset) => void;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const current = THEME_META.find((t) => t.id === value);
  const close = useCallback(() => setOpen(false), []);

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    align: 'left',
    panelWidth: 288,
    anchorRef: triggerRef,
    gap: 4,
  });
  useFocusTrap(open && pos !== null, panelRef, { onEscape: close, restoreFocusRef: triggerRef });

  return (
    <div className="theme-picker relative">
      <button
        tabIndex={0}
        ref={triggerRef}
        aria-haspopup="dialog"
        aria-label={`Canvas theme: ${current?.label ?? value}`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="theme-picker__trigger flex min-h-9 w-full items-center gap-1.5 rounded-md border border-edge bg-panel px-2 py-1 text-start transition-colors hover:border-accent focus-visible:outline-accent pointer-coarse:min-h-11"
      >
        <span
          className="theme-picker__swatch h-4 w-4 shrink-0 rounded-full border border-edge"
          style={{ backgroundColor: current?.swatch }}
        />
        <span className={cn('min-w-0 flex-1 truncate font-medium text-ink', chromeText.sm)}>
          {current?.label ?? value}
        </span>
        <PaletteIcon className="theme-picker__icon h-3 w-3 shrink-0 text-ink3" />
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label="Canvas theme"
            style={panelStyle}
            className={cn(
              'theme-picker__panel fixed z-[80] w-72 max-w-[calc(100vw-1rem)] max-h-[min(26rem,65dvh)] overflow-y-auto overscroll-contain rounded-lg border border-edge bg-panel p-2 shadow-[var(--shadow-xl)]',
              !pos && 'invisible',
            )}
          >
            <div className="theme-picker__grid grid grid-cols-2 gap-1.5">
              {THEME_META.map((t) => {
                const selected = t.id === value;
                return (
                  <button
                    tabIndex={0}
                    key={t.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      onChange(t.id);
                      setOpen(false);
                    }}
                    className={cn(
                      `theme-picker__option flex min-h-11 min-w-0 items-center gap-1.5 border px-2 py-1.5 text-start transition-colors focus-visible:outline-accent ${RADIUS_CTRL}`,
                      selected
                        ? 'theme-picker__option--active border-accent bg-accentbg'
                        : 'border-edge hover:border-accent/50',
                    )}
                  >
                    <span
                      className="theme-picker__option-swatch size-5 shrink-0 rounded-full border border-edge"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span
                      className={cn(
                        'min-w-0 flex-1 break-words font-medium text-ink',
                        chromeText.sm,
                      )}
                    >
                      {t.label}
                    </span>
                    {selected && <CheckIcon className="h-3 w-3 shrink-0 text-accent" />}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export function CanvasPropsBody({ hud, compact }: { hud: CanvasHudProps; compact?: boolean }) {
  const {
    edgeOpts,
    setEdgeOpts,
    bg,
    setBg,
    snap,
    setSnap,
    onPreset,
    onSaveCustomPreset,
    onApplyCustomPreset,
  } = hud;
  const { tweaks, toggleTweak, themePreset, setThemePreset } = useWorkspaceAppearance();
  const { dir, setDir } = useWorkspaceChrome();
  const span2 = compact ? 'col-span-2' : '';
  return (
    <div
      className={cn(
        'canvas-props-body',
        compact
          ? 'canvas-props-body--compact grid grid-cols-2 gap-x-2 gap-y-1 content-start px-[var(--hpad)]'
          : 'flex flex-col gap-1.5 px-[var(--hpad)]',
      )}
    >
      <Field label="Edge type" dense className={span2}>
        <Segmented<EdgePathType>
          label="Edge type"
          value={edgeOpts.pathType}
          onChange={(v) => setEdgeOpts((o) => ({ ...o, pathType: v }))}
          cols={compact ? 4 : 2}
          options={[
            { v: 'bezier', label: compact ? 'Bez' : 'Bezier' },
            { v: 'smoothstep', label: compact ? 'Smooth' : 'Smooth' },
            { v: 'step', label: 'Step' },
            { v: 'straight', label: compact ? 'Line' : 'Straight' },
          ]}
        />
      </Field>
      <Field label="Thickness" dense className={span2}>
        <Segmented<string>
          label="Thickness"
          value={String(edgeOpts.strokeWidth)}
          onChange={(v) => setEdgeOpts((o) => ({ ...o, strokeWidth: Number(v) }))}
          cols={compact ? 4 : 2}
          options={[
            { v: '1', label: 'Thin' },
            { v: '1.5', label: 'Med' },
            { v: '2.5', label: 'Thick' },
            { v: '4', label: 'Bold' },
          ]}
        />
      </Field>
      <div className={cn('-mx-1', span2)}>
        <Toggle
          label="Animated edges"
          dense
          checked={edgeOpts.animated}
          onChange={(v) => setEdgeOpts((o) => ({ ...o, animated: v }))}
        />
        <Toggle
          label="Arrowheads"
          dense
          checked={edgeOpts.arrow}
          onChange={(v) => setEdgeOpts((o) => ({ ...o, arrow: v }))}
        />
        <Toggle
          label="Animations"
          dense
          checked={tweaks.animate}
          onChange={() => toggleTweak('animate')}
        />
        <Toggle label="Snap to grid" dense checked={snap} onChange={setSnap} />
      </div>
      <Field label="Background" dense className={span2}>
        <Segmented<BgVariant>
          label="Background"
          value={bg}
          onChange={setBg}
          cols={compact ? 4 : 2}
          options={[
            { v: 'dots', label: 'Dots' },
            { v: 'lines', label: 'Lines' },
            { v: 'cross', label: 'Cross' },
            { v: 'none', label: 'None' },
          ]}
        />
      </Field>
      <Field label="Layout" dense className={span2}>
        <Segmented<'TB' | 'LR'>
          label="Layout"
          value={dir}
          onChange={setDir}
          options={[
            { v: 'TB', label: 'Vert' },
            { v: 'LR', label: 'Horiz' },
          ]}
        />
      </Field>
      <Field label="Theme" dense className={span2}>
        <ThemePicker value={themePreset} onChange={setThemePreset} />
      </Field>
      <Field label="Preset" dense className={span2}>
        <PresetPopover
          onApply={onPreset}
          {...(onSaveCustomPreset ? { onSaveCustom: onSaveCustomPreset } : {})}
          {...(onApplyCustomPreset ? { onApplyCustom: onApplyCustomPreset } : {})}
          dense
        />
      </Field>
    </div>
  );
}

export function CanvasActionsBody() {
  const { focusCanvas, toggleFocusCanvas, requestFitCanvas } = useWorkspaceChrome();
  const canvasProject = useWorkspaceCanvasProject();

  return (
    <div className="canvas-actions-body flex flex-wrap items-center gap-0.5 px-[var(--hpad)]">
      {canvasProject && (
        <WorkflowPresetPopover
          onApply={(preset) => canvasProject.applyWorkflowPreset(preset)}
          dense
        />
      )}
      <HudBtn onClick={requestFitCanvas} title="Fit view (Z)">
        <MaximizeIcon />
      </HudBtn>
      <HudBtn onClick={toggleFocusCanvas} title="Focus canvas (C)" active={focusCanvas}>
        <Maximize2Icon />
      </HudBtn>
    </div>
  );
}

export function PanelsBody() {
  const { tweaks, toggleTweak } = useWorkspaceAppearance();
  return (
    <div className="panels-body -mx-1 px-[var(--hpad)]">
      {tweakMeta
        .filter((t) => CANVAS_TWEAKS.has(t.key))
        .map((t) => (
          <Toggle
            key={t.key}
            dense
            label={t.label}
            hint={t.hint}
            checked={tweaks[t.key]}
            onChange={() => toggleTweak(t.key)}
          />
        ))}
    </div>
  );
}
