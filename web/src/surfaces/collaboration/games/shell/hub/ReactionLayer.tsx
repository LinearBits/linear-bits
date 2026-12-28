/**
 * Flying emoji layer + one-tap quick-reaction bar. Reactions ride the
 * existing room-comms relay (`__arcade reaction`), so this is render-only —
 * every reaction (yours and peers') floats up across the hub for everyone.
 */
import { useEffect, useRef, useState } from 'react';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useReducedMotion } from '../../lib/utils/useMediaQuery';
import { useRoomComms } from '@linearbits/realtime';
import { useArcadeStrings } from '../locale';

const FLOAT_MS = 2400;
const QUICK_EMOJI = ['😂', '🔥', '❤️', '👏', '😮'];

interface FloatFx {
  key: string;
  emoji: string;
  /** Horizontal position in % — derived from the reaction id so peers roughly agree. */
  x: number;
  drift: number;
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function ReactionLayer() {
  const { reactions } = useRoomComms();
  const reduced = useReducedMotion();
  const [floats, setFloats] = useState<FloatFx[]>([]);
  const seen = useRef(new Set<string>());
  const timers = useRef<number[]>([]);

  useEffect(() => {
    if (reduced) return;
    const fresh = reactions.filter((r) => !seen.current.has(r.id));
    // The room's reactions are a short TTL window and an id never re-enters it,
    // so remembering only the live ids keeps this set from growing all session.
    seen.current = new Set(reactions.map((r) => r.id));
    if (fresh.length === 0) return;
    const additions = fresh.map((r) => {
      const h = hashString(r.id);
      return {
        key: r.id,
        emoji: r.emoji,
        x: 12 + (h % 76),
        drift: ((h >> 8) % 60) - 30,
      };
    });
    setFloats((cur) => [...cur, ...additions].slice(-14));
    // Own timer per batch — NOT the effect cleanup, which would be cancelled by
    // the next reaction within FLOAT_MS and leak every float in between.
    const timer = window.setTimeout(() => {
      setFloats((cur) => cur.filter((f) => !additions.some((a) => a.key === f.key)));
      timers.current = timers.current.filter((id) => id !== timer);
    }, FLOAT_MS);
    timers.current.push(timer);
  }, [reactions, reduced]);

  // Clear any pending removals only on unmount.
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
      {floats.map((f) => (
        <span
          key={f.key}
          className="hub-reaction-float absolute bottom-24 text-3xl"
          style={{ left: `${f.x}%`, ['--drift' as string]: `${f.drift}px` }}
        >
          {f.emoji}
        </span>
      ))}
    </div>
  );
}

/** Compact one-tap reaction pills — sits next to the chat dock. */
export function QuickReactionBar() {
  const t = useArcadeStrings();
  const { sendReaction } = useRoomComms();
  return (
    <div
      className="flex items-center gap-0.5 rounded-full border border-edge bg-panel/75 px-1 py-0.5 shadow-lg backdrop-blur"
      role="group"
      aria-label={t.hub.quickReactions}
    >
      {QUICK_EMOJI.map((e) => (
        <button
          tabIndex={0}
          key={e}
          type="button"
          onClick={() => sendReaction(e)}
          aria-label={e}
          className={cn(
            focusRing,
            'grid h-11 w-11 touch-manipulation place-items-center rounded-full text-base transition hover:bg-panelup active:scale-125 motion-reduce:transform-none motion-reduce:transition-none',
          )}
        >
          {e}
        </button>
      ))}
    </div>
  );
}
