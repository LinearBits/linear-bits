import type { Rect } from './ideaBoardGeometry';

const PADDING = 48;
/** Keeps a huge board's PNG under typical canvas limits. */
const MAX_EDGE = 8000;
/**
 * And its area: Safari (and every iOS browser) refuses a canvas over ~16.7 MP,
 * so an 8000 × 8000 board at 2× drew nothing and downloaded nothing.
 */
const MAX_PIXELS = 16_000_000;

function boardFileName(title: string, extension: string): string {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'board';
  return `${slug}.${extension}`;
}

/** A slow save (a large file, Safari) still finds the blob: the URL lives a minute. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function downloadBoardMarkdown(title: string, markdown: string): void {
  downloadBlob(
    new Blob([markdown], { type: 'text/markdown;charset=utf-8' }),
    boardFileName(title, 'md'),
  );
}

/**
 * Render the board world to a PNG (React Flow's "download image" example):
 * the world layer is re-framed to the content bounds at 1:1 so the image is
 * the whole board, not just what is on screen. Editor chrome is filtered out.
 */
export async function downloadBoardImage(
  world: HTMLElement,
  bounds: Rect,
  title: string,
  background: string,
): Promise<void> {
  const fullWidth = bounds.width + PADDING * 2;
  const fullHeight = bounds.height + PADDING * 2;
  // A board bigger than the cap is scaled down to fit, not cropped at the cap.
  const scale = Math.min(1, MAX_EDGE / fullWidth, MAX_EDGE / fullHeight);
  const width = Math.min(MAX_EDGE, Math.ceil(fullWidth * scale));
  const height = Math.min(MAX_EDGE, Math.ceil(fullHeight * scale));
  const { toBlob } = await import('html-to-image');
  const blob = await toBlob(world, {
    width,
    height,
    backgroundColor: background,
    pixelRatio: Math.min(
      2,
      MAX_EDGE / Math.max(width, height),
      Math.sqrt(MAX_PIXELS / (width * height)),
    ),
    cacheBust: true,
    style: {
      transform: `translate(${(PADDING - bounds.x) * scale}px, ${(PADDING - bounds.y) * scale}px) scale(${scale})`,
      width: `${width}px`,
      height: `${height}px`,
    },
    // Editor chrome, and anything from this browser's local layer (private and host-only cards).
    filter: (node) =>
      !(node instanceof Element) ||
      !node.matches(
        '.idea-board__node-top-panel, .idea-board__section-top-panel, .idea-board__peer-cursor, .idea-board__peer-pointer, .idea-board__handle, .idea-link-toolbar, .idea-board__link-end, .idea-collab__mark, .idea-collab__pin, .idea-collab__reaction, .idea-collab__laser-svg, [data-board-layer]',
      ),
  });
  // A canvas the browser would not draw comes back empty: say so, not nothing.
  if (!blob) throw new Error('The board image could not be drawn');
  downloadBlob(blob, boardFileName(title, 'png'));
}
