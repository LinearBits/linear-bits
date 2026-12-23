/**
 * Shared knobs for the Performance Lab. The generated programs interpolate these
 * numbers, so every language runs the same ladder against the same limits.
 */

/**
 * Every marker carries the build's random 16-hex-digit token, so learner output
 * cannot pass for lab output. One line per measured size:
 * `__LBPERF_<token>__{"n":1024,"ns":53210,"reps":40}`.
 */
export const sampleMarker = (token: string) => `__LBPERF_${token}__`;
/** Final line: `__LBPERF_<token>_END__{"stop":"budget"}` (plus `"error"` when it stopped on one). */
export const endMarker = (token: string) => `__LBPERF_${token}_END__`;

/**
 * Lab wall-clock budget. The hosted sandbox kills a run at 3 s with JVM start
 * included, so the ladder stops well before that.
 */
export const BUDGET_NS = 1_200_000_000;
/** A single call slower than this ends the ladder after it is recorded. */
export const PER_CALL_NS = 400_000_000;
/** Repeat calls at one size until this much time has been measured. */
export const REP_TARGET_NS = 2_000_000;
/** Wall-clock cap on measuring one size (staging copies included). */
export const SIZE_WALL_NS = 60_000_000;
/** Below this per-call time the next size is simply doubled. */
export const TINY_NS = 20_000;
/**
 * Up to this size, growth is read against the first size measured rather than the
 * previous one. The ladder steps by one there, and a single noisy reading of 12
 * against 13 made 2^n look flat, so the next call doubled n and never came back.
 */
export const ANCHORED_N = 64;
/** Timings below this are mostly call overhead; the fit drops them. */
export const NOISE_FLOOR_NS = 20_000;
/** Fallback floor used (with low confidence) when the main floor leaves too few samples. */
export const FALLBACK_FLOOR_NS = 1_000;
/** Hard ceiling on the size ladder. */
export const MAX_N = 1 << 20;
/** Ceiling on the number of sizes, which bounds marker output. */
export const MAX_SIZES = 48;
/** Error messages carried by the end marker are clipped to this length. */
export const MAX_ERROR_CHARS = 160;
