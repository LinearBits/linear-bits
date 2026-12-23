/**
 * The "Surprise me" roulette. The host publishes the picked game together
 * with a wall-clock `spinRevealAt` in ONE state patch (no animate-then-publish
 * race), and every client — host and guests alike — plays the same local
 * shuffle until that moment, then reveals the already-synced staged game.
 * The cycle is a pure function of wall-clock time over the shared registry
 * order, so all screens flash roughly the same sequence. Its card is the hub's
 * focus landing while it rolls, when the spin took away the focused control.
 */
import { useEffect, useState } from 'react';
import { DicesIcon } from 'lucide-react';
import { announce } from '@linearbits/sdk/ui';
import { useReducedMotion } from '../../lib/utils/useMediaQuery';
import { useArcadeStrings, useGamesLocale } from '../locale';
import { ALL_GAMES } from '../registry';
import { localizedGameMeta } from '../gameMeta';
import { gameAccentColor } from '../gamePresentation';
import { Glyph } from '../ui/gamesUi';

const CYCLE_MS = 110;

export function SpinOverlay({ revealAt }: { revealAt: number }) {
  const t = useArcadeStrings();
  const { locale } = useGamesLocale();
  const reduced = useReducedMotion();
  const [tick, setTick] = useState(0);
  const spinningLabel = t.hub.spinning;

  useEffect(() => {
    announce(spinningLabel);
  }, [spinningLabel]);

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => setTick((v) => v + 1), CYCLE_MS);
    return () => window.clearInterval(id);
  }, [reduced]);
  void tick;

  // Deterministic across clients: index derives from the shared clock.
  const index = Math.abs(Math.floor((revealAt - Date.now()) / CYCLE_MS)) % ALL_GAMES.length;
  const game = ALL_GAMES[reduced ? 0 : index] ?? ALL_GAMES[0];
  if (!game) return null;
  const color = gameAccentColor(game);
  const meta = localizedGameMeta(game, locale);

  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black/30 backdrop-blur-[3px]">
      <div
        tabIndex={-1}
        data-hub-landing=""
        className="gn-fadein flex flex-col items-center gap-3 rounded-[2rem] border border-edge bg-panel px-8 py-6 text-center shadow-[0_30px_90px_rgba(15,23,42,0.35)] outline-none"
      >
        <span className="inline-flex items-center gap-2 text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.2em] text-[var(--eg-surprise-ink)]">
          <DicesIcon
            aria-hidden="true"
            className="h-4 w-4 animate-spin motion-reduce:animate-none"
            style={{ animationDuration: '1.2s' }}
          />
          {t.hub.spinning}
        </span>
        <span
          key={reduced ? 'static' : index}
          aria-hidden="true"
          className="animate-countdown-pop grid h-20 w-20 place-items-center rounded-[1.5rem] border border-edge shadow-lg motion-reduce:animate-none"
          style={{ background: `${color}22`, color }}
        >
          <Glyph markup={game.glyph} className="h-11 w-11" />
        </span>
        <p aria-hidden="true" className="min-w-[12rem] text-sm font-black tracking-tight text-ink">
          {meta.title}
        </p>
      </div>
    </div>
  );
}
