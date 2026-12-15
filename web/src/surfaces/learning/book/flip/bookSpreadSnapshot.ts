import type { BookTurnDirection } from '@/store/study/bookTurnStore';

/** Full-spread PNG used to crop left/right leaf faces during a page turn. */
export type BookSpreadSnapshot = {
  dataUrl: string;
  width: number;
  height: number;
};

export type BookFlipFaceHalf = 'left' | 'right';

export type BookFlipFaces = {
  front: BookFlipFaceHalf;
  back: BookFlipFaceHalf;
  /** Outgoing spread for the front face; incoming for the back face. */
  frontSrc: string | null;
  backSrc: string | null;
};

export const MAX_BOOK_SPREAD_CAPTURE_NODES = 250;

/** Which half of a full-spread image each flip face shows. */
export function flipFaceHalves(direction: BookTurnDirection): {
  front: BookFlipFaceHalf;
  back: BookFlipFaceHalf;
} {
  // next: turn the right leaf left → front = old right, back = new left
  // prev: turn the left leaf right → front = old left, back = new right
  return direction === 'next' ? { front: 'right', back: 'left' } : { front: 'left', back: 'right' };
}

export function buildFlipFaces(
  direction: BookTurnDirection,
  outgoing: BookSpreadSnapshot | null,
  incoming: BookSpreadSnapshot | null,
): BookFlipFaces {
  const halves = flipFaceHalves(direction);
  return {
    ...halves,
    frontSrc: outgoing?.dataUrl ?? null,
    backSrc: incoming?.dataUrl ?? null,
  };
}

/** CSS background crop for a half of a full-spread image. */
export function faceBackgroundStyle(
  dataUrl: string | null,
  half: BookFlipFaceHalf,
): { backgroundImage?: string; backgroundSize?: string; backgroundPosition?: string } {
  if (!dataUrl) return {};
  return {
    backgroundImage: `url("${dataUrl}")`,
    backgroundSize: '200% 100%',
    backgroundPosition: half === 'left' ? 'left center' : 'right center',
  };
}

function shouldSkipCaptureNode(node: Node): boolean {
  if (!(node instanceof HTMLElement)) return false;
  return (
    node.classList.contains('overview-book-flip') ||
    node.classList.contains('overview-book-freeze') ||
    node.closest('.overview-book-flip') != null ||
    node.closest('.overview-book-freeze') != null
  );
}

/** Capture the open-book pages element as a PNG data URL. */
export async function captureBookSpread(element: HTMLElement): Promise<BookSpreadSnapshot | null> {
  try {
    const rect = element.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) return null;
    // html-to-image synchronously clones computed style for every descendant.
    // Code-heavy problem books can exceed a thousand nodes and otherwise block
    // the main thread for close to a second just to decorate a page turn.
    if (element.getElementsByTagName('*').length > MAX_BOOK_SPREAD_CAPTURE_NODES) return null;
    const { toPng } = await import('html-to-image');
    const dataUrl = await toPng(element, {
      pixelRatio: 1,
      // No cacheBust: the spread's only images are versioned twemoji URLs served with
      // `Access-Control-Allow-Origin: *`, so a cached copy passes html-to-image's CORS
      // fetch. A cross-origin image without that header would need cacheBust back.
      skipFonts: true,
      filter: (node) => !shouldSkipCaptureNode(node),
    });
    if (!dataUrl || dataUrl === 'data:,') return null;
    return {
      dataUrl,
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  } catch {
    return null;
  }
}

/** Wait for two animation frames so incoming content can paint under the freeze. */
export function waitForPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
