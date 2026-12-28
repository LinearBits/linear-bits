import { useEffect, useRef } from 'react';
import { cn } from '@linearbits/shared/ui/cn';
import { usePrefersReducedMotion } from './hooks';

/**
 * A one-shot confetti burst rendered as an absolutely-positioned overlay.
 * Uses the Web Animations API (so it needs no CSS keyframes) and is a no-op
 * when the user prefers reduced motion.
 */
const CONFETTI_COLORS = ['#0891b2', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6'];

export function Confetti({ fire, count = 28 }: { fire: boolean; count?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (!fire || reduced) return;
    const host = ref.current;
    if (!host) return;
    const pieces: HTMLSpanElement[] = [];
    for (let i = 0; i < count; i++) {
      const s = document.createElement('span');
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dist = 90 + Math.random() * 120;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist - 40;
      s.style.cssText = `position:absolute;left:50%;top:45%;width:8px;height:10px;border-radius:999px;background:${
        CONFETTI_COLORS[i % CONFETTI_COLORS.length]
      };box-shadow:0 8px 18px rgba(15,23,42,0.18);will-change:transform,opacity;`;
      host.appendChild(s);
      pieces.push(s);
      s.animate(
        [
          { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
          {
            transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 160}px)) rotate(${
              Math.random() * 720 - 360
            }deg)`,
            opacity: 0,
          },
        ],
        {
          duration: 900 + Math.random() * 500,
          easing: 'cubic-bezier(0.2,0.6,0.2,1)',
          fill: 'forwards',
        },
      );
    }
    const timer = setTimeout(() => pieces.forEach((p) => p.remove()), 1600);
    return () => {
      clearTimeout(timer);
      pieces.forEach((p) => p.remove());
    };
  }, [fire, reduced, count]);

  return (
    <div
      ref={ref}
      className="pointer-events-none absolute inset-0 z-30 overflow-visible"
      aria-hidden
    />
  );
}

/**
 * Circular countdown / turn-timer ring. `progress` is the fraction remaining
 * (1 → full, 0 → empty). The parent drives it each tick.
 */
export function CountdownRing({
  progress,
  size = 44,
  stroke = 4,
  tone = 'accent',
  label,
  labelClassName = 'text-xs',
}: {
  progress: number;
  size?: number;
  stroke?: number;
  tone?: 'accent' | 'good' | 'bad';
  label?: string;
  labelClassName?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, progress));
  const color = tone === 'good' ? 'var(--good)' : tone === 'bad' ? 'var(--bad)' : 'var(--accent)';
  return (
    <span
      className="relative inline-grid place-items-center rounded-full bg-panel/70 shadow-sm ring-1 ring-edge"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} aria-hidden="true" className="-rotate-90 drop-shadow-sm">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          className="stroke-ink3/30"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          className="transition-[stroke-dashoffset] duration-250 ease-linear motion-reduce:transition-none"
        />
      </svg>
      {label ? (
        <span className={cn('absolute font-black tabular-nums text-ink', labelClassName)}>
          {label}
        </span>
      ) : null}
    </span>
  );
}
