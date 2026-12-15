/**
 * @vitest-environment happy-dom
 *
 * Browser-level coverage for the shared feedback widget. It lives here rather
 * than in packages/shared because the shared package's own suite runs under a
 * node environment with no DOM.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FeedbackLauncher, onFeedbackSubmitted, openFeedbackDialog } from '@linearbits/shared';
import { ScreenshotError } from '@linearbits/shared/feedback/screenshot';

/**
 * The capture module talks to getDisplayMedia and a canvas; neither exists in
 * happy-dom. Mocking the module rather than the browser APIs keeps these tests
 * about what the dialog does with a capture — the capture itself has its own
 * unit suite in packages/shared.
 */
const captureMock = vi.hoisted(() => vi.fn());
const supportedMock = vi.hoisted(() => vi.fn(() => false));
const revokeMock = vi.hoisted(() => vi.fn());
vi.mock('@linearbits/shared/feedback/screenshot', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/shared/feedback/screenshot')>();
  return {
    ...actual,
    screenshotCaptureSupported: supportedMock,
    captureViewportScreenshot: captureMock,
    revokeScreenshot: revokeMock,
  };
});

const SHOT = {
  data: 'UklGRg==',
  mime: 'image/webp' as const,
  width: 1600,
  height: 900,
  bytes: 51200,
  previewUrl: 'blob:shot',
};

function mockFetchOk() {
  const fetchMock = vi.fn<typeof fetch>(
    async () =>
      new Response(
        JSON.stringify({
          ok: true,
          id: 'fb-1',
          reference: 'FB-7K2QMX',
          status: 'new',
          createdAt: '2026-07-28T09:00:00Z',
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

async function openDialog() {
  fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
  await screen.findByRole('dialog', { name: 'Send feedback' });
}

/** The dialog title and the submit button share their words; target the button. */
function clickSend() {
  fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
}

function typeMessage(text: string) {
  fireEvent.change(screen.getByLabelText(/Details/), { target: { value: text } });
}

beforeEach(() => {
  window.localStorage.clear();
  document.title = 'Two Sum — LinearBits';
  supportedMock.mockReturnValue(false);
  captureMock.mockReset();
  revokeMock.mockReset();
});

function withCaptureSupport() {
  supportedMock.mockReturnValue(true);
}

function screenshotToggle() {
  return screen.getByLabelText(/Attach a screenshot of this page/);
}

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  // Draft persistence debounces localStorage writes; let the prior test flush
  // before the next beforeEach clears storage, or kind/severity leak across cases.
  await new Promise((resolve) => setTimeout(resolve, 300));
  window.localStorage.clear();
});

describe('FeedbackLauncher', () => {
  // The dialog is lazy, so the first open in this file waits for its chunk; later opens are synchronous.
  it('opens the dialog from the floating trigger', async () => {
    render(<FeedbackLauncher app="pad" route="workspace" />);
    expect(screen.queryByTestId('feedback-dialog')).toBeNull();
    await openDialog();
    expect(await screen.findByRole('dialog', { name: 'Send feedback' })).toBeTruthy();
  });

  it('defaults to bottom-right and honors a middle-right side placement', () => {
    const { unmount } = render(<FeedbackLauncher app="pad" route="workspace" />);
    const defaultTrigger = screen.getByRole('button', { name: 'Feedback' });
    expect(defaultTrigger.getAttribute('data-placement')).toBe('bottom-right');
    expect(defaultTrigger.querySelector('.lb-fb-launcher__label')?.textContent).toBe('Feedback');
    unmount();

    render(<FeedbackLauncher app="pad" route="workspace" placement="middle-right" />);
    const trigger = screen.getByRole('button', { name: 'Feedback' });
    expect(trigger.getAttribute('data-placement')).toBe('middle-right');
    expect(trigger.querySelector('.lb-fb-launcher__label')?.textContent).toBe('Feedback');
  });

  it('hides the trigger but stays reachable through the open channel', () => {
    render(<FeedbackLauncher app="pad" route="workspace" triggerHidden />);
    expect(screen.queryByRole('button', { name: 'Feedback' })).toBeNull();
    act(() => openFeedbackDialog({ kind: 'bug', message: 'Prefilled from an error boundary' }));
    expect(screen.getByDisplayValue('Prefilled from an error boundary')).toBeTruthy();
  });

  it('sends the page the reporter was standing on', async () => {
    const fetchMock = mockFetchOk();
    render(<FeedbackLauncher app="pad" route="workspace" appVersion="build-42" />);
    await openDialog();
    typeMessage('The run button spins forever on this lesson.');
    clickSend();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = submittedBody(fetchMock);
    expect(body).toMatchObject({
      kind: 'bug',
      app: 'pad',
      route: 'workspace',
      pageTitle: 'Two Sum — LinearBits',
      appVersion: 'build-42',
      message: 'The run button spins forever on this lesson.',
    });
    expect(body.context.viewport).toBeTruthy();
  });

  it('omits diagnostics when the reporter declines to attach them', async () => {
    const fetchMock = mockFetchOk();
    render(<FeedbackLauncher app="pad" route="workspace" />);
    await openDialog();
    typeMessage('Something is off with the layout here.');

    fireEvent.click(screen.getByText(/Attaching \d+ page details/));
    fireEvent.click(screen.getByLabelText(/Attach these details/));
    clickSend();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(submittedBody(fetchMock).context).toBeUndefined();
  });

  it('carries the selected kind and severity', async () => {
    const fetchMock = mockFetchOk();
    render(<FeedbackLauncher app="jobs" route="applications" />);
    await openDialog();
    fireEvent.click(screen.getByRole('radio', { name: 'Idea' }));
    typeMessage('Let me pin a saved search to the top.');
    clickSend();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(submittedBody(fetchMock)).toMatchObject({ kind: 'idea', severity: '', app: 'jobs' });
  });

  it('reopens focused on the kind the draft actually holds', async () => {
    const { unmount } = render(<FeedbackLauncher app="pad" route="workspace" />);
    await openDialog();
    fireEvent.click(screen.getByRole('radio', { name: 'Improvement' }));
    fireEvent.click(screen.getByLabelText('Close feedback'));
    unmount();

    render(<FeedbackLauncher app="pad" route="workspace" />);
    await openDialog();
    // Focusing the Bug chip instead would mean one ArrowRight silently rewrote
    // the report's kind to Idea rather than moving off Improvement.
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Improvement' }));
  });

  it('moves one place from the selected kind on an arrow key', async () => {
    render(<FeedbackLauncher app="pad" route="workspace" />);
    await openDialog();
    fireEvent.click(screen.getByRole('radio', { name: 'Improvement' }));
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Improvement' }), { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: 'Praise' }).getAttribute('aria-checked')).toBe('true');
  });

  it('drops severity when the kind is not a bug', async () => {
    render(<FeedbackLauncher app="pad" route="workspace" />);
    await openDialog();
    fireEvent.click(screen.getByText('Blocking'));
    fireEvent.click(screen.getByRole('radio', { name: 'Praise' }));
    expect(screen.queryByText('Blocking')).toBeNull();
  });

  it('sends with an empty message when page context is enough', async () => {
    const fetchMock = mockFetchOk();
    render(<FeedbackLauncher app="pad" route="workspace" />);
    await openDialog();
    clickSend();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(submittedBody(fetchMock)).toMatchObject({
      kind: 'bug',
      message: '',
      app: 'pad',
      route: 'workspace',
    });
  });

  it('asks for charge details before sending a refund request', async () => {
    const fetchMock = mockFetchOk();
    render(<FeedbackLauncher app="pad" route="help" triggerHidden />);
    act(() => openFeedbackDialog({ kind: 'refund' }));
    await screen.findByRole('dialog', { name: 'Send feedback' });

    const details = screen.getByLabelText(/Details/);
    expect(details.getAttribute('placeholder')).toMatch(/Which charge/);
    clickSend();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(details.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText(/Add a charge date, amount, or reason/)).toBeTruthy();

    typeMessage('Please refund the $79 charge from October 12.');
    clickSend();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(submittedBody(fetchMock)).toMatchObject({
      kind: 'refund',
      message: 'Please refund the $79 charge from October 12.',
    });
  });

  it('does not carry an unrelated feedback draft into a refund request', async () => {
    render(<FeedbackLauncher app="pad" route="help" />);
    await openDialog();
    typeMessage('A separate bug report I have not sent.');
    fireEvent.click(screen.getByLabelText('Close feedback'));

    act(() => openFeedbackDialog({ kind: 'refund' }));
    await screen.findByRole('dialog', { name: 'Send feedback' });
    expect((screen.getByLabelText(/Details/) as HTMLTextAreaElement).value).toBe('');
    expect(screen.getByLabelText(/Details/).getAttribute('placeholder')).toMatch(/Which charge/);
  });

  it('accepts a refund request identified in the subject', async () => {
    const fetchMock = mockFetchOk();
    render(<FeedbackLauncher app="pad" route="help" triggerHidden />);
    act(() => openFeedbackDialog({ kind: 'refund' }));
    await screen.findByRole('dialog', { name: 'Send feedback' });

    fireEvent.change(screen.getByLabelText(/Summary/), {
      target: { value: 'October 12 charge for $79' },
    });
    clickSend();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(submittedBody(fetchMock)).toMatchObject({
      kind: 'refund',
      subject: 'October 12 charge for $79',
      message: '',
    });
  });

  it('shows the reference the reporter can quote back', async () => {
    mockFetchOk();
    render(<FeedbackLauncher app="pad" route="workspace" />);
    await openDialog();
    typeMessage('The lesson panel renders blank after a refresh.');
    clickSend();

    expect(await screen.findByText('FB-7K2QMX')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Thank you' })).toBeTruthy();
  });

  it('surfaces a rate limit in language the reporter can act on', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () => new Response(JSON.stringify({ error: 'rate limit exceeded' }), { status: 429 }),
      ),
    );
    render(<FeedbackLauncher app="pad" route="workspace" />);
    await openDialog();
    typeMessage('Trying again after the last one failed.');
    clickSend();

    expect((await screen.findByRole('alert')).textContent).toMatch(/give it a minute/i);
  });

  it('announces a filed report so a list of requests can refetch, and only a filed one', async () => {
    const heard = vi.fn();
    const stop = onFeedbackSubmitted(heard);
    try {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(JSON.stringify({ error: 'server busy' }), { status: 503 })),
      );
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      typeMessage('The run button does nothing on the second try.');
      clickSend();
      await screen.findByRole('alert');
      expect(heard).not.toHaveBeenCalled();

      mockFetchOk();
      clickSend();
      expect(await screen.findByText('FB-7K2QMX')).toBeTruthy();
      expect(heard).toHaveBeenCalledTimes(1);
      expect(heard).toHaveBeenCalledWith({ reference: 'FB-7K2QMX' });
    } finally {
      stop();
    }
  });

  it('restores an unsent draft but never the reporter’s email', async () => {
    render(<FeedbackLauncher app="pad" route="workspace" />);
    await openDialog();
    typeMessage('Half-written thought about the studio.');
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: 'ada@example.com' } });
    fireEvent.click(screen.getByLabelText('Close feedback'));

    await openDialog();
    expect(screen.getByDisplayValue('Half-written thought about the studio.')).toBeTruthy();
    expect(screen.queryByDisplayValue('ada@example.com')).toBeNull();
  });

  it('hides the email ask for a signed-in reporter', async () => {
    render(<FeedbackLauncher app="pad" route="workspace" accountEmail="ada@example.com" />);
    await openDialog();
    expect(screen.queryByLabelText(/Email/)).toBeNull();
  });

  describe('signed-in identity', () => {
    it('names the account the report will be filed under', async () => {
      render(
        <FeedbackLauncher
          app="pad"
          route="workspace"
          accountEmail="ada@example.com"
          accountName="Ada Lovelace"
        />,
      );
      await openDialog();
      const identity = screen.getByText(/Sending as/);
      expect(identity.textContent).toContain('Ada Lovelace');
      expect(identity.textContent).toContain('ada@example.com');
    });

    it('falls back to the address when the account has no display name', async () => {
      render(<FeedbackLauncher app="pad" route="workspace" accountEmail="ada@example.com" />);
      await openDialog();
      expect(screen.getByText(/Sending as/).textContent).toContain('ada@example.com');
    });
  });

  describe('screenshot attachment', () => {
    it('is not offered when the browser cannot capture the page', async () => {
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      expect(screen.queryByLabelText(/Attach a screenshot/)).toBeNull();
      expect(captureMock).not.toHaveBeenCalled();
    });

    it('captures on opt-in, previews what was taken, and sends it along', async () => {
      withCaptureSupport();
      captureMock.mockResolvedValue(SHOT);
      const fetchMock = mockFetchOk();
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      typeMessage('The dock overlaps the run button here.');

      fireEvent.click(screenshotToggle());

      const thumb = await screen.findByAltText(/Screenshot of this page/);
      expect(thumb.getAttribute('src')).toBe('blob:shot');
      clickSend();

      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      expect(submittedBody(fetchMock).screenshot).toEqual({
        data: 'UklGRg==',
        mime: 'image/webp',
        width: 1600,
        height: 900,
      });
    });

    it('sends nothing extra when the reporter never opts in', async () => {
      withCaptureSupport();
      const fetchMock = mockFetchOk();
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      typeMessage('Just the words, thanks.');
      clickSend();

      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      expect(submittedBody(fetchMock).screenshot).toBeUndefined();
      expect(captureMock).not.toHaveBeenCalled();
    });

    it('refuses a whole-screen share and says how to fix it', async () => {
      withCaptureSupport();
      captureMock.mockRejectedValue(new ScreenshotError('wrong-surface'));
      const fetchMock = mockFetchOk();
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      fireEvent.click(screenshotToggle());

      expect(await screen.findByText(/We only attach this tab/)).toBeTruthy();
      expect(screen.queryByAltText(/Screenshot of this page/)).toBeNull();
      expect((screenshotToggle() as HTMLInputElement).checked).toBe(false);

      clickSend();
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      expect(submittedBody(fetchMock).screenshot).toBeUndefined();
    });

    it('releases a capture that lands after the widget is gone', async () => {
      withCaptureSupport();
      let land: (shot: typeof SHOT) => void = () => {};
      captureMock.mockImplementation(
        () =>
          new Promise((resolve) => {
            land = resolve;
          }),
      );
      const { unmount } = render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      fireEvent.click(screenshotToggle());
      // The dialog hides itself for a paint before it opens the picker.
      await waitFor(() => expect(captureMock).toHaveBeenCalled());

      // The reporter navigates away while the browser picker is still open.
      unmount();
      await act(async () => {
        land(SHOT);
        await new Promise((resolve) => setTimeout(resolve, 0));
      });

      // Nothing will ever render this frame, so its object URL must not outlive it.
      expect(revokeMock).toHaveBeenCalledWith(SHOT);
    });

    it('keeps the capture you already had when a retake is cancelled', async () => {
      withCaptureSupport();
      captureMock.mockResolvedValueOnce(SHOT);
      const fetchMock = mockFetchOk();
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      fireEvent.click(screenshotToggle());
      await screen.findByAltText(/Screenshot of this page/);

      // Second go: the reporter dismisses the browser picker.
      captureMock.mockRejectedValueOnce(new ScreenshotError('denied'));
      fireEvent.click(screen.getByRole('button', { name: /Retake/ }));
      expect(await screen.findByText(/No screenshot taken/)).toBeTruthy();

      // The good capture they already had must still be attached — a cancelled
      // retake is not a request to throw the first one away.
      expect(screen.getByAltText(/Screenshot of this page/)).toBeTruthy();
      expect((screenshotToggle() as HTMLInputElement).checked).toBe(true);

      clickSend();
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      expect(submittedBody(fetchMock).screenshot).toMatchObject({ data: 'UklGRg==' });
    });

    it('puts focus back on the checkbox after a capture, not on the body', async () => {
      withCaptureSupport();
      captureMock.mockResolvedValue(SHOT);
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      const box = screenshotToggle();
      box.focus();
      fireEvent.click(box);
      await screen.findByAltText(/Screenshot of this page/);

      // Otherwise the next Tab hits the focus trap's out-of-panel guard and
      // silently relocates the reporter to the Close button.
      expect(document.activeElement).toBe(screenshotToggle());
    });

    it('aborts a capture still in the picker when the dialog is closed', async () => {
      withCaptureSupport();
      let signal: AbortSignal | undefined;
      captureMock.mockImplementation((options?: { signal?: AbortSignal }) => {
        signal = options?.signal;
        return new Promise(() => {});
      });
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      fireEvent.click(screenshotToggle());
      await waitFor(() => expect(captureMock).toHaveBeenCalled());
      expect(signal?.aborted).toBe(false);

      fireEvent.keyDown(document, { key: 'Escape' });
      // Closing is not unmounting here — the launcher keeps the dialog mounted —
      // so without an explicit abort the grab runs on with the sharing indicator lit.
      expect(signal?.aborted).toBe(true);
    });

    it('does not carry a capture error onto the next report', async () => {
      withCaptureSupport();
      captureMock.mockRejectedValue(new ScreenshotError('denied'));
      mockFetchOk();
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      typeMessage('First report.');
      fireEvent.click(screenshotToggle());
      expect(await screen.findByText(/No screenshot taken/)).toBeTruthy();

      clickSend();
      fireEvent.click(await screen.findByRole('button', { name: 'Send another' }));

      expect(screen.queryByText(/No screenshot taken/)).toBeNull();
    });

    it('drops the capture when the reporter unticks the box', async () => {
      withCaptureSupport();
      captureMock.mockResolvedValue(SHOT);
      const fetchMock = mockFetchOk();
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      fireEvent.click(screenshotToggle());
      await screen.findByAltText(/Screenshot of this page/);

      fireEvent.click(screenshotToggle());
      expect(screen.queryByAltText(/Screenshot of this page/)).toBeNull();

      clickSend();
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      expect(submittedBody(fetchMock).screenshot).toBeUndefined();
    });
  });

  it('closes on Escape', async () => {
    render(<FeedbackLauncher app="pad" route="workspace" />);
    await openDialog();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('feedback-dialog')).toBeNull();
  });

  describe('report history', () => {
    // Typed as fetch so a test can read back the URL a reply was posted to,
    // not only that some request happened.
    function mockHistory(rows: unknown[]) {
      const fetchMock = vi.fn<typeof fetch>(
        async () =>
          new Response(JSON.stringify({ rows }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
      );
      vi.stubGlobal('fetch', fetchMock);
      return fetchMock;
    }

    function historyRow(overrides: Record<string, unknown>) {
      return {
        id: 'fb-1',
        reference: 'FB-7K2QMX',
        kind: 'bug',
        subject: 'Run button spins forever',
        message: 'It never finished.',
        status: 'new',
        app: 'pad',
        createdAt: '2026-07-28T09:00:00Z',
        updatedAt: '2026-07-28T09:00:00Z',
        ...overrides,
      };
    }

    /** Opens the dialog signed in and switches to the history view. */
    async function openHistory() {
      render(<FeedbackLauncher app="pad" route="workspace" accountEmail="ada@example.com" />);
      await openDialog();
      fireEvent.click(screen.getByRole('button', { name: /Your reports/ }));
      await screen.findByRole('button', { name: 'All' });
    }

    it('is offered only to a signed-in reporter', async () => {
      const { unmount } = render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      expect(screen.queryByRole('button', { name: /Your reports/ })).toBeNull();
      unmount();

      render(<FeedbackLauncher app="pad" route="workspace" accountEmail="ada@example.com" />);
      await openDialog();
      expect(screen.getByRole('button', { name: /Your reports/ })).toBeTruthy();
    });

    // The admin workbench labels this field "visible to the reporter" — this is
    // the surface that makes that true.
    it('shows the status and the resolution an operator wrote back', async () => {
      mockHistory([
        {
          id: 'fb-1',
          reference: 'FB-7K2QMX',
          kind: 'bug',
          subject: 'Run button spins forever',
          message: 'It never finished.',
          status: 'resolved',
          app: 'pad',
          resolution: 'Fixed in this week’s release — the runner now times out cleanly.',
          createdAt: '2026-07-28T09:00:00Z',
          updatedAt: '2026-07-28T09:00:00Z',
        },
      ]);
      render(<FeedbackLauncher app="pad" route="workspace" accountEmail="ada@example.com" />);
      await openDialog();
      fireEvent.click(screen.getByRole('button', { name: /Your reports/ }));

      expect(await screen.findByText('FB-7K2QMX')).toBeTruthy();
      expect(screen.getByText('Resolved')).toBeTruthy();
      expect(screen.getByText(/the runner now times out cleanly/)).toBeTruthy();
    });

    it('does not pretend the inbox is empty when the list request fails', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(
          async () =>
            new Response(JSON.stringify({ error: 'feedback store unavailable' }), { status: 500 }),
        ),
      );
      render(<FeedbackLauncher app="pad" route="workspace" accountEmail="ada@example.com" />);
      await openDialog();
      fireEvent.click(screen.getByRole('button', { name: /Your reports/ }));

      expect(await screen.findByRole('alert')).toBeTruthy();
      expect(screen.queryByText('feedback store unavailable')).toBeNull();
      expect(screen.getByText(/went wrong on our side/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
      expect(screen.queryByText(/have not sent us anything yet/)).toBeNull();
    });

    it('explains an empty history instead of showing a blank panel', async () => {
      mockHistory([]);
      render(<FeedbackLauncher app="pad" route="workspace" accountEmail="ada@example.com" />);
      await openDialog();
      fireEvent.click(screen.getByRole('button', { name: /Your reports/ }));

      expect(await screen.findByText(/have not sent us anything yet/)).toBeTruthy();
    });

    it('returns to the compose form with the draft intact', async () => {
      mockHistory([]);
      render(<FeedbackLauncher app="pad" route="workspace" accountEmail="ada@example.com" />);
      await openDialog();
      typeMessage('Half-written thought about the studio.');
      fireEvent.click(screen.getByRole('button', { name: /Your reports/ }));
      fireEvent.click(await screen.findByText('Back to feedback'));

      expect(screen.getByDisplayValue('Half-written thought about the studio.')).toBeTruthy();
    });

    it('narrows to the open half without losing the closed one', async () => {
      mockHistory([
        historyRow({ id: 'fb-1', reference: 'FB-OPEN01', status: 'new', subject: 'Still broken' }),
        historyRow({
          id: 'fb-2',
          reference: 'FB-DONE01',
          status: 'resolved',
          subject: 'Fixed last week',
        }),
      ]);
      await openHistory();

      // Everything by default: someone coming back to their history has usually
      // come back to see what we did, and that answer lives on a closed report.
      expect(screen.getByText('Still broken')).toBeTruthy();
      expect(screen.getByText('Fixed last week')).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Open' }));
      expect(screen.getByText('Still broken')).toBeTruthy();
      expect(screen.queryByText('Fixed last week')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Closed' }));
      expect(screen.queryByText('Still broken')).toBeNull();
      expect(screen.getByText('Fixed last week')).toBeTruthy();
    });

    it('says so when a narrowed half is empty, rather than reading as no reports at all', async () => {
      mockHistory([historyRow({ status: 'resolved' })]);
      await openHistory();
      fireEvent.click(screen.getByRole('button', { name: 'Open' }));

      expect(screen.getByText(/every report you sent has been closed out/i)).toBeTruthy();
      expect(screen.queryByText(/have not sent us anything yet/)).toBeNull();
    });

    it('shows the operator’s reply and lets the reporter answer it', async () => {
      const fetchMock = mockHistory([
        historyRow({
          replyCount: 1,
          lastReplyRole: 'operator',
          replies: [
            {
              id: 'r-1',
              feedbackId: 'fb-1',
              authorRole: 'operator',
              authorName: 'Robin',
              body: 'Which browser were you on?',
              createdAt: '2026-07-28T10:00:00Z',
            },
          ],
        }),
      ]);
      await openHistory();

      expect(screen.getByText('Replied')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Conversation \(1\)/ }));
      expect(screen.getByText('Which browser were you on?')).toBeTruthy();

      // Posting a reply is the half that never existed: an operator could answer
      // a ticket and the reporter had no way back except a second report.
      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'r-2',
            feedbackId: 'fb-1',
            authorRole: 'reporter',
            body: 'Firefox 141 on Linux.',
            createdAt: '2026-07-28T10:05:00Z',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      fireEvent.change(screen.getByLabelText('Reply to FB-7K2QMX'), {
        target: { value: 'Firefox 141 on Linux.' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Send' }));

      expect(await screen.findByText('Firefox 141 on Linux.')).toBeTruthy();
      const replyCall = fetchMock.mock.calls.at(-1);
      expect(String(replyCall?.[0])).toContain('/api/feedback/fb-1/reply');
    });

    it('keeps the reply in the box when the post fails', async () => {
      const fetchMock = mockHistory([historyRow({})]);
      await openHistory();
      fireEvent.click(screen.getByRole('button', { name: 'Add a note' }));

      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'thread is closed' }), { status: 409 }),
      );
      fireEvent.change(screen.getByLabelText('Reply to FB-7K2QMX'), {
        target: { value: 'Anything else I can send?' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Send' }));

      expect(await screen.findByRole('alert')).toBeTruthy();
      expect(screen.getByDisplayValue('Anything else I can send?')).toBeTruthy();
    });

    it('reopens a closed ticket in the list when the reporter follows up', async () => {
      const fetchMock = mockHistory([
        historyRow({ status: 'resolved', resolution: 'Shipped in this week’s release.' }),
      ]);
      await openHistory();
      fireEvent.click(screen.getByRole('button', { name: 'Closed' }));
      fireEvent.click(screen.getByRole('button', { name: 'Add a note' }));

      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'r-9',
            feedbackId: 'fb-1',
            authorRole: 'reporter',
            body: 'It is back.',
            createdAt: '2026-07-29T09:00:00Z',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      fireEvent.change(screen.getByLabelText('Reply to FB-7K2QMX'), {
        target: { value: 'It is back.' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Send' }));
      await screen.findByText('It is back.');

      // The server moves a replied-to closed ticket back to in_progress. Left
      // unmirrored, the reporter would read "Resolved" on a ticket they just
      // reopened — and it would sit in a Closed list it no longer belongs to.
      expect(screen.queryByText('Resolved')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Open' }));
      expect(screen.getByText('In progress')).toBeTruthy();
    });

    it('links a reporter to the capture they attached', async () => {
      mockHistory([historyRow({ hasScreenshot: true })]);
      await openHistory();

      expect(screen.getByRole('link', { name: /Your screenshot/ }).getAttribute('href')).toContain(
        '/api/feedback/fb-1/screenshot',
      );
    });
  });

  describe('satisfaction rating', () => {
    it('is asked on praise and nowhere else', async () => {
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      expect(screen.queryByRole('button', { name: '5 out of 5' })).toBeNull();

      fireEvent.click(screen.getByRole('radio', { name: 'Praise' }));
      expect(screen.getByRole('button', { name: '5 out of 5' })).toBeTruthy();
    });

    it('sends the score, and sends nothing when nobody picked one', async () => {
      const fetchMock = mockFetchOk();
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      fireEvent.click(screen.getByRole('radio', { name: 'Praise' }));
      clickSend();
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      // A zero would store "rated one star" for everyone who ignored it.
      expect(submittedBody(fetchMock).rating).toBeUndefined();

      cleanup();
      const second = mockFetchOk();
      render(<FeedbackLauncher app="pad" route="workspace" />);
      await openDialog();
      fireEvent.click(screen.getByRole('radio', { name: 'Praise' }));
      fireEvent.click(screen.getByRole('button', { name: '4 out of 5' }));
      clickSend();
      await waitFor(() => expect(second).toHaveBeenCalled());
      expect(submittedBody(second).rating).toBe(4);
    });
  });
});

describe('targeted feedback', () => {
  const LESSON = { type: 'lesson', id: 'arrays-101', label: 'Arrays 101' };

  it('shows what the report is about and sends it as the target', async () => {
    const fetchMock = mockFetchOk();
    render(<FeedbackLauncher app="pad" route="workspace" triggerHidden />);
    act(() => openFeedbackDialog({ kind: 'improvement', target: LESSON }));
    expect(await screen.findByText('Arrays 101')).toBeTruthy();
    expect(screen.getByText('About')).toBeTruthy();
    clickSend();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(submittedBody(fetchMock).target).toEqual(LESSON);
  });

  it('lets the reporter say it is not about that after all', async () => {
    const fetchMock = mockFetchOk();
    render(<FeedbackLauncher app="pad" route="workspace" triggerHidden />);
    act(() => openFeedbackDialog({ target: LESSON }));
    fireEvent.click(await screen.findByRole('button', { name: /Not about Arrays 101/ }));
    expect(screen.queryByText('Arrays 101')).toBeNull();
    clickSend();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(submittedBody(fetchMock).target).toBeUndefined();
  });

  it('drops a malformed target rather than showing a chip the server will ignore', async () => {
    render(<FeedbackLauncher app="pad" route="workspace" triggerHidden />);
    act(() => openFeedbackDialog({ target: { type: 'Not A Slug', id: 'x', label: 'Ghost' } }));
    expect(await screen.findByRole('dialog', { name: 'Send feedback' })).toBeTruthy();
    expect(screen.queryByText('Ghost')).toBeNull();
  });

  it('does not restore words written about one thing under another', async () => {
    render(<FeedbackLauncher app="pad" route="workspace" triggerHidden />);
    act(() => openFeedbackDialog({ target: LESSON }));
    await screen.findByText('Arrays 101');
    typeMessage('The second example contradicts the first.');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    act(() =>
      openFeedbackDialog({ target: { type: 'lesson', id: 'graphs-101', label: 'Graphs 101' } }),
    );
    await screen.findByText('Graphs 101');
    expect(screen.queryByDisplayValue('The second example contradicts the first.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // Untargeted feedback does not inherit it either…
    act(() => openFeedbackDialog());
    expect(screen.queryByDisplayValue('The second example contradicts the first.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // …but coming back to the same lesson does.
    act(() => openFeedbackDialog({ target: LESSON }));
    await screen.findByText('Arrays 101');
    expect(screen.getByDisplayValue('The second example contradicts the first.')).toBeTruthy();
  });
});
