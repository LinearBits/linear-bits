import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2Icon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import { closeAudioWhenIdle, getAudioContext } from '@/lib/utils/webAudio';

type TouchVariant = 'primary' | 'ghost' | 'good' | 'bad' | 'accentSoft';
type TouchSize = 'md' | 'lg';

const TOUCH_VARIANTS: Record<TouchVariant, string> = {
  primary:
    'border-transparent bg-slate-950 text-white shadow-[0_14px_34px_rgba(15,23,42,0.2)] hover:-translate-y-0.5 hover:bg-slate-800 active:bg-slate-950 dark:bg-white dark:text-slate-950 dark:hover:bg-cyan-50',
  good: 'border-transparent bg-emerald-600 text-white shadow-[0_14px_34px_rgba(5,150,105,0.22)] hover:-translate-y-0.5 hover:bg-emerald-500 active:bg-emerald-700',
  bad: 'border-transparent bg-red-600 text-white shadow-[0_14px_34px_rgba(220,38,38,0.22)] hover:-translate-y-0.5 hover:bg-red-500 active:bg-red-700',
  accentSoft:
    'border-cyan-300/40 bg-cyan-50/85 text-cyan-800 shadow-sm hover:-translate-y-0.5 hover:border-cyan-400 dark:border-cyan-300/20 dark:bg-cyan-300/10 dark:text-cyan-100',
  ghost:
    'border-white/60 bg-white/70 text-slate-700 shadow-sm hover:-translate-y-0.5 hover:bg-white hover:text-slate-950 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white',
};

const TOUCH_SIZES: Record<TouchSize, string> = {
  md: 'min-h-10 px-4 py-2 text-sm gap-2 rounded-2xl sm:min-h-10',
  lg: 'min-h-12 px-5 py-3 text-base gap-2 rounded-2xl sm:min-h-12',
};

export function TouchButton({
  variant = 'ghost',
  size = 'md',
  icon,
  busy,
  children,
  className,
  disabled,
  ...rest
}: {
  variant?: TouchVariant;
  size?: TouchSize;
  icon?: ReactNode;
  busy?: boolean;
  children?: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      disabled={disabled || busy}
      className={cn(
        'inline-flex select-none items-center justify-center border font-black tracking-tight transition-all',
        'touch-manipulation active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50',
        TOUCH_SIZES[size],
        TOUCH_VARIANTS[variant],
        className,
      )}
      tabIndex={disabled || busy ? -1 : 0}
      {...rest}
    >
      {busy ? <Loader2Icon className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function usePrefersReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)');
}

const AUDIO_STORAGE_KEY = 'lp-poker-sound';
let cachedAudioEnabled: boolean | null = null;

export function isAudioEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (cachedAudioEnabled === null) {
    try {
      cachedAudioEnabled = localStorage.getItem(AUDIO_STORAGE_KEY) !== 'false';
    } catch {
      cachedAudioEnabled = true;
    }
  }
  return cachedAudioEnabled;
}

export function setAudioEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  cachedAudioEnabled = enabled;
  try {
    localStorage.setItem(AUDIO_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent('lp-poker-sound-change', { detail: enabled }));
}

/** Synthesize micro-audio cues with Web Audio API for rich haptic feedback. */
export function playCue(name?: string): void {
  if (!isAudioEnabled()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (name === 'tick' || name === 'pick' || name === 'countdown') {
      // Crisp tactile wooden click (480Hz -> 140Hz)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.04);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.04);
    } else if (name === 'lock') {
      // Confirmatory soft chime (587Hz -> 880Hz)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (name === 'reveal') {
      // Ascending triad shimmer: C5 (523Hz), E5 (659Hz), G5 (784Hz)
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.06);
        gain.gain.setValueAtTime(0.12, now + i * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.28);
      });
    } else if (name === 'win' || name === 'consensus') {
      // Celebration fanfare chord: G4, C5, E5, G5, C6
      [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.05);
        gain.gain.setValueAtTime(0.15, now + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.05);
        osc.stop(now + i * 0.05 + 0.45);
      });
    } else if (name === 'nudge') {
      // Friendly high bell ping (784Hz)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(783.99, now);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (name === 'timer' || name === 'alert') {
      // Soft woodblock timer alert
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }
    // The shared context closes once idle; this resets that clock past the longest cue (0.65s).
    closeAudioWhenIdle(ctx, 700);
  } catch {
    // Non-critical; ignore in headless runtimes
  }
}

const CONFETTI_COLORS = ['#0891b2', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6'];

export function Confetti({ fire, count = 28 }: { fire: boolean; count?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (!fire || reduced) return;
    const host = ref.current;
    if (!host) return;
    const pieces: HTMLSpanElement[] = [];
    for (let i = 0; i < count; i += 1) {
      const piece = document.createElement('span');
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dist = 90 + Math.random() * 120;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist - 40;
      piece.style.cssText = `position:absolute;left:50%;top:45%;width:8px;height:10px;border-radius:999px;background:${
        CONFETTI_COLORS[i % CONFETTI_COLORS.length]
      };box-shadow:0 8px 18px rgba(15,23,42,0.18);will-change:transform,opacity;`;
      host.appendChild(piece);
      pieces.push(piece);
      piece.animate(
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
    const timer = window.setTimeout(() => pieces.forEach((piece) => piece.remove()), 1600);
    return () => {
      window.clearTimeout(timer);
      pieces.forEach((piece) => piece.remove());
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

export function CountdownRing({
  progress,
  size = 44,
  stroke = 4,
  tone = 'accent',
  label,
}: {
  progress: number;
  size?: number;
  stroke?: number;
  tone?: 'accent' | 'good' | 'bad';
  label?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, progress));
  const color =
    tone === 'good'
      ? 'var(--good, #059669)'
      : tone === 'bad'
        ? 'var(--bad, #dc2626)'
        : 'var(--accent, #0891b2)';
  return (
    <span
      className="relative inline-grid place-items-center rounded-full bg-white/70 shadow-sm ring-1 ring-white/60 dark:bg-white/10 dark:ring-white/10"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90 drop-shadow-sm">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(148,163,184,0.28)"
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
          style={{ transition: 'stroke-dashoffset 0.25s linear' }}
        />
      </svg>
      {label ? (
        <span className="absolute text-xs font-black tabular-nums text-slate-950 dark:text-white">
          {label}
        </span>
      ) : null}
    </span>
  );
}
