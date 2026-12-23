import { useMemo, type ReactNode } from 'react';
import { LayoutGridIcon, SparklesIcon } from 'lucide-react';
import { DifficultyChip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import type { ProblemBlock } from './deckModel';

/** Burst of confetti dots — pure CSS, fires once on mount. */
export function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        left: `${8 + (i * 84) / 14 + (i % 3) * 3}%`,
        delay: `${(i % 5) * 40}ms`,
        hue: ['var(--good)', 'var(--accent)', 'var(--edge-active)'][i % 3],
        dur: `${700 + (i % 4) * 160}ms`,
      })),
    [],
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {bits.map((b, i) => (
        <span
          key={i}
          className="mobile-confetti"
          style={{
            left: b.left,
            background: b.hue,
            animationDelay: b.delay,
            animationDuration: b.dur,
          }}
        />
      ))}
    </div>
  );
}

/** Accent pattern pill shown on every deck card — one shared treatment. */
export function PatternChip({ pattern }: { pattern: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accentbg px-2 py-0.5 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-wide text-accent">
      <SparklesIcon className="h-3 w-3" />
      {pattern}
    </span>
  );
}

/** Shared display size for in-deck card titles (item.title on memorize/read). */
const DECK_CARD_TITLE = 'text-[length:var(--fs-lg)] font-semibold tracking-tight text-ink';

/** "N/M" position counter shown in every deck card header. */
function ProblemCount({ index, count }: { index: number; count: number }) {
  return (
    <span className="text-[length:var(--fs-tight)] font-semibold tabular-nums text-ink3">
      {index + 1}/{count}
    </span>
  );
}

/** Counter + chips + title + summary header shared by the memorize/read cards. */
export function DeckCardHeader({
  block,
  problemIndex,
  problemCount,
  pattern,
  titleClassName,
}: {
  block: ProblemBlock;
  problemIndex: number;
  problemCount: number;
  pattern?: string | undefined;
  titleClassName?: string;
}) {
  const { item, plugin } = block;
  const summary = plugin?.meta.summary ?? item.summary;
  return (
    <div className="shrink-0">
      <div className="flex items-center gap-2">
        <ProblemCount index={problemIndex} count={problemCount} />
        {pattern && <PatternChip pattern={pattern} />}
        {item.difficulty && <DifficultyChip difficulty={item.difficulty} />}
      </div>
      <h2 className={cn('mt-1', DECK_CARD_TITLE, titleClassName)}>{item.title}</h2>
      <CompanyInterviewTags problem={item} compact maxVisible={2} className="mt-1.5" />
      {summary && (
        <p className="mt-0.5 text-[length:var(--fs-xs)] leading-snug text-ink3 line-clamp-2">
          {summary}
        </p>
      )}
    </div>
  );
}

/** Full-width tinted primary CTA at the bottom of a deck card. */
export function DeckCta({
  onClick,
  background,
  className,
  children,
}: {
  onClick: () => void;
  background: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center justify-center gap-2 self-stretch rounded-full px-5 py-3 text-[length:var(--fs-title)] font-semibold text-[var(--accent-contrast)] shadow-theme-md transition hover:-translate-y-0.5 hover:shadow-theme-lg',
        className,
      )}
      style={{ background }}
    >
      {children}
    </button>
  );
}

/** Secondary "Open in studio" link rendered under a card's primary CTA. */
export function OpenStudioLink({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 self-center rounded-full px-4 py-2 text-[length:var(--fs-sm)] font-medium text-ink3 hover:bg-panel2 hover:text-ink',
        className,
      )}
    >
      <LayoutGridIcon className="h-3.5 w-3.5" />
      Open in studio
    </button>
  );
}
