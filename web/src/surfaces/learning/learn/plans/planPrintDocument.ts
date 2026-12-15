const PRINT_ROOT_ID = 'linear-print-root';
const PRINT_GEN = '__linearPlanPrintGen';

function withPrintRoot(html: string): string {
  if (html.includes(`id="${PRINT_ROOT_ID}"`)) return html;
  return html.replace('<body', `<body id="${PRINT_ROOT_ID}"`);
}

function generationOf(popup: Window): number {
  return (popup as unknown as Record<string, number>)[PRINT_GEN] ?? 0;
}

function commit(popup: Window, html: string): boolean {
  try {
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    return true;
  } catch {
    return false;
  }
}

/** True when the pack is in the document, false when it is missing, null when unreadable. */
function hasPrintRoot(popup: Window): boolean | null {
  try {
    if (typeof popup.document?.getElementById !== 'function') return null;
    return popup.document.getElementById(PRINT_ROOT_ID) != null;
  } catch {
    return null;
  }
}

/**
 * Popups are safe only in a top-level browser tab we can actually write.
 *
 * A framed host (the VS Code simple browser) treats `window.open` as a
 * navigation of this page: blank document, then a reload. Cursor's own
 * browser is top-level, but `window.open` still creates an empty tab and
 * returns null, so the pack never lands and the tab stays blank.
 */
export function planPrintHostAllowsPopup(target: Window = window): boolean {
  try {
    if (target.self !== target.top) return false;
    if (target.frameElement) return false;
    if ((target.navigator?.userAgent ?? '').includes('Cursor/')) return false;
  } catch {
    return false;
  }
  return true;
}

/**
 * Put a print document into a window opened during the click.
 *
 * Navigating that window with `location.replace(blob:)` leaves a blank tab
 * and reloads the opener (Cross-Origin-Opener-Policy treats the blob as a
 * new origin). `document.write` in the same turn as `window.open` is discarded
 * when about:blank finishes loading. Write into the document, and write again
 * after that load if it cleared the page.
 */
export function writePlanPrintDocument(popup: Window, html: string): boolean {
  if (popup.closed || (typeof window !== 'undefined' && popup === window)) return false;
  const marked = withPrintRoot(html);
  const generation = generationOf(popup) + 1;
  (popup as unknown as Record<string, number>)[PRINT_GEN] = generation;
  const stillCurrent = () =>
    !popup.closed &&
    (typeof window === 'undefined' || popup !== window) &&
    generationOf(popup) === generation;

  const apply = (): boolean => {
    if (!stillCurrent()) return false;
    return commit(popup, marked);
  };

  let blank = false;
  let loading = false;
  try {
    const href = popup.location?.href ?? '';
    blank = href === '' || href === 'about:blank' || href.startsWith('about:blank#');
    loading = popup.document.readyState != null && popup.document.readyState !== 'complete';
  } catch {
    return apply();
  }

  const restoreIfCleared = () => {
    if (!stillCurrent()) return;
    // Only rewrite a document we can see is empty. An unreadable document
    // (or a test double without getElementById) must not be written twice.
    if (hasPrintRoot(popup) !== false) return;
    apply();
  };

  if (blank && loading) {
    try {
      popup.addEventListener('load', restoreIfCleared, { once: true });
    } catch {
      return apply();
    }
    // about:blank does not always fire load.
    setTimeout(restoreIfCleared, 60);
    return true;
  }

  if (!apply()) return false;

  if (blank) {
    try {
      popup.addEventListener('load', restoreIfCleared, { once: true });
    } catch {
      // The write already landed.
    }
    setTimeout(restoreIfCleared, 0);
    setTimeout(restoreIfCleared, 50);
  }
  return true;
}
