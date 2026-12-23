import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { RotateCcwIcon, SlidersHorizontalIcon, type LucideIcon } from 'lucide-react';
import { usePopoverDismiss } from '@linearbits/shared/ui/usePopoverDismiss';
import type { StudioDensity, StudioView } from './studioView';

export interface SegmentOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly icon?: LucideIcon;
}

/** Pressed-button segments; icon segments keep their label as a tooltip and for screen readers. */
export function StudioSegments<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  readonly label: string;
  readonly options: readonly SegmentOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}) {
  return (
    <div className="rooms-studio__segments" role="group" aria-label={label}>
      {options.map(({ value: option, label: optionLabel, icon: Icon }) => (
        <button
          tabIndex={0}
          key={option}
          type="button"
          aria-pressed={option === value}
          title={Icon ? optionLabel : undefined}
          onClick={() => onChange(option)}
        >
          {Icon ? (
            <>
              <Icon size={14} aria-hidden="true" />
              <span className="rooms-studio__sr">{optionLabel}</span>
            </>
          ) : (
            optionLabel
          )}
        </button>
      ))}
    </div>
  );
}

function StudioSwitch({
  checked,
  onChange,
  label,
  hint,
}: {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly label: string;
  readonly hint?: string;
}) {
  const labelId = useId();
  const hintId = useId();
  const switchId = useId();
  return (
    <div className="rooms-studio__switch-row">
      <span>
        <label id={labelId} htmlFor={switchId} className="rooms-studio__switch-label">
          {label}
        </label>
        {hint ? (
          <span id={hintId} className="rooms-studio__switch-hint">
            {hint}
          </span>
        ) : null}
      </span>
      <button
        tabIndex={0}
        id={switchId}
        type="button"
        role="switch"
        className="rooms-studio__switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={hint ? hintId : undefined}
        onClick={() => onChange(!checked)}
      >
        <span aria-hidden="true" />
      </button>
    </div>
  );
}

const DENSITY_OPTIONS: readonly SegmentOption<StudioDensity>[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'spacious', label: 'Spacious' },
];

function OptionGroup({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="rooms-studio__view-group">
      <span className="rooms-studio__eyebrow">{title}</span>
      {children}
    </div>
  );
}

/** The studio's view popover: spacing and the stage overlays, all remembered in this browser. */
export function StudioViewOptions({
  view,
  onChange,
  onReset,
  hideIndexOption = false,
}: {
  readonly view: StudioView;
  readonly onChange: (patch: Partial<StudioView>) => void;
  readonly onReset: () => void;
  readonly hideIndexOption?: boolean | undefined;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  usePopoverDismiss(rootRef, open, () => setOpen(false));

  useEffect(() => {
    if (open)
      panelRef.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };
  const closeOnEscape = (event: KeyboardEvent<HTMLElement>) => {
    if (!open || event.key !== 'Escape') return;
    event.stopPropagation();
    close();
  };

  return (
    <div
      ref={rootRef}
      className="rooms-studio__view"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setOpen(false);
      }}
    >
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        className="rooms-studio__view-trigger"
        aria-label="View options"
        title="View options"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={closeOnEscape}
      >
        <SlidersHorizontalIcon size={15} aria-hidden="true" />
        <span aria-hidden="true">View</span>
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          className="rooms-studio__view-panel"
          role="dialog"
          aria-label="View options"
          onKeyDown={closeOnEscape}
        >
          <OptionGroup title="Spacing">
            <StudioSegments
              label="Spacing"
              options={DENSITY_OPTIONS}
              value={view.density}
              onChange={(density) => onChange({ density })}
            />
          </OptionGroup>
          {!hideIndexOption ? (
            <OptionGroup title="Navigation">
              <StudioSwitch
                label="Room index"
                hint="Browse the list and floor plan beside the guide."
                checked={view.showIndex}
                onChange={(showIndex) => onChange({ showIndex })}
              />
            </OptionGroup>
          ) : null}
          <OptionGroup title="On the stage">
            <StudioSwitch
              label="Floor plan"
              hint="A mini map of the floor over the 3D scene on wide screens."
              checked={view.showStageMap}
              onChange={(showStageMap) => onChange({ showStageMap })}
            />
            <StudioSwitch
              label="Controls hint"
              hint="The orbit, zoom and room keys along the scene's edge."
              checked={view.showSceneHelp}
              onChange={(showSceneHelp) => onChange({ showSceneHelp })}
            />
          </OptionGroup>
          <div className="rooms-studio__view-foot">
            <button
              tabIndex={0}
              type="button"
              className="rooms-studio__view-reset"
              onClick={onReset}
            >
              <RotateCcwIcon size={13} aria-hidden="true" /> Reset view
            </button>
            <button tabIndex={0} type="button" className="rooms-studio__view-done" onClick={close}>
              Done
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
