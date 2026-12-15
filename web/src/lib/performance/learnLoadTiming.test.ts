import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  markCatalogBootstrapEnd,
  markCatalogBootstrapStart,
  markLearnFirstUsefulContentReady,
  markLearnLessonBodyReady,
  markLearnOpenStart,
  markLearnPluginReady,
  markLearnRouteBootStart,
  markLearnRouteShellReady,
} from './learnLoadTiming';

describe('learnLoadTiming', () => {
  const marks: string[] = [];
  const measures: string[] = [];

  beforeEach(() => {
    marks.length = 0;
    measures.length = 0;
    vi.stubGlobal('performance', {
      mark: (name: string) => {
        marks.push(name);
      },
      measure: (name: string, start: string, end: string) => {
        measures.push(`${name}:${start}->${end}`);
      },
      getEntriesByName: (name: string) =>
        measures
          .filter((entry) => entry.startsWith(`${name}:`))
          .map(() => ({ duration: 12.3, name })),
    });
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('marks open start and measures plugin ready in DEV', () => {
    markLearnOpenStart('two-sum', 'problem');
    markLearnPluginReady('two-sum');

    expect(marks).toContain('learn-open-start');
    expect(measures.some((entry) => entry.startsWith('learn-open-plugin-ready:'))).toBe(true);
  });

  it('measures lesson body ready from open start', () => {
    markLearnOpenStart('arrays-intro', 'reading');
    markLearnLessonBodyReady('arrays-intro');

    expect(measures.some((entry) => entry.startsWith('learn-open-lesson-body-ready:'))).toBe(true);
  });

  it('measures catalog bootstrap', () => {
    markCatalogBootstrapStart();
    markCatalogBootstrapEnd('api');

    expect(marks).toContain('learn-catalog-bootstrap-start');
    expect(measures.some((entry) => entry.startsWith('learn-catalog-bootstrap:'))).toBe(true);
  });

  it('replaces start marks when an earlier attempt never finishes', () => {
    const pendingMarks: string[] = [];
    vi.stubGlobal('performance', {
      mark: (name: string) => pendingMarks.push(name),
      clearMarks: (name: string) => {
        const index = pendingMarks.indexOf(name);
        if (index !== -1) pendingMarks.splice(index, 1);
      },
    });

    markLearnOpenStart('first');
    markLearnOpenStart('second');
    markCatalogBootstrapStart();
    markCatalogBootstrapStart();

    expect(pendingMarks).toEqual(['learn-open-start', 'learn-catalog-bootstrap-start']);
  });
});

describe('Learn route readiness marks', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('records boot, shell, and first-useful-content milestones', () => {
    const mark = vi.fn();
    vi.stubGlobal('performance', { mark });

    markLearnRouteBootStart('workspace');
    markLearnRouteShellReady('workspace');
    markLearnFirstUsefulContentReady('Learning Studio');

    expect(mark).toHaveBeenNthCalledWith(1, 'learn-route-boot-start', {
      detail: { surface: 'workspace' },
    });
    expect(mark).toHaveBeenNthCalledWith(2, 'learn-route-shell-ready', {
      detail: { surface: 'workspace' },
    });
    expect(mark).toHaveBeenNthCalledWith(3, 'learn-route-first-useful-content', {
      detail: { surface: 'Learning Studio' },
    });
  });

  it('keeps only the latest mark for each route milestone', () => {
    const marks: string[] = [];
    vi.stubGlobal('performance', {
      mark: (name: string) => marks.push(name),
      clearMarks: (name: string) => {
        const index = marks.indexOf(name);
        if (index !== -1) marks.splice(index, 1);
      },
    });

    markLearnRouteShellReady('learn');
    markLearnFirstUsefulContentReady('learn');
    markLearnRouteShellReady('workspace');
    markLearnFirstUsefulContentReady('workspace');

    expect(marks).toEqual(['learn-route-shell-ready', 'learn-route-first-useful-content']);
  });
});
