import { describe, expect, it } from 'vitest';
import { courseCompletionProgress } from './courseCompletion';
import { catalogFromApi, courseDefsFromApi } from './catalogFromApiCore';
import type { ApiContentCourse } from '@/platform/api/contentApi';

const sample: ApiContentCourse[] = [
  {
    id: 'c1',
    courseGroupId: 'c1-group',
    title: 'Course',
    group: 'curated',
    family: 'Algorithms',
    problemCount: 1,
    topics: [
      {
        id: 't1',
        title: 'Topic',
        items: [
          {
            id: 'p1',
            kind: 'problem',
            title: 'Two Sum',
            difficulty: 'Easy',
            problemId: 'p1',
            pluginId: 'p1',
            svg: '<circle/>',
            curriculumRole: 'reference',
            requiredForCompletion: false,
            skillIds: ['two-pointers'],
            learningObjectives: ['Find a target pair.'],
            contentVersion: '2026-07-23',
          },
          {
            id: 'bad',
            kind: 'video',
            title: 'Should skip',
          },
          {
            id: 'r1',
            kind: 'reading',
            title: 'Intro',
          },
          {
            id: 'q1',
            kind: 'quiz',
            title: 'Published checkpoint',
            lessonBody: {
              kind: 'checkpoint',
              passPct: 90,
              contentVersion: 'published-v2',
              questions: [],
            },
          },
        ],
      },
    ],
  },
];

describe('catalogFromApi', () => {
  it('lets an untitled row inherit its plugin title, then fall back to the id', () => {
    const courses: ApiContentCourse[] = [
      {
        ...sample[0]!,
        topics: [
          {
            id: 't1',
            title: 'Topic',
            items: [
              { id: 'p1', kind: 'problem', title: '', pluginId: 'p1' },
              { id: 'p2', kind: 'problem', title: '  ', pluginId: 'p2' },
            ],
          },
        ],
      },
    ];
    const built = catalogFromApi(courses, [], {
      getPluginMeta: (id) => (id === 'p1' ? { title: 'Two Sum' } : undefined) as never,
    });
    expect(built?.getItem('p1')?.title).toBe('Two Sum');
    expect(built?.getItem('p2')?.title).toBe('p2');
  });

  it('returns null only when API is unavailable', () => {
    expect(catalogFromApi(null)).toBeNull();
    expect(catalogFromApi(undefined)).toBeNull();
  });

  it('treats empty array as a valid API catalog', () => {
    const cat = catalogFromApi([]);
    expect(cat).not.toBeNull();
    expect(cat!.courses).toHaveLength(0);
    expect(cat!.items).toHaveLength(0);
  });

  it('builds a catalog and skips unknown kinds', () => {
    const cat = catalogFromApi(sample);
    expect(cat).not.toBeNull();
    expect(cat!.courses).toHaveLength(1);
    expect(cat!.items.map((i) => i.id).sort()).toEqual(['p1', 'q1', 'r1']);
    expect(cat!.getItem('p1')?.svg).toBe('<circle/>');
    expect(cat!.getItem('p1')?.pluginId).toBe('p1');
    expect(cat!.getItem('p1')).toMatchObject({
      curriculumRole: 'reference',
      requiredForCompletion: false,
      skillIds: ['two-pointers'],
      learningObjectives: ['Find a target pair.'],
      contentVersion: '2026-07-23',
    });
    expect(cat!.getItem('r1')?.lessonId).toBe('r1');
    expect(cat!.getItem('r1')).toMatchObject({
      curriculumRole: 'core',
      requiredForCompletion: true,
    });
    expect(cat!.getItem('q1')).toMatchObject({
      curriculumRole: 'assessment',
      requiredForCompletion: true,
      passPct: 90,
      contentVersion: 'published-v2',
    });
  });

  it('counts a repeated lesson once across course topics', () => {
    const catalog = catalogFromApi([
      sample[0]!,
      {
        ...sample[0]!,
        id: 'c2',
        topics: [
          {
            id: 't2',
            title: 'Later topic',
            items: [{ id: 'r1', kind: 'reading', title: 'Repeated intro' }],
          },
        ],
      },
    ])!;

    expect(catalog.items.map((item) => item.id)).toEqual(['p1', 'r1', 'q1']);
    expect(catalog.courses[0]?.topics[1]?.items).toEqual([]);
    expect(catalog.curriculumAdjacent('r1').total).toBe(2);
    expect(courseCompletionProgress(catalog.courses[0]!, (id) => id === 'r1')).toBe(1 / 2);
  });

  it('courseDefsFromApi preserves course metadata', () => {
    const defs = courseDefsFromApi(sample);
    expect(defs[0]?.id).toBe('c1');
    expect(defs[0]?.courseGroupId).toBe('c1-group');
    expect(defs[0]?.topics[0]?.items).toHaveLength(3);
  });

  it('preserves the canonical problem identity when legacy API rows omit plugin ids', () => {
    const [definition] = courseDefsFromApi([
      {
        id: 'algorithms',
        title: 'Algorithms',
        group: 'curated',
        family: 'Algorithms',
        problemCount: 1,
        topics: [
          {
            id: 'graphs',
            title: 'Graphs',
            items: [
              {
                id: 'dijkstra',
                kind: 'problem',
                title: 'Dijkstra',
              },
            ],
          },
        ],
      },
    ]);

    expect(definition?.topics[0]?.items[0]?.pluginId).toBe(
      'imp-6-find-shortest-path-with-dijkstra-s',
    );
  });
});

describe('legacy alias plugin identity does not depend on the payload shape', () => {
  const LEGACY = 'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation-';
  const CURATED = 'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation';

  // The public catalog redacts problemId/pluginId; the admin catalog ships them.
  // A legacy alias arriving as its own item must resolve to one plugin id either
  // way — otherwise the same row is two rooms for a signed-out visitor and one
  // for an admin.
  const courses = (withProblemId: boolean): ApiContentCourse[] => [
    {
      id: 'strings',
      courseGroupId: 'strings-group',
      title: 'Strings',
      group: 'curated',
      family: 'Algorithms',
      problemCount: 1,
      topics: [
        {
          id: 'prep-strings-all',
          title: 'All strings',
          items: [
            {
              id: LEGACY,
              kind: 'problem',
              title: 'Number of Steps to Reduce a Number in Binary to One',
              difficulty: 'Easy',
              ...(withProblemId ? { problemId: LEGACY } : {}),
            },
          ],
        },
      ],
    },
  ];

  it('resolves to the curated plugin id with and without problemId', () => {
    const redacted = catalogFromApi(courses(false));
    const enriched = catalogFromApi(courses(true));

    expect(redacted?.getItem(LEGACY)?.pluginId).toBe(CURATED);
    expect(enriched?.getItem(LEGACY)?.pluginId).toBe(CURATED);
  });
});
