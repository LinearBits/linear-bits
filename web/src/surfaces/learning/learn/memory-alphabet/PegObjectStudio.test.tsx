// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PegObjectStudio } from './PegObjectStudio';
import { pegById } from './pegs';
import { serializePegSvg } from './pegSvgExport';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('large SVG object studio', () => {
  it('zooms and isolates the object while retaining its own SVG', () => {
    const { container } = render(<PegObjectStudio option={pegById('z')!.options[0]!} />);
    fireEvent.click(container.querySelector('summary')!);
    fireEvent.change(screen.getByLabelText('SVG zoom'), { target: { value: '360' } });
    expect(container.querySelector('.peg-object-picture')?.getAttribute('style')).toContain(
      '360px',
    );
    fireEvent.click(screen.getByLabelText('Object only'));
    expect(container.querySelector('.peg-art__scene')).toBeNull();
    expect(container.querySelector('.peg-art__subject')).toBeTruthy();
  });
  it('copies a standalone SVG and reports clipboard failure', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const drawImage = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 1440, height: 949, close: vi.fn() }),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,Y2FzdA==',
    );
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['canonical character'], { type: 'image/webp' }),
      }),
    );
    const { container } = render(<PegObjectStudio option={pegById('z')!.options[0]!} />);
    fireEvent.click(container.querySelector('summary')!);
    fireEvent.click(screen.getByText('Copy SVG'));
    await waitFor(() => expect(screen.getByText('SVG copied.')).toBeTruthy());
    const source = writeText.mock.calls[0]![0] as string;
    expect(source).toContain('viewBox="0 0 1376 768"');
    expect(source).toContain('data-memory-scene="z-zap"');
    expect(source).toContain('href="data:image/png;base64,');
    expect(drawImage.mock.calls[0]!.slice(1)).toEqual([0, 0, 1440, 949, 0, 0, 1440, 949]);
    expect(source).toContain('width="1376" height="768"');
    expect(source).not.toContain('href="/src/');
    expect(source).toContain('width="1024"');
    expect(source).toContain('<title>Zigzag bridge</title>');
    expect(source).not.toContain('class=');
    writeText.mockRejectedValue(new Error('Clipboard denied'));
    fireEvent.click(screen.getByText('Copy SVG'));
    await waitFor(() =>
      expect(screen.getByText('Could not export. Please try again.')).toBeTruthy(),
    );
    vi.unstubAllGlobals();
  });
  it('escapes object names as XML text and does not export an emoji as an unrelated SVG', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    expect(await serializePegSvg(svg, '<script>alert(1)</script>')).toContain('&lt;script&gt;');
    const { container } = render(
      <PegObjectStudio option={{ ...pegById('a')!.options[0]!, name: 'My coffee', emoji: '☕' }} />,
    );
    fireEvent.click(container.querySelector('summary')!);
    expect((screen.getByText('Download SVG').closest('button') as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
  it('does not report a successful export when a character cannot load', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['fallback page'], { type: 'text/html' }),
      }),
    );
    const writeText = vi.fn();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const { container } = render(<PegObjectStudio option={pegById('z')!.options[0]!} />);
    fireEvent.click(container.querySelector('summary')!);
    fireEvent.click(screen.getByText('Copy SVG'));
    await waitFor(() =>
      expect(screen.getByText('Could not export. Please try again.')).toBeTruthy(),
    );
    expect(writeText).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Object only'));
    fireEvent.click(screen.getByText('Copy SVG'));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0]![0]).not.toContain('<image');
  });
});
