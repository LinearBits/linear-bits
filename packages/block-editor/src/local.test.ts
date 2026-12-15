// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as toastBridge from './toast';
import { readFileAsDataUrl, toLinkUrl } from './local';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('readFileAsDataUrl', () => {
  it('reads a small file as a data URL', async () => {
    const url = await readFileAsDataUrl(new File(['hi'], 'a.txt', { type: 'text/plain' }));
    expect(url).toMatch(/^data:text\/plain;base64,/);
  });

  it('tells the learner when the browser cannot read the file', async () => {
    const toast = vi.spyOn(toastBridge, 'pushAppToast').mockImplementation(() => {});
    class FailingReader {
      error = new DOMException('denied', 'NotReadableError');
      result: string | null = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL() {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal('FileReader', FailingReader);

    await expect(readFileAsDataUrl(new File(['x'], 'a.png'))).rejects.toThrow('denied');
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('could not be read'), 'bad');
  });
});

describe('toLinkUrl', () => {
  it('reads host:port as a host and a bare address as an email', () => {
    expect(toLinkUrl('example.com:8080/docs')).toBe('https://example.com:8080/docs');
    expect(toLinkUrl('localhost:5173/notes')).toBe('https://localhost:5173/notes');
    expect(toLinkUrl('user@example.com')).toBe('mailto:user@example.com');
    expect(toLinkUrl('https://user@host.com/x')).toBe('https://user@host.com/x');
    expect(toLinkUrl('example.com')).toBe('https://example.com/');
    expect(toLinkUrl('javascript:alert(1)')).toBeNull();
    expect(toLinkUrl('data:text/html,x')).toBeNull();
    expect(toLinkUrl('tel:123')).toBeNull();
    expect(toLinkUrl('mailto:123@x.com')).toBe('mailto:123@x.com');
  });
});
