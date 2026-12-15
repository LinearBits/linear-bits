import { IDEA_MEDIA_LIMIT } from './ideaBoardDocument';

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
/** Source files may be large: `prepareBoardImage` downscales before saving. */
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
/** Longest edge kept on the board; larger pictures are resized client-side. */
const BOARD_IMAGE_MAX_EDGE = 1600;
const FALLBACK_EDGES = [BOARD_IMAGE_MAX_EDGE, 1200, 900, 640];
const ENCODE_QUALITY = 0.85;
/** Photo formats that carry EXIF (GPS, device): always redrawn, which drops it. */
const REENCODED_TYPES = new Set(['image/jpeg', 'image/webp']);

const BOARD_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif';

export function boardImageError(file: Pick<File, 'size' | 'type'>): string | null {
  if (!IMAGE_TYPES.has(file.type)) return 'Choose a PNG, JPEG, WebP, or GIF image.';
  if (file.size > MAX_IMAGE_BYTES) return 'Choose an image no larger than 2 MB.';
  return null;
}

function readAsDataUrl(file: Blob, type: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('The image could not be read.'));
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith(`data:${type};base64,`)) {
        resolve(reader.result);
      } else {
        reject(new Error('The image could not be read.'));
      }
    };
    reader.readAsDataURL(file);
  });
}

export function readBoardImage(file: File): Promise<string> {
  const error = boardImageError(file);
  if (error) return Promise.reject(new Error(error));
  return readAsDataUrl(file, file.type);
}

/** Like `boardImageError`, for files that will be downscaled before saving. */
export function sourceImageError(file: Pick<File, 'size' | 'type'>): string | null {
  if (!IMAGE_TYPES.has(file.type)) return 'Choose a PNG, JPEG, WebP, or GIF image.';
  if (file.size > MAX_SOURCE_BYTES) return 'Choose an image no larger than 20 MB.';
  return null;
}

/** Scale `width`×`height` down (never up) so the longest edge is at most `maxEdge`. */
export function fitWithin(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number; scaled: boolean } {
  const longest = Math.max(width, height);
  if (!(longest > maxEdge))
    return { width: Math.round(width), height: Math.round(height), scaled: false };
  const ratio = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
    scaled: true,
  };
}

export interface PreparedBoardImage {
  dataUrl: string;
  width: number;
  height: number;
  /** The picture was re-encoded smaller than the original. */
  resized: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The image could not be decoded.'));
    image.src = src;
  });
}

/**
 * Encode a canvas as the smallest acceptable data URL: WebP where the
 * browser can encode it (keeps transparency), otherwise JPEG on white.
 */
function encodeCanvas(
  draw: (context: CanvasRenderingContext2D, background: string | null) => void,
  width: number,
  height: number,
  options: { preferPng?: boolean | undefined; limit: number },
): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const attempts: { type: string; quality?: number; background: string | null }[] = [
    ...(options.preferPng ? [{ type: 'image/png', background: null }] : []),
    { type: 'image/webp', quality: ENCODE_QUALITY, background: null },
    { type: 'image/jpeg', quality: ENCODE_QUALITY, background: '#ffffff' },
  ];
  for (const attempt of attempts) {
    context.clearRect(0, 0, width, height);
    draw(context, attempt.background);
    let url = '';
    try {
      url = canvas.toDataURL(attempt.type, attempt.quality);
    } catch {
      return null;
    }
    // Browsers that cannot encode a type silently fall back to PNG.
    if (!url.startsWith(`data:${attempt.type};base64,`)) continue;
    if (url.length <= options.limit) return url;
  }
  return null;
}

/**
 * Read an image file for an image card: PNGs and GIFs that already fit are
 * kept as-is (GIFs stay animated); larger ones, and every JPEG or WebP (their
 * metadata would reach every peer and export), are redrawn so the longest
 * edge is ≤1600 px and re-encoded (WebP/JPEG ~0.85) until the data URL fits
 * the board's media cap.
 */
export async function prepareBoardImage(
  file: Blob & { type: string },
  options: { maxEdge?: number | undefined; limit?: number | undefined } = {},
): Promise<PreparedBoardImage> {
  const error = sourceImageError({ type: file.type, size: file.size });
  if (error) throw new Error(error);
  const maxEdge = options.maxEdge ?? BOARD_IMAGE_MAX_EDGE;
  const limit = options.limit ?? IDEA_MEDIA_LIMIT;
  const original = await readAsDataUrl(file, file.type);
  const image = await loadImage(original);
  const naturalWidth = image.naturalWidth || image.width;
  const naturalHeight = image.naturalHeight || image.height;
  const first = fitWithin(naturalWidth, naturalHeight, maxEdge);
  if (!first.scaled && original.length <= limit && !REENCODED_TYPES.has(file.type)) {
    return { dataUrl: original, width: first.width, height: first.height, resized: false };
  }
  for (const edge of FALLBACK_EDGES.filter((value) => value <= maxEdge)) {
    const size = fitWithin(naturalWidth, naturalHeight, edge);
    const dataUrl = encodeCanvas(
      (context, background) => {
        if (background) {
          context.fillStyle = background;
          context.fillRect(0, 0, size.width, size.height);
        }
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, size.width, size.height);
      },
      size.width,
      size.height,
      { limit },
    );
    if (dataUrl)
      return {
        dataUrl,
        width: size.width,
        height: size.height,
        resized: size.scaled || original.length > limit,
      };
  }
  throw new Error('That image is too large for the board, even after resizing.');
}

/**
 * Render an SVG document to an image data URL (PNG preferred, WebP/JPEG when
 * the PNG would exceed the media cap). Throws when the canvas is tainted —
 * e.g. an SVG that references a cross-origin picture.
 */
export async function svgToImageDataUrl(
  svg: string,
  width: number,
  height: number,
  limit: number = IDEA_MEDIA_LIMIT,
): Promise<PreparedBoardImage> {
  const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const dataUrl = encodeCanvas(
    (context, background) => {
      if (background) {
        context.fillStyle = background;
        context.fillRect(0, 0, w, h);
      }
      context.drawImage(image, 0, 0, w, h);
    },
    w,
    h,
    { preferPng: true, limit },
  );
  if (!dataUrl) throw new Error('The sketch could not be rendered as an image.');
  return { dataUrl, width: w, height: h, resized: false };
}

/** Open the system file picker for one board image; resolves `null` on cancel. */
export function pickBoardImageFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = BOARD_IMAGE_ACCEPT;
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

/** `data:` URL → Blob (null when it is not base64 data). */
export function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]*)$/.exec(dataUrl);
  if (!match) return null;
  try {
    const binary = atob(match[2] ?? '');
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    return new Blob([bytes], { type: match[1] ?? 'application/octet-stream' });
  } catch {
    return null;
  }
}

/** File extension for a card's media (data URL type, or the URL's own extension). */
export function mediaExtension(media: string): string {
  const type = /^data:image\/(png|jpeg|webp|gif);/.exec(media)?.[1];
  if (type) return type === 'jpeg' ? 'jpg' : type;
  const fromPath = /\.(png|jpe?g|webp|gif|svg|avif)(?:[?#]|$)/i.exec(media)?.[1]?.toLowerCase();
  return fromPath === 'jpeg' ? 'jpg' : (fromPath ?? 'png');
}

/** Kebab-case file name from a card title. */
export function boardFileName(title: string, extension: string, fallback = 'board-image'): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `${slug || fallback}.${extension}`;
}

/**
 * Save a file: a Blob or data URL downloads directly; an http(s) URL opens
 * with a download hint (cross-origin servers may show it instead).
 */
export function downloadBoardFile(source: Blob | string, fileName: string): void {
  const link = document.createElement('a');
  let objectUrl = '';
  if (typeof source === 'string' && /^https?:\/\//.test(source)) {
    link.href = source;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  } else {
    const blob = typeof source === 'string' ? dataUrlToBlob(source) : source;
    if (!blob) return;
    objectUrl = URL.createObjectURL(blob);
    link.href = objectUrl;
  }
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  if (objectUrl) window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

/**
 * Card size that shows the whole picture: keep the card's width, set the
 * height from the image aspect plus the card chrome, and narrow the card
 * instead when that would be taller than `maxHeight`.
 */
export function fittedImageCardSize(
  card: { width: number; height: number },
  image: { width: number; height: number },
  chrome: number,
  limits: { minWidth: number; minHeight: number; maxHeight: number } = {
    minWidth: 160,
    minHeight: 120,
    maxHeight: 640,
  },
): { width: number; height: number } {
  const aspect = image.height / image.width;
  let width = card.width;
  let height = Math.round(width * aspect) + chrome;
  if (height > limits.maxHeight) {
    height = limits.maxHeight;
    width = Math.round((limits.maxHeight - chrome) / aspect);
  }
  return {
    width: Math.max(limits.minWidth, width),
    height: Math.max(limits.minHeight, Math.min(limits.maxHeight, height)),
  };
}
