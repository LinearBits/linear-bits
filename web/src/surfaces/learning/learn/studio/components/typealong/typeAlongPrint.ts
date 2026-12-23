/**
 * Printable offline pack for a problem's reference solution(s) — every language
 * variant Type-along can drill. Previewed in-page; download HTML to print from a
 * real browser (iframe/window.print crashes Cursor's embedded browser).
 */
import { listFocusables, tabWrapTarget } from '@linearbits/shared/ui/focusable';
import type { CodeVariant } from '@/domain/learn/codeVariants';
import { escapePlanPrintHtml } from '@/surfaces/learning/learn/plans/planPrintHtml';
import { htmlForEmbeddedPreview } from '@/surfaces/learning/learn/plans/planPrintPreview';
import { countLabel } from '@/lib/utils/plural';

export interface PrintableCodePack {
  title: string;
  difficulty?: string | undefined;
  variants: readonly CodeVariant[];
}

const OVERLAY_ID = 'tal-print-overlay';

function printStyles(): string {
  return `<style>
    @page { size: letter; margin: 0.55in; }
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #172033; background: #fff; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 10.5pt; line-height: 1.45; }
    h1, h2, p { margin: 0; }
    .screen-only { position: sticky; top: 0; z-index: 2; display: flex; justify-content: flex-end; padding: 12px 0; background: rgba(255,255,255,.94); border-bottom: 1px solid #d7deea; }
    .screen-only button { border: 0; border-radius: 8px; padding: 9px 14px; background: #2739bf; color: white; font: inherit; font-weight: 700; cursor: pointer; }
    .cover { padding: 5px 0 16px; border-bottom: 2px solid #2739bf; margin-bottom: 18px; }
    .eyebrow { color: #536178; font-size: 8.5pt; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
    .cover h1 { margin-top: 6px; font-size: 24pt; letter-spacing: -.035em; line-height: 1.1; }
    .meta { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; color: #46556c; font-size: 9pt; }
    .meta span { border: 1px solid #d7deea; border-radius: 999px; padding: 2px 8px; }
    .variant { break-inside: avoid; padding: 14px 0 18px; border-bottom: 1px solid #e4e8f0; }
    .variant:last-child { border-bottom: 0; }
    .variant-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 8px; }
    .variant-heading h2 { font-size: 12pt; letter-spacing: -.01em; }
    .lang { color: #3949b6; font-size: 8.5pt; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
    pre { overflow: hidden; margin: 0; padding: 12px 13px; border-radius: 8px; background: #111827; color: #e8edf6; white-space: pre-wrap; font: 8.4pt/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .empty { margin-top: 12px; padding: 12px; border: 1px dashed #aeb9cc; border-radius: 8px; color: #536178; font-size: 9.5pt; }
    @media print { .screen-only { display: none; } }
  </style>`;
}

function variantLabel(variant: CodeVariant): string {
  const lang = variant.lang?.trim();
  const file = variant.file?.trim();
  if (lang && file) return `${lang} · ${file}`;
  return lang || file || 'Reference';
}

/** Safe download basename for the offline HTML pack. */
export function offlineCodeFilename(title: string): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'solution'}-offline-code.html`;
}

/** Build a paper-friendly document with every offline language variant. */
export function buildTypeAlongPrintHtml(pack: PrintableCodePack): string {
  const title = pack.title.trim() || 'Solution';
  const body =
    pack.variants.length === 0
      ? '<p class="empty">No offline reference code is available for this problem.</p>'
      : pack.variants
          .map(
            (variant) => `<article class="variant">
    <div class="variant-heading">
      <h2>${escapePlanPrintHtml(variantLabel(variant))}</h2>
      ${variant.lang ? `<span class="lang">${escapePlanPrintHtml(variant.lang)}</span>` : ''}
    </div>
    <pre><code>${escapePlanPrintHtml(variant.text)}</code></pre>
  </article>`,
          )
          .join('');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapePlanPrintHtml(title)} — Offline code</title>${printStyles()}</head>
<body>
  <div class="screen-only"><button type="button" onclick="window.print()">Print / Save as PDF</button></div>
  <header class="cover">
    <p class="eyebrow">LinearBits · offline code</p>
    <h1>${escapePlanPrintHtml(title)}</h1>
    <div class="meta">
      ${pack.difficulty ? `<span>${escapePlanPrintHtml(pack.difficulty)}</span>` : ''}
      <span>${countLabel(pack.variants.length, 'language')}</span>
    </div>
  </header>
  <main>${body}</main>
</body></html>`;
}

/** Download the offline HTML pack (open the file in Chrome/Safari to print). */
export function downloadTypeAlongPrint(pack: PrintableCodePack): boolean {
  if (typeof document === 'undefined') return false;
  const html = buildTypeAlongPrintHtml(pack);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = offlineCodeFilename(pack.title);
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2_000);
  return true;
}

/**
 * Escape and Tab are bound on `document`, so closing has to unbind them —
 * removing the node alone would leave a live handler for every preview ever
 * opened, each holding its overlay's closure. The same teardown hands focus
 * back to whatever opened the preview.
 */
const DETACH_PRINT_OVERLAY = Symbol('typealong-print-overlay-detach');
type PrintOverlayElement = HTMLDivElement & { [DETACH_PRINT_OVERLAY]?: () => void };

function closePrintOverlay(): void {
  const existing = document.getElementById(OVERLAY_ID) as PrintOverlayElement | null;
  if (!existing) return;
  const detach = existing[DETACH_PRINT_OVERLAY];
  delete existing[DETACH_PRINT_OVERLAY];
  existing.remove();
  detach?.();
}

/**
 * Show an in-page preview and download HTML for printing outside Cursor.
 * Never calls window.print() here — that tears down Cursor's embedded browser.
 */
export function openTypeAlongPrint(pack: PrintableCodePack): boolean {
  if (typeof document === 'undefined') return false;

  closePrintOverlay();

  // Taken after the close above: reopening over a live preview has just handed
  // focus back to the real opener, which is the one to return to.
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const overlay = document.createElement('div') as PrintOverlayElement;
  overlay.id = OVERLAY_ID;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Offline code print preview');
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '99999',
    display: 'flex',
    flexDirection: 'column',
    background: '#ffffff',
  });

  const bar = document.createElement('div');
  Object.assign(bar.style, {
    display: 'flex',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 14px',
    borderBottom: '1px solid #d7deea',
    background: 'rgba(255,255,255,0.96)',
  });

  const downloadBtn = document.createElement('button');
  downloadBtn.type = 'button';
  downloadBtn.textContent = 'Download HTML to print';
  Object.assign(downloadBtn.style, {
    border: '0',
    borderRadius: '8px',
    padding: '9px 14px',
    background: '#2739bf',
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

  const iframe = document.createElement('iframe');
  iframe.title = 'Offline code';
  iframe.setAttribute('sandbox', 'allow-same-origin allow-modals');
  // The pack's own Print button calls window.print(), which tears down the
  // embedded browser this preview exists for. The downloaded file keeps it.
  iframe.srcdoc = htmlForEmbeddedPreview(buildTypeAlongPrintHtml(pack));
  Object.assign(iframe.style, {
    flex: '1',
    width: '100%',
    border: '0',
    background: '#fff',
  });

  // `aria-modal` tells assistive tech the page behind is out of reach, so Tab
  // has to stay inside the preview too. This is the imperative twin of
  // `useFocusTrap` (a hook cannot run here), on the same shared notion of what
  // can take focus.
  const onKey = (event: KeyboardEvent) => {
    if (!overlay.isConnected) {
      const detach = overlay[DETACH_PRINT_OVERLAY];
      delete overlay[DETACH_PRINT_OVERLAY];
      detach?.();
      return;
    }
    if (event.key === 'Escape') {
      closePrintOverlay();
      return;
    }
    if (event.key !== 'Tab') return;
    const stops = listFocusables(overlay);
    if (stops.length === 0) {
      event.preventDefault();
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
      target.focus();
    }
  };

  downloadBtn.addEventListener('click', () => {
    downloadTypeAlongPrint(pack);
  });
  closeBtn.addEventListener('click', () => closePrintOverlay());
  const attachFrameKey = () => {
    try {
      iframe.contentWindow?.addEventListener('keydown', onKey);
    } catch {
      // Ignore cross-origin frame access errors if any.
    }
  };
  iframe.addEventListener('load', attachFrameKey);
  document.addEventListener('keydown', onKey);
  overlay[DETACH_PRINT_OVERLAY] = () => {
    iframe.removeEventListener('load', attachFrameKey);
    try {
      iframe.contentWindow?.removeEventListener('keydown', onKey);
    } catch {
      // Ignore cross-origin frame access errors if any.
    }
    document.removeEventListener('keydown', onKey);
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
  };

  bar.append(downloadBtn, closeBtn);
  overlay.append(bar, iframe);
  document.body.appendChild(overlay);
  downloadBtn.focus();
  return true;
}
