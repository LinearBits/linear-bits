/** The live room's roster in the desktop sidebar: who is seated, hosting, ready, or watching. */
import { useId } from 'react';
import { CheckIcon, CrownIcon, EyeIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import { useRoomComms } from '@linearbits/realtime';
import { Avatar } from '../../design/components/Avatar';

export const SIDEBAR_HEADING =
  'm-0 px-1 text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.2em] text-ink3';

export function SidebarPlayers() {
  const t = useArcadeStrings();
  const headingId = useId();
  const { players, spectators, self } = useGameRoom();
  const { readyIds } = useRoomComms();
  return (
    <section className="hub-sidebar__players" aria-labelledby={headingId}>
      <h2 id={headingId} className={cn(SIDEBAR_HEADING, 'mb-1.5')}>
        {t.room.players} · <span className="erp-num">{players.length}</span>
      </h2>
      <ul className="flex flex-col gap-1" role="list">
        {players.map((p) => (
          <li
            key={p.id}
            className="hub-sidebar__player flex min-h-9 items-center gap-2 rounded-xl px-1.5 py-1"
          >
            <Avatar seed={p.id} name={p.name} size={22} />
            <span className="min-w-0 flex-1 truncate text-xs font-bold text-ink">
              {p.name}
              {p.id === self?.id ? (
                <span className="ms-1 text-[length:var(--fs-2xs)] font-black text-[var(--eg-brand-ink)]">
                  ({t.room.youBadge})
                </span>
              ) : null}
            </span>
            {p.role === 'host' ? (
              <CrownIcon
                role="img"
                className="h-3.5 w-3.5 shrink-0 text-amber-500"
                aria-label={t.room.hostBadge}
              />
            ) : null}
            {readyIds.has(p.id) ? (
              <CheckIcon
                role="img"
                className="h-3.5 w-3.5 shrink-0 text-good"
                aria-label={t.room.ready}
              />
            ) : null}
          </li>
        ))}
      </ul>
      {spectators.length > 0 ? (
        <p className="mt-1 flex items-center gap-1.5 px-1.5 text-[length:var(--fs-2xs)] font-bold text-ink3">
          <EyeIcon aria-hidden="true" className="h-3 w-3" />{' '}
          {t.room.spectatorCount(spectators.length)}
        </p>
      ) : null}
    </section>
  );
}
