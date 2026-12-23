import { memo, type CSSProperties } from 'react';
import { Gamepad2Icon, StarIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { getDojoGameDefinition } from '@/content/dojo/dojoRegistry';
import {
  dojoCompletedCount,
  dojoScopedStarTotal,
  getDojoProgressStore,
} from '@/store/dojo/dojoProgress';
import { openDojo } from '@/store/dojo/dojoDialogStore';
import type { ArcadeStage, FeaturedGame } from './arcadeContent';
import { useArcadeGlow } from './useArcadeGlow';

const PINCER_BARS = [24, 34, 42, 54, 62, 70, 78, 86, 94];
const FLOOD_COLS = 9;
const FLOOD_ROWS = 5;
const FLOOD_ORIGIN = { col: 4, row: 2 };
// A fixed coastline keeps the stage identical on every render and on the server.
const FLOOD_WALLS = new Set(['1-1', '2-1', '6-3', '7-3', '7-0', '0-4', '3-4']);
const FORGE_DP = ['0', '1', '1', '2', '2', '1', '2', '2'];

function PincerStage() {
  return (
    <div className="arcade-stage arcade-stage--pincer">
      {PINCER_BARS.map((height, index) => (
        <i
          key={index}
          style={{ '--h': `${height}%`, '--i': index } as CSSProperties}
          data-pointer={index === 1 ? 'left' : index === 7 ? 'right' : undefined}
        />
      ))}
      <span className="arcade-stage__span" />
    </div>
  );
}

function FloodStage() {
  const cells = [];
  for (let row = 0; row < FLOOD_ROWS; row += 1) {
    for (let col = 0; col < FLOOD_COLS; col += 1) {
      const wall = FLOOD_WALLS.has(`${col}-${row}`);
      const distance = Math.abs(col - FLOOD_ORIGIN.col) + Math.abs(row - FLOOD_ORIGIN.row);
      cells.push(
        <i
          key={`${col}-${row}`}
          data-wall={wall ? 'true' : undefined}
          data-origin={distance === 0 ? 'true' : undefined}
          style={{ '--d': distance } as CSSProperties}
        />,
      );
    }
  }
  return <div className="arcade-stage arcade-stage--flood">{cells}</div>;
}

function ForgeStage() {
  return (
    <div className="arcade-stage arcade-stage--forge">
      <div className="arcade-stage__coins">
        {[1, 2, 5].map((coin) => (
          <b key={coin}>{coin}</b>
        ))}
      </div>
      <div className="arcade-stage__dp">
        {FORGE_DP.map((value, index) => (
          <span key={index} style={{ '--i': index } as CSSProperties}>
            <small>{index}</small>
            {value}
          </span>
        ))}
      </div>
    </div>
  );
}

const STAGES: Record<ArcadeStage, () => React.JSX.Element> = {
  pincer: PincerStage,
  flood: FloodStage,
  forge: ForgeStage,
};

/**
 * A playable arcade card: the game's own gradient, a mini stage that
 * animates on hover, and its real level progress from the dojo store. The
 * click opens the shared dojo dialog over /learn — the dialog owns every plan
 * and catalog wall, so the card never promises access it cannot give.
 */
export const ArcadeGameCard = memo(function ArcadeGameCard({ game }: { game: FeaturedGame }) {
  const runtime = useAppRuntime();
  const definition = getDojoGameDefinition(game.gameId);
  const progress = getDojoProgressStore(game.gameId, runtime).use();
  const onPointerMove = useArcadeGlow();
  if (!definition) return null;

  const total = definition.levelIds.length;
  const completed = dojoCompletedCount(definition.levelIds, progress);
  const stars = dojoScopedStarTotal(definition.levelIds, progress);
  const Icon = definition.icon ?? Gamepad2Icon;
  const Stage = STAGES[game.stage];
  const started = completed > 0;
  const tone = { '--g1': definition.c1, '--g2': definition.c2 } as CSSProperties;

  return (
    <button
      tabIndex={0}
      type="button"
      className="arcade-card arcade-game"
      style={tone}
      onPointerMove={onPointerMove}
      aria-label={`Play ${definition.title} — ${definition.concept}, ${completed} of ${total} levels cleared`}
      onClick={() =>
        openDojo(
          {
            gameId: definition.id,
            identity: {
              title: definition.title,
              concept: definition.concept,
              c1: definition.c1,
              c2: definition.c2,
            },
          },
          runtime,
        )
      }
    >
      <span className="arcade-game__stage" aria-hidden="true">
        <Stage />
      </span>
      <span className="arcade-game__body">
        <span className="arcade-game__top">
          <span className="arcade-game__icon" aria-hidden="true">
            <Icon />
          </span>
          <span className="arcade-game__title">{definition.title}</span>
          <span className="arcade-pill">{definition.concept}</span>
        </span>
        <span className="arcade-game__tagline">{game.goal}</span>
        <span className="arcade-game__foot">
          <span
            className="arcade-game__pips"
            aria-hidden="true"
            title={`${completed} of ${total} levels cleared`}
          >
            {Array.from({ length: Math.min(total, 12) }, (_, index) => (
              <i key={index} data-done={index < completed ? 'true' : undefined} />
            ))}
          </span>
          <span className="arcade-game__meta" title="Up to 3 stars per level">
            <StarIcon aria-hidden="true" /> {stars}/{total * 3}
          </span>
          <span className="arcade-game__cta" aria-hidden="true">
            {started ? 'Continue' : 'Play'}
          </span>
        </span>
      </span>
    </button>
  );
});
