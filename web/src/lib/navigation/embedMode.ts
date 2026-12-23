/**
 * Embed URL detection (lib layer — store/shell may import).
 * Share URL builders stay in `shell/canvas/embedCanvas.ts`.
 */

export function isEmbedCanvasEnabled(): boolean {
  return true;
}

function searchParams(): URLSearchParams | null {
  if (typeof location === 'undefined') return null;
  return new URLSearchParams(location.search);
}

/** True for explicit enable values; false for missing/0/false/off/no. */
function truthyFlag(raw: string | null): boolean {
  if (raw == null) return false;
  const value = raw.trim().toLowerCase();
  if (value === '' || value === '0' || value === 'false' || value === 'off' || value === 'no') {
    return false;
  }
  return true;
}

/** True when the URL requests embed chrome (hide shell chrome). */
export function isEmbedMode(): boolean {
  if (!isEmbedCanvasEnabled()) return false;
  const params = searchParams();
  if (!params || !params.has('embed')) return false;
  return truthyFlag(params.get('embed'));
}

/** True when the URL requests a mutation-locked canvas. */
export function isEmbedReadOnly(): boolean {
  if (!isEmbedCanvasEnabled()) return false;
  const params = searchParams();
  if (!params) return false;
  if (params.has('ro')) return truthyFlag(params.get('ro'));
  return isEmbedMode();
}
