import type { CSSProperties } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';

const CHIP_STEP_CAP = 5;

export function StepGalleryControls({
  total,
  index,
  rangeLabel,
  onChange,
}: {
  readonly total: number;
  readonly index: number;
  readonly rangeLabel: string;
  readonly onChange: (index: number) => void;
}) {
  if (total <= 1) return null;

  const current = index + 1;
  const useChips = total <= CHIP_STEP_CAP;
  const chipMeterStyle = { '--step-chip-count': total } as CSSProperties;

  return (
    <div className="two-sum-steps__controls" role="group" aria-label="Step gallery">
      <button
        tabIndex={0}
        type="button"
        className="two-sum-steps__nav nowheel nodrag"
        aria-label="Previous step"
        disabled={index <= 0}
        onClick={() => onChange(index - 1)}
      >
        <ChevronLeftIcon className="two-sum-steps__nav-icon" aria-hidden />
      </button>

      {useChips ? (
        <div
          className="two-sum-steps__meter two-sum-steps__meter--chips"
          style={chipMeterStyle}
          aria-label={rangeLabel}
        >
          {Array.from({ length: total }, (_, step) => {
            const active = step === index;
            return (
              <button
                tabIndex={0}
                key={step}
                type="button"
                className="two-sum-steps__chip nowheel nodrag"
                aria-label={`Step ${step + 1} of ${total}`}
                aria-current={active ? 'step' : undefined}
                data-active={active ? '' : undefined}
                onClick={() => onChange(step)}
              >
                <span className="two-sum-steps__chip-num">{step + 1}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="two-sum-steps__meter" aria-label={rangeLabel}>
          <span className="two-sum-steps__meter-current" aria-current="step">
            {current}
          </span>
          <input
            className="two-sum-steps__meter-bridge nowheel nodrag"
            type="range"
            min={0}
            max={total - 1}
            step={1}
            value={index}
            aria-valuemin={0}
            aria-valuemax={total - 1}
            aria-valuenow={index}
            aria-valuetext={`Step ${rangeLabel}`}
            aria-label="Browse algorithm steps"
            onChange={(event) => onChange(Number(event.target.value))}
          />
          <span className="two-sum-steps__meter-total">{total}</span>
        </div>
      )}

      <button
        tabIndex={0}
        type="button"
        className="two-sum-steps__nav nowheel nodrag"
        aria-label="Next step"
        disabled={index >= total - 1}
        onClick={() => onChange(index + 1)}
      >
        <ChevronRightIcon className="two-sum-steps__nav-icon" aria-hidden />
      </button>
    </div>
  );
}
