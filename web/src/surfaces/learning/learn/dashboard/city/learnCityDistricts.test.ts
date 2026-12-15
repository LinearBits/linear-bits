import { describe, expect, it } from 'vitest';
import { BIGO_CITY_CAST_BY_ID } from '@/surfaces/marketing/home/city/bigOCityCast';
import type { TopicJourney } from '../learningInsights';
import {
  cityBadgeForCourse,
  cityBadgeForItem,
  cityLinkForCourse,
  districtState,
  dueByCourse,
  guideDestination,
  roomLights,
} from './learnCityDistricts';

function journey(overrides: Partial<TopicJourney> = {}): TopicJourney {
  return {
    id: 'graphs',
    title: 'Graphs',
    total: 10,
    completed: 4,
    nextItemId: null,
    nextItemTitle: null,
    ...overrides,
  };
}

describe('city links', () => {
  it('maps every linked course to a guide that exists in the cast', () => {
    for (const courseId of [
      'arrays',
      'strings',
      'hash-maps',
      'linked-lists',
      'stacks-queues',
      'graphs',
      'trees',
      'matrices',
      'heaps',
      'binary-search',
      'backtracking',
      'tries',
    ]) {
      const link = cityLinkForCourse(courseId);
      expect(link, courseId).toBeTruthy();
      expect(BIGO_CITY_CAST_BY_ID[link!.guideId], courseId).toBeTruthy();
    }
  });

  it('labels district links with the district and pattern links with the pattern', () => {
    expect(cityBadgeForCourse('arrays')?.place).toBe('Array Avenue');
    expect(cityBadgeForCourse('graphs')?.place).toBe('Graph Observatory');
    expect(cityBadgeForCourse('strings')?.place).toBe('String Lightworks');
    expect(cityBadgeForCourse('hash-maps')?.place).toBe('Hash Archive');
    expect(cityBadgeForCourse('stacks-queues')?.place).toBe('Stack Tower');
    expect(cityBadgeForCourse('matrices')?.place).toBe('Coordinate Square');
    expect(cityBadgeForCourse('binary-search')?.place).toBe('binary search');
    expect(cityBadgeForCourse('tries')?.place).toBe('tries');
    expect(cityBadgeForCourse('backtracking')?.place).toBe('backtracking');
  });

  it('sends a guide home, and names the place that actually opens', () => {
    // Own district.
    expect(guideDestination('buffer')).toEqual({ courseId: 'strings', place: 'String Lightworks' });
    // Two links: the district one wins over the carried pattern.
    expect(guideDestination('tya')).toEqual({ courseId: 'stacks-queues', place: 'Stack Tower' });
    // Pattern only — Link's district wins over the binary-search pattern he carries.
    expect(guideDestination('link')).toEqual({ courseId: 'arrays', place: 'Array Avenue' });
    // Queue Station has no course behind it, so Quest has nowhere to send a learner.
    expect(guideDestination('quest')).toBeUndefined();
    // Set Foundry has no curriculum behind it at all.
    expect(guideDestination('bruno')).toBeUndefined();
  });

  it('gives no guide to unlinked courses — a neutral card, never a costume', () => {
    expect(cityBadgeForCourse('dynamic-programming')).toBeUndefined();
    expect(cityBadgeForCourse('greedy')).toBeUndefined();
    expect(cityBadgeForCourse('micro-sql')).toBeUndefined();
  });

  it('resolves an item badge through its course', () => {
    const catalog = {
      getItem: (id: string) => (id === 'course-schedule' ? { courseId: 'graphs' } : undefined),
    };
    expect(cityBadgeForItem(catalog, 'course-schedule')?.guideId).toBe('dex');
    expect(cityBadgeForItem(catalog, 'unknown')).toBeUndefined();
  });
});

describe('districtState', () => {
  it('lets fading beat mastered — a finished district with reviews due is losing light', () => {
    expect(districtState(journey({ completed: 10, total: 10 }), 3)).toBe('fading');
    expect(districtState(journey({ completed: 10, total: 10 }), 0)).toBe('mastered');
    expect(districtState(journey({ completed: 4 }), 0)).toBe('active');
    expect(districtState(journey({ completed: 0 }), 0)).toBe('fresh');
  });
});

describe('dueByCourse', () => {
  it('counts only cards due now, bucketed by owning course', () => {
    const catalog = {
      getItem: (id: string) =>
        ({ a: { courseId: 'arrays' }, b: { courseId: 'arrays' }, c: { courseId: 'graphs' } })[id],
    };
    const now = 1_000_000;
    const cards = {
      a: { due: now - 1, problemId: 'a' },
      b: { due: now + 1, problemId: 'b' },
      c: { due: now, problemId: 'c' },
      orphan: { due: now - 5, problemId: 'orphan' },
    };
    expect(dueByCourse(cards, catalog, now)).toEqual({ arrays: 1, graphs: 1 });
  });
});

describe('roomLights', () => {
  it('buckets rooms by calendar distance, most urgent first', () => {
    const now = new Date(2026, 7, 15, 12, 0, 0);
    const day = 86_400_000;
    const lights = roomLights(
      {
        overdue: { due: now.getTime() - day },
        tonight: { due: now.getTime() + 4 * 3_600_000 },
        tomorrow: { due: now.getTime() + day },
        thisWeek: { due: now.getTime() + 4 * day },
        later: { due: now.getTime() + 30 * day },
      },
      now,
    );
    expect(lights).toEqual([0, 1, 2, 3, 4]);
  });
});
