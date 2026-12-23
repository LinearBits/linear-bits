/**
 * Board zoom pill: a compact percentage reset for the footer or the full
 * − / slider / + / fit controls. The slider uses a log scale.
 */
import type { ReactNode } from 'react';
import { MaximizeIcon, MinusIcon, PlusIcon } from 'lucide-react';
import { shortcutFor } from './IdeaBoardInfoPopover';
import './idea-board-chrome.css';

const SLIDER_STEPS = 100;
/** One click of − / + multiplies or divides the zoom by this. */
export const ZOOM_STEP = 1.2;

export function zoomToSlider(zoom: number, min: number, max: number): number {
  if (!(max > min) || min <= 0) return 0;
  const clamped = Math.max(min, Math.min(max, zoom));
  return Math.round((Math.log(clamped / min) / Math.log(max / min)) * SLIDER_STEPS);
}

export function sliderToZoom(value: number, min: number, max: number): number {
  if (!(max > min) || min <= 0) return min;
  const t = Math.max(0, Math.min(SLIDER_STEPS, value)) / SLIDER_STEPS;
  return Math.round(min * Math.pow(max / min, t) * 1000) / 1000;
}

export interface IdeaBoardZoomSliderProps {
  zoom: number;
  min: number;
  max: number;
  onZoom: (zoom: number) => void;
  onFit: () => void;
  onReset: () => void;
  /** − / + land on zoom stops (and may glide) instead of a fixed ×1.2. */
  onStep?: ((direction: 1 | -1) => void) | undefined;
  /** Show the inline range in the full control. */
  showRange?: boolean | undefined;
  /** Leave only the percentage and supplied menu trigger in the board footer. */
  compact?: boolean | undefined;
  className?: string | undefined;
  /** Extra controls at the end of the pill (view menu, full window). */
  children?: ReactNode;
}

export function IdeaBoardZoomSlider({
  zoom,
  min,
  max,
  onZoom,
  onFit,
  onReset,
  onStep,
  showRange = true,
  compact = false,
  className,
  children,
}: IdeaBoardZoomSliderProps) {
  const percent = `${Math.round(zoom * 100)}%`;
  const clamp = (value: number) => Math.max(min, Math.min(max, value));
  const atMin = zoom <= min + 1e-6;
  const atMax = zoom >= max - 1e-6;
  return (
    <div
      className={className ? `idea-chrome-zoom nodrag ${className}` : 'idea-chrome-zoom nodrag'}
      role="group"
      aria-label="Zoom"
      onPointerDown={(event) => event.stopPropagation()}
    >
      {!compact ? (
        <button
          tabIndex={atMin ? -1 : 0}
          type="button"
          className="idea-chrome-icon-btn"
          aria-label="Zoom out"
          title="Zoom out (−)"
          disabled={atMin}
          onClick={() => (onStep ? onStep(-1) : onZoom(clamp(zoom / ZOOM_STEP)))}
        >
          <MinusIcon size={14} aria-hidden />
        </button>
      ) : null}
      {showRange && !compact ? (
        <input
          type="range"
          className="idea-chrome-zoom__range"
          min={0}
          max={SLIDER_STEPS}
          step={1}
          value={zoomToSlider(zoom, min, max)}
          aria-label="Zoom level"
          aria-valuetext={percent}
          onChange={(event) => onZoom(sliderToZoom(Number(event.target.value), min, max))}
        />
      ) : null}
      {!compact ? (
        <button
          tabIndex={atMax ? -1 : 0}
          type="button"
          className="idea-chrome-icon-btn"
          aria-label="Zoom in"
          title="Zoom in (+)"
          disabled={atMax}
          onClick={() => (onStep ? onStep(1) : onZoom(clamp(zoom * ZOOM_STEP)))}
        >
          <PlusIcon size={14} aria-hidden />
        </button>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        className="idea-chrome-zoom__readout"
        aria-label={`Zoom ${percent}. Reset to 100%`}
        title={`Reset to 100% (${shortcutFor('Zoom to 100%')})`}
        onClick={onReset}
      >
        {percent}
      </button>
      {!compact ? (
        <button
          tabIndex={0}
          type="button"
          className="idea-chrome-icon-btn"
          aria-label="Fit board to screen"
          title={`Fit board (${shortcutFor('Fit board')})`}
          onClick={onFit}
        >
          <MaximizeIcon size={14} aria-hidden />
        </button>
      ) : null}
      {children}
    </div>
  );
}
