import { useEffect, useState, type ReactNode } from 'react';
import { focusRing } from '@linearbits/sdk/ui';
import { LoadFailed } from '@linearbits/sdk/ui';
import { PageStack } from '@linearbits/sdk/ui';
import { RefreshButton } from '@linearbits/sdk/ui';
import { formatCount } from '@linearbits/sdk/ui';
import { cn } from '../../lib/utils/cn';
import { useArcadeStrings, useGamesLocale } from '../locale';
import { useAuth } from '../auth';
import { leaderboardGame, leaderboardGlobal, leaderboardRecent } from '../data/db';
import { buildLocalLeaderboard } from '../data/localHistory';
import { GAMES } from '../registry';
import { localizedGameMeta } from '../gameMeta';
import { Avatar } from '../ui/Avatar';
import type { LeaderboardEntry } from '../data/types';
import { EmptyState, LoadingRows, OfflineNotice, PROGRESS_ROW } from './progressParts';

type Period = 'all' | 'week' | 'today';
const PERIODS: readonly Period[] = ['all', 'week', 'today'];
const DAY_MS = 86_400_000;

function periodStart(period: Period): Date | undefined {
  return period === 'all' ? undefined : new Date(Date.now() - (period === 'week' ? 7 : 1) * DAY_MS);
}

async function loadLeaderboard(
  configured: boolean,
  period: Period,
  gameId: string | null,
): Promise<LeaderboardEntry[]> {
  const since = periodStart(period);
  if (!configured) {
    return buildLocalLeaderboard({ gameId, since }).map((row) => ({
      rank: row.rank,
      profile_id: row.name,
      display_name: row.name,
      avatar_seed: row.name,
      level: 1,
      wins: row.wins,
      losses: row.losses,
      matches_played: row.matchesPlayed,
    }));
  }
  if (!since) return gameId ? leaderboardGame(gameId) : leaderboardGlobal();
  return leaderboardRecent(since.toISOString(), gameId);
}

export function LeaderboardTab() {
  const t = useArcadeStrings();
  const { locale } = useGamesLocale();
  const { configured, loading: authLoading } = useAuth();
  const [period, setPeriod] = useState<Period>('all');
  const [gameId, setGameId] = useState<string | null>(null);
  const [rows, setRows] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const scope = `${configured}:${period}:${gameId ?? ''}`;
  const [loaded, setLoaded] = useState<{ scope: string; at: number } | null>(null);
  const updatedAt = loaded?.scope === scope ? loaded.at : null;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(null);
    loadLeaderboard(configured, period, gameId).then(
      (data) => {
        if (!alive) return;
        setRows(data);
        setLoaded({ scope, at: Date.now() });
        setLoading(false);
      },
      (error: unknown) => {
        if (!alive) return;
        setRows([]);
        setLoadError(error instanceof Error ? error.message : String(error));
        setLoading(false);
      },
    );
    return () => {
      alive = false;
    };
  }, [scope, configured, period, gameId, attempt]);

  if (authLoading) return <LoadingRows />;

  const periodLabel: Record<Period, string> = {
    all: t.leaderboard.allTime,
    week: t.leaderboard.thisWeek,
    today: t.leaderboard.today,
  };

  return (
    <PageStack tight className="game-leaderboard-tab">
      {!configured ? <OfflineNotice>{t.leaderboard.needsDatabase}</OfflineNotice> : null}
      <div className="game-leaderboard-period flex gap-1 rounded-2xl border border-edge bg-panel2 p-1 text-sm shadow-inner">
        {PERIODS.map((p) => (
          <button
            tabIndex={0}
            key={p}
            type="button"
            aria-pressed={period === p}
            onClick={() => setPeriod(p)}
            className={cn(
              focusRing,
              'game-leaderboard-period__button min-h-9 flex-1 rounded-xl font-black transition motion-reduce:transition-none',
              period === p
                ? 'bg-panel text-ink shadow-sm'
                : 'text-ink3 hover:bg-panel/70 hover:text-ink',
              period === p && 'is-active',
            )}
          >
            {periodLabel[p]}
          </button>
        ))}
      </div>

      <div
        role="group"
        aria-label={t.leaderboard.byGame}
        className="game-leaderboard-scopes flex flex-wrap gap-1.5"
      >
        <ScopeChip active={gameId === null} onClick={() => setGameId(null)}>
          {t.leaderboard.global}
        </ScopeChip>
        {GAMES.map((g) => (
          <ScopeChip key={g.id} active={gameId === g.id} onClick={() => setGameId(g.id)}>
            {localizedGameMeta(g, locale).title}
          </ScopeChip>
        ))}
      </div>

      <div className="flex justify-end">
        <RefreshButton
          loading={loading}
          onClick={() => setAttempt((n) => n + 1)}
          updatedAt={updatedAt}
          label={t.leaderboard.refresh}
          updatedLabel={t.leaderboard.updated}
          locale={locale}
        />
      </div>

      {loading ? (
        <LoadingRows rows={5} />
      ) : loadError ? (
        <LoadFailed
          title={t.leaderboard.loadError}
          error={loadError}
          retryLabel={t.status.retry}
          onRetry={() => setAttempt((n) => n + 1)}
        />
      ) : rows.length === 0 ? (
        <EmptyState>{!configured ? t.leaderboard.needsDatabase : t.leaderboard.empty}</EmptyState>
      ) : (
        <ol
          aria-label={t.leaderboard.title}
          className="game-leaderboard-list m-0 flex list-none flex-col gap-1 p-0"
        >
          {rows.map((r) => (
            <li key={r.profile_id} className={cn('game-leaderboard-row', PROGRESS_ROW)}>
              <span className="erp-num w-6 text-center text-sm font-black text-ink3">
                {formatCount(r.rank)}
              </span>
              <Avatar seed={r.avatar_seed ?? r.profile_id} name={r.display_name} size={28} />
              <span className="min-w-0 flex-1 truncate text-sm font-bold text-ink">
                {r.display_name}
              </span>
              <span className="erp-num min-w-[3ch] text-sm font-black text-[var(--eg-brand-ink)]">
                {formatCount(configured ? (r.mmr ?? r.wins ?? r.xp ?? 0) : (r.wins ?? 0))}
              </span>
            </li>
          ))}
        </ol>
      )}
    </PageStack>
  );
}

function ScopeChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        focusRing,
        'game-scope-chip min-h-8 rounded-full border px-3 py-1 text-xs font-bold transition motion-reduce:transition-none',
        active
          ? 'border-[var(--eg-brand-line)] bg-[var(--eg-brand-soft)] text-[var(--eg-brand-ink)] shadow-sm'
          : 'border-edge bg-panel/65 text-ink3 hover:bg-panel hover:text-ink',
        active && 'is-active',
      )}
    >
      {children}
    </button>
  );
}
