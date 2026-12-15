import { describe, expect, it } from 'vitest';
import type { Course, Item } from '@/content';
import type { GraphInputs } from '@/domain/learn/mapTypes';
import { mapNodeId } from '@/domain/learn/mapTypes';
import {
  buildAtlasGraph,
  buildCourseGraph,
  courseProgress,
  itemMapStatus,
  type AtlasLabDef,
} from './courseGraph';

function makeItem(id: string, over: Partial<Item> = {}): Item {
  return {
    id,
    kind: 'problem',
    title: `Title of ${id}`,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'c1',
    topicId: 't1',
    curriculumRole: 'practice',
    requiredForCompletion: true,
    skillIds: ['skill'],
    learningObjectives: ['Solve it.'],
    contentVersion: 'v1',
    ...over,
  };
}

function makeCourse(over: Partial<Course> = {}): Course {
  return {
    id: 'c1',
    title: 'Course One',
    topics: [
      {
        id: 't1',
        title: 'Topic One',
        courseId: 'c1',
        items: [
          makeItem('a', { difficulty: 'Easy', estimatedMinutes: 10 }),
          makeItem('b'),
          makeItem('c', { kind: 'reading' }),
        ],
      },
      {
        id: 't2',
        title: 'Topic Two',
        courseId: 'c1',
        items: [
          makeItem('d', { topicId: 't2', prereqs: ['a', 'external-x'] }),
          makeItem('e', { topicId: 't2', kind: 'quiz' }),
        ],
      },
    ],
    ...over,
  };
}

function makeInputs(over: Partial<GraphInputs> = {}): GraphInputs {
  return {
    isComplete: () => false,
    isMastered: () => false,
    attempted: () => false,
    reviewDue: () => false,
    proficiency: () => 0,
    unlocked: () => true,
    lockVerdict: () => ({ locked: false }),
    ...over,
  };
}

describe('itemMapStatus', () => {
  it('returns mastered when mastered and no review is due', () => {
    const inputs = makeInputs({ isMastered: (id) => id === 'a' });
    expect(itemMapStatus(makeItem('a'), inputs)).toBe('mastered');
  });

  it('returns review-due when mastered but retention slipped', () => {
    const inputs = makeInputs({
      isMastered: (id) => id === 'a',
      reviewDue: (id) => id === 'a',
    });
    expect(itemMapStatus(makeItem('a'), inputs)).toBe('review-due');
  });

  it('review-due applies to completed items with a due card', () => {
    const inputs = makeInputs({
      isComplete: (id) => id === 'a',
      reviewDue: (id) => id === 'a',
    });
    expect(itemMapStatus(makeItem('a'), inputs)).toBe('review-due');
  });

  it('review-due does not apply to untouched available items', () => {
    const inputs = makeInputs({ reviewDue: () => true });
    expect(itemMapStatus(makeItem('a'), inputs)).toBe('available');
  });

  it('returns locked when not unlocked', () => {
    const inputs = makeInputs({ unlocked: () => false, attempted: () => true });
    expect(itemMapStatus(makeItem('a'), inputs)).toBe('locked');
  });

  it('returns locked when the shared verdict paywalls the item', () => {
    const inputs = makeInputs({ lockVerdict: () => ({ locked: true, reason: 'plan' }) });
    expect(itemMapStatus(makeItem('a'), inputs)).toBe('locked');
  });

  it('ignores a stale painted locked bit when the shared verdict says open', () => {
    // A guest snapshot painted locked:true outlives sign-in; the verdict
    // (which knows the viewer) out-ranks it.
    const inputs = makeInputs();
    expect(itemMapStatus(makeItem('a', { locked: true }), inputs)).toBe('available');
  });

  it('returns in-progress when unlocked and attempted', () => {
    const inputs = makeInputs({ attempted: (id) => id === 'a' });
    expect(itemMapStatus(makeItem('a'), inputs)).toBe('in-progress');
  });

  it('returns available otherwise', () => {
    expect(itemMapStatus(makeItem('a'), makeInputs())).toBe('available');
  });

  describe('optional items', () => {
    const optional = makeItem('opt', { requiredForCompletion: false, prereqs: ['a'] });

    it('never sit behind the prerequisite ladder', () => {
      const inputs = makeInputs({ unlocked: () => false });
      expect(itemMapStatus(optional, inputs)).toBe('available');
    });

    it('still surface a due review once completed, like required items', () => {
      const inputs = makeInputs({ isComplete: () => true, reviewDue: () => true });
      expect(itemMapStatus(optional, inputs)).toBe('review-due');
    });

    it('read in-progress when completed with nothing due', () => {
      const inputs = makeInputs({ isComplete: () => true });
      expect(itemMapStatus(optional, inputs)).toBe('in-progress');
    });
  });
});

describe('buildCourseGraph', () => {
  it('emits a label node per topic and a card node per item', () => {
    const graph = buildCourseGraph(makeCourse(), makeInputs());
    const labels = graph.nodes.filter((n) => n.type === 'mapLabel');
    const cards = graph.nodes.filter((n) => n.type === 'mapCard');
    expect(labels.map((n) => n.id)).toEqual(['map:label:t1', 'map:label:t2']);
    expect(labels[0]!.data).toMatchObject({ title: 'Topic One', index: 0, count: 3 });
    expect(labels[1]!.data).toMatchObject({ title: 'Topic Two', index: 1, count: 2 });
    expect(cards.map((n) => n.id)).toEqual(
      ['a', 'b', 'c', 'd', 'e'].map((id) => mapNodeId('item', id)),
    );
  });

  it('derives card status and fills the ring with proficiency (full when mastered)', () => {
    const inputs = makeInputs({
      isMastered: (id) => id === 'a' || id === 'b',
      reviewDue: (id) => id === 'b',
      attempted: (id) => id === 'c',
      proficiency: (id) => (id === 'a' ? 0.9 : id === 'b' ? 0.4 : id === 'c' ? 0.3 : 0),
    });
    const graph = buildCourseGraph(makeCourse(), inputs);
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    expect(byId.get(mapNodeId('item', 'a'))!.data).toMatchObject({
      status: 'mastered',
      progress: 1,
    });
    // Review-due shows the decayed proficiency — the partial ring invites the review.
    expect(byId.get(mapNodeId('item', 'b'))!.data).toMatchObject({
      status: 'review-due',
      progress: 0.4,
    });
    expect(byId.get(mapNodeId('item', 'c'))!.data).toMatchObject({
      status: 'in-progress',
      progress: 0.3,
    });
    expect(byId.get(mapNodeId('item', 'd'))!.data).toMatchObject({
      status: 'available',
      progress: 0,
    });
  });

  it('adds stable learning steps and topic completion summaries without reordering the catalog', () => {
    const graph = buildCourseGraph(
      makeCourse(),
      makeInputs({ isComplete: (id) => id === 'a' || id === 'd' }),
    );
    const byId = new Map(graph.nodes.map((node) => [node.id, node]));
    expect(byId.get('map:label:t1')!.data).toMatchObject({
      count: 3,
      completed: 1,
      progress: 1 / 3,
    });
    expect(byId.get('map:label:t2')!.data).toMatchObject({
      count: 2,
      completed: 1,
      progress: 1 / 2,
    });
    expect(byId.get(mapNodeId('item', 'a'))!.data.sequence).toEqual({ index: 1, total: 5 });
    expect(byId.get(mapNodeId('item', 'e'))!.data.sequence).toEqual({ index: 5, total: 5 });
  });

  it('lists unmet prereq titles as blockedBy on locked cards, falling back to raw ids', () => {
    const inputs = makeInputs({ unlocked: (id) => id !== 'd' });
    const graph = buildCourseGraph(makeCourse(), inputs);
    const d = graph.nodes.find((n) => n.id === mapNodeId('item', 'd'))!;
    expect(d.data.status).toBe('locked');
    // 'a' resolves to its title; 'external-x' is outside the course so the id passes through.
    expect(d.data.blockedBy).toEqual(['Title of a', 'external-x']);
  });

  it('omits mastered prereqs from blockedBy', () => {
    const inputs = makeInputs({
      unlocked: (id) => id !== 'd',
      isComplete: (id) => id === 'a',
    });
    const graph = buildCourseGraph(makeCourse(), inputs);
    const d = graph.nodes.find((n) => n.id === mapNodeId('item', 'd'))!;
    expect(d.data.blockedBy).toEqual(['external-x']);
  });

  it('names only the prerequisites the unlock graph still gates on', () => {
    // The catalog drops prerequisites it cannot resolve; the card must not
    // resurrect them from the authored list as raw ids.
    const inputs = makeInputs({
      unlocked: (id) => id !== 'd',
      unmetPrereqs: (id) => (id === 'd' ? ['a'] : []),
    });
    const graph = buildCourseGraph(makeCourse(), inputs);
    const d = graph.nodes.find((n) => n.id === mapNodeId('item', 'd'))!;
    expect(d.data.blockedBy).toEqual(['Title of a']);
  });

  it('does not set blockedBy on unlocked cards', () => {
    const graph = buildCourseGraph(makeCourse(), makeInputs());
    const d = graph.nodes.find((n) => n.id === mapNodeId('item', 'd'))!;
    expect(d.data.blockedBy).toBeUndefined();
  });

  it('sets exactly one course-scoped beacon on the mosaic board', () => {
    const graph = buildCourseGraph(
      makeCourse(),
      makeInputs({
        isComplete: (id) => id === 'a' || id === 'b',
        nextUpItemId: 'outside-this-course',
      }),
    );
    const beacons = graph.nodes.filter((n) => n.type === 'mapCard' && n.data.beacon === true);
    expect(beacons.map((n) => n.id)).toEqual([mapNodeId('item', 'c')]);
    expect(graph.beaconNodeId).toBe(mapNodeId('item', 'c'));
    expect(graph.edges).toEqual([]);
  });

  it('skips locked and optional items when selecting the course-scoped beacon', () => {
    const course = makeCourse();
    course.topics[0]!.items[1] = makeItem('b', {
      curriculumRole: 'reference',
      requiredForCompletion: false,
    });
    const graph = buildCourseGraph(
      course,
      makeInputs({
        isComplete: (id) => id === 'a',
        unlocked: (id) => id !== 'c',
        nextUpItemId: 'not-here',
      }),
    );

    expect(graph.beaconNodeId).toBe(mapNodeId('item', 'd'));
    expect(graph.nodes.find((node) => node.id === mapNodeId('item', 'd'))?.data.beacon).toBe(true);
  });

  it('paints a completed optional drill with a due card as review-due, not in-progress', () => {
    const course = makeCourse();
    course.topics[0]!.items[1] = makeItem('b', { requiredForCompletion: false });
    const graph = buildCourseGraph(
      course,
      makeInputs({ isComplete: (id) => id === 'b', reviewDue: (id) => id === 'b' }),
    );
    expect(graph.nodes.find((n) => n.id === mapNodeId('item', 'b'))?.data.status).toBe(
      'review-due',
    );
  });

  it('has no course beacon when every required item is complete', () => {
    const graph = buildCourseGraph(makeCourse(), makeInputs({ isComplete: () => true }));
    expect(graph.beaconNodeId).toBeNull();
    expect(graph.nodes.some((n) => n.data.beacon === true)).toBe(false);
    expect(graph.edges).toEqual([]);
  });

  it('paints a sign-in unlock badge from the shared verdict for a static-catalog guest', () => {
    // Static catalogs carry no painted bits at all — the verdict (positional
    // mirror) is the only lock source, and the fabricated hint must carry the
    // sign-in affordance.
    const inputs = makeInputs({
      lockVerdict: (id) => (id === 'b' ? { locked: true, reason: 'sign-in' } : { locked: false }),
    });
    const graph = buildCourseGraph(makeCourse(), inputs);
    const b = graph.nodes.find((n) => n.id === mapNodeId('item', 'b'))!;
    expect(b.data).toMatchObject({
      status: 'locked',
      paywallLocked: true,
      unlock: { min_plan: 'free', requires_auth: true },
    });
    // Verdict-locked cards never list prereqs — the lock is the paywall.
    expect(b.data.blockedBy).toBeUndefined();
  });

  it('fails closed for a legacy locked verdict', () => {
    const inputs = makeInputs({
      lockVerdict: (id) => (id === 'b' ? { locked: false, reason: 'plan' } : { locked: false }),
    });
    const graph = buildCourseGraph(makeCourse(), inputs);
    const b = graph.nodes.find((n) => n.id === mapNodeId('item', 'b'))!;
    expect(b.data.status).toBe('locked');
    expect(b.data).toMatchObject({
      paywallLocked: true,
      unlock: { min_plan: 'pro' },
    });
    expect(b.ariaLabel).toContain('locked — Pro plan');
  });

  it('names the required plan on a plan-locked problem', () => {
    const inputs = makeInputs({
      lockVerdict: (id) => (id === 'b' ? { locked: false, reason: 'plan' } : { locked: false }),
    });
    const graph = buildCourseGraph(makeCourse(), inputs);
    const b = graph.nodes.find((n) => n.id === mapNodeId('item', 'b'))!;
    expect(b.ariaLabel).toMatch(/locked — Pro plan$/);
  });

  it('hard-locks a legacy sign-in verdict even when its painted bit predates the rule', () => {
    const course = makeCourse();
    course.topics[0]!.items[1] = makeItem('b', {
      locked: true,
      unlock: { min_plan: 'free', requires_auth: true },
    });
    const graph = buildCourseGraph(
      course,
      makeInputs({
        lockVerdict: (id) =>
          id === 'b' ? { locked: false, reason: 'sign-in' } : { locked: false },
      }),
    );
    const b = graph.nodes.find((n) => n.id === mapNodeId('item', 'b'))!;
    expect(b.data.status).toBe('locked');
    expect(b.data.paywallLocked).toBe(true);
    expect(b.data.unlock).toMatchObject({ requires_auth: true });
    expect(b.ariaLabel).toContain('locked — sign in to unlock');
  });

  it('drops a stale painted paywall for a viewer whose verdict says open', () => {
    const course = makeCourse();
    course.topics[0]!.items[1] = makeItem('b', {
      locked: true,
      unlock: { min_plan: 'free', requires_auth: true },
    });
    const graph = buildCourseGraph(course, makeInputs());
    const b = graph.nodes.find((n) => n.id === mapNodeId('item', 'b'))!;
    expect(b.data.paywallLocked).toBeUndefined();
    expect(b.data.unlock).toBeUndefined();
    expect(b.data.status).toBe('available');
  });

  it('carries item tags onto the card so the board can facet by them', () => {
    const graph = buildCourseGraph(
      makeCourse({
        topics: [
          {
            id: 't1',
            title: 'Topic One',
            courseId: 'c1',
            items: [makeItem('a', { tags: ['two-pointers', 'array'] }), makeItem('b')],
          },
        ],
      }),
      makeInputs(),
    );
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    expect(byId.get(mapNodeId('item', 'a'))!.data).toMatchObject({
      tags: ['two-pointers', 'array'],
    });
    // Untagged stays untagged — a board of these hides the tag control.
    expect(byId.get(mapNodeId('item', 'b'))!.data).not.toHaveProperty('tags');
  });

  it('marks the active studio item', () => {
    const graph = buildCourseGraph(makeCourse(), makeInputs({ activeItemId: 'b' }));
    const b = graph.nodes.find((n) => n.id === mapNodeId('item', 'b'))!;
    expect(b.data.active).toBe(true);
  });

  it('ships course maps without graph edges (unlock copy lives on cards)', () => {
    const graph = buildCourseGraph(
      makeCourse(),
      makeInputs({ unlocked: (id) => id !== 'd', isComplete: () => false }),
    );
    expect(graph.edges).toEqual([]);
    const locked = graph.nodes.find((n) => n.id === mapNodeId('item', 'd'));
    expect(locked?.data.status).toBe('locked');
    expect(locked?.data.blockedBy).toEqual(['Title of a', 'external-x']);
  });

  it('produces non-interactive card nodes', () => {
    const graph = buildCourseGraph(makeCourse(), makeInputs());
    for (const node of graph.nodes.filter((n) => n.type === 'mapCard')) {
      expect(node.draggable).toBe(false);
      expect(node.connectable).toBe(false);
    }
  });
});

describe('courseProgress', () => {
  it('is mastered items over all items', () => {
    const inputs = makeInputs({ isComplete: (id) => id === 'a' || id === 'd' });
    expect(courseProgress(makeCourse(), inputs)).toBeCloseTo(2 / 5);
  });

  it('is 0 for an empty course', () => {
    const empty = makeCourse({ topics: [] });
    expect(courseProgress(empty, makeInputs({ isComplete: () => true }))).toBe(0);
  });

  it('is 1 when every item is mastered', () => {
    expect(courseProgress(makeCourse(), makeInputs({ isComplete: () => true }))).toBe(1);
  });
});

describe('buildAtlasGraph', () => {
  const labs: AtlasLabDef[] = [
    { id: 'labs', title: 'Labs', subtitle: 'Experiments', icon: 'flask-conical', meta: '4 labs' },
  ];

  function secondCourse(): Course {
    return makeCourse({
      id: 'c2',
      title: 'Course Two',
      topics: [
        {
          id: 'c2t1',
          title: 'Only Topic',
          courseId: 'c2',
          items: [makeItem('z1', { courseId: 'c2', topicId: 'c2t1' })],
        },
      ],
    });
  }

  it('maps course progress and status onto territory cards', () => {
    const inputs = makeInputs({ isComplete: (id) => id === 'a' });
    const graph = buildAtlasGraph([makeCourse(), secondCourse()], labs, inputs);
    const c1 = graph.nodes.find((n) => n.id === mapNodeId('course', 'c1'))!;
    const c2 = graph.nodes.find((n) => n.id === mapNodeId('course', 'c2'))!;
    expect(c1.data).toMatchObject({ variant: 'course', status: 'in-progress', progress: 1 / 5 });
    expect(c2.data).toMatchObject({ status: 'available', progress: 0 });
  });

  it('marks a fully mastered course as mastered', () => {
    const graph = buildAtlasGraph([secondCourse()], [], makeInputs({ isComplete: () => true }));
    expect(graph.nodes[0]!.data).toMatchObject({ status: 'mastered', progress: 1 });
  });

  it('surfaces review-due on a complete course when any item is due', () => {
    const graph = buildAtlasGraph(
      [secondCourse()],
      [],
      makeInputs({
        isComplete: () => true,
        isMastered: () => true,
        reviewDue: (id) => id === secondCourse().topics[0]!.items[0]!.id,
      }),
    );
    expect(graph.nodes[0]!.data).toMatchObject({ status: 'review-due', progress: 1 });
  });

  it('marks a course with only attempts as in-progress', () => {
    const graph = buildAtlasGraph([secondCourse()], [], makeInputs({ attempted: () => true }));
    expect(graph.nodes[0]!.data).toMatchObject({ status: 'in-progress', progress: 0 });
  });

  it('appends lab territories after courses', () => {
    const graph = buildAtlasGraph([makeCourse()], labs, makeInputs());
    const lab = graph.nodes.find((n) => n.id === mapNodeId('lab', 'labs'))!;
    expect(lab.data).toMatchObject({
      variant: 'lab',
      title: 'Labs',
      subtitle: 'Experiments',
      status: 'available',
      progress: 0,
      icon: 'flask-conical',
      meta: '4 labs',
    });
    expect(graph.nodes[graph.nodes.length - 1]).toBe(lab);
  });

  it('summarizes course composition in meta', () => {
    const graph = buildAtlasGraph([makeCourse()], [], makeInputs());
    // 3 problems, 1 reading, 1 quiz in the fixture course.
    expect(graph.nodes[0]!.data.meta).toBe('3 problems · 1 lesson · 1 checkpoint');
  });

  it('beacons the course containing nextUpItemId', () => {
    const inputs = makeInputs({ nextUpItemId: 'z1' });
    const graph = buildAtlasGraph([makeCourse(), secondCourse()], labs, inputs);
    expect(graph.beaconNodeId).toBe(mapNodeId('course', 'c2'));
    const c2 = graph.nodes.find((n) => n.id === mapNodeId('course', 'c2'))!;
    expect(c2.data.beacon).toBe(true);
    expect(graph.edges).toEqual([]);
  });

  it('ships the atlas as a mosaic with no journey edges', () => {
    const graph = buildAtlasGraph([makeCourse(), secondCourse()], labs, makeInputs());
    expect(graph.edges).toEqual([]);
    expect(graph.nodes).toHaveLength(3);
    expect(graph.beaconNodeId).toBeNull();
  });
});
