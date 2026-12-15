import { useEffect, useMemo, useState, type ComponentType } from 'react';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { ArcadeNotice } from './ArcadeNotice';
import {
  DojoTakeawayContext,
  problemArcadeTakeaway,
} from '@/surfaces/learning/dojo/ui/dojoTakeawayContext';
import type { ProblemArcadeSpec } from './levels/arcadeSpec';
import type { ProblemArcadeInstanceProps } from './problemArcadeInstance';
import { memoizeByObject } from '@/lib/utils/pureMemo';

type LadderBuilder<L> = (spec: ProblemArcadeSpec) => L[];

/**
 * A ladder is a pure function of its builder and spec (seeded by the problem id;
 * the level test rebuilds every ladder and asserts equality), and a build drafts
 * and solves many candidate boards, so a reopen reuses it. Sharing the arrays is
 * safe: every game already replays its authored LEVELS constant across opens.
 */
const LADDERS_PER_BUILDER = 8;
/** The ladders one builder made recently, least recently used first. */
const laddersFor = memoizeByObject(
  (_build: LadderBuilder<unknown>) => new Map<string, readonly unknown[]>(),
);

function specKey(spec: ProblemArcadeSpec): string {
  return JSON.stringify([
    spec.pluginId,
    spec.title,
    spec.difficulty,
    spec.pattern,
    spec.statement,
    spec.invariant,
    spec.nextMove,
    spec.guardrail,
    spec.proof,
  ]);
}

function cachedLadder<L>(build: LadderBuilder<L>, key: string): readonly L[] | undefined {
  const cache = laddersFor(build);
  const levels = cache.get(key);
  if (levels) {
    cache.delete(key);
    cache.set(key, levels);
  }
  return levels as readonly L[] | undefined;
}

function buildLadder<L>(build: LadderBuilder<L>, spec: ProblemArcadeSpec, key: string) {
  const cache = laddersFor(build);
  const levels = cache.get(key) ?? build(spec);
  cache.delete(key);
  cache.set(key, levels);
  if (cache.size > LADDERS_PER_BUILDER) cache.delete(cache.keys().next().value!);
  return levels as readonly L[];
}

/**
 * One problem's own copy of a catalog game: the same page component, on levels
 * generated for that one problem, under its own `problem-arcade:` progress id.
 */
export function makeArcadeInstance<L extends { id: string; par: number }>(
  Page: ComponentType<DojoGameInstanceProps<L>>,
  buildLevels: LadderBuilder<L>,
): ComponentType<ProblemArcadeInstanceProps> {
  return function ProblemArcadeGameInstance({ gameId, spec }: ProblemArcadeInstanceProps) {
    const key = useMemo(() => specKey(spec), [spec]);
    const [built, setBuilt] = useState<{ key: string; levels: readonly L[] }>();
    const takeaway = useMemo(() => problemArcadeTakeaway(spec), [spec]);
    const levels =
      cachedLadder(buildLevels, key) ?? (built?.key === key ? built.levels : undefined);

    // An uncached build runs after the notice paints, never inside render.
    useEffect(() => {
      if (!levels) setBuilt({ key, levels: buildLadder(buildLevels, spec, key) });
    }, [key, levels, spec]);

    if (!levels) return <ArcadeNotice>Building this problem’s game…</ArcadeNotice>;
    return (
      <DojoTakeawayContext.Provider value={takeaway}>
        <Page gameId={gameId} levels={levels} />
      </DojoTakeawayContext.Provider>
    );
  };
}
