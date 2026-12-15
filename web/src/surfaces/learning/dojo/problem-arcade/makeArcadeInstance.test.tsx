/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import type { ProblemArcadeSpec } from './levels/arcadeSpec';
import { makeArcadeInstance } from './makeArcadeInstance';

interface Level {
  id: string;
  par: number;
}

function specFor(pluginId: string): ProblemArcadeSpec {
  return {
    pluginId,
    title: pluginId,
    difficulty: 'Easy',
    pattern: 'two pointers',
    statement: 'statement',
    invariant: 'invariant',
    nextMove: 'next move',
    guardrail: 'guardrail',
    proof: 'proof',
  };
}

function Ladder({ levels }: DojoGameInstanceProps<Level>) {
  return <p data-testid="ladder">{levels?.map((level) => level.id).join(',')}</p>;
}

function ladderBuilder() {
  return vi.fn((spec: ProblemArcadeSpec): Level[] => [{ id: `${spec.pluginId}:1`, par: 3 }]);
}

describe('makeArcadeInstance', () => {
  afterEach(cleanup);

  it('builds a ladder once per problem and reuses it on reopen', () => {
    const build = ladderBuilder();
    const Instance = makeArcadeInstance(Ladder, build);

    // Closing the dialog unmounts the instance, and a reopen hands it a fresh spec object.
    render(<Instance gameId="problem-arcade:two-sum" spec={specFor('two-sum')} />).unmount();
    render(<Instance gameId="problem-arcade:two-sum" spec={specFor('two-sum')} />);
    expect(screen.getByTestId('ladder').textContent).toBe('two-sum:1');
    expect(build).toHaveBeenCalledTimes(1);

    cleanup();
    render(<Instance gameId="problem-arcade:three-sum" spec={specFor('three-sum')} />);
    expect(screen.getByTestId('ladder').textContent).toBe('three-sum:1');
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('never builds during render', () => {
    const build = ladderBuilder();
    const Instance = makeArcadeInstance(Ladder, build);

    const markup = renderToStaticMarkup(
      <Instance gameId="problem-arcade:two-sum" spec={specFor('two-sum')} />,
    );

    expect(markup).toContain('Building this problem’s game');
    expect(build).not.toHaveBeenCalled();
  });
});
