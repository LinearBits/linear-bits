import replayBindings from '@linearbits/course-design/problem-animation-map' with { type: 'json' };
import { createElement, type ComponentType } from 'react';
import type { Frame } from '@linear-anim/runtime';
import { ArrayCanvasChromeProvider } from '../../problems/array-canvas';
import type { ProblemSimulator } from '../../types';
import { DesignAnimShell, type DesignAnimProps } from './kit';

import { simulator as paintedAreaSim } from '../../problems/amount-of-new-area-painted-each-day';
import { simulator as expressionTreeSim } from '../../problems/design-an-expression-tree-with-evaluate-function';
import { simulator as fileSystemSim } from '../../problems/design-in-memory-file-system';
import { simulator as parkingSystemSim } from '../../problems/design-parking-system';
import { simulator as ticTacToeSim } from '../../problems/design-tic-tac-toe';
import { simulator as detectSquaresSim } from '../../problems/detect-squares';
import { simulator as dictionarySpellSim } from '../../problems/dictionary-and-spell';
import { simulator as sparseVectorDotSim } from '../../problems/dot-product-of-two-sparse-vectors';
import { simulator as exclusiveTimeSim } from '../../problems/exclusive-time-of-functions';
import { simulator as medianStreamSim } from '../../problems/find-median-from-data-stream';
import { simulator as busiestServersSim } from '../../problems/find-servers-that-handled-most-number-of-requests';
import { simulator as guessWordSim } from '../../problems/guess-the-word';
import { simulator as randomizedSetSim } from '../../problems/insert-delete-getrandom-o1';
import { simulator as loadBalancerSim } from '../../problems/load-balancer';
import { simulator as logAnalyzerSim } from '../../problems/log-analyzer';
import { simulator as rateLimiterSim } from '../../problems/logger-rate-limiter';
import { simulator as lruCacheSim } from '../../problems/lru-cache';
import { simulator as meetingRoomsSim } from '../../problems/meeting-rooms-iii';
import { simulator as myCalendarSim } from '../../problems/my-calendar-i';
import { simulator as phoneDirectorySim } from '../../problems/phone-directory';
import { simulator as randomPickIndexSim } from '../../problems/random-pick-index';
import { simulator as weightedPickSim } from '../../problems/random-pick-with-weight';
import { simulator as rangeModuleSim } from '../../problems/range-module';
import { simulator as read4BufferSim } from '../../problems/read-n-characters-given-read4-ii-call-multiple-times';
import { simulator as rleIteratorSim } from '../../problems/rle-iterator';
import { simulator as ordinalRankSim } from '../../problems/sequentially-ordinal-rank-tracker';
import { simulator as snapshotArraySim } from '../../problems/snapshot-array';
import { simulator as stockPriceSim } from '../../problems/stock-price-fluctuation';
import { simulator as tinyUrlSim } from '../../problems/tiny-url';
import { simulator as versionControlSim } from '../../problems/version-control-snapshot';

/**
 * Unified, frame-driven card & preview animations keyed by design problem id.
 * Every entry samples 6 milestone frames from `sim.record(sim.inputs[0].value)`
 * and renders the canonical `sim.View` inside `DesignAnimShell`, keeping the
 * Design Problem Atlas and Replay Studio in strict visual lockstep.
 */
export type DesignAnim = ComponentType<DesignAnimProps>;

const NOOP_SELECT = () => {};

function pickMilestoneIndex(step: number, total: number): number {
  if (total <= 1) return 0;
  const clamped = Math.max(0, Math.min(5, Math.floor(step)));
  if (total <= 6) return Math.min(clamped, total - 1);
  return Math.round((clamped / 5) * (total - 1));
}

function makeUnifiedDesignAnim(sim: ProblemSimulator): DesignAnim {
  let cachedFrames: Frame<any>[] | null = null;

  function UnifiedDesignAnim({ step }: DesignAnimProps) {
    if (!cachedFrames) {
      const sample = sim.inputs[0];
      cachedFrames = sample ? sim.record(sample.value) : [];
    }
    const frames = cachedFrames;
    if (frames.length === 0) return null;

    const idx = pickMilestoneIndex(step, frames.length);
    const frame = frames[idx] ?? frames[0]!;
    const prevFrame = idx > 0 ? (frames[idx - 1] ?? null) : null;
    const op = frame.move.note?.trim() || frame.move.type || (idx === 0 ? 'INIT' : 'STEP');

    return createElement(DesignAnimShell, {
      op,
      caption: frame.move.caption,
      children: createElement(
        'div',
        { className: 'danim__body' },
        createElement(ArrayCanvasChromeProvider, {
          showChrome: false,
          children: createElement(sim.View, {
            frame,
            previousFrame: prevFrame,
            onSelectNode: NOOP_SELECT,
            selectedNode: null,
          }),
        }),
      ),
    });
  }

  return UnifiedDesignAnim;
}

const designSimulators: Record<string, ProblemSimulator> = {
  'amount-of-new-area-painted-each-day': paintedAreaSim,
  'design-an-expression-tree-with-evaluate-function': expressionTreeSim,
  'design-in-memory-file-system': fileSystemSim,
  'design-parking-system': parkingSystemSim,
  'design-tic-tac-toe': ticTacToeSim,
  'detect-squares': detectSquaresSim,
  'dictionary-and-spell': dictionarySpellSim,
  'dot-product-of-two-sparse-vectors': sparseVectorDotSim,
  'exclusive-time-of-functions': exclusiveTimeSim,
  'find-median-from-data-stream': medianStreamSim,
  'find-servers-that-handled-most-number-of-requests': busiestServersSim,
  'guess-the-word': guessWordSim,
  'insert-delete-getrandom-o1': randomizedSetSim,
  'load-balancer': loadBalancerSim,
  'log-analyzer': logAnalyzerSim,
  'logger-rate-limiter': rateLimiterSim,
  'lru-cache': lruCacheSim,
  'meeting-rooms-iii': meetingRoomsSim,
  'my-calendar-i': myCalendarSim,
  'phone-directory': phoneDirectorySim,
  'random-pick-index': randomPickIndexSim,
  'random-pick-with-weight': weightedPickSim,
  'range-module': rangeModuleSim,
  'read-n-characters-given-read4-ii-call-multiple-times': read4BufferSim,
  'rle-iterator': rleIteratorSim,
  'sequentially-ordinal-rank-tracker': ordinalRankSim,
  'snapshot-array': snapshotArraySim,
  'stock-price-fluctuation': stockPriceSim,
  'tiny-url': tinyUrlSim,
  'version-control-snapshot': versionControlSim,
};

export const designAnimations: Record<string, DesignAnim> = Object.fromEntries(
  Object.entries(replayBindings).map(([id, simulatorId]) => {
    const simulator = designSimulators[simulatorId];
    if (!simulator) throw new Error(`Missing Design replay simulator ${simulatorId}`);
    return [id, makeUnifiedDesignAnim(simulator)];
  }),
);

export function getDesignAnimation(id: string): DesignAnim | undefined {
  return designAnimations[id];
}
