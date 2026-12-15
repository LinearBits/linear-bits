// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest';
import { listFocusables } from '@linearbits/shared/ui/focusable';
import {
  closePlanPrintPreview,
  htmlForEmbeddedPreview,
  openPlanPrintPreview,
  PLAN_PRINT_PREVIEW_ID,
  planPrintDownloadName,
} from './planPrintPreview';

const PACK = `<!doctype html><html><head><title>Signal Sprint — Study plan</title></head><body>
  <div class="screen-only"><button type="button" onclick="window.print()">Print / Save as PDF</button></div>
  <h1>Signal Sprint</h1>
</body></html>`;

afterEach(() => {
  closePlanPrintPreview();
});

describe('plan print preview', () => {
  it('names the download from the document title', () => {
    expect(planPrintDownloadName(PACK)).toBe('signal-sprint-study-plan.html');
    expect(planPrintDownloadName('<html></html>')).toBe('study-pack.html');
  });

  it('strips the in-document print button from the embedded copy', () => {
    const embedded = htmlForEmbeddedPreview(PACK);
    expect(embedded).not.toContain('window.print()');
    expect(embedded).toContain('Signal Sprint');
  });

  it('keeps the downloaded html able to print and ignores presses outside the page', () => {
    const preview = openPlanPrintPreview();
    const overlay = document.getElementById(PLAN_PRINT_PREVIEW_ID);
    expect(overlay?.getAttribute('role')).toBe('dialog');

    const reachedDocument = { value: false };
    const onDocument = () => {
      reachedDocument.value = true;
    };
    document.addEventListener('pointerdown', onDocument);
    overlay?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    document.removeEventListener('pointerdown', onDocument);
    expect(reachedDocument.value).toBe(false);

    expect(preview.write(PACK)).toBe(true);
    const frame = overlay?.querySelector('iframe');
    expect(frame?.srcdoc).not.toContain('window.print()');
    expect(frame?.srcdoc).toContain('<h1>Signal Sprint</h1>');

    preview.close();
    expect(preview.closed).toBe(true);
    expect(preview.write(PACK)).toBe(false);
    expect(document.getElementById(PLAN_PRINT_PREVIEW_ID)).toBeNull();
  });

  it('wraps Tab when focus rests on a non-tab-stop at the edge of the preview', () => {
    openPlanPrintPreview();
    const overlay = document.getElementById(PLAN_PRINT_PREVIEW_ID)!;
    const stops = listFocusables(overlay);
    expect(stops.length).toBeGreaterThan(0);
    const tail = document.createElement('div');
    tail.tabIndex = -1;
    overlay.appendChild(tail);
    tail.focus();

    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(stops[0]);

    stops[0]!.focus();
    const inner = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(inner);
    expect(inner.defaultPrevented).toBe(stops.length === 1);
  });
});
