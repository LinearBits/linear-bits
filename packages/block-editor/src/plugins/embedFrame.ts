import { safeSrc } from '../internal/safeUrl';

/** Sandbox for a page a collaborator linked into a shared note. */
export const UNTRUSTED_FRAME_SANDBOX = 'allow-scripts allow-same-origin allow-popups';

/**
 * The iframe source for an absolute http(s) URL a collaborator stored, or null.
 * Framed under {@link UNTRUSTED_FRAME_SANDBOX}, which is only a sandbox for
 * another origin: the app's own page would run with the viewer's session and
 * could lift the sandbox itself, so that origin is refused.
 */
export function untrustedFrameSrc(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (typeof window !== 'undefined' && parsed.origin === window.location.origin) return null;
  return parsed.href;
}

/** An image a block may draw: an uploaded raster `data:` image or an http(s)/relative URL. */
export function safeImageSrc(raw: unknown): string {
  const url = typeof raw === 'string' ? raw.trim() : '';
  return /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,/i.test(url) ? url : safeSrc(url);
}

/** Drop a local PDF object URL so replacing or deleting the block does not keep the file. */
export function revokeEmbedBlob(url: unknown): void {
  if (typeof url !== 'string' || !url.startsWith('blob:')) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    /* already revoked or not an object URL */
  }
}
