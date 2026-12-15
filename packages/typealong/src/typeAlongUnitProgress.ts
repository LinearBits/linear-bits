import { countMeaningful, meaningfulLength, type TypeAlongState } from './typeAlongEngine';

/**
 * `prefix[i]` = meaningful chars in units `0..i-1`; the last entry is the run total.
 *
 * A run's `units` array keeps its identity across keystrokes (only init, restart
 * or a flow switch builds a new one), so each array is measured once instead of
 * rebuilding every unit's comment mask on every key and HUD tick. `lang` is
 * stored with the entry so a caller passing a different language recomputes.
 */
const prefixCache = new WeakMap<
  readonly string[],
  { lang: string | undefined; prefix: number[] }
>();

function unitMeaningfulPrefix(units: readonly string[], lang: string | undefined): number[] {
  const hit = prefixCache.get(units);
  if (hit && hit.lang === lang) return hit.prefix;
  const prefix = [0];
  let sum = 0;
  for (const unit of units) {
    sum += meaningfulLength(unit, lang);
    prefix.push(sum);
  }
  prefixCache.set(units, { lang, prefix });
  return prefix;
}

/** Meaningful chars in the units completed before `unitIndex`, and across the whole run. */
export function runMeaningfulTotals(
  units: readonly string[],
  unitIndex: number,
  lang: string | undefined,
): { done: number; total: number } {
  const prefix = unitMeaningfulPrefix(units, lang);
  return {
    done: prefix[Math.min(Math.max(unitIndex, 0), units.length)] ?? 0,
    total: prefix[units.length] ?? 0,
  };
}

/**
 * Whole-run progress in typeable glyphs: completed units plus the caret in the
 * current one. A drill (`range`) types one span of a single unit, so its total
 * is that span alone and the code before it does not count as typed.
 */
export function runProgressTotals(session: {
  state: Pick<TypeAlongState, 'source' | 'cursor' | 'commentMask'> &
    Partial<Pick<TypeAlongState, 'start' | 'end'>>;
  units: readonly string[];
  unitIndex: number;
  inputs: { lang: string | undefined };
  range?: unknown;
}): { done: number; total: number } {
  const { state } = session;
  const typed = countMeaningful(state.source, state.cursor, state.commentMask, state.start);
  if (session.range) {
    const end = state.end ?? state.source.length;
    return {
      done: typed,
      total: countMeaningful(state.source, end, state.commentMask, state.start),
    };
  }
  const units = runMeaningfulTotals(session.units, session.unitIndex, session.inputs.lang);
  return { done: units.done + typed, total: units.total };
}
