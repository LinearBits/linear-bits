import { describe, expect, it } from 'vitest';
import { mergeCourses } from './mergeCourses';
import type { CourseDef } from './types';

describe('mergeCourses', () => {
  it('dedupes an imported id that collides with a curated item in a DIFFERENT topic', () => {
    // 'clone-graph' is curated under the 'bfs' topic. The imported library ships it
    // again — under the flat reference topic it would land in a different topic, so the
    // old per-topic dedup missed it and produced a duplicate catalog id.
    const curated: CourseDef[] = [
      {
        id: 'graphs',
        title: 'Graphs',
        topics: [{ id: 'bfs', title: 'BFS', items: [{ id: 'clone-graph', kind: 'problem' }] }],
      },
    ];
    const imported: CourseDef[] = [
      {
        id: 'lib-graph',
        title: 'Graph library',
        topics: [
          {
            id: 'lib-graph-all',
            title: 'All',
            items: [
              { id: 'clone-graph', kind: 'problem' }, // collides across topics → must drop
              { id: 'course-schedule', kind: 'problem' }, // unique → must be added
            ],
          },
        ],
      },
    ];

    const merged = mergeCourses(curated, imported);
    const graphs = merged.find((c) => c.id === 'graphs');
    const allIds = graphs?.topics.flatMap((t) => t.items.map((i) => i.id)) ?? [];

    expect(allIds.filter((id) => id === 'clone-graph')).toHaveLength(1);
    const ref = graphs?.topics.find((t) => t.id === 'graphs-reference');
    expect(ref?.items.map((i) => i.id)).toEqual(['course-schedule']);
    expect(ref?.items[0]).toMatchObject({
      curriculumRole: 'reference',
      requiredForCompletion: false,
    });
  });

  it('still merges genuinely new imported items into the reference topic', () => {
    const curated: CourseDef[] = [
      { id: 'graphs', title: 'Graphs', topics: [{ id: 'bfs', title: 'BFS', items: [] }] },
    ];
    const imported: CourseDef[] = [
      {
        id: 'lib-graph',
        title: 'Graph library',
        topics: [
          { id: 'lib-graph-all', title: 'All', items: [{ id: 'word-ladder', kind: 'problem' }] },
        ],
      },
    ];

    const merged = mergeCourses(curated, imported);
    const ref = merged
      .find((c) => c.id === 'graphs')
      ?.topics.find((t) => t.id === 'graphs-reference');
    expect(ref?.items.map((i) => i.id)).toEqual(['word-ladder']);
    expect(ref?.items[0]).toMatchObject({
      curriculumRole: 'reference',
      requiredForCompletion: false,
    });
  });

  it('keeps only the first of two imported items that share a pluginId', () => {
    const curated: CourseDef[] = [
      { id: 'graphs', title: 'Graphs', topics: [{ id: 'bfs', title: 'BFS', items: [] }] },
    ];
    const imported: CourseDef[] = [
      {
        id: 'lib-graph',
        title: 'Graph library',
        topics: [
          {
            id: 'lib-graph-all',
            title: 'All',
            items: [
              { id: 'word-ladder', kind: 'problem', pluginId: 'word-ladder' },
              { id: 'word-ladder-ii', kind: 'problem', pluginId: 'word-ladder' },
            ],
          },
        ],
      },
    ];

    const ref = mergeCourses(curated, imported)
      .find((c) => c.id === 'graphs')
      ?.topics.find((t) => t.id === 'graphs-reference');
    expect(ref?.items.map((i) => i.id)).toEqual(['word-ladder']);
  });

  it('does not rewrite the ids of curated items already in the reference topic', () => {
    const curated: CourseDef[] = [
      {
        id: 'graphs',
        title: 'Graphs',
        topics: [
          {
            id: 'graphs-reference',
            title: 'Reference problems',
            items: [{ id: 'Curated-Mixed-Case', kind: 'problem' }],
          },
        ],
      },
    ];
    const imported: CourseDef[] = [
      {
        id: 'lib-graph',
        title: 'Graph library',
        topics: [
          { id: 'lib-graph-all', title: 'All', items: [{ id: 'word-ladder', kind: 'problem' }] },
        ],
      },
    ];

    const ref = mergeCourses(curated, imported)
      .find((c) => c.id === 'graphs')
      ?.topics.find((t) => t.id === 'graphs-reference');
    expect(ref?.items.map((i) => i.id)).toEqual(['Curated-Mixed-Case', 'word-ladder']);
  });
});
