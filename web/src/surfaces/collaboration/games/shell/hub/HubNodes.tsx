/**
 * Custom xyflow nodes for the games hub: rich game cards and the floating
 * category island labels. Nodes are never draggable/selectable — the card
 * itself is a real <button> so taps activate and drags fall through to pan.
 */
import type { CSSProperties } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings, useGamesLocale } from '../locale';
import { getGame } from '../registry';
import { gameCapacity, type GameCategory } from '../types';
import { localizedGameMeta } from '../gameMeta';
import { gameAccentColor, gameEmoji } from '../gamePresentation';
import { CategoryBadge } from '../ui/gamesUi';
import { GameArt } from './gameArt';
import { VotesBadge, WatcherDots } from './gameCard';
import type { HubWatcher } from './hubPresence';

export interface HubGameData extends Record<string, unknown> {
  gameId: string;
  /** The room can stage this game now (its player ceiling is not exceeded). */
  canOpen: boolean;
  /** This game is staged as the room's next match. */
  selected: boolean;
  /** Someone just suggested this game — pulse it. */
  hot: boolean;
  /** Another game is staged — fade back. */
  dim: boolean;
  /** Host-aggregated suggestion votes for this game. */
  votes: number;
  /** Peers currently browsing this card in their swipe deck. */
  watchers: HubWatcher[];
  onActivate: (gameId: string) => void;
}

interface HubIslandData extends Record<string, unknown> {
  category: GameCategory;
  width: number;
}

type HubGameNodeType = Node<HubGameData, 'hubGame'>;
type HubIslandNodeType = Node<HubIslandData, 'hubIsland'>;

export function HubGameNode({ data }: NodeProps<HubGameNodeType>) {
  const { locale } = useGamesLocale();
  const t = useArcadeStrings();
  const game = getGame(data.gameId);
  if (!game) return null;

  const meta = localizedGameMeta(game, locale);
  const cap = gameCapacity(game);
  const color = gameAccentColor(game);
  const paceLabel =
    game.pace === 'turns' ? `🔄 ${t.picker.paceTurns}` : `⚡ ${t.picker.paceTogether}`;

  return (
    <div
      className={cn(
        'hub-card relative h-full w-full rounded-[1.5rem] transition-opacity duration-300 motion-reduce:transition-none',
        data.hot && 'hub-card-hot',
        data.dim && !data.selected && 'opacity-35',
      )}
      style={{ '--hub-accent': color } as CSSProperties}
    >
      <button
        tabIndex={!data.canOpen ? -1 : 0}
        type="button"
        disabled={!data.canOpen}
        onClick={() => data.onActivate(data.gameId)}
        data-game-action={data.gameId}
        aria-label={meta.title}
        aria-pressed={data.selected}
        className={cn(
          // pointer-events-auto: the node wrapper is pointer-events:none (non-
          // interactive node), so taps opt back in here while drags still pan.
          'group pointer-events-auto flex h-full w-full touch-manipulation flex-col overflow-hidden rounded-[1.5rem] border bg-panel/85 text-start shadow-[0_16px_44px_rgba(15,23,42,0.12)] backdrop-blur transition-all motion-reduce:transition-none',
          data.canOpen
            ? 'hover:-translate-y-1 hover:shadow-[0_22px_54px_rgba(15,23,42,0.18)] active:scale-[0.98] motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100'
            : 'opacity-50 grayscale',
          data.selected && 'ring-4 ring-offset-0',
        )}
        style={{
          borderColor: data.canOpen ? `${color}44` : 'rgba(148,163,184,0.32)',
          ...(data.selected ? ({ '--tw-ring-color': `${color}55` } as CSSProperties) : undefined),
        }}
      >
        {/* Hero art with the title laid over it. */}
        <span className="relative block h-[46%] min-h-[82px] w-full shrink-0 overflow-hidden">
          <GameArt
            gameId={game.id}
            animated={false}
            className="absolute inset-0 h-full w-full transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 block h-2/3 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-1.5 p-2.5">
            <span className="line-clamp-1 text-base font-black leading-none tracking-tight text-white drop-shadow-md">
              {meta.title}
            </span>
            <span
              aria-hidden="true"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-white/90 text-base shadow-md"
            >
              {gameEmoji(game.id)}
            </span>
          </span>
        </span>

        {/* Body. */}
        <span className="flex min-h-0 flex-1 flex-col justify-between gap-1.5 px-3 py-2.5">
          <span className="line-clamp-2 text-[length:var(--fs-2xs)] font-medium leading-snug text-ink3">
            {meta.tagline}
          </span>
          <span className="flex flex-wrap items-center gap-1">
            {game.category ? <CategoryBadge category={game.category} /> : null}
            <span className="inline-flex items-center gap-1 rounded-full bg-panelup px-2 py-0.5 text-[length:var(--fs-2xs)] font-black uppercase tracking-wide text-ink3">
              {t.picker.playerRange(cap.min, cap.max)}
              <span aria-hidden="true" className="text-ink3/50">
                ·
              </span>
              {game.minutes}
              <span aria-hidden="true" className="text-ink3/50">
                ·
              </span>
              {paceLabel}
            </span>
          </span>
        </span>
      </button>

      {data.selected ? (
        <span
          className="pointer-events-none absolute -top-3 start-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-1 text-[length:var(--fs-2xs)] font-black uppercase tracking-widest text-white shadow-lg rtl:translate-x-1/2"
          style={{ background: color }}
        >
          {t.hub.stagedGame}
        </span>
      ) : null}

      {data.votes > 0 ? (
        <VotesBadge
          votes={data.votes}
          label={t.hub.votes(data.votes)}
          className="pointer-events-none absolute -top-2 start-3 z-10 inline-flex items-center gap-1 bg-ink px-2 py-0.5 text-[length:var(--fs-2xs)] text-bg shadow-md"
        />
      ) : null}

      {data.watchers.length > 0 ? (
        <WatcherDots
          watchers={data.watchers}
          label={t.hub.watching(data.watchers.length)}
          size="md"
          className="pointer-events-none absolute -bottom-2.5 start-1/2 z-10 -translate-x-1/2 rounded-full border border-edge bg-panel/90 px-1 py-0.5 shadow-md backdrop-blur rtl:translate-x-1/2"
        >
          {data.watchers.length > 3 ? (
            <span
              aria-hidden="true"
              className="erp-num ms-0.5 pe-1 text-[9px] font-black text-ink3"
            >
              +{data.watchers.length - 3}
            </span>
          ) : null}
        </WatcherDots>
      ) : null}
    </div>
  );
}

const ISLAND_LABEL_KEY: Record<GameCategory, 'filterCouple' | 'filterParty' | 'filterBoard'> = {
  couple: 'filterCouple',
  party: 'filterParty',
  board: 'filterBoard',
};

export function HubIslandNode({ data }: NodeProps<HubIslandNodeType>) {
  const t = useArcadeStrings();
  return (
    <div
      className="pointer-events-none flex items-center gap-3"
      style={{ width: data.width }}
      aria-hidden
    >
      <span className="whitespace-nowrap rounded-full border border-edge bg-panel/70 px-3 py-1 text-xs font-black uppercase tracking-[0.2em] text-ink2 shadow-sm backdrop-blur">
        {t.picker[ISLAND_LABEL_KEY[data.category]]}
      </span>
      <span className="h-px min-w-0 flex-1 bg-gradient-to-r from-edge2 to-transparent rtl:bg-gradient-to-l" />
    </div>
  );
}
