import { describe, expect, it } from 'vitest';

import { getAnalyticsSurface, isReplaySafeSurface } from './surfaces';

describe('semantic analytics surfaces', () => {
  it('uses closed Studio page states instead of browser URLs', () => {
    expect(getAnalyticsSurface('learn', 'dashboard', false)).toBe('learning_dashboard');
    expect(getAnalyticsSurface('analytics', 'dashboard', false)).toBe('learning_analytics');
    expect(isReplaySafeSurface('learning_analytics')).toBe(false);
    expect(getAnalyticsSurface('learn', 'gallery', false)).toBe('learning_gallery');
    expect(getAnalyticsSurface('learn', 'problem', false)).toBe('learning_problem');
    expect(getAnalyticsSurface('learn', 'lesson', false)).toBe('learning_lesson');
    expect(getAnalyticsSurface('learn', 'quiz', false)).toBe('learning_quiz');
    expect(getAnalyticsSurface('workspace', 'problem', false)).toBe('learning_problem');
    expect(getAnalyticsSurface('learn-memory', 'dashboard', false)).toBe('memory_language');
    expect(getAnalyticsSurface('animation-hub', 'dashboard', false)).toBe('animation_hub');
    expect(getAnalyticsSurface('profile', 'dashboard', true)).toBe('published_page');
  });

  it('allows replay only on explicitly approved overview surfaces', () => {
    for (const surface of [
      'learning_problem',
      'learning_lesson',
      'learning_quiz',
      'mobile_practice',
      'dojo',
      'interview_canvas',
      'admin',
      'jobs',
      'animation_hub',
      'profile',
      'billing',
      'booking',
      'verification',
      'experiments',
    ] as const) {
      expect(isReplaySafeSurface(surface)).toBe(false);
    }
    expect(isReplaySafeSurface('learning_dashboard')).toBe(true);
    expect(isReplaySafeSurface('learning_gallery')).toBe(true);
    expect(isReplaySafeSurface('learning_plans')).toBe(true);
    expect(isReplaySafeSurface('learning_map')).toBe(false);
    expect(isReplaySafeSurface('memory_rooms')).toBe(false);
    expect(isReplaySafeSurface('memory_scenes')).toBe(false);
    expect(isReplaySafeSurface('pattern_verse')).toBe(false);
    expect(isReplaySafeSurface('onboarding')).toBe(true);
  });
});
