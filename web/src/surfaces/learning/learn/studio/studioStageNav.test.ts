/** @vitest-environment happy-dom */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  registerStudioStageNav,
  requestStudioStage,
  unregisterStudioStageNav,
  warmRunStage,
} from './studioStageNav';
import { STAGE_KINDS } from './canvas/studioProblemCanvasLayout';
import { canonicalStudioStage } from './canvas/studioProblemCanvasModel';
import { spineNodeId } from '@/lib/canvas/studioTabs';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

function stageLiterals(dir: string): { file: string; stage: string }[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return entry === 'node_modules' ? [] : stageLiterals(full);
    if (!/\.tsx?$/.test(entry) || /\.test\.tsx?$/.test(entry)) return [];
    const source = readFileSync(full, 'utf8');
    return [...source.matchAll(/requestStudioStage\(\s*'([^']*)'/g)].map((m) => ({
      file: full.replace(SRC, 'src'),
      stage: m[1] as string,
    }));
  });
}

describe('studioStageNav', () => {
  afterEach(() => {
    registerStudioStageNav(null);
  });

  it('returns false when no navigator is registered', () => {
    expect(requestStudioStage('run')).toBe(false);
  });

  it('forwards the stage to the registered navigator', () => {
    const nav = vi.fn();
    registerStudioStageNav(nav);
    expect(requestStudioStage('run')).toBe(true);
    expect(nav).toHaveBeenCalledWith('run');
  });

  it('drops a navigator only while it is still registered', () => {
    const first = vi.fn();
    const second = vi.fn();
    registerStudioStageNav(first);
    unregisterStudioStageNav(first);
    expect(requestStudioStage('run')).toBe(false);

    registerStudioStageNav(second);
    unregisterStudioStageNav(first);
    expect(requestStudioStage('run')).toBe(true);
    expect(second).toHaveBeenCalledWith('run');
    expect(first).not.toHaveBeenCalled();
  });

  it('warms Run only through the registered navigator', () => {
    const nav = vi.fn();
    const warm = vi.fn();
    warmRunStage();
    registerStudioStageNav(nav, warm);
    warmRunStage();
    expect(warm).toHaveBeenCalledTimes(1);
    unregisterStudioStageNav(nav);
    warmRunStage();
    expect(warm).toHaveBeenCalledTimes(1);
  });
});

/**
 * `showStage` — the only registrant — drops any stage outside `STAGE_KINDS`, yet
 * `requestStudioStage` returns true either way, so a caller cannot tell that its
 * request went nowhere. A non-spine literal is therefore a silent dead button:
 * it must fail here rather than in front of a learner.
 */
describe('requestStudioStage call sites', () => {
  it('only ever ask for a stage the studio spine can show', () => {
    const sites = stageLiterals(SRC);
    expect(sites.length).toBeGreaterThan(0);
    const dead = sites.filter(
      ({ stage }) => !STAGE_KINDS.has(canonicalStudioStage(spineNodeId(stage))),
    );
    expect(dead).toEqual([]);
  });
});
