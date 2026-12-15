import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * One definition of "focusable", forever.
 *
 * This repo grew four focus traps, each with its own selector, and every gap
 * between them was a real keyboard bug: the Stripe checkout dialog was a dead
 * end because one list had no `iframe`; one list focused hidden inputs; one
 * counted `display: none` controls as tab stops. Consolidating them fixes today.
 * This gate is what stops a fifth list from being pasted in next quarter — the
 * cheapest moment to catch a copy is the commit that adds it, because once a
 * surface ships with its own policy nobody dares change it.
 *
 * The rule: outside `focusable.ts`, no module may spell out its own list of
 * focusable elements. Import `FOCUSABLE_SELECTOR` / `listFocusables` from
 * `@linearbits/shared/ui` instead.
 *
 * The rule is enforced from here rather than from beside `focusable.ts`
 * because `packages/shared` compiles with `types: ['vite/client']` and cannot
 * see `node:fs`, and because this is the tree holding almost everything the
 * rule governs.
 *
 * GRANDFATHERED is a shrink-only ratchet, checked in both directions: a file
 * missing from it fails, and an entry that no longer defines a selector fails
 * too, so cleaning one up forces the entry out rather than leaving a licence
 * behind for the next author to reuse.
 */
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

/** The single module allowed to answer the question. */
const CANONICAL = 'packages/design/src/ui/focusable.ts';

/** Trees whose source this rule governs. */
const SCANNED_TREES = ['web/src'];

/**
 * How a hand-rolled focusable list gives itself away.
 *
 * The `[tabindex]` clause is the tell: it is the one thing every such list needs
 * and nothing else wants, so it catches a copy however the rest is reordered or
 * reworded. The name pattern catches the other direction — a list broken across
 * lines or trimmed down, but still stored under a `FOCUSABLE`-ish name.
 */
const MARKERS: readonly RegExp[] = [
  /\[tabindex\]:not\(\[tabindex=["']-1["']\]\)/,
  /(?:const|let|var)\s+\w*FOCUSABLE\w*\s*[:=]/,
];

/**
 * Copies that predate the rule, with why each one is still standing. Delete an
 * entry the moment its file starts importing the shared policy.
 */
const GRANDFATHERED: readonly string[] = [
  // Not a trap: a per-tag list used to put the caret in a prep section's first
  // control. Narrow on purpose — it wants a form field, not any tab stop.
  'web/src/surfaces/career/interview/console/panels/prep/prepUi.tsx',
];

function sourceFiles(tree: string): string[] {
  const root = join(REPO_ROOT, tree);
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      if (entry === 'node_modules' || entry === 'dist' || entry.startsWith('.')) continue;
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (entry.endsWith('.ts') || entry.endsWith('.tsx')) out.push(full);
    }
  };
  walk(root);
  return out;
}

function definesFocusableList(absolutePath: string): boolean {
  const source = readFileSync(absolutePath, 'utf8');
  return MARKERS.some((marker) => marker.test(source));
}

const offenders = SCANNED_TREES.flatMap(sourceFiles)
  .map((full) => relative(REPO_ROOT, full).split(sep).join('/'))
  .filter((path) => path !== CANONICAL)
  .filter((path) => definesFocusableList(join(REPO_ROOT, path)))
  .sort();

describe('focusable-element policy', () => {
  it('is defined in exactly one module', () => {
    expect(definesFocusableList(join(REPO_ROOT, CANONICAL))).toBe(true);
  });

  it('is not re-spelled anywhere new', () => {
    const unexpected = offenders.filter((path) => !GRANDFATHERED.includes(path));
    expect(
      unexpected,
      `These modules spell out their own focusable-element list. Import ` +
        `{ FOCUSABLE_SELECTOR, listFocusables } from '@linearbits/shared/ui/focusable' instead — ` +
        `a private list is how iframes, contenteditable fields and hidden inputs ` +
        `drift back out of the tab order.`,
    ).toEqual([]);
  });

  it('keeps no stale grandfathered entries', () => {
    const stale = GRANDFATHERED.filter((path) => !offenders.includes(path));
    expect(
      stale,
      `These files no longer spell out a focusable-element list. Remove them from ` +
        `GRANDFATHERED — the list may only shrink, and a stale entry is a licence ` +
        `for the next copy.`,
    ).toEqual([]);
  });
});
