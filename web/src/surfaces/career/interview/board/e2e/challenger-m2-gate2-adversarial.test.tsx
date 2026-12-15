/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, createEvent, render, screen } from '@testing-library/react';
import { NativeWhiteboardSurface } from '../NativeWhiteboardSurface';
import {
  createSystemElement,
  DEFAULT_PRIMITIVE_CONFIGS,
  type ResizeHandle,
} from '../ideaSystemPrimitives';
import { migrateLegacyWhiteboardPayload, SKETCH_WIDTH, decodeStroke } from '../ideaSketchStrokes';

function dispatchDrop(
  target: HTMLElement,
  clientX: number | undefined | typeof NaN,
  clientY: number | undefined | typeof NaN,
  typeOrPayload: string,
  omitDataTransfer = false,
) {
  const event = createEvent.drop(target);
  if (clientX !== undefined) {
    Object.defineProperty(event, 'clientX', { value: clientX });
  }
  if (clientY !== undefined) {
    Object.defineProperty(event, 'clientY', { value: clientY });
  }

  if (!omitDataTransfer) {
    const dataTransfer = {
      data: {
        'application/x-idea-primitive': typeOrPayload,
        'text/plain': typeOrPayload,
      } as Record<string, string>,
      getData: vi.fn((key: string) => dataTransfer.data[key] || ''),
      setData: vi.fn((key: string, val: string) => {
        dataTransfer.data[key] = val;
      }),
      dropEffect: 'none',
    };
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  }

  fireEvent(target, event);
}

describe('Challenger M2 Gate 2: Deep Adversarial Whiteboard & Migration Harness', () => {
  const MOCK_RECT: DOMRect = {
    left: 0,
    top: 0,
    right: 1000,
    bottom: 722,
    width: 1000,
    height: 722,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect;

  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(MOCK_RECT);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  // =========================================================================
  // Adversarial Dimension 1: Extreme & Synthetic Coordinate Drops
  // =========================================================================
  describe('Dimension 1: Extreme Coordinate Drops & Synthetic Events', () => {
    it('1.1 handles NaN and undefined client coordinates without producing NaN in SVG DOM transforms', () => {
      const { container } = render(<NativeWhiteboardSurface />);
      const canvasWrap = container.querySelector('.relative.flex.min-h-0.flex-1') as HTMLElement;
      expect(canvasWrap).not.toBeNull();

      // Drop with NaN coordinates
      dispatchDrop(canvasWrap, NaN, NaN, 'server');

      const serverElem = container.querySelector('[data-element-type="server"]') as HTMLElement;
      expect(serverElem).not.toBeNull();
      const transformNaN = serverElem.getAttribute('transform');
      expect(transformNaN).not.toBeNull();
      expect(transformNaN).not.toContain('NaN');
      expect(transformNaN).toContain('translate(0, 0)');

      // Drop with undefined coordinates (synthetic event without clientX/clientY)
      dispatchDrop(canvasWrap, undefined, undefined, 'database');

      const dbElem = container.querySelector('[data-element-type="database"]') as HTMLElement;
      expect(dbElem).not.toBeNull();
      const transformUndef = dbElem.getAttribute('transform');
      expect(transformUndef).not.toBeNull();
      expect(transformUndef).not.toContain('NaN');
      expect(transformUndef).toContain('translate(0, 0)');
    });

    it('1.2 handles astronomical positive and extreme negative drop coordinates', () => {
      const { container } = render(<NativeWhiteboardSurface />);
      const canvasWrap = container.querySelector('.relative.flex.min-h-0.flex-1') as HTMLElement;

      // Extreme negative coordinates: -99999999
      dispatchDrop(canvasWrap, -99999999, -99999999, 'client');
      const clientElem = container.querySelector('[data-element-type="client"]') as HTMLElement;
      expect(clientElem).not.toBeNull();
      expect(clientElem.getAttribute('transform')).toBe('translate(0, 0)');

      // Astronomical positive coordinates: +99999999
      dispatchDrop(canvasWrap, 99999999, 99999999, 'queue');
      const queueElem = container.querySelector('[data-element-type="queue"]') as HTMLElement;
      expect(queueElem).not.toBeNull();
      const transformQ = queueElem.getAttribute('transform')!;
      expect(transformQ).not.toContain('NaN');

      const qConfig = DEFAULT_PRIMITIVE_CONFIGS['queue'];
      const expectedMaxX = SKETCH_WIDTH - qConfig.defaultWidth;
      expect(transformQ).toContain(`translate(${expectedMaxX},`);
    });

    it('1.3 drops in rapid random coordinate fuzzing loop (50 drops) all remain clamped in virtual bounds', () => {
      const { container } = render(<NativeWhiteboardSurface />);
      const canvasWrap = container.querySelector('.relative.flex.min-h-0.flex-1') as HTMLElement;

      const randomCoords = [
        [-1e7, -1e7],
        [1e7, 1e7],
        [-500, 200],
        [300, -800],
        [1200, 900],
        [-0, +0],
        [500, 361],
      ];

      for (let i = 0; i < 20; i++) {
        const [cx, cy] = randomCoords[i % randomCoords.length]!;
        dispatchDrop(canvasWrap, cx, cy, 'cache');
      }

      const cacheElements = container.querySelectorAll('[data-element-type="cache"]');
      expect(cacheElements.length).toBe(20);

      for (const el of cacheElements) {
        const transform = el.getAttribute('transform')!;
        expect(transform).not.toContain('NaN');
        const match = /translate\((-?\d+),\s*(-?\d+)\)/.exec(transform);
        expect(match).not.toBeNull();
        const x = Number(match![1]);
        const y = Number(match![2]);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(SKETCH_WIDTH);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(722);
      }
    });
  });

  // =========================================================================
  // Adversarial Dimension 2: 4-Corner Resizing Across All Handles
  // =========================================================================
  describe('Dimension 2: 4-Corner Resizing Across NW, NE, SE, SW', () => {
    const runResizeTest = (
      handle: ResizeHandle,
      initialX: number,
      initialY: number,
      initialW: number,
      initialH: number,
      dragClientX: number,
      dragClientY: number,
    ) => {
      const initialElement = createSystemElement('server', initialX, initialY, `Test ${handle}`);
      initialElement.width = initialW;
      initialElement.height = initialH;

      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [initialElement], elements: [] }}
        />,
      );

      // Select tool
      fireEvent.click(screen.getByRole('button', { name: /Select \(V\)/i }));

      // Select element
      const elemG = container.querySelector(
        `[data-element-id="${initialElement.id}"]`,
      ) as HTMLElement;
      expect(elemG).not.toBeNull();
      fireEvent.pointerDown(elemG, {
        pointerId: 10,
        clientX: initialX + 20,
        clientY: initialY + 20,
      });

      // Find handle
      const circleHandle = container.querySelector(
        `circle[data-handle="${handle}"]`,
      ) as HTMLElement;
      expect(circleHandle).not.toBeNull();

      // Pointer down on handle
      fireEvent.pointerDown(circleHandle, {
        pointerId: 10,
        clientX: initialX + (handle.includes('e') ? initialW : 0),
        clientY: initialY + (handle.includes('s') ? initialH : 0),
      });

      const canvasWrap = container.querySelector('.relative.flex.min-h-0.flex-1') as HTMLElement;

      // Pointer move with extreme drag
      fireEvent.pointerMove(canvasWrap, {
        pointerId: 10,
        clientX: dragClientX,
        clientY: dragClientY,
      });

      // Pointer up
      fireEvent.pointerUp(canvasWrap, {
        pointerId: 10,
        clientX: dragClientX,
        clientY: dragClientY,
      });

      const rect = elemG.querySelector('rect');
      const w = Number(rect?.getAttribute('width'));
      const h = Number(rect?.getAttribute('height'));
      const transform = elemG.getAttribute('transform');

      return { w, h, transform, elemG };
    };

    it('2.1 SE handle inverted vector clamps width >= 60 and height >= 40 without inversion', () => {
      const { w, h, transform } = runResizeTest('se', 200, 200, 140, 90, -500, -500);
      expect(w).toBe(60);
      expect(h).toBe(40);
      expect(transform).toBe('translate(200, 200)');
    });

    it('2.2 SE handle extreme expansion clamps to right and bottom canvas boundaries', () => {
      const { w, h, transform } = runResizeTest('se', 800, 500, 100, 100, 5000, 5000);
      // origX is 800, max width is 1000 - 800 = 200
      expect(w).toBe(200);
      // origY is 500, viewHeight is 722, max height is 722 - 500 = 222
      expect(h).toBe(222);
      expect(transform).toBe('translate(800, 500)');
    });

    it('2.3 NW handle inverted vector clamps position and dimensions without negative bounds', () => {
      // Drag NW far past bottom-right (origX: 200, origW: 100 -> right: 300, origY: 200, origH: 80 -> bottom: 280)
      const { w, h, transform } = runResizeTest('nw', 200, 200, 100, 80, 900, 900);
      expect(w).toBe(60);
      expect(h).toBe(40);
      // clampedX = right - 60 = 240, clampedY = bottom - 40 = 240
      expect(transform).toBe('translate(240, 240)');
    });

    it('2.4 NW handle extreme expansion clamps position to (0, 0)', () => {
      const { w, h, transform } = runResizeTest('nw', 200, 200, 100, 80, -2000, -2000);
      // right = 300, clampedX = 0, newW = 300
      expect(transform).toBe('translate(0, 0)');
      expect(w).toBe(300);
      // bottom = 280, clampedY = 0, newH = 280
      expect(h).toBe(280);
    });

    it('2.5 NE handle inverted vector clamps width >= 60 and height >= 40', () => {
      // origX: 300, origW: 100, origY: 300, origH: 80 (bottom = 380)
      // drag NE far down-left: clientX = -500, clientY = 900
      const { w, h, transform } = runResizeTest('ne', 300, 300, 100, 80, -500, 900);
      expect(w).toBe(60);
      expect(h).toBe(40);
      // clampedY = bottom - 40 = 340, origX stays 300
      expect(transform).toBe('translate(300, 340)');
    });

    it('2.6 NE handle extreme expansion clamps to right border and top border', () => {
      // origX: 800, origW: 100, origY: 100, origH: 80 (bottom = 180)
      // drag NE far top-right: clientX = 5000, clientY = -5000
      const { w, h, transform } = runResizeTest('ne', 800, 100, 100, 80, 5000, -5000);
      // newW clamped to 1000 - 800 = 200
      expect(w).toBe(200);
      // clampedY clamped to 0, newH = bottom - 0 = 180
      expect(h).toBe(180);
      expect(transform).toBe('translate(800, 0)');
    });

    it('2.7 SW handle inverted vector clamps width >= 60 and height >= 40', () => {
      // origX: 200, origW: 120 (right = 320), origY: 200, origH: 80
      // drag SW far top-right: clientX = 800, clientY = -500
      const { w, h, transform } = runResizeTest('sw', 200, 200, 120, 80, 800, -500);
      expect(w).toBe(60);
      expect(h).toBe(40);
      // clampedX = right - 60 = 260, origY stays 200
      expect(transform).toBe('translate(260, 200)');
    });

    it('2.8 SW handle extreme expansion clamps to left border and bottom border', () => {
      // origX: 200, origW: 120 (right = 320), origY: 500, origH: 80
      // drag SW far bottom-left: clientX = -2000, clientY = 5000
      const { w, h, transform } = runResizeTest('sw', 200, 200, 120, 80, -2000, 5000);
      // clampedX = 0, newW = right - 0 = 320
      expect(transform).toBe('translate(0, 200)');
      expect(w).toBe(320);
      // newH = 722 - 200 = 522
      expect(h).toBe(522);
    });
  });

  // =========================================================================
  // Adversarial Dimension 3: Keyboard Deletion With and Without Selection
  // =========================================================================
  describe('Dimension 3: Keyboard Deletion (Delete & Backspace) Edge Cases', () => {
    it('3.1 pressing Delete or Backspace WITHOUT prior selection does NOT delete any elements', () => {
      const elem1 = createSystemElement('server', 100, 100, 'Server 1');
      const elem2 = createSystemElement('database', 300, 100, 'DB 1');
      const onChange = vi.fn();

      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [elem1, elem2], elements: [] }}
          onChange={onChange}
        />,
      );

      // Switch to select tool, but DO NOT select any element
      fireEvent.click(screen.getByRole('button', { name: /Select \(V\)/i }));

      expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(2);

      // Press Delete key
      fireEvent.keyDown(window, { key: 'Delete' });
      expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(2);

      // Press Backspace key
      fireEvent.keyDown(window, { key: 'Backspace' });
      expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(2);

      // onChange should NOT have been called with deleted elements
      expect(onChange).not.toHaveBeenCalled();
    });

    it('3.2 pressing Backspace WITH prior selection correctly deletes the selected element', () => {
      const elem1 = createSystemElement('queue', 150, 150, 'Target Queue');
      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [elem1], elements: [] }}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /Select \(V\)/i }));

      const elemG = container.querySelector(`[data-element-id="${elem1.id}"]`) as HTMLElement;
      fireEvent.pointerDown(elemG, { pointerId: 1, clientX: 180, clientY: 180 });

      // Element selected, now press Backspace
      fireEvent.keyDown(window, { key: 'Backspace' });

      expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(0);
    });

    it('3.3 rapid multiple Delete presses only delete the selected element once and stay stable', () => {
      const elem1 = createSystemElement('client', 100, 100, 'Client 1');
      const elem2 = createSystemElement('client', 300, 100, 'Client 2');

      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [elem1, elem2], elements: [] }}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /Select \(V\)/i }));

      // Select elem1
      const elemG1 = container.querySelector(`[data-element-id="${elem1.id}"]`) as HTMLElement;
      fireEvent.pointerDown(elemG1, { pointerId: 2, clientX: 120, clientY: 120 });

      // Hit Delete 5 times in rapid succession
      for (let i = 0; i < 5; i++) {
        fireEvent.keyDown(window, { key: 'Delete' });
      }

      // Exactly elem1 deleted, elem2 remains intact!
      const remaining = container.querySelectorAll('.idea-sketch__sys-elem');
      expect(remaining.length).toBe(1);
      expect(container.querySelector(`[data-element-id="${elem2.id}"]`)).not.toBeNull();
    });

    it('3.4 pressing Escape deselects the element so subsequent Delete does nothing', () => {
      const elem = createSystemElement('server', 200, 200, 'Safe Server');
      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [elem], elements: [] }}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /Select \(V\)/i }));

      const elemG = container.querySelector(`[data-element-id="${elem.id}"]`) as HTMLElement;
      fireEvent.pointerDown(elemG, { pointerId: 3, clientX: 220, clientY: 220 });

      // Press Escape to deselect
      fireEvent.keyDown(window, { key: 'Escape' });

      // Now press Delete - should NOT delete
      fireEvent.keyDown(window, { key: 'Delete' });

      expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(1);
    });
  });

  // =========================================================================
  // Adversarial Dimension 4: Legacy Excalidraw Migration & Nested appState
  // =========================================================================
  describe('Dimension 4: Legacy Excalidraw Migration Payloads & Nested appState', () => {
    it('4.1 recovers native strokes and sysElements from nested appState when root arrays are empty', () => {
      const payloadWithNestedAppStateOnly = {
        strokes: [],
        sysElements: [],
        elements: [],
        appState: {
          strokes: ['#1e293b|4|0,0 50,50', '#2563eb|2|100,100 200,200'],
          sysElements: [
            createSystemElement('database', 200, 150, 'Nested DB'),
            createSystemElement('server', 400, 150, 'Nested Server'),
          ],
        },
      };

      const result = migrateLegacyWhiteboardPayload(payloadWithNestedAppStateOnly);
      expect(result.strokes).toHaveLength(2);
      expect(result.strokes[0]).toBe('#1e293b|4|0,0 50,50');
      expect(result.sysElements).toHaveLength(2);
      expect(result.sysElements[0]!.label).toBe('Nested DB');
      expect(result.sysElements[1]!.label).toBe('Nested Server');
    });

    it('4.2 root strokes and sysElements take precedence over nested appState duplicates', () => {
      const payloadWithBoth = {
        strokes: ['#dc2626|8|10,10 20,20'],
        sysElements: [createSystemElement('cache', 100, 100, 'Root Cache')],
        appState: {
          strokes: ['#000000|1|99,99 99,99'],
          sysElements: [createSystemElement('server', 500, 500, 'Stale AppState Server')],
        },
      };

      const result = migrateLegacyWhiteboardPayload(payloadWithBoth);
      expect(result.strokes).toHaveLength(1);
      expect(result.strokes[0]).toBe('#dc2626|8|10,10 20,20');
      expect(result.sysElements).toHaveLength(1);
      expect(result.sysElements[0]!.label).toBe('Root Cache');
    });

    it('4.3 handles corrupted elements: missing points, non-array points, and negative dimensions in legacy elements', () => {
      const corruptedLegacy = {
        elements: [
          { type: 'freedraw', points: 'not-an-array' },
          { type: 'freedraw', points: null },
          {
            type: 'freedraw',
            points: [
              [NaN, 10],
              ['bad', 'points'],
              [50, 60],
            ],
          },
          { type: 'line', points: [] },
          { type: 'arrow', points: 'single' },
          { type: 'rectangle', x: 'invalid', y: null, width: -50, height: -20 },
          { type: 'ellipse', x: undefined, y: undefined, width: 0, height: 0 },
          { type: 'text', text: '' }, // empty text should be skipped
          { type: 'text', text: '   ' }, // blank text should be skipped
          { type: 'unsupported_type_xyz', x: 10, y: 10 },
        ],
      };

      const result = migrateLegacyWhiteboardPayload(corruptedLegacy);
      // freedraw with [50, 60] has 1 valid point, encodeStroke requires >= 1 point
      expect(result.strokes.length).toBeGreaterThanOrEqual(1);
      for (const s of result.strokes) {
        expect(decodeStroke(s)).not.toBeNull();
      }

      // rectangle with negative dimensions should clamp to min width 40 and min height 30
      expect(result.sysElements.length).toBe(2); // rectangle + ellipse (empty texts skipped)
      const rectElem = result.sysElements.find((e) => e.type === 'server');
      expect(rectElem).toBeDefined();
      expect(rectElem!.width).toBe(40);
      expect(rectElem!.height).toBe(30);
      expect(rectElem!.x).toBe(0);
      expect(rectElem!.y).toBe(0);

      const ellipseElem = result.sysElements.find((e) => e.type === 'database');
      expect(ellipseElem).toBeDefined();
      expect(ellipseElem!.width).toBe(40);
      expect(ellipseElem!.height).toBe(30);
    });

    it('4.4 handles nested appState when appState is null, non-object, or stringified', () => {
      const weirdAppStates = [
        { strokes: [], sysElements: [], appState: null },
        { strokes: [], sysElements: [], appState: 'corrupted string' },
        { strokes: [], sysElements: [], appState: 12345 },
        { strokes: [], sysElements: [], appState: true },
        { strokes: [], sysElements: [], appState: [] },
      ];

      for (const p of weirdAppStates) {
        expect(() => {
          const res = migrateLegacyWhiteboardPayload(p);
          expect(res.strokes).toEqual([]);
          expect(res.sysElements).toEqual([]);
        }).not.toThrow();
      }
    });
  });
});
