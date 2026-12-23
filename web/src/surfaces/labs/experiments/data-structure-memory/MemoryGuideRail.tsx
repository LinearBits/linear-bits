import { BookOpenCheckIcon, ChevronLeftIcon, ChevronRightIcon, PenLineIcon } from 'lucide-react';
import { useId, type CSSProperties } from 'react';
import './MemoryGuideRail.css';

export const MEMORY_GUIDE_STEPS = [
  {
    id: 'cue',
    label: 'Cue',
    description: 'Name the problem shape.',
  },
  {
    id: 'invariant',
    label: 'Invariant',
    description: 'Protect the rule that stays true.',
  },
  {
    id: 'moves',
    label: 'Moves',
    description: 'Rebuild the three actions.',
  },
  {
    id: 'anchor',
    label: 'Anchor',
    description: 'Lock in the visual landmark.',
  },
] as const;

export type MemoryGuideStepId = (typeof MEMORY_GUIDE_STEPS)[number]['id'];

type MemoryGuideRailStyle = CSSProperties & {
  '--memory-guide-accent'?: string;
};

export type MemoryGuideRailProps = {
  enabled: boolean;
  step: MemoryGuideStepId;
  accent?: string;
  className?: string;
  onEnabledChange: (enabled: boolean) => void;
  onStepChange: (step: MemoryGuideStepId) => void;
};

function stepState(index: number, currentIndex: number): 'complete' | 'current' | 'upcoming' {
  if (index < currentIndex) return 'complete';
  if (index === currentIndex) return 'current';
  return 'upcoming';
}

export function MemoryGuideRail({
  enabled,
  step,
  accent,
  className,
  onEnabledChange,
  onStepChange,
}: MemoryGuideRailProps) {
  const statusId = `memory-guide-status-${useId().replaceAll(':', '')}`;
  const matchedIndex = MEMORY_GUIDE_STEPS.findIndex(({ id }) => id === step);
  const currentIndex = matchedIndex >= 0 ? matchedIndex : 0;
  const currentStep = MEMORY_GUIDE_STEPS[currentIndex] ?? MEMORY_GUIDE_STEPS[0];
  const style: MemoryGuideRailStyle | undefined = accent
    ? { '--memory-guide-accent': accent }
    : undefined;
  const status = enabled
    ? `Guided focus: ${currentStep.label}, step ${currentIndex + 1} of ${MEMORY_GUIDE_STEPS.length}. ${currentStep.description}`
    : 'Guided mode is off. Turn it on to focus each memory landmark.';

  const move = (offset: number) => {
    const next = MEMORY_GUIDE_STEPS[currentIndex + offset];
    if (enabled && next) onStepChange(next.id);
  };

  return (
    <section
      aria-label="Memory recall guide"
      className={[className, 'memory-guide-rail'].filter(Boolean).join(' ')}
      data-memory-guide-enabled={enabled ? 'true' : 'false'}
      data-memory-guide-step={currentStep.id}
      style={style}
    >
      <header className="memory-guide-rail__header">
        <BookOpenCheckIcon size={20} aria-hidden="true" />
        <div>
          <span>One rhythm for every card</span>
          <strong>Cue → invariant → moves → anchor</strong>
        </div>
        <button
          tabIndex={0}
          type="button"
          className="memory-guide-rail__toggle"
          aria-label={`Guided mode ${enabled ? 'On' : 'Off'}`}
          aria-pressed={enabled}
          onClick={() => onEnabledChange(!enabled)}
        >
          <PenLineIcon size={16} aria-hidden="true" />
          <span>Guide</span>
          <b>{enabled ? 'On' : 'Off'}</b>
        </button>
        <footer className="memory-guide-rail__controls">
          <button
            tabIndex={0}
            type="button"
            aria-label="Previous guided focus"
            aria-describedby={statusId}
            disabled={!enabled || currentIndex === 0}
            onClick={() => move(-1)}
          >
            <ChevronLeftIcon size={17} aria-hidden="true" />
          </button>
          <p id={statusId} role="status" aria-live="polite" aria-atomic="true">
            {status}
          </p>
          <button
            tabIndex={0}
            type="button"
            aria-label="Next guided focus"
            aria-describedby={statusId}
            disabled={!enabled || currentIndex === MEMORY_GUIDE_STEPS.length - 1}
            onClick={() => move(1)}
          >
            <ChevronRightIcon size={17} aria-hidden="true" />
          </button>
        </footer>
      </header>

      <ol className="memory-guide-rail__steps" aria-label="Guided recall steps">
        {MEMORY_GUIDE_STEPS.map((guideStep, index) => {
          const state = stepState(index, currentIndex);
          return (
            <li key={guideStep.id} data-state={state}>
              <button
                tabIndex={!enabled ? -1 : 0}
                type="button"
                aria-current={state === 'current' ? 'step' : undefined}
                aria-label={`${guideStep.label}, step ${index + 1}: ${guideStep.description}`}
                disabled={!enabled}
                onClick={() => onStepChange(guideStep.id)}
              >
                <b>{String(index + 1).padStart(2, '0')}</b>
                <span>{guideStep.label}</span>
                <small>{guideStep.description}</small>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
