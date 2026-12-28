/**
 * The floating controls along the top of the hub: the players stack (phones),
 * the invite toggle with its share panel, and the map's drag hint.
 */
import { QrCodeIcon, XIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings, type GameLocale } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import { Avatar } from '../../design/components/Avatar';
import { ShareRoom } from '../lobby/ShareRoom';

const FLOATING_BUTTON =
  'pointer-events-auto inline-flex min-h-10 shrink-0 touch-manipulation items-center gap-1.5 rounded-2xl border border-edge bg-panel/75 shadow-lg backdrop-blur transition motion-reduce:transition-none';

export function HubTopBar({
  showPlayersButton,
  showInvite,
  onToggleInvite,
  onShowPlayers,
  hint,
  serverHint,
  locale,
}: {
  /** Phones open the roster as a sheet from an avatar stack. */
  showPlayersButton: boolean;
  showInvite: boolean;
  onToggleInvite: () => void;
  onShowPlayers: () => void;
  /** The map's drag-to-explore hint, or null on other views. */
  hint: string | null;
  serverHint: string;
  locale: GameLocale;
}) {
  const t = useArcadeStrings();
  const { players, playerCount, room } = useGameRoom();

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3">
        {showPlayersButton ? (
          <button
            tabIndex={0}
            type="button"
            onClick={onShowPlayers}
            aria-label={t.hub.playersSheet}
            className={cn(focusRing, FLOATING_BUTTON, 'px-2')}
          >
            <span aria-hidden="true" className="flex items-center">
              {players.slice(0, 3).map((p) => (
                <span key={p.id} className="[&:not(:first-child)]:-ms-2">
                  <Avatar seed={p.id} name={p.name} size={24} />
                </span>
              ))}
            </span>
            <span aria-hidden="true" className="erp-num pe-1 text-xs font-black text-ink2">
              {playerCount}
            </span>
          </button>
        ) : (
          <span />
        )}
        {room ? (
          <button
            tabIndex={0}
            type="button"
            onClick={onToggleInvite}
            aria-expanded={showInvite}
            aria-keyshortcuts="i"
            className={cn(
              focusRing,
              FLOATING_BUTTON,
              'px-3 text-xs font-black text-ink2 hover:bg-panel hover:text-ink',
            )}
          >
            {showInvite ? (
              <XIcon aria-hidden="true" className="h-4 w-4" />
            ) : (
              <QrCodeIcon aria-hidden="true" className="h-4 w-4" />
            )}
            {showInvite ? t.hub.closeInvite : t.hub.invite}
          </button>
        ) : null}
      </div>

      {hint ? (
        <div className="pointer-events-none absolute inset-x-0 top-16 z-10 flex justify-center px-4">
          <span className="rounded-full border border-[var(--eg-brand-line)] bg-[var(--eg-brand-soft)] px-3 py-1 text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.14em] text-[var(--eg-brand-ink)] shadow-sm backdrop-blur">
            {hint}
          </span>
        </div>
      ) : null}

      {showInvite && room ? (
        <div className="absolute end-3 top-16 z-30 w-80 max-w-[calc(100%-1.5rem)]">
          <div className="rounded-[1.75rem] border border-edge bg-panel p-3 shadow-[0_24px_70px_rgba(15,23,42,0.24)] gn-fadein">
            <ShareRoom room={room} hint={serverHint} locale={locale} />
          </div>
        </div>
      ) : null}
    </>
  );
}
