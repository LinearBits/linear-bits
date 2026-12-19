/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AI_PROVIDER_CATALOG,
  type ProfileIntegrations,
  type ProfileIntegrationsResult,
} from '@/platform/api/profileIntegrationsApi';

const api = vi.hoisted(() => ({
  verifyAIProvider: vi.fn(),
  connectAIProvider: vi.fn(),
  updateAIFeatureRoutes: vi.fn(),
}));
vi.mock('@/platform/api/profileIntegrationsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/profileIntegrationsApi')>()),
  verifyAIProvider: api.verifyAIProvider,
  connectAIProvider: api.connectAIProvider,
  updateAIFeatureRoutes: api.updateAIFeatureRoutes,
}));

import { AiProvidersPanel } from './AiProvidersPanel';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const providerTile = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'AI providers' })).getByRole('button', { name });

describe('AiProvidersPanel', () => {
  it('keeps an unsaved key and model when a late catalog changes the default model', () => {
    const status: ProfileIntegrations = {
      openai: { configured: false },
      ai: { providers: [] },
    };
    const props = { status, locked: false, requirePro: () => true, onChange: () => {} };
    const view = render(<AiProvidersPanel {...props} catalog={null} />);
    const model = screen.getByLabelText('Model') as HTMLInputElement;
    const key = screen.getByLabelText('ChatGPT (OpenAI) API key') as HTMLInputElement;
    fireEvent.change(model, { target: { value: 'gpt-customer-model' } });
    fireEvent.change(key, { target: { value: 'unsaved-customer-key' } });

    view.rerender(
      <AiProvidersPanel
        {...props}
        catalog={[
          {
            ...AI_PROVIDER_CATALOG.find((p) => p.id === 'openai')!,
            defaultModel: 'gpt-new-default',
          },
        ]}
      />,
    );
    expect(model.value).toBe('gpt-customer-model');
    expect(key.value).toBe('unsaved-customer-key');
  });

  it('selects a connection loaded later without replacing the customer’s selection', async () => {
    const props = {
      catalog: null,
      locked: false,
      requirePro: () => true,
      onChange: () => {},
    };
    const { rerender } = render(<AiProvidersPanel {...props} status={null} />);
    const gemini: ProfileIntegrations = {
      openai: { configured: false },
      ai: {
        activeProvider: 'gemini',
        providers: [{ provider: 'gemini', configured: true, active: true, model: 'gemini-test' }],
      },
    };
    rerender(<AiProvidersPanel {...props} status={gemini} />);
    await waitFor(() =>
      expect(providerTile(/Google Gemini/).getAttribute('aria-pressed')).toBe('true'),
    );
    expect(screen.getByText(/Saved key \(hidden\) · model gemini-test/)).toBeTruthy();
    const editor = screen.getByRole('form', { name: 'Google Gemini' });
    expect(providerTile(/Google Gemini/).getAttribute('aria-controls')).toBe(editor.id);
    fireEvent.click(providerTile(/ChatGPT \(OpenAI\)/));
    rerender(
      <AiProvidersPanel
        {...props}
        status={{
          openai: { configured: false },
          ai: {
            activeProvider: 'anthropic',
            providers: [
              { provider: 'anthropic', configured: true, active: true, model: 'claude-test' },
            ],
          },
        }}
      />,
    );
    expect(providerTile(/ChatGPT \(OpenAI\)/).getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps provider results on the same card while a request is pending', async () => {
    const status: ProfileIntegrations = {
      openai: { configured: false },
      ai: {
        activeProvider: 'gemini',
        providers: [{ provider: 'gemini', configured: true, active: true, model: 'gemini-test' }],
      },
    };
    let complete: (result: ProfileIntegrationsResult) => void = () => {};
    api.verifyAIProvider.mockImplementation(
      () => new Promise<ProfileIntegrationsResult>((resolve) => (complete = resolve)),
    );
    render(
      <AiProvidersPanel
        status={status}
        catalog={null}
        locked={false}
        requirePro={() => true}
        onChange={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Manage connection' }));
    fireEvent.change(screen.getByLabelText('Google Gemini API key'), {
      target: { value: 'unsaved-replacement-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verify saved connection' }));
    const replace = screen.getByRole('button', { name: 'Replace key' }) as HTMLButtonElement;
    expect(replace.disabled).toBe(true);
    fireEvent.submit(replace.closest('form')!);
    expect(api.connectAIProvider).not.toHaveBeenCalled();
    const openai = providerTile(/ChatGPT \(OpenAI\)/) as HTMLButtonElement;
    expect(openai.disabled).toBe(true);
    fireEvent.click(openai);
    expect(providerTile(/Google Gemini/).getAttribute('aria-pressed')).toBe('true');
    complete({ ok: true, data: status });
    await waitFor(() => expect(openai.disabled).toBe(false));
    expect(replace.disabled).toBe(false);
    expect(screen.getByText('Google Gemini saved key and model verified.')).toBeTruthy();
  });

  it('opens on a connected provider when platform AI is selected', () => {
    const status: ProfileIntegrations = {
      openai: { configured: false },
      ai: {
        providers: [
          { provider: 'openai', configured: false, active: false, model: 'gpt-4o' },
          { provider: 'gemini', configured: true, active: false, model: 'gemini-test' },
        ],
      },
    };
    render(
      <AiProvidersPanel
        status={status}
        catalog={null}
        locked={false}
        requirePro={() => true}
        onChange={() => {}}
      />,
    );
    expect(providerTile(/Google Gemini/).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/Saved key \(hidden\) · model gemini-test/)).toBeTruthy();
    const editor = screen.getByRole('form', { name: 'Google Gemini' });
    expect(providerTile(/Google Gemini/).getAttribute('aria-controls')).toBe(editor.id);
    fireEvent.click(screen.getByRole('button', { name: 'Manage connection' }));
    expect(screen.getByLabelText('Google Gemini API key')).toBeTruthy();
    fireEvent.click(providerTile(/ChatGPT \(OpenAI\)/));
    fireEvent.click(providerTile(/Google Gemini/));
    expect(screen.queryByLabelText('Google Gemini API key')).toBeNull();
  });

  it('verifies the stored connection without discarding an unsaved replacement key', async () => {
    const status: ProfileIntegrations = {
      openai: { configured: true },
      ai: {
        activeProvider: 'openai',
        providers: [{ provider: 'openai', configured: true, active: true, model: 'gpt-4o' }],
      },
    };
    api.verifyAIProvider.mockResolvedValue({ ok: true, data: status });
    const onChange = vi.fn();
    render(
      <AiProvidersPanel
        status={status}
        catalog={null}
        locked={false}
        requirePro={() => true}
        onChange={onChange}
      />,
    );
    expect(screen.queryByLabelText('ChatGPT (OpenAI) API key')).toBeNull();
    expect(screen.getByRole('button', { name: 'Verify saved connection' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Manage connection' }));
    const keyInput = screen.getByLabelText('ChatGPT (OpenAI) API key') as HTMLInputElement;
    fireEvent.change(keyInput, { target: { value: 'unsaved-replacement-key' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify saved connection' }));
    await waitFor(() => expect(api.verifyAIProvider).toHaveBeenCalledWith('openai'));
    expect(keyInput.value).toBe('unsaved-replacement-key');
    expect(onChange).toHaveBeenCalledWith(status);
    expect(await screen.findByText('ChatGPT (OpenAI) saved key and model verified.')).toBeTruthy();
  });

  it('opens the upgrade prompt once for a locked submit action', () => {
    const requirePro = vi.fn(() => false);
    render(
      <AiProvidersPanel
        status={{ openai: { configured: false }, ai: { providers: [] } }}
        catalog={null}
        locked
        requirePro={requirePro}
        onChange={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Connect key/ }));
    expect(requirePro).toHaveBeenCalledTimes(1);
  });

  it('shows disabled by administrator notice when provider is in disabledProviders', () => {
    const status: ProfileIntegrations = {
      openai: { configured: false },
      ai: {
        disabledProviders: ['openai'],
        providers: [],
      },
    };
    render(
      <AiProvidersPanel
        status={status}
        catalog={null}
        locked={false}
        requirePro={() => true}
        onChange={() => {}}
      />,
    );
    expect(
      screen.getByText(/This provider has been disabled by the platform administrator/),
    ).toBeTruthy();
    const btn = screen.getByRole('button', { name: /Connect key/ }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it('renders per-feature AI routing controls', () => {
    const status: ProfileIntegrations = {
      openai: { configured: true },
      ai: {
        activeProvider: 'openai',
        providers: [{ provider: 'openai', configured: true, active: true, model: 'gpt-4o' }],
        routes: {
          resume: { provider: 'openai', model: 'gpt-4o' },
        },
      },
    };
    render(
      <AiProvidersPanel
        status={status}
        catalog={null}
        locked={false}
        requirePro={() => true}
        onChange={() => {}}
      />,
    );
    expect(screen.getByText('Per-feature AI routing')).toBeTruthy();
    expect(screen.getByText('Résumé Studio')).toBeTruthy();
    expect(screen.getByText('AI Apply')).toBeTruthy();
    expect(screen.getByText('Writing & Letters')).toBeTruthy();
    const card = screen.getByTestId('ai-byok-vs-cloud-pro-card').textContent ?? '';
    expect(card).toContain('Open-Source BYOK (Always Free)');
    // The Pro AI allowance comes from the billing catalog (seeded fallback here).
    expect(card).toContain('Pro includes 20 AI Coach replies a day');
    expect(card).not.toMatch(/20 daily|20 monthly/);
  });
});
