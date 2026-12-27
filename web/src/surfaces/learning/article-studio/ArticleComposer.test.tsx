/** @vitest-environment happy-dom */
import { beforeAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { resetTemplateLibrariesForTests } from '@/lib/templates';
import { AppConfirmDialogHost } from '@/shell/chrome/AppConfirmDialogHost';
import { ToastProvider } from '@/shell/ToastProvider';
import { ArticleStudio } from './ArticleStudio';
import { ArticleComposer } from './ArticleComposer';
import {
  createStarterArticleDraft,
  getArticleStatus,
  getCustomArticle,
  markArticleUploaded,
  saveCustomArticle,
  setArticleStatus,
} from './articleDrafts';
import type { Article } from './types';

vi.mock('@/components/shared/surfaceSlots', () => ({
  AddToBoardButton: () => null,
  OrbitDiscussion: () => null,
}));
// The real editor, with the props the composer hands it recorded.
const blockEditorProps = vi.hoisted(() => ({
  last: null as null | { allowedTypes?: readonly string[] },
}));
vi.mock('@/hooks/blockEditor', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/blockEditor')>();
  const { createElement } = await import('react');
  return {
    ...actual,
    BlockEditor: (props: Parameters<typeof actual.BlockEditor>[0]) => {
      blockEditorProps.last = props;
      return createElement(actual.BlockEditor, props);
    },
  };
});
vi.mock('@/hooks/useStudioAuthoring', () => ({
  useCanAuthorStudioContent: () => true,
  studioArticlesHref: () => '/admin/articles',
}));

function openArticleComposer() {
  window.history.replaceState(null, '', '/learn/articles?compose=1');
}

afterEach(cleanup);
beforeEach(() => {
  window.history.replaceState(null, '', '/learn/articles');
  window.localStorage.clear();
});

describe('private article composer leave guard', () => {
  it('keeps an existing unsaved draft open and allows leaving a clean draft', async () => {
    const article = createStarterArticleDraft();
    const guards: Array<() => Promise<boolean>> = [];
    const onClose = vi.fn();
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    try {
      render(
        <ArticleComposer
          privateWorkspace
          initialSlug={article.slug}
          initialArticle={article}
          onClose={onClose}
          onLeaveGuardChange={(guard) => {
            if (guard) guards.push(guard);
          }}
        />,
      );
      await expect(guards.at(-1)!()).resolves.toBe(true);
      expect(confirm).not.toHaveBeenCalled();
      expect(screen.getByText('No pending edits')).toBeTruthy();
      fireEvent.change(screen.getByLabelText('Article title'), {
        target: { value: 'Working title' },
      });
      expect(screen.getByText('Unsaved changes')).toBeTruthy();
      await expect(guards.at(-1)!()).resolves.toBe(false);
      confirm.mockClear();
      fireEvent.click(screen.getByRole('button', { name: /Back to Articles Studio/i }));
      await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
      expect(onClose).not.toHaveBeenCalled();
      confirm.mockReturnValue(true);
      fireEvent.click(screen.getByRole('button', { name: /Back to Articles Studio/i }));
      await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('protects a new private article before its first save', async () => {
    const guards: Array<() => Promise<boolean>> = [];
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    try {
      render(
        <ArticleComposer
          privateWorkspace
          onLeaveGuardChange={(guard) => {
            if (guard) guards.push(guard);
          }}
        />,
      );
      await expect(guards.at(-1)!()).resolves.toBe(false);
      expect(confirm).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('allows leaving after a private article is saved', async () => {
    const guards: Array<() => Promise<boolean>> = [];
    const saved: Article[] = [];
    const onLeaveGuardChange = (guard: (() => Promise<boolean>) | null) => {
      if (guard) guards.push(guard);
    };
    const { rerender } = render(
      <ArticleComposer
        privateWorkspace
        onSaved={(article) => {
          saved.push(article);
        }}
        onLeaveGuardChange={onLeaveGuardChange}
      />,
    );
    fireEvent.change(screen.getByLabelText('Article title'), {
      target: { value: 'Saved private draft' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
    await waitFor(() => expect(saved).toHaveLength(1));
    await waitFor(async () => expect(await guards.at(-1)!()).toBe(true));
    rerender(
      <ArticleComposer
        privateWorkspace
        initialSlug={saved[0]!.slug}
        initialArticle={saved[0]!}
        onLeaveGuardChange={onLeaveGuardChange}
      />,
    );
    await waitFor(async () => expect(await guards.at(-1)!()).toBe(true));
  });

  it('guards unsaved edits in non-private studio mode before closing', async () => {
    const onClose = vi.fn();
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    try {
      render(<ArticleComposer onClose={onClose} />);
      fireEvent.change(screen.getByLabelText('Article title'), {
        target: { value: 'Unsaved studio edit' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Back to Articles Studio/i }));
      await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
      expect(onClose).not.toHaveBeenCalled();

      confirm.mockReturnValue(true);
      fireEvent.click(screen.getByRole('button', { name: /Back to Articles Studio/i }));
      await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('holds the private composer until its save finishes', async () => {
    const guards: Array<() => Promise<boolean>> = [];
    const confirm = vi.fn(() => true);
    let finishSave: (() => void) | undefined;
    vi.stubGlobal('confirm', confirm);
    try {
      render(
        <ArticleComposer
          privateWorkspace
          onSaved={() => new Promise<void>((resolve) => (finishSave = resolve))}
          onLeaveGuardChange={(guard) => {
            if (guard) guards.push(guard);
          }}
        />,
      );
      fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
      expect(screen.getByRole('button', { name: /Saving Article/i }).hasAttribute('disabled')).toBe(
        true,
      );
      await expect(guards.at(-1)!()).resolves.toBe(false);
      expect(confirm).not.toHaveBeenCalled();
      finishSave?.();
      await waitFor(() =>
        expect(screen.getByRole('button', { name: /Save Article/i }).hasAttribute('disabled')).toBe(
          false,
        ),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('ArticleComposer in Articles Studio', () => {
  // Loaded on demand; a cold import on a busy machine outlasts the default wait.
  beforeAll(async () => {
    await import('./templates/ArticleTemplatePicker');
  }, 60_000);

  it('starts a new article from a structure and updates the slug when retitled', async () => {
    render(<ArticleComposer />);
    fireEvent.click(screen.getByRole('button', { name: 'Start from a structure' }));
    const dialog = await screen.findByRole('dialog', { name: 'Start from a structure' });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Algorithm walkthrough/ }));

    // The concept is what the article is about, so it is asked for first.
    fireEvent.click(screen.getByRole('button', { name: 'Start writing' }));
    const technique = screen.getByLabelText(/^Technique/);
    expect(document.activeElement).toBe(technique);
    expect(screen.getByLabelText('Article title')).toHaveProperty(
      'value',
      'Untitled Studio Article',
    );

    fireEvent.change(technique, { target: { value: 'sliding window' } });
    fireEvent.change(screen.getByLabelText(/^Example input/), { target: { value: '[2, 1, 5]' } });
    fireEvent.change(screen.getByLabelText(/^Slow version costs/), { target: { value: 'O(n²)' } });
    fireEvent.change(screen.getByLabelText(/^Fast version costs/), { target: { value: 'O(n)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start writing' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByLabelText('Article title')).toHaveProperty(
      'value',
      'Sliding window: from O(n²) to O(n)',
    );
    expect(screen.getByRole('heading', { name: /^5 rooms ·/ })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Article title'), {
      target: { value: 'Sliding Window Invariant' },
    });
    expect((screen.getByLabelText('Article slug') as HTMLInputElement).value).toBe(
      'sliding-window-invariant',
    );
  });

  it('warns before a structure replaces writing, and gives it back on Undo', async () => {
    render(
      <ToastProvider>
        <ArticleComposer />
      </ToastProvider>,
    );
    fireEvent.change(screen.getByLabelText('Article title'), { target: { value: 'My own words' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start from a structure' }));
    const dialog = await screen.findByRole('dialog', { name: 'Start from a structure' });
    fireEvent.click(within(dialog).getByRole('button', { name: /^How it works inside/ }));
    fireEvent.change(screen.getByLabelText(/^Concept/), {
      target: { value: 'garbage collection' },
    });
    expect(screen.getByText(/takes the place of the draft/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Replace draft' }));
    expect(screen.getByLabelText('Article title')).toHaveProperty(
      'value',
      'How garbage collection works',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByLabelText('Article title')).toHaveProperty('value', 'My own words');
  });

  it('keeps an article as a template and lists it beside the built-in ones', async () => {
    resetTemplateLibrariesForTests();
    render(<ArticleComposer />);
    fireEvent.change(screen.getByLabelText('Article title'), { target: { value: 'My layout' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save as template' }));
    const save = await screen.findByRole('dialog', { name: 'Save as template' });
    expect(within(save).getByLabelText(/^Name/)).toHaveProperty('value', 'My layout');
    expect(within(save).getByLabelText(/^Sections and rooms/)).toHaveProperty('checked', true);
    expect(within(save).getByLabelText(/^Sources/)).toHaveProperty('checked', false);
    fireEvent.click(within(save).getByRole('button', { name: 'Save template' }));

    fireEvent.click(screen.getByRole('button', { name: 'Start from a structure' }));
    const dialog = await screen.findByRole('dialog', { name: 'Start from a structure' });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Yours/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: /^My layout/ }));
    fireEvent.click(screen.getByRole('button', { name: /^(Start writing|Replace draft)$/ }));
    expect(screen.getByRole('heading', { name: /^1 room ·/ })).toBeTruthy();
    expect(screen.queryByText(/Roediger/)).toBeNull();
  });

  it('holds article draft save while a selected cover has not been written', () => {
    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:cover-preview'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    try {
      openArticleComposer();
      render(<ArticleStudio />);
      fireEvent.change(screen.getByLabelText('Choose article cover image'), {
        target: { files: [new File(['image bytes'], 'cover.png', { type: 'image/png' })] },
      });
      expect(screen.getByRole('button', { name: /Save Article/i }).hasAttribute('disabled')).toBe(
        true,
      );
    } finally {
      cleanup();
      if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
      else Reflect.deleteProperty(URL, 'createObjectURL');
      if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
      else Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('opens the BlockEditor composer from the shelf, saves a new article, and shows it on the shelf', async () => {
    openArticleComposer();
    render(<ArticleStudio />);
    expect(screen.getByRole('heading', { name: 'Create New Article' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Article title'), {
      target: { value: 'Memory Palaces for Systems Design' },
    });
    expect((screen.getByLabelText('Article slug') as HTMLInputElement).value).toBe(
      'memory-palaces-for-systems-design',
    );

    fireEvent.click(screen.getAllByRole('button', { name: /Add section \+ memory room/i })[0]!);
    expect(screen.getByRole('heading', { name: /^2 rooms ·/ })).toBeTruthy();

    // The room is a block in the editor: open it and edit its fields in place.
    fireEvent.click(await screen.findByRole('button', { name: 'Edit room 2' }));
    const interaction = screen.getByLabelText('Room 2 interaction');
    fireEvent.change(interaction, {
      target: { value: 'Tya hands Leo the weighted brass key to lock the second gate.' },
    });
    // Leaving the editor (as a click on Save does) hands the edit over without the typing delay.
    fireEvent.blur(interaction);

    fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
    const saved = getCustomArticle('memory-palaces-for-systems-design');
    expect(saved?.title).toBe('Memory Palaces for Systems Design');
    expect(saved?.doc.format).toBe('linear-blocks');
    expect(
      saved?.doc.blocks.some(
        (block) =>
          block.type === 'article-scene' &&
          String(block.props?.interaction ?? '').includes('brass key'),
      ),
    ).toBe(true);

    fireEvent.click(screen.getByRole('tab', { name: /Markdown & JSON/i }));
    expect((screen.getByLabelText('Exported Markdown') as HTMLTextAreaElement).value).toContain(
      'Memory Palaces for Systems Design',
    );
    expect((screen.getByLabelText('Exported Markdown') as HTMLTextAreaElement).value).toContain(
      '### Sources',
    );

    // A new article waits for review; once published it is on the shelf.
    expect(getArticleStatus('memory-palaces-for-systems-design')).toBe('review');
    setArticleStatus('memory-palaces-for-systems-design', 'published');
    fireEvent.click(screen.getByRole('button', { name: /Back to Articles Studio/i }));
    expect(screen.getAllByText('Memory Palaces for Systems Design').length).toBeGreaterThan(0);
  });

  it('saves a new article whose slug is taken under the next free slug', () => {
    saveCustomArticle(createStarterArticleDraft({ slug: 'two-sum-lens', title: 'Live article' }));
    markArticleUploaded('two-sum-lens');
    openArticleComposer();
    render(<ArticleStudio />);
    fireEvent.change(screen.getByLabelText('Article title'), {
      target: { value: 'Two Sum Lens' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
    expect(getCustomArticle('two-sum-lens')?.title).toBe('Live article');
    expect(getCustomArticle('two-sum-lens-2')?.title).toBe('Two Sum Lens');
    expect((screen.getByLabelText('Article slug') as HTMLInputElement).value).toBe(
      'two-sum-lens-2',
    );
  });

  it('sends the article to the server before Open in Reader leaves the page', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('{}', { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
    try {
      openArticleComposer();
      render(<ArticleStudio />);
      fireEvent.change(screen.getByLabelText('Article title'), {
        target: { value: 'Reader Preview Sync' },
      });
      fireEvent.click(screen.getByRole('link', { name: /Open in Reader/i }));
      expect(getCustomArticle('reader-preview-sync')?.title).toBe('Reader Preview Sync');
      await waitFor(() =>
        expect(assign).toHaveBeenCalledWith('/learn/articles/reader-preview-sync'),
      );
      const putIndex = fetchMock.mock.calls.findIndex(
        ([url, init]) =>
          init?.method === 'PUT' &&
          new URL(String(url), window.location.href).pathname ===
            '/api/admin/youtube/articles/reader-preview-sync',
      );
      expect(putIndex).toBeGreaterThanOrEqual(0);
      expect(fetchMock.mock.invocationCallOrder[putIndex]).toBeLessThan(
        assign.mock.invocationCallOrder[0]!,
      );
    } finally {
      cleanup();
      assign.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('never offers to delete a stored article from a new draft that would take its slug', () => {
    // An earlier article saved under the starter title holds `untitled-studio-article`.
    saveCustomArticle(createStarterArticleDraft());
    markArticleUploaded('untitled-studio-article');
    saveCustomArticle(createStarterArticleDraft({ slug: 'keep-me', title: 'Keep me' }));
    markArticleUploaded('keep-me');
    render(<ArticleComposer />);
    expect(screen.queryByRole('button', { name: /Delete Draft/i })).toBeNull();
    fireEvent.change(screen.getByLabelText('Article title'), { target: { value: 'Keep me' } });
    expect(screen.queryByRole('button', { name: /Delete Draft/i })).toBeNull();
    expect(getCustomArticle('untitled-studio-article')).not.toBeNull();
    expect(getCustomArticle('keep-me')).not.toBeNull();
  });

  it('keeps a saved article when its delete is not confirmed', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    try {
      openArticleComposer();
      render(<ArticleStudio />);
      fireEvent.change(screen.getByLabelText('Article title'), {
        target: { value: 'Keep This Article' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
      fireEvent.click(screen.getByRole('button', { name: /Delete Draft/i }));
      expect(confirm).toHaveBeenCalledOnce();
      expect(getCustomArticle('keep-this-article')).not.toBeNull();
      confirm.mockReturnValue(true);
      fireEvent.click(screen.getByRole('button', { name: /Delete Draft/i }));
      // The draft goes once the delete has gone through.
      await waitFor(() => expect(getCustomArticle('keep-this-article')).toBeNull());
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('asks for the title before deleting an article readers can open', async () => {
    saveCustomArticle(createStarterArticleDraft({ slug: 'live-one', title: 'Live One' }));
    markArticleUploaded('live-one');
    setArticleStatus('live-one', 'published');
    render(
      <>
        <AppConfirmDialogHost />
        <ArticleComposer initialSlug="live-one" />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Delete Draft/i }));
    const typed = await within(await screen.findByRole('alertdialog')).findByRole('textbox');
    fireEvent.submit(typed.closest('form')!);
    expect(getCustomArticle('live-one')).not.toBeNull();
    fireEvent.change(typed, { target: { value: 'Live One' } });
    fireEvent.submit(typed.closest('form')!);
    await waitFor(() => expect(getCustomArticle('live-one')).toBeNull());
  });
});

describe('ArticleComposer edits that could lose or fork an article', () => {
  const titleField = () => screen.getByLabelText('Article title') as HTMLInputElement;
  const slugField = () => screen.getByLabelText('Article slug') as HTMLInputElement;
  const beforeUnloadBlocked = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it('asks before the browser tab closes while studio edits are unsaved', () => {
    render(<ArticleComposer />);
    expect(beforeUnloadBlocked()).toBe(false);
    fireEvent.change(titleField(), { target: { value: 'Twenty minutes of edits' } });
    expect(beforeUnloadBlocked()).toBe(true);
  });

  it('moves an article to a new slug only when asked, then unpublishes the old slug', async () => {
    saveCustomArticle(createStarterArticleDraft({ slug: 'rename-from', title: 'Rename me' }));
    markArticleUploaded('rename-from');
    setArticleStatus('rename-from', 'published');
    const saved: Article[] = [];
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    try {
      render(<ArticleComposer initialSlug="rename-from" onSaved={(a) => void saved.push(a)} />);
      fireEvent.change(slugField(), { target: { value: 'rename-to' } });
      fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
      expect(confirm).toHaveBeenCalledOnce();
      expect(saved).toHaveLength(0);
      expect(getCustomArticle('rename-to')).toBeNull();

      confirm.mockReturnValue(true);
      fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
      await waitFor(() => expect(getArticleStatus('rename-from')).toBe('unpublished'));
      expect(saved.map((article) => article.slug)).toEqual(['rename-to']);
      expect(getArticleStatus('rename-to')).toBe('review');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('saves an article that did not load as a new draft, never as a move', async () => {
    const saved: Article[] = [];
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    try {
      render(<ArticleComposer initialSlug="never-loaded" onSaved={(a) => void saved.push(a)} />);
      expect((await screen.findByRole('alert')).textContent).toContain(
        'Could not load /never-loaded',
      );
      expect(screen.queryByRole('button', { name: /Delete Draft/i })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
      await waitFor(() => expect(saved).toHaveLength(1));
      expect(confirm).not.toHaveBeenCalled();
      expect(saved[0]!.slug).not.toBe('never-loaded');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('starts a clean new draft when the next article it is handed fails to load', async () => {
    saveCustomArticle(createStarterArticleDraft({ slug: 'first-article', title: 'First article' }));
    const { rerender } = render(<ArticleComposer initialSlug="first-article" />);
    expect(titleField().value).toBe('First article');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Editing: First article');

    rerender(<ArticleComposer initialSlug="missing-article" />);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load /missing-article',
    );
    expect(titleField().value).toBe('Untitled Studio Article');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Create New Article');
    fireEvent.change(titleField(), { target: { value: 'Fresh idea' } });
    expect(slugField().value).toBe('fresh-idea');
    expect(beforeUnloadBlocked()).toBe(true);
  });

  it('offers keep-mine or use-server when the server copy changed under this save', async () => {
    saveCustomArticle(createStarterArticleDraft({ slug: 'conflicted', title: 'Conflicted' }));
    const refusal = Object.assign(new Error('/conflicted changed on the server.'), {
      name: 'StudioArticleConflictError',
      slug: 'conflicted',
      serverUpdatedAt: '2026-11-02T00:00:00.000Z',
    });
    render(<ArticleComposer initialSlug="conflicted" onSaved={() => Promise.reject(refusal)} />);
    fireEvent.click(screen.getByRole('button', { name: /Save Article/i }));
    expect(await screen.findByRole('button', { name: 'Keep my copy' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use server copy' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('changed on the server');
    expect(screen.getByText('Review conflict')).toBeTruthy();
    expect(screen.getByRole('alert').querySelector('time')?.dateTime).toBe(refusal.serverUpdatedAt);
    expect(screen.getByText(/Replace the server version/)).toBeTruthy();
    expect(screen.getByText(/Discard the changes saved on this device/)).toBeTruthy();
  });

  it('stays in the composer and says why when Open in Reader cannot save', async () => {
    saveCustomArticle(createStarterArticleDraft({ slug: 'reader-fail', title: 'Reader fail' }));
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    try {
      render(
        <ArticleComposer
          initialSlug="reader-fail"
          onSaved={() => Promise.reject(new Error('Saved on this device only.'))}
        />,
      );
      fireEvent.click(screen.getByRole('link', { name: /Open in Reader/i }));
      await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('this device'));
      expect(assign).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps the letters of a non-Latin title in its slug and never shares a fallback', () => {
    render(<ArticleComposer />);
    fireEvent.change(titleField(), { target: { value: '記憶の宮殿' } });
    expect(slugField().value).toBe('記憶の宮殿');
    fireEvent.change(titleField(), { target: { value: 'Ω!' } });
    expect(slugField().value).toBe('ω');
    fireEvent.change(titleField(), { target: { value: '!!!' } });
    expect(slugField().value).toMatch(/^article-[a-z0-9]+$/);
  });

  it('asks before a Markdown import replaces an article, and keeps its slug', async () => {
    saveCustomArticle(createStarterArticleDraft({ slug: 'import-target', title: 'Import target' }));
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    try {
      render(<ArticleComposer initialSlug="import-target" />);
      fireEvent.click(screen.getByRole('tab', { name: /Markdown/i }));
      fireEvent.change(screen.getByLabelText('Markdown to import'), {
        target: {
          value: '---\ntitle: Other article\nslug: other-article\n---\n\n## A section\n\nBody.\n',
        },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Import Markdown into Editor' }));
      await waitFor(() => expect(confirm).toHaveBeenCalledOnce());

      confirm.mockReturnValue(true);
      fireEvent.click(screen.getByRole('button', { name: 'Import Markdown into Editor' }));
      await waitFor(() => expect(titleField().value).toBe('Other article'));
      expect(slugField().value).toBe('import-target');
      expect(screen.getByText(/The slug stays \/import-target/)).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // The editor offered every core block (tables, video, kanban…), and the
  // reader and compiler silently dropped all but a few on publish.
  it('offers only the blocks the article reader renders', () => {
    render(<ArticleComposer />);
    const allowed = blockEditorProps.last?.allowedTypes ?? [];
    for (const type of [
      'paragraph',
      'heading-2',
      'bullet-list',
      'image',
      'code',
      'article-scene',
      'article-callout',
      'article-sources',
    ]) {
      expect(allowed).toContain(type);
    }
    for (const type of ['table', 'video', 'embed', 'gallery', 'kanban', 'metrics', 'columns']) {
      expect(allowed).not.toContain(type);
    }
  });

  it('keeps private edits when the host reloads the same article mid-edit', () => {
    const cached = createStarterArticleDraft({ slug: 'private-reload', title: 'Cached title' });
    const { rerender } = render(
      <ArticleComposer privateWorkspace initialSlug="private-reload" initialArticle={cached} />,
    );
    fireEvent.change(titleField(), { target: { value: 'Typed while loading' } });
    rerender(
      <ArticleComposer
        privateWorkspace
        initialSlug="private-reload"
        initialArticle={{ ...cached, title: 'Server title' }}
      />,
    );
    expect(titleField().value).toBe('Typed while loading');
  });

  it('takes a reloaded private article when nothing is unsaved', () => {
    const cached = createStarterArticleDraft({ slug: 'private-clean', title: 'Cached title' });
    const { rerender } = render(
      <ArticleComposer privateWorkspace initialSlug="private-clean" initialArticle={cached} />,
    );
    rerender(
      <ArticleComposer
        privateWorkspace
        initialSlug="private-clean"
        initialArticle={{ ...cached, title: 'Server title' }}
      />,
    );
    expect(titleField().value).toBe('Server title');
  });
});

describe('composer memory route panel', () => {
  it('hides the route beside the editor and brings it back, remembering the choice', () => {
    openArticleComposer();
    const view = render(<ArticleStudio />);
    expect(screen.getByRole('complementary', { name: 'Memory room route' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Hide the memory route' }));
    expect(screen.queryByRole('complementary', { name: 'Memory room route' })).toBeNull();
    expect(window.localStorage.getItem('article-studio:composer-route')).toBe('0');
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: /^Show route \(\d+\)$/ }),
    );

    view.unmount();
    render(<ArticleStudio />);
    expect(screen.queryByRole('complementary', { name: 'Memory room route' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Show route \(\d+\)$/ }));
    expect(screen.getByRole('complementary', { name: 'Memory room route' })).toBeTruthy();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Hide the memory route' }),
    );
  });
});
