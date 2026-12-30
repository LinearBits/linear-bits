import { safeLocal } from '@/lib/persistence/safeStorage';
import { useId, useMemo, useState } from 'react';
import { ChevronDownIcon, StarIcon, TrophyIcon } from 'lucide-react';
import { ProgressRingSvg } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import type { DojoGameMeta } from '@/content/dojo/dojoRegistry';
import { rankDeviceLeaderboard } from './browse';
import type { DojoGameStats } from './useDojoHubStats';

const DOJO_LB_OPEN_KEY = 'lb:dojo-lb-open';

function readDojoLeaderboardOpen(): boolean {
  return safeLocal.getItem(DOJO_LB_OPEN_KEY) === '1';
}

/** This-device weekly ranking by module completion % (anonymous-friendly, collapsed by default). */
export function DojoDeviceLeaderboard({
  byGame,
  games,
  onPlay,
}: {
  byGame: Record<string, DojoGameStats>;
  games: readonly DojoGameMeta[];
  onPlay: (gameId: string) => void;
}) {
  const listId = useId();
  const ranked = useMemo(() => rankDeviceLeaderboard(games, byGame), [byGame, games]);
  const [open, setOpen] = useState<boolean>(readDojoLeaderboardOpen);
  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    safeLocal.setItem(DOJO_LB_OPEN_KEY, next ? '1' : '0');
  };

  if (!ranked.length) return null;
  const leader = ranked[0]!;

  return (
    <section
      className="mb-3 rounded-xl border border-edge bg-panel px-2.5 py-2 shadow-theme-sm"
      aria-label="This device leaderboard"
    >
      <h2>
        <button
          tabIndex={0}
          type="button"
          onClick={toggleOpen}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          className="flex w-full items-center gap-2 rounded-md text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11"
        >
          <TrophyIcon className="h-3.5 w-3.5 shrink-0 text-warn" aria-hidden />
          <span className="text-xs font-semibold text-ink">This device</span>
          {!open ? (
            <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 truncate text-2xs text-ink3 tabular-nums">
              <span>· #1 {leader.title}</span>
              <ProgressRingSvg value={leader.pct} max={100} size={16} strokeWidth={2} tone="good" />
              <span>{leader.pct}%</span>
            </span>
          ) : (
            <span className="flex-1 text-2xs text-ink3">ranked by module completion %</span>
          )}
          <ChevronDownIcon
            className={cn(
              'size-3.5 shrink-0 text-ink3 transition-transform motion-reduce:transition-none',
              !open && '-rotate-90',
            )}
            aria-hidden="true"
          />
        </button>
      </h2>
      {open ? (
        <ol id={listId} className="mt-1.5 flex flex-col gap-0.5">
          {ranked.map((row, i) => (
            <li
              key={row.id}
              className="flex items-center gap-2 rounded-lg px-2 py-1 text-[length:var(--fs-2xs)] tabular-nums"
            >
              <span className="w-4 shrink-0 font-semibold text-ink3">{i + 1}</span>
              <button
                tabIndex={0}
                type="button"
                onClick={() => onPlay(row.id)}
                className="min-w-0 flex-1 truncate text-start font-medium text-ink hover:text-accent focus-visible:outline-2 focus-visible:outline-accent pointer-coarse:min-h-11"
                aria-label={`Play ${row.title}`}
              >
                {row.title}
              </button>
              <ProgressRingSvg
                value={row.pct}
                max={100}
                size={16}
                strokeWidth={2}
                tone={row.pct >= 80 ? 'good' : 'accent'}
              />
              <span className="flex items-center gap-1 text-ink3">
                <StarIcon className="h-3 w-3 fill-current text-warn" aria-hidden />
                {row.stars}
              </span>
              <span className="w-10 text-right font-semibold text-ink">{row.pct}%</span>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
