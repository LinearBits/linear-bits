import { readFileSync, writeFileSync } from 'node:fs';

const SMALL_TEXT = /text-\[(?:[7-9]|1[01])(?:\.\d+)?px\]/g;

/** `text-xs` is 0.75rem, and the app's root is 90% on desktop, so it is no fix there. */
export const SMALL_TEXT_HINT =
  'Use text-[12px] or larger: text-xs is 10.8px on desktop, where the app is laid out at 90%.';

/** Tailwind sizes under 12px (`text-[11px]`) in one source text. */
export function countSmallText(text) {
  return text.match(SMALL_TEXT)?.length ?? 0;
}

/** Reads a small-text baseline (`{ "<scope>": count }`). */
export function readSmallTextBaseline(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function writeSmallTextBaseline(file, counts) {
  writeFileSync(file, `${JSON.stringify(counts, null, 2)}\n`);
}

/** Every scope's count may only go down, and a lower count must be recorded. */
export function compareSmallText(counts, baseline) {
  const scopes = Object.keys(baseline);
  return {
    grown: scopes.filter((scope) => (counts[scope] ?? 0) > baseline[scope]),
    shrunk: scopes.filter((scope) => (counts[scope] ?? 0) < baseline[scope]),
  };
}
