/**
 * Legacy panel `data.kind` → canonical registry id.
 *
 * Alias-first consolidation: resolve absorbed kinds before deleting registry
 * entries. See the shell boundary in `docs/ARCHITECTURE.md`.
 *
 * Merges:
 *   build     ⊃ assemble, reassemble, recall
 *   run       ⊃ typing, practice          (guided Type-along lives in Run)
 *   pattern   ⊃ cheatsheet, cheat, hints  (retitled "Reference")
 *   diff      ⊃ watch, replay             (retitled "Inspector")
 *   mastery   ⊃ badges                    (retitled "Progress")
 *   problem   ⊃ cases                     (worked-cases tab was empty)
 *   viz       ⊃ simulate                  (simulate tab was empty)
 */
import { hasOwn } from '@/lib/runtime/hasOwn';

/** Consolidation merges — removed registry ids that still appear on saved boards. */
export const PANEL_ALIASES: Readonly<Record<string, string>> = {
  assemble: 'build',
  reassemble: 'build',
  recall: 'build',
  typing: 'run',
  cheatsheet: 'pattern',
  cheat: 'pattern',
  hints: 'pattern',
  watch: 'diff',
  replay: 'diff',
  badges: 'mastery',
  // Dead plugin-tab kinds — route saved boards to real panel bodies.
  cases: 'problem',
  simulate: 'viz',
  // Retired empty studio panels — keep read-tier and interview-mode parity.
  jigsaw: 'pattern',
  'design-mermaid': 'diff',
};

/**
 * All live kind aliases, including spine renames that are not registry deletions.
 * `practice` left the spine when it split into run + reflect; alias so saved
 * boards keep classifying as a stage.
 */
export const PANEL_KIND_ALIASES: Readonly<Record<string, string>> = {
  ...PANEL_ALIASES,
  practice: 'run',
};

/** Build sub-mode deep-link when spawning a legacy Structure/Recall kind. */
export type InitialBuildMode = 'implement' | 'type' | 'rebuild';

export const BUILD_MODE_FOR_ALIAS: Readonly<Partial<Record<string, InitialBuildMode>>> = {
  recall: 'implement',
  reassemble: 'rebuild',
  assemble: 'rebuild',
};

// The lookups below take their key from saved boards and from `?tab=`, and a
// plain object also answers for the names it inherits ('constructor',
// '__proto__', 'toString', ...), so every one is an own-property check.

/** Resolve a possibly-legacy kind to the canonical registry id. */
export function resolvePanelKind(kind: string | undefined | null): string {
  if (!kind) return '';
  const trimmed = kind.trim();
  if (!trimmed) return '';
  return hasOwn(PANEL_KIND_ALIASES, trimmed) ? (PANEL_KIND_ALIASES[trimmed] ?? trimmed) : trimmed;
}

/** True when `kind` is a legacy alias that resolves to a different canonical id. */
export function isPanelAlias(kind: string): boolean {
  return hasOwn(PANEL_KIND_ALIASES, kind.trim());
}

/** Build mode to seed when spawning from a legacy Structure/Recall action. */
export function initialBuildModeFor(kind: string | undefined | null): InitialBuildMode | undefined {
  if (!kind) return undefined;
  const key = kind.trim();
  return hasOwn(BUILD_MODE_FOR_ALIAS, key) ? BUILD_MODE_FOR_ALIAS[key] : undefined;
}
