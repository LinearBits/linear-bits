import { describe, expect, it } from 'vitest';
import { TOUR_ANCHORS } from './tourAnchors';
import {
  isTourRoute,
  LEARN_FIRST_RUN_TOUR,
  nextLegIndex,
  stepOpensLeg,
  TOUR_ROUTES,
  type TourStep,
} from './tourScript';

const anchorIds = new Set<string>(Object.values(TOUR_ANCHORS));

describe('LEARN_FIRST_RUN_TOUR', () => {
  it('opens and closes on a centred card', () => {
    expect(LEARN_FIRST_RUN_TOUR[0]?.anchor).toBeNull();
    expect(LEARN_FIRST_RUN_TOUR.at(-1)?.anchor).toBeNull();
  });

  it('uses only declared anchors', () => {
    for (const step of LEARN_FIRST_RUN_TOUR) {
      if (step.anchor === null) continue;
      expect(anchorIds.has(step.anchor)).toBe(true);
    }
  });

  it('gives every step a unique id, so React keys and skips cannot collide', () => {
    const ids = LEARN_FIRST_RUN_TOUR.map((step) => step.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('visits each route in one unbroken run', () => {
    // A script that bounced learn → rooms → learn would navigate the learner
    // back and forth mid-tour, which is the one thing the hand-off must not do.
    const visited = LEARN_FIRST_RUN_TOUR.map((step) => step.route);
    const collapsed = visited.filter((route, index) => route !== visited[index - 1]);
    expect(collapsed).toEqual([...TOUR_ROUTES]);
  });

  it('says something on every step', () => {
    for (const step of LEARN_FIRST_RUN_TOUR) {
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.body.length).toBeGreaterThan(0);
      expect(step.body.every((line) => line.trim().length > 0)).toBe(true);
    }
  });

  it('keeps body copy free of markup, since the overlay renders it as text', () => {
    for (const step of LEARN_FIRST_RUN_TOUR) {
      for (const line of step.body) expect(line).not.toMatch(/<[a-z/]/i);
    }
  });
});

describe('isTourRoute', () => {
  it('accepts the routes the script visits', () => {
    expect(isTourRoute('learn')).toBe(true);
    expect(isTourRoute('memory-rooms')).toBe(true);
  });

  it('rejects everything else', () => {
    expect(isTourRoute('home')).toBe(false);
    expect(isTourRoute('workspace')).toBe(false);
  });
});

const leg = (id: string, route: 'learn' | 'memory-rooms'): TourStep => ({
  id,
  route,
  anchor: null,
  side: 'bottom',
  kicker: '',
  title: id,
  body: [id],
});

describe('leg helpers', () => {
  const steps = [
    leg('a', 'learn'),
    leg('b', 'learn'),
    leg('c', 'memory-rooms'),
    leg('d', 'memory-rooms'),
  ];

  it('marks the first step of each screen as the one that opens it', () => {
    expect(stepOpensLeg(steps, 0)).toBe(true);
    expect(stepOpensLeg(steps, 1)).toBe(false);
    expect(stepOpensLeg(steps, 2)).toBe(true);
    expect(stepOpensLeg(steps, 3)).toBe(false);
  });

  it('reports no opener for an index past the end', () => {
    expect(stepOpensLeg(steps, 9)).toBe(false);
  });

  it('resumes after the whole leg, not after the step', () => {
    expect(nextLegIndex(steps, 0)).toBe(2);
    expect(nextLegIndex(steps, 1)).toBe(2);
    expect(nextLegIndex(steps, 2)).toBe(4);
  });

  it('runs off the end for the last leg, which ends the run', () => {
    expect(nextLegIndex(steps, 3)).toBe(4);
    expect(nextLegIndex(steps, 9)).toBe(4);
  });

  it('agrees with the real script about where the screens change', () => {
    const openers = LEARN_FIRST_RUN_TOUR.map((_, index) =>
      stepOpensLeg(LEARN_FIRST_RUN_TOUR, index),
    ).filter(Boolean);
    expect(openers).toHaveLength(TOUR_ROUTES.length);
  });
});
