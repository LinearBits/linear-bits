/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishItem, pullAdminContentCatalog } from '@linearbits/shared/api/contentApi';
import { type ApiContentCourse, type ApiContentItem } from '@linearbits/shared/api/types';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { CourseHealthPanel } from './CourseHealthPanel';
import { invalidateAdminCatalogPull } from '../contentSelection';

const permission = vi.hoisted(() => ({ canEdit: true }));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: () => permission.canEdit,
}));

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  publishItem: vi.fn(),
  pullAdminContentCatalog: vi.fn(),
}));
vi.mock('@linearbits/shared/catalogSync', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/catalogSync')>(
    '@linearbits/shared/catalogSync',
  )),
  notifyCatalogChanged: vi.fn(),
}));

function requiredDraft(id: string, title: string): ApiContentItem {
  return {
    id,
    kind: 'reading',
    title,
    curriculumRole: 'core',
    requiredForCompletion: true,
    published: false,
  };
}

const course: ApiContentCourse = {
  id: 'course-a',
  title: 'Course A',
  group: 'curated',
  family: 'Algorithms',
  problemCount: 0,
  topics: [
    {
      id: 'topic-a',
      title: 'Topic A',
      items: [requiredDraft('draft-one', 'Draft One'), requiredDraft('draft-two', 'Draft Two')],
    },
  ],
};

function renderPanel() {
  return render(
    <ToastProvider>
      <CourseHealthPanel />
    </ToastProvider>,
  );
}

describe('CourseHealthPanel', () => {
  beforeEach(() => {
    permission.canEdit = true;
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([course]);
    vi.mocked(publishItem).mockResolvedValue({ ok: true, data: requiredDraft('draft-one', 'x') });
  });

  afterEach(() => {
    cleanup();
    invalidateAdminCatalogPull();
    vi.clearAllMocks();
  });

  it('says it is loading rather than showing an all-zero dashboard', async () => {
    let release: (value: ApiContentCourse[]) => void = () => undefined;
    vi.mocked(pullAdminContentCatalog).mockReturnValue(
      new Promise<ApiContentCourse[]>((resolve) => {
        release = resolve;
      }),
    );
    renderPanel();

    // 0 / 0 / 0 over an empty matrix is also what a real result looks like.
    expect(screen.getByText('Loading course health…')).toBeTruthy();
    expect(screen.queryByText('Release-ready')).toBeNull();

    release([course]);
    expect(await screen.findByText('Release-ready')).toBeTruthy();
  });

  it('shows course health without publish controls to content viewers', async () => {
    permission.canEdit = false;
    renderPanel();

    expect(await screen.findByText('Course A')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Publish 2 drafts/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
    expect(publishItem).not.toHaveBeenCalled();
  });

  it('opens a course in the details sidebar with every issue it has', async () => {
    render(
      <ToastProvider>
        <AdminDetailHost resetKey="t">
          <CourseHealthPanel />
        </AdminDetailHost>
      </ToastProvider>,
    );

    const table = await screen.findByRole('table', { name: 'Course health matrix' });
    fireEvent.click(within(table).getByText('Course A'));
    const sidebar = await screen.findByRole('complementary', { name: 'Course A' });
    expect(within(sidebar).getAllByText('course-a').length).toBeGreaterThan(0);
    expect(within(sidebar).getAllByText(/draft-one|draft-two/).length).toBeGreaterThan(0);
  });

  it('names an empty catalog instead of reporting three zeroes', async () => {
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([]);
    renderPanel();

    expect(await screen.findByText(/No unarchived courses yet/)).toBeTruthy();
    expect(screen.queryByText('Release-ready')).toBeNull();
  });

  it('keeps the bulk-publish dialog open on a partial failure', async () => {
    vi.mocked(publishItem).mockImplementation(async (id) =>
      id === 'draft-two'
        ? { ok: false, error: 'publish rejected' }
        : ({ ok: true, data: requiredDraft(id, 'x') } as Awaited<ReturnType<typeof publishItem>>),
    );
    renderPanel();

    fireEvent.click(await screen.findByRole('button', { name: /Publish 2 drafts/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish all' }));

    // A toast that names raw ids and then disappears is not a record of which
    // items are still in draft.
    expect(await screen.findByText(/Still in draft: draft-two/)).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('closes cleanly and reports success when every draft publishes', async () => {
    renderPanel();

    fireEvent.click(await screen.findByRole('button', { name: /Publish 2 drafts/ }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Publish all' }),
    );

    await waitFor(() => expect(publishItem).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/Still in draft/)).toBeNull();
  });

  it('holds back a dependent whose prerequisite failed to publish', async () => {
    const items = [
      { ...requiredDraft('draft-two', 'Draft Two'), prereqs: ['draft-one'] },
      requiredDraft('draft-one', 'Draft One'),
    ];
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([
      { ...course, topics: [{ ...course.topics[0]!, items }] },
    ]);
    vi.mocked(publishItem).mockResolvedValue({ ok: false, error: 'publish rejected' });
    renderPanel();

    fireEvent.click(await screen.findByRole('button', { name: /Publish 2 drafts/ }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Publish all' }),
    );

    expect(
      await screen.findByText(
        /Published 0 of 2\. Still in draft: draft-one\. Held back .*: draft-two/,
      ),
    ).toBeTruthy();
    expect(vi.mocked(publishItem).mock.calls.map(([id]) => id)).toEqual(['draft-one']);
  });

  it('publishes a prerequisite draft before its dependent item', async () => {
    const items = [
      { ...requiredDraft('draft-two', 'Draft Two'), prereqs: ['draft-one'] },
      requiredDraft('draft-one', 'Draft One'),
    ];
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([
      { ...course, topics: [{ ...course.topics[0]!, items }] },
    ]);
    renderPanel();

    fireEvent.click(await screen.findByRole('button', { name: /Publish 2 drafts/ }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Publish all' }),
    );

    await waitFor(() => expect(publishItem).toHaveBeenCalledTimes(2));
    expect(vi.mocked(publishItem).mock.calls.map(([id]) => id)).toEqual(['draft-one', 'draft-two']);
  });
});
