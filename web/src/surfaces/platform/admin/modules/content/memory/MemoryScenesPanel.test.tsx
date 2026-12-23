/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let testRuntime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
    ),
  });
}
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { dangerCls, hasAdminUnsavedChanges } from '@admin/shell/forms/adminFormUi';
import { apiUrl } from '@linearbits/shared/api/request';
import { MemoryScenesPanel } from './MemoryScenesPanel';
import {
  createAdminMemoryScene,
  fetchAdminMemoryScenes,
  publishAdminMemoryScene,
  reorderAdminMemoryScenes,
  setDefaultAdminMemoryScene,
  unpublishAdminMemoryScene,
  updateAdminMemoryScene,
  uploadAdminMemorySceneImage,
  type AdminMemorySceneCatalog,
} from './memoryScenesApi';
import { prepareSceneImageUpload } from './sceneImageUpload';

const permission = vi.hoisted(() => ({ canDelete: true, canEdit: true }));
// dnd-kit's PointerSensor needs real layout measurement to fire a drag, which
// happy-dom does not provide. Capturing the DndContext props lets the test
// invoke the same onDragEnd handler the panel wires up, the way a completed
// drag would, without simulating pointer geometry.
const dndContextProps = vi.hoisted(() => ({
  current: [] as Array<{ onDragEnd: (event: unknown) => void }>,
}));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: (_resource: string, action: string) =>
    action === 'delete' ? permission.canDelete : permission.canEdit,
}));

vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>();
  return {
    ...actual,
    DndContext: (props: { onDragEnd: (event: unknown) => void; children: unknown }) => {
      dndContextProps.current.push(props);
      return props.children;
    },
  };
});

vi.mock('./memoryScenesApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./memoryScenesApi')>();
  return {
    ...actual,
    fetchAdminMemoryScenes: vi.fn(),
    createAdminMemoryScene: vi.fn(),
    publishAdminMemoryScene: vi.fn(),
    unpublishAdminMemoryScene: vi.fn(),
    updateAdminMemoryScene: vi.fn(),
    uploadAdminMemorySceneImage: vi.fn(),
    reorderAdminMemoryScenes: vi.fn(),
    setDefaultAdminMemoryScene: vi.fn(),
  };
});

// Canvas encoding needs a real browser; the preparation step has its own test.
vi.mock('./sceneImageUpload', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./sceneImageUpload')>();
  return { ...actual, prepareSceneImageUpload: vi.fn() };
});

const UPLOADED_SRC = `/api/learn/scene-images/${'c'.repeat(64)}.webp`;

function fixture(): AdminMemorySceneCatalog {
  return {
    totals: { problems: 2, active: 3, deleted: 1 },
    assets: [
      { src: 'https://assets.example/hash.webp', label: 'Hash Brown Café' },
      { src: 'https://assets.example/snow.webp', label: 'Snowplow' },
    ],
    uploads: [],
    problems: [
      {
        topicId: 'arrays',
        topicTitle: 'Arrays',
        problemId: 'two-sum',
        problemTitle: 'Two Sum',
        activeCount: 2,
        totalCount: 3,
        scenes: [
          {
            id: 'hash-brown-cafe',
            title: 'Hash Brown Café',
            trigger: 'Need, look, store',
            story: 'Check for the missing partner before storing the current value.',
            artKind: 'image',
            imageUrl: 'https://assets.example/hash.webp',
            motifIds: ['lookup-gate'],
            source: 'embedded',
            customized: false,
            version: 0,
            published: true,
            sortOrder: 0,
            isDefault: true,
            displayVersion: 5,
          },
          {
            id: 'map-detective',
            title: 'Map Detective',
            trigger: 'Find the partner',
            story: 'Find the partner clue before pinning the current clue on the map.',
            artKind: 'drawn',
            motifIds: ['lookup-gate'],
            source: 'embedded',
            customized: false,
            version: 0,
            published: true,
            sortOrder: 1,
            isDefault: false,
            displayVersion: 0,
          },
          {
            id: 'hash-cubbies',
            title: 'Hash Cubbies',
            trigger: 'Check before store',
            story: 'The clerk checks the cubby before filing the current number.',
            artKind: 'image',
            motifIds: ['lookup-gate'],
            source: 'embedded',
            customized: false,
            version: 0,
            published: false,
            deletedAt: '2026-08-16T12:00:00Z',
            deletedBy: 'admin@example.com',
            sortOrder: null,
            isDefault: false,
            displayVersion: 0,
          },
        ],
      },
      {
        topicId: 'arrays',
        topicTitle: 'Arrays',
        problemId: 'move-zeroes',
        problemTitle: 'Move Zeroes',
        activeCount: 1,
        totalCount: 1,
        scenes: [
          {
            id: 'snowplow',
            title: 'Snowplow',
            trigger: 'Push zeroes aside',
            story: 'The snowplow moves values forward and leaves the zeroes behind.',
            artKind: 'drawn',
            motifIds: ['write-frontier'],
            source: 'embedded',
            customized: false,
            version: 0,
            published: true,
            sortOrder: null,
            isDefault: true,
            displayVersion: 0,
          },
        ],
      },
    ],
  };
}

function renderPanel() {
  return render(
    <ToastProvider>
      <MemoryScenesPanel />
    </ToastProvider>,
  );
}

describe('MemoryScenesPanel', () => {
  beforeEach(() => {
    permission.canDelete = true;
    permission.canEdit = true;
    dndContextProps.current = [];
    vi.mocked(fetchAdminMemoryScenes).mockResolvedValue(fixture());
    vi.mocked(unpublishAdminMemoryScene).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, changed: true, published: false },
    });
    vi.mocked(publishAdminMemoryScene).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, changed: true, published: true },
    });
    vi.mocked(createAdminMemoryScene).mockResolvedValue({
      ok: true,
      status: 201,
      data: { ok: true, version: 1 },
    });
    vi.mocked(updateAdminMemoryScene).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, version: 1 },
    });
    vi.mocked(reorderAdminMemoryScenes).mockResolvedValue({
      ok: true,
      status: 200,
      data: fixture().problems[0]!,
    });
    vi.mocked(setDefaultAdminMemoryScene).mockResolvedValue({
      ok: true,
      status: 200,
      data: fixture().problems[0]!,
    });
    vi.mocked(prepareSceneImageUpload).mockResolvedValue({
      blob: new Blob(['webp-bytes'], { type: 'image/webp' }),
      width: 1672,
      height: 941,
    });
    vi.mocked(uploadAdminMemorySceneImage).mockResolvedValue({
      ok: true,
      status: 201,
      data: {
        image: {
          src: UPLOADED_SRC,
          label: 'partner-cafe.webp',
          mime: 'image/webp',
          width: 1672,
          height: 941,
          bytes: 184_320,
          createdAt: '2026-09-19T08:00:00Z',
        },
      },
    });
  });

  afterEach(() => {
    cleanup();
    testRuntime.dispose();
    testRuntime = createTestRuntime();
    vi.clearAllMocks();
  });

  it('shows published and unpublished scenes and lets a full admin unpublish the only published scene', async () => {
    renderPanel();

    expect(await screen.findByText('Hash Brown Café')).toBeTruthy();
    expect(screen.getByText('Hash Cubbies')).toBeTruthy();
    // One unpublished card plus the metric label.
    expect(screen.getAllByText('Unpublished')).toHaveLength(2);
    expect(screen.getAllByText('Published')).toHaveLength(4);
    expect(
      screen.getByText(/Unpublishing the last published scene takes that problem out/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Unpublish Snowplow from Move Zeroes' }));
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText(/removes that problem from the learner Scene Book/),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unpublish scene' }));
    await waitFor(() =>
      expect(unpublishAdminMemoryScene).toHaveBeenCalledWith('move-zeroes', 'snowplow', ''),
    );
  });

  it('eagerly renders CDN artwork and replaces a failed image with an explicit fallback', async () => {
    renderPanel();

    const artwork = await screen.findByAltText('Hash Brown Café artwork');
    expect(artwork.getAttribute('src')).toBe('https://assets.example/hash.webp');
    expect(artwork.getAttribute('loading')).toBeNull();

    fireEvent.error(artwork);
    expect(screen.getByRole('img', { name: 'Hash Brown Café artwork unavailable' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry Hash Brown Café artwork' }));
    expect(screen.getByAltText('Hash Brown Café artwork')).toBeTruthy();
  });

  it('labels code-drawn scenes instead of reporting their artwork missing', async () => {
    renderPanel();
    expect(
      await screen.findByRole('img', { name: 'Map Detective uses code-drawn artwork' }),
    ).toBeTruthy();
    expect(screen.queryByRole('img', { name: 'Map Detective artwork unavailable' })).toBeNull();
  });

  it('guards and explicitly discards an unsaved scene editor draft', async () => {
    renderPanel();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit Hash Brown Café for Two Sum' }),
    );
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Unsaved café' } });
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Close scene editor' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Discard unsaved scene changes?')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByDisplayValue('Unsaved café')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close scene editor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    await waitFor(() => expect(screen.queryByDisplayValue('Unsaved café')).toBeNull());
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(false);
  });

  it('requires confirmation and carries the audit note when unpublishing a scene', async () => {
    renderPanel();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Unpublish Hash Brown Café from Two Sum' }),
    );

    expect(unpublishAdminMemoryScene).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Audit note (optional)'), {
      target: { value: 'Art is off-model' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unpublish scene' }));
    await waitFor(() =>
      expect(unpublishAdminMemoryScene).toHaveBeenCalledWith(
        'two-sum',
        'hash-brown-cafe',
        'Art is off-model',
      ),
    );
    await waitFor(() => expect(fetchAdminMemoryScenes).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps the dialog open with the error when unpublishing fails', async () => {
    vi.mocked(unpublishAdminMemoryScene).mockResolvedValueOnce({
      ok: false,
      status: 500,
      error: 'unpublish memory scene failed',
    });
    renderPanel();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Unpublish Hash Brown Café from Two Sum' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Unpublish scene' }));
    expect(await screen.findByText('unpublish memory scene failed')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(fetchAdminMemoryScenes).toHaveBeenCalledTimes(1);
  });

  it('opens a scene card in the details sidebar with what the card leaves out', async () => {
    render(
      <ToastProvider>
        <AdminDetailHost resetKey="t">
          <MemoryScenesPanel />
        </AdminDetailHost>
      </ToastProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Details for Hash Cubbies' }));
    const sidebar = await screen.findByRole('complementary', { name: 'Hash Cubbies' });
    expect(
      within(sidebar).getByText('The clerk checks the cubby before filing the current number.'),
    ).toBeTruthy();
    expect(within(sidebar).getByText('lookup-gate')).toBeTruthy();
    expect(within(sidebar).getByText(/admin@example\.com/)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Details for Hash Cubbies' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('filters to problems with no published scene', async () => {
    renderPanel();
    expect(await screen.findByText('Move Zeroes')).toBeTruthy();
    expect(screen.getByText('0 without a published scene')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Filter by publish status'), {
      target: { value: 'missing' },
    });
    expect(screen.queryByText('Two Sum')).toBeNull();
    expect(screen.queryByText('Move Zeroes')).toBeNull();
    expect(screen.getByText('No Scene Book scenes match these filters.')).toBeTruthy();
  });

  it('publishes an unpublished scene and hides publish controls from editors', async () => {
    renderPanel();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Publish Hash Cubbies for Two Sum' }),
    );
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Learners will see Hash Cubbies on Two Sum/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish scene' }));
    await waitFor(() =>
      expect(publishAdminMemoryScene).toHaveBeenCalledWith('two-sum', 'hash-cubbies', ''),
    );

    cleanup();
    testRuntime.dispose();
    testRuntime = createTestRuntime();
    permission.canDelete = false;
    renderPanel();
    // Stated once in the toolbar rather than repeated on every scene card.
    expect(
      await screen.findAllByText('Full admin access is required to publish or unpublish scenes.'),
    ).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Unpublish Hash Brown Café/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Publish Hash Cubbies/ })).toBeNull();
  });

  it('shows scenes without authoring controls for a content viewer', async () => {
    permission.canDelete = false;
    permission.canEdit = false;
    renderPanel();

    expect(await screen.findByText('Hash Brown Café')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add scene to Two Sum' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit Hash Brown Café for Two Sum' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publish Hash Cubbies for Two Sum' })).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Set Map Detective as default for Two Sum' }),
    ).toBeNull();
    expect(dndContextProps.current).toHaveLength(0);
  });

  it('filters to problems that have an unpublished scene', async () => {
    renderPanel();
    expect(await screen.findByText('Move Zeroes')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Filter by publish status'), {
      target: { value: 'unpublished' },
    });
    expect(screen.queryByText('Move Zeroes')).toBeNull();
    expect(screen.getByText('Two Sum')).toBeTruthy();
    expect(screen.getByText('1 problems')).toBeTruthy();
  });

  it('keeps the previous catalog visible when a refresh fails', async () => {
    renderPanel();
    expect(await screen.findByText('Two Sum')).toBeTruthy();
    vi.mocked(fetchAdminMemoryScenes).mockRejectedValueOnce(new Error('backend unavailable'));

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Refresh failed: backend unavailable')).toBeTruthy();
    expect(screen.getByText('Two Sum')).toBeTruthy();
  });

  it('creates and publishes a scene from catalog artwork', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Add scene to Two Sum' }));

    expect((screen.getByLabelText('Artwork') as HTMLSelectElement).value).toBe(
      'https://assets.example/hash.webp',
    );
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(false);

    fireEvent.change(screen.getByLabelText('Scene id'), { target: { value: 'partner-cafe' } });
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Partner Café' } });
    fireEvent.change(screen.getByLabelText('Recall trigger'), {
      target: { value: 'Need then look' },
    });
    fireEvent.change(screen.getByLabelText('Memory story'), {
      target: { value: 'Find the missing partner before storing the current value.' },
    });
    fireEvent.change(screen.getByLabelText('Artwork'), {
      target: { value: 'https://assets.example/hash.webp' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'lookup-gate' }));
    fireEvent.change(screen.getByLabelText('Operation reason'), {
      target: { value: 'Add a clearer production scene' },
    });

    const preview = screen.getByAltText('Selected scene artwork preview');
    fireEvent.error(preview);
    expect(screen.getByRole('img', { name: 'Selected scene artwork unavailable' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry Selected scene artwork preview' }));
    expect(screen.getByAltText('Selected scene artwork preview')).toBeTruthy();
    expect(
      (screen.getByRole('checkbox', { name: /Publish to learners now/ }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Create and publish' }));
    await waitFor(() =>
      expect(createAdminMemoryScene).toHaveBeenCalledWith('two-sum', {
        id: 'partner-cafe',
        title: 'Partner Café',
        trigger: 'Need then look',
        story: 'Find the missing partner before storing the current value.',
        artSrc: 'https://assets.example/hash.webp',
        motifIds: ['lookup-gate'],
        reason: 'Add a clearer production scene',
        publish: true,
      }),
    );
    expect(await screen.findByText('Partner Café published')).toBeTruthy();
  });

  it('uploads new artwork, previews it from the API, and saves an unpublished draft', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Add scene to Two Sum' }));
    fireEvent.change(screen.getByLabelText('Scene id'), { target: { value: 'partner-cafe' } });
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Partner Café' } });
    fireEvent.change(screen.getByLabelText('Recall trigger'), {
      target: { value: 'Need then look' },
    });
    fireEvent.change(screen.getByLabelText('Memory story'), {
      target: { value: 'Find the missing partner before storing the current value.' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'lookup-gate' }));
    fireEvent.change(screen.getByLabelText('Operation reason'), {
      target: { value: 'Stage new artwork' },
    });

    const file = new File(['png-bytes'], 'partner-cafe.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Upload scene artwork'), { target: { files: [file] } });
    expect(await screen.findByText('Uploaded 1672×941 · 180 KB')).toBeTruthy();
    expect(prepareSceneImageUpload).toHaveBeenCalledWith(file);
    const [uploadedBlob, uploadName] = vi.mocked(uploadAdminMemorySceneImage).mock.calls[0]!;
    expect(uploadedBlob.type).toBe('image/webp');
    expect(uploadName).toBe('partner-cafe.webp');

    expect((screen.getByLabelText('Artwork') as HTMLSelectElement).value).toBe(UPLOADED_SRC);
    expect(screen.getByRole('option', { name: 'partner-cafe.webp · 1672×941' })).toBeTruthy();
    expect(screen.getByAltText('Selected scene artwork preview').getAttribute('src')).toBe(
      apiUrl(UPLOADED_SRC),
    );

    fireEvent.click(screen.getByRole('checkbox', { name: /Publish to learners now/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save unpublished draft' }));
    await waitFor(() =>
      expect(createAdminMemoryScene).toHaveBeenCalledWith(
        'two-sum',
        expect.objectContaining({ artSrc: UPLOADED_SRC, publish: false }),
      ),
    );
    expect(await screen.findByText('Partner Café saved as an unpublished draft')).toBeTruthy();
  });

  it.each(['drop', 'paste'] as const)('uploads artwork from a %s on the picker', async (method) => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Add scene to Two Sum' }));
    const picker = screen.getByRole('button', { name: 'Choose image…' });
    const file = new File(['png-bytes'], 'dropped.png', { type: 'image/png' });

    if (method === 'drop') {
      fireEvent.dragOver(picker, { dataTransfer: { types: ['Files'], files: [file] } });
      expect(picker.textContent).toContain('Drop image to upload');
      fireEvent.drop(picker, { dataTransfer: { files: [file] } });
    } else {
      picker.focus();
      fireEvent.paste(picker, { clipboardData: { files: [file] } });
    }

    await waitFor(() => expect(prepareSceneImageUpload).toHaveBeenCalledWith(file));
    expect(await screen.findByText('Uploaded 1672×941 · 180 KB')).toBeTruthy();
    expect((screen.getByLabelText('Artwork') as HTMLSelectElement).value).toBe(UPLOADED_SRC);
  });

  it('asks for a single image when multiple files are dropped', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Add scene to Two Sum' }));
    const picker = screen.getByRole('button', { name: 'Choose image…' });
    const files = [
      new File(['one'], 'one.png', { type: 'image/png' }),
      new File(['two'], 'two.png', { type: 'image/png' }),
    ];
    fireEvent.drop(picker, { dataTransfer: { files } });

    expect(screen.getByRole('alert').textContent).toContain('Choose one image at a time');
    expect(prepareSceneImageUpload).not.toHaveBeenCalled();
  });

  it('reports an upload failure and leaves the chosen artwork alone', async () => {
    vi.mocked(uploadAdminMemorySceneImage).mockResolvedValueOnce({
      ok: false,
      status: 400,
      error: 'scene images must be 64-8192 pixels on each side (got 40x40)',
    });
    renderPanel();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit Hash Brown Café for Two Sum' }),
    );
    const file = new File(['png-bytes'], 'tiny.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Upload scene artwork'), { target: { files: [file] } });
    expect(await screen.findByText(/must be 64-8192 pixels/)).toBeTruthy();
    expect((screen.getByLabelText('Artwork') as HTMLSelectElement).value).toBe(
      'https://assets.example/hash.webp',
    );
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(false);
  });

  it('types the memory story without re-rendering the scene cards', async () => {
    renderPanel();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit Hash Brown Café for Two Sum' }),
    );
    const story = screen.getByLabelText('Memory story');
    const settled = dndContextProps.current.length;
    for (const value of ['A', 'A ', 'A c', 'A ca', 'A caf']) {
      fireEvent.change(story, { target: { value } });
    }
    expect((story as HTMLTextAreaElement).value).toBe('A caf');
    expect(dndContextProps.current.length).toBe(settled);
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);
  });

  it('lets content editors save a versioned metadata override', async () => {
    permission.canDelete = false;
    renderPanel();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit Hash Brown Café for Two Sum' }),
    );
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Sharper Café' } });
    fireEvent.change(screen.getByLabelText('Operation reason'), {
      target: { value: 'Clarify the recall cue' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateAdminMemoryScene).toHaveBeenCalledWith(
        'two-sum',
        'hash-brown-cafe',
        expect.objectContaining({
          expectedVersion: 0,
          title: 'Sharper Café',
          reason: 'Clarify the recall cue',
        }),
      ),
    );
    expect(screen.queryByRole('button', { name: 'Add scene to Two Sum' })).toBeNull();
  });

  it.each([
    ['Keep my edits', 'Sharper Café', 4],
    ['Reload theirs', 'Café saved elsewhere', 4],
  ] as const)(
    'recovers from a stale-version 409 on a scene update via %s',
    async (choice, titleAfter, nextVersion) => {
      const fresh = fixture();
      fresh.problems[0]!.scenes[0]!.version = 4;
      fresh.problems[0]!.scenes[0]!.title = 'Café saved elsewhere';
      vi.mocked(fetchAdminMemoryScenes).mockResolvedValueOnce(fixture()).mockResolvedValue(fresh);
      vi.mocked(updateAdminMemoryScene).mockResolvedValueOnce({
        ok: false,
        status: 409,
        error: 'memory scene changed',
      });
      renderPanel();
      fireEvent.click(
        await screen.findByRole('button', { name: 'Edit Hash Brown Café for Two Sum' }),
      );
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Sharper Café' } });
      fireEvent.change(screen.getByLabelText('Operation reason'), {
        target: { value: 'Clarify the recall cue' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

      expect(await screen.findByText(/saved elsewhere after you opened it/)).toBeTruthy();
      // A retry with the same expectedVersion could only conflict again.
      expect(
        (screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled,
      ).toBe(true);

      fireEvent.click(screen.getByRole('button', { name: choice }));
      await waitFor(() =>
        expect(screen.queryByText(/saved elsewhere after you opened it/)).toBeNull(),
      );
      expect(fetchAdminMemoryScenes).toHaveBeenCalledTimes(2);
      expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe(titleAfter);

      fireEvent.change(screen.getByLabelText('Operation reason'), {
        target: { value: 'Clarify the recall cue' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(updateAdminMemoryScene).toHaveBeenCalledTimes(2));
      expect(vi.mocked(updateAdminMemoryScene).mock.calls[1]![2]).toMatchObject({
        expectedVersion: nextVersion,
        title: titleAfter,
      });
    },
  );

  it('keeps only the fields this operator changed when they keep their edits after a 409', async () => {
    const fresh = fixture();
    const stored = fresh.problems[0]!.scenes[0]!;
    stored.version = 4;
    stored.title = 'Café saved elsewhere';
    vi.mocked(fetchAdminMemoryScenes).mockResolvedValueOnce(fixture()).mockResolvedValue(fresh);
    vi.mocked(updateAdminMemoryScene).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'memory scene changed',
    });
    renderPanel();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit Hash Brown Café for Two Sum' }),
    );
    const myStory = 'Ask the café counter for the partner before filing this order.';
    fireEvent.change(screen.getByLabelText('Memory story'), { target: { value: myStory } });
    fireEvent.change(screen.getByLabelText('Operation reason'), {
      target: { value: 'Tighten the story' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/only the fields you changed/)).toBeTruthy();

    const keep = screen.getByRole('button', { name: 'Keep my edits' });
    expect(keep.className).toBe(dangerCls);
    fireEvent.click(keep);
    await waitFor(() =>
      expect(screen.queryByText(/saved elsewhere after you opened it/)).toBeNull(),
    );
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Café saved elsewhere');
    expect((screen.getByLabelText('Memory story') as HTMLTextAreaElement).value).toBe(myStory);

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(updateAdminMemoryScene).toHaveBeenCalledTimes(2));
    expect(vi.mocked(updateAdminMemoryScene).mock.calls[1]).toEqual([
      'two-sum',
      'hash-brown-cafe',
      {
        title: 'Café saved elsewhere',
        trigger: stored.trigger,
        story: myStory,
        artSrc: stored.imageUrl,
        motifIds: stored.motifIds,
        reason: 'Tighten the story',
        expectedVersion: 4,
      },
    ]);
  });

  it.each(['Map Detective', 'Hash Brown Café'])(
    'keeps a newer %s draft when a previous save completes',
    async (nextScene) => {
      let finishSave!: (value: Awaited<ReturnType<typeof updateAdminMemoryScene>>) => void;
      vi.mocked(updateAdminMemoryScene).mockReturnValueOnce(
        new Promise((resolve) => {
          finishSave = resolve;
        }),
      );
      renderPanel();
      fireEvent.click(
        await screen.findByRole('button', { name: 'Edit Hash Brown Café for Two Sum' }),
      );
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Saving café' } });
      fireEvent.change(screen.getByLabelText('Operation reason'), {
        target: { value: 'Clarify the recall cue' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(updateAdminMemoryScene).toHaveBeenCalledTimes(1));

      fireEvent.click(screen.getByRole('button', { name: `Edit ${nextScene} for Two Sum` }));
      fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
      await screen.findByRole('region', { name: `Edit ${nextScene}` });
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Keep this draft' } });

      await act(async () => {
        finishSave({ ok: true, status: 200, data: { ok: true, version: 1 } });
      });
      await waitFor(() => expect(fetchAdminMemoryScenes).toHaveBeenCalledTimes(2));
      expect(screen.getByDisplayValue('Keep this draft')).toBeTruthy();
      expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);
    },
  );

  it('validates required authoring fields before sending a mutation', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Add scene to Two Sum' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create and publish' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Scene id must use lowercase letters, numbers, and hyphens.',
    );
    expect(createAdminMemoryScene).not.toHaveBeenCalled();
  });

  it('drags to reorder and submits the full active scene list with each display version', async () => {
    renderPanel();
    await screen.findByText('Two Sum');

    // Only Two Sum has more than one active scene (Move Zeroes has a single
    // active scene, so it never mounts a DndContext at all).
    expect(dndContextProps.current).toHaveLength(1);
    const { onDragEnd } = dndContextProps.current[0]!;
    await act(async () => {
      onDragEnd({ active: { id: 'map-detective' }, over: { id: 'hash-brown-cafe' } });
    });

    await waitFor(() =>
      expect(reorderAdminMemoryScenes).toHaveBeenCalledWith('two-sum', [
        { sceneId: 'map-detective', expectedVersion: 0 },
        { sceneId: 'hash-brown-cafe', expectedVersion: 5 },
      ]),
    );
  });

  it('reverts the optimistic order and toasts when the reorder is rejected', async () => {
    vi.mocked(reorderAdminMemoryScenes).mockResolvedValue({
      ok: false,
      status: 500,
      error: 'display order could not be saved',
    });
    renderPanel();
    await screen.findByText('Two Sum');

    const { onDragEnd } = dndContextProps.current[0]!;
    await act(async () => {
      onDragEnd({ active: { id: 'map-detective' }, over: { id: 'hash-brown-cafe' } });
    });

    expect(await screen.findByText('display order could not be saved')).toBeTruthy();
    expect(fetchAdminMemoryScenes).toHaveBeenCalledTimes(1);
  });

  it('re-reads the stored display versions when a reorder conflicts', async () => {
    vi.mocked(reorderAdminMemoryScenes).mockResolvedValue({
      ok: false,
      status: 409,
      error: 'display order is stale',
    });
    renderPanel();
    await screen.findByText('Two Sum');

    const { onDragEnd } = dndContextProps.current[0]!;
    await act(async () => {
      onDragEnd({ active: { id: 'map-detective' }, over: { id: 'hash-brown-cafe' } });
    });

    expect(
      await screen.findByText(
        'The Two Sum scenes were changed elsewhere. They have been reloaded — review them and try again.',
      ),
    ).toBeTruthy();
    expect(fetchAdminMemoryScenes).toHaveBeenCalledTimes(2);
  });

  it('re-reads the stored version when setting a default conflicts, so the retry can land', async () => {
    const stale = fixture();
    const fresh = fixture();
    fresh.problems[0]!.scenes[1]!.displayVersion = 3;
    vi.mocked(fetchAdminMemoryScenes).mockResolvedValueOnce(stale).mockResolvedValue(fresh);
    vi.mocked(setDefaultAdminMemoryScene).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'memory scene display changed',
    });
    renderPanel();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Set Map Detective as default for Two Sum' }),
    );
    expect(
      await screen.findByText(
        'The Two Sum scenes were changed elsewhere. They have been reloaded — review them and try again.',
      ),
    ).toBeTruthy();
    expect(fetchAdminMemoryScenes).toHaveBeenCalledTimes(2);

    fireEvent.click(
      await screen.findByRole('button', { name: 'Set Map Detective as default for Two Sum' }),
    );
    await waitFor(() => expect(setDefaultAdminMemoryScene).toHaveBeenCalledTimes(2));
    expect(vi.mocked(setDefaultAdminMemoryScene).mock.calls[1]).toEqual([
      'two-sum',
      'map-detective',
      3,
    ]);
  });

  it('sets a new default scene and updates which card shows as default', async () => {
    const base = fixture().problems[0]!;
    const updatedProblem = {
      ...base,
      scenes: base.scenes.map((scene) =>
        scene.id === 'map-detective'
          ? { ...scene, isDefault: true }
          : scene.id === 'hash-brown-cafe'
            ? { ...scene, isDefault: false }
            : scene,
      ),
    };
    vi.mocked(setDefaultAdminMemoryScene).mockResolvedValue({
      ok: true,
      status: 200,
      data: updatedProblem,
    });

    renderPanel();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Set Map Detective as default for Two Sum' }),
    );

    await waitFor(() =>
      expect(setDefaultAdminMemoryScene).toHaveBeenCalledWith('two-sum', 'map-detective', 0),
    );
    expect(
      await screen.findByRole('button', { name: 'Map Detective is the default for Two Sum' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Set Hash Brown Café as default for Two Sum' }),
    ).toBeTruthy();
  });

  it('excludes an unpublished scene from dragging and from becoming the default', async () => {
    renderPanel();
    await screen.findByText('Two Sum');

    const cubbiesCard = screen.getByText('Hash Cubbies').closest('[class*="overflow-hidden"]');
    expect(cubbiesCard).not.toBeNull();
    expect(cubbiesCard!.querySelector('[aria-roledescription="sortable"]')).toBeNull();
    expect(
      within(cubbiesCard as HTMLElement).queryByRole('button', { name: /default/i }),
    ).toBeNull();

    const cafeCard = screen.getByText('Hash Brown Café').closest('[class*="overflow-hidden"]');
    expect(cafeCard).not.toBeNull();
    expect(cafeCard!.querySelector('[aria-roledescription="sortable"]')).not.toBeNull();
  });
  it('stays on a real page when a reload shrinks the list under the last page', async () => {
    const base = fixture();
    const many = (count: number): AdminMemorySceneCatalog => ({
      ...base,
      problems: Array.from({ length: count }, (_, index) => ({
        ...base.problems[1]!,
        problemId: `problem-${index + 1}`,
        problemTitle: `Problem ${index + 1}`,
      })),
    });
    vi.mocked(fetchAdminMemoryScenes).mockResolvedValue(many(17));
    renderPanel();
    expect(await screen.findByText('Problem 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Problem 17')).toBeTruthy();

    vi.mocked(fetchAdminMemoryScenes).mockResolvedValue(many(16));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(await screen.findByText('Problem 16')).toBeTruthy();
    expect(screen.queryByText('No Scene Book scenes match these filters.')).toBeNull();
  });
});
