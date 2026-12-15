/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { IdeaWhiteboardCardBody } from '../IdeaWhiteboardCardBody';
import { type IdeaNote } from '../ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from '../ideaNodeTypes';
import type { IdeaBoardApi } from '../useIdeaBoardDocument';
import { type SystemDesignElement } from '../ideaSystemPrimitives';
import { encodeStroke, type SketchStroke } from '../ideaSketchStrokes';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

let noteSeq = 0;

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  noteSeq += 1;
  return {
    id: `sketch-challenger-${noteSeq}`,
    title: 'Adversarial Challenger Board',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sky',
    kind: 'whiteboard',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: '',
    shape: 'card',
    meta: {},
    media: '',
    strokes: [],
    x: 0,
    y: 0,
    width: 720,
    height: 520,
    sectionId: null,
    author: 'challenger',
    createdAt: 0,
    ...overrides,
  };
}

function makeBoard(overrides: Record<string, unknown> = {}) {
  return {
    canEdit: true,
    notes: [],
    links: [],
    checkpoint: vi.fn(),
    addStroke: vi.fn(() => true),
    removeStrokes: vi.fn(),
    clearStrokes: vi.fn(),
    setNoteMeta: vi.fn(),
    setNoteMedia: vi.fn(() => true),
    updateNote: vi.fn(),
    ...overrides,
  } as unknown as IdeaBoardApi & Record<string, ReturnType<typeof vi.fn>>;
}

function makeEnv(board: IdeaBoardApi) {
  return {
    board: () => board,
    selfName: () => 'challenger',
    peers: () => [],
    select: vi.fn(),
    openEditor: vi.fn(),
    inspect: vi.fn(),
    addLinked: vi.fn(() => 'new-card'),
    addLinkedMany: vi.fn(() => []),
    sendToToolkit: vi.fn(),
    openTool: vi.fn(),
    notify: vi.fn(),
    reveal: vi.fn(),
  } as unknown as IdeaNodeEnv & Record<string, ReturnType<typeof vi.fn>>;
}

function setup(
  options: {
    note?: Partial<IdeaNote>;
    board?: Record<string, unknown>;
    editing?: boolean;
    selected?: boolean;
  } = {},
) {
  const note = makeNote(options.note);
  const board = makeBoard(options.board);
  const env = makeEnv(board);
  const setEditing = vi.fn();
  const props: IdeaNodeBodyProps = {
    note,
    board,
    env,
    editing: options.editing ?? false,
    setEditing,
    selected: options.selected ?? true,
    far: false,
  };
  const view = render(<IdeaWhiteboardCardBody {...props} />);
  return { note, board, env, setEditing, props, view };
}

/** The canvas is 500×300 CSS px, so 1 px = 2 canvas units (scale = 1000 / 500 = 2). */
function stubCanvasRect() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    right: 500,
    bottom: 300,
    width: 500,
    height: 300,
    x: 0,
    y: 0,
    toJSON: () => {},
  });
}

function canvas(): SVGSVGElement {
  return screen.getByTestId('idea-sketch-canvas') as SVGSVGElement;
}

function choosePen() {
  fireEvent.click(screen.getByRole('button', { name: 'Pen (P)' }));
  fireEvent.click(screen.getByRole('button', { name: 'Ink pen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Medium stroke (2)' }));
}

function chooseEraser() {
  fireEvent.click(screen.getByRole('button', { name: 'Eraser (E)' }));
}

describe('Empirical Challenger: Milestone 1 Iteration 2 Gate Stress Suite', () => {
  describe('1. Corner Drag-Resize Handles: Inverted, Negative, and Boundary Clamping', () => {
    it('1.1 SE handle inverted drag (dragging up-left past top-left) clamps to min 60x40', () => {
      stubCanvasRect();
      const initialElements: SystemDesignElement[] = [
        {
          id: 'elem-se-invert',
          type: 'server',
          x: 200,
          y: 200,
          width: 140,
          height: 100,
          label: 'Server',
        },
      ];
      const { board } = setup({
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });

      const elem = canvas().querySelector('[data-element-id="elem-se-invert"]')!;
      fireEvent.pointerDown(elem); // select
      const seHandle = elem.querySelector('[data-handle="se"]')!;
      expect(seHandle).toBeTruthy();

      const canvasWrap = document.querySelector('.idea-sketch__canvas-wrap')!;
      // Start drag at SE handle (x: 340 virtual => 170px, y: 300 virtual => 150px)
      fireEvent.pointerDown(seHandle, { clientX: 170, clientY: 150, pointerId: 101 });
      // Drag SE handle far into negative space past the top-left corner (origX: 200, origY: 200)
      // clientX: 10 => dx = (10 - 170) * 2 = -320 units
      // clientY: 10 => dy = (10 - 150) * 2 = -280 units
      fireEvent.pointerMove(canvasWrap, { clientX: 10, clientY: 10, pointerId: 101 });
      fireEvent.pointerUp(canvasWrap, { clientX: 10, clientY: 10, pointerId: 101 });

      expect(board.setNoteMeta).toHaveBeenCalled();
      const calls = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls;
      const patch = calls[calls.length - 1]![1];
      const elements = JSON.parse(patch.sysElements);

      expect(elements[0].x).toBe(200); // stationary top-left
      expect(elements[0].y).toBe(200); // stationary top-left
      expect(elements[0].width).toBe(60); // strictly clamped to MIN_ELEM_W
      expect(elements[0].height).toBe(40); // strictly clamped to MIN_ELEM_H
    });

    it('1.2 NW handle inverted drag (dragging down-right past bottom-right) clamps to min 60x40', () => {
      stubCanvasRect();
      // Bottom-right is at x: 100 + 120 = 220, y: 100 + 80 = 180
      const initialElements: SystemDesignElement[] = [
        {
          id: 'elem-nw-invert',
          type: 'client',
          x: 100,
          y: 100,
          width: 120,
          height: 80,
          label: 'Client',
        },
      ];
      const { board } = setup({
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });

      const elem = canvas().querySelector('[data-element-id="elem-nw-invert"]')!;
      fireEvent.pointerDown(elem); // select
      const nwHandle = elem.querySelector('[data-handle="nw"]')!;
      expect(nwHandle).toBeTruthy();

      const canvasWrap = document.querySelector('.idea-sketch__canvas-wrap')!;
      // Start drag at NW corner (x: 100 virtual => 50px, y: 100 virtual => 50px)
      fireEvent.pointerDown(nwHandle, { clientX: 50, clientY: 50, pointerId: 102 });
      // Drag down and right way past bottom-right (virtual x: 500 => clientX: 250, virtual y: 400 => clientY: 200)
      fireEvent.pointerMove(canvasWrap, { clientX: 250, clientY: 200, pointerId: 102 });
      fireEvent.pointerUp(canvasWrap, { clientX: 250, clientY: 200, pointerId: 102 });

      expect(board.setNoteMeta).toHaveBeenCalled();
      const calls = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls;
      const patch = calls[calls.length - 1]![1];
      const elements = JSON.parse(patch.sysElements);

      // Bottom-right corner was at (220, 180). With clamping:
      // newX = 220 - 60 = 160
      // newY = 180 - 40 = 140
      expect(elements[0].x).toBe(160);
      expect(elements[0].y).toBe(140);
      expect(elements[0].width).toBe(60);
      expect(elements[0].height).toBe(40);
    });

    it('1.3 NE handle inverted drag (dragging down-left past bottom-left) clamps to min 60x40', () => {
      stubCanvasRect();
      // Bottom-left is at x: 200, y: 100 + 100 = 200
      const initialElements: SystemDesignElement[] = [
        {
          id: 'elem-ne-invert',
          type: 'queue',
          x: 200,
          y: 100,
          width: 140,
          height: 100,
          label: 'Queue',
        },
      ];
      const { board } = setup({
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });

      const elem = canvas().querySelector('[data-element-id="elem-ne-invert"]')!;
      fireEvent.pointerDown(elem);
      const neHandle = elem.querySelector('[data-handle="ne"]')!;
      expect(neHandle).toBeTruthy();

      const canvasWrap = document.querySelector('.idea-sketch__canvas-wrap')!;
      // Start at NE (x: 340 => 170px, y: 100 => 50px)
      fireEvent.pointerDown(neHandle, { clientX: 170, clientY: 50, pointerId: 103 });
      // Drag down and left past bottom-left corner
      fireEvent.pointerMove(canvasWrap, { clientX: 50, clientY: 250, pointerId: 103 });
      fireEvent.pointerUp(canvasWrap, { clientX: 50, clientY: 250, pointerId: 103 });

      expect(board.setNoteMeta).toHaveBeenCalled();
      const calls = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls;
      const patch = calls[calls.length - 1]![1];
      const elements = JSON.parse(patch.sysElements);

      expect(elements[0].x).toBe(200); // left edge stays at origX
      expect(elements[0].y).toBe(160); // bottom was 200 => newY clamped to 200 - 40 = 160
      expect(elements[0].width).toBe(60);
      expect(elements[0].height).toBe(40);
    });

    it('1.4 SW handle inverted drag (dragging up-right past top-right) clamps to min 60x40', () => {
      stubCanvasRect();
      // Top-right is at x: 150 + 150 = 300, y: 120
      const initialElements: SystemDesignElement[] = [
        {
          id: 'elem-sw-invert',
          type: 'cache',
          x: 150,
          y: 120,
          width: 150,
          height: 80,
          label: 'Cache',
        },
      ];
      const { board } = setup({
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });

      const elem = canvas().querySelector('[data-element-id="elem-sw-invert"]')!;
      fireEvent.pointerDown(elem);
      const swHandle = elem.querySelector('[data-handle="sw"]')!;
      expect(swHandle).toBeTruthy();

      const canvasWrap = document.querySelector('.idea-sketch__canvas-wrap')!;
      // Start at SW (x: 150 => 75px, y: 200 => 100px)
      fireEvent.pointerDown(swHandle, { clientX: 75, clientY: 100, pointerId: 104 });
      // Drag up and right past top-right corner
      fireEvent.pointerMove(canvasWrap, { clientX: 250, clientY: 10, pointerId: 104 });
      fireEvent.pointerUp(canvasWrap, { clientX: 250, clientY: 10, pointerId: 104 });

      expect(board.setNoteMeta).toHaveBeenCalled();
      const calls = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls;
      const patch = calls[calls.length - 1]![1];
      const elements = JSON.parse(patch.sysElements);

      // right was 300 => newX clamped to 300 - 60 = 240
      expect(elements[0].x).toBe(240);
      expect(elements[0].y).toBe(120); // top stays at origY
      expect(elements[0].width).toBe(60);
      expect(elements[0].height).toBe(40);
    });

    it('1.5 Out-of-bounds drag to extreme canvas coordinates respects virtual canvas constraints', () => {
      stubCanvasRect();
      const initialElements: SystemDesignElement[] = [
        { id: 'elem-oob', type: 'database', x: 100, y: 100, width: 100, height: 100, label: 'DB' },
      ];
      const { board } = setup({
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });

      const elem = canvas().querySelector('[data-element-id="elem-oob"]')!;
      fireEvent.pointerDown(elem);
      const seHandle = elem.querySelector('[data-handle="se"]')!;

      const canvasWrap = document.querySelector('.idea-sketch__canvas-wrap')!;
      // Drag SE to extreme positive coordinates (far beyond canvas)
      fireEvent.pointerDown(seHandle, { clientX: 100, clientY: 100, pointerId: 105 });
      fireEvent.pointerMove(canvasWrap, { clientX: 5000, clientY: 5000, pointerId: 105 });
      fireEvent.pointerUp(canvasWrap, { clientX: 5000, clientY: 5000, pointerId: 105 });

      expect(board.setNoteMeta).toHaveBeenCalled();
      const calls = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls;
      const patch = calls[calls.length - 1]![1];
      const elements = JSON.parse(patch.sysElements);

      // Canvas width is 1000 virtual units. With origX = 100, max width is 1000 - 100 = 900
      expect(elements[0].width).toBeLessThanOrEqual(900);
      expect(elements[0].x + elements[0].width).toBeLessThanOrEqual(1000);
      expect(Number.isFinite(elements[0].width)).toBe(true);
      expect(Number.isFinite(elements[0].height)).toBe(true);
    });

    it('1.6 Rapid high-frequency pointerMove sequence does not induce NaN or corrupt dimensions', () => {
      stubCanvasRect();
      const initialElements: SystemDesignElement[] = [
        {
          id: 'elem-jitter',
          type: 'server',
          x: 200,
          y: 150,
          width: 120,
          height: 80,
          label: 'Jitter',
        },
      ];
      const { board } = setup({
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });

      const elem = canvas().querySelector('[data-element-id="elem-jitter"]')!;
      fireEvent.pointerDown(elem);
      const seHandle = elem.querySelector('[data-handle="se"]')!;
      const canvasWrap = document.querySelector('.idea-sketch__canvas-wrap')!;

      fireEvent.pointerDown(seHandle, { clientX: 160, clientY: 115, pointerId: 106 });

      // Simulate 50 erratic mouse move events rapidly across quadrants
      for (let i = 0; i < 50; i++) {
        const clientX = (i % 2 === 0 ? 50 : 250) + (i % 7) * 10;
        const clientY = (i % 3 === 0 ? 30 : 200) + (i % 5) * 8;
        fireEvent.pointerMove(canvasWrap, { clientX, clientY, pointerId: 106 });
      }

      fireEvent.pointerUp(canvasWrap, { clientX: 200, clientY: 150, pointerId: 106 });

      expect(board.setNoteMeta).toHaveBeenCalled();
      const calls = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls;
      const patch = calls[calls.length - 1]![1];
      const elements = JSON.parse(patch.sysElements);

      expect(elements[0].width).toBeGreaterThanOrEqual(60);
      expect(elements[0].height).toBeGreaterThanOrEqual(40);
      expect(Number.isNaN(elements[0].width)).toBe(false);
      expect(Number.isNaN(elements[0].height)).toBe(false);
      expect(Number.isNaN(elements[0].x)).toBe(false);
      expect(Number.isNaN(elements[0].y)).toBe(false);
    });

    it('1.7 Zero-delta click on corner handle does not dispatch unneeded mutations', () => {
      stubCanvasRect();
      const initialElements: SystemDesignElement[] = [
        {
          id: 'elem-noclick',
          type: 'client',
          x: 100,
          y: 100,
          width: 120,
          height: 80,
          label: 'ZeroDelta',
        },
      ];
      const { board } = setup({
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });

      const elem = canvas().querySelector('[data-element-id="elem-noclick"]')!;
      fireEvent.pointerDown(elem);
      const seHandle = elem.querySelector('[data-handle="se"]')!;
      const canvasWrap = document.querySelector('.idea-sketch__canvas-wrap')!;

      // Click handle without moving
      fireEvent.pointerDown(seHandle, { clientX: 110, clientY: 90, pointerId: 107 });
      fireEvent.pointerUp(canvasWrap, { clientX: 110, clientY: 90, pointerId: 107 });

      // setNoteMeta should NOT have been called for resizing because moved is false
      expect(board.setNoteMeta).not.toHaveBeenCalled();
    });
  });

  describe('2. Drawing Mode Pass-Through: Ink Drawing and Erasing Over Primitives', () => {
    it('2.1 Freehand drawing over a primitive dispatches strokes and does not trigger element selection or movement', () => {
      stubCanvasRect();
      const initialElements: SystemDesignElement[] = [
        {
          id: 'elem-draw-overlap',
          type: 'database',
          x: 50,
          y: 50,
          width: 150,
          height: 120,
          label: 'Target DB',
        },
      ];
      const { board } = setup({
        editing: true, // drawing mode
        note: { strokes: [], meta: { sysElements: JSON.stringify(initialElements) } },
      });

      choosePen();
      const svg = canvas();
      const elem = svg.querySelector('[data-element-id="elem-draw-overlap"]')!;
      expect(elem).toBeTruthy();

      // Ensure system layer has pointer-events: none in drawing mode
      const sysLayer = svg.querySelector('.idea-sketch__system-layer') as SVGGElement;
      expect(sysLayer.style.pointerEvents).toBe('none');

      // Click on element coordinates in drawing mode
      fireEvent.pointerDown(svg, { clientX: 50, clientY: 50, button: 0, pointerId: 201 });
      fireEvent.pointerMove(svg, { clientX: 70, clientY: 70, pointerId: 201 });
      fireEvent.pointerUp(svg, { clientX: 70, clientY: 70, pointerId: 201 });

      // Stroke is added to board
      expect(board.addStroke).toHaveBeenCalled();
      // Element is NOT selected
      expect(elem.classList.contains('idea-sketch__sys-elem--selected')).toBe(false);
      // No metadata modification for element
      expect(board.setNoteMeta).not.toHaveBeenCalled();
    });

    it('2.2 Eraser tool passes through over primitives to erase underlying strokes', () => {
      stubCanvasRect();
      const testStroke: SketchStroke = {
        points: [
          [50, 50],
          [60, 60],
          [70, 70],
        ],
        color: '#000000',
        size: 8,
        mode: 'pen',
      };
      const encoded = encodeStroke(testStroke)!;

      const initialElements: SystemDesignElement[] = [
        {
          id: 'elem-eraser-overlap',
          type: 'server',
          x: 40,
          y: 40,
          width: 100,
          height: 80,
          label: 'Erase Under Me',
        },
      ];

      const { board } = setup({
        editing: true, // drawing mode
        note: { strokes: [encoded], meta: { sysElements: JSON.stringify(initialElements) } },
      });

      chooseEraser();

      const svg = canvas();
      // Swipe eraser directly across primitive and stroke
      fireEvent.pointerDown(svg, { clientX: 25, clientY: 25, button: 0, pointerId: 202 });
      fireEvent.pointerMove(svg, { clientX: 35, clientY: 35, pointerId: 202 });
      fireEvent.pointerUp(svg, { clientX: 35, clientY: 35, pointerId: 202 });

      // Eraser removes stroke without interference from primitive
      expect(board.removeStrokes).toHaveBeenCalled();
      expect(board.setNoteMeta).not.toHaveBeenCalled();
    });

    it('2.3 Rapid drawing strokes crossing multiple primitives register all strokes cleanly', () => {
      stubCanvasRect();
      const initialElements: SystemDesignElement[] = [
        { id: 'p1', type: 'client', x: 20, y: 50, width: 80, height: 60, label: 'C1' },
        { id: 'p2', type: 'load-balancer', x: 120, y: 50, width: 80, height: 60, label: 'LB1' },
        { id: 'p3', type: 'server', x: 220, y: 50, width: 80, height: 60, label: 'S1' },
      ];
      const { board } = setup({
        editing: true,
        note: { strokes: [], meta: { sysElements: JSON.stringify(initialElements) } },
      });

      choosePen();
      const svg = canvas();

      // Draw 3 rapid lines cutting across all three primitives
      for (let s = 0; s < 3; s++) {
        fireEvent.pointerDown(svg, {
          clientX: 10,
          clientY: 30 + s * 10,
          button: 0,
          pointerId: 210 + s,
        });
        fireEvent.pointerMove(svg, { clientX: 150, clientY: 30 + s * 10, pointerId: 210 + s });
        fireEvent.pointerUp(svg, { clientX: 150, clientY: 30 + s * 10, pointerId: 210 + s });
      }

      expect(board.addStroke).toHaveBeenCalledTimes(3);
    });
  });

  describe('3. Deletion Keydown Scoping & Active Form Focus', () => {
    it('3.1 Backspace/Delete ignored when card is selected=false', () => {
      const initialElements: SystemDesignElement[] = [
        {
          id: 'elem-dormant',
          type: 'cache',
          x: 50,
          y: 50,
          width: 120,
          height: 70,
          label: 'Dormant',
        },
      ];
      const { board } = setup({
        selected: false,
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });

      fireEvent.keyDown(window, { key: 'Backspace' });
      fireEvent.keyDown(window, { key: 'Delete' });

      expect(board.setNoteMeta).not.toHaveBeenCalled();
    });

    it('3.2 Deselecting card clears active element selection and disarms deletion listener', () => {
      const initialElements: SystemDesignElement[] = [
        {
          id: 'elem-disarm',
          type: 'queue',
          x: 50,
          y: 50,
          width: 120,
          height: 70,
          label: 'Disarm Target',
        },
      ];
      const { board, view, props } = setup({
        selected: true,
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });

      const elem = canvas().querySelector('[data-element-id="elem-disarm"]')!;
      fireEvent.pointerDown(elem); // Selected!
      expect(elem.classList.contains('idea-sketch__sys-elem--selected')).toBe(true);

      // Now parent board deselects this card (e.g. user clicked another card)
      view.rerender(<IdeaWhiteboardCardBody {...props} selected={false} />);

      // Pressing Delete now MUST NOT delete the element
      fireEvent.keyDown(window, { key: 'Delete' });
      expect(board.setNoteMeta).not.toHaveBeenCalled();
    });

    it('3.3 Backspace/Delete ignored when active focus is inside an input, textarea, or contentEditable', () => {
      const initialElements: SystemDesignElement[] = [
        {
          id: 'elem-input-safe',
          type: 'database',
          x: 50,
          y: 50,
          width: 100,
          height: 100,
          label: 'Safe DB',
        },
      ];
      const { board } = setup({
        selected: true,
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });

      const elem = canvas().querySelector('[data-element-id="elem-input-safe"]')!;
      fireEvent.pointerDown(elem); // Select element

      // Create an active input and textarea in the DOM
      const testInput = document.createElement('input');
      document.body.appendChild(testInput);
      testInput.focus();

      // Press Backspace while typing in input
      fireEvent.keyDown(testInput, { key: 'Backspace' });
      expect(board.setNoteMeta).not.toHaveBeenCalled();

      // Test with textarea
      const testTextarea = document.createElement('textarea');
      document.body.appendChild(testTextarea);
      testTextarea.focus();

      fireEvent.keyDown(testTextarea, { key: 'Delete' });
      expect(board.setNoteMeta).not.toHaveBeenCalled();

      // Clean up dom elements
      document.body.removeChild(testInput);
      document.body.removeChild(testTextarea);
    });

    it('3.4 With multiple elements, only the selected element is removed and others are preserved intact', () => {
      const initialElements: SystemDesignElement[] = [
        { id: 'e1', type: 'client', x: 10, y: 10, width: 120, height: 80, label: 'C1' },
        { id: 'e2', type: 'load-balancer', x: 150, y: 10, width: 140, height: 70, label: 'LB1' },
        { id: 'e3', type: 'server', x: 310, y: 10, width: 130, height: 90, label: 'S1' },
        { id: 'e4', type: 'database', x: 460, y: 10, width: 100, height: 110, label: 'DB1' },
      ];
      const { board, note } = setup({
        selected: true,
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });

      // Select element e2
      const elem2 = canvas().querySelector('[data-element-id="e2"]')!;
      fireEvent.pointerDown(elem2);

      // Delete e2
      fireEvent.keyDown(window, { key: 'Delete' });

      expect(board.setNoteMeta).toHaveBeenCalledWith(
        note.id,
        expect.objectContaining({
          sysElements: expect.any(String),
        }),
      );

      const calls = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls;
      const patch = calls[calls.length - 1]![1];
      const remaining: SystemDesignElement[] = JSON.parse(patch.sysElements);

      expect(remaining).toHaveLength(3);
      expect(remaining.map((r) => r.id)).toEqual(['e1', 'e3', 'e4']);
      expect(remaining[0].label).toBe('C1');
      expect(remaining[1].label).toBe('S1');
      expect(remaining[2].label).toBe('DB1');
    });

    it('3.5 Escape key dismisses active element selection without deleting it', () => {
      const initialElements: SystemDesignElement[] = [
        { id: 'elem-esc', type: 'cache', x: 50, y: 50, width: 120, height: 70, label: 'Esc Cache' },
      ];
      const { board } = setup({
        selected: true,
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });

      const elem = canvas().querySelector('[data-element-id="elem-esc"]')!;
      fireEvent.pointerDown(elem); // Select
      expect(elem.querySelector('.idea-sketch__sys-selection')).toBeTruthy();

      // Press Escape
      fireEvent.keyDown(window, { key: 'Escape' });

      // No deletion occurred
      expect(board.setNoteMeta).not.toHaveBeenCalled();

      // Next Delete press does nothing because selection was cleared
      fireEvent.keyDown(window, { key: 'Delete' });
      expect(board.setNoteMeta).not.toHaveBeenCalled();
    });
  });
});
