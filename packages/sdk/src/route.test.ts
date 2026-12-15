import { describe, expect, it } from 'vitest';
import { defineRoute, validateRoute } from './index';

const page = () => Promise.resolve({ default: () => null });

describe('defineRoute', () => {
  it('returns the declaration unchanged', () => {
    const route = defineRoute({
      id: 'study-buddy',
      path: '/learn/study-buddy',
      label: 'Study Buddy',
      load: page,
      flags: { keys: ['learn'], feature: 'Learn' },
      plan: { feature: 'plans', wall: false },
      nav: { items: ['study-buddy'], navigators: { enterStudyBuddy: '' } },
      seo: { disallow: 'per-account state' },
      chrome: { sidebar: 'immersive', tabs: false },
      commands: [{ id: 'nav:study-buddy', title: 'Open Study Buddy' }],
    });
    expect(route.id).toBe('study-buddy');
    expect(route.load).toBe(page);
    expect(validateRoute(route)).toEqual([]);
  });

  it('reports malformed declarations', () => {
    const errors = validateRoute(
      defineRoute({
        id: 'Bad_Id',
        path: '/trailing/',
        label: ' ',
        load: page,
        flags: { keys: [], feature: 'Nothing' },
        hashKeySegments: 0,
        nav: { navigators: { enterlower: '' } },
        commands: [{ id: '', title: 'x' }],
      }),
    );
    expect(errors).toHaveLength(7);
    expect(errors.join('\n')).toMatch(/kebab-case/);
    expect(errors.join('\n')).toMatch(/enterXxx/);
  });

  it('rejects the site root as a page path', () => {
    expect(validateRoute(defineRoute({ id: 'root', path: '/', label: 'Root', load: page }))).toEqual(
      ['route "root": path must start with "/", name a page, and not end with "/"'],
    );
  });
});
