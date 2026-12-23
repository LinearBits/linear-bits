import type { ReactNode } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, HomeIcon, PuzzleIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import {
  PracticeAccessContext,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { LockedDrillStage } from '@/surfaces/learning/learn/premium/lockedDrillStage';
import { loadMobileSession } from '../mobileSession';
import type { MobileDeck as MobileDeckModel } from './deckModel';

export const FALLBACK_WITHHELD_ACCESS: CatalogItemAccessState = {
  state: 'locked',
  reason: 'plan',
};

export function MobilePracticeLockedCard({ access }: { access: CatalogItemAccessState }) {
  return (
    <PracticeAccessContext.Provider value={access}>
      <LockedDrillStage
        drill="This practice card"
        shape="card"
        className="mobile-card-shell flex"
        noticeClassName="w-full max-w-md"
        testId="mobile-practice-locked"
      />
    </PracticeAccessContext.Provider>
  );
}

export function initialIndices(
  topicId: string,
  blocks: MobileDeckModel['blocks'],
  startItemId?: string,
  resumePIdx?: number,
  resumeCIdx?: number,
  persist = true,
) {
  const clampP = (p: number) => Math.min(Math.max(0, p), Math.max(0, blocks.length - 1));
  const clampC = (pIdx: number, c: number) => {
    const max = blocks[pIdx]?.cards.length ?? 1;
    return Math.min(Math.max(0, c), Math.max(0, max - 1));
  };
  if (resumePIdx != null && resumeCIdx != null) {
    const pIdx = clampP(resumePIdx);
    return { pIdx, cIdx: clampC(pIdx, resumeCIdx) };
  }
  if (startItemId) {
    const session = persist ? loadMobileSession() : null;
    const resuming = session?.topicId === topicId && session.itemId === startItemId;
    // Items appear twice in the stage walk (learn block + assembly rebuild),
    // so a bare findIndex would always resume into the learn phase. The deck is
    // re-sorted on every load, so the saved index alone is not enough either:
    // find the item in the phase the learner left it in.
    const wantAssembly = resuming && session.phase === 'assembly';
    const isSaved = (b: (typeof blocks)[number] | undefined) =>
      !!b && b.item.id === startItemId && (b.phase === 'assembly') === wantAssembly;
    if (resuming) {
      const savedPIdx = clampP(session.pIdx);
      const pIdx = isSaved(blocks[savedPIdx]) ? savedPIdx : blocks.findIndex(isSaved);
      if (pIdx >= 0) return { pIdx, cIdx: clampC(pIdx, session.cIdx) };
    }
    const i = blocks.findIndex((b) => b.item.id === startItemId);
    const pIdx = i >= 0 ? i : 0;
    if (resuming) return { pIdx, cIdx: clampC(pIdx, session.cIdx) };
    return { pIdx, cIdx: 0 };
  }
  const session = persist ? loadMobileSession() : null;
  if (session?.topicId === topicId) {
    // The deck is re-sorted by review due date on every load, so the saved
    // position can hold a different problem now (the one just studied moves
    // back). Resume on the saved problem and phase; the card index only
    // applies when that is where we land.
    const savedPIdx = clampP(session.pIdx);
    if (!session.itemId) return { pIdx: savedPIdx, cIdx: clampC(savedPIdx, session.cIdx) };
    const wantAssembly = session.phase === 'assembly';
    const isSaved = (b: (typeof blocks)[number] | undefined) =>
      !!b && b.item.id === session.itemId && (b.phase === 'assembly') === wantAssembly;
    const pIdx = isSaved(blocks[savedPIdx]) ? savedPIdx : blocks.findIndex(isSaved);
    if (pIdx >= 0) return { pIdx, cIdx: clampC(pIdx, session.cIdx) };
    return { pIdx: savedPIdx, cIdx: 0 };
  }
  return { pIdx: 0, cIdx: 0 };
}

export function DeckNavigation({
  onExit,
  onHome,
}: {
  onExit: () => void;
  onHome?: (() => void) | undefined;
}) {
  return (
    <nav aria-label="Swipe navigation" className="flex shrink-0 items-center gap-0.5">
      <button
        tabIndex={0}
        type="button"
        onClick={onExit}
        className="mobile-header__control"
        aria-label="Back to topics"
      >
        <ChevronLeftIcon className="size-5" aria-hidden />
      </button>
      {onHome ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onHome}
          className="mobile-header__control"
          aria-label="Mobile home"
        >
          <HomeIcon className="size-5" aria-hidden />
        </button>
      ) : null}
    </nav>
  );
}

export function MobileDeckActiveHeader({
  title,
  topicTitle,
  done,
  inAssembly,
  assemblyPosition,
  assemblyTotal,
  problemIndex,
  problemTotal,
  canNextProblem,
  cards,
  cIdx,
  headerRight,
  onExit,
  onHome,
  onNextProblem,
}: {
  title: string;
  topicTitle: string;
  done: boolean;
  inAssembly: boolean;
  assemblyPosition: number;
  assemblyTotal: number;
  problemIndex: number;
  problemTotal: number;
  canNextProblem: boolean;
  cards: MobileDeckModel['blocks'][number]['cards'] | undefined;
  cIdx: number;
  headerRight?: ReactNode;
  onExit: () => void;
  onHome?: (() => void) | undefined;
  onNextProblem: () => void;
}) {
  return (
    <header className="shrink-0 border-b border-edge bg-[var(--surface-glass)] p-1 pe-2 backdrop-blur-xl">
      <div className="flex items-center gap-3">
        <DeckNavigation onExit={onExit} onHome={onHome} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1">
            <h1 className="min-w-0 wrap-anywhere text-[length:var(--fs-sm)] font-semibold text-ink">
              {title}
            </h1>
            {canNextProblem && (
              <button
                tabIndex={0}
                type="button"
                onClick={onNextProblem}
                aria-label="Next problem"
                className="mobile-header__control"
              >
                <ChevronRightIcon className="size-5" aria-hidden />
              </button>
            )}
          </div>
          <div className="text-[length:var(--fs-tight)] tabular-nums text-ink3">
            {done ? (
              'Topic complete'
            ) : inAssembly ? (
              <span className="inline-flex items-center gap-1">
                <PuzzleIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                {`Final assembly · Rebuild ${assemblyPosition} of ${assemblyTotal}`}
              </span>
            ) : problemIndex >= 0 ? (
              `${topicTitle} · Problem ${problemIndex + 1} of ${problemTotal}`
            ) : (
              `${topicTitle} · Warm-up`
            )}
          </div>
        </div>
        {headerRight}
      </div>
      {!done && cards && (
        <div
          className="mt-2 flex items-center gap-1"
          role="progressbar"
          aria-valuenow={cIdx + 1}
          aria-valuemin={1}
          aria-valuemax={cards.length}
          aria-label={`Step ${cIdx + 1} of ${cards.length}`}
        >
          {cards.map((c, i) => (
            <span
              key={c.key}
              className={cn(
                'mobile-progress-step-wrap h-1 flex-1 overflow-hidden rounded-full',
                c.kind === 'image-quiz' ? 'mobile-progress-step-wrap--quiz' : undefined,
                i === cIdx ? 'animate' : undefined,
              )}
            >
              <span
                className={cn(
                  'mobile-progress-step block h-full rounded-full transition-all duration-300',
                  i === cIdx ? 'mobile-progress-step--active' : '',
                  c.kind === 'image-quiz' ? 'mobile-progress-step--quiz' : '',
                )}
                style={{
                  width: i < cIdx ? '100%' : i === cIdx ? '60%' : '0%',
                  background:
                    i <= cIdx
                      ? c.kind === 'image-quiz'
                        ? 'var(--good)'
                        : 'var(--accent)'
                      : 'transparent',
                }}
              />
            </span>
          ))}
        </div>
      )}
    </header>
  );
}
