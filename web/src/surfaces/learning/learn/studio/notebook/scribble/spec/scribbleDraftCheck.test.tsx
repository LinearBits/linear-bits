/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ScribbleExplainerDialog } from '../ScribbleExplainerDialog';
import { buildSpecExplainer } from './buildSpecExplainer';
import type { ScribbleSpec } from './scribbleSpec';
import { specProblems } from './scribbleSpecContract.testSupport';

/*
 * Authoring aid: the full contract plus a render of every step and move, for
 * just the specs you name — drafts under scribble/drafts-<batch>/ (laid out
 * like specs/) before they move into specs/, or alternate methods already in
 * specs/ by item id. Skipped unless one of the variables is set:
 *   SCRIBBLE_DRAFTS=b07 npx vitest run src/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleDraftCheck.test.tsx
 *   SCRIBBLE_CHECK=two-sum-sorted,trap-rain-water npx vitest run …/scribbleDraftCheck.test.tsx
 * Only the named files are imported, so someone else's broken draft never
 * breaks this run.
 */

const batch = process.env.SCRIBBLE_DRAFTS?.trim() ?? '';
const checkIds = new Set(
  (process.env.SCRIBBLE_CHECK ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean),
);
const loaders = import.meta.glob<{ default: ScribbleSpec }>([
  '../drafts-*/*/*.ts',
  '../drafts-*/*/*/*.ts',
  '../specs/*/*/*.ts',
]);
const prefix = `../drafts-${batch}/`;
const drafts = Object.entries(loaders)
  .flatMap(([path, load]) => {
    if (batch !== '' && path.startsWith(prefix))
      return [[path.slice(prefix.length), load] as const];
    const method = /^\.\.\/specs\/([^/]+\/([^/]+)\/[^/]+\.ts)$/.exec(path);
    return method && checkIds.has(method[2]!) ? [[method[1]!, load] as const] : [];
  })
  .sort(([a], [b]) => a.localeCompare(b));
const label = batch ? `drafts-${batch}` : [...checkIds].join(', ');

describe.skipIf(batch === '' && checkIds.size === 0)(`doodle specs in ${label}`, () => {
  afterEach(cleanup);

  it('found the drafts', () => {
    expect(drafts.length).toBeGreaterThan(0);
  });

  if (drafts.length === 0) return;
  it.each(drafts)(
    '%s meets the contract and draws every move',
    async (name, load) => {
      const spec = (await load()).default;
      expect(specProblems(`specs/${name}`, spec)).toEqual([]);
      render(<ScribbleExplainerDialog explainer={buildSpecExplainer(spec)} onClose={() => {}} />);
      const trail = screen.getByRole('navigation', { name: 'Steps' });
      spec.steps.forEach((step, index) => {
        fireEvent.click(
          within(trail).getByRole('button', { name: `Step ${index + 1}: ${step.label}` }),
        );
        expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(step.title);
        const next = screen.queryByRole('button', { name: 'Next move' });
        let guard = 0;
        while (next && !(next as HTMLButtonElement).disabled && guard < 20) {
          fireEvent.click(next);
          guard += 1;
        }
      });
    },
    120_000,
  );
});
