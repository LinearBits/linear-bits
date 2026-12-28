import {
  useMemo,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from 'react';
import { Loader2Icon } from 'lucide-react';
import { sanitizeSvg } from '@linearbits/shared/ui/sanitizeSvg';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../locale';

/** Inner-SVG mnemonic glyph, drawn the same way the topic board / landing draw it. */
export function Glyph({ markup, className }: { markup: string; className?: string }) {
  const safeMarkup = useMemo(() => sanitizeSvg(markup), [markup]);
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      dangerouslySetInnerHTML={{ __html: safeMarkup }}
    />
  );
}

type TouchVariant = 'primary' | 'ghost' | 'good' | 'bad' | 'accentSoft';
type TouchSize = 'md' | 'lg';

const TOUCH_VARIANTS: Record<TouchVariant, string> = {
  primary:
    'border-transparent bg-ink text-bg shadow-[0_14px_34px_rgba(15,23,42,0.2)] hover:bg-ink/85 active:bg-ink',
  good: 'border-transparent bg-good text-good-foreground shadow-[0_14px_34px_rgba(5,150,105,0.22)] hover:bg-good/90',
  bad: 'border-transparent bg-bad text-bad-foreground shadow-[0_14px_34px_rgba(220,38,38,0.22)] hover:bg-bad/90',
  accentSoft:
    'border-[var(--eg-brand-line)] bg-[var(--eg-brand-soft)] text-[var(--eg-brand-ink)] shadow-sm hover:border-[var(--eg-brand)]',
  ghost: 'border-edge bg-panel/70 text-ink2 shadow-sm hover:bg-panel hover:text-ink',
};

const TOUCH_SIZES: Record<TouchSize, string> = {
  md: 'min-h-10 px-4 py-2 text-sm gap-2 rounded-2xl sm:min-h-10',
  lg: 'min-h-12 px-5 py-3 text-base gap-2 rounded-2xl sm:min-h-12',
};

/** A large, finger-friendly button. Defaults are sized for phones and iPads. */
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
  ref?: Ref<HTMLButtonElement> | undefined;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cn(
        focusRing,
        'inline-flex select-none items-center justify-center border font-black tracking-tight transition-all hover:-translate-y-0.5',
        'touch-manipulation active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50',
        'motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100',
        TOUCH_SIZES[size],
        TOUCH_VARIANTS[variant],
        className,
      )}
      tabIndex={disabled || busy ? -1 : 0}
      {...rest}
    >
      {busy ? <Loader2Icon aria-hidden="true" className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

/** A big selectable tile — the workhorse for choice-based games (RPS, Mind Meld). */
export function ChoiceCard({
  selected,
  disabled,
  onClick,
  accent,
  className,
  children,
}: {
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  accent?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={accent ? ({ '--accent': accent } as CSSProperties) : undefined}
      className={cn(
        focusRing,
        'flex min-h-[4.25rem] select-none flex-col items-center justify-center gap-1 rounded-2xl border p-2.5 text-center shadow-sm backdrop-blur',
        'transition-all touch-manipulation active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40',
        'motion-reduce:transition-none motion-reduce:active:scale-100',
        selected
          ? 'border-[var(--eg-brand-line)] bg-[var(--eg-brand-soft)] text-[var(--eg-brand-ink)] shadow-[0_0_0_2px_rgba(34,211,238,0.14),0_16px_34px_rgba(8,145,178,0.16)]'
          : 'border-edge bg-panel/70 text-ink hover:-translate-y-0.5 hover:border-[var(--eg-brand-line)] hover:bg-panel motion-reduce:hover:translate-y-0',
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Whose turn / together banner. */
export function TurnBadge({
  tone = 'wait',
  children,
}: {
  tone?: 'you' | 'peer' | 'wait';
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[length:var(--fs-2xs)] font-black uppercase tracking-wide ring-1 ring-inset',
        tone === 'you' &&
          'bg-[var(--eg-brand-soft)] text-[var(--eg-brand-ink)] ring-[var(--eg-brand-line)]',
        tone === 'peer' && 'bg-panel/70 text-ink2 ring-edge',
        tone === 'wait' && 'bg-panel2 text-ink3 ring-edge',
      )}
    >
      {children}
    </span>
  );
}

/** End-of-round outcome banner — includes a subtle confetti sparkle on win. */
export function ResultBanner({
  tone,
  title,
  detail,
}: {
  tone: 'win' | 'lose' | 'draw';
  title: string;
  detail?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border p-3 text-center shadow-sm backdrop-blur',
        tone === 'win' &&
          'border-good/40 bg-goodbg text-good shadow-[0_14px_38px_rgba(5,150,105,0.14)]',
        tone === 'lose' && 'border-bad/40 bg-badbg text-bad',
        tone === 'draw' && 'border-edge bg-panel/70 text-ink2',
      )}
    >
      {tone === 'win' && <ConfettiSparkle />}
      <div className="relative text-base font-black tracking-tight">{title}</div>
      {detail ? <div className="relative mt-1 text-xs font-medium opacity-90">{detail}</div> : null}
    </div>
  );
}

/** Shown inside a game while the peer is momentarily gone. */
export function WaitingForPeer({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-2 rounded-2xl border border-edge bg-panel/65 py-6 text-center text-ink3 shadow-sm backdrop-blur"
    >
      <Loader2Icon aria-hidden="true" className="h-5 w-5 animate-spin text-[var(--eg-brand-ink)]" />
      <p className="max-w-xs text-xs font-semibold">{message}</p>
    </div>
  );
}

/** A vertical stack of game content, centered and width-capped for readability. */
export function GameBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('mx-auto flex w-full max-w-md flex-col gap-3', className)}>{children}</div>
  );
}

/** Vibrant bordered play surface — shared arena chrome for in-game phases. */
export function GameArena({
  children,
  className,
  accent,
}: {
  children: ReactNode;
  className?: string;
  accent?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2.5 rounded-[1.5rem] border border-edge bg-gradient-to-b from-panel/90 to-panel/60 p-3 shadow-[0_18px_58px_rgba(15,23,42,0.1)] backdrop-blur',
        className,
      )}
      style={
        accent
          ? ({
              borderColor: `${accent}44`,
              boxShadow: `0 18px 58px -22px ${accent}`,
            } as CSSProperties)
          : undefined
      }
    >
      {children}
    </div>
  );
}

/** Small pill badge for the couple / party / board category. */
export function CategoryBadge({ category }: { category: 'couple' | 'party' | 'board' }) {
  const t = useArcadeStrings();
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[length:var(--fs-2xs)] font-black',
        category === 'couple' &&
          'border-pink-300/35 bg-pink-50/85 text-pink-700 dark:border-pink-300/20 dark:bg-pink-300/10 dark:text-pink-100',
        category === 'party' &&
          'border-amber-300/35 bg-amber-50/85 text-amber-800 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-100',
        category === 'board' &&
          'border-sky-300/35 bg-sky-50/85 text-sky-700 dark:border-sky-300/20 dark:bg-sky-300/10 dark:text-sky-100',
      )}
    >
      {category === 'couple'
        ? t.picker.categoryCouple
        : category === 'party'
          ? t.picker.categoryParty
          : t.picker.categoryBoard}
    </span>
  );
}

/** Round counter + dot progress — shared across simultaneous-pick games. */
export function RoundProgress({
  current,
  total,
  badge,
}: {
  current: number;
  total: number;
  badge?: ReactNode;
}) {
  return (
    <div className="game-round-progress flex flex-col items-center gap-1.5">
      <div className="flex items-center gap-2">
        <span className="game-round-progress__count rounded-full bg-panel2 px-2 py-1 font-mono text-xs font-black tabular-nums text-ink2">
          {current} / {total}
        </span>
        {badge}
      </div>
      <div className="game-round-progress__dots flex flex-wrap justify-center gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn(
              'h-1.5 w-4 rounded-full transition-colors motion-reduce:transition-none',
              i < current - 1
                ? 'bg-[var(--eg-brand-ink)]'
                : i === current - 1
                  ? 'bg-cyan-400/70'
                  : 'bg-edge2',
            )}
          />
        ))}
      </div>
    </div>
  );
}

/** CSS-only confetti sparkle overlay for win banners (no npm package). */
function ConfettiSparkle() {
  const particles = ['💕', '✨', '🎉', '⭐', '💫'];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <span
          key={i}
          className="eg-sparkle absolute text-sm"
          style={{
            insetInlineStart: `${10 + i * 11}%`,
            top: '-10%',
            animationDuration: `${0.8 + (i % 3) * 0.3}s`,
            animationDelay: `${i * 0.07}s`,
          }}
        >
          {particles[i % particles.length]}
        </span>
      ))}
    </div>
  );
}
