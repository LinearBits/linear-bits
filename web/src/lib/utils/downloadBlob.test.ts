/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadBlob, downloadJson, downloadText } from './downloadBlob';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('downloadBlob', () => {
  it('saves under the file name and keeps the object URL alive past the click task', () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => 'blob:file');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    downloadBlob('notes.md', new Blob(['# hi']));

    const anchor = click.mock.instances[0] as unknown as HTMLAnchorElement;
    expect(anchor.download).toBe('notes.md');
    expect(anchor.href).toBe('blob:file');
    expect(anchor.isConnected).toBe(false);
    vi.advanceTimersByTime(0);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:file');
  });

  it('honors custom revokeDelayMs for large exports', () => {
    vi.useFakeTimers();
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:big'), revokeObjectURL });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    downloadBlob('board.png', new Blob(['x']), 60_000);

    vi.advanceTimersByTime(59_999);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:big');
  });
});

describe('downloadText and downloadJson', () => {
  it('wraps text and JSON payloads in typed Blobs', async () => {
    vi.useFakeTimers();
    let captured: Blob | null = null;
    Object.assign(URL, {
      createObjectURL: vi.fn((blob: Blob) => {
        captured = blob;
        return 'blob:text';
      }),
      revokeObjectURL: vi.fn(),
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    downloadText('a.md', '# hi', 'text/markdown');
    expect((click.mock.instances[0] as unknown as HTMLAnchorElement).download).toBe('a.md');
    expect(captured!.type).toBe('text/markdown');
    expect(await captured!.text()).toBe('# hi');

    downloadJson('b.json', { ok: true });
    expect((click.mock.instances[1] as unknown as HTMLAnchorElement).download).toBe('b.json');
    expect(captured!.type).toBe('application/json');
    expect(await captured!.text()).toBe('{\n  "ok": true\n}');
  });
});
