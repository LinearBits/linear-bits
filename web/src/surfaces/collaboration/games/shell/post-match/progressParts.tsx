import { useId, type ReactNode } from 'react';
import { Skeleton } from '@linearbits/sdk/ui';
import { formatCount } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings, useGamesLocale } from '../locale';
import { ALL_GAMES } from '../registry';
import { localizedGameMeta } from '../gameMeta';

/** Building blocks shared by the profile and leaderboard tabs. */

/** The glass row the stat, history, and leaderboard lists share. */
export const PROGRESS_ROW =
  'flex items-center gap-3 rounded-2xl border border-edge bg-panel/65 px-3 py-2 text-sm shadow-sm';

export function ProgressSection({ label, children }: { label: ReactNode; children: ReactNode }) {
  const headingId = useId();
  return (
    <section className="game-progress-section" aria-labelledby={headingId}>
      <h2
        id={headingId}
        className="game-progress-section__label m-0 mb-2 text-xs font-black uppercase tracking-[0.18em] text-ink3"
      >
        {label}
      </h2>
      {children}
    </section>
  );
}

export function StatCell({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'good' | 'bad' | 'accent';
}) {
  return (
    <div className="game-stat-cell rounded-[1.35rem] border border-edge bg-panel/70 p-3 text-center shadow-sm backdrop-blur">
      <div
        className={cn(
          'erp-num text-center text-2xl font-black',
          tone === 'good' && 'text-good',
          tone === 'bad' && 'text-bad',
          tone === 'accent' && 'text-[var(--eg-brand-ink)]',
        )}
      >
        {formatCount(value)}
      </div>
      <div className="text-[length:var(--fs-tight)] font-black uppercase tracking-wide text-ink3">
        {label}
      </div>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-edge2 bg-panel/45 px-3 py-4 text-center text-sm font-semibold text-ink3">
      {children}
    </p>
  );
}

/** The amber note shown when progress only lives on this device. */
export function OfflineNotice({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-warn/40 bg-warnbg px-3 py-2.5 text-sm font-semibold text-warn">
      {children}
    </div>
  );
}

/** Placeholder rows shaped like the list that is loading. */
export function LoadingRows({ rows = 3 }: { rows?: number }) {
  const t = useArcadeStrings();
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-1.5 py-1">
      <span className="sr-only">{t.status.loading}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-10 rounded-2xl" />
      ))}
    </div>
  );
}

interface HistoryItem {
  readonly id: string;
  readonly gameId: string;
  readonly won: boolean;
}

/** Recent matches, newest first, each marked won or lost. */
export function HistoryList({ items }: { items: readonly HistoryItem[] }) {
  const t = useArcadeStrings();
  const { locale } = useGamesLocale();
  if (items.length === 0) return <EmptyState>{t.profile.noHistory}</EmptyState>;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {items.map((item) => {
        const game = ALL_GAMES.find((g) => g.id === item.gameId);
        return (
          <li key={item.id} className={cn('game-history-row justify-between', PROGRESS_ROW)}>
            <span className="min-w-0 truncate font-semibold text-ink2">
              {game ? localizedGameMeta(game, locale).title : item.gameId}
            </span>
            <span
              className={cn(
                'shrink-0 text-end',
                item.won ? 'font-black text-good' : 'font-semibold text-ink3',
              )}
            >
              {item.won ? t.profile.won : t.profile.lost}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
