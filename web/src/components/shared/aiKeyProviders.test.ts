/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  AI_PROVIDER_KEY_GUIDES,
  apiKeyFromClipboardText,
  detectProviderFromKey,
  normalizePastedApiKey,
  openProviderKeyWindow,
  useProviderKeyFlow,
  useProviderKeyHandoff,
  validateKeyFormatHint,
} from './aiKeyProviders';

describe('aiKeyProviders', () => {
  it('normalizes pasted API keys by stripping quotes, whitespace, and Bearer prefix', () => {
    expect(normalizePastedApiKey('  "sk-proj-abc123456789"  ')).toBe('sk-proj-abc123456789');
    expect(normalizePastedApiKey("  'sk-ant-abc123456789'  ")).toBe('sk-ant-abc123456789');
    expect(normalizePastedApiKey('Bearer sk-or-v1-xyz123456789')).toBe('sk-or-v1-xyz123456789');
  });

  it('detects unambiguous provider prefixes without misclassifying DeepSeek sk- keys', () => {
    expect(detectProviderFromKey('sk-proj-1234567890')).toBe('openai');
    expect(detectProviderFromKey('sk-1234567890')).toBeNull();
    expect(validateKeyFormatHint('deepseek', 'sk-1234567890abcdef')).toBeNull();
    expect(detectProviderFromKey('sk-ant-api03-1234567890')).toBe('anthropic');
    expect(detectProviderFromKey('sk-or-v1-1234567890')).toBe('openrouter');
    expect(detectProviderFromKey('AIzaSy1234567890')).toBe('gemini');
    expect(detectProviderFromKey('xai-1234567890')).toBe('xai');
    expect(detectProviderFromKey('gsk_1234567890')).toBe('groq');
    expect(detectProviderFromKey('mistral-unknown-1234')).toBeNull();
  });

  it('validates key format hints before hitting the server', () => {
    expect(validateKeyFormatHint('openai', 'sk-proj-1234567890')).toBeNull();
    expect(validateKeyFormatHint('openai', 'sk-proj 1234567890')).toMatch(/spaces/i);
    expect(validateKeyFormatHint('openai', 'short')).toMatch(/too short/i);
    expect(validateKeyFormatHint('openai', 'sk-ant-1234567890')).toBe(
      'This looks like a key from Anthropic Console, not OpenAI Platform.',
    );
  });

  it('opens and focuses a named window at the provider Create API Key URL', () => {
    const focus = vi.fn();
    const openSpy = vi.spyOn(window, 'open').mockReturnValue({ focus } as unknown as Window);
    openProviderKeyWindow('openai');
    expect(openSpy).toHaveBeenCalledWith(
      AI_PROVIDER_KEY_GUIDES.openai.createKeyUrl,
      'linearbits_ai_key_openai',
    );
    expect(focus).toHaveBeenCalled();
    openSpy.mockRestore();
  });

  it('only takes a clipboard key that belongs to the provider being connected', () => {
    expect(apiKeyFromClipboardText(' gsk_live_1234567890abcdef ', 'groq')).toBe(
      'gsk_live_1234567890abcdef',
    );
    expect(apiKeyFromClipboardText('sk-proj-1234567890abcdefgh', 'groq')).toBeNull();
    expect(apiKeyFromClipboardText('0123456789abcdef0123456789abcdef01234567', 'groq')).toBeNull();
    expect(apiKeyFromClipboardText('AbCdEfGhIjKlMnOpQrStUvWx', 'mistral')).toBe(
      'AbCdEfGhIjKlMnOpQrStUvWx',
    );
    expect(apiKeyFromClipboardText('hello world, not a key at all', 'mistral')).toBeNull();
    expect(apiKeyFromClipboardText('short', 'mistral')).toBeNull();
  });

  it('reads the clipboard once on return, and not at all when the popup was blocked', async () => {
    const readText = vi.fn().mockResolvedValue('gsk_live_1234567890abcdef');
    vi.stubGlobal('navigator', { ...navigator, clipboard: { readText } });
    const onKey = vi.fn();
    const { result } = renderHook(() => useProviderKeyFlow(onKey));

    const blocked = vi.spyOn(window, 'open').mockReturnValue(null);
    result.current('groq');
    window.dispatchEvent(new Event('focus'));
    expect(readText).not.toHaveBeenCalled();
    blocked.mockRestore();

    const opened = vi
      .spyOn(window, 'open')
      .mockReturnValue({ focus: vi.fn() } as unknown as Window);
    result.current('groq');
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(onKey).toHaveBeenCalledWith('gsk_live_1234567890abcdef', 'groq'));
    expect(readText).toHaveBeenCalledTimes(1);
    opened.mockRestore();
    vi.unstubAllGlobals();
  });

  it('tracks the hand-off: blocked, waiting, then returned when the clipboard has no key', async () => {
    const readText = vi.fn().mockResolvedValue('not a key');
    vi.stubGlobal('navigator', { ...navigator, clipboard: { readText } });
    const { result } = renderHook(() => useProviderKeyHandoff(vi.fn()));

    const blocked = vi.spyOn(window, 'open').mockReturnValue(null);
    act(() => result.current.start('openai'));
    expect(result.current).toMatchObject({ phase: 'blocked', provider: 'openai' });
    blocked.mockRestore();

    const tab = { focus: vi.fn(), opener: window } as unknown as Window;
    const opened = vi.spyOn(window, 'open').mockReturnValue(tab);
    act(() => result.current.start('openai'));
    expect(result.current.phase).toBe('waiting');
    expect(tab.opener).toBeNull();
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    await waitFor(() => expect(result.current.phase).toBe('returned'));
    act(() => result.current.reset());
    expect(result.current.phase).toBe('idle');
    opened.mockRestore();
    vi.unstubAllGlobals();
  });
});
