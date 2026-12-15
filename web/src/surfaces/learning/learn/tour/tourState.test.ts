// @vitest-environment happy-dom

import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  forgetLearnTour,
  forgetPageTours,
  hasSeenLearnTour,
  hasSeenPageTour,
  markLearnTourSeen,
  markPageTourSeen,
  mutePageTours,
  pageToursMuted,
} from './tourState';

describe('tourState', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('treats a browser with no record as never walked through', () => {
    expect(hasSeenLearnTour()).toBe(false);
  });

  it('remembers once the walkthrough has ended', () => {
    markLearnTourSeen();
    expect(hasSeenLearnTour()).toBe(true);
  });

  it('forgets on request, so a replay can start cold', () => {
    markLearnTourSeen();
    forgetLearnTour();
    expect(hasSeenLearnTour()).toBe(false);
  });

  it('ignores a foreign value under the key rather than trusting it', () => {
    localStorage.setItem(STORAGE_KEYS.LEARN_TOUR_SEEN, 'yes');
    expect(hasSeenLearnTour()).toBe(false);
  });
});

describe('page tour state', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('remembers each screen on its own', () => {
    expect(hasSeenPageTour('library')).toBe(false);
    markPageTourSeen('library');
    markPageTourSeen('library');
    expect(hasSeenPageTour('library')).toBe(true);
    expect(hasSeenPageTour('plans')).toBe(false);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.LEARN_PAGE_TOURS_SEEN) ?? '[]')).toEqual([
      'library',
    ]);
  });

  it('starts over from a list that is not a list of names', () => {
    localStorage.setItem(STORAGE_KEYS.LEARN_PAGE_TOURS_SEEN, '{"library":true}');
    expect(hasSeenPageTour('library')).toBe(false);
    markPageTourSeen('plans');
    expect(hasSeenPageTour('plans')).toBe(true);
  });

  it('turns page tours off, and forgets both on request', () => {
    expect(pageToursMuted()).toBe(false);
    mutePageTours();
    markPageTourSeen('scratch');
    expect(pageToursMuted()).toBe(true);
    forgetPageTours();
    expect(pageToursMuted()).toBe(false);
    expect(hasSeenPageTour('scratch')).toBe(false);
  });
});
