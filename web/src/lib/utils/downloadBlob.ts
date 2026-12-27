/**
 * Save a blob as a file. The object URL outlives the click: revoking it in the
 * same task can cancel the download in Firefox and Safari.
 */
export function downloadBlob(filename: string, blob: Blob, revokeDelayMs = 1000): void {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  try {
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
  } finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), revokeDelayMs);
  }
}

/** Save UTF-8 text as a file using the shared deferred-revoke download path. */
export function downloadText(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8',
  revokeDelayMs = 1000,
): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
  downloadBlob(filename, new Blob([content], { type: mimeType }), revokeDelayMs);
}

/** Save a value formatted as pretty-printed JSON. */
export function downloadJson(filename: string, data: unknown, revokeDelayMs = 1000): void {
  downloadText(filename, JSON.stringify(data, null, 2), 'application/json', revokeDelayMs);
}
