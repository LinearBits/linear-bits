import { describe, expect, it } from 'vitest';
import { practicePanelUsesView } from '@linear-anim/runtime';
import { curatedPlugins } from '../index';
import { importedPlugins } from '../imported';
import { IMPORTED_DATA } from '../imported/manifest';
import { prepPlugins } from '../imported/prep';
import { PREP_DATA } from '../imported/prepManifest';
import { makePrepPlugin } from '../imported/prepFactory';
import type { ProblemSimulator } from '../imported/prepSimulators/types';
import {
  designDiagrams,
  getDesignDiagram,
} from '../imported/prepSimulators/designDiagrams/registry';
import { simulator as duplicateNumberSimulator } from '../imported/prepSimulators/problems/find-duplicate-number';
import { isAlgorithmCanvasView } from './AlgorithmCanvas';
import { deriveAlgorithmScene } from './model';

const prepSimulatorModules = import.meta.glob<{
  manifestId: string;
  simulator: ProblemSimulator;
}>('../imported/prepSimulators/problems/*.tsx', { eager: true });

const prepSimulatorsById = Object.fromEntries(
  Object.values(prepSimulatorModules)
    .filter((mod) => mod?.simulator && mod.manifestId)
    .map((mod) => [mod.manifestId, mod.simulator]),
) as Record<string, ProblemSimulator>;

const prepPluginsWithSims = PREP_DATA.map((problem) =>
  makePrepPlugin(problem, prepSimulatorsById[problem.id]),
);
const plugins = [...curatedPlugins, ...importedPlugins, ...prepPluginsWithSims];
const importedById = new Map(IMPORTED_DATA.map((problem) => [problem.id, problem]));
const prepById = new Map(PREP_DATA.map((problem) => [problem.id, problem]));

function canvasMeta(plugin: (typeof plugins)[number]) {
  const imported = importedById.get(plugin.meta.id);
  const prep = prepById.get(plugin.meta.id);
  return {
    id: plugin.meta.id,
    title: plugin.meta.title,
    tags: plugin.meta.tags,
    pattern: imported?.pattern ?? prep?.pattern ?? plugin.meta.summary,
    category: imported?.category ?? prep?.topic,
    visual: imported?.visual ?? prep?.visual,
    time: imported?.time ?? prep?.time,
    space: imported?.space ?? prep?.space,
  };
}

describe('React canvas migration coverage', () => {
  it('keeps the authoritative registries complete', () => {
    expect(curatedPlugins.length).toBeGreaterThanOrEqual(19);
    expect(importedPlugins).toHaveLength(91);
    expect(prepPlugins).toHaveLength(281);
    expect(Object.keys(prepSimulatorsById)).toHaveLength(281);
    expect(Object.keys(designDiagrams)).toHaveLength(30);
    expect([...new Set(PREP_DATA.map((problem) => problem.topic))].sort()).toEqual(
      [
        'arrays',
        'database',
        'design',
        'hash-maps',
        'intervals',
        'linked-lists',
        'math',
        'matrices',
        'prefix-sum',
        'sliding-window',
        'sorting',
        'stacks-queues',
        'streams-io',
        'strings',
        'trees',
        'tries',
      ].sort(),
    );
  });

  it('keeps the React canvas renderer scoped to design problems and bespoke simulators', () => {
    expect(plugins.length).toBeGreaterThanOrEqual(391);
    expect(new Set(plugins.map((plugin) => plugin.meta.id)).size).toBe(plugins.length);
    const expectedCanvasIds = new Set([
      ...PREP_DATA.filter(
        (problem) => problem.topic === 'design' && getDesignDiagram(problem.id),
      ).map((problem) => problem.id),
      ...Object.entries(prepSimulatorsById)
        .filter(([, sim]) => isAlgorithmCanvasView(sim.View))
        .map(([id]) => id),
    ]);
    const actualCanvasIds = new Set(
      plugins
        .filter((plugin) => isAlgorithmCanvasView(plugin.View))
        .map((plugin) => plugin.meta.id),
    );
    expect(actualCanvasIds).toEqual(expectedCanvasIds);
  });

  it('marks React canvas plugins selfFitCanvas so the studio skips VizFitBox letterboxing', () => {
    const canvasPlugins = plugins.filter((plugin) => isAlgorithmCanvasView(plugin.View));
    expect(canvasPlugins.length).toBeGreaterThan(0);
    for (const plugin of canvasPlugins) {
      expect(plugin.meta.selfFitCanvas, plugin.meta.id).toBe(true);
    }
  });

  it('uses the same view inside cases and simulation tabs as the plugin itself', () => {
    const mismatches = plugins.flatMap((plugin) =>
      (plugin.tabs ?? [])
        .filter((tab) => tab.id === 'cases' || tab.id === 'simulate')
        .filter((tab) => !practicePanelUsesView(tab.Panel, plugin.View))
        .map((tab) => `${plugin.meta.id}:${tab.id}`),
    );
    expect(mismatches).toEqual([]);
  });

  it('preserves specialized React Flow canvases when one is already authored', () => {
    const plugin = prepPluginsWithSims.find(
      (item) => item.meta.id === 'prep-arrays-find-duplicate-number',
    );
    expect(plugin?.View).toBe(duplicateNumberSimulator.View);
  });

  it('derives a valid canvas scene across every registry record', () => {
    const failures: string[] = [];
    for (const plugin of plugins) {
      try {
        const input = plugin.inputs[0];
        if (!input) {
          failures.push(`${plugin.meta.id}: missing input`);
          continue;
        }
        const frames = plugin.record(input.value);
        if (frames.length === 0) {
          failures.push(`${plugin.meta.id}: missing frames`);
          continue;
        }
        for (let index = 0; index < frames.length; index++) {
          const frame = frames[index]!;
          const scene = deriveAlgorithmScene(canvasMeta(plugin), frame.state, frame.move.type);
          const ids = new Set(scene.nodes.map((node) => node.id));
          if (ids.size === 0) failures.push(`${plugin.meta.id}: frame ${index} has no nodes`);
          for (const edge of scene.edges) {
            if (!ids.has(edge.source) || !ids.has(edge.target)) {
              failures.push(`${plugin.meta.id}: frame ${index} has an orphan edge`);
            }
          }
        }
      } catch (error) {
        failures.push(
          `${plugin.meta.id}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    expect(failures).toEqual([]);
  });

  it('keeps the semantic layout stable across every animation timeline', () => {
    const failures: string[] = [];
    for (const plugin of plugins) {
      const input = plugin.inputs[0];
      if (!input) continue;
      const frames = plugin.record(input.value);
      const layouts = frames.map((frame) => {
        return deriveAlgorithmScene(canvasMeta(plugin), frame.state, frame.move.type).layout;
      });
      if (new Set(layouts).size > 1) failures.push(`${plugin.meta.id}: ${layouts.join(' → ')}`);
      if (layouts.includes('state')) failures.push(`${plugin.meta.id}: generic state fallback`);
    }
    expect(failures).toEqual([]);
  });

  it('builds real structure from every simulator instead of only placeholder nodes', () => {
    const fallbackOnly = plugins.flatMap((plugin) => {
      const input = plugin.inputs[0];
      if (!input) return [`${plugin.meta.id}: missing input`];
      const frames = plugin.record(input.value);
      const hasStructuredFrame = frames.some((frame) => {
        const scene = deriveAlgorithmScene(canvasMeta(plugin), frame.state, frame.move.type);
        return !scene.nodes.some((node) => node.id === 'frame-operation');
      });
      return hasStructuredFrame ? [] : [plugin.meta.id];
    });
    expect(fallbackOnly).toEqual([]);
  });

  it('uses dedicated geometry for every curated animation', () => {
    const expected = new Map<string, string>([
      ['union-find', 'graph'],
      ['tree-traversals', 'tree'],
      ['trie', 'tree'],
      ['binary-search', 'sequence'],
      ['binary-search-recursive', 'sequence'],
      ['two-sum-sorted', 'sequence'],
      ['max-subarray-sum-k', 'sequence'],
      ['longest-substring', 'sequence'],
      ['reverse-linked-list', 'graph'],
      ['linked-list-cycle', 'graph'],
      ['bubble-sort', 'sequence'],
      ['selection-sort', 'sequence'],
      ['insertion-sort', 'sequence'],
      ['quick-sort', 'sequence'],
      ['merge-sort', 'sequence'],
      ['heap-sort', 'tree'],
      ['heap-operations', 'tree'],
      ['n-queens', 'grid'],
      ['interval-scheduling', 'sequence'],
    ]);
    const mismatches = curatedPlugins.flatMap((plugin) => {
      const input = plugin.inputs[0];
      if (!input) return [`${plugin.meta.id}: missing input`];
      const frame = plugin.record(input.value)[0];
      if (!frame) return [`${plugin.meta.id}: missing frame`];
      const scene = deriveAlgorithmScene(
        { id: plugin.meta.id, title: plugin.meta.title, tags: plugin.meta.tags },
        frame.state,
        frame.move.type,
      );
      const pinned = expected.get(plugin.meta.id);
      if (pinned !== undefined) {
        return scene.layout === pinned
          ? []
          : [`${plugin.meta.id}: expected ${pinned}, got ${scene.layout}`];
      }
      return scene.layout && scene.layout !== 'state'
        ? []
        : [`${plugin.meta.id}: expected dedicated layout (non-state), got ${scene.layout}`];
    });
    expect(mismatches).toEqual([]);
  });
});
