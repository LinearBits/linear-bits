/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerSurfaceSlots } from '@/components/shared/surfaceSlotRegistry';
import type { SpecStep } from '../scribble/spec/scribbleSpec';
import { lessonBookExtrasFromBody } from '../lessonBookExtras';

const openProblem = vi.fn();

vi.mock('@/surfaces/learning/learn/orbit/OrbitButton', () => ({ OrbitButton: () => null }));
vi.mock('@/hooks/useProblemPager', () => ({
  resolveStudioPagerNeighbors: () => null,
  useProblemPagerNavigation: () => ({ navigate: () => false }),
}));
vi.mock('@/store/workspace', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/workspace')>()),
  useOptionalWorkspaceNavigation: () => ({ openProblem }),
}));
vi.mock('@/content/catalogStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/content/catalogStore')>();
  const titles: Record<string, { title: string; kind: string }> = {
    'ext-math-limits-continuity': { title: 'Continuity & Rates of Change', kind: 'reading' },
  };
  const live = { getItem: (id: string) => titles[id] };
  return { ...actual, useLiveCatalog: () => live };
});

const { LessonStudyRow } = await import('./LessonStudyRow');

const animation: SpecStep = {
  id: 'animate',
  label: 'Squeeze',
  title: 'Close in on the hole',
  tone: 'blue',
  body: ['Watch x creep toward 1 from both sides.'],
  scene: {
    kind: 'plot',
    x: { min: 0, max: 2 },
    y: { min: 0, max: 3 },
    curves: [
      {
        points: [
          [0, 1],
          [2, 3],
        ],
        tone: 'blue',
        label: 'x + 1',
      },
    ],
    frames: [
      {
        hint: 'From the left',
        points: [
          { x: 0.9, y: 1.9, tone: 'pink', label: 'x = 0.9' },
          { x: 1, y: 2, tone: 'blue', open: true },
        ],
        board: [{ label: 'f(x)', value: '1.9' }],
      },
      {
        hint: 'From the right',
        points: [{ x: 1.1, y: 2.1, tone: 'pink' }],
        bars: [{ x: 0, width: 0.5, height: 1.25, tone: 'green' }],
        shade: { curve: 0, from: 0, to: 1, tone: 'orange' },
        segments: [{ from: [0, 1], to: [2, 3], tone: 'ink', label: 'secant' }],
        board: [{ label: 'f(x)', value: '2.1' }],
      },
    ],
  },
};

const body = {
  blocks: [],
  lessonBook: {
    animation,
    doodles: {
      title: 'Limits with doodles',
      kicker: 'Sneak up on a hole',
      steps: [
        {
          id: 'story',
          label: 'Story',
          title: 'A hole in the road',
          tone: 'pink',
          body: ['A road with one missing stone.'],
          scene: { kind: 'story', props: [{ icon: 'car', label: 'car', tone: 'blue' }] },
        },
      ],
    },
    game: 'binary-search',
    similar: ['ext-math-limits-continuity', 'not-in-catalog'],
  },
};

describe('lessonBookExtrasFromBody', () => {
  it('reads the study row from a lesson body and drops malformed parts', () => {
    const extras = lessonBookExtrasFromBody(body);
    expect(extras.animation?.id).toBe('animate');
    expect(extras.doodles?.steps).toHaveLength(1);
    expect(extras.game).toBe('binary-search');
    expect(extras.similar).toEqual(['ext-math-limits-continuity', 'not-in-catalog']);

    expect(lessonBookExtrasFromBody(null)).toEqual({});
    // Scenes the renderer would walk into undefined arrays never reach it.
    for (const scene of [
      { kind: 'story' },
      { kind: 'array', frames: [{ hint: 'x' }] },
      {
        kind: 'plot',
        x: { min: 0, max: 1 },
        y: { min: 0, max: 1 },
        curves: [{ points: [1, 2] }],
        frames: [{ hint: 'x' }],
      },
      { kind: 'code', code: 'x', notes: ['not a note'], cost: {} },
    ]) {
      expect(
        lessonBookExtrasFromBody({
          lessonBook: { doodles: { title: 't', kicker: '', steps: [{ ...animation, scene }] } },
        }),
        scene.kind,
      ).toEqual({});
    }
    expect(lessonBookExtrasFromBody({ lessonBook: { similar: ['a', 'a', 'b'] } }).similar).toEqual([
      'a',
      'b',
    ]);
    expect(
      lessonBookExtrasFromBody({
        lessonBook: {
          animation: { ...animation, scene: { kind: 'story', props: [] } },
          doodles: { title: 'x', kicker: '', steps: [{ id: 'a' }] },
          game: '  ',
          similar: [1, ''],
        },
      }),
    ).toEqual({});
  });
});

describe('LessonStudyRow', () => {
  afterEach(() => {
    cleanup();
    openProblem.mockReset();
    registerSurfaceSlots({ ProblemMemoryRoomButton: null });
  });

  it('shows Animate, Games, Similar and Doodles chips and opens each', async () => {
    render(
      <div className="lesson-surface" data-lesson-skin="notebook">
        <LessonStudyRow
          lessonId="ext-math-limits-intuition"
          title="Limits"
          extras={lessonBookExtrasFromBody(body)}
        />
      </div>,
    );
    const row = screen.getByRole('group', { name: 'Study Limits' });
    const labels = [...row.querySelectorAll('.nb-lesson-study__label')].map((n) => n.textContent);
    expect(labels).toEqual(['Animate', 'Memory Room', 'Games', 'Similar', 'Doodles']);
    expect(within(row).getByRole('button', { name: /Bisect/ })).toBeTruthy();

    fireEvent.click(within(row).getByRole('button', { name: /Lessons and problems similar/ }));
    const menu = screen.getByRole('list', { name: 'Similar' });
    // Only ids the catalog knows are listed.
    expect(within(menu).getAllByRole('button')).toHaveLength(1);
    fireEvent.click(within(menu).getByRole('button', { name: 'Continuity & Rates of Change' }));
    expect(openProblem).toHaveBeenCalledWith('ext-math-limits-continuity');

    fireEvent.click(within(row).getByRole('button', { name: 'Animate Limits' }));
    const dialog = await screen.findByRole('dialog', {}, { timeout: 10_000 });
    // Animate opens playing; the plot draws the hole as a hollow dot.
    expect(within(dialog).getByRole('button', { name: /Stop/ })).toBeTruthy();
    expect(within(dialog).getByRole('img', { name: /Close in on the hole/ })).toBeTruthy();
    expect(dialog.textContent).toContain('x = 0.9');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next move' }));
    await waitFor(() => expect(dialog.textContent).toContain('secant'));
  });

  it('falls back to the lesson tags when its game id is unknown', () => {
    render(
      <div className="lesson-surface" data-lesson-skin="notebook">
        <LessonStudyRow
          lessonId="ext-math-other"
          title="Other"
          extras={{ game: 'no-such-game' }}
          tags={['binary-search']}
        />
      </div>,
    );
    const row = screen.getByRole('group', { name: 'Study Other' });
    expect(within(row).getByRole('button', { name: /Bisect/ })).toBeTruthy();
  });

  it('hides a chip the lesson does not have', () => {
    render(
      <div className="lesson-surface" data-lesson-skin="notebook">
        <LessonStudyRow lessonId="ext-math-plain" title="Plain" extras={{}} />
      </div>,
    );
    const row = screen.getByRole('group', { name: 'Study Plain' });
    expect(within(row).queryByRole('button', { name: /Animate/ })).toBeNull();
    expect(within(row).queryByRole('button', { name: /doodles/ })).toBeNull();
    expect(within(row).queryByRole('button', { name: /similar/i })).toBeNull();
  });

  it('mounts ProblemMemoryRoomButton only when the lesson id has an authored Memory Room spec', () => {
    registerSurfaceSlots({
      ProblemMemoryRoomButton: ({ itemId, label }) => (
        <button type="button" tabIndex={0} data-testid="memory-room-slot">
          {itemId}:{label}
        </button>
      ),
    });

    const { rerender } = render(
      <div className="lesson-surface" data-lesson-skin="notebook">
        <LessonStudyRow
          lessonId="trees-recursion-subtree"
          title="Recursion on trees: a subtree is a smaller tree"
          extras={{}}
        />
      </div>,
    );
    expect(screen.queryByTestId('memory-room-slot')).toBeNull();

    rerender(
      <div className="lesson-surface" data-lesson-skin="notebook">
        <LessonStudyRow lessonId="pattern-two-pointers" title="Two pointers" extras={{}} />
      </div>,
    );
    expect(screen.queryByTestId('memory-room-slot')).toBeNull();

    rerender(
      <div className="lesson-surface" data-lesson-skin="notebook">
        <LessonStudyRow
          lessonId="dp-longest-increasing-subsequence"
          title="Longest increasing subsequence"
          extras={{}}
        />
      </div>,
    );
    expect(screen.queryByTestId('memory-room-slot')).toBeNull();

    rerender(
      <div className="lesson-surface" data-lesson-skin="notebook">
        <LessonStudyRow lessonId="two-sum-sorted" title="Two Sum II" extras={{}} />
      </div>,
    );
    expect(screen.getByTestId('memory-room-slot').textContent).toBe('two-sum-sorted:Two Sum II');
  });
});
