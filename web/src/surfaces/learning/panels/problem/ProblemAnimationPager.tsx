import type { RefObject } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from 'lucide-react';
import type { Item } from '@/content';
import { pagerFillPercent, unitLabel, type PagerNeighbors } from '@/hooks/useProblemPager';

interface ProblemAnimationPagerProps {
  pagerRef: RefObject<HTMLElement | null>;
  pager: PagerNeighbors;
  itemTitle: string;
  practiceScoped: boolean;
  onStep: (target: Item | undefined) => void;
}

export function ProblemAnimationPager({
  pagerRef,
  pager,
  itemTitle,
  practiceScoped,
  onStep,
}: ProblemAnimationPagerProps) {
  const pagerUnit = unitLabel(pager.kind);
  const pagerFill = pager.index != null ? pagerFillPercent(pager.index, pager.total) : 0;

  return (
    <nav
      ref={pagerRef}
      aria-label={pager.kind === 'problem' ? 'Problem pagination' : 'Lesson pagination'}
      className="problem-animation-dialog__pager"
    >
      <button
        tabIndex={!pager.first ? -1 : 0}
        type="button"
        className="problem-animation-dialog__pager-btn"
        aria-label={
          pager.first ? `First ${pagerUnit}: ${pager.first.title}` : `Already at first ${pagerUnit}`
        }
        title={
          pager.first ? `First ${pagerUnit}: ${pager.first.title}` : `Already at first ${pagerUnit}`
        }
        disabled={!pager.first}
        onClick={() => onStep(pager.first)}
      >
        <ChevronsLeftIcon aria-hidden />
      </button>
      <button
        tabIndex={!pager.prev ? -1 : 0}
        type="button"
        className="problem-animation-dialog__pager-btn"
        aria-label={pager.prev ? `Previous: ${pager.prev.title} (←)` : `No previous ${pagerUnit}`}
        title={pager.prev ? `Previous: ${pager.prev.title} (←)` : `No previous ${pagerUnit}`}
        disabled={!pager.prev}
        onClick={() => onStep(pager.prev)}
      >
        <ChevronLeftIcon aria-hidden />
      </button>
      <span
        className="problem-animation-dialog__pager-folio"
        aria-live="polite"
        aria-current="page"
        title={practiceScoped ? `${itemTitle} · stepping through your practice set` : itemTitle}
      >
        <span className="problem-animation-dialog__pager-label">
          {practiceScoped ? (
            <span className="problem-animation-dialog__pager-scope">Practice</span>
          ) : null}
          <span className="problem-animation-dialog__pager-index">{pager.index}</span>
          <span className="problem-animation-dialog__pager-sep">of</span>
          <span className="problem-animation-dialog__pager-total">{pager.total}</span>
        </span>
        <span className="problem-animation-dialog__pager-rail" aria-hidden>
          <span
            className="problem-animation-dialog__pager-rail-fill"
            style={{ width: `${pagerFill}%` }}
          />
        </span>
      </span>
      <button
        tabIndex={!pager.next ? -1 : 0}
        type="button"
        className="problem-animation-dialog__pager-btn"
        aria-label={pager.next ? `Next: ${pager.next.title} (→)` : `No next ${pagerUnit}`}
        title={pager.next ? `Next: ${pager.next.title} (→)` : `No next ${pagerUnit}`}
        disabled={!pager.next}
        onClick={() => onStep(pager.next)}
      >
        <ChevronRightIcon aria-hidden />
      </button>
      <button
        tabIndex={!pager.last ? -1 : 0}
        type="button"
        className="problem-animation-dialog__pager-btn"
        aria-label={
          pager.last ? `Last ${pagerUnit}: ${pager.last.title}` : `Already at last ${pagerUnit}`
        }
        title={
          pager.last ? `Last ${pagerUnit}: ${pager.last.title}` : `Already at last ${pagerUnit}`
        }
        disabled={!pager.last}
        onClick={() => onStep(pager.last)}
      >
        <ChevronsRightIcon aria-hidden />
      </button>
    </nav>
  );
}
