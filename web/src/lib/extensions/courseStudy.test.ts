import { describe, expect, it, vi } from 'vitest';
import type { CourseToolkit } from '@linearbits/sdk/plugin';
import type { CourseStudyToolkit } from '@linearbits/sdk';
import { createPlatformHost } from '@/shell/extensions/createPlatformHost';
import { createCourseStudyApi } from './courseStudy';
import { courseStudyApi } from './courseStudyApi';

// Fails to compile when the pack authoring schema drifts from the SDK's copy.
const asStudyToolkit = (toolkit: CourseToolkit): CourseStudyToolkit => toolkit;

describe('host.courseStudy', () => {
  it('lists every installed pack with a study kit under a unique id and its course map', () => {
    const { kits } = courseStudyApi;
    expect(kits.length).toBeGreaterThan(0);
    expect(new Set(kits.map((kit) => kit.id)).size).toBe(kits.length);
    for (const kit of kits) {
      expect(kit.title).not.toBe('');
      expect(kit.packageName).toMatch(/^@[^/]+\/.+/);
      expect(kit.path).toBe(`/learn/map/${encodeURIComponent(kit.id)}`);
    }
  });

  it('names the browse categories of every kit and the language of a language course', () => {
    const byId = new Map(courseStudyApi.kits.map((kit) => [kit.id, kit]));
    for (const kit of courseStudyApi.kits) expect(kit.categoryIds?.length).toBeGreaterThan(0);
    expect(byId.get('data-structures')?.categoryIds).toContain('arrays');
    expect(byId.get('algorithms')?.categoryIds).toContain('sliding-window');
    expect(byId.get('golang-tiny')?.language).toBe('go');
    expect(byId.get('algorithms')?.language).toBeUndefined();
  });

  it('loads all four parts of every installed kit', async () => {
    for (const kit of courseStudyApi.kits) {
      const [toolkit, flashcards, glossary, cheatsheet] = await Promise.all([
        courseStudyApi.load(kit.id, 'toolkit'),
        courseStudyApi.load(kit.id, 'flashcards'),
        courseStudyApi.load(kit.id, 'glossary'),
        courseStudyApi.load(kit.id, 'cheatsheet'),
      ]);
      expect(toolkit).toMatchObject({ schema: 1, courseId: kit.id });
      expect(toolkit.decisionTree.nodes[toolkit.decisionTree.rootId]).toBeDefined();
      expect(toolkit.calculators.length).toBeGreaterThan(0);
      expect(flashcards[0]).toMatchObject({
        id: expect.any(String),
        front: expect.any(String),
        back: expect.any(String),
      });
      expect(glossary[0]).toMatchObject({ term: expect.any(String), lessonId: expect.any(String) });
      expect(cheatsheet).toMatchObject({ courseId: kit.id, courseTitle: kit.title });
      expect(cheatsheet.sections.length).toBeGreaterThan(0);
    }
  });

  it('rejects a kit that is not installed', async () => {
    await expect(courseStudyApi.load('not-installed', 'glossary')).rejects.toThrow(
      'No installed course pack has a "not-installed" study kit',
    );
  });

  it('unwraps the default export of a part module', async () => {
    const toolkit = asStudyToolkit({
      schema: 1,
      courseId: 'demo',
      title: 'Demo',
      subtitle: '',
      decisionTree: { id: 't', title: 'T', summary: '', rootId: 'r', nodes: {} },
      calculators: [],
      comparisonMatrices: [],
      idiomTranslators: [],
      memoryInspectors: [],
      refactorClinics: [],
      referenceDecks: [],
      realWorldScenarios: [],
    });
    const flashcards = vi.fn(async () => ({ default: [] }));
    const api = createCourseStudyApi([
      {
        id: 'demo',
        title: 'Demo',
        source: '@acme/course-demo',
        load: {
          toolkit: async () => ({ default: toolkit, toolkit }),
          flashcards,
          glossary: async () => ({ default: [] }),
          cheatsheet: async () => ({ default: { courseId: 'demo' } }),
        },
      },
    ]);
    expect(api.kits).toEqual([
      { id: 'demo', title: 'Demo', packageName: '@acme/course-demo', path: '/learn/map/demo' },
    ]);
    expect(flashcards).not.toHaveBeenCalled();
    expect(await api.load('demo', 'toolkit')).toBe(toolkit);
    expect(await api.load('demo', 'flashcards')).toEqual([]);
  });

  it('serves the Tech Encyclopedia deck and entry names with their reader paths', async () => {
    const deck = await courseStudyApi.loadEncyclopediaDeck();
    expect(deck.length).toBeGreaterThan(0);
    for (const card of deck.slice(0, 5)) {
      expect(card.path).toBe(`/learn/tech/${encodeURIComponent(card.entryId)}`);
      expect(card.entryName).not.toBe('');
    }
    const entries = await courseStudyApi.loadEncyclopediaEntries();
    const typescript = entries.find((entry) => entry.id === 'typescript');
    expect(typescript).toMatchObject({ name: 'TypeScript', path: '/learn/tech/typescript' });
    expect(typescript?.aliases).toContain('ts');
    expect(typescript?.aliases).not.toContain('TypeScript');
  });

  it('opens catalog items in Studio and is what the Learn host exposes', () => {
    expect(courseStudyApi.itemPath('two sum')).toBe('/learn/studio?item=two%20sum');
    const host = createPlatformHost(
      {
        viewer: { signedIn: false, displayName: '', staff: false },
        navigate: vi.fn(),
        notify: vi.fn(),
        isFlagEnabled: () => true,
      },
      'course-workbench',
    );
    expect(host.courseStudy).toBe(courseStudyApi);
  });
});
