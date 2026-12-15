import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  IDLE_IDEA_BOARD_RUN,
  buildRunOrder,
  clampRunMinutes,
  clampRunPace,
  ideaBoardRunMap,
  projectRun,
  readIdeaBoardRun,
  runMinutesOf,
  runPlan,
  sameRunProjection,
  writeIdeaBoardRun,
  type IdeaBoardRunStored,
} from './ideaBoardRun';

type Meta = Record<string, string | number | boolean>;
const card = (
  id: string,
  x: number,
  y: number,
  sectionId: string | null = null,
  meta: Meta = {},
) => ({
  id,
  x,
  y,
  sectionId,
  meta,
});
const link = (source: string, target: string) => ({ source, target });

describe('buildRunOrder', () => {
  it('walks a chain sources-first regardless of position', () => {
    const notes = [card('c', 0, 0), card('a', 400, 400), card('b', 200, 200)];
    expect(buildRunOrder(notes, [link('a', 'b'), link('b', 'c')], [])).toEqual(['a', 'b', 'c']);
  });

  it('breaks branch ties by section order, then y, then x', () => {
    const notes = [
      card('root', 0, 0),
      card('low', 300, 200),
      card('high', 300, 0),
      card('left', 100, 200),
      card('framed', 300, 500, 's1'),
    ];
    const links = [
      link('root', 'low'),
      link('root', 'high'),
      link('root', 'left'),
      link('root', 'framed'),
    ];
    // `framed` sits in the first section, so it wins over loose cards higher up.
    expect(buildRunOrder(notes, links, [{ id: 's1' }])).toEqual([
      'root',
      'framed',
      'high',
      'left',
      'low',
    ]);
  });

  it('waits for every input before a merge card', () => {
    const notes = [
      card('a', 0, 0),
      card('b', 0, 300),
      card('merge', 300, 100),
      card('tail', 600, 0),
    ];
    const links = [link('a', 'merge'), link('b', 'merge'), link('a', 'tail')];
    expect(buildRunOrder(notes, links, [])).toEqual(['a', 'tail', 'b', 'merge']);
  });

  it('puts unconnected cards after the flow, by section then position', () => {
    const notes = [
      card('loose-low', 0, 900),
      card('loose-framed', 0, 950, 's1'),
      card('a', 500, 500),
      card('b', 800, 500),
    ];
    expect(buildRunOrder(notes, [link('a', 'b')], [{ id: 's1' }])).toEqual([
      'a',
      'b',
      'loose-framed',
      'loose-low',
    ]);
  });

  it('survives cycles, entering where a processed link already points', () => {
    const notes = [card('start', 0, 0), card('x', 0, 100), card('y', 0, 200), card('z', 0, 300)];
    // start → y → z → x → y   (x is above y, but y is where the flow enters the loop)
    const links = [link('start', 'y'), link('y', 'z'), link('z', 'x'), link('x', 'y')];
    expect(buildRunOrder(notes, links, [])).toEqual(['start', 'y', 'z', 'x']);
    // A closed loop with no way in starts at the first card by position.
    const ring = [card('p', 0, 50), card('q', 0, 0), card('r', 0, 100)];
    const loop = [link('p', 'q'), link('q', 'r'), link('r', 'p')];
    expect(buildRunOrder(ring, loop, [])).toEqual(['q', 'r', 'p']);
  });

  it('ignores self links, dangling links and duplicates', () => {
    const notes = [card('a', 0, 0), card('b', 0, 100)];
    const links = [link('a', 'a'), link('a', 'ghost'), link('b', 'a'), link('b', 'a')];
    expect(buildRunOrder(notes, links, [])).toEqual(['b', 'a']);
  });

  it('drops muted cards but keeps the flow through them', () => {
    const notes = [card('a', 0, 0), card('b', 0, 300, null, { muted: true }), card('c', 0, 100)];
    const links = [link('a', 'b'), link('b', 'c')];
    expect(buildRunOrder(notes, links, [])).toEqual(['a', 'c']);
    expect(buildRunOrder(notes, links, [], { includeMuted: true })).toEqual(['a', 'b', 'c']);
  });

  it('starts at fromId and ignores an unknown one', () => {
    const notes = [card('a', 0, 0), card('b', 100, 0), card('c', 200, 0), card('d', 0, 400)];
    const links = [link('a', 'b'), link('b', 'c')];
    expect(buildRunOrder(notes, links, [], { fromId: 'b' })).toEqual(['b', 'c', 'd']);
    expect(buildRunOrder(notes, links, [], { fromId: 'nope' })).toEqual(['a', 'b', 'c', 'd']);
  });

  it('starting from a muted card begins at the next playable one', () => {
    const notes = [card('a', 0, 0), card('b', 100, 0, null, { muted: true }), card('c', 200, 0)];
    const links = [link('a', 'b'), link('b', 'c')];
    expect(buildRunOrder(notes, links, [], { fromId: 'b' })).toEqual(['c']);
  });
});

describe('minutes and pace', () => {
  it('clamps pace and per-card minutes', () => {
    expect(clampRunPace(0)).toBe(1);
    expect(clampRunPace(400)).toBe(60);
    expect(clampRunPace('x')).toBe(5);
    expect(clampRunMinutes(null)).toBeNull();
    expect(clampRunMinutes(0)).toBeNull();
    expect(clampRunMinutes(2.4)).toBe(2);
    expect(clampRunMinutes(999)).toBe(180);
    expect(runMinutesOf({ meta: { minutes: 12 } }, 5)).toBe(12);
    expect(runMinutesOf({ meta: {} }, 7)).toBe(7);
  });
});

describe('projectRun', () => {
  const plan = ['a', 'b', 'c'];
  const minute = 60_000;
  const eligible = () => true;
  const duration = () => minute;
  const running = (patch: Partial<IdeaBoardRunStored> = {}): IdeaBoardRunStored => ({
    ...IDLE_IDEA_BOARD_RUN,
    status: 'running',
    order: plan,
    activeId: 'a',
    startedAt: 1_000,
    ...patch,
  });

  it('keeps the step while time remains', () => {
    const projection = projectRun(running(), plan, eligible, duration, 31_000);
    expect(projection).toMatchObject({ status: 'running', activeId: 'a', stepElapsedMs: 30_000 });
    expect(sameRunProjection(running(), projection)).toBe(true);
  });

  it('advances through every elapsed step from the scheduled end', () => {
    const projection = projectRun(running(), plan, eligible, duration, 1_000 + 2 * minute + 5_000);
    expect(projection).toMatchObject({
      status: 'running',
      activeId: 'c',
      elapsedMs: 0,
      startedAt: 1_000 + 2 * minute,
      stepElapsedMs: 5_000,
    });
  });

  it('counts banked time and finishes after the last step', () => {
    const banked = running({ activeId: 'c', elapsedMs: 50_000 });
    expect(projectRun(banked, plan, eligible, duration, 11_000).status).toBe('finished');
    expect(projectRun(banked, plan, eligible, duration, 5_000).stepElapsedMs).toBe(54_000);
  });

  it('holds a paused step and skips cards muted mid-run', () => {
    const paused = running({ status: 'paused', startedAt: null, elapsedMs: 20_000 });
    expect(projectRun(paused, plan, eligible, duration, 10 * minute)).toMatchObject({
      status: 'paused',
      activeId: 'a',
      stepElapsedMs: 20_000,
    });
    const skipA = (id: string) => id !== 'a';
    // The next card starts fresh rather than inheriting the skipped card's time.
    expect(projectRun(paused, plan, skipA, duration, 0)).toMatchObject({
      activeId: 'b',
      stepElapsedMs: 0,
    });
  });

  it('gives the next card a fresh step when the running card is deleted', () => {
    const fourMinutesIn = running({ activeId: 'a', startedAt: 0, elapsedMs: 0 });
    const fiveMinutes = () => 5 * minute;
    const projection = projectRun(fourMinutesIn, ['b', 'c'], eligible, fiveMinutes, 4 * minute);
    expect(projection).toMatchObject({
      status: 'running',
      activeId: 'b',
      stepElapsedMs: 0,
      startedAt: 4 * minute,
    });
  });

  it('keeps a section run inside its scope when cards are added', () => {
    const scoped = running({ order: ['a', 'b'], scope: ['a', 'b', 'late'] });
    expect(runPlan(scoped, ['a', 'outside', 'b', 'late'])).toEqual(['a', 'b', 'late']);
  });

  it('appends cards added mid-run to the plan', () => {
    expect(runPlan(running(), ['a', 'new', 'b', 'c'])).toEqual(['a', 'b', 'c', 'new']);
    expect(runPlan({ ...running(), status: 'finished' }, ['a', 'new'])).toEqual(plan);
    // A run started from `b` leaves the cards that flow before it out.
    const fromB = running({ order: ['b', 'c'], from: 'b', activeId: 'b' });
    expect(runPlan(fromB, ['a', 'b', 'c', 'new'])).toEqual(['b', 'c', 'new']);
  });
});

describe('run map', () => {
  it('round-trips through its own Yjs map and sanitises bad values', () => {
    const doc = new Y.Doc();
    expect(readIdeaBoardRun(doc)).toEqual(IDLE_IDEA_BOARD_RUN);
    writeIdeaBoardRun(doc, {
      status: 'running',
      order: ['a', 'b'],
      activeId: 'a',
      startedAt: 5,
      pace: 3,
    });
    expect(readIdeaBoardRun(doc)).toEqual({
      status: 'running',
      order: ['a', 'b'],
      from: null,
      activeId: 'a',
      startedAt: 5,
      elapsedMs: 0,
      pace: 3,
      scope: null,
    });
    writeIdeaBoardRun(doc, { startedAt: null });
    expect(readIdeaBoardRun(doc).startedAt).toBeNull();
    const map = ideaBoardRunMap(doc);
    map.set('status', 'exploded');
    map.set('order', ['a', 7, 'a']);
    map.set('pace', 900);
    expect(readIdeaBoardRun(doc)).toMatchObject({ status: 'idle', order: ['a'], pace: 60 });
  });

  it('skips writing an unchanged order', () => {
    const doc = new Y.Doc();
    writeIdeaBoardRun(doc, { order: ['a', 'b'] });
    let updates = 0;
    doc.on('update', () => updates++);
    writeIdeaBoardRun(doc, { order: ['a', 'b'] });
    expect(updates).toBe(0);
  });
});
