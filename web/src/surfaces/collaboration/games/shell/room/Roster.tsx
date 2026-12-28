import { useMemo } from 'react';
import { CrownIcon, CheckIcon, EyeIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { getArcadeStrings, useGamesLocale } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import { useRoomComms } from '@linearbits/realtime';
import { Avatar } from '../../design/components/Avatar';
import type { Peer } from '@linearbits/realtime';

/** Spectator avatars shown before the rest collapse into a "+n" chip. */
const SPECTATOR_FACES = 6;

/** The live room roster: seated players (with host / ready badges) + spectators. */
export function Roster({ compact = false }: { compact?: boolean }) {
  const { locale } = useGamesLocale();
  const t = useMemo(() => getArcadeStrings(locale), [locale]);
  const { players, spectators, self } = useGameRoom();
  const { readyIds, reactions } = useRoomComms();

  const reactionsByPeer = useMemo(() => {
    const latest = new Map<string, string>();
    for (const reaction of reactions) latest.set(reaction.fromId, reaction.emoji);
    return latest;
  }, [reactions]);

  const hiddenSpectators = spectators.length - SPECTATOR_FACES;

  return (
    <div className={cn('game-roster flex flex-col gap-3', compact && 'game-roster--compact')}>
      <div>
        {!compact ? (
          <p className="game-roster__label mb-2 text-xs font-black uppercase tracking-[0.18em] text-ink3">
            {t.room.players} · <span className="tabular-nums">{players.length}</span>
          </p>
        ) : null}
        <ul
          role="list"
          aria-label={t.room.players}
          className={cn('flex flex-wrap gap-2', compact && 'gap-1.5')}
        >
          {players.map((p) => (
            <PlayerChip
              key={p.id}
              peer={p}
              isSelf={p.id === self?.id}
              isReady={readyIds.has(p.id)}
              reaction={reactionsByPeer.get(p.id)}
              hostLabel={t.room.hostBadge}
              youLabel={t.room.youBadge}
              readyLabel={t.room.ready}
              compact={compact}
            />
          ))}
        </ul>
      </div>

      {spectators.length > 0 ? (
        <div className="game-roster__spectators flex items-center gap-2 rounded-2xl border border-edge bg-panel/65 px-3 py-2 text-ink3 shadow-sm backdrop-blur">
          <EyeIcon aria-hidden="true" className="h-3.5 w-3.5" />
          <span className="text-xs font-bold">{t.room.spectatorCount(spectators.length)}</span>
          <div aria-hidden="true" className="flex -space-x-1.5">
            {spectators.slice(0, SPECTATOR_FACES).map((s) => (
              <Avatar
                key={s.id}
                seed={s.id}
                name={s.name}
                size={20}
                className="ring-2 ring-panel"
              />
            ))}
            {hiddenSpectators > 0 ? (
              <span className="grid h-5 w-5 place-items-center rounded-full bg-ink text-[length:var(--fs-2xs)] font-black tabular-nums text-panel">
                +{hiddenSpectators}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function PlayerChip({
  peer,
  isSelf,
  isReady,
  reaction,
  hostLabel,
  youLabel,
  readyLabel,
  compact,
}: {
  peer: Peer;
  isSelf: boolean;
  isReady: boolean;
  reaction: string | undefined;
  hostLabel: string;
  youLabel: string;
  readyLabel: string;
  compact: boolean;
}) {
  const isHost = peer.role === 'host';
  return (
    <li
      className={cn(
        'game-player-chip relative inline-flex items-center gap-2 rounded-full border py-1 ps-1 pe-3 shadow-sm backdrop-blur transition motion-reduce:transition-none',
        isReady
          ? 'border-emerald-300/45 bg-emerald-100/80 text-emerald-900 dark:border-emerald-300/20 dark:bg-emerald-300/10 dark:text-emerald-100'
          : 'border-edge bg-panel/70 text-ink2',
        isSelf && 'ring-2 ring-[var(--eg-brand-line)]',
      )}
    >
      <span className="relative">
        <Avatar seed={peer.id} name={peer.name} size={compact ? 24 : 28} />
        {reaction ? (
          <span
            className="absolute -end-1 -top-2 animate-bounce text-sm drop-shadow motion-reduce:animate-none"
            aria-hidden
          >
            {reaction}
          </span>
        ) : null}
      </span>
      <span className="flex items-center gap-1 text-sm font-bold">
        {isHost ? (
          <CrownIcon role="img" className="h-3.5 w-3.5 text-amber-500" aria-label={hostLabel} />
        ) : null}
        <span className="max-w-[9rem] truncate">{peer.name}</span>
        {isSelf ? (
          <span className="text-[length:var(--fs-2xs)] font-black text-[var(--eg-brand-ink)]">
            ({youLabel})
          </span>
        ) : null}
        {isReady ? (
          <CheckIcon
            role="img"
            aria-label={readyLabel}
            className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-200"
          />
        ) : null}
      </span>
    </li>
  );
}
