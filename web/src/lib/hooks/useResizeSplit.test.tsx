/**
 * @vitest-environment happy-dom
 */
import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MutableRefObject, PointerEvent as ReactPointerEvent } from 'react';
import { useResizeSplit } from './useResizeSplit';

function SplitHost({
  onReady,
  onPersist,
}: {
  onReady: (api: ReturnType<typeof useResizeSplit>) => void;
  onPersist?: (pct: number) => void;
}) {
  const api = useResizeSplit({
    direction: 'horizontal',
    splitPct: 50,
    ...(onPersist ? { onSplitPctChange: onPersist } : {}),
    minPct: 30,
    maxPct: 70,
    defaultPct: 50,
  });
  onReady(api);
  return <div data-testid="handle" {...api.handleProps} />;
}

describe('useResizeSplit', () => {
  it('captures the pointer while dragging', () => {
    let api: ReturnType<typeof useResizeSplit> | null = null;
    const { getByTestId } = render(
      <SplitHost
        onReady={(next) => {
          api = next;
        }}
      />,
    );

    const handle = getByTestId('handle');
    const setPointerCapture = vi.fn();
    handle.setPointerCapture = setPointerCapture;

    act(() => {
      api?.handleProps.onPointerDown({
        preventDefault() {},
        stopPropagation() {},
        pointerId: 7,
        currentTarget: handle,
      } as unknown as ReactPointerEvent);
    });

    expect(setPointerCapture).toHaveBeenCalledWith(7);
  });

  it('persists the clamped split on pointerup after a drag', () => {
    let api: ReturnType<typeof useResizeSplit> | null = null;
    const onPersist = vi.fn();
    render(
      <SplitHost
        onReady={(next) => {
          api = next;
        }}
        onPersist={onPersist}
      />,
    );

    const container = document.createElement('div');
    container.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 200,
        height: 100,
        right: 200,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON() {},
      }) as DOMRect;
    (api!.containerRef as MutableRefObject<HTMLDivElement | null>).current = container;

    act(() => {
      api?.handleProps.onPointerDown({
        preventDefault() {},
        stopPropagation() {},
        pointerId: 1,
        currentTarget: document.createElement('div'),
      } as unknown as ReactPointerEvent);
    });

    act(() => {
      window.dispatchEvent(
        new PointerEvent('pointermove', { clientX: 160, clientY: 10, bubbles: true }),
      );
    });
    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });

    expect(onPersist).toHaveBeenCalledWith(70); // 160/200 = 80 → clamped to max 70
  });

  it('measures the container once per drag rather than once per pointermove', () => {
    // The divider hosts CodeMirror/canvas subtrees; a getBoundingClientRect per
    // pointermove forced a synchronous layout flush ~120x/second.
    let api: ReturnType<typeof useResizeSplit> | null = null;
    const onPersist = vi.fn();
    render(
      <SplitHost
        onReady={(next) => {
          api = next;
        }}
        onPersist={onPersist}
      />,
    );

    const measure = vi.fn(
      () =>
        ({
          left: 0,
          top: 0,
          width: 200,
          height: 100,
          right: 200,
          bottom: 100,
          x: 0,
          y: 0,
          toJSON() {},
        }) as DOMRect,
    );
    const container = document.createElement('div');
    container.getBoundingClientRect = measure;
    (api!.containerRef as MutableRefObject<HTMLDivElement | null>).current = container;

    act(() => {
      api?.handleProps.onPointerDown({
        preventDefault() {},
        stopPropagation() {},
        pointerId: 1,
        currentTarget: document.createElement('div'),
      } as unknown as ReactPointerEvent);
    });

    for (const clientX of [80, 90, 100, 110, 120]) {
      act(() => {
        window.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY: 10 }));
      });
    }

    expect(measure).toHaveBeenCalledTimes(1);

    // The last sample still wins: pointerup flushes it before persisting.
    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });
    expect(onPersist).toHaveBeenCalledWith(60); // 120/200
  });

  it('persists keyboard nudges immediately', () => {
    let api: ReturnType<typeof useResizeSplit> | null = null;
    const onPersist = vi.fn();
    render(
      <SplitHost
        onReady={(next) => {
          api = next;
        }}
        onPersist={onPersist}
      />,
    );

    act(() => {
      api?.handleProps.onKeyDown({
        key: 'ArrowRight',
        shiftKey: false,
        preventDefault() {},
      } as unknown as Parameters<typeof api.handleProps.onKeyDown>[0]);
    });

    expect(onPersist).toHaveBeenCalledWith(52);
  });

  it('unbinds both listener sets when two pointerdowns overlap', () => {
    // A second finger on the handle starts a second drag; the first pointerup
    // must not leave the second set bound to window for the life of the page.
    let api: ReturnType<typeof useResizeSplit> | null = null;
    const { unmount } = render(
      <SplitHost
        onReady={(next) => {
          api = next;
        }}
      />,
    );

    const dragEvents = new Set(['pointermove', 'pointerup', 'pointercancel']);
    const added = vi.spyOn(window, 'addEventListener');
    const removed = vi.spyOn(window, 'removeEventListener');

    for (const pointerId of [1, 2]) {
      act(() => {
        api?.handleProps.onPointerDown({
          preventDefault() {},
          stopPropagation() {},
          pointerId,
          currentTarget: document.createElement('div'),
        } as unknown as ReactPointerEvent);
      });
    }
    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    });
    unmount();

    const countDrag = (calls: [unknown, ...unknown[]][]) =>
      calls.filter(([type]) => dragEvents.has(String(type))).length;
    const addedCount = countDrag(added.mock.calls as [unknown, ...unknown[]][]);
    const removedCount = countDrag(removed.mock.calls as [unknown, ...unknown[]][]);
    added.mockRestore();
    removed.mockRestore();

    expect(addedCount).toBe(6);
    expect(removedCount).toBe(6);
  });

  it('persists on pointercancel the same as pointerup', () => {
    let api: ReturnType<typeof useResizeSplit> | null = null;
    const onPersist = vi.fn();
    render(
      <SplitHost
        onReady={(next) => {
          api = next;
        }}
        onPersist={onPersist}
      />,
    );

    act(() => {
      api?.handleProps.onPointerDown({
        preventDefault() {},
        stopPropagation() {},
        pointerId: 1,
        currentTarget: document.createElement('div'),
      } as unknown as ReactPointerEvent);
    });
    act(() => {
      window.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
    });

    expect(onPersist).toHaveBeenCalledWith(50);
  });
});
