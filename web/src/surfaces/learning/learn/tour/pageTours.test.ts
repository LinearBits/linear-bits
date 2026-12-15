import { describe, expect, it } from 'vitest';
import { PAGE_TOURS, pageTourFor } from './pageTours';
import { TOUR_ANCHORS } from './tourAnchors';
import { LEARN_FIRST_RUN_TOUR } from './tourScript';
import { PAGE_TOUR_SURFACES } from './tourSurface';

const anchorIds = new Set<string>(Object.values(TOUR_ANCHORS));

describe('PAGE_TOURS', () => {
  it('covers exactly the screens the leaf list advertises, in the same order', () => {
    // Help offers "Tour this page" off the leaf list; a screen there with no
    // tour here would be a menu row that does nothing.
    expect(PAGE_TOURS.map((tour) => tour.surface)).toEqual([...PAGE_TOUR_SURFACES]);
  });

  it('gives every screen a short tour', () => {
    for (const tour of PAGE_TOURS) {
      expect(tour.name.length, tour.surface).toBeGreaterThan(0);
      expect(tour.steps.length, tour.surface).toBeGreaterThanOrEqual(2);
      expect(tour.steps.length, tour.surface).toBeLessThanOrEqual(6);
    }
  });

  it('opens every tour on an anchor, so an auto-start has something to wait for', () => {
    for (const tour of PAGE_TOURS) {
      for (const step of tour.steps) expect(step.anchor, step.id).not.toBeNull();
    }
  });

  it('keeps every step on its own screen', () => {
    for (const tour of PAGE_TOURS) {
      for (const step of tour.steps) expect(step.route, step.id).toBe(tour.surface);
    }
  });

  it('uses only declared anchors', () => {
    for (const tour of PAGE_TOURS) {
      for (const step of tour.steps) {
        if (step.anchor !== null) expect(anchorIds.has(step.anchor), step.id).toBe(true);
      }
    }
  });

  it('gives every step in the app a unique id', () => {
    const ids = [...LEARN_FIRST_RUN_TOUR, ...PAGE_TOURS.flatMap((tour) => tour.steps)].map(
      (step) => step.id,
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('says something on every step, as plain text', () => {
    for (const tour of PAGE_TOURS) {
      for (const step of tour.steps) {
        expect(step.title.trim().length, step.id).toBeGreaterThan(0);
        expect(step.body.length, step.id).toBeGreaterThan(0);
        for (const line of step.body) {
          expect(line.trim().length, step.id).toBeGreaterThan(0);
          expect(line, step.id).not.toMatch(/<[a-z/]/i);
        }
      }
    }
  });
});

describe('TOUR_ANCHORS', () => {
  it('never reuses an attribute value across screens', () => {
    const values = Object.values(TOUR_ANCHORS);
    expect(new Set(values).size).toBe(values.length);
  });
});

describe('pageTourFor', () => {
  it('finds a screen by its surface', () => {
    expect(pageTourFor('library')?.surface).toBe('library');
  });

  it('has nothing for a screen without a tour', () => {
    expect(pageTourFor('home')).toBeNull();
  });
});
