import { listFocusables, tabWrapTarget } from '@linearbits/shared/ui/focusable';

/**
 * In-page study-pack preview.
 *
 * A new tab is the usual print surface, but Cursor's embedded browser and
 * strict popup blockers refuse `window.open`. `window.print()` from this page
 * tears that embedded browser down, so the fallback is a preview plus an HTML
 * download the learner opens in Chrome or Safari.
 */

export const PLAN_PRINT_PREVIEW_ID = 'plan-print-preview';

const SCREEN_PRINT =
  /<div class="screen-only"><button type="button" onclick="window\.print\(\)">[\s\S]*?<\/button><\/div>/;

export interface PlanPrintPreview {
  readonly closed: boolean;
  /** Replace the preview document. Returns false once the preview is closed. */
  write(html: string): boolean;
  close(): void;
}

/** Drop the in-document print button so the embedded preview cannot call print. */
export function htmlForEmbeddedPreview(html: string): string {
  return html.replace(SCREEN_PRINT, '').replace(/onclick="window\.print\(\)"/g, 'disabled');
}

function documentTitleFromHtml(html: string): string {
  const raw = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? 'study-pack';
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function planPrintDownloadName(html: string): string {
  const title = documentTitleFromHtml(html);
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${slug || 'study-pack'}.html`;
}

function downloadHtml(html: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = planPrintDownloadName(html);
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2_000);
}

const DETACH_PREVIEW = Symbol('plan-print-preview-detach');
type PreviewOverlayElement = HTMLDivElement & { [DETACH_PREVIEW]?: () => void };

export function closePlanPrintPreview(): void {
  const existing = document.getElementById(PLAN_PRINT_PREVIEW_ID) as PreviewOverlayElement | null;
  if (!existing) return;
  const detach = existing[DETACH_PREVIEW];
  delete existing[DETACH_PREVIEW];
  existing.remove();
  detach?.();
}

/**
 * Open a full-page preview. A later call replaces the one already open.
 * Pointer events stop at the overlay so the print menu's outside-click
 * handler does not treat a click on the preview as leaving the plan.
 */
export function openPlanPrintPreview(): PlanPrintPreview {
  closePlanPrintPreview();

  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  let closed = false;
  let latestHtml = '';

  const overlay = document.createElement('div') as PreviewOverlayElement;
  overlay.id = PLAN_PRINT_PREVIEW_ID;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Paper study kit');
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: 'var(--z-modal, 100)',
    display: 'flex',
    flexDirection: 'column',
    background: '#e8eef5',
    color: '#172033',
  });

  const bar = document.createElement('div');
  Object.assign(bar.style, {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '10px 14px',
    borderBottom: '1px solid #d7deea',
    background: '#fff',
  });

  const copy = document.createElement('div');
  Object.assign(copy.style, { minWidth: '0', flex: '1' });
  const title = document.createElement('div');
  title.textContent = 'Paper study kit';
  Object.assign(title.style, {
    overflow: 'hidden',
    fontWeight: '700',
    letterSpacing: '-0.02em',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  });
  const note = document.createElement('div');
  note.textContent = 'Download the file, then open it in Chrome or Safari to print or save a PDF.';
  Object.assign(note.style, { marginTop: '2px', color: '#536178', fontSize: '12px' });
  copy.append(title, note);

  const downloadBtn = document.createElement('button');
  downloadBtn.type = 'button';
  downloadBtn.textContent = 'Download to print';
  downloadBtn.disabled = true;
  Object.assign(downloadBtn.style, {
    border: '0',
    borderRadius: '8px',
    padding: '9px 14px',
    background: '#2436b0',
    color: '#fff',
    font: 'inherit',
    fontWeight: '700',
    cursor: 'pointer',
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = 'Close';
  Object.assign(closeBtn.style, {
    border: '1px solid #d7deea',
    borderRadius: '8px',
    padding: '9px 14px',
    background: '#fff',
    color: '#172033',
    font: 'inherit',
    fontWeight: '650',
    cursor: 'pointer',
  });

  const frame = document.createElement('iframe');
  frame.title = 'Paper study kit';
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  Object.assign(frame.style, {
    flex: '1',
    width: '100%',
    border: '0',
    background: '#e8eef5',
  });

  const preview: PlanPrintPreview = {
    get closed() {
      return closed;
    },
    write(html: string) {
      if (closed) return false;
      latestHtml = html;
      frame.srcdoc = htmlForEmbeddedPreview(html);
      const ready = html.includes('onclick="window.print()"');
      if (ready) {
        const nextTitle = documentTitleFromHtml(html).trim();
        if (nextTitle) title.textContent = nextTitle;
      }
      downloadBtn.disabled = !ready;
      downloadBtn.style.opacity = ready ? '1' : '0.45';
      downloadBtn.style.cursor = ready ? 'pointer' : 'default';
      if (ready) {
        window.setTimeout(() => {
          if (!closed) downloadBtn.focus();
        }, 0);
      }
      return true;
    },
    close() {
      if (closed) return;
      closed = true;
      const detach = overlay[DETACH_PREVIEW];
      delete overlay[DETACH_PREVIEW];
      overlay.remove();
      detach?.();
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    },
  };

  const onKey = (event: KeyboardEvent) => {
    if (closed || !overlay.isConnected) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      preview.close();
      return;
    }
    if (event.key !== 'Tab') return;
    const stops = listFocusables(overlay);
    if (stops.length === 0) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const active = document.activeElement;
    const target = overlay.contains(active)
      ? tabWrapTarget(stops, active, event.shiftKey)
      : event.shiftKey
        ? stops[stops.length - 1]!
        : stops[0]!;
    if (target) {
      event.preventDefault();
      event.stopImmediatePropagation();
      target.focus();
    }
  };

  // The print menu listens for pointerdown on document and closes when the
  // press is outside its panel. The preview is outside that panel; letting
  // the event through unmounts the print action mid-authorization and cancels
  // the pack. The press still activates the preview's own buttons.
  const stopAtPreview = (event: Event) => {
    event.stopPropagation();
  };

  downloadBtn.addEventListener('click', () => {
    if (downloadBtn.disabled || !latestHtml) return;
    downloadHtml(latestHtml);
  });
  closeBtn.addEventListener('click', () => preview.close());
  overlay.addEventListener('pointerdown', stopAtPreview);
  document.addEventListener('keydown', onKey, true);
  let frameWindow: Window | null = null;
  const attachFrameKeys = () => {
    frameWindow?.removeEventListener('keydown', onKey, true);
    frameWindow = frame.contentWindow;
    frameWindow?.addEventListener('keydown', onKey, true);
  };
  frame.addEventListener('load', attachFrameKeys);
  overlay[DETACH_PREVIEW] = () => {
    document.removeEventListener('keydown', onKey, true);
    frame.removeEventListener('load', attachFrameKeys);
    frameWindow?.removeEventListener('keydown', onKey, true);
    frameWindow = null;
    overlay.removeEventListener('pointerdown', stopAtPreview);
  };

  bar.append(copy, downloadBtn, closeBtn);
  overlay.append(bar, frame);
  document.body.appendChild(overlay);
  closeBtn.focus();
  return preview;
}
