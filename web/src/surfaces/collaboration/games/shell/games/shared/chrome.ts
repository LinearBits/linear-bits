/** Frosted card the games' scoreboards and side panels sit in. */
export const FROST_CARD = 'border border-edge bg-panel/72 shadow-sm backdrop-blur';

/** A neutral tile at rest: an unpicked option, an idle seat, a quiet note. */
export const TILE = 'border-edge bg-panel/70';

/** The small uppercase label above a game area. */
export const EYEBROW =
  'text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.18em] text-ink3';

/** Hover lift and press squash for tappable tiles; still when motion is reduced. */
export const TAP_MOTION =
  'transition hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100';

/** The green "you agreed / you won this one" tone. */
export const MATCH_TONE =
  'border-emerald-300/45 bg-emerald-100/80 text-emerald-800 dark:border-emerald-300/20 dark:bg-emerald-300/10 dark:text-emerald-100';

/** The viewer's own seat, score, or badge: the arcade's cyan brand ink. */
export const BRAND_INK = 'text-[var(--eg-brand-ink)]';

/** A soft brand-tinted tile for the viewer's own seat or a live badge. */
export const BRAND_TILE = 'border-[var(--eg-brand-line)] bg-[var(--eg-brand-soft)]';
