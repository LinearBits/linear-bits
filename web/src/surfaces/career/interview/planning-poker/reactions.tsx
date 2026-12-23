import { useEffect, useRef, useState } from 'react';
import { useRoomComms } from '@/surfaces/collaboration/realtime';
import { usePrefersReducedMotion } from './chrome';

const FLOAT_MS = 2400;
const QUICK_EMOJI = ['😂', '🔥', '❤️', '👏', '😮'];

interface FloatFx {
  key: string;
  emoji: string;
  x: number;
  drift: number;
}

function hashString(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function ReactionLayer() {
  const { reactions } = useRoomComms();
  const reduced = usePrefersReducedMotion();
  const [floats, setFloats] = useState<FloatFx[]>([]);
  const seen = useRef(new Set<string>());
  const timers = useRef<number[]>([]);

  useEffect(() => {
    if (reduced) return;
    const fresh = reactions.filter((reaction) => !seen.current.has(reaction.id));
    // The room's reactions are a short TTL window and an id never re-enters it,
    // so remembering only the live ids keeps this set from growing all session.
    seen.current = new Set(reactions.map((reaction) => reaction.id));
    if (fresh.length === 0) return;
    const additions = fresh.map((reaction) => {
      const h = hashString(reaction.id);
      return {
        key: reaction.id,
        emoji: reaction.emoji,
        x: 12 + (h % 76),
        drift: ((h >> 8) % 60) - 30,
      };
    });
    setFloats((current) => [...current, ...additions].slice(-14));
    const timer = window.setTimeout(() => {
      setFloats((current) =>
        current.filter((item) => !additions.some((addition) => addition.key === item.key)),
      );
      timers.current = timers.current.filter((id) => id !== timer);
    }, FLOAT_MS);
    timers.current.push(timer);
  }, [reactions, reduced]);

  useEffect(
    () => () => {
      timers.current.forEach((id) => window.clearTimeout(id));
      timers.current = [];
    },
    [],
  );

  if (floats.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden>
      {floats.map((item) => (
        <span
          key={item.key}
          className="hub-reaction-float absolute bottom-24 text-3xl"
          style={{ left: `${item.x}%`, ['--drift' as string]: `${item.drift}px` }}
        >
          {item.emoji}
        </span>
      ))}
    </div>
  );
}

export function QuickReactionBar() {
  const { sendReaction } = useRoomComms();
  return (
    <div
      className="flex items-center gap-0.5 rounded-full border border-white/60 bg-white/75 px-1 py-0.5 shadow-lg backdrop-blur dark:border-white/10 dark:bg-slate-950/65"
      role="group"
      aria-label="Quick reactions"
    >
      {QUICK_EMOJI.map((emoji) => (
        <button
          tabIndex={0}
          key={emoji}
          type="button"
          onClick={() => sendReaction(emoji)}
          className="grid h-9 w-9 place-items-center rounded-full text-lg transition hover:bg-white dark:hover:bg-white/10"
          aria-label={emoji}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
