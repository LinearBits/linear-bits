/**
 * @vitest-environment happy-dom
 *
 * The operator half of the feedback widget: "Report a task".
 *
 * Lives beside the reporter suite (and not in packages/shared) for the same
 * reason that one does — the shared package's own tests run under node with no
 * DOM. The privilege story is deliberately NOT asserted here: whether these
 * fields are honoured is a server decision, covered in
 * internal/feedback/operator_capture_test.go. What this file owns is that the
 * form asks the right questions and sends the answers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { FeedbackLauncher } from '@linearbits/shared';

vi.mock('@linearbits/shared/feedback/screenshot', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/shared/feedback/screenshot')>();
  return { ...actual, screenshotCaptureSupported: () => false };
});

function mockFetchOk() {
  const fetchMock = vi.fn<typeof fetch>(
    async () =>
      new Response(
        JSON.stringify({
          ok: true,
          id: 'fb-9',
          reference: 'FB-TASK01',
          status: 'triaged',
          createdAt: '2026-08-27T09:00:00Z',
          isInternal: true,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function submittedBody(fetchMock: ReturnType<typeof mockFetchOk>) {
  const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
  return JSON.parse(String(init?.body ?? '{}'));
}

function renderOperator(props: Partial<Parameters<typeof FeedbackLauncher>[0]> = {}) {
  return render(
    <FeedbackLauncher
      app="pad"
      route="workspace"
      operator
      accountEmail="ops@linearbits.com"
      accountName="Ops"
      {...props}
    />,
  );
}

async function openDialog() {
  fireEvent.click(screen.getByRole('button', { name: 'Report a task' }));
  await screen.findByRole('dialog', { name: 'Report a task' });
}

function fileTask() {
  fireEvent.click(screen.getByRole('button', { name: 'File task' }));
}

function typeTitle(text: string) {
  fireEvent.change(screen.getByLabelText('Task title'), { target: { value: text } });
}

beforeEach(() => {
  window.localStorage.clear();
  document.title = 'Two Sum — LinearBits';
});

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  await new Promise((resolve) => setTimeout(resolve, 300));
  window.localStorage.clear();
});

describe('OperatorReportDialog', () => {
  // The dialog is lazy, so the first open in this file waits for its chunk; later opens are synchronous.
  it('is what the operator trigger opens, instead of the reporter form', async () => {
    renderOperator();
    await openDialog();
    expect(await screen.findByRole('dialog', { name: 'Report a task' })).toBeTruthy();
    // The reporter form's opening question does not belong on a triage form.
    expect(screen.queryByText('What kind of feedback?')).toBeNull();
  });

  it('files with the triage state already set', async () => {
    const fetchMock = mockFetchOk();
    renderOperator();
    await openDialog();
    typeTitle('Access grid drops the last grant');
    fireEvent.click(screen.getByRole('button', { name: 'Urgent' }));
    fireEvent.click(screen.getByRole('button', { name: 'In progress' }));
    fileTask();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(submittedBody(fetchMock)).toMatchObject({
      kind: 'bug',
      subject: 'Access grid drops the last grant',
      priority: 'urgent',
      status: 'in_progress',
      // Both default on: a task filed and abandoned is still yours, and it
      // belongs in the team queue rather than the customer inbox.
      assignToMe: true,
      internal: true,
      app: 'pad',
    });
  });

  it('refuses a task with neither a title nor a description', async () => {
    const fetchMock = mockFetchOk();
    renderOperator();
    await openDialog();
    fileTask();

    expect(screen.getByText(/a task with neither is a row nobody can pick up/i)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepts a description with no title — the server writes one', async () => {
    const fetchMock = mockFetchOk();
    renderOperator();
    await openDialog();
    fireEvent.change(screen.getByLabelText('Details'), {
      target: { value: 'The access grid silently discards the final untick.' },
    });
    fileTask();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(submittedBody(fetchMock).subject).toBe('');
  });

  it('carries the internal note and clears it on the next task', async () => {
    const fetchMock = mockFetchOk();
    renderOperator();
    await openDialog();
    typeTitle('Chase the flaky billing test');
    fireEvent.change(screen.getByLabelText('Internal note'), {
      target: { value: 'Fails only under parallel load.' },
    });
    fileTask();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(submittedBody(fetchMock).adminNote).toBe('Fails only under parallel load.');

    fireEvent.click(await screen.findByRole('button', { name: 'File another' }));
    expect((screen.getByLabelText('Internal note') as HTMLTextAreaElement).value).toBe('');
    expect((screen.getByLabelText('Task title') as HTMLInputElement).value).toBe('');
  });

  it('keeps the triage habits for the next task while clearing the words', async () => {
    mockFetchOk();
    renderOperator();
    await openDialog();
    typeTitle('First task');
    fireEvent.click(screen.getByRole('button', { name: 'Urgent' }));
    fileTask();

    fireEvent.click(await screen.findByRole('button', { name: 'File another' }));
    // Re-picking priority and status on every task is the friction that stops
    // people filing at all.
    expect(screen.getByRole('button', { name: 'Urgent' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('says which queue the task is about to land in, and follows the toggle', async () => {
    renderOperator();
    await openDialog();
    expect(screen.getByText('Team queue')).toBeTruthy();

    fireEvent.click(screen.getByLabelText(/File in the team queue/));
    expect(screen.getByText('Customer feedback')).toBeTruthy();
  });

  it('drops severity when the type is not a bug', async () => {
    const fetchMock = mockFetchOk();
    renderOperator();
    await openDialog();
    fireEvent.click(screen.getByText('Blocking'));
    fireEvent.click(screen.getByRole('radio', { name: 'Chore' }));
    expect(screen.queryByText('Blocking')).toBeNull();

    typeTitle('Bump the pinned toolchain');
    fileTask();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(submittedBody(fetchMock)).toMatchObject({ kind: 'other', severity: '' });
  });

  it('scaffolds a reproduction for a bug, and only for a bug', async () => {
    renderOperator();
    await openDialog();
    fireEvent.click(screen.getByRole('radio', { name: 'Bug' }));
    fireEvent.click(screen.getByRole('button', { name: 'Insert repro template' }));
    const details = screen.getByLabelText('Details') as HTMLTextAreaElement;
    expect(details.value).toContain('Steps');
    expect(details.value).toContain('Expected');
    expect(details.value).toContain('Actual');

    fireEvent.click(screen.getByRole('radio', { name: 'Idea' }));
    expect(screen.queryByRole('button', { name: 'Insert repro template' })).toBeNull();
  });

  it('files against another surface than the one it was opened from', async () => {
    const fetchMock = mockFetchOk();
    renderOperator();
    await openDialog();
    typeTitle('Saved search alerts fire twice');
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Area' })).getByRole('button', { name: 'jobs' }),
    );
    fileTask();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(submittedBody(fetchMock).app).toBe('jobs');
  });

  it('hands back a reference and a way into the inbox', async () => {
    mockFetchOk();
    renderOperator({ inboxUrl: (id: string) => `/admin/feedback?open=${id}` });
    await openDialog();
    typeTitle('Console: pulse spins forever when stats 403');
    fileTask();

    expect(await screen.findByText('FB-TASK01')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Open in inbox/ }).getAttribute('href')).toBe(
      '/admin/feedback?open=fb-9',
    );
  });

  it('tells the host what it filed, so an inbox can select it', async () => {
    mockFetchOk();
    const onFiled = vi.fn();
    render(<FeedbackLauncher app="admin" route="feedback" operator onFiled={onFiled} />);
    await openDialog();
    typeTitle('Triage the weekend backlog');
    fileTask();

    await waitFor(() =>
      expect(onFiled).toHaveBeenCalledWith({ id: 'fb-9', reference: 'FB-TASK01' }),
    );
  });

  it('surfaces a server rejection instead of pretending the task filed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: 'status must be one of new, triaged' }), {
            status: 400,
          }),
      ),
    );
    renderOperator();
    await openDialog();
    typeTitle('Something the server will refuse');
    fileTask();

    expect((await screen.findByRole('alert')).textContent).toMatch(/status must be one of/);
    expect(screen.queryByText('Task filed')).toBeNull();
  });
});
