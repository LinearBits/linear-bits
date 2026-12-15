/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listFocusables } from '@linearbits/shared/ui/focusable';
import {
  buildTypeAlongPrintHtml,
  downloadTypeAlongPrint,
  offlineCodeFilename,
  openTypeAlongPrint,
} from './typeAlongPrint';

describe('typeAlongPrint', () => {
  afterEach(() => {
    document.getElementById('tal-print-overlay')?.remove();
    vi.restoreAllMocks();
  });

  it('includes every language variant in the printable document', () => {
    const html = buildTypeAlongPrintHtml({
      title: 'Two Sum',
      difficulty: 'Easy',
      variants: [
        { lang: 'go', file: 'solution.go', text: 'func twoSum() {}' },
        { lang: 'python', file: 'solution.py', text: 'def two_sum():\n    pass' },
      ],
    });

    expect(html).toContain('Two Sum');
    expect(html).toContain('Easy');
    expect(html).toContain('2 languages');
    expect(html).toContain('go · solution.go');
    expect(html).toContain('python · solution.py');
    expect(html).toContain('func twoSum() {}');
    expect(html).toContain('def two_sum():');
  });

  it('escapes HTML in titles and code', () => {
    const html = buildTypeAlongPrintHtml({
      title: '<script>alert(1)</script>',
      variants: [{ lang: 'go', text: 'a < b && c > d' }],
    });

    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('a &lt; b &amp;&amp; c &gt; d');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('builds a safe download filename', () => {
    expect(offlineCodeFilename('Two Sum')).toBe('two-sum-offline-code.html');
  });

  it('opens an in-page preview with a download action', () => {
    const open = vi.spyOn(window, 'open');

    expect(
      openTypeAlongPrint({
        title: 'Two Sum',
        variants: [{ lang: 'go', text: 'func twoSum() {}' }],
      }),
    ).toBe(true);

    expect(open).not.toHaveBeenCalled();
    const overlay = document.getElementById('tal-print-overlay');
    expect(overlay?.textContent).toContain('Download HTML to print');
    expect(overlay?.querySelector('iframe')?.getAttribute('srcdoc')).toContain('func twoSum() {}');
  });

  it('leaves the print button out of the embedded preview, not out of the download', () => {
    const pack = { title: 'Two Sum', variants: [{ lang: 'go', text: 'func twoSum() {}' }] };
    expect(buildTypeAlongPrintHtml(pack)).toContain('onclick="window.print()"');

    openTypeAlongPrint(pack);
    const srcdoc =
      document
        .getElementById('tal-print-overlay')
        ?.querySelector('iframe')
        ?.getAttribute('srcdoc') ?? '';
    expect(srcdoc).toContain('func twoSum() {}');
    expect(srcdoc).not.toContain('window.print()');
  });

  it('unbinds the previous preview\u2019s Escape handler when reopened', () => {
    const pack = { title: 'Two Sum', variants: [{ lang: 'go', text: 'func twoSum() {}' }] };
    // An earlier spec may have removed the overlay node behind the module's
    // back; close through the real path first so the count starts from nothing.
    openTypeAlongPrint(pack);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    const added = vi.spyOn(document, 'addEventListener');
    const removed = vi.spyOn(document, 'removeEventListener');

    openTypeAlongPrint(pack);
    openTypeAlongPrint(pack);
    openTypeAlongPrint(pack);

    const bound = () =>
      added.mock.calls.filter(([type]) => type === 'keydown').length -
      removed.mock.calls.filter(([type]) => type === 'keydown').length;

    // Three opens, two of them replacing a live overlay: exactly one handler is
    // bound, rather than one per preview ever opened.
    expect(added.mock.calls.filter(([type]) => type === 'keydown')).toHaveLength(3);
    expect(bound()).toBe(1);

    // And closing the last one leaves nothing bound.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.getElementById('tal-print-overlay')).toBeNull();
    expect(bound()).toBe(0);
  });

  it('downloads an HTML file for offline printing', () => {
    const click = vi.fn();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:download');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    const realCreate = Document.prototype.createElement;
    vi.spyOn(document, 'createElement').mockImplementation(function (
      this: Document,
      tagName: string,
      options?: ElementCreationOptions,
    ) {
      const el = realCreate.call(this, tagName, options);
      if (tagName === 'a') Object.defineProperty(el, 'click', { value: click });
      return el;
    });

    expect(
      downloadTypeAlongPrint({
        title: 'Two Sum',
        variants: [{ lang: 'go', text: 'func twoSum() {}' }],
      }),
    ).toBe(true);

    expect(click).toHaveBeenCalledOnce();
  });
});

// The preview says `aria-modal`, which promises the page behind it is out of
// reach. Keyboard focus has to keep that promise, and hand itself back after.
describe('typeAlongPrint preview focus', () => {
  const pack = { title: 'Two Sum', variants: [{ lang: 'go', text: 'func twoSum() {}' }] };
  let opener: HTMLButtonElement;

  const overlay = () => document.getElementById('tal-print-overlay')!;
  const press = (init: KeyboardEventInit) => {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    document.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    opener = document.createElement('button');
    opener.textContent = 'Print';
    document.body.appendChild(opener);
    opener.focus();
  });

  afterEach(() => {
    // Close through the real path so no handler outlives the spec.
    if (document.getElementById('tal-print-overlay')) press({ key: 'Escape' });
    opener.remove();
  });

  it('moves focus into the preview', () => {
    expect(document.activeElement).toBe(opener);
    openTypeAlongPrint(pack);
    expect(overlay().contains(document.activeElement)).toBe(true);
  });

  it('wraps Tab and Shift+Tab inside the preview instead of leaving it', () => {
    openTypeAlongPrint(pack);
    const stops = listFocusables(overlay());
    expect(stops.length).toBeGreaterThan(1);
    const first = stops[0]!;
    const last = stops[stops.length - 1]!;

    last.focus();
    expect(press({ key: 'Tab' }).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    expect(press({ key: 'Tab', shiftKey: true }).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);

    // A Tab that stays inside is left to the browser.
    first.focus();
    expect(press({ key: 'Tab' }).defaultPrevented).toBe(false);
  });

  it('wraps Tab when focus rests on a non-tab-stop at the edge of the preview', () => {
    openTypeAlongPrint(pack);
    const stops = listFocusables(overlay());
    const tail = document.createElement('div');
    tail.tabIndex = -1;
    overlay().appendChild(tail);
    tail.focus();

    expect(press({ key: 'Tab' }).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(stops[0]);
  });

  it('pulls focus that has strayed into the page behind back into the preview', () => {
    openTypeAlongPrint(pack);
    opener.focus();

    expect(press({ key: 'Tab' }).defaultPrevented).toBe(true);
    expect(overlay().contains(document.activeElement)).toBe(true);
  });

  it('gives focus back to what opened the preview when it is closed', () => {
    openTypeAlongPrint(pack);
    const close = Array.from(overlay().querySelectorAll('button')).find(
      (button) => button.textContent === 'Close',
    )!;
    close.click();

    expect(document.getElementById('tal-print-overlay')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('gives focus back on Escape too, and stops trapping once closed', () => {
    openTypeAlongPrint(pack);
    press({ key: 'Escape' });

    expect(document.getElementById('tal-print-overlay')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(press({ key: 'Tab' }).defaultPrevented).toBe(false);
  });

  it('keeps the original opener when the preview is reopened over itself', () => {
    openTypeAlongPrint(pack);
    openTypeAlongPrint(pack);
    press({ key: 'Escape' });

    expect(document.activeElement).toBe(opener);
  });
});
