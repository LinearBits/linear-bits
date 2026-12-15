/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { createRef } from 'react';

const sessionState = vi.hoisted(() => ({ cursor: 0, done: false, source: 'ab\ncd' }));

vi.mock('@/store/typealong/typeAlongSession', () => ({
  useTypeAlongSessionSelector: (_id: string, select: (session: unknown) => unknown) =>
    select({ state: sessionState }),
}));

vi.mock('@/store/patterns/echoSession', () => ({
  useEchoSelection: () => ({ section: null, tick: 0 }),
}));

import { TypeAlongConnector, lineEndAnchor } from './TypeAlongConnector';

afterEach(() => {
  sessionState.cursor = 0;
  sessionState.done = false;
  vi.unstubAllGlobals();
});

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

function mountScene(guideOnRight: boolean) {
  const host = document.createElement('div');
  host.style.position = 'relative';
  document.body.appendChild(host);
  vi.spyOn(host, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 800, 400));

  const guide = document.createElement('div');
  guide.className = 'tal-guide__desc';
  guide.dataset.kind = 'update';
  host.appendChild(guide);
  vi.spyOn(guide, 'getBoundingClientRect').mockReturnValue(
    guideOnRight ? rect(560, 40, 220, 100) : rect(16, 40, 184, 100),
  );

  const codeWrap = document.createElement('div');
  codeWrap.className = 'tal-node--code';
  const line = document.createElement('div');
  line.className = 'tal-line--active';
  const code = document.createElement('code');
  code.className = 'tal-code';

  // Caret is on the FIRST char (typing start) — edge must still land on last char.
  const first = document.createElement('span');
  first.className = 'tal-ch--caret';
  first.textContent = 'p';
  const last = document.createElement('span');
  last.className = 'tal-ch--pending';
  last.textContent = 'n';
  code.appendChild(first);
  code.appendChild(last);
  line.appendChild(code);
  codeWrap.appendChild(line);
  host.appendChild(codeWrap);

  vi.spyOn(line, 'getBoundingClientRect').mockReturnValue(
    guideOnRight ? rect(80, 60, 440, 24) : rect(260, 60, 440, 24),
  );
  vi.spyOn(first, 'getBoundingClientRect').mockReturnValue(
    guideOnRight ? rect(100, 62, 8, 18) : rect(280, 62, 8, 18),
  );
  const endRect = guideOnRight ? rect(300, 62, 8, 18) : rect(480, 62, 8, 18);
  vi.spyOn(last, 'getBoundingClientRect').mockReturnValue(endRect);

  const ref = createRef<HTMLElement>();
  Object.defineProperty(ref, 'current', { value: host, writable: true });
  const view = render(<TypeAlongConnector sessionId="s1" containerRef={ref} />);
  return { host, view, ref, endX: endRect.right };
}

describe('lineEndAnchor', () => {
  it('ignores a leading caret and returns the last glyph', () => {
    const line = document.createElement('div');
    const code = document.createElement('code');
    code.className = 'tal-code';
    const caret = document.createElement('span');
    caret.className = 'tal-ch--caret';
    caret.textContent = 'p';
    const last = document.createElement('span');
    last.className = 'tal-ch--pending';
    last.textContent = 'n';
    code.append(caret, last);
    line.appendChild(code);
    expect(lineEndAnchor(line)).toBe(last);
  });

  it('prefers the EOL marker when present', () => {
    const line = document.createElement('div');
    const code = document.createElement('code');
    code.className = 'tal-code';
    const last = document.createElement('span');
    last.textContent = 'n';
    const eol = document.createElement('span');
    eol.className = 'tal-ch--eol';
    code.append(last, eol);
    line.appendChild(code);
    expect(lineEndAnchor(line)).toBe(eol);
  });
});

describe('TypeAlongConnector', () => {
  it('draws to the end of the line even when the caret is at column 0', async () => {
    const { host, view, endX } = mountScene(true);
    const edge = await waitFor(() => {
      const connector = view.container.querySelector('.tal-connector');
      expect(connector).toBeTruthy();
      return connector;
    });
    expect(edge).toBeTruthy();
    expect(edge?.getAttribute('data-dir')).toBe('rtl');
    expect(edge?.querySelector('.tal-connector__head')?.getAttribute('d')).toContain(`L ${endX} `);
    view.unmount();
    host.remove();
  });

  it('draws an ltr edge to the end of the line from a left guide', async () => {
    const { host, view, endX } = mountScene(false);
    const edge = await waitFor(() => {
      const connector = view.container.querySelector('.tal-connector');
      expect(connector).toBeTruthy();
      return connector;
    });
    expect(edge?.getAttribute('data-dir')).toBe('ltr');
    expect(edge?.querySelector('.tal-connector__head')?.getAttribute('d')).toContain(`L ${endX} `);
    view.unmount();
    host.remove();
  });

  it('follows the line when the code scroller inside it scrolls', async () => {
    const { host, view } = mountScene(true);
    await waitFor(() => expect(view.container.querySelector('.tal-connector')).toBeTruthy());
    const line = host.querySelector<HTMLElement>('.tal-line--active')!;
    const last = host.querySelector<HTMLElement>('.tal-ch--pending')!;
    vi.spyOn(line, 'getBoundingClientRect').mockReturnValue(rect(80, 160, 440, 24));
    vi.spyOn(last, 'getBoundingClientRect').mockReturnValue(rect(300, 162, 8, 18));
    host.querySelector('.tal-node--code')!.dispatchEvent(new Event('scroll', { bubbles: false }));
    await waitFor(() =>
      expect(view.container.querySelector('.tal-connector__head')?.getAttribute('d')).toContain(
        ' 171 ',
      ),
    );
    view.unmount();
    host.remove();
  });

  it('installs its observer and listener set once across cursor updates', async () => {
    const observers: Array<{
      observe: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }> = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        constructor(_callback: ResizeObserverCallback) {
          observers.push(this);
        }
      },
    );
    const { host, view, ref } = mountScene(true);
    await waitFor(() => expect(view.container.querySelector('.tal-connector')).toBeTruthy());
    const add = vi.spyOn(host, 'addEventListener');

    sessionState.cursor = 1;
    view.rerender(<TypeAlongConnector sessionId="s1" containerRef={ref} />);
    sessionState.cursor = 3;
    view.rerender(<TypeAlongConnector sessionId="s1" containerRef={ref} />);

    expect(observers).toHaveLength(1);
    expect(add).not.toHaveBeenCalled();
    view.unmount();
    host.remove();
  });
});
