/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { BookOpenIcon, BriefcaseIcon, CompassIcon, Gamepad2Icon } from 'lucide-react';
import { AppHeaderMobileDrawer } from './AppHeaderMobileDrawer';
import type { NavItem } from './navItems';

const samplePrimary = (onJobs = vi.fn()): NavItem[] => [
  {
    id: 'library',
    label: 'Problems',
    icon: BookOpenIcon,
    tier: 'core',
    active: false,
    onSelect: vi.fn(),
  },
  {
    id: 'memory-language',
    label: 'BigO City',
    icon: BookOpenIcon,
    skin: 'memory',
    tier: 'core',
    active: true,
    onSelect: vi.fn(),
    menu: [
      {
        id: 'memory-rooms',
        label: 'Memory Rooms',
        icon: BookOpenIcon,
        active: false,
        onSelect: vi.fn(),
      },
    ],
  },
  {
    id: 'tools',
    label: 'More Tools',
    icon: CompassIcon,
    skin: 'tools',
    tier: 'secondary',
    active: false,
    onSelect: vi.fn(),
    menu: [
      {
        id: 'dojo',
        label: 'Algorithm Arcade',
        icon: Gamepad2Icon,
        badge: '02 Rebuild',
        active: false,
        onSelect: vi.fn(),
      },
    ],
  },
  {
    id: 'jobs',
    label: 'Jobs',
    badge: 'Career',
    icon: BriefcaseIcon,
    skin: 'jobs',
    tier: 'secondary',
    active: false,
    onSelect: onJobs,
  },
];

describe('AppHeaderMobileDrawer', () => {
  it('groups Core BigO City & Prep ahead of Supporting Modules and Jobs', () => {
    const onClose = vi.fn();
    const onJobs = vi.fn();
    const onOpenCourseSidebar = vi.fn();
    const onStartRoom = vi.fn();
    const onToggleTheme = vi.fn();

    render(
      <AppHeaderMobileDrawer
        open
        onClose={onClose}
        primary={samplePrimary(onJobs)}
        signedIn={false}
        theme="dark"
        onToggleTheme={onToggleTheme}
        showGuestCta
        onStartRoom={onStartRoom}
        hasSidebarNav
        onOpenCourseSidebar={onOpenCourseSidebar}
      />,
    );

    const core = screen.getByRole('region', { name: 'Learning and interview prep' });
    const secondary = screen.getByRole('region', { name: 'Tools and career' });

    expect(
      within(core).getByRole('button', { name: 'BigO City' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(within(core).getByRole('button', { name: 'Memory Rooms' })).toBeTruthy();
    expect(within(core).getByRole('button', { name: /Browse course shelf/ })).toBeTruthy();

    const jobsBtn = within(secondary).getByRole('button', { name: /Jobs/ });
    expect(jobsBtn.getAttribute('data-tier')).toBe('secondary');
    expect(jobsBtn.textContent).toContain('Career');

    // Expand More Tools
    fireEvent.click(within(secondary).getByRole('button', { name: 'More Tools' }));
    expect(within(secondary).getByRole('button', { name: /Algorithm Arcade/ })).toBeTruthy();

    // Activate Jobs closes drawer and invokes Jobs select
    fireEvent.click(jobsBtn);
    expect(onClose).toHaveBeenCalledOnce();
    expect(onJobs).toHaveBeenCalledOnce();

    // Theme + guest CTA
    fireEvent.click(screen.getByRole('button', { name: 'Light theme' }));
    expect(onToggleTheme).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: 'Try a free room' }));
    expect(onStartRoom).toHaveBeenCalledOnce();
  });

  it('opens with More Tools expanded whenever the current page is one of its tools', () => {
    const props = {
      onClose: vi.fn(),
      signedIn: true,
      theme: 'light' as const,
      onToggleTheme: vi.fn(),
    };
    const view = render(<AppHeaderMobileDrawer {...props} open={false} primary={[]} />);
    const onTool = samplePrimary().map((item) =>
      item.id === 'tools' ? { ...item, active: true } : item,
    );
    view.rerender(<AppHeaderMobileDrawer {...props} open primary={onTool} />);
    expect(screen.getByRole('button', { name: 'More Tools' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: /Algorithm Arcade/ })).toBeTruthy();
  });

  it('collapses destination submenus independently and keeps a closed submenu out of navigation', () => {
    render(
      <AppHeaderMobileDrawer
        open
        onClose={vi.fn()}
        primary={samplePrimary()}
        signedIn
        theme="light"
        onToggleTheme={vi.fn()}
      />,
    );

    const memory = screen.getByRole('button', { name: 'More BigO City pages' });
    const tools = screen.getByRole('button', { name: 'More Tools' });
    expect(memory.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(tools);
    fireEvent.click(memory);

    expect(memory.getAttribute('aria-expanded')).toBe('false');
    const memoryPanel = document.getElementById(memory.getAttribute('aria-controls') ?? '');
    expect(memoryPanel?.hasAttribute('inert')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Memory Rooms' })).toBeNull();
    expect(screen.getByRole('button', { name: /Algorithm Arcade/ })).toBeTruthy();

    fireEvent.click(memory);
    expect(screen.getByRole('button', { name: 'Memory Rooms' })).toBeTruthy();
  });

  it('closes the native drawer before handing the search shortcut to the palette', () => {
    const onClose = vi.fn();
    const onOpenSearch = vi.fn(() => {
      expect(onClose).toHaveBeenCalledOnce();
    });
    render(
      <AppHeaderMobileDrawer
        open
        onClose={onClose}
        primary={samplePrimary()}
        signedIn
        theme="light"
        onToggleTheme={vi.fn()}
        onOpenSearch={onOpenSearch}
      />,
    );
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'k', ctrlKey: true });
    expect(onOpenSearch).toHaveBeenCalledOnce();
  });

  it('closes when pressing Escape/cancel or clicking Close', () => {
    const onClose = vi.fn();
    const { container } = render(
      <AppHeaderMobileDrawer
        open
        onClose={onClose}
        primary={samplePrimary()}
        signedIn
        theme="light"
        onToggleTheme={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close navigation menu' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    const dialog = container.querySelector('dialog')!;
    fireEvent(dialog, new Event('cancel', { bubbles: false, cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('hands focus back to the button that opened it when it closes', () => {
    const props = {
      onClose: vi.fn(),
      primary: samplePrimary(),
      signedIn: true,
      theme: 'light' as const,
      onToggleTheme: vi.fn(),
    };
    const view = render(
      <>
        <button tabIndex={0} type="button">
          Menu
        </button>
        <AppHeaderMobileDrawer {...props} open={false} />
      </>,
    );
    const opener = screen.getByRole('button', { name: 'Menu' });
    opener.focus();
    view.rerender(
      <>
        <button tabIndex={0} type="button">
          Menu
        </button>
        <AppHeaderMobileDrawer {...props} open />
      </>,
    );
    expect(view.container.querySelector('dialog')?.open).toBe(true);
    expect(document.activeElement).not.toBe(opener);
    view.rerender(
      <>
        <button tabIndex={0} type="button">
          Menu
        </button>
        <AppHeaderMobileDrawer {...props} open={false} />
      </>,
    );
    expect(view.container.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('skips a menu row that repeats its parent, so one page is marked current', () => {
    render(
      <AppHeaderMobileDrawer
        open
        onClose={vi.fn()}
        primary={[
          {
            id: 'courses',
            label: 'Courses',
            icon: BookOpenIcon,
            tier: 'core',
            active: true,
            onSelect: vi.fn(),
            menu: [
              {
                id: 'course-map',
                label: 'Courses',
                icon: BookOpenIcon,
                active: true,
                sameAsParent: true,
                onSelect: vi.fn(),
              },
              {
                id: 'library',
                label: 'Problems',
                icon: BookOpenIcon,
                active: false,
                onSelect: vi.fn(),
              },
            ],
          },
        ]}
        signedIn
        theme="light"
        onToggleTheme={vi.fn()}
      />,
    );
    expect(screen.getAllByRole('button', { name: 'Courses' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Problems' })).toBeTruthy();
    expect(document.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
  });
});
