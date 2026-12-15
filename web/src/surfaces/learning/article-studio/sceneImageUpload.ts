/**
 * Browser-side preparation for a Scene Book or Article cover artwork upload.
 *
 * Learners download every plate, so the console never ships the source file
 * as-is: it scales to the house plate size (the Scene Book and memory-room
 * plates are 1672 px wide) and re-encodes as WebP, which turns a 3-5 MB PNG
 * render into roughly 100-300 KB. A browser that cannot encode WebP falls back
 * to JPEG. The server re-checks format, size and dimensions regardless.
 */

export const SCENE_IMAGE_ACCEPT = 'image/webp,image/png,image/jpeg';
const ACCEPTED_TYPES = new Set(SCENE_IMAGE_ACCEPT.split(','));
const MAX_EDGE = 1672;
const MIN_EDGE = 64;
/** Mirrors the server's cap (memory_scene_images_size_check). */
const MAX_BYTES = 6 * 1024 * 1024;
const WEBP_QUALITY = 0.86;
const JPEG_QUALITY = 0.9;

export type PreparedSceneImage = {
  blob: Blob;
  width: number;
  height: number;
};

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * The WebP without its EXIF and XMP chunks (camera, GPS), every other byte kept;
 * null when the RIFF container cannot be walked.
 */
async function stripWebpMetadata(blob: Blob): Promise<Blob | null> {
  const bytes = new Uint8Array(await new Response(blob).arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fourcc = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 12 || fourcc(0) !== 'RIFF' || fourcc(8) !== 'WEBP') return null;
  const end = Math.min(bytes.length, 8 + view.getUint32(4, true));
  const kept: Uint8Array[] = [];
  for (let offset = 12; offset < end;) {
    if (offset + 8 > end) return null;
    const tag = fourcc(offset);
    const size = view.getUint32(offset + 4, true);
    // Chunks are padded to an even length.
    const next = offset + 8 + size + (size & 1);
    if (offset + 8 + size > end) return null;
    if (tag !== 'EXIF' && tag !== 'XMP ') {
      const chunk = bytes.slice(offset, Math.min(next, end));
      // VP8X flags announce the dropped chunks: clear EXIF (0x08) and XMP (0x04).
      if (tag === 'VP8X' && size > 0) chunk[8] = chunk[8]! & ~0x0c;
      kept.push(chunk);
    }
    offset = next;
  }
  const body = kept.reduce((total, chunk) => total + chunk.length, 4);
  const out = new Uint8Array(8 + body);
  out.set(bytes.subarray(0, 12));
  new DataView(out.buffer).setUint32(4, body, true);
  let at = 12;
  for (const chunk of kept) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return new Blob([out], { type: 'image/webp' });
}

export async function prepareSceneImageUpload(file: File): Promise<PreparedSceneImage> {
  if (!ACCEPTED_TYPES.has(file.type)) {
    throw new Error('Choose a WebP, PNG, or JPEG image.');
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('That file could not be read as an image.');
  }
  try {
    const { width, height } = bitmap;
    if (width < MIN_EDGE || height < MIN_EDGE) {
      throw new Error(
        `Scene images must be at least ${MIN_EDGE} px on each side (this one is ${width}×${height}).`,
      );
    }
    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    // Already a right-sized WebP: re-encoding would only lose quality, so only
    // its metadata goes. A container that cannot be walked is re-encoded below.
    if (file.type === 'image/webp' && scale === 1 && file.size <= MAX_BYTES) {
      const stripped = await stripWebpMetadata(file);
      if (stripped) return { blob: stripped, width, height };
    }
    const outWidth = Math.max(1, Math.round(width * scale));
    const outHeight = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = outWidth;
    canvas.height = outHeight;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot prepare images for upload.');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, outWidth, outHeight);
    let blob = await encode(canvas, 'image/webp', WEBP_QUALITY);
    // Safari hands back a PNG when it cannot encode the requested type.
    if (!blob || blob.type !== 'image/webp') {
      blob = await encode(canvas, 'image/jpeg', JPEG_QUALITY);
    }
    if (!blob) throw new Error('The image could not be converted for upload.');
    if (blob.size > MAX_BYTES) throw new Error('The converted image is still larger than 6 MB.');
    return { blob, width: outWidth, height: outHeight };
  } finally {
    bitmap.close();
  }
}

/** The label the picker shows: the file's name with the extension the upload really has. */
export function sceneImageUploadName(file: File, blob: Blob): string {
  const base = file.name.replace(/\.[^.]+$/, '').trim() || 'scene-image';
  const extension = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  return `${base}.${extension}`;
}
