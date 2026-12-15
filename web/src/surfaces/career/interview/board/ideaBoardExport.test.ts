// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadBoardImage } from './ideaBoardExport';

const toBlob = vi.fn<(node: HTMLElement, options: Record<string, unknown>) => Promise<Blob | null>>(
  async () => new Blob(['png'], { type: 'image/png' }),
);
vi.mock('html-to-image', () => ({ toBlob }));

beforeEach(() => {
  toBlob.mockClear();
  URL.createObjectURL = vi.fn(() => 'blob:board');
  URL.revokeObjectURL = vi.fn();
});

describe('downloadBoardImage', () => {
  it('fails loudly when the browser will not draw the canvas', async () => {
    toBlob.mockResolvedValueOnce(null);
    await expect(
      downloadBoardImage(
        document.createElement('div'),
        { x: 0, y: 0, width: 400, height: 300 },
        'Board',
        '#fff',
      ),
    ).rejects.toThrow('could not be drawn');
  });

  it('keeps the canvas under the area mobile Safari will draw', async () => {
    await downloadBoardImage(
      document.createElement('div'),
      { x: 0, y: 0, width: 3904, height: 3904 },
      'Board',
      '#fff',
    );
    const options = toBlob.mock.calls[0]![1];
    const ratio = options.pixelRatio as number;
    const side = (options.width as number) * ratio;
    expect(side * side).toBeLessThanOrEqual(16_000_000);
  });

  it('frames a small board at 1:1', async () => {
    await downloadBoardImage(
      document.createElement('div'),
      { x: 100, y: 50, width: 400, height: 300 },
      'Board',
      '#fff',
    );
    const options = toBlob.mock.calls[0]![1];
    expect(options.width).toBe(496);
    expect(options.height).toBe(396);
    expect((options.style as { transform: string }).transform).toBe(
      'translate(-52px, -2px) scale(1)',
    );
  });

  it('scales a board wider than the cap down to fit instead of cropping it', async () => {
    await downloadBoardImage(
      document.createElement('div'),
      { x: 0, y: 0, width: 15_904, height: 904 },
      'Board',
      '#fff',
    );
    const options = toBlob.mock.calls[0]![1];
    expect(options.width).toBe(8000);
    expect(options.height).toBe(500);
    expect((options.style as { transform: string }).transform).toBe(
      'translate(24px, 24px) scale(0.5)',
    );
  });
});
