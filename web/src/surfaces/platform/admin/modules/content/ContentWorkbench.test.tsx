/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@admin/shell/ToastProvider';

const panelRenders = vi.hoisted(() => ({
  studio: 0,
  taxonomy: 0,
  patterns: 0,
  techskills: 0,
  libraryOrder: 0,
  scenes: 0,
  rooms: 0,
  health: 0,
  coaching: 0,
  calibration: 0,
  prereq: 0,
  rules: 0,
  freeSet: 0,
  picker: 0,
  plans: 0,
  courses: 0,
}));

function panelMock(key: keyof typeof panelRenders, label: string) {
  return () => {
    panelRenders[key] += 1;
    return <div>{label}</div>;
  };
}

vi.mock('./ContentModule', () => ({
  ContentModule: panelMock('studio', 'Catalog editor panel'),
}));
vi.mock('./courses/CoursesPanel', () => ({
  CoursesPanel: panelMock('courses', 'Courses workspace'),
}));
vi.mock('./structure/TaxonomyPanel', () => ({
  TaxonomyPanel: panelMock('taxonomy', 'Taxonomy workspace'),
}));
vi.mock('./structure/PatternsPanel', () => ({
  PatternsPanel: panelMock('patterns', 'Patterns workspace'),
}));
vi.mock('./structure/LibraryOrderPanel', () => ({
  LibraryOrderPanel: panelMock('libraryOrder', 'Library order workspace'),
}));
vi.mock('./structure/TechSkillsPanel', () => ({
  TechSkillsPanel: panelMock('techskills', 'Tech skills workspace'),
}));
vi.mock('./memory/MemoryScenesPanel', () => ({
  MemoryScenesPanel: panelMock('scenes', 'Memory scenes workspace'),
}));
vi.mock('./memory/MemoryRoomsPanel', () => ({
  MemoryRoomsPanel: panelMock('rooms', 'Memory rooms workspace'),
}));
vi.mock('./quality/CourseHealthPanel', () => ({
  CourseHealthPanel: panelMock('health', 'Course health workspace'),
}));
vi.mock('./quality/EducatorCoachingPanel', () => ({
  EducatorCoachingPanel: panelMock('coaching', 'Coaching workspace'),
}));
vi.mock('./quality/PrereqAuditPanel', () => ({
  PrereqAuditPanel: panelMock('prereq', 'Prerequisite audit'),
}));
vi.mock('./freeSet/FreeSetRulesGrid', () => ({
  FreeSetRulesGrid: panelMock('rules', 'Category rules workspace'),
}));
vi.mock('./freeSet/FreeSetPanel', () => ({
  FreeSetPanel: panelMock('freeSet', 'Free set workspace'),
}));
vi.mock('./freeSet/FreeSetPickerPanel', () => ({
  FreeSetPickerPanel: panelMock('picker', 'Catalog picker workspace'),
}));
vi.mock('../billing/ContentAccessPanel', () => ({
  ContentAccessPanel: panelMock('courses', 'Content access workspace'),
}));
vi.mock('./plans/PlanTemplatesPanel', () => ({
  PlanTemplatesPanel: panelMock('plans', 'Plan templates workspace'),
}));

vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ refresh: vi.fn() }),
}));

const permission = vi.hoisted(() => ({
  config: true,
  billing: true,
  contentView: true,
  contentCreate: true,
  contentEdit: true,
  role: 'admin' as string | null,
}));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: (resource: string, action: string) =>
    resource === 'config'
      ? permission.config
      : resource === 'billing'
        ? permission.billing
        : action === 'list'
          ? permission.contentView
          : action === 'create'
            ? permission.contentCreate
            : permission.contentEdit,
  useAdminRole: () => permission.role,
}));

vi.mock('./freeSet/freeSetApi', () => ({ fetchFreeSet: vi.fn(), saveFreeSet: vi.fn() }));

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  pullAdminContentCatalog: vi.fn().mockResolvedValue(null),
  pullAdminContentCatalogSummary: vi.fn().mockResolvedValue(null),
}));

import { pullAdminContentCatalogSummary } from '@linearbits/shared/api/contentApi';
import { ContentWorkbench } from './ContentWorkbench';

function renderWorkbench(path = '/content') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <ContentWorkbench />
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  permission.config = true;
  permission.billing = true;
  permission.contentView = true;
  permission.contentCreate = true;
  permission.contentEdit = true;
  permission.role = 'admin';
  vi.mocked(pullAdminContentCatalogSummary).mockResolvedValue(null);
  for (const key of Object.keys(panelRenders) as Array<keyof typeof panelRenders>) {
    panelRenders[key] = 0;
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ContentWorkbench', () => {
  it('opens the plan editor from a section deep link', async () => {
    renderWorkbench('/content?section=plans');

    expect(screen.getByRole('tab', { name: 'Plan templates' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(await screen.findByText('Plan templates workspace')).toBeTruthy();
  });

  it('labels catalog counts as all-state problem items', async () => {
    vi.mocked(pullAdminContentCatalogSummary).mockResolvedValue({ courses: 17, problems: 403 });

    renderWorkbench();

    await waitFor(() =>
      expect(screen.getByText('403 problem items · 17 courses (incl. archived)')).toBeTruthy(),
    );
  });

  it('opens on a cohesive catalog-and-editor page with semantic tabs', async () => {
    const { container } = renderWorkbench();

    expect(await screen.findByRole('heading', { name: 'Content Studio' })).toBeTruthy();
    expect(screen.queryByRole('main')).toBeNull();
    expect(container.querySelector('[data-admin-layout="panels"]')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Catalog' }).getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByText('Catalog editor panel')).toBeTruthy();
    // Guided creation lives on the editor's overview inside the catalog panel.
    expect(screen.queryByRole('heading', { name: 'Guided creation' })).toBeNull();
    expect(container.querySelector('#content-page-panel-catalog')?.className).not.toContain(
      'grid-cols-',
    );
    expect(screen.queryByText('Taxonomy workspace')).toBeNull();
    expect(screen.queryByText('Tech skills workspace')).toBeNull();
  });

  it('keeps the catalog full width and hides guided creation for view-only access', async () => {
    permission.contentCreate = false;
    permission.contentEdit = false;
    const { container } = renderWorkbench();

    expect(await screen.findByText('Catalog editor panel')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Guided creation' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Catalog' })).toBeTruthy();
    expect(container.querySelector('#content-page-panel-catalog')?.className).not.toContain(
      'xl:grid-cols-',
    );
  });

  it('moves page tabs by keyboard and keeps visited workspaces mounted', async () => {
    renderWorkbench();
    const catalogTab = await screen.findByRole('tab', { name: 'Catalog' });
    const catalogPanel = document.getElementById('content-page-panel-catalog') as HTMLElement;
    const structurePanel = document.getElementById('content-page-panel-structure') as HTMLElement;

    fireEvent.keyDown(catalogTab, { key: 'ArrowRight' });
    const coursesTab = screen.getByRole('tab', { name: 'Courses' });
    await waitFor(() => expect(coursesTab.getAttribute('aria-selected')).toBe('true'));
    expect(await screen.findByText('Courses workspace')).toBeTruthy();
    fireEvent.keyDown(coursesTab, { key: 'ArrowRight' });
    const structureTab = screen.getByRole('tab', { name: 'Structure' });
    await waitFor(() => expect(structureTab.getAttribute('aria-selected')).toBe('true'));
    expect(catalogPanel.style.display).toBe('none');
    expect(structurePanel.style.display).toBe('');
    expect(await screen.findByText('Taxonomy workspace')).toBeTruthy();
    expect(await screen.findByText('Patterns workspace')).toBeTruthy();
    expect(await screen.findByText('Tech skills workspace')).toBeTruthy();
    expect(await screen.findByText('Library order workspace')).toBeTruthy();

    fireEvent.keyDown(structureTab, { key: 'ArrowLeft' });
    fireEvent.keyDown(coursesTab, { key: 'ArrowLeft' });
    await waitFor(() => expect(catalogTab.getAttribute('aria-selected')).toBe('true'));
    expect(structurePanel.hidden).toBe(true);
    expect(structurePanel.style.display).toBe('none');
    expect(screen.getByText('Taxonomy workspace')).toBeTruthy();
  });

  it('lazily opens memory views and preserves the first view after switching', async () => {
    renderWorkbench();
    fireEvent.click(await screen.findByRole('tab', { name: 'Memory' }));

    expect(await screen.findByText('Memory scenes workspace')).toBeTruthy();
    expect(screen.queryByText('Memory rooms workspace')).toBeNull();
    const scenesTab = screen.getByRole('tab', { name: 'Scene Book' });
    fireEvent.keyDown(scenesTab, { key: 'ArrowRight' });

    expect(await screen.findByText('Memory rooms workspace')).toBeTruthy();
    expect((document.getElementById('content-memory-panel-scenes') as HTMLElement).hidden).toBe(
      true,
    );
    expect(screen.getByText('Memory scenes workspace')).toBeTruthy();
  });

  it('offers the owner/admin-only memory tabs only to the roles their APIs serve', async () => {
    renderWorkbench();
    fireEvent.click(await screen.findByRole('tab', { name: 'Memory' }));
    expect(await screen.findByRole('tab', { name: 'Articles Studio' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Language review' })).toBeTruthy();
    cleanup();

    permission.role = 'editor';
    renderWorkbench();
    fireEvent.click(await screen.findByRole('tab', { name: 'Memory' }));
    expect(await screen.findByRole('tab', { name: 'Scene Book' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Memory rooms' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Articles Studio' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Language review' })).toBeNull();
  });

  it('keeps quality reports available behind a stable workspace tab', async () => {
    renderWorkbench();
    fireEvent.click(await screen.findByRole('tab', { name: 'Quality' }));
    expect(await screen.findByText('Course health workspace')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Content QA' }));
    expect(await screen.findByText('Prerequisite audit')).toBeTruthy();
    expect(panelRenders.prereq).toBeGreaterThan(0);
    // The model calibration report retired with the self-hosted models.
    expect(screen.queryByText('Calibration report')).toBeNull();
    expect(panelRenders.calibration).toBe(0);
  });

  it('offers the read-only Free access view to a content operator without site config', async () => {
    // GET /api/admin/learn/free-set is authorized by Content Studio view, so the
    // tab is no longer a door to a 403 for the people who own this module.
    permission.config = false;
    permission.billing = false;
    renderWorkbench();

    expect(await screen.findByRole('tab', { name: 'Catalog' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Plan templates' })).toBeTruthy();
    // A viewer sees the fixed policy too: the read needs no write grant.
    fireEvent.click(await screen.findByRole('tab', { name: 'Free access' }));
    expect(await screen.findByText('Category rules workspace')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Free Practice' }));
    expect(await screen.findByText('Free set workspace')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Pro paywalls' })).toBeNull();
  });

  it('shows Pro paywalls to the platform admin', async () => {
    renderWorkbench();
    fireEvent.click(await screen.findByRole('tab', { name: 'Free access' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Pro paywalls' }));
    expect(await screen.findByText('Content access workspace')).toBeTruthy();
  });

  it('keeps Pro paywalls from an admin with Content Studio view', async () => {
    permission.billing = false;
    renderWorkbench();
    fireEvent.click(await screen.findByRole('tab', { name: 'Free access' }));
    expect(await screen.findByText('Category rules workspace')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Pro paywalls' })).toBeNull();
    expect(panelRenders.courses).toBe(0);
  });

  it('opens plan templates but omits editor-only quality tools for content viewers', async () => {
    permission.config = false;
    permission.contentCreate = false;
    permission.contentEdit = false;
    renderWorkbench();

    fireEvent.click(await screen.findByRole('tab', { name: 'Plan templates' }));
    expect(await screen.findByText('Plan templates workspace')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Quality' }));
    expect(await screen.findByText('Course health workspace')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Coaching' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Content QA' })).toBeNull();
  });

  it('explains every section and sub-section tab behind its eye button', async () => {
    renderWorkbench();
    await screen.findByText('Catalog editor panel');

    fireEvent.click(screen.getByRole('button', { name: 'About the Catalog tab' }));
    const catalogInfo = await screen.findByRole('dialog', { name: 'About the Catalog tab' });
    expect(catalogInfo.textContent).toContain('The course tree');
    expect(catalogInfo.textContent).toContain('Show the other views (6)');
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.click(screen.getByRole('tab', { name: 'Quality' }));
    await screen.findByText('Course health workspace');
    fireEvent.click(screen.getByRole('tab', { name: 'Content QA' }));
    fireEvent.click(screen.getByRole('button', { name: 'About the Content QA tab' }));
    const qaInfo = await screen.findByRole('dialog', { name: 'About the Content QA tab' });
    expect(qaInfo.textContent).toContain('prerequisite');
    expect(qaInfo.textContent).toContain('50,000');
  });

  it('keeps panel help behind an eye instead of a line under each title', async () => {
    renderWorkbench();
    await screen.findByText('Catalog editor panel');

    expect(screen.queryByText('New items start as drafts.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'About Catalog & editor' }));
    const info = await screen.findByRole('dialog', { name: 'About Catalog & editor' });
    expect(info.textContent).toContain('Overview returns there');
  });

  it('anchors the authoring guide and restores trigger focus on Escape', async () => {
    renderWorkbench();
    await screen.findByText('Catalog editor panel');
    const trigger = screen.getByRole('button', { name: 'Authoring guide' });
    trigger.focus();
    fireEvent.click(trigger);

    const guide = await screen.findByRole('dialog', { name: 'Content authoring guide' });
    expect(guide.textContent).toContain('Cmd/Ctrl+S saves the open editor');
    await waitFor(() => expect(guide.contains(document.activeElement)).toBe(true));

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Content authoring guide' })).toBeNull(),
    );
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('refreshes every mounted catalog consumer from the page header', async () => {
    renderWorkbench();
    await screen.findByText('Catalog editor panel');
    const onRefresh = vi.fn();
    window.addEventListener('linear-pad-admin-catalog-refresh', onRefresh);

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(onRefresh).toHaveBeenCalledOnce();
    await waitFor(() => expect(pullAdminContentCatalogSummary).toHaveBeenCalledTimes(2));
    window.removeEventListener('linear-pad-admin-catalog-refresh', onRefresh);
  });
  it('keeps the newest catalog counts when an older read lands last', async () => {
    type Summary = Awaited<ReturnType<typeof pullAdminContentCatalogSummary>>;
    let resolveFirst!: (value: Summary) => void;
    vi.mocked(pullAdminContentCatalogSummary)
      .mockReturnValueOnce(new Promise<Summary>((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce({ courses: 18, problems: 404 });
    renderWorkbench();
    await screen.findByText('Catalog editor panel');

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await screen.findByText('404 problem items · 18 courses (incl. archived)');
    resolveFirst({ courses: 17, problems: 403 });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByText('404 problem items · 18 courses (incl. archived)')).toBeTruthy();
    expect(screen.queryByText('403 problem items · 17 courses (incl. archived)')).toBeNull();
  });
});
