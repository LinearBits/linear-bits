// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';
import { closeAiCoachDrawer, openAiCoachDrawer } from '@/store/study/aiCoachDrawerStore';
import { AiCoachDrawer } from './AiCoachDrawer';

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ userId: 'user-1', isAnonymous: false }),
}));
vi.mock('@/lib/navigation/useAppLocation', () => ({ useAppPathname: () => '/learn' }));
vi.mock('@/lib/navigation/appRoute', () => ({ navigateToAppUrl: vi.fn() }));
vi.mock('@/store/workspace', () => ({
  useWorkspaceChrome: () => ({ setSettingsOpen: vi.fn(), setSettingsTab: vi.fn() }),
}));

const stream = vi.hoisted(() => vi.fn());
vi.mock('@/platform/api/aiCoachChatApi', () => ({
  getAiCoachStatus: async () => ({
    enabled: true,
    signedIn: true,
    provider: { configured: true, provider: 'anthropic', model: 'm', source: 'user', byok: true },
    mcpAvailable: false,
    toolCount: 0,
    resourceCount: 0,
    promptCount: 0,
    externalServers: [],
    prompts: [],
  }),
  listAiCoachThreads: async () => [],
  createAiCoachThread: async () => ({
    id: 'thread-1',
    title: 'New conversation',
    contextKind: 'learn',
    createdAt: '2026-12-26T12:00:00Z',
    updatedAt: '2026-12-26T12:00:00Z',
  }),
  getAiCoachThread: vi.fn(),
  deleteAiCoachThread: vi.fn(),
  streamAiCoachMessage: stream,
  confirmAiCoachTool: vi.fn(),
}));

describe('a blank that a prompt left in the message', () => {
  const message = () => screen.getByLabelText<HTMLTextAreaElement>('Message to AI Coach');
  const send = () => fireEvent.keyDown(message(), { key: 'Enter' });
  const sent = () => stream.mock.calls.map(([input]) => (input as { content: string }).content);

  // Loaded on demand; a cold import on a busy machine outlasts the default wait.
  beforeAll(async () => {
    await import('./prompts/CoachPromptDialog');
  }, 60_000);

  beforeEach(() => {
    stream.mockReset().mockResolvedValue(null);
    localStorage.clear();
    closeAiCoachDrawer();
    resetTemplateLibrariesForTests();
    openAiCoachDrawer({ context: { contextKind: 'learn' } });
  });

  it('holds the message, names the blank and selects it, until it is filled', async () => {
    templateLibrary('learn', 'coach-prompts').save({
      title: 'Ask about it',
      payload: { prompt: 'Explain heaps at {{place}}.' },
      variables: [{ key: 'place', label: 'Place', optional: true }],
    });
    render(<AiCoachDrawer />);
    await screen.findByRole('button', { name: 'Prompts' });
    fireEvent.change(message(), { target: { value: 'I use grid[[0]].' } });
    fireEvent.click(screen.getByRole('button', { name: 'Prompts' }));
    const library = await screen.findByRole('dialog', { name: 'Start from a prompt' });
    fireEvent.click(within(library).getByRole('button', { name: /^Ask about it/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Put in message' }));
    expect(message().value).toBe('I use grid[[0]].\n\nExplain heaps at [[Place]].');

    send();
    expect(
      screen.getByText('Fill in or delete “Place” in your message, then send it.'),
    ).toBeTruthy();
    expect(message().value.slice(message().selectionStart, message().selectionEnd)).toBe(
      '[[Place]]',
    );
    expect(document.activeElement).toBe(message());

    fireEvent.change(message(), {
      target: { value: message().value.replace('[[Place]]', 'work') },
    });
    send();
    await waitFor(() => expect(sent()).toEqual(['I use grid[[0]].\n\nExplain heaps at work.']));
    expect(screen.queryByText(/Fill in or delete/)).toBeNull();
  });

  it('sends double brackets a person typed', async () => {
    render(<AiCoachDrawer />);
    await screen.findByRole('button', { name: 'Prompts' });
    fireEvent.change(message(), { target: { value: 'Why is grid[[0]] slow? [[Place]]' } });
    send();
    await waitFor(() => expect(sent()).toEqual(['Why is grid[[0]] slow? [[Place]]']));
  });
});
