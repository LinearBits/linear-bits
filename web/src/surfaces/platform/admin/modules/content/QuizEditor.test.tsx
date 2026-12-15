/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteQuestion, updateQuestion } from '@linearbits/shared/api/contentApi';
import { type ApiContentQuestion } from '@linearbits/shared/api/types';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { QuizEditor } from './QuizEditor';

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  archiveQuestion: vi.fn(),
  createQuestion: vi.fn(),
  deleteQuestion: vi.fn(),
  unarchiveQuestion: vi.fn(),
  updateQuestion: vi.fn(),
}));

const question: ApiContentQuestion = {
  id: 'problem-a::q1',
  prompt: 'When does the window shrink?',
  explain: 'After it becomes invalid.',
  difficulty: 'Medium',
  sortOrder: 0,
  choices: [
    { id: 'problem-a::q1#0', label: 'On invalidation', isCorrect: true, sortOrder: 0 },
    { id: 'problem-a::q1#1', label: 'Never', isCorrect: false, sortOrder: 1 },
  ],
};

function renderEditor(props: Partial<Parameters<typeof QuizEditor>[0]> = {}) {
  const onChanged = vi.fn(async () => {});
  render(
    <ToastProvider>
      <QuizEditor
        problemId="problem-a"
        questions={[question]}
        canDelete
        onChanged={onChanged}
        {...props}
      />
    </ToastProvider>,
  );
  return { onChanged };
}

describe('QuizEditor', () => {
  beforeEach(() => {
    vi.mocked(updateQuestion).mockResolvedValue({ ok: true, data: question });
    vi.mocked(deleteQuestion).mockResolvedValue({ ok: true, data: { ok: true } });
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('hides the permanent delete from operators without content:delete', () => {
    renderEditor({ canDelete: false });

    expect(screen.queryByLabelText('Delete question')).toBeNull();
    expect(screen.getByLabelText('Archive question')).toBeTruthy();
  });

  it('confirms a permanent delete in a dialog and keeps the server error on screen', async () => {
    vi.mocked(deleteQuestion).mockResolvedValue({ ok: false, error: 'Question is referenced' });
    renderEditor();

    fireEvent.click(screen.getByLabelText('Delete question'));
    expect(deleteQuestion).not.toHaveBeenCalled();

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete question' }));

    await waitFor(() => expect(deleteQuestion).toHaveBeenCalledWith('problem-a::q1'));
    expect(await screen.findByText('Question is referenced')).toBeTruthy();
  });

  it('releases the row controls when the refetch after a delete throws', async () => {
    const onChanged = vi.fn(async () => {
      throw new Error('Refetch failed');
    });
    renderEditor({ onChanged });

    fireEvent.click(screen.getByLabelText('Delete question'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete question' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    await waitFor(() =>
      expect((screen.getByLabelText('Archive question') as HTMLButtonElement).disabled).toBe(false),
    );
  });

  it('confirms a saved question is written', async () => {
    const { onChanged } = renderEditor();
    fireEvent.click(screen.getByRole('button', { name: /When does the window shrink/ }));

    fireEvent.change(screen.getByLabelText('Explain'), { target: { value: 'Rewritten' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save question' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(await screen.findByText('Question saved')).toBeTruthy();
  });

  it('refuses to save blank or repeated choice labels', () => {
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: /When does the window shrink/ }));

    fireEvent.change(screen.getByLabelText('Choice 2'), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save question' }));
    expect(
      screen.getByText('Every choice needs a label, and a question needs at least two'),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Choice 2'), { target: { value: 'on invalidation' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save question' }));
    expect(screen.getByText('Choice labels must be distinct')).toBeTruthy();
    expect(updateQuestion).not.toHaveBeenCalled();
  });

  it('keeps text typed while the save was in flight instead of closing the form', async () => {
    let finish: (value: { ok: true; data: ApiContentQuestion }) => void = () => {};
    vi.mocked(updateQuestion).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { onChanged } = renderEditor();
    fireEvent.click(screen.getByRole('button', { name: /When does the window shrink/ }));

    fireEvent.change(screen.getByLabelText('Explain'), { target: { value: 'Rewritten' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save question' }));
    fireEvent.change(screen.getByLabelText('Explain'), { target: { value: 'Rewritten twice' } });
    finish({ ok: true, data: question });

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect((screen.getByLabelText('Explain') as HTMLTextAreaElement).value).toBe('Rewritten twice');
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
  });

  it('offers Save only once the question form actually differs', () => {
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: /When does the window shrink/ }));

    const save = screen.getByRole('button', { name: 'Save question' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(screen.queryByText('Unsaved changes')).toBeNull();

    fireEvent.change(screen.getByLabelText('Explain'), { target: { value: 'Rewritten' } });

    expect(save.disabled).toBe(false);
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
  });

  it('guards a half-written question against being replaced', async () => {
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Question' }));
    fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: 'Half written' } });

    fireEvent.click(screen.getByRole('button', { name: /When does the window shrink/ }));

    // The console's own dialog, not `window.confirm` — which a browser can be
    // told to suppress, after which it answers "no" with nothing on screen.
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Discard unsaved question changes?')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.getByDisplayValue('Half written')).toBeTruthy();
  });

  it('loads the other question once the discard is confirmed', async () => {
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Question' }));
    fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: 'Half written' } });

    fireEvent.click(screen.getByRole('button', { name: /When does the window shrink/ }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Discard changes' }),
    );

    await waitFor(() =>
      expect(screen.getByDisplayValue('When does the window shrink?')).toBeTruthy(),
    );
  });

  it('reports its dirty form to the content model that owns the discard guard', () => {
    const probes: Array<() => boolean> = [];
    const registerDirty = vi.fn((probe: () => boolean) => {
      probes.push(probe);
      return () => undefined;
    });
    renderEditor({ registerDirty });
    expect(probes).toHaveLength(1);
    expect(probes[0]!()).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Question' }));
    fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: 'Half written' } });

    // Selecting another catalog row unmounts this panel; the model's guard only
    // inspects its own drafts, so the probe is the only thing that can save it.
    expect(probes[0]!()).toBe(true);
  });

  it('explains why the last two choices cannot be deleted', () => {
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: /When does the window shrink/ }));

    const remove = screen.getByLabelText('Delete choice 1');
    expect(remove.getAttribute('title')).toBe('A question needs at least 2 choices');
    expect((remove as HTMLButtonElement).disabled).toBe(true);
  });
});
