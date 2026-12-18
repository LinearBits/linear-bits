import { describe, expect, it } from 'vitest';
import { hasPageTour, tourSurfaceOf } from './tourSurface';

describe('tourSurfaceOf', () => {
  it('is the route itself outside the studio', () => {
    expect(tourSurfaceOf({ route: 'scratch', hubPage: 'dashboard', problemFocused: false })).toBe(
      'scratch',
    );
    expect(tourSurfaceOf({ route: 'plans', hubPage: 'gallery', problemFocused: true })).toBe(
      'plans',
    );
  });

  it('splits the studio into the screens it actually shows', () => {
    expect(tourSurfaceOf({ route: 'workspace', hubPage: 'gallery', problemFocused: false })).toBe(
      'library',
    );
    expect(tourSurfaceOf({ route: 'workspace', hubPage: 'plans', problemFocused: false })).toBe(
      'plans',
    );
    expect(tourSurfaceOf({ route: 'workspace', hubPage: 'problem', problemFocused: false })).toBe(
      'problem',
    );
  });

  it('treats an open problem as the problem page, whatever hub sits under it', () => {
    expect(tourSurfaceOf({ route: 'workspace', hubPage: 'gallery', problemFocused: true })).toBe(
      'problem',
    );
  });

  it('leaves every other studio state as plain workspace', () => {
    expect(tourSurfaceOf({ route: 'workspace', hubPage: 'lesson', problemFocused: false })).toBe(
      'workspace',
    );
  });

  it('does not mistake an open lesson or quiz for the problem page', () => {
    // Opening either sets `problemFocused`, exactly as a problem does.
    expect(tourSurfaceOf({ route: 'workspace', hubPage: 'lesson', problemFocused: true })).toBe(
      'workspace',
    );
    expect(tourSurfaceOf({ route: 'workspace', hubPage: 'quiz', problemFocused: true })).toBe(
      'workspace',
    );
  });
});

describe('hasPageTour', () => {
  it('knows the screens that carry a tour', () => {
    expect(hasPageTour('library')).toBe(true);
    expect(hasPageTour('problem')).toBe(true);
  });

  it('leaves the walkthrough screens and marketing pages alone', () => {
    expect(hasPageTour('learn')).toBe(false);
    expect(hasPageTour('learn-memory')).toBe(false);
    expect(hasPageTour('home')).toBe(false);
    expect(hasPageTour('workspace')).toBe(false);
  });
});
