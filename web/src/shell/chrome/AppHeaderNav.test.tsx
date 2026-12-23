/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BriefcaseIcon, CompassIcon, Gamepad2Icon, LibraryIcon } from 'lucide-react';
import { AppHeaderNav } from './AppHeaderNav';
import headerNavCss from './appHeaderNav.css?raw';
import type { NavItem } from './navItems';

const item = (id: string, label: string, overrides: Partial<NavItem> = {}): NavItem => ({
  id,
  label,
  icon: LibraryIcon,
  active: false,
  onSelect: vi.fn(),
  ...overrides,
});

describe('AppHeaderNav primary pills', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('keeps destination icons visible when the header narrows', () => {
    expect(headerNavCss).not.toMatch(
      /\.(?:app-header-nav__leading-icon|app-header-memory-pill__mark)\b[^{}]*\{[^{}]*display:\s*none/,
    );
  });

  it('keeps Core pills first, then a subtle divider, then Secondary tools and quiet Jobs', () => {
    const { container } = render(
      <AppHeaderNav
        primary={[
          item('my-learning', 'My Learning', { tier: 'core', active: true }),
          item('library', 'Problems', { tier: 'core' }),
          item('plans', 'Practice', { tier: 'core' }),
          item('memory-language', 'BigO City', { tier: 'core', skin: 'memory' }),
          item('tools', 'More Tools', {
            tier: 'secondary',
            skin: 'tools',
            icon: CompassIcon,
            menu: [item('dojo', 'Algorithm Arcade', { icon: Gamepad2Icon })],
          }),
          item('jobs', 'Jobs', {
            tier: 'secondary',
            skin: 'jobs',
            badge: 'Career',
            icon: BriefcaseIcon,
          }),
        ]}
        groups={[]}
      />,
    );

    const nav = screen.getByRole('navigation', { name: 'Primary' });
    const row = container.querySelector('.app-header-nav__desktop-items')!;
    const divider = container.querySelector('.app-header-nav__divider')!;
    const learning = screen.getByRole('button', { name: 'My Learning' });
    const problems = screen.getByRole('button', { name: 'Problems' });
    const memory = screen.getByRole('button', { name: 'BigO City' });
    const moreTools = screen.getByRole('button', { name: 'More Tools' });
    const jobs = screen.getByRole('button', { name: 'Jobs' });

    expect(nav.contains(row)).toBe(true);
    const children = [...row.children];
    const divIndex = children.indexOf(divider);
    expect(divIndex).toBeGreaterThan(children.indexOf(problems));
    expect(children.indexOf(learning)).toBeLessThan(divIndex);
    expect(children.indexOf(memory)).toBeLessThan(divIndex);
    expect(children.indexOf(jobs)).toBeGreaterThan(divIndex);

    expect(moreTools.getAttribute('data-tier')).toBe('secondary');
    expect(jobs.getAttribute('data-tier')).toBe('secondary');
    expect(jobs.getAttribute('data-skin')).toBe('jobs');
    expect(jobs.textContent).toBe('Jobs');
    expect(learning.getAttribute('aria-current')).toBe('page');
  });

  it('omits the tier divider when only core items are present', () => {
    const { container } = render(
      <AppHeaderNav
        primary={[item('library', 'Problems'), item('plans', 'Practice')]}
        groups={[]}
      />,
    );

    expect(container.querySelector('.app-header-nav__divider')).toBeNull();
  });

  it('hangs Interviews off My Learning when a caller provides a split menu', () => {
    const onMe = vi.fn();
    const onInterviews = vi.fn();
    render(
      <AppHeaderNav
        primary={[
          item('my-learning', 'My Learning', {
            onSelect: onMe,
            menuLabel: 'Interviews',
            menu: [
              item('interviews', 'My interviews', { onSelect: onInterviews }),
              item('calendly', 'Scheduling'),
            ],
          }),
        ]}
        groups={[]}
        headerItemIds={['my-learning']}
      />,
    );

    const me = screen.getByRole('button', { name: 'My Learning' });
    expect(me.className).toMatch(/app-header-split-nav__main/);
    fireEvent.click(me);
    expect(onMe).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Interviews' }));
    const interviews = screen.getByRole('menuitem', { name: /My interviews/ });
    expect(screen.getByRole('menuitem', { name: /Scheduling/ })).toBeTruthy();
    fireEvent.click(interviews);
    expect(onInterviews).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('renders BigO City split pill with companion pages in its caret menu', () => {
    render(
      <AppHeaderNav
        primary={[
          item('memory-language', 'BigO City', {
            skin: 'memory',
            menu: [item('memory-rooms', 'Memory Rooms'), item('rooms-studio', '3D Rooms Studio')],
          }),
        ]}
        groups={[]}
      />,
    );

    expect(screen.getByRole('button', { name: 'BigO City' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '3D Rooms Studio' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'More BigO City pages' }));
    expect(screen.getByRole('menuitem', { name: /Memory Rooms/ })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /3D Rooms/ })).toBeTruthy();
  });

  it('filters hiddenIds while allowing headerItemIds pinning from sidebar and groups', () => {
    render(
      <AppHeaderNav
        primary={[item('my-learning', 'My Learning')]}
        sidebar={[item('library', 'Problems')]}
        groups={[
          {
            id: 'account',
            label: 'Account',
            items: [item('pricing', 'Pricing')],
          },
        ]}
        hiddenIds={new Set(['library'])}
        headerItemIds={['my-learning', 'library', 'pricing']}
      />,
    );

    expect(screen.getByRole('button', { name: 'My Learning' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pricing' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Problems' })).toBeNull();
  });

  it('gives link pills the same chrome and active marker as button pills', () => {
    render(
      <AppHeaderNav
        primary={[
          item('my-learning', 'My Learning', { active: true }),
          item('company', 'Company', { active: true, href: 'https://example.com' }),
        ]}
        groups={[]}
      />,
    );

    const button = screen.getByRole('button', { name: 'My Learning' });
    const link = screen.getByRole('link', { name: 'Company' });

    for (const pill of [button, link]) {
      expect(pill.className).toMatch(/\bapp-header-nav__pill\b/);
      expect(pill.getAttribute('data-active')).toBe('');
      expect(pill.getAttribute('aria-current')).toBe('page');
    }
  });

  it('keeps an icon-only destination accessible without visible text', () => {
    render(<AppHeaderNav primary={[item('swipe', 'Swipe', { iconOnly: true })]} groups={[]} />);

    const pill = screen.getByRole('button', { name: 'Swipe' });
    expect(pill.textContent).toBe('');
    expect(pill.getAttribute('title')).toBe('Swipe');
    expect(pill.querySelector('svg')).toBeTruthy();
  });

  it('lights a split pill as the current area without announcing it as the current page', () => {
    render(
      <AppHeaderNav
        primary={[
          item('courses', 'Courses', {
            activeArea: true,
            menu: [item('library', 'Problems', { active: true })],
          }),
        ]}
        groups={[]}
      />,
    );
    const pill = screen.getByRole('button', { name: 'Courses' });
    expect(pill.getAttribute('data-active')).toBe('');
    expect(pill.getAttribute('aria-current')).toBeNull();
  });
});
