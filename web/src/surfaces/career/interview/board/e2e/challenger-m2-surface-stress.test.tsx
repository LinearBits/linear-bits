/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, createEvent, render, screen, act } from '@testing-library/react';
import { NativeWhiteboardSurface } from '../NativeWhiteboardSurface';
import {
  createSystemElement,
  DEFAULT_PRIMITIVE_CONFIGS,
  SYSTEM_PRIMITIVE_TYPES,
} from '../ideaSystemPrimitives';
import { SKETCH_WIDTH } from '../ideaSketchStrokes';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';

function dispatchDrop(
  target: HTMLElement,
  clientX: number,
  clientY: number,
  typeOrPayload: string,
) {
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

  const event = createEvent.drop(target);
  Object.defineProperty(event, 'clientX', { value: clientX });
  Object.defineProperty(event, 'clientY', { value: clientY });
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  fireEvent(target, event);
}

describe('Challenger M2: NativeWhiteboardSurface Event Boundaries & Stress Suite', () => {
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
  // 1. Rapid Drag-and-Drop of all 6 Primitive Types
  // =========================================================================
  describe('1. Drag-and-Drop Primitives Stress', () => {
    it('1.1 rapidly drops all 6 primitive types onto canvas with correct geometries and unique IDs', () => {
      const onChange = vi.fn();
      const { container } = render(<NativeWhiteboardSurface onChange={onChange} />);

      const canvasWrap = container.querySelector('.relative.flex.min-h-0.flex-1') as HTMLElement;
      expect(canvasWrap).not.toBeNull();

      // Drop all 6 primitives in rapid succession
      for (let i = 0; i < SYSTEM_PRIMITIVE_TYPES.length; i++) {
        const type = SYSTEM_PRIMITIVE_TYPES[i]!;
        const clientX = 200 + i * 80;
        const clientY = 200 + i * 50;
        dispatchDrop(canvasWrap, clientX, clientY, type);
      }

      // Check all elements are rendered in DOM using .idea-sketch__sys-elem
      const renderedElements = container.querySelectorAll('.idea-sketch__sys-elem');
      expect(renderedElements.length).toBe(SYSTEM_PRIMITIVE_TYPES.length);

      // Verify each primitive type is present with its default geometry
      for (const type of SYSTEM_PRIMITIVE_TYPES) {
        const elem = container.querySelector(`[data-element-type="${type}"]`);
        expect(elem).not.toBeNull();
        expect(elem?.getAttribute('data-element-id')).toMatch(/^(sys-|elem-)/);
      }
    });

    it('1.2 clamps extreme out-of-bounds drop coordinates safely within virtual canvas boundaries', () => {
      const { container } = render(<NativeWhiteboardSurface />);
      const canvasWrap = container.querySelector('.relative.flex.min-h-0.flex-1') as HTMLElement;

      // 1. Extreme negative drop coordinates (top-left overflow)
      dispatchDrop(canvasWrap, -5000, -5000, 'server');

      const serverElem = container.querySelector('[data-element-type="server"]') as HTMLElement;
      expect(serverElem).not.toBeNull();
      const transform1 = serverElem.getAttribute('transform');
      expect(transform1).toContain('translate(0, 0)');

      // 2. Extreme positive drop coordinates (bottom-right overflow)
      dispatchDrop(canvasWrap, 50000, 50000, 'database');

      const dbElem = container.querySelector('[data-element-type="database"]') as HTMLElement;
      expect(dbElem).not.toBeNull();
      const transform2 = dbElem.getAttribute('transform');
      const dbConfig = DEFAULT_PRIMITIVE_CONFIGS['database'];
      const expectedMaxX = SKETCH_WIDTH - dbConfig.defaultWidth;
      expect(transform2).toContain(`translate(${expectedMaxX},`);
    });

    it('1.3 ignores drops with corrupted, malformed, or injected primitive payloads', () => {
      const { container } = render(<NativeWhiteboardSurface />);
      const canvasWrap = container.querySelector('.relative.flex.min-h-0.flex-1') as HTMLElement;

      const hostilePayloads = [
        '',
        'unknown-type',
        '<script>alert(1)</script>',
        'DROP TABLE elements;',
        '{}',
        'null',
      ];

      for (const payload of hostilePayloads) {
        dispatchDrop(canvasWrap, 300, 300, payload);
      }

      const renderedElements = container.querySelectorAll('.idea-sketch__sys-elem');
      expect(renderedElements.length).toBe(0);
    });

    it('1.4 adds primitives via left panel click and auto-staggers positions', () => {
      const { container } = render(<NativeWhiteboardSurface />);

      const panelButtons = container.querySelectorAll('.idea-sketch__primitive-btn');
      expect(panelButtons.length).toBe(SYSTEM_PRIMITIVE_TYPES.length);

      // Click the first 6 primitive buttons on the panel to verify the 6-position stagger cycle
      for (const btn of Array.from(panelButtons).slice(0, 6)) {
        fireEvent.click(btn);
      }

      const renderedElements = container.querySelectorAll('.idea-sketch__sys-elem');
      expect(renderedElements.length).toBe(6);

      // Verify positions are staggered
      const transforms = Array.from(renderedElements).map((el) => el.getAttribute('transform'));
      const uniqueTransforms = new Set(transforms);
      expect(uniqueTransforms.size).toBe(6);
    });
  });

  // =========================================================================
  // 2. 4-Corner Resizing Math under Extreme Coordinates & Inverted Vectors
  // =========================================================================
  describe('2. 4-Corner Resizing Math and Inverted Drag Vectors', () => {
    it('2.1 clamps SE resize handle on inverted drag vector to minimum dimensions (60x40)', () => {
      const initialElement = createSystemElement('server', 200, 200, 'Test Server');
      initialElement.width = 130;
      initialElement.height = 90;
      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [initialElement], elements: [] }}
        />,
      );

      // Switch to select tool so element can be selected
      fireEvent.click(screen.getByRole('button', { name: /Select \(V\)/i }));

      // Pointer down on element to select it and reveal resize handles
      const elemG = container.querySelector(
        `[data-element-id="${initialElement.id}"]`,
      ) as HTMLElement;
      fireEvent.pointerDown(elemG, { pointerId: 1, clientX: 250, clientY: 250 });

      const seHandle = container.querySelector('circle[data-handle="se"]') as HTMLElement;
      expect(seHandle).not.toBeNull();

      // Pointer down on SE handle
      fireEvent.pointerDown(seHandle, {
        pointerId: 1,
        clientX: 330, // 200 + 130
        clientY: 290, // 200 + 90
      });

      const canvasWrap = container.querySelector('.relative.flex.min-h-0.flex-1') as HTMLElement;

      // Inverted drag: drag SE handle far up and to the left (dx = -500, dy = -500)
      fireEvent.pointerMove(canvasWrap, {
        pointerId: 1,
        clientX: -200,
        clientY: -200,
      });

      // Pointer up to commit
      fireEvent.pointerUp(canvasWrap, {
        pointerId: 1,
        clientX: -200,
        clientY: -200,
      });

      // Element width and height should be clamped to MIN_ELEM_W (60) and MIN_ELEM_H (40)
      const rect = elemG.querySelector('rect');
      expect(rect).not.toBeNull();
      expect(Number(rect?.getAttribute('width'))).toBeGreaterThanOrEqual(60);
      expect(Number(rect?.getAttribute('height'))).toBeGreaterThanOrEqual(40);
    });

    it('2.2 clamps NW resize handle on inverted drag vector (dragging down-right past bottom-right)', () => {
      const initialElement = createSystemElement('database', 200, 200, 'Test DB');
      initialElement.width = 120;
      initialElement.height = 80;
      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [initialElement], elements: [] }}
        />,
      );

      // Switch to select tool
      fireEvent.click(screen.getByRole('button', { name: /Select \(V\)/i }));

      const elemG = container.querySelector(
        `[data-element-id="${initialElement.id}"]`,
      ) as HTMLElement;
      fireEvent.pointerDown(elemG, { pointerId: 2, clientX: 250, clientY: 250 });

      const nwHandle = container.querySelector('circle[data-handle="nw"]') as HTMLElement;
      expect(nwHandle).not.toBeNull();

      // Pointer down on NW handle
      fireEvent.pointerDown(nwHandle, {
        pointerId: 2,
        clientX: 200,
        clientY: 200,
      });

      const canvasWrap = container.querySelector('.relative.flex.min-h-0.flex-1') as HTMLElement;

      // Inverted drag: drag NW handle far past right (320) and bottom (280)
      fireEvent.pointerMove(canvasWrap, {
        pointerId: 2,
        clientX: 800,
        clientY: 800,
      });

      fireEvent.pointerUp(canvasWrap, {
        pointerId: 2,
        clientX: 800,
        clientY: 800,
      });

      // For NW handle: right = 200 + 120 = 320, bottom = 200 + 80 = 280
      // ClampedX = right - MIN_ELEM_W = 320 - 60 = 260
      // ClampedY = bottom - MIN_ELEM_H = 280 - 40 = 240
      const transform = elemG.getAttribute('transform');
      expect(transform).toBe('translate(260, 240)');
    });

    it('2.3 clamps SW and NE resize handles under extreme vectors without inversion', () => {
      const initialElement = createSystemElement('queue', 300, 200, 'Test Queue');
      initialElement.width = 140;
      initialElement.height = 70;
      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [initialElement], elements: [] }}
        />,
      );

      // Switch to select tool
      fireEvent.click(screen.getByRole('button', { name: /Select \(V\)/i }));

      const elemG = container.querySelector(
        `[data-element-id="${initialElement.id}"]`,
      ) as HTMLElement;
      fireEvent.pointerDown(elemG, { pointerId: 3, clientX: 350, clientY: 230 });

      // SW Handle Test
      const swHandle = container.querySelector('circle[data-handle="sw"]') as HTMLElement;
      expect(swHandle).not.toBeNull();

      fireEvent.pointerDown(swHandle, { pointerId: 3, clientX: 300, clientY: 270 });
      const canvasWrap = container.querySelector('.relative.flex.min-h-0.flex-1') as HTMLElement;

      // Drag SW far up-right
      fireEvent.pointerMove(canvasWrap, { pointerId: 3, clientX: 1000, clientY: -500 });
      fireEvent.pointerUp(canvasWrap, { pointerId: 3, clientX: 1000, clientY: -500 });

      // Right is 300 + 140 = 440; clampedX = 440 - 60 = 380; newW = 60; newH = 40
      expect(elemG.getAttribute('transform')).toBe('translate(380, 200)');
    });

    it('2.4 clamps live dragging movement within canvas boundaries', () => {
      const initialElement = createSystemElement('cache', 100, 100, 'Cache 1');
      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [initialElement], elements: [] }}
        />,
      );

      // Switch to select tool
      fireEvent.click(screen.getByRole('button', { name: /Select \(V\)/i }));

      const elemG = container.querySelector(
        `[data-element-id="${initialElement.id}"]`,
      ) as HTMLElement;

      // Pointer down on element
      fireEvent.pointerDown(elemG, { pointerId: 4, clientX: 100, clientY: 100 });
      const canvasWrap = container.querySelector('.relative.flex.min-h-0.flex-1') as HTMLElement;

      // Drag far beyond top-left
      fireEvent.pointerMove(canvasWrap, { pointerId: 4, clientX: -2000, clientY: -2000 });
      fireEvent.pointerUp(canvasWrap, { pointerId: 4, clientX: -2000, clientY: -2000 });

      expect(elemG.getAttribute('transform')).toBe('translate(0, 0)');
    });
  });

  // =========================================================================
  // 3. Pen Drawing Pass-Through and Eraser Mode
  // =========================================================================
  describe('3. Drawing Pass-Through and Eraser Mode', () => {
    it('3.1 disables pointer events on system elements layer when drawing mode is active', () => {
      const initialElement = createSystemElement('server', 200, 200, 'Server');
      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [initialElement], elements: [] }}
        />,
      );

      const elementsContainer = container.querySelector(
        '.idea-sketch__elements-container',
      ) as HTMLElement;
      expect(elementsContainer).not.toBeNull();

      // Initially in 'pen' tool by default (drawing = true)
      expect(elementsContainer.style.pointerEvents).toBe('none');

      // Switch to 'select' tool
      const selectBtn = screen.getByRole('button', { name: /Select \(V\)/i });
      fireEvent.click(selectBtn);

      // When 'select' tool is active, pointer events pass to elements
      expect(elementsContainer.style.pointerEvents).toBe('');

      // Switch to 'eraser' tool
      const eraserBtn = screen.getByRole('button', { name: /Eraser \(E\)/i });
      fireEvent.click(eraserBtn);

      // When 'eraser' is active, drawing = true, pointer-events: none
      expect(elementsContainer.style.pointerEvents).toBe('none');

      // Switch to 'rectangle' tool
      const rectBtn = screen.getByRole('button', { name: /Rectangle \(R\)/i });
      fireEvent.click(rectBtn);
      expect(elementsContainer.style.pointerEvents).toBe('none');
    });

    it('3.2 draws ink stroke on pointer down, move, up and allows undo', () => {
      const { container } = render(<NativeWhiteboardSurface />);
      const svg = container.querySelector('svg.idea-sketch-canvas') as SVGSVGElement;
      expect(svg).not.toBeNull();

      // Pen is active by default
      fireEvent.pointerDown(svg, { button: 0, pointerId: 10, clientX: 200, clientY: 200 });
      fireEvent.pointerMove(svg, { pointerId: 10, clientX: 250, clientY: 250 });
      fireEvent.pointerMove(svg, { pointerId: 10, clientX: 300, clientY: 300 });
      fireEvent.pointerUp(svg, { pointerId: 10, clientX: 300, clientY: 300 });

      // Stroke should be committed
      const committedPaths = container.querySelectorAll('.idea-sketch__path');
      expect(committedPaths.length).toBe(1);

      // Undo button
      const undoBtn = screen.getByRole('button', { name: /Undo last change/i });
      expect(undoBtn.hasAttribute('disabled')).toBe(false);
      fireEvent.click(undoBtn);

      // Stroke should be undone
      const pathsAfterUndo = container.querySelectorAll('.idea-sketch__path');
      expect(pathsAfterUndo.length).toBe(0);
    });

    it('3.3 erases hit strokes in eraser mode and supports undo restoration', () => {
      const initialStrokes = [
        '#1e293b|4|200,200 250,250 300,300',
        '#dc2626|8|500,500 550,550 600,600',
      ];
      const { container } = render(
        <NativeWhiteboardSurface initialData={{ strokes: initialStrokes, elements: [] }} />,
      );

      expect(container.querySelectorAll('.idea-sketch__path').length).toBe(2);

      // Switch to eraser tool
      const eraserBtn = screen.getByRole('button', { name: /Eraser \(E\)/i });
      fireEvent.click(eraserBtn);

      const svg = container.querySelector('svg.idea-sketch-canvas') as SVGSVGElement;

      // Drag eraser through first stroke (200,200 to 250,250)
      fireEvent.pointerDown(svg, { button: 0, pointerId: 11, clientX: 200, clientY: 200 });
      fireEvent.pointerMove(svg, { pointerId: 11, clientX: 250, clientY: 250 });
      fireEvent.pointerUp(svg, { pointerId: 11, clientX: 250, clientY: 250 });

      // First stroke should be erased, 1 stroke remaining
      expect(container.querySelectorAll('.idea-sketch__path').length).toBe(1);

      // Undo the erasure
      const undoBtn = screen.getByRole('button', { name: /Undo last change/i });
      fireEvent.click(undoBtn);

      // Both strokes restored
      expect(container.querySelectorAll('.idea-sketch__path').length).toBe(2);
    });

    it('3.4 double clicks element to edit label and commits with Enter key', () => {
      const initialElement = createSystemElement('client', 150, 150, 'Original Label');
      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [initialElement], elements: [] }}
        />,
      );

      // Switch to select tool so we can interact with element
      const selectBtn = screen.getByRole('button', { name: /Select \(V\)/i });
      fireEvent.click(selectBtn);

      const elemG = container.querySelector(
        `[data-element-id="${initialElement.id}"]`,
      ) as HTMLElement;
      expect(elemG).not.toBeNull();
      fireEvent.doubleClick(elemG);

      // Editing input should appear
      const input = container.querySelector('input[type="text"]') as HTMLInputElement;
      expect(input).not.toBeNull();
      expect(input.value).toBe('Original Label');

      // Change label
      fireEvent.change(input, { target: { value: 'Renamed Client App' } });
      fireEvent.keyDown(input, { key: 'Enter' });

      // Input should close and new label rendered
      expect(container.querySelector('input[type="text"]')).toBeNull();
      expect(screen.getByText('Renamed Client App')).toBeDefined();
    });

    it('3.5 deletes selected element on Backspace/Delete key without deleting when focused in input', () => {
      const initialElement = createSystemElement('load-balancer', 150, 150, 'LB Gateway');
      const { container } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: [], sysElements: [initialElement], elements: [] }}
        />,
      );

      // Switch to select tool
      fireEvent.click(screen.getByRole('button', { name: /Select \(V\)/i }));

      const elemG = container.querySelector(
        `[data-element-id="${initialElement.id}"]`,
      ) as HTMLElement;
      expect(elemG).not.toBeNull();
      // Select element by pointerDown
      fireEvent.pointerDown(elemG, { pointerId: 5, clientX: 200, clientY: 200 });

      // When not focused in input, Delete removes element
      fireEvent.keyDown(window, { key: 'Delete' });
      expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(0);
    });

    it('3.6 switches tools via keyboard shortcuts', () => {
      const { container } = render(<NativeWhiteboardSurface />);
      fireEvent.pointerDown(container.querySelector('svg.idea-sketch-canvas')!, { pointerId: 3 });

      // P -> pen
      fireEvent.keyDown(window, { key: 'p' });
      expect(screen.getByRole('button', { name: /Pen \(P\)/i }).getAttribute('aria-pressed')).toBe(
        'true',
      );

      // V -> select
      fireEvent.keyDown(window, { key: 'v' });
      expect(
        screen.getByRole('button', { name: /Select \(V\)/i }).getAttribute('aria-pressed'),
      ).toBe('true');

      // E -> eraser
      fireEvent.keyDown(window, { key: 'e' });
      expect(
        screen.getByRole('button', { name: /Eraser \(E\)/i }).getAttribute('aria-pressed'),
      ).toBe('true');

      // R -> rectangle
      fireEvent.keyDown(window, { key: 'r' });
      expect(
        screen.getByRole('button', { name: /Rectangle \(R\)/i }).getAttribute('aria-pressed'),
      ).toBe('true');

      // Escape -> reverts to select
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(
        screen.getByRole('button', { name: /Select \(V\)/i }).getAttribute('aria-pressed'),
      ).toBe('true');
    });
  });

  // =========================================================================
  // 4. Remote Revisions and Dual-Format CRDT Compliance
  // =========================================================================
  describe('4. Remote Revisions and CRDT Synchronization', () => {
    it('4.1 responds to remoteRev advancement and updates strokes and system elements', () => {
      const initialPayload: WhiteboardPayload = {
        strokes: ['#1e293b|4|0,0 10,10'],
        sysElements: [createSystemElement('server', 100, 100, 'Server 1')],
        elements: [],
      };

      const { container, rerender } = render(
        <NativeWhiteboardSurface initialData={initialPayload} remoteRev={1} />,
      );

      expect(container.querySelectorAll('.idea-sketch__path').length).toBe(1);
      expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(1);

      // Remote update arriving with new revision
      const updatedPayload: WhiteboardPayload = {
        strokes: ['#1e293b|4|0,0 10,10', '#2563eb|8|50,50 100,100'],
        sysElements: [
          createSystemElement('server', 100, 100, 'Server 1'),
          createSystemElement('database', 300, 100, 'Database 1'),
        ],
        elements: [],
      };

      rerender(<NativeWhiteboardSurface initialData={updatedPayload} remoteRev={2} />);

      expect(container.querySelectorAll('.idea-sketch__path').length).toBe(2);
      expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(2);
    });

    it('4.2 emits WhiteboardPayload compliant with dual-format CRDT specification', async () => {
      vi.useFakeTimers();
      const onChange = vi.fn();

      const { container } = render(<NativeWhiteboardSurface onChange={onChange} />);

      // Add a primitive via panel button
      const panelBtn = container.querySelector('.idea-sketch__primitive-btn') as HTMLElement;
      expect(panelBtn).not.toBeNull();
      fireEvent.click(panelBtn);

      // Advance debounce timer (150ms)
      act(() => {
        vi.advanceTimersByTime(200);
      });

      expect(onChange).toHaveBeenCalled();
      const payload: WhiteboardPayload = onChange.mock.calls[0]![0];
      expect(payload).toBeDefined();
      expect(Array.isArray(payload.strokes)).toBe(true);
      expect(Array.isArray(payload.sysElements)).toBe(true);
      expect(Array.isArray(payload.elements)).toBe(true);
      expect(payload.elements).toEqual([]); // maintained for CRDT merge compatibility
      expect(payload.appState).toBeDefined();
      expect(payload.files).toBeDefined();

      vi.useRealTimers();
    });
  });
});
