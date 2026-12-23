import type { ReactNode } from 'react';
import { ChevronLeftIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { studioChrome } from '@/shell/studioChrome';
import './experiments-chrome.css';

type ExperimentSpineItem = {
  id: string;
  label: string;
  active?: boolean;
  onClick?: () => void;
};

export type ExperimentsChromeStripProps = {
  onBack: () => void;
  backLabel?: string;
  meta: string;
  title: string;
  trailing?: ReactNode;
  spine?: ExperimentSpineItem[];
  className?: string;
};

/** Thin frosted chrome strip shared across experiment canvases. */
export function ExperimentsChromeStrip({
  onBack,
  backLabel = 'Back',
  meta,
  title,
  trailing,
  spine,
  className,
}: ExperimentsChromeStripProps) {
  return (
    <div className={cn('experiments-chrome-strip nodrag', className)}>
      <button
        tabIndex={0}
        type="button"
        onClick={onBack}
        aria-label={backLabel}
        className="experiments-chrome-strip__back"
      >
        <ChevronLeftIcon size={15} />
      </button>
      <div className="experiments-chrome-strip__identity">
        <span className={studioChrome.metaLabel}>{meta}</span>
        <strong>{title}</strong>
      </div>
      {spine && spine.length > 0 ? (
        <nav
          aria-label="Experiment sections"
          className="hub-spine-bar experiments-chrome-strip__spine"
        >
          {spine.map((item) => (
            <button
              tabIndex={0}
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className={cn('hub-spine-bar__btn', item.active && 'hub-spine-bar__btn--active')}
            >
              <span className={cn('hub-spine-bar__label')}>{item.label}</span>
            </button>
          ))}
        </nav>
      ) : null}
      {trailing ? <div className="experiments-chrome-strip__trailing">{trailing}</div> : null}
    </div>
  );
}
