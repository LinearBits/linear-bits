/**
 * @vitest-environment happy-dom
 */
import { AI_PROVIDER_CHANGED_EVENT } from './aiProviderEvents';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@/platform/api/query/queryClient';
import { INTEGRATION_CATALOG_QUERY_KEY } from './useCustomEndpointPresets';
import {
  AI_KEY_NUDGE_SNOOZE_MS,
  AiKeyNudgePopover,
  dismissAiKeyNudge,
  isAiKeyNudgeSuppressed,
  resetAiKeyNudgeCache,
  resolveAiKeyNudgeSurface,
  snoozeAiKeyNudge,
} from './AiKeyNudgePopover';

const mockUseAuthOptional = vi.fn();
const mockGetIntegrationCatalog = vi.fn();
const mockGetProfileIntegrations = vi.fn();
const mockConnectAIProvider = vi.fn();

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => mockUseAuthOptional(),
}));

vi.mock('@/platform/api/profileIntegrationsApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/api/profileIntegrationsApi')>();
  return {
    ...actual,
    getIntegrationCatalog: (...args: unknown[]) => mockGetIntegrationCatalog(...args),
    getProfileIntegrations: (...args: unknown[]) => mockGetProfileIntegrations(...args),
    connectAIProvider: (...args: unknown[]) => mockConnectAIProvider(...args),
  };
});

describe('AiKeyNudgePopover', () => {
  beforeEach(() => {
    window.localStorage.clear();
    queryClient.removeQueries({ queryKey: INTEGRATION_CATALOG_QUERY_KEY });
    resetAiKeyNudgeCache();
    mockUseAuthOptional.mockReset();
    mockGetIntegrationCatalog.mockReset();
    mockGetProfileIntegrations.mockReset();
    mockConnectAIProvider.mockReset();
    mockGetIntegrationCatalog.mockResolvedValue(null);
  });

  afterEach(() => {
    cleanup();
  });

  it('resolves tailored surfaces for AI-enrichable routes and skips non-eligible pages', () => {
    expect(resolveAiKeyNudgeSurface('/jobs/resumes/123')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/jobs/resumes', '?view=editor&resume=r1')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/jobs/resumes', '?view=library')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/jobs/apply/profile')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/jobs/apply/templates')?.id).toBe('apply');
    expect(resolveAiKeyNudgeSurface('/jobs/apply/ai')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/jobs/pipeline')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/jobs/pipeline', '?history=1')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/jobs/pipeline/inbox')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/jobs/pipeline/follow-ups')?.id).toBe('jobs');
    expect(resolveAiKeyNudgeSurface('/jobs')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/jobs/search')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/jobs/r/ada-king-abc123def456')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/interview/session-1')?.id).toBe('interview');
    expect(resolveAiKeyNudgeSurface('/learn/animation-hub')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/learn/studio/two-sum')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/problems/two-sum')?.id).toBe('learn');

    expect(resolveAiKeyNudgeSurface('/')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/admin/users')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/settings')).toBeNull();
    expect(resolveAiKeyNudgeSurface('/pricing')).toBeNull();
  });

  it('tracks account-scoped 7-day snooze and permanent dismiss in localStorage', () => {
    const now = 1_700_000_000_000;
    expect(isAiKeyNudgeSuppressed('user-1', now)).toBe(false);

    snoozeAiKeyNudge('user-1', now);
    expect(isAiKeyNudgeSuppressed('user-1', now + 1000)).toBe(true);
    expect(isAiKeyNudgeSuppressed('user-1', now + AI_KEY_NUDGE_SNOOZE_MS + 1)).toBe(false);
    expect(isAiKeyNudgeSuppressed('user-2', now + 1000)).toBe(false);

    dismissAiKeyNudge('user-1');
    expect(isAiKeyNudgeSuppressed('user-1', now + AI_KEY_NUDGE_SNOOZE_MS * 100)).toBe(true);
  });

  it('stays hidden for signed-out or anonymous users', () => {
    mockUseAuthOptional.mockReturnValue({
      userId: 'guest-1',
      isAnonymous: true,
      loading: false,
      identityEpoch: 1,
    });
    render(<AiKeyNudgePopover pathnameOverride="/jobs/apply/templates" />);
    expect(screen.queryByTestId('ai-key-nudge-popover')).toBeNull();
    expect(mockGetProfileIntegrations).not.toHaveBeenCalled();
  });

  it('stays hidden when an AI provider key is already configured', async () => {
    mockUseAuthOptional.mockReturnValue({
      userId: 'user-configured',
      isAnonymous: false,
      loading: false,
      identityEpoch: 1,
    });
    mockGetProfileIntegrations.mockResolvedValue({
      ok: true,
      data: {
        openai: { configured: false },
        ai: {
          activeProvider: 'openai',
          providers: [{ provider: 'openai', configured: true, active: true, model: 'gpt-4o' }],
        },
        storage: { providers: [] },
      },
    });
    render(<AiKeyNudgePopover pathnameOverride="/jobs/apply/templates" />);
    await waitFor(() => expect(mockGetProfileIntegrations).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('ai-key-nudge-popover')).toBeNull();
  });

  it('renders slide-over prompt, supports snooze, and allows inline BYOK connection', async () => {
    mockUseAuthOptional.mockReturnValue({
      userId: 'user-nokey',
      isAnonymous: false,
      loading: false,
      identityEpoch: 1,
    });
    mockGetProfileIntegrations.mockResolvedValue({
      ok: true,
      data: {
        openai: { configured: false },
        ai: { providers: [] },
        storage: { providers: [] },
      },
    });
    mockConnectAIProvider.mockResolvedValue({
      ok: true,
      data: {
        openai: { configured: false },
        ai: {
          activeProvider: 'anthropic',
          providers: [
            {
              provider: 'anthropic',
              configured: true,
              active: true,
              model: 'claude-sonnet-4-6',
            },
          ],
        },
        storage: { providers: [] },
      },
    });

    render(<AiKeyNudgePopover pathnameOverride="/jobs/apply/templates" />);
    const popover = await screen.findByTestId('ai-key-nudge-popover');
    expect(popover.getAttribute('data-surface')).toBe('apply');
    expect(screen.getByText(/answers, letters and AI Apply/i)).toBeTruthy();
    expect(screen.getByTestId('ai-key-nudge-popover').classList.contains('bg-panel')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /^Connect key$/i }));
    const keyInput = screen.getByLabelText(/^API Key$/i);
    fireEvent.change(keyInput, { target: { value: 'sk-ant-api03-test-key-1234567890' } });
    expect(screen.getByText(/Detected Claude \(Anthropic\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Test & Connect/i }));
    await waitFor(() =>
      expect(mockConnectAIProvider).toHaveBeenCalledWith({
        provider: 'anthropic',
        apiKey: 'sk-ant-api03-test-key-1234567890',
        model: 'claude-sonnet-4-6',
        activate: true,
      }),
    );
    expect(await screen.findByText(/connected/i)).toBeTruthy();
  });

  it('snoozes when clicking Remind me later', async () => {
    mockUseAuthOptional.mockReturnValue({
      userId: 'user-snooze',
      isAnonymous: false,
      loading: false,
      identityEpoch: 1,
    });
    mockGetProfileIntegrations.mockResolvedValue({
      ok: true,
      data: {
        openai: { configured: false },
        ai: { providers: [] },
        storage: { providers: [] },
      },
    });

    render(<AiKeyNudgePopover pathnameOverride="/problems/two-sum" />);
    await screen.findByTestId('ai-key-nudge-popover');
    fireEvent.click(screen.getByRole('button', { name: /Remind me later/i }));
    expect(screen.queryByTestId('ai-key-nudge-popover')).toBeNull();
    expect(isAiKeyNudgeSuppressed('user-snooze')).toBe(true);
  });

  it("never hands one account's unsent key to the next account in the same card", async () => {
    const noKey = {
      ok: true,
      data: { openai: { configured: false }, ai: { providers: [] }, storage: { providers: [] } },
    };
    mockGetProfileIntegrations.mockResolvedValue(noKey);
    mockUseAuthOptional.mockReturnValue({
      userId: 'user-a',
      isAnonymous: false,
      loading: false,
      identityEpoch: 1,
    });
    const view = render(<AiKeyNudgePopover pathnameOverride="/jobs/apply/templates" />);
    await screen.findByTestId('ai-key-nudge-popover');
    fireEvent.click(screen.getByRole('button', { name: /^Connect key$/i }));
    fireEvent.change(screen.getByLabelText(/^API Key$/i), {
      target: { value: 'sk-ant-api03-account-a-secret' },
    });

    mockUseAuthOptional.mockReturnValue({
      userId: 'user-b',
      isAnonymous: false,
      loading: false,
      identityEpoch: 2,
    });
    view.rerender(<AiKeyNudgePopover pathnameOverride="/jobs/apply/templates" />);
    await screen.findByTestId('ai-key-nudge-popover');
    fireEvent.click(screen.getByRole('button', { name: /^Connect key$/i }));
    expect((screen.getByLabelText(/^API Key$/i) as HTMLInputElement).value).toBe('');
  });

  it('loads custom endpoint presets from the server catalog when connecting a custom provider', async () => {
    mockUseAuthOptional.mockReturnValue({
      userId: 'user-custom',
      isAnonymous: false,
      loading: false,
      identityEpoch: 1,
    });
    mockGetProfileIntegrations.mockResolvedValue({
      ok: true,
      data: { openai: { configured: false }, ai: { providers: [] }, storage: { providers: [] } },
    });
    mockGetIntegrationCatalog.mockResolvedValue({
      aiProviders: [],
      storageProviders: [],
      customPresets: [
        {
          id: 'live-preset',
          label: 'LiveGateway',
          baseUrl: 'https://gateway.example.test/v1',
          defaultModel: 'live-model-1',
        },
      ],
      localEndpointsAllowed: false,
    });

    render(<AiKeyNudgePopover pathnameOverride="/jobs/apply/templates" />);
    await screen.findByTestId('ai-key-nudge-popover');
    fireEvent.click(screen.getByRole('button', { name: /^Connect key$/i }));
    fireEvent.change(screen.getByLabelText(/^AI Provider$/i), { target: { value: 'custom' } });
    expect(await screen.findByRole('button', { name: 'LiveGateway' })).toBeTruthy();
    expect(mockGetIntegrationCatalog).toHaveBeenCalledTimes(1);
  });

  it('leaves once a key is connected in Settings, and stays away after a quick exit', async () => {
    mockUseAuthOptional.mockReturnValue({
      userId: 'user-elsewhere',
      isAnonymous: false,
      loading: false,
      identityEpoch: 1,
    });
    const answer = (configured: boolean) => ({
      ok: true,
      data: {
        openai: { configured: false },
        ai: { providers: configured ? [{ provider: 'openai', configured, active: true }] : [] },
        storage: { providers: [] },
      },
    });
    mockGetProfileIntegrations.mockResolvedValue(answer(false));
    const view = render(<AiKeyNudgePopover pathnameOverride="/jobs/apply/templates" />);
    await screen.findByTestId('ai-key-nudge-popover');
    mockGetProfileIntegrations.mockResolvedValue(answer(true));
    act(() => void window.dispatchEvent(new Event(AI_PROVIDER_CHANGED_EVENT)));
    await waitFor(() => expect(screen.queryByTestId('ai-key-nudge-popover')).toBeNull());
    expect(mockGetProfileIntegrations).toHaveBeenCalledTimes(2);
    view.unmount();

    resetAiKeyNudgeCache();
    mockGetProfileIntegrations.mockResolvedValue(answer(false));
    mockConnectAIProvider.mockResolvedValue(answer(true));
    const again = render(<AiKeyNudgePopover pathnameOverride="/jobs/apply/templates" />);
    fireEvent.click(await screen.findByRole('button', { name: /^Connect key$/i }));
    fireEvent.change(screen.getByLabelText(/^API Key$/i), {
      target: { value: 'sk-ant-api03-test-key-1234567890' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Test & Connect/i }));
    await screen.findByText(/connected/i);
    again.unmount();
    render(<AiKeyNudgePopover pathnameOverride="/jobs/apply/templates" />);
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.queryByTestId('ai-key-nudge-popover')).toBeNull();
  });
});
