import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { XIcon, TrophyIcon, UserIcon as UserIcon, ShieldIcon } from 'lucide-react';
import { focusRing, useFocusTrap } from '@linearbits/sdk/ui';
import { LoadFailed } from '@linearbits/sdk/ui';
import { PanelBoundary } from '@linearbits/sdk/ui';
import { PageStack } from '@linearbits/sdk/ui';
import { formatCount } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings, useGamesLocale } from '../locale';
import { useAuth } from '../auth';
import {
  getGameStats,
  getMatchHistory,
  listAchievements,
  listUnlockedAchievementIds,
} from '../data/db';
import { getLocalHistory, type LocalMatchRecord } from '../data/localHistory';
import { GAMES } from '../registry';
import { localizedGameMeta } from '../gameMeta';
import { Avatar } from '../../design/components/Avatar';
import { readStorageText } from '../../store/persistence';
import { STORAGE_KEYS } from '../../store/storageKeys';
import type { Achievement, GameStats, MatchHistoryEntry } from '../data/types';
import { LeaderboardTab } from './LeaderboardTab';
import { ProfileName } from './ProfileName';
import {
  EmptyState,
  HistoryList,
  LoadingRows,
  OfflineNotice,
  PROGRESS_ROW,
  ProgressSection,
  StatCell,
} from './progressParts';

const PROFILE_CARD =
  'game-profile-card flex items-center gap-3 rounded-[1.75rem] border border-edge bg-panel/70 p-4 shadow-sm backdrop-blur';

type Tab = 'profile' | 'leaderboard';

/** A slide-over panel with the player's profile/stats and the leaderboards. */
export function ProgressOverlay({ onClose }: { onClose: () => void }) {
  const t = useArcadeStrings();
  const [tab, setTab] = useState<Tab>('profile');
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, dialogRef, { onEscape: onClose, initialFocusSelector: '[data-autofocus]' });

  return (
    <div
      className="game-progress-backdrop fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="game-progress-panel ws-scroll flex h-full w-full max-w-md flex-col overflow-y-auto border-s border-edge bg-panel shadow-[0_30px_120px_rgba(2,6,23,0.38)] [padding-top:env(safe-area-inset-top)]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t.profile.title}
      >
        <header className="game-progress-panel__header sticky top-0 z-10 flex items-center gap-1 border-b border-edge bg-panel px-3 py-2">
          <TabButton
            active={tab === 'profile'}
            onClick={() => setTab('profile')}
            icon={<UserIcon aria-hidden="true" className="h-4 w-4" />}
          >
            {t.profile.title}
          </TabButton>
          <TabButton
            active={tab === 'leaderboard'}
            onClick={() => setTab('leaderboard')}
            icon={<TrophyIcon aria-hidden="true" className="h-4 w-4" />}
          >
            {t.leaderboard.title}
          </TabButton>
          <button
            tabIndex={0}
            type="button"
            data-autofocus
            onClick={onClose}
            className={cn(
              focusRing,
              'game-progress-panel__close ms-auto grid h-10 w-10 place-items-center rounded-2xl text-ink3 transition hover:bg-panelup hover:text-ink motion-reduce:transition-none',
            )}
            aria-label={t.header.close}
          >
            <XIcon aria-hidden="true" className="h-5 w-5" />
          </button>
        </header>
        <div className="game-progress-panel__body flex-1 p-4">
          <PanelBoundary
            what={tab === 'profile' ? 'the profile' : 'the leaderboard'}
            resetKeys={[tab]}
            bare
            title={tab === 'profile' ? t.profile.loadError : t.leaderboard.loadError}
            hint=""
            retryLabel={t.status.retry}
          >
            {tab === 'profile' ? <ProfileTab /> : <LeaderboardTab />}
          </PanelBoundary>
        </div>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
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
        'game-progress-tab inline-flex min-h-10 items-center gap-1.5 rounded-2xl px-3 text-sm font-black transition motion-reduce:transition-none',
        active ? 'bg-ink text-bg shadow-sm' : 'text-ink3 hover:bg-panelup hover:text-ink',
        active && 'is-active',
      )}
    >
      {icon}
      {children}
    </button>
  );
}

function ProfileTab() {
  const { locale } = useGamesLocale();
  const t = useArcadeStrings();
  const { configured, loading: authLoading, profile, ensureSignedIn } = useAuth();
  const [stats, setStats] = useState<GameStats[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [unlocked, setUnlocked] = useState<string[]>([]);
  const [history, setHistory] = useState<MatchHistoryEntry[]>([]);
  const [localHistory, setLocalHistory] = useState<LocalMatchRecord[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const localName = readStorageText(STORAGE_KEYS.GAMES_NAME, '')?.trim() ?? '';

  const loadLocal = useCallback(() => {
    setLocalHistory(getLocalHistory(10));
  }, []);

  const load = useCallback(async () => {
    loadLocal();
    if (!configured) return;
    setStatus('loading');
    setLoadError(null);
    try {
      const id = await ensureSignedIn();
      if (id) {
        const [s, a, u, h] = await Promise.all([
          getGameStats(id),
          listAchievements(),
          listUnlockedAchievementIds(id),
          getMatchHistory(id, 10),
        ]);
        setStats(s);
        setAchievements(a);
        setUnlocked(u);
        setHistory(h);
      }
      setStatus('ready');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
      setStatus('error');
    }
  }, [configured, ensureSignedIn, loadLocal]);

  useEffect(() => {
    void load();
  }, [load]);

  if (authLoading) return <LoadingRows />;

  if (!configured) {
    const displayName = localName || t.profile.guest;
    const myRows = getLocalHistory().filter((row) => row.myName === displayName);
    const totalWins = myRows.filter((row) => row.placement === 1).length;
    const totalLosses = myRows.filter((row) => row.placement !== 1).length;

    return (
      <PageStack className="game-profile-tab">
        <OfflineNotice>{t.profile.needsDatabase}</OfflineNotice>
        <div className={PROFILE_CARD}>
          <Avatar seed={displayName} name={displayName} size={56} />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-black text-ink">{displayName}</p>
            <p className="text-xs font-medium text-ink3">{t.profile.signInHint}</p>
          </div>
        </div>

        <ProgressSection label={t.profile.stats}>
          {myRows.length === 0 ? (
            <EmptyState>{t.profile.noStats}</EmptyState>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <StatCell label={t.profile.wins} value={totalWins} tone="good" />
              <StatCell label={t.profile.losses} value={totalLosses} tone="bad" />
              <StatCell label={t.profile.played} value={myRows.length} tone="accent" />
            </div>
          )}
        </ProgressSection>

        <ProgressSection label={t.profile.history}>
          <HistoryList
            items={localHistory.map((h) => ({
              id: h.id,
              gameId: h.gameId,
              won: h.placement === 1,
            }))}
          />
        </ProgressSection>
      </PageStack>
    );
  }

  const name = profile?.display_name ?? t.profile.guest;
  const totalWins = stats.reduce((n, s) => n + s.wins, 0);
  const totalLosses = stats.reduce((n, s) => n + s.losses, 0);
  const bestStreak = stats.reduce((n, s) => Math.max(n, s.best_streak), 0);
  const loadingRemote = status === 'loading';

  return (
    <PageStack className="game-profile-tab">
      <div className={PROFILE_CARD}>
        <Avatar seed={profile?.avatar_seed ?? name} name={name} size={56} />
        <div className="min-w-0 flex-1">
          <ProfileName name={name} />
          <p className="text-xs font-medium text-ink3">
            {t.profile.level(profile?.level ?? 1)} ·{' '}
            <span className="erp-num">{formatCount(profile?.xp ?? 0)}</span> {t.profile.xpUnit}
          </p>
          {profile?.email ? (
            <p className="truncate text-xs font-medium text-ink3">{profile.email}</p>
          ) : null}
          {profile?.is_admin ? (
            <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-[var(--eg-brand-line)] bg-[var(--eg-brand-soft)] px-2 py-0.5 text-[length:var(--fs-2xs)] font-black uppercase tracking-wide text-[var(--eg-brand-ink)]">
              <ShieldIcon aria-hidden="true" className="h-3 w-3" /> {t.profile.adminBadge}
            </span>
          ) : null}
        </div>
      </div>

      {/* Aggregate stats */}
      <ProgressSection label={t.profile.stats}>
        {loadingRemote ? (
          <LoadingRows rows={1} />
        ) : status === 'error' ? (
          <LoadFailed
            title={t.profile.loadError}
            error={loadError}
            retryLabel={t.status.retry}
            onRetry={() => void load()}
          />
        ) : stats.length === 0 ? (
          <EmptyState>{t.profile.noStats}</EmptyState>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <StatCell label={t.profile.wins} value={totalWins} tone="good" />
            <StatCell label={t.profile.losses} value={totalLosses} tone="bad" />
            <StatCell label={t.profile.streak} value={bestStreak} tone="accent" />
          </div>
        )}
      </ProgressSection>

      {status === 'ready' && stats.length > 0 ? (
        <ul className="game-stat-list m-0 flex list-none flex-col gap-1.5 p-0">
          {stats.map((s) => {
            const game = GAMES.find((g) => g.id === s.game_id);
            return (
              <li key={s.game_id} className={cn('game-stat-row justify-between', PROGRESS_ROW)}>
                <span className="min-w-0 truncate font-bold text-ink">
                  {game ? localizedGameMeta(game, locale).title : s.game_id}
                </span>
                <span className="erp-num font-mono text-xs font-black text-ink3">
                  {formatCount(s.mmr)} · {formatCount(s.wins)}-{formatCount(s.losses)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}

      {/* Achievements */}
      {status === 'ready' && achievements.length > 0 ? (
        <ProgressSection
          label={
            <>
              {t.profile.achievements} · {t.profile.unlocked(unlocked.length, achievements.length)}
            </>
          }
        >
          <div className="flex flex-wrap gap-2">
            {achievements.map((a) => {
              const has = unlocked.includes(a.id);
              return (
                <span
                  key={a.id}
                  title={`${a.title} — ${a.description}`}
                  className={cn(
                    'game-achievement-chip inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold',
                    has
                      ? 'border-good/30 bg-goodbg text-good'
                      : 'border-edge bg-panel/65 text-ink3 opacity-70',
                    has && 'is-unlocked',
                  )}
                >
                  {a.title}
                </span>
              );
            })}
          </div>
        </ProgressSection>
      ) : null}

      {status === 'error' ? null : (
        <ProgressSection label={t.profile.history}>
          {loadingRemote ? (
            <LoadingRows />
          ) : (
            <HistoryList
              items={history.map((h) => ({
                id: h.id,
                gameId: h.match.game_id,
                won: h.placement === 1,
              }))}
            />
          )}
        </ProgressSection>
      )}
    </PageStack>
  );
}
