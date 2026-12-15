/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import {
  DEFAULT_PRIMITIVE_CONFIGS,
  MAX_LABEL_LENGTH,
  MAX_SYSTEM_ELEMENTS,
  SYSTEM_PRIMITIVE_TYPES,
  createSystemElement,
  decodeSystemElements,
  encodeSystemElements,
  renderSystemElementSvg,
  sanitizeSystemElement,
  screenToVirtual,
  systemElementsBounds,
  type SystemDesignElement,
} from '../ideaSystemPrimitives';
import { SKETCH_WIDTH, sketchSvgMarkup, sketchViewHeight } from '../ideaSketchStrokes';
import { IDEA_META_VALUE_LIMIT, type IdeaNote } from '../ideaBoardDocument';
import { IdeaWhiteboardCardBody, SKETCH_NODE } from '../IdeaWhiteboardCardBody';
import type { IdeaNodeEnv } from '../ideaNodeTypes';
import type { IdeaBoardApi } from '../useIdeaBoardDocument';

afterEach(() => {
  cleanup();
});

let noteIdCounter = 0;
function makeTestNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  noteIdCounter += 1;
  return {
    id: `sketch-stress-${noteIdCounter}`,
    title: 'Adversarial Test Sketch',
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
    createdAt: Date.now(),
    ...overrides,
  };
}

function makeMockBoard(overrides: Partial<IdeaBoardApi> = {}): IdeaBoardApi {
  const notesMap = new Map<string, IdeaNote>();
  return {
    canEdit: true,
    isGuest: false,
    notes: [],
    sections: [],
    links: [],
    timerEndsAt: null,
    checkpoint: vi.fn(),
    addStroke: vi.fn().mockReturnValue(true),
    removeStrokes: vi.fn(),
    clearStrokes: vi.fn(),
    setNoteMeta: vi.fn((id, patch) => {
      const existing = notesMap.get(id);
      if (existing) {
        existing.meta = { ...existing.meta, ...patch };
      }
    }),
    setNoteSize: vi.fn(),
    setNotePos: vi.fn(),
    removeNote: vi.fn(),
    addLinkedNote: vi.fn(),
    ...overrides,
  } as unknown as IdeaBoardApi;
}

function makeMockEnv(overrides: Partial<IdeaNodeEnv> = {}): IdeaNodeEnv {
  return {
    board: () => makeMockBoard(),
    notify: vi.fn(),
    select: vi.fn(),
    reveal: vi.fn(),
    addLinked: vi.fn().mockReturnValue('new-note-id'),
    sendToToolkit: vi.fn(),
    ...overrides,
  } as unknown as IdeaNodeEnv;
}

describe('Challenger M1 Stress: Coordinate Conversion & Boundary Drops', () => {
  const containerRect = { left: 100, top: 100, width: 800, height: 600 };
  const viewHeight = sketchViewHeight(containerRect.width, containerRect.height);

  it('1.1 clamps extreme out-of-bounds drop coordinates to [0, SKETCH_WIDTH] and [0, viewHeight]', () => {
    // Extreme negative coordinates
    const neg = screenToVirtual(-999999, -888888, containerRect);
    expect(neg.x).toBe(0);
    expect(neg.y).toBe(0);

    // Extreme positive coordinates
    const pos = screenToVirtual(9999999, 8888888, containerRect);
    expect(pos.x).toBe(SKETCH_WIDTH);
    expect(pos.y).toBe(viewHeight);

    // JavaScript safe integer limits
    const maxSafe = screenToVirtual(
      Number.MAX_SAFE_INTEGER,
      Number.MAX_SAFE_INTEGER,
      containerRect,
    );
    expect(maxSafe.x).toBe(SKETCH_WIDTH);
    expect(maxSafe.y).toBe(viewHeight);
  });

  it('1.2 correctly projects exact perimeter coordinates without drift', () => {
    // Top-left
    const tl = screenToVirtual(containerRect.left, containerRect.top, containerRect);
    expect(tl.x).toBe(0);
    expect(tl.y).toBe(0);

    // Bottom-right
    const br = screenToVirtual(
      containerRect.left + containerRect.width,
      containerRect.top + containerRect.height,
      containerRect,
    );
    expect(br.x).toBe(SKETCH_WIDTH);
    expect(br.y).toBe(viewHeight);

    // Exact center
    const center = screenToVirtual(
      containerRect.left + containerRect.width / 2,
      containerRect.top + containerRect.height / 2,
      containerRect,
    );
    expect(center.x).toBe(500);
    expect(center.y).toBe(Math.round(viewHeight / 2));
  });

  it('1.3 guards against non-finite (NaN, Infinity) coordinates gracefully', () => {
    const nanRes = screenToVirtual(NaN, NaN, containerRect);
    expect(nanRes).toEqual({ x: 0, y: 0 });

    const infRes = screenToVirtual(Infinity, -Infinity, containerRect);
    expect(infRes).toEqual({ x: 0, y: 0 });
  });

  it('1.4 guards against degenerate container rectangles (zero or negative size)', () => {
    const zeroRect = { left: 0, top: 0, width: 0, height: 0 };
    expect(screenToVirtual(100, 100, zeroRect)).toEqual({ x: 0, y: 0 });

    const negRect = { left: 50, top: 50, width: -400, height: -300 };
    expect(screenToVirtual(100, 100, negRect)).toEqual({ x: 0, y: 0 });
  });

  it('1.5 rounds fractional sub-pixel coordinates to integers', () => {
    const frac = screenToVirtual(145.678, 234.891, containerRect);
    expect(Number.isInteger(frac.x)).toBe(true);
    expect(Number.isInteger(frac.y)).toBe(true);
  });

  it('1.6 sanitizes elements placed at perimeter boundaries ensuring complete containment', () => {
    // Placed at (SKETCH_WIDTH, viewHeight) -> should clamp so x + width <= SKETCH_WIDTH and y + height <= viewHeight
    const raw = {
      id: 'perimeter-test',
      type: 'server',
      x: SKETCH_WIDTH,
      y: viewHeight,
      width: 130,
      height: 90,
      label: 'Edge Server',
    };
    const sanitized = sanitizeSystemElement(raw, viewHeight);
    expect(sanitized).not.toBeNull();
    expect(sanitized!.x).toBe(SKETCH_WIDTH - 130);
    expect(sanitized!.y).toBe(viewHeight - 90);
    expect(sanitized!.x + sanitized!.width).toBeLessThanOrEqual(SKETCH_WIDTH);
    expect(sanitized!.y + sanitized!.height).toBeLessThanOrEqual(viewHeight);
  });
});

describe('Challenger M1 Stress: Rapid Burst Drops, Capacity & ID Uniqueness', () => {
  it('2.1 caps system elements at MAX_SYSTEM_ELEMENTS (100) under a 150-item burst', () => {
    const burst: SystemDesignElement[] = [];
    for (let i = 0; i < 150; i++) {
      const type = SYSTEM_PRIMITIVE_TYPES[i % SYSTEM_PRIMITIVE_TYPES.length]!;
      burst.push(createSystemElement(type, (i * 5) % 800, (i * 5) % 600, `Burst ${i}`));
    }
    expect(burst.length).toBe(150);

    const encoded = encodeSystemElements(burst);
    expect(encoded).not.toBeNull();

    const decoded = decodeSystemElements(encoded);
    expect(decoded.length).toBe(MAX_SYSTEM_ELEMENTS);
    expect(decoded.length).toBe(100);
  });

  it('2.2 guarantees zero ID collisions across 1,000 rapid sequential generations', () => {
    const ids = new Set<string>();
    const total = 1000;
    for (let i = 0; i < total; i++) {
      const type = SYSTEM_PRIMITIVE_TYPES[i % SYSTEM_PRIMITIVE_TYPES.length]!;
      const el = createSystemElement(type);
      ids.add(el.id);
    }
    expect(ids.size).toBe(total);
  });

  it('2.3 respects IDEA_META_VALUE_LIMIT (16KB) and does not produce oversized JSON', () => {
    // Create elements with maximum label length (128 chars)
    const longLabel = 'X'.repeat(MAX_LABEL_LENGTH);
    const heavyElements: SystemDesignElement[] = [];
    for (let i = 0; i < 80; i++) {
      heavyElements.push(createSystemElement('database', i * 10, i * 8, `${longLabel}-${i}`));
    }

    const encoded = encodeSystemElements(heavyElements);
    if (encoded !== null) {
      expect(encoded.length).toBeLessThanOrEqual(IDEA_META_VALUE_LIMIT);
    }
  });

  it('2.4 handles rapid empty / clear / re-add cycles without state corruption', () => {
    let currentElements: SystemDesignElement[] = [];
    let expectedCount = 0;
    for (let cycle = 0; cycle < 10; cycle++) {
      // Add 5
      for (let j = 0; j < 5; j++) {
        currentElements.push(createSystemElement('queue', j * 20, j * 20));
      }
      expectedCount += 5;
      let enc = encodeSystemElements(currentElements);
      let dec = decodeSystemElements(enc);
      expect(dec.length).toBe(expectedCount);

      if (cycle === 4) {
        // Clear halfway
        currentElements = [];
        expectedCount = 0;
        enc = encodeSystemElements(currentElements);
        expect(enc).toBeNull();
        dec = decodeSystemElements(enc);
        expect(dec).toEqual([]);
      }
    }
  });
});

describe('Challenger M1 Stress: Malformed & Corrupted Metadata JSON Resilience', () => {
  it('3.1 gracefully returns empty array for completely broken JSON', () => {
    const malformedInputs = [
      '{ not even json',
      '[{ id: "unquoted" }]',
      '<svg><rect/></svg>',
      'undefined',
      'NaN',
      '{"truncated": [1, 2, ',
      '',
      '   \n\t  ',
      null,
      undefined,
      12345,
      {},
    ];

    for (const input of malformedInputs) {
      expect(() => {
        const result = decodeSystemElements(input as unknown as string);
        expect(Array.isArray(result)).toBe(true);
        expect(result.length).toBe(0);
      }).not.toThrow();
    }
  });

  it('3.2 rejects valid JSON of non-array top-level structures', () => {
    const nonArrayJson = [
      '{"id": "elem-1", "type": "server"}',
      '"just a string"',
      '123456',
      'true',
      'false',
      'null',
    ];

    for (const json of nonArrayJson) {
      const res = decodeSystemElements(json);
      expect(res).toEqual([]);
    }
  });

  it('3.3 filters corrupted and invalid entries inside an array while keeping valid ones', () => {
    const mixedArray = [
      null,
      undefined,
      42,
      'invalid-string',
      {},
      { id: '' },
      { id: '   ' },
      { id: 123 },
      { id: 'valid-1', type: 'not-a-real-type' },
      {
        id: 'valid-2',
        type: 'server',
        x: 50,
        y: 50,
        width: 130,
        height: 90,
        label: 'Valid Server',
      },
      { id: 'valid-3', type: 'database', x: 'invalid-x', y: null, width: -20, height: 999999 },
    ];

    const json = JSON.stringify(mixedArray);
    const decoded = decodeSystemElements(json);

    expect(decoded.length).toBe(2);
    expect(decoded[0]!.id).toBe('valid-2');
    expect(decoded[0]!.type).toBe('server');

    expect(decoded[1]!.id).toBe('valid-3');
    expect(decoded[1]!.type).toBe('database');
    expect(decoded[1]!.x).toBe(0); // defaulted from non-finite
    expect(decoded[1]!.y).toBe(0); // defaulted from non-finite
    expect(decoded[1]!.width).toBe(40); // clamped to minWidth 40
    expect(decoded[1]!.height).toBe(600); // clamped to maxHeight 600
  });

  it('3.4 clamps hostile geometry bounds: negative sizes, extreme coordinates', () => {
    const hostile = {
      id: 'hostile-geom',
      type: 'cache',
      x: -50000,
      y: -99999,
      width: -1000,
      height: 999999,
      label: 'Hostile',
    };

    const sanitized = sanitizeSystemElement(hostile, 722);
    expect(sanitized).not.toBeNull();
    expect(sanitized!.x).toBe(0);
    expect(sanitized!.y).toBe(0);
    expect(sanitized!.width).toBe(40); // minimum width
    expect(sanitized!.height).toBe(600); // maximum height
  });

  it('3.5 resists prototype pollution payloads in JSON metadata', () => {
    const maliciousJson = JSON.stringify([
      {
        id: 'polluter',
        type: 'server',
        __proto__: { isAdmin: true },
        constructor: { prototype: { isVulnerable: true } },
        x: 10,
        y: 10,
        width: 100,
        height: 80,
        label: 'Polluter',
      },
    ]);

    const decoded = decodeSystemElements(maliciousJson);
    expect(decoded.length).toBe(1);
    expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();
    expect(({} as Record<string, unknown>).isVulnerable).toBeUndefined();
  });
});

describe('Challenger M1 Stress: Oversized Labels, XSS & Unicode Handling', () => {
  it('4.1 truncates oversized labels exceeding MAX_LABEL_LENGTH (128)', () => {
    const oversized = 'A'.repeat(5000);
    const elem = createSystemElement('client', 10, 10, oversized);
    const sanitized = sanitizeSystemElement(elem);
    expect(sanitized).not.toBeNull();
    expect(sanitized!.label.length).toBe(MAX_LABEL_LENGTH);
    expect(sanitized!.label).toBe('A'.repeat(MAX_LABEL_LENGTH));
  });

  it('4.2 sanitizes hostile XSS injection vectors during SVG rendering', () => {
    const xssVectors = [
      '<script>alert("xss")</script>',
      '<img src="x" onerror="alert(1)">',
      '"><svg onload="alert(1)">',
      '& < > " \' /',
      'Database<!-- secret -->',
    ];

    for (const vector of xssVectors) {
      const elem: SystemDesignElement = {
        id: 'xss-elem',
        type: 'database',
        x: 100,
        y: 100,
        width: 100,
        height: 110,
        label: vector,
      };

      const svg = renderSystemElementSvg(elem);
      // Verify raw unescaped script tags are never present
      expect(svg).not.toContain('<script>');
      expect(svg).not.toContain('onload="alert(1)"');
      expect(svg).not.toContain('onerror="alert(1)"');

      // Verify essential XML escaping
      if (vector.includes('<')) expect(svg).toContain('&lt;');
      if (vector.includes('>')) expect(svg).toContain('&gt;');
      if (vector.includes('&')) expect(svg).toContain('&amp;');
    }
  });

  it('4.3 correctly handles complex multi-byte unicode, emojis, RTL and math symbols', () => {
    const unicodeLabels = [
      '🚀 Microservice v2.0 🔥',
      'خادم قاعدة البيانات الرئيسي', // Arabic RTL
      '分散キャッシュ クラスタ', // Japanese
      '分布式消息队列 (Kafka)', // Chinese
      'Math: ∑(x_i) ≥ 1000 & x ≠ 0',
      '👨‍👩‍👧‍👦 Family Cluster', // Multi-codepoint emoji with ZWJ
    ];

    for (const label of unicodeLabels) {
      const elem = createSystemElement('server', 50, 50, label);
      const encoded = encodeSystemElements([elem]);
      expect(encoded).not.toBeNull();

      const decoded = decodeSystemElements(encoded);
      expect(decoded.length).toBe(1);
      expect(decoded[0]!.label).toBe(label);

      const svg = renderSystemElementSvg(decoded[0]!);
      expect(svg).toContain('class="sys-element"');
    }
  });

  it('4.4 generates fully valid XML in SVG export that parses cleanly with DOMParser', () => {
    const elements: SystemDesignElement[] = SYSTEM_PRIMITIVE_TYPES.map((type, idx) => ({
      id: `elem-${type}-${idx}`,
      type,
      x: 50 + idx * 120,
      y: 50 + (idx % 2) * 150,
      width: DEFAULT_PRIMITIVE_CONFIGS[type].defaultWidth,
      height: DEFAULT_PRIMITIVE_CONFIGS[type].defaultHeight,
      label: `${DEFAULT_PRIMITIVE_CONFIGS[type].label} <&>`,
    }));

    const svgMarkup = sketchSvgMarkup([], {
      box: { x: 0, y: 0, width: 1000, height: 722 },
      width: 1000,
      height: 722,
      elements,
    });

    const parser = new DOMParser();
    const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
    const parserError = doc.querySelector('parsererror');
    expect(parserError).toBeNull();

    const renderedElements = doc.querySelectorAll('.sys-element');
    expect(renderedElements.length).toBe(SYSTEM_PRIMITIVE_TYPES.length);
  });
});

describe('Challenger M1 Stress: Canvas Wedging & Interaction Invariants', () => {
  it('5.1 ensures .nodrag is present on system panel and elements, but NOT on canvas wrap', () => {
    const note = makeTestNote();
    const board = makeMockBoard();
    const env = makeMockEnv();

    const { container } = render(
      <IdeaWhiteboardCardBody
        note={note}
        board={board}
        env={env}
        editing={false}
        setEditing={vi.fn()}
        selected={true}
        far={false}
      />,
    );

    // System panel MUST have .nodrag
    const panel = container.querySelector('.idea-sketch__system-panel');
    expect(panel).not.toBeNull();
    expect(panel!.classList.contains('nodrag')).toBe(true);

    // Canvas wrap MUST NOT have .nodrag (card dragging on board remains functional)
    const canvasWrap = container.querySelector('.idea-sketch__canvas-wrap');
    expect(canvasWrap).not.toBeNull();
    expect(canvasWrap!.classList.contains('nodrag')).toBe(false);

    // Canvas SVG outside draw mode MUST NOT have .nodrag
    const svg = container.querySelector('.idea-sketch__svg');
    expect(svg).not.toBeNull();
    expect(svg!.classList.contains('nodrag')).toBe(false);
  });

  it('5.2 safely ignores drop events with unknown or corrupted primitive types', () => {
    const note = makeTestNote();
    const board = makeMockBoard();
    const env = makeMockEnv();

    const { container } = render(
      <IdeaWhiteboardCardBody
        note={note}
        board={board}
        env={env}
        editing={false}
        setEditing={vi.fn()}
        selected={true}
        far={false}
      />,
    );

    const canvasWrap = container.querySelector('.idea-sketch__canvas-wrap')!;

    // Dispatch drop with invalid primitive type
    fireEvent.drop(canvasWrap, {
      clientX: 200,
      clientY: 200,
      dataTransfer: {
        getData: (format: string) => (format === 'text/plain' ? 'malicious-primitive' : ''),
      },
    });

    expect(board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('5.3 shields all mutation handlers when board is readOnly (canEdit: false)', () => {
    const note = makeTestNote();
    const board = makeMockBoard({ canEdit: false });
    const env = makeMockEnv();

    const { container } = render(
      <IdeaWhiteboardCardBody
        note={note}
        board={board}
        env={env}
        editing={false}
        setEditing={vi.fn()}
        selected={true}
        far={false}
      />,
    );

    // Buttons in system panel should be disabled
    const buttons = container.querySelectorAll('.idea-sketch__primitive-btn');
    expect(buttons.length).toBe(SYSTEM_PRIMITIVE_TYPES.length);
    buttons.forEach((btn) => {
      expect((btn as HTMLButtonElement).disabled).toBe(true);
      expect(btn.getAttribute('draggable')).toBe('false');
    });

    // Clicking a button should NOT invoke setNoteMeta
    fireEvent.click(buttons[0]!);
    expect(board.setNoteMeta).not.toHaveBeenCalled();

    // Dropping on canvas should NOT invoke setNoteMeta
    const canvasWrap = container.querySelector('.idea-sketch__canvas-wrap')!;
    fireEvent.drop(canvasWrap, {
      clientX: 200,
      clientY: 200,
      dataTransfer: {
        getData: (format: string) => (format === 'text/plain' ? 'server' : ''),
      },
    });
    expect(board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('5.4 handles keyboard deletion gracefully when no element is selected or non-existent element', () => {
    const note = makeTestNote();
    const board = makeMockBoard();
    const env = makeMockEnv();

    render(
      <IdeaWhiteboardCardBody
        note={note}
        board={board}
        env={env}
        editing={false}
        setEditing={vi.fn()}
        selected={true}
        far={false}
      />,
    );

    // Press Backspace and Delete without selecting anything
    fireEvent.keyDown(window, { key: 'Backspace' });
    fireEvent.keyDown(window, { key: 'Delete' });

    expect(board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('5.5 computes accurate bounding box for single, multi, and empty element arrays', () => {
    expect(systemElementsBounds([])).toBeNull();

    const single: SystemDesignElement[] = [
      { id: '1', type: 'server', x: 100, y: 150, width: 130, height: 90, label: 'Server' },
    ];
    expect(systemElementsBounds(single)).toEqual({
      x: 100,
      y: 150,
      width: 130,
      height: 90,
    });

    const multi: SystemDesignElement[] = [
      { id: '1', type: 'server', x: 100, y: 150, width: 130, height: 90, label: 'Server' },
      { id: '2', type: 'database', x: 400, y: 300, width: 100, height: 110, label: 'DB' },
    ];
    expect(systemElementsBounds(multi)).toEqual({
      x: 100,
      y: 150,
      width: 400, // 400 + 100 - 100 = 400
      height: 260, // 300 + 110 - 150 = 260
    });
  });
});

describe('Challenger M1 Stress: Interactive Selection, Live Dragging & Inline Editing', () => {
  it('6.1 selects element on pointer down, clamps movement at boundaries, and commits on pointer up', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 100,
      right: 600,
      bottom: 400,
      width: 500,
      height: 300,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    } as DOMRect);

    const initialElements: SystemDesignElement[] = [
      {
        id: 'elem-move-1',
        type: 'server',
        x: 200,
        y: 200,
        width: 130,
        height: 90,
        label: 'API Server',
      },
    ];
    const note = makeTestNote({
      meta: { sysElements: encodeSystemElements(initialElements)! },
    });
    const board = makeMockBoard();
    const env = makeMockEnv();

    const { container } = render(
      <IdeaWhiteboardCardBody
        note={note}
        board={board}
        env={env}
        editing={false}
        setEditing={vi.fn()}
        selected={true}
        far={false}
      />,
    );

    const elemGroup = container.querySelector('[data-element-id="elem-move-1"]')!;
    expect(elemGroup).not.toBeNull();

    // Pointer down on element
    fireEvent.pointerDown(elemGroup, { clientX: 200, clientY: 200, pointerId: 1 });

    // Canvas wrap pointer move with huge displacement (+2000px, -2000px)
    const canvasWrap = container.querySelector('.idea-sketch__canvas-wrap')!;
    fireEvent.pointerMove(canvasWrap, { clientX: 2200, clientY: -1800, pointerId: 1 });

    // Pointer up commits change
    fireEvent.pointerUp(canvasWrap, { clientX: 2200, clientY: -1800, pointerId: 1 });

    expect(board.setNoteMeta).toHaveBeenCalled();
    const lastCallMeta = vi.mocked(board.setNoteMeta).mock.calls[0]![1];
    const updatedElements = decodeSystemElements(lastCallMeta.sysElements);
    expect(updatedElements.length).toBe(1);
    // x should be clamped to SKETCH_WIDTH - width = 1000 - 130 = 870
    expect(updatedElements[0]!.x).toBe(870);
    // y should be clamped to 0
    expect(updatedElements[0]!.y).toBe(0);
  });

  it('6.2 opens inline input on double-click, enforces MAX_LABEL_LENGTH, and commits on Enter', () => {
    const initialElements: SystemDesignElement[] = [
      {
        id: 'elem-edit-1',
        type: 'database',
        x: 100,
        y: 100,
        width: 100,
        height: 110,
        label: 'Old DB',
      },
    ];
    const note = makeTestNote({
      meta: { sysElements: encodeSystemElements(initialElements)! },
    });
    const board = makeMockBoard();
    const env = makeMockEnv();

    const { container } = render(
      <IdeaWhiteboardCardBody
        note={note}
        board={board}
        env={env}
        editing={false}
        setEditing={vi.fn()}
        selected={true}
        far={false}
      />,
    );

    const elemGroup = container.querySelector('[data-element-id="elem-edit-1"]')!;
    fireEvent.doubleClick(elemGroup);

    // Input should appear
    const input = container.querySelector('.idea-sketch__label-input') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.value).toBe('Old DB');
    expect(input.getAttribute('maxLength')).toBe(String(MAX_LABEL_LENGTH));

    // Type new label and press Enter
    fireEvent.change(input, { target: { value: 'Production Postgres' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(board.setNoteMeta).toHaveBeenCalled();
    const lastCallMeta = vi.mocked(board.setNoteMeta).mock.calls[0]![1];
    const updatedElements = decodeSystemElements(lastCallMeta.sysElements);
    expect(updatedElements[0]!.label).toBe('Production Postgres');
  });

  it('6.3 cancels inline label edit on Escape without mutating label', () => {
    const initialElements: SystemDesignElement[] = [
      {
        id: 'elem-edit-2',
        type: 'queue',
        x: 50,
        y: 50,
        width: 150,
        height: 60,
        label: 'Events Queue',
      },
    ];
    const note = makeTestNote({
      meta: { sysElements: encodeSystemElements(initialElements)! },
    });
    const board = makeMockBoard();
    const env = makeMockEnv();

    const { container } = render(
      <IdeaWhiteboardCardBody
        note={note}
        board={board}
        env={env}
        editing={false}
        setEditing={vi.fn()}
        selected={true}
        far={false}
      />,
    );

    const elemGroup = container.querySelector('[data-element-id="elem-edit-2"]')!;
    fireEvent.doubleClick(elemGroup);

    const input = container.querySelector('.idea-sketch__label-input') as HTMLInputElement;
    expect(input).not.toBeNull();

    fireEvent.change(input, { target: { value: 'Discarded Label' } });
    fireEvent.keyDown(input, { key: 'Escape' });

    // Should not call setNoteMeta
    expect(board.setNoteMeta).not.toHaveBeenCalled();
    expect(container.querySelector('.idea-sketch__label-input')).toBeNull();
  });

  it('6.4 deletes selected element when Delete or Backspace key is pressed', () => {
    const initialElements: SystemDesignElement[] = [
      { id: 'elem-del-1', type: 'client', x: 50, y: 50, width: 120, height: 80, label: 'Client' },
      { id: 'elem-del-2', type: 'server', x: 250, y: 50, width: 130, height: 90, label: 'Server' },
    ];
    const note = makeTestNote({
      meta: { sysElements: encodeSystemElements(initialElements)! },
    });
    const board = makeMockBoard();
    const env = makeMockEnv();

    const { container } = render(
      <IdeaWhiteboardCardBody
        note={note}
        board={board}
        env={env}
        editing={false}
        setEditing={vi.fn()}
        selected={true}
        far={false}
      />,
    );

    // Select elem-del-1
    const elemGroup = container.querySelector('[data-element-id="elem-del-1"]')!;
    fireEvent.pointerDown(elemGroup, { clientX: 50, clientY: 50, pointerId: 1 });

    // Press Delete
    fireEvent.keyDown(window, { key: 'Delete' });

    expect(board.setNoteMeta).toHaveBeenCalled();
    const lastCallMeta = vi.mocked(board.setNoteMeta).mock.calls[0]![1];
    const remaining = decodeSystemElements(lastCallMeta.sysElements);
    expect(remaining.length).toBe(1);
    expect(remaining[0]!.id).toBe('elem-del-2');
  });

  it('6.5 prevents system element interaction and dragging during drawing mode', () => {
    const initialElements: SystemDesignElement[] = [
      {
        id: 'elem-draw-mode',
        type: 'cache',
        x: 100,
        y: 100,
        width: 120,
        height: 70,
        label: 'Redis Cache',
      },
    ];
    const note = makeTestNote({
      meta: { sysElements: encodeSystemElements(initialElements)! },
    });
    const board = makeMockBoard();
    const env = makeMockEnv();

    const { container } = render(
      <IdeaWhiteboardCardBody
        note={note}
        board={board}
        env={env}
        editing={true} // Drawing mode active!
        setEditing={vi.fn()}
        selected={true}
        far={false}
      />,
    );

    const elemGroup = container.querySelector('[data-element-id="elem-draw-mode"]')!;
    expect(elemGroup).not.toBeNull();

    // Pointer down on element should not start drag
    fireEvent.pointerDown(elemGroup, { clientX: 100, clientY: 100, pointerId: 1 });

    const canvasWrap = container.querySelector('.idea-sketch__canvas-wrap')!;
    fireEvent.pointerMove(canvasWrap, { clientX: 300, clientY: 300, pointerId: 1 });
    fireEvent.pointerUp(canvasWrap, { clientX: 300, clientY: 300, pointerId: 1 });

    // Double-click should not open rename input
    fireEvent.doubleClick(elemGroup);
    expect(container.querySelector('.idea-sketch__label-input')).toBeNull();

    expect(board.setNoteMeta).not.toHaveBeenCalled();
  });
});

describe('Challenger M1 Stress: Export Pipeline Integration', () => {
  it('7.1 enables export actions when note contains only system elements (no ink strokes)', () => {
    const note = makeTestNote({
      strokes: [], // zero ink strokes!
      meta: {
        sysElements: encodeSystemElements([
          { id: 's1', type: 'server', x: 100, y: 100, width: 130, height: 90, label: 'App Server' },
          {
            id: 's2',
            type: 'database',
            x: 300,
            y: 100,
            width: 100,
            height: 110,
            label: 'Primary DB',
          },
        ])!,
      },
    });
    const board = makeMockBoard();
    const env = makeMockEnv();

    const actions = SKETCH_NODE.actions!({
      note,
      board,
      env,
      editing: false,
      setEditing: vi.fn(),
      selected: true,
      far: false,
    });

    const downloadSvg = actions.find((a) => a.id === 'download-svg');
    const downloadPng = actions.find((a) => a.id === 'download-png');
    const copyImage = actions.find((a) => a.id === 'copy-image-card');

    expect(downloadSvg).toBeDefined();
    expect(downloadSvg!.disabled).toBe(false);

    expect(downloadPng).toBeDefined();
    expect(downloadPng!.disabled).toBe(false);

    expect(copyImage).toBeDefined();
    expect(copyImage!.disabled).toBe(false);
  });
});
