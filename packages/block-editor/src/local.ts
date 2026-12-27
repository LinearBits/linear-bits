import DOMPurify from 'dompurify';
import { pushAppToast } from './toast';

export function sanitizeHtml(html: string, relaxed = false): string {
  if (!html) return '';
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['strong', 'em', 'code', 'br', 'p', 'span', 'sup', 'sub'],
    ALLOWED_ATTR: relaxed ? ['class'] : [],
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover'],
  });
}

/** A typed link as an absolute http(s) or mailto: URL, or null; a bare host gets https. */
export function toLinkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // `localhost:5173/x` and `example.com:8080` name a port, not a scheme; a bare
  // address is an email, which `https://` would have turned into a login on a host.
  const hostPort = /^(?:localhost|[a-z\d-]+(?:\.[a-z\d-]+)+):\d+(?:[/?#]|$)/i.test(trimmed);
  const candidate =
    !hostPort && /^[a-z][a-z\d+.-]*:/i.test(trimmed)
      ? trimmed
      : /^[^\s/@:]+@[^\s/@:]+\.[^\s/@:]+$/.test(trimmed)
        ? `mailto:${trimmed}`
        : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    return ['http:', 'https:', 'mailto:'].includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
}

/** A typed link as an absolute http(s) URL, or null after telling the writer why it was refused. */
export function toWebUrlOrWarn(raw: string): string | null {
  if (!raw.trim()) return null;
  const url = toLinkUrl(raw);
  if (url && !url.startsWith('mailto:')) return url;
  pushAppToast('That is not a web link. Paste an address such as https://example.com.', 'bad');
  return null;
}

/**
 * Uploads are inlined as data: URLs and saved with the note in localStorage,
 * which every store on the origin shares (~5 MB). One phone photo used to fill
 * it, and from then on no note, draft or progress write on the device landed.
 */
export const MAX_EMBED_FILE_BYTES = 1024 * 1024;

export function readFileAsDataUrl(file: File): Promise<string> {
  if (file.size > MAX_EMBED_FILE_BYTES) {
    pushAppToast('That file is over 1 MB, too large to keep in a note. Link to it instead.', 'bad');
    return Promise.reject(new Error('File too large to embed'));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const fail = (error: Error) => {
      pushAppToast('That file could not be read. Try choosing it again.', 'bad');
      reject(error);
    };
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else fail(new Error('Could not read file'));
    };
    reader.onerror = () => fail(reader.error ?? new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}
