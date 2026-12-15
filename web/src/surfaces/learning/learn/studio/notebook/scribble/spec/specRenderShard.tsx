import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ScribbleExplainerDialog } from '../ScribbleExplainerDialog';
import { buildSpecExplainer } from './buildSpecExplainer';
import type { ScribbleSpec } from './scribbleSpec';

/*
 * Renders every step and move of every spec, alternate methods included. One
 * worker cannot hold ~380 specs' renders without running out of heap, so the
 * scribbleSpecRender.part* test files each take every `of`-th spec, starting
 * at `shard`.
 */

const modules = import.meta.glob<{ default: ScribbleSpec }>(
  ['../specs/*/*.ts', '../specs/*/*/*.ts', '!../specs/**/*.test.ts'],
  { eager: true },
);

const specs = Object.entries(modules)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, module]) => [path.replace(/^.*\/specs\//, ''), module.default] as const);

export function describeSpecRenderShard(shard: number, of: number) {
  describe(`scribble spec rendering (part ${shard + 1} of ${of})`, () => {
    afterEach(cleanup);

    it.each(specs.filter((_, index) => index % of === shard))(
      '%s draws every step and every move',
      (_name, spec) => {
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
    );
  });
}
