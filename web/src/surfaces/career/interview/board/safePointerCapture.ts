/**
 * Safe pointer capture helpers.
 * Calling setPointerCapture/releasePointerCapture throws DOMException in W3C specs
 * if the pointer is already released, disconnected, or in synthetic event/testing environments.
 */
export function safeSetPointerCapture(target: unknown, pointerId: number): void {
  try {
    if (
      target &&
      typeof target === 'object' &&
      'setPointerCapture' in target &&
      typeof (target as Element).setPointerCapture === 'function'
    ) {
      (target as Element).setPointerCapture(pointerId);
    }
  } catch {
    // Ignore InvalidPointerId, disconnected element, or synthetic mock environment
  }
}

export function safeReleasePointerCapture(target: unknown, pointerId: number): void {
  try {
    if (
      target &&
      typeof target === 'object' &&
      'releasePointerCapture' in target &&
      typeof (target as Element).releasePointerCapture === 'function'
    ) {
      (target as Element).releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore InvalidPointerId or already released capture
  }
}
