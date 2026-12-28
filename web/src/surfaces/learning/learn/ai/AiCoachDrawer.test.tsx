// @vitest-environment happy-dom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiCoachDrawer } from './AiCoachDrawer';
import { resetTemplateLibrariesForTests } from '@/lib/templates';
import { closeAiCoachDrawer, openAiCoachDrawer } from '@/store/study/aiCoachDrawerStore';

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ userId: 'user-1', isAnonymous: false }),
}));

vi.mock('@/lib/navigation/useAppLocation', () => ({
  useAppPathname: () => '/jobs',
}));

vi.mock('@/lib/navigation/appRoute', () => ({
  navigateToAppUrl: vi.fn(),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceChrome: () => ({ setSettingsOpen: vi.fn(), setSettingsTab: vi.fn() }),
}));

const mockGetStatus = vi.fn();
const mockListThreads = vi.fn();
const mockCreateThread = vi.fn();
const mockGetThread = vi.fn();
const mockStreamMessage = vi.fn();
const mockConfirmTool = vi.fn();
const mockDeleteThread = vi.fn();

vi.mock('@/platform/api/aiCoachChatApi', () => ({
  getAiCoachStatus: (...args: unknown[]) => mockGetStatus(...args),
  listAiCoachThreads: (...args: unknown[]) => mockListThreads(...args),
  createAiCoachThread: (...args: unknown[]) => mockCreateThread(...args),
  getAiCoachThread: (...args: unknown[]) => mockGetThread(...args),
  deleteAiCoachThread: (...args: unknown[]) => mockDeleteThread(...args),
  streamAiCoachMessage: (...args: unknown[]) => mockStreamMessage(...args),
  confirmAiCoachTool: (...args: unknown[]) => mockConfirmTool(...args),
}));

describe('AiCoachDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    closeAiCoachDrawer();
    mockGetStatus.mockResolvedValue({
      enabled: true,
      signedIn: true,
      provider: {
        configured: true,
        provider: 'anthropic',
        model: 'claude-sonnet-4-6',
        source: 'feature_route',
        byok: true,
      },
      mcpAvailable: true,
      toolCount: 62,
      resourceCount: 8,
      promptCount: 6,
      externalServers: [
        { id: 'ext-1', name: 'GitHub', toolCount: 5, resourceCount: 0, promptCount: 0 },
      ],
      prompts: [
        {
          source: 'linearbits',
          serverName: 'LinearBits',
          name: 'plan_job_search',
          title: 'Plan today’s job search',
          description: 'Prioritize follow-ups.',
        },
      ],
    });
    mockListThreads.mockResolvedValue([]);
    mockCreateThread.mockResolvedValue({
      id: 'thread-1',
      title: 'New conversation',
      contextKind: 'jobs',
      createdAt: '2026-12-26T12:00:00Z',
      updatedAt: '2026-12-26T12:00:00Z',
    });
  });

  it('blocks sends while AI Coach is disabled and restores the draft when access returns', async () => {
    const status = await mockGetStatus();
    mockGetStatus.mockResolvedValueOnce({ ...status, enabled: false });
    openAiCoachDrawer({ prompt: 'Explain this problem', freshThread: true });
    render(<AiCoachDrawer />);
    await screen.findByText('AI Coach is currently unavailable.');
    const send = screen.getByRole('button', { name: 'Send message' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Choose the next lesson' })).toBeNull();
    fireEvent.click(send);
    expect(mockCreateThread).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(send.disabled).toBe(false));
    expect(screen.getByRole('textbox', { name: 'Message to AI Coach' })).toHaveProperty(
      'value',
      'Explain this problem',
    );
  });

  it('shows configured LLM, full MCP tool count, streams tool events, and handles confirmation', async () => {
    const pending = {
      kind: 'tool' as const,
      toolCallId: 'call_write_1',
      source: 'linearbits',
      serverName: 'LinearBits',
      name: 'create_study_plan',
      qualifiedName: 'linearbits__create_study_plan',
      arguments: { title: 'Graphs' },
    };
    mockStreamMessage.mockImplementation(
      async (_input: unknown, onEvent: (ev: Record<string, unknown>) => void) => {
        onEvent({
          type: 'tool_start',
          toolCallId: 'call_r1',
          name: 'get_pipeline_summary',
          source: 'LinearBits',
        });
        onEvent({
          type: 'tool_result',
          toolCallId: 'call_r1',
          name: 'get_pipeline_summary',
          source: 'LinearBits',
          ok: true,
          durationMs: 42,
        });
        onEvent({ type: 'pending_confirmation', pendingConfirmation: pending });
        onEvent({
          type: 'done',
          response: {
            thread: {
              id: 'thread-1',
              title: 'Prep plan',
              contextKind: 'jobs',
              pendingConfirmation: pending,
              createdAt: '2026-12-26T12:00:00Z',
              updatedAt: '2026-12-26T12:00:00Z',
            },
            appendedMessages: [
              {
                id: 'm1',
                threadId: 'thread-1',
                seq: 1,
                role: 'user',
                content: 'Plan',
                createdAt: '2026-12-26T12:00:00Z',
              },
            ],
            provider: 'anthropic',
            model: 'claude-sonnet-4-6',
          },
        });
        return null;
      },
    );
    mockConfirmTool.mockImplementation(
      async (_input: unknown, onEvent: (ev: Record<string, unknown>) => void) => {
        onEvent({
          type: 'done',
          response: {
            thread: {
              id: 'thread-1',
              title: 'Prep plan',
              contextKind: 'jobs',
              createdAt: '2026-12-26T12:00:00Z',
              updatedAt: '2026-12-26T12:00:01Z',
            },
            appendedMessages: [
              {
                id: 'm2',
                threadId: 'thread-1',
                seq: 2,
                role: 'assistant',
                content: 'Done! Created your Graphs plan.',
                model: 'claude-sonnet-4-6',
                createdAt: '2026-12-26T12:00:01Z',
              },
            ],
            provider: 'anthropic',
            model: 'claude-sonnet-4-6',
          },
        });
        return null;
      },
    );

    openAiCoachDrawer();
    render(<AiCoachDrawer />);

    expect(await screen.findByText(/claude-sonnet-4-6 · BYOK/i)).toBeTruthy();
    expect(screen.getByText(/62 tools · 1 ext/i)).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/Ask about lessons/i), {
      target: { value: 'Plan my week' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => {
      expect(screen.getByTestId('coach-drawer-confirm-card')).toBeTruthy();
    });
    expect(mockStreamMessage).toHaveBeenCalledWith(
      expect.objectContaining({ threadId: 'thread-1', content: 'Plan my week', useTools: true }),
      expect.any(Function),
      expect.any(AbortSignal),
    );

    fireEvent.click(screen.getByTestId('coach-drawer-approve-btn'));
    expect(await screen.findByText(/Done! Created your Graphs plan\./i)).toBeTruthy();
  });

  it('resets confirmation JSON editor across chained approvals and reloads persisted message on stream error', async () => {
    const firstPending = {
      kind: 'tool' as const,
      toolCallId: 'call_1',
      source: 'linearbits',
      serverName: 'LinearBits',
      name: 'create_study_plan',
      qualifiedName: 'linearbits__create_study_plan',
      arguments: { title: 'First Plan' },
    };
    const secondPending = {
      kind: 'tool' as const,
      toolCallId: 'call_2',
      source: 'linearbits',
      serverName: 'LinearBits',
      name: 'update_application',
      qualifiedName: 'linearbits__update_application',
      arguments: { status: 'interview' },
    };
    mockStreamMessage.mockImplementationOnce(
      async (_input: unknown, onEvent: (ev: Record<string, unknown>) => void) => {
        onEvent({
          type: 'done',
          response: {
            thread: {
              id: 'thread-1',
              title: 'Chain',
              contextKind: 'jobs',
              pendingConfirmation: firstPending,
              createdAt: '2026-12-26T12:00:00Z',
              updatedAt: '2026-12-26T12:00:00Z',
            },
            appendedMessages: [
              {
                id: 'm1',
                threadId: 'thread-1',
                seq: 1,
                role: 'user',
                content: 'Run both',
                createdAt: '2026-12-26T12:00:00Z',
              },
            ],
            provider: 'anthropic',
            model: 'claude-sonnet-4-6',
          },
        });
        return null;
      },
    );
    mockConfirmTool.mockImplementationOnce(
      async (_input: unknown, onEvent: (ev: Record<string, unknown>) => void) => {
        onEvent({
          type: 'done',
          response: {
            thread: {
              id: 'thread-1',
              title: 'Chain',
              contextKind: 'jobs',
              pendingConfirmation: secondPending,
              createdAt: '2026-12-26T12:00:00Z',
              updatedAt: '2026-12-26T12:00:01Z',
            },
            appendedMessages: [],
            provider: 'anthropic',
            model: 'claude-sonnet-4-6',
          },
        });
        return null;
      },
    );

    openAiCoachDrawer();
    render(<AiCoachDrawer />);
    expect(await screen.findByText(/claude-sonnet-4-6 · BYOK/i)).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/Ask about lessons/i), {
      target: { value: 'Run both' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => expect(screen.getByTestId('coach-drawer-confirm-card')).toBeTruthy());
    fireEvent.click(screen.getByText('Edit JSON'));
    fireEvent.change(screen.getByLabelText('Edit MCP tool arguments JSON'), {
      target: { value: '{"title":"Stale"}' },
    });
    fireEvent.click(screen.getByTestId('coach-drawer-approve-btn'));
    await waitFor(() => expect(screen.getByText(/update_application/)).toBeTruthy());
    // Must not stay stuck in edit mode with stale JSON from call_1.
    expect(screen.queryByLabelText('Edit MCP tool arguments JSON')).toBeNull();
    expect(screen.getByText(/interview/)).toBeTruthy();

    // Stream error after server persisted user message must reload thread so it stays visible.
    mockGetThread.mockResolvedValueOnce({
      thread: {
        id: 'thread-1',
        title: 'Chain',
        contextKind: 'jobs',
        createdAt: '2026-12-26T12:00:00Z',
        updatedAt: '2026-12-26T12:00:02Z',
      },
      messages: [
        {
          id: 'm1',
          threadId: 'thread-1',
          seq: 1,
          role: 'user',
          content: 'Run both',
          createdAt: '2026-12-26T12:00:00Z',
        },
        {
          id: 'm2',
          threadId: 'thread-1',
          seq: 2,
          role: 'user',
          content: 'Fail mid-stream',
          createdAt: '2026-12-26T12:00:02Z',
        },
      ],
    });
    mockStreamMessage.mockRejectedValueOnce(new Error('Provider returned 502'));
    fireEvent.change(screen.getByPlaceholderText(/Ask about lessons/i), {
      target: { value: 'Fail mid-stream' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Provider returned 502')).toBeTruthy();
    await waitFor(() => expect(mockGetThread).toHaveBeenCalledWith('thread-1'));
    expect(screen.getByText('Fail mid-stream')).toBeTruthy();

    // MCP Hub badge navigates to /profile?mcp=servers#integrations.
    const { navigateToAppUrl } = await import('@/lib/navigation/appRoute');
    fireEvent.click(screen.getByTitle('Manage connected MCP servers'));
    expect(navigateToAppUrl).toHaveBeenCalledWith('/profile?mcp=servers#integrations');
  });

  it('starts a clean thread on freshThread handoff without loading prior threads', async () => {
    mockListThreads.mockResolvedValue([
      {
        id: 'jobs-thread',
        title: 'Old jobs thread',
        contextKind: 'jobs',
        createdAt: '2026-12-26T12:00:00Z',
        updatedAt: '2026-12-26T12:00:00Z',
      },
    ]);
    openAiCoachDrawer({
      context: { contextKind: 'learn', contextItemId: 'two-sum', label: 'Two Sum' },
      prompt: 'Walk me through Two Sum',
      freshThread: true,
    });
    render(<AiCoachDrawer />);
    expect(await screen.findByText(/claude-sonnet-4-6 · BYOK/i)).toBeTruthy();
    expect(mockGetThread).not.toHaveBeenCalled();
    expect((screen.getByPlaceholderText(/Ask about lessons/i) as HTMLTextAreaElement).value).toBe(
      'Walk me through Two Sum',
    );
  });

  const savedThread = {
    id: 'saved-1',
    title: 'Saved conversation',
    contextKind: 'learn',
    createdAt: '2026-12-26T12:00:00Z',
    updatedAt: '2026-12-26T12:00:00Z',
  };

  it('asks before it deletes a conversation', async () => {
    mockListThreads.mockResolvedValue([savedThread]);
    mockGetThread.mockResolvedValue({ thread: savedThread, messages: [] });
    mockDeleteThread.mockResolvedValue(undefined);
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    vi.stubGlobal('confirm', confirm);
    openAiCoachDrawer();
    render(<AiCoachDrawer />);
    fireEvent.change(await screen.findByRole('combobox', { name: 'Select conversation' }), {
      target: { value: 'saved-1' },
    });
    const remove = await screen.findByRole('button', { name: 'Delete conversation' });

    fireEvent.click(remove);
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(mockDeleteThread).not.toHaveBeenCalled();

    await act(async () => {});
    fireEvent.click(remove);
    await waitFor(() => expect(mockDeleteThread).toHaveBeenCalledWith('saved-1'));
    vi.unstubAllGlobals();
  });

  it('puts the text back when the server refuses the message', async () => {
    mockListThreads.mockResolvedValue([savedThread]);
    mockGetThread.mockResolvedValue({ thread: savedThread, messages: [] });
    mockStreamMessage.mockRejectedValue(new Error('Daily AI Coach limit reached on your plan.'));
    openAiCoachDrawer();
    render(<AiCoachDrawer />);
    fireEvent.change(await screen.findByRole('combobox', { name: 'Select conversation' }), {
      target: { value: 'saved-1' },
    });
    await screen.findByRole('button', { name: 'Delete conversation' });
    const box = screen.getByRole('textbox', { name: 'Message to AI Coach' }) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'Explain two pointers' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Daily AI Coach limit');
    await waitFor(() => expect(box.value).toBe('Explain two pointers'));
  });

  it('puts a repeated message back when only the earlier one was saved', async () => {
    const earlier = {
      id: 'm1',
      threadId: 'saved-1',
      seq: 1,
      role: 'user',
      content: 'continue',
      createdAt: '2026-12-26T12:00:00Z',
    };
    mockListThreads.mockResolvedValue([savedThread]);
    mockGetThread.mockResolvedValue({ thread: savedThread, messages: [earlier] });
    mockStreamMessage.mockRejectedValue(new Error('Daily AI Coach limit reached on your plan.'));
    openAiCoachDrawer();
    render(<AiCoachDrawer />);
    fireEvent.change(await screen.findByRole('combobox', { name: 'Select conversation' }), {
      target: { value: 'saved-1' },
    });
    await screen.findByText('continue');
    const box = screen.getByRole('textbox', { name: 'Message to AI Coach' }) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'continue' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await screen.findByRole('alert');
    await waitFor(() => expect(box.value).toBe('continue'));
  });

  it('keeps text typed while a new conversation was being created', async () => {
    let refuse: (reason: Error) => void = () => {};
    mockCreateThread.mockReturnValue(new Promise((_, reject) => (refuse = reject)));
    openAiCoachDrawer();
    render(<AiCoachDrawer />);
    const box = (await screen.findByRole('textbox', {
      name: 'Message to AI Coach',
    })) as HTMLTextAreaElement;
    await waitFor(() => expect(box.disabled).toBe(false));
    fireEvent.change(box, { target: { value: 'first' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => expect(mockCreateThread).toHaveBeenCalled());
    fireEvent.change(box, { target: { value: 'second thought' } });
    await act(async () => refuse(new Error('Offline')));
    expect(box.value).toBe('second thought');
  });

  describe('server prompts', () => {
    const names = {
      learn: ['continue_learning', 'debug_problem', 'build_study_plan', 'recall_quiz'],
      jobs: ['plan_job_search', 'find_roles', 'draft_follow_up'],
      erp: ['daily_business_check', 'overdue_invoices', 'low_stock_reorder'],
    };
    const buttons = (area: string) =>
      within(screen.getByRole('group', { name: area }))
        .getAllByRole('button')
        .map((button) => button.textContent);

    beforeEach(async () => {
      const status = await mockGetStatus();
      mockGetStatus.mockResolvedValue({
        ...status,
        // The server's order: every Learn prompt comes before the first Jobs one.
        prompts: Object.values(names)
          .flat()
          .map((name) => ({
            source: 'linearbits',
            serverName: 'LinearBits',
            name,
            title: name,
            description: `About ${name}.`,
          })),
      });
    });

    it('shows two for each area, the current one first, and the rest on request', async () => {
      openAiCoachDrawer({ context: { contextKind: 'jobs' } });
      render(<AiCoachDrawer />);
      expect(await screen.findByRole('group', { name: 'Jobs' })).toBeTruthy();
      expect(buttons('Learn')).toEqual(names.learn.slice(0, 2));
      expect(buttons('Jobs')).toEqual(names.jobs.slice(0, 2));
      expect(buttons('Business')).toEqual(names.erp.slice(0, 2));
      expect(screen.getAllByRole('group')[0]).toBe(screen.getByRole('group', { name: 'Jobs' }));

      const more = screen.getByRole('button', { name: 'More prompts (4)' });
      expect(more.getAttribute('aria-expanded')).toBe('false');
      fireEvent.click(more);
      expect(buttons('Learn')).toEqual(names.learn);
      expect(buttons('Jobs')).toEqual(names.jobs);
      expect(buttons('Business')).toEqual(names.erp);
      fireEvent.click(screen.getByRole('button', { name: 'Fewer prompts' }));
      expect(buttons('Business')).toHaveLength(2);
    });

    it('sends one from another area at once', async () => {
      openAiCoachDrawer({ context: { contextKind: 'learn' } });
      render(<AiCoachDrawer />);
      fireEvent.click(await screen.findByRole('button', { name: 'overdue_invoices' }));
      await waitFor(() => expect(mockStreamMessage).toHaveBeenCalledOnce());
      expect(mockStreamMessage.mock.calls[0]?.[0]).toMatchObject({
        content: 'Use the MCP prompt "overdue_invoices" to help me: About overdue_invoices.',
      });
    });
  });

  describe('prompt library', () => {
    const message = () => screen.getByLabelText<HTMLTextAreaElement>('Message to AI Coach');
    const openLibrary = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Prompts' }));
      return screen.findByRole('dialog', { name: 'Start from a prompt' });
    };

    // Loaded on demand; a cold import on a busy machine outlasts the default wait.
    beforeAll(async () => {
      await import('./prompts/CoachPromptDialog');
    }, 60_000);

    beforeEach(() => {
      resetTemplateLibrariesForTests();
      openAiCoachDrawer({ context: { contextKind: 'general' } });
    });

    it('fills a prompt into the message and leaves sending to the person', async () => {
      render(<AiCoachDrawer />);
      const library = await openLibrary();
      fireEvent.click(within(library).getByRole('button', { name: /^Quiz me/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Put in message' }));
      expect(document.activeElement).toBe(screen.getByLabelText(/^Topic/));

      fireEvent.change(screen.getByLabelText(/^Topic/), { target: { value: 'heaps' } });
      fireEvent.click(screen.getByRole('button', { name: 'Hard' }));
      fireEvent.click(screen.getByRole('button', { name: 'Put in message' }));

      expect(screen.queryByRole('dialog', { name: 'Quiz me, one question at a time' })).toBeNull();
      expect(message().value).toMatch(/^Quiz me on heaps with 5 questions at hard difficulty\./);
      await waitFor(() => expect(document.activeElement).toBe(message()));
      expect(mockCreateThread).not.toHaveBeenCalled();
      expect(mockStreamMessage).not.toHaveBeenCalled();
    });

    it('keeps what is already typed, and closing with Escape keeps the coach open', async () => {
      render(<AiCoachDrawer />);
      fireEvent.change(message(), { target: { value: 'I have ten minutes.' } });
      const library = await openLibrary();
      fireEvent.keyDown(within(library).getByLabelText('Search prompts'), { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: 'Start from a prompt' })).toBeNull();
      expect(screen.getByTestId('ai-coach-drawer')).toBeTruthy();

      const again = await openLibrary();
      fireEvent.click(within(again).getByRole('button', { name: /^Give me a picture/ }));
      fireEvent.change(screen.getByLabelText(/^Topic/), { target: { value: 'union find' } });
      expect(screen.getByText(/goes below what you have typed/)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Put in message' }));
      expect(message().value).toMatch(/^I have ten minutes\.\n\nHelp me remember union find\./);
    });

    it('fills the topic from the lesson the coach was opened on', async () => {
      openAiCoachDrawer({
        context: { contextKind: 'learn', contextItemId: 'heap-basics', label: 'Heap basics' },
      });
      render(<AiCoachDrawer />);
      const library = await openLibrary();
      fireEvent.click(within(library).getByRole('button', { name: /^Explain it simply/ }));
      expect(screen.getByLabelText(/^Topic/)).toHaveProperty('value', 'Heap basics');
      expect(screen.getByText('From what you have open')).toBeTruthy();
    });

    it('will not build a message the coach would refuse', async () => {
      render(<AiCoachDrawer />);
      const library = await openLibrary();
      fireEvent.click(within(library).getByRole('button', { name: /^Work out the time/ }));
      fireEvent.change(screen.getByLabelText(/^Your code/), {
        target: { value: 'é'.repeat(4000) },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Put in message' }));
      expect(screen.getByRole('alert').textContent).toMatch(/up to 8,000 characters/);
      expect(message().value).toBe('');
    });

    it('saves a typed message as a prompt and offers it beside the built-in ones', async () => {
      render(<AiCoachDrawer />);
      await screen.findByRole('button', { name: 'Prompts' });
      expect(screen.queryByRole('button', { name: 'Save as prompt' })).toBeNull();
      fireEvent.change(message(), { target: { value: 'Give me one riddle about {{topic}}.' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save as prompt' }));
      const editor = await screen.findByRole('dialog', { name: 'Save as prompt' });
      fireEvent.change(within(editor).getByLabelText(/^Name/), { target: { value: 'Riddle me' } });
      fireEvent.click(within(editor).getByRole('button', { name: 'Save template' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Save as prompt' })).toBeNull(),
      );

      fireEvent.change(message(), { target: { value: '' } });
      const library = await openLibrary();
      fireEvent.click(within(library).getByRole('button', { name: /^Yours/ }));
      fireEvent.click(within(library).getByRole('button', { name: /^Riddle me/ }));
      fireEvent.change(screen.getByLabelText(/^Topic/), { target: { value: 'recursion' } });
      fireEvent.click(screen.getByRole('button', { name: 'Put in message' }));
      expect(message().value).toBe('Give me one riddle about recursion.');
    });
  });
});
