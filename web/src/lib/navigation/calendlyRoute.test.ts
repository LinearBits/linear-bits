/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  isCalendlyHash,
  jobsSchedulerUrl,
  parseCalendlyHash,
  calendlyHashBody,
  writeCalendlyHash,
} from './calendlyRoute';

beforeEach(() => {
  window.history.replaceState(null, '', '/calendly');
});

describe('calendlyRoute', () => {
  it('parses tabs and booking ids on the scheduling route only', () => {
    expect(parseCalendlyHash('', '/calendly')).toEqual({ tab: 'events' });
    expect(parseCalendlyHash('#availability', '/calendly')).toEqual({ tab: 'availability' });
    expect(parseCalendlyHash('#bookings', '/calendly')).toEqual({ tab: 'bookings' });
    expect(parseCalendlyHash('#bookings/bk-1', '/calendly')).toEqual({
      tab: 'bookings',
      bookingId: 'bk-1',
    });
    expect(parseCalendlyHash('#bookings/bk-1', '/learn/plans')).toBeNull();
    expect(isCalendlyHash('#insights', '/calendly')).toBe(true);
  });

  it('keeps a bookings-prefixed hash on the Bookings tab', () => {
    expect(parseCalendlyHash('#bookings/', '/calendly')).toEqual({ tab: 'bookings' });
    expect(parseCalendlyHash('#unknown', '/calendly')).toEqual({ tab: 'events' });
  });

  it('round-trips a booking id', () => {
    expect(calendlyHashBody({ tab: 'bookings', bookingId: 'a/b' })).toBe('bookings/a%2Fb');
    expect(
      parseCalendlyHash(`#${calendlyHashBody({ tab: 'bookings', bookingId: 'a/b' })}`, '/calendly'),
    ).toEqual({
      tab: 'bookings',
      bookingId: 'a/b',
    });
  });

  it('parses the Scheduling tab embedded in My Learning', () => {
    expect(parseCalendlyHash('#scheduling', '/learn')).toEqual({ tab: 'events' });
    expect(parseCalendlyHash('#scheduling/availability', '/learn')).toEqual({
      tab: 'availability',
    });
    expect(parseCalendlyHash('#scheduling/bookings/bk-1', '/learn')).toEqual({
      tab: 'bookings',
      bookingId: 'bk-1',
    });
    expect(parseCalendlyHash('#availability', '/learn')).toEqual({ tab: 'availability' });
    expect(parseCalendlyHash('#collaboration', '/learn')).toBeNull();
    expect(parseCalendlyHash('', '/learn')).toBeNull();
  });

  it('writes the embedded Scheduling tab under /learn#scheduling', () => {
    window.history.replaceState(null, '', '/learn#scheduling');
    writeCalendlyHash({ tab: 'bookings', bookingId: 'bk-1' });
    expect(window.location.pathname).toBe('/learn');
    expect(window.location.hash).toBe('#scheduling/bookings/bk-1');

    writeCalendlyHash({ tab: 'events' });
    expect(window.location.hash).toBe('#scheduling');
  });

  it('does not write while My Learning shows another tab', () => {
    window.history.replaceState(null, '', '/learn#collaboration');
    writeCalendlyHash({ tab: 'availability' });
    expect(window.location.hash).toBe('#collaboration');
  });

  it('writes through writeAppUrl', () => {
    window.history.replaceState(null, '', '/interviews/scheduling');
    writeCalendlyHash({ tab: 'bookings', bookingId: 'bk-1' });
    expect(window.location.pathname).toBe('/interviews/scheduling');
    expect(window.location.hash).toBe('#bookings/bk-1');

    writeCalendlyHash({ tab: 'bookings' });
    expect(window.location.hash).toBe('#bookings');
  });

  it('reads and writes tabs on the scheduler inside Jobs', () => {
    expect(parseCalendlyHash('#availability', '/jobs/pipeline/scheduler')).toEqual({
      tab: 'availability',
    });
    expect(parseCalendlyHash('', '/jobs/pipeline/scheduler/')).toEqual({ tab: 'events' });
    expect(parseCalendlyHash('#availability', '/jobs/pipeline/interviews')).toBeNull();

    window.history.replaceState(null, '', '/jobs/pipeline/scheduler?x=1');
    writeCalendlyHash({ tab: 'bookings', bookingId: 'bk-9' });
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(
      '/jobs/pipeline/scheduler?x=1#bookings/bk-9',
    );
    writeCalendlyHash({ tab: 'events' });
    expect(window.location.hash).toBe('');

    window.history.replaceState(null, '', '/jobs/pipeline/interviews');
    writeCalendlyHash({ tab: 'insights' });
    expect(window.location.pathname + window.location.hash).toBe('/jobs/pipeline/interviews');
  });

  it('builds the Jobs scheduler URL for a Scheduling target', () => {
    expect(jobsSchedulerUrl(null)).toBe('/jobs/pipeline/scheduler');
    expect(jobsSchedulerUrl({ tab: 'events' })).toBe('/jobs/pipeline/scheduler');
    expect(jobsSchedulerUrl({ tab: 'availability' })).toBe('/jobs/pipeline/scheduler#availability');
  });

  it.each([
    ['/interviews/scheduling', '#calendars'],
    ['/learn', '#scheduling/calendars'],
    ['/jobs/pipeline/scheduler', '#calendars'],
  ])('round-trips the Calendars tab at %s and preserves its search', (pathname, hash) => {
    expect(parseCalendlyHash(hash, pathname)).toEqual({ tab: 'calendars' });
    window.history.replaceState(null, '', `${pathname}?source=setup${hash}`);
    writeCalendlyHash({ tab: 'calendars' });
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(
      `${pathname}?source=setup${hash}`,
    );
  });
});
