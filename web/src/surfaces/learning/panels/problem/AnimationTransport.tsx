import { useCallback, useEffect, useRef, type KeyboardEvent } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
} from 'lucide-react';
import type { Player } from '@/core/usePlayer';
import { cn } from '@/lib/utils/cn';
import {
  isTransportSpaceActivator,
  resolveTransportKeyAction,
  TRANSPORT_KEYBOARD_HINT,
} from '@/lib/canvas/transportKeyboard';
import './animation-transport.css';

/** One step per ~1.1s. */
const NORMAL_SPEED = 1;
/** One step per ~2.2s, so a loop body can be read as it runs. */
const SLOW_SPEED = 0.5;
const PACE_KEY = 'learn.animPace';

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function storedPace(): 'slow' | 'normal' | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const value = sessionStorage.getItem(PACE_KEY);
    return value === 'slow' || value === 'normal' ? value : null;
  } catch {
    return null;
  }
}

function rememberPace(pace: 'slow' | 'normal') {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(PACE_KEY, pace);
  } catch {
    // Private browsing can reject storage; the button still changes this player.
  }
}

/**
 * Prev / play / next / restart for an animation player.
 *
 * The step readout counts moves, not frames: frame 0 is the setup the learner
 * starts from, so a 7-frame walk is "step 0 / 6".
 */
export function AnimationTransport({
  player,
  noun = 'animation',
  compact = false,
  className,
}: {
  player: Player;
  /** Names the thing being played in the button / toolbar labels. */
  noun?: string;
  compact?: boolean;
  className?: string;
}) {
  const last = Math.max(0, player.total - 1);
  const slow = player.speed < 1;
  const restored = useRef(false);

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    if (storedPace() === 'slow') player.setSpeed(SLOW_SPEED);
  }, [player]);

  const choosePace = (pace: 'slow' | 'normal') => {
    rememberPace(pace);
    player.setSpeed(pace === 'slow' ? SLOW_SPEED : NORMAL_SPEED);
  };

  // The same ←/→/Space/Home/End contract as the studio's transport.
  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const action = resolveTransportKeyAction(event.key, {
        spaceOnActivator: isTransportSpaceActivator(event.target),
      });
      if (action === 'none') return;
      event.preventDefault();
      event.stopPropagation();
      if (action === 'prev') player.prev();
      else if (action === 'next') player.next();
      else if (action === 'toggle-play') player.togglePlay();
      else if (action === 'first') player.goTo(0);
      else if (action === 'last') player.goTo(Math.max(0, player.total - 1));
    },
    [player],
  );

  return (
    <div
      className={cn('anim-transport', compact && 'anim-transport--compact', className)}
      role="toolbar"
      aria-label={`${capitalize(noun)} transport. ${TRANSPORT_KEYBOARD_HINT}`}
      onKeyDown={onKeyDown}
    >
      <button
        tabIndex={0}
        type="button"
        className="anim-transport__btn"
        aria-label="Previous step"
        disabled={player.index <= 0}
        onClick={player.prev}
      >
        <ChevronLeftIcon aria-hidden />
      </button>
      <button
        tabIndex={0}
        type="button"
        className="anim-transport__btn anim-transport__btn--play"
        aria-label={`${player.isPlaying ? 'Pause' : 'Play'} ${noun}`}
        aria-pressed={player.isPlaying}
        disabled={last === 0}
        onClick={player.togglePlay}
      >
        {player.isPlaying ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
      </button>
      <button
        tabIndex={0}
        type="button"
        className="anim-transport__btn"
        aria-label="Next step"
        disabled={player.index >= last}
        onClick={player.next}
      >
        <ChevronRightIcon aria-hidden />
      </button>
      <button
        tabIndex={0}
        type="button"
        className="anim-transport__btn"
        aria-label={`Restart ${noun}`}
        disabled={player.index === 0 && !player.isPlaying}
        onClick={player.reset}
      >
        <RotateCcwIcon aria-hidden />
      </button>
      <div className="anim-transport__pace" role="group" aria-label="Playback pace">
        <button
          tabIndex={0}
          type="button"
          aria-pressed={!slow}
          onClick={() => choosePace('normal')}
        >
          Normal
        </button>
        <button tabIndex={0} type="button" aria-pressed={slow} onClick={() => choosePace('slow')}>
          Slow
        </button>
      </div>
      <span className="anim-transport__count">
        step {player.index} / {last}
      </span>
    </div>
  );
}
