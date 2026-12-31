import { describe, expect, it, vi } from 'vitest';
import { LibraryIcon } from 'lucide-react';
import { buildAccountMenuSections } from './accountMenuSections';
import type { NavGroup, NavItem } from '@/lib/chrome/navTypes';

const item = (id: string, label = id): NavItem => ({
  id,
  label,
  icon: LibraryIcon,
  active: false,
  onSelect: vi.fn(),
});

const group = (id: NavGroup['id'], ...ids: string[]): NavGroup => ({
  id,
  label: id,
  items: ids.map((entry) => item(entry)),
});

describe('buildAccountMenuSections', () => {
  it('groups destinations absent from the header and renders account rows directly', () => {
    const sections = buildAccountMenuSections({
      primary: [item('my-learning')],
      sidebar: [item('scratch')],
      groups: [
        group('practice', 'scenes'),
        group('knowledge', 'problems', 'tech'),
        group('account', 'profile', 'pricing'),
        group('support', 'about'),
      ],
      excludeIds: new Set(['tech']),
      signedIn: true,
    });

    expect(sections.map((section) => section.id)).toEqual([
      'study',
      'explore',
      'account',
      'support',
    ]);
    expect(sections[0]?.items.map((entry) => entry.id)).toEqual([
      'my-learning',
      'scratch',
      'scenes',
    ]);
    // `tech` is already in the Dev header dropdown (`excludeIds`), so only `problems` remains in Explore.
    expect(sections[1]?.items.map((entry) => entry.id)).toEqual(['problems']);
    expect(sections[2]?.items.map((entry) => entry.id)).toEqual(['profile', 'pricing']);
    expect(sections[3]?.label).toBe('Help');
    expect(sections.map((section) => section.submenu)).toEqual([true, true, false, true]);
  });

  it('leaves what the global sidebar lists to the sidebar', () => {
    const sections = buildAccountMenuSections({
      primary: [item('articles')],
      sidebar: [item('scratch')],
      groups: [
        group('practice', 'scenes'),
        group('knowledge', 'tech'),
        group('account', 'profile'),
        group('support', 'about'),
      ],
      signedIn: true,
      sidebarCarriesMap: true,
    });

    expect(sections.map((section) => section.id)).toEqual(['study', 'account']);
    // Header pills the compact header folded away still have to live somewhere.
    expect(sections[0]?.items.map((entry) => entry.id)).toEqual(['articles']);
  });

  it('lists a destination once, in the first section that claims it', () => {
    const shared = item('scenes');
    const sections = buildAccountMenuSections({
      sidebar: [shared],
      groups: [{ id: 'practice', label: 'Practice', items: [shared] }],
      signedIn: true,
    });

    expect(sections.map((section) => section.id)).toEqual(['study']);
    expect(sections[0]?.items).toHaveLength(1);
  });

  it('withholds account-only rows from a guest', () => {
    const sections = buildAccountMenuSections({
      groups: [group('account', 'profile', 'pricing'), group('support', 'about')],
      signedIn: false,
    });

    const account = sections.find((section) => section.id === 'account');
    expect(account?.items.map((entry) => entry.id)).toEqual(['pricing']);
    expect(sections.some((section) => section.id === 'support')).toBe(true);
  });

  describe('when a rail replaces the header pills', () => {
    // The registry's shape: Courses and More Tools are split pills whose caret
    // menus hold Problems and the Admin Panel; Memory Language is a pill with
    // its own destination plus companions.
    const openCourses = vi.fn();
    const openDojo = vi.fn();
    const primary: NavItem[] = [
      item('my-learning'),
      {
        ...item('courses', 'Courses'),
        onSelect: openCourses,
        menu: [
          { ...item('course-map', 'Courses'), onSelect: openCourses, sameAsParent: true },
          item('library', 'Problems'),
        ],
      },
      item('plans', 'Practice'),
      {
        ...item('memory-language', 'Memory Language'),
        menu: [item('memory-rooms'), item('rooms-studio')],
      },
      {
        ...item('tools', 'More Tools'),
        onSelect: openDojo,
        menu: [{ ...item('dojo'), onSelect: openDojo }, item('problems'), item('admin', 'Admin')],
      },
      item('jobs'),
      item('erp'),
    ];
    const destinationIds = [
      'my-learning',
      'course-map',
      'library',
      'plans',
      'memory-language',
      'memory-rooms',
      'rooms-studio',
      'dojo',
      'problems',
      'admin',
      'jobs',
      'erp',
    ];
    const groups = [
      group('knowledge', 'problems', 'tech'),
      group('account', 'profile'),
      group('support', 'feedback', 'shortcuts', 'about'),
    ];
    const listed = (sections: ReturnType<typeof buildAccountMenuSections>) =>
      sections.flatMap((section) => section.items.map((entry) => entry.id));

    it('keeps every primary destination reachable, Problems and Admin included', () => {
      const sections = buildAccountMenuSections({ primary, groups, signedIn: true });
      const ids = listed(sections);
      for (const id of destinationIds) expect(ids).toContain(id);
      // Pills whose caret already opens their destination are not listed twice.
      expect(ids).not.toContain('courses');
      expect(ids).not.toContain('tools');
      expect(sections.find((section) => section.id === 'support')?.items.length).toBe(3);
    });

    it('puts the Admin Panel beside the account rows, not among the study tools', () => {
      const sections = buildAccountMenuSections({ primary, groups, signedIn: true });
      const account = sections.find((section) => section.id === 'account');
      const study = sections.find((section) => section.id === 'study');
      expect(account?.items.map((entry) => entry.id)).toEqual(['profile', 'admin']);
      expect(account?.submenu).toBe(false);
      expect(study?.items.some((entry) => entry.id === 'admin')).toBe(false);
    });

    it("leaves Help and Explore to the rail while it shows Learn's map", () => {
      const sections = buildAccountMenuSections({
        primary,
        groups,
        signedIn: true,
        sidebarCarriesMap: true,
      });
      expect(sections.some((section) => section.id === 'support')).toBe(false);
      expect(sections.some((section) => section.id === 'explore')).toBe(false);
      for (const id of destinationIds) expect(listed(sections)).toContain(id);
    });
  });

  it('drops sections with nothing in them', () => {
    const sections = buildAccountMenuSections({
      sidebar: [item('scratch')],
      groups: [{ id: 'interviews', label: 'Interviews', items: [] }],
      signedIn: true,
    });

    expect(sections.map((section) => section.id)).toEqual(['study']);
  });

  it('omits Study tools, Explore, Learn billing/invite rows, tours, and excludeIds in erp and jobs modes', () => {
    for (const mode of ['erp', 'jobs'] as const) {
      const sections = buildAccountMenuSections({
        primary: [item('my-learning'), item('courses')],
        sidebar: [item('scratch')],
        groups: [
          group('practice', 'scenes'),
          group('knowledge', 'problems'),
          group('account', 'profile', 'invite-friends', 'store', 'pricing', 'admin'),
          group(
            'support',
            'feedback',
            'shortcuts',
            'theme',
            'replay-walkthrough',
            'page-tour',
            'about',
          ),
        ],
        excludeIds: new Set(['theme']),
        signedIn: true,
        mode,
      });

      expect(sections.map((section) => section.id)).toEqual(['account', 'support']);
      expect(sections[0]?.items.map((entry) => entry.id)).toEqual(['profile']);
      expect(sections[1]?.items.map((entry) => entry.id)).toEqual([
        'feedback',
        'shortcuts',
        'about',
      ]);
    }
  });
});
