/**
 * Complexity bands — the "what does an 8 actually mean?" layer.
 *
 * Every card face maps to a qualitative band so the estimation scale can show a
 * plain-language meaning and a concrete example next to the number, and the
 * gauge can colour itself from calm-green (trivial) to hot-rose (too big). The
 * copy for each band lives in the locale files (`ArcadeStrings.poker.complexity`).
 */
import { SPECIAL_CARDS, type PokerDeckId } from './decks';
import { parseCardValue } from './logic';

export type ComplexityBand =
  | 'trivial'
  | 'easy'
  | 'moderate'
  | 'complex'
  | 'hard'
  | 'huge'
  | 'unknown'
  | 'pause';

/** Accent + on-canvas tone classes per band. */
export const COMPLEXITY_STYLE: Record<
  ComplexityBand,
  { color: string; dot: string; callout: string; text: string }
> = {
  trivial: {
    color: '#34d399',
    dot: 'bg-emerald-400',
    callout:
      'border-emerald-300/50 bg-emerald-50/90 dark:border-emerald-300/25 dark:bg-emerald-400/10',
    text: 'text-emerald-700 dark:text-emerald-200',
  },
  easy: {
    color: '#a3e635',
    dot: 'bg-lime-400',
    callout: 'border-lime-300/50 bg-lime-50/90 dark:border-lime-300/25 dark:bg-lime-400/10',
    text: 'text-lime-700 dark:text-lime-200',
  },
  moderate: {
    color: '#fbbf24',
    dot: 'bg-amber-400',
    callout: 'border-amber-300/50 bg-amber-50/90 dark:border-amber-300/25 dark:bg-amber-400/10',
    text: 'text-amber-700 dark:text-amber-100',
  },
  complex: {
    color: '#fb923c',
    dot: 'bg-orange-400',
    callout: 'border-orange-300/50 bg-orange-50/90 dark:border-orange-300/25 dark:bg-orange-400/10',
    text: 'text-orange-700 dark:text-orange-200',
  },
  hard: {
    color: '#fb7185',
    dot: 'bg-rose-400',
    callout: 'border-rose-300/50 bg-rose-50/90 dark:border-rose-300/25 dark:bg-rose-400/10',
    text: 'text-rose-700 dark:text-rose-200',
  },
  huge: {
    color: '#e11d48',
    dot: 'bg-rose-600',
    callout: 'border-rose-400/50 bg-rose-100/90 dark:border-rose-400/30 dark:bg-rose-500/15',
    text: 'text-rose-800 dark:text-rose-200',
  },
  unknown: {
    color: '#94a3b8',
    dot: 'bg-slate-400',
    callout: 'border-slate-300/60 bg-slate-100/90 dark:border-white/15 dark:bg-white/5',
    text: 'text-slate-600 dark:text-slate-300',
  },
  pause: {
    color: '#38bdf8',
    dot: 'bg-sky-400',
    callout: 'border-sky-300/50 bg-sky-50/90 dark:border-sky-300/25 dark:bg-sky-400/10',
    text: 'text-sky-700 dark:text-sky-200',
  },
};

const TSHIRT_BANDS: Record<string, ComplexityBand> = {
  XS: 'trivial',
  S: 'easy',
  M: 'moderate',
  L: 'complex',
  XL: 'hard',
  XXL: 'huge',
};

/** Resolve any card face (+ deck) to its complexity band. */
export function bandForFace(face: string, _deckId?: PokerDeckId): ComplexityBand {
  if (face === SPECIAL_CARDS.unsure) return 'unknown';
  if (face === SPECIAL_CARDS.break) return 'pause';
  if (face === SPECIAL_CARDS.infinity) return 'huge';
  if (Object.prototype.hasOwnProperty.call(TSHIRT_BANDS, face)) return TSHIRT_BANDS[face]!;
  const n = parseCardValue(face);
  if (n == null) return 'unknown';
  if (n <= 1) return 'trivial';
  if (n <= 3) return 'easy';
  if (n <= 5) return 'moderate';
  if (n <= 8) return 'complex';
  if (n <= 13) return 'hard';
  return 'huge';
}
