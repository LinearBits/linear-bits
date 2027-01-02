import { ClockIcon, FlameIcon, LayoutGridIcon, ListIcon } from 'lucide-react';
import type { MapCardData } from '@/domain/learn/mapTypes';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { isFinished, type MaterialFilter } from './courseSyllabusItems';

export interface SyllabusInterviewBarProps {
  readonly visibleCards: readonly MapCardData[];
  readonly material: MaterialFilter;
  readonly focus: 'all' | 'required' | 'review';
  readonly hideDone: boolean;
  readonly onApplyEssentials: () => void;
  readonly onReset: () => void;
}

/**
 * Compact Interview-Essentials quick toggle and remaining-time readout for any
 * Course Syllabus, helping candidates under a deadline focus on core drills.
 */
export function SyllabusInterviewBar({
  visibleCards,
  material,
  focus,
  hideDone,
  onApplyEssentials,
  onReset,
}: SyllabusInterviewBarProps) {
  const remaining = visibleCards.filter((card) => !isFinished(card));
  const estMinutes = remaining.reduce(
    (total, card) => total + (card.kind === 'problem' ? 20 : card.kind === 'quiz' ? 10 : 8),
    0,
  );
  const essentialsActive = material === 'practice' && focus === 'required' && hideDone;

  return (
    <div
      data-testid="syllabus-interview-bar"
      className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-edge bg-surface-100 px-3 py-2 text-xs"
    >
      <div className="flex flex-wrap items-center gap-2 text-ink2">
        <ClockIcon className="size-3.5 text-accent" aria-hidden="true" />
        <span>
          <strong className="font-mono tabular-nums text-ink">
            {countLabel(remaining.length, 'remaining step')}
          </strong>
          {estMinutes > 0 ? (
            <span className="text-ink3">
              {' '}
              · ~{estMinutes >= 60 ? `${(estMinutes / 60).toFixed(1)}h` : `${estMinutes}m`} study
              time
            </span>
          ) : (
            <span className="text-good"> · All visible steps finished</span>
          )}
        </span>
      </div>

      <button
        tabIndex={0}
        type="button"
        aria-pressed={essentialsActive}
        data-testid="syllabus-interview-essentials-btn"
        onClick={essentialsActive ? onReset : onApplyEssentials}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors',
          essentialsActive
            ? 'border-accent bg-accent-bg text-accent'
            : 'border-edge bg-bg text-ink2 hover:border-border-control-hover hover:text-ink',
        )}
      >
        <FlameIcon className="size-3.5" aria-hidden="true" />
        <span>{essentialsActive ? 'Interview Essentials On' : 'Interview Essentials Only'}</span>
      </button>
    </div>
  );
}

export function SyllabusLayoutToggle({
  layout,
  onChange,
}: {
  readonly layout: 'cards' | 'list';
  readonly onChange: (next: 'cards' | 'list') => void;
}) {
  return (
    <div className="courses-segment" role="group" aria-label="Layout">
      <button
        tabIndex={0}
        type="button"
        aria-pressed={layout === 'cards'}
        aria-label="Cards"
        title="Cards"
        onClick={() => onChange('cards')}
      >
        <LayoutGridIcon size={14} aria-hidden="true" />
      </button>
      <button
        tabIndex={0}
        type="button"
        aria-pressed={layout === 'list'}
        aria-label="List"
        title="List"
        onClick={() => onChange('list')}
      >
        <ListIcon size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
