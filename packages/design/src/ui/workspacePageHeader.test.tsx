// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LayersIcon } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorkspacePageHeader } from './WorkspacePageHeader';

afterEach(cleanup);

describe('WorkspacePageHeader', () => {
  it('renders static single-row header with icon, h1 title, subtitle, and actions', () => {
    const { container } = render(
      <WorkspacePageHeader
        icon={<LayersIcon />}
        title="Practice Plans"
        subtitle="Structured loops and daily queues"
        actions={
          <button tabIndex={0} type="button">
            New plan
          </button>
        }
      />,
    );

    const header = container.querySelector('header[data-slot="workspace-page-header"]');
    expect(header).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Practice Plans' })).toBeTruthy();
    expect(screen.getByText('Structured loops and daily queues')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New plan' })).toBeTruthy();
    expect(container.querySelector('nav[aria-label="Breadcrumb"]')).toBeNull();
  });

  it('renders accessible tablist tabs with Arrow key navigation and selection', () => {
    const onTabChange = vi.fn();
    render(
      <WorkspacePageHeader
        title="Training Dojos"
        tabs={[
          { id: 'arcade', label: 'Arcade' },
          { id: 'duel', label: 'Dojo Duel' },
          { id: 'blindspot', label: 'Recall Quiz' },
        ]}
        activeTab="arcade"
        onTabChange={onTabChange}
        tabsLabel="Dojo modes"
      />,
    );

    expect(screen.getByRole('tablist', { name: 'Dojo modes' })).toBeTruthy();
    const arcadeTab = screen.getByRole('tab', { name: 'Arcade' });
    const duelTab = screen.getByRole('tab', { name: 'Dojo Duel' });

    expect(arcadeTab.getAttribute('aria-selected')).toBe('true');
    expect(arcadeTab.tabIndex).toBe(0);
    expect(duelTab.getAttribute('aria-selected')).toBe('false');
    expect(duelTab.tabIndex).toBe(-1);

    fireEvent.keyDown(arcadeTab, { key: 'ArrowRight' });
    expect(onTabChange).toHaveBeenCalledWith('duel', expect.any(Object));
  });

  it('renders navigation links with aria-current="page" when href is provided', () => {
    const onNavigate = vi.fn((_id, event) => event.preventDefault());
    render(
      <WorkspacePageHeader
        title="Engineering Maps"
        tabs={[
          { id: 'courses', label: 'Courses', href: '/learn/map' },
          { id: 'roadmap', label: 'Skill Roadmap', href: '/learn/map?tab=roadmap' },
        ]}
        activeTab="courses"
        onTabChange={onNavigate}
        tabsLabel="Map views"
      />,
    );

    const nav = screen.getByRole('navigation', { name: 'Map views' });
    expect(nav).toBeTruthy();
    const activeLink = screen.getByRole('link', { name: 'Courses' });
    expect(activeLink.getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('link', { name: 'Skill Roadmap' }));
    expect(onNavigate).toHaveBeenCalledWith('roadmap', expect.any(Object));
  });

  it('names the area before the title and keeps tools beside wrapped actions', () => {
    const { container } = render(
      <WorkspacePageHeader
        id="orders-title"
        data-tour="page"
        eyebrow="Sales"
        title="Orders"
        actions={
          <button tabIndex={0} type="button">
            New order
          </button>
        }
        tools={
          <button tabIndex={0} type="button">
            Pin
          </button>
        }
      />,
    );
    const heading = screen.getByRole('heading', { level: 1, name: 'Orders' });
    expect(heading.id).toBe('orders-title');
    expect(container.querySelector('header')?.getAttribute('data-tour')).toBe('page');
    expect(screen.getByText('Sales')).toBeTruthy();
    const tools = container.querySelector('[data-slot="workspace-page-header-tools"]');
    const actions = container.querySelector('[data-slot="workspace-page-header-actions"]');
    expect(tools?.textContent).toBe('Pin');
    expect(actions?.textContent).toBe('New order');
    const group = tools?.parentElement;
    expect(group).toBe(actions?.parentElement);
    expect(group?.contains(heading)).toBe(false);
  });

  it('keeps a long summary on phones, clamped to two lines', () => {
    render(<WorkspacePageHeader title="Pipeline" subtitle="Every role from saved to offer" />);
    expect(screen.getByText('Every role from saved to offer').className).toContain('line-clamp-2');
  });

  it('drops the bar surface inside a page body', () => {
    const { container } = render(
      <WorkspacePageHeader variant="section" headingLevel={2} title="Candidates" />,
    );
    expect(container.querySelector('header')?.className).not.toContain('bg-panel');
    expect(screen.getByRole('heading', { level: 2, name: 'Candidates' })).toBeTruthy();
  });

  it('goes back through a real link when the way back is another page', () => {
    render(
      <WorkspacePageHeader title="Articles admin" backHref="/admin" backLabel="Back to Admin" />,
    );
    expect(screen.getByRole('link', { name: 'Back to Admin' }).getAttribute('href')).toBe('/admin');
  });
});
