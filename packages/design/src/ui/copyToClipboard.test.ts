import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyToClipboard } from './copyToClipboard';

describe('copyToClipboard', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  afterEach(() => {
    vi.restoreAllMocks();
    if (original) Object.defineProperty(globalThis, 'navigator', original);
  });

  it('writes string values synchronously and invokes onSuccess callback', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { clipboard: { writeText } },
    });
    const onSuccess = vi.fn();
    copyToClipboard('hello', onSuccess);
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith('hello');
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('calls onError when clipboard API is unavailable', () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {},
    });
    const onError = vi.fn();
    copyToClipboard('hello', { onError });
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
