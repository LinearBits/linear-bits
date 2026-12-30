import { describe, expect, it } from 'vitest';
import { isIdeaStroke } from './ideaBoardDocument';
import {
  SKETCH_STROKE_CHARS,
  buildArrowPoints,
  buildDiamondPoints,
  buildEllipsePoints,
  buildRectanglePoints,
  decodeStroke,
  decodeStrokesReusing,
  encodeStroke,
  resolveStrokeIndexes,
  sameStrokeList,
  scaleStrokeToBox,
  simplifyPoints,
  singleStrokeBounds,
  sketchStrokeRenderSpec,
  sketchSvgMarkup,
  sketchViewHeight,
  straightLine,
  strokeBounds,
  strokeHit,
  strokePath,
  strokeSelectHit,
  strokesHitAlong,
  strokesInBox,
  translateStroke,
  type SketchPoint,
} from './ideaSketchStrokes';

describe('sketch stroke encoding', () => {
  it('encodes pen and highlighter strokes the document accepts', () => {
    const pen = encodeStroke({
      color: '#2563EB',
      size: 8,
      mode: 'pen',
      points: [
        [10.4, 20.6],
        [10.2, 20.9],
        [40, 50],
      ],
    });
    expect(pen).toBe('#2563eb|8|10,21 40,50');
    expect(isIdeaStroke(pen)).toBe(true);

    const highlight = encodeStroke({
      color: '#facc15',
      size: 28.25,
      mode: 'highlight',
      points: [[1, 2]],
    });
    expect(highlight).toBe('#facc15|28.3|highlight|1,2');
    expect(isIdeaStroke(highlight)).toBe(true);
  });

  it('round-trips through decode, including legacy strokes without a mode', () => {
    const encoded = encodeStroke({
      color: '#16a34a',
      size: 4,
      mode: 'highlight',
      points: [
        [0, 0],
        [-5, 7],
        [300, 400],
      ],
    })!;
    expect(decodeStroke(encoded)).toEqual({
      color: '#16a34a',
      size: 4,
      mode: 'highlight',
      points: [
        [0, 0],
        [-5, 7],
        [300, 400],
      ],
    });
    expect(decodeStroke('#1e293b|3|10,10 20,20')).toMatchObject({ mode: 'pen', size: 3 });
  });

  it('rejects malformed strokes and empty input', () => {
    expect(decodeStroke('red|3|1,1')).toBeNull();
    expect(decodeStroke('#fff|x|1,1')).toBeNull();
    expect(decodeStroke('#fff|3|1,1 nope')).toBeNull();
    expect(decodeStroke('#fff|3')).toBeNull();
    expect(encodeStroke({ color: '#fff', size: 3, mode: 'pen', points: [] })).toBeNull();
  });

  it('clamps size and falls back to ink for an invalid colour', () => {
    const encoded = encodeStroke({ color: 'tomato', size: 500, mode: 'pen', points: [[1, 1]] });
    expect(encoded).toBe('#1e293b|99|1,1');
    expect(isIdeaStroke(encoded)).toBe(true);
  });

  it('keeps very long strokes under the per-stroke cap', () => {
    const points: SketchPoint[] = Array.from({ length: 6000 }, (_, index) => [
      index % 1000,
      Math.round(500 + 400 * Math.sin(index / 7)),
    ]);
    const encoded = encodeStroke({ color: '#dc2626', size: 8, mode: 'pen', points })!;
    expect(encoded.length).toBeLessThanOrEqual(SKETCH_STROKE_CHARS);
    expect(isIdeaStroke(encoded)).toBe(true);
  });
});

describe('sameStrokeList', () => {
  it('matches equal contents in fresh arrays and rejects any difference', () => {
    const strokes = ['#1e293b|8|0,0 10,10', '#dc2626|4|5,5'];
    expect(sameStrokeList(strokes, [...strokes])).toBe(true);
    expect(sameStrokeList(strokes, strokes.slice(0, 1))).toBe(false);
    expect(sameStrokeList(strokes, [strokes[0]!, '#dc2626|4|5,6'])).toBe(false);
  });
});

describe('decodeStrokesReusing', () => {
  it('keeps unchanged strokes the same objects when one is added or erased', () => {
    const a = '#1e293b|8|0,0 10,10';
    const b = '#dc2626|4|highlight|5,5 6,6';
    const first = decodeStrokesReusing([a, b], new Map());
    expect(first.strokes.map((stroke) => stroke?.points.length)).toEqual([2, 2]);

    const c = '#2563eb|4|1,1 2,2 3,3';
    const added = decodeStrokesReusing([a, b, c], first.byValue);
    expect(added.strokes[0]).toBe(first.strokes[0]);
    expect(added.strokes[1]).toBe(first.strokes[1]);
    expect(added.strokes[2]?.points).toHaveLength(3);

    const erased = decodeStrokesReusing([a, c], added.byValue);
    expect(erased.strokes).toEqual([first.strokes[0], added.strokes[2]]);
    expect(erased.strokes[1]).toBe(added.strokes[2]);
    // Strokes that left the card are not kept around.
    expect([...erased.byValue.keys()]).toEqual([a, c]);
  });

  it('decodes a malformed stroke once, as null', () => {
    const { strokes, byValue } = decodeStrokesReusing(['nope', 'nope'], new Map());
    expect(strokes).toEqual([null, null]);
    expect(byValue.get('nope')).toBeNull();
  });
});

describe('sketch geometry', () => {
  it('simplifies a straight run to its endpoints and keeps corners', () => {
    const line: SketchPoint[] = Array.from({ length: 50 }, (_, index) => [index * 4, index * 2]);
    expect(simplifyPoints(line, 1.5)).toEqual([
      [0, 0],
      [196, 98],
    ]);
    const corner: SketchPoint[] = [
      [0, 0],
      [50, 0],
      [100, 0],
      [100, 50],
      [100, 100],
    ];
    expect(simplifyPoints(corner, 1.5)).toEqual([
      [0, 0],
      [100, 0],
      [100, 100],
    ]);
  });

  it('snaps Shift lines to 15° steps', () => {
    expect(straightLine([0, 0], [100, 4])).toEqual([
      [0, 0],
      [100, 0],
    ]);
    const [, end] = straightLine([0, 0], [100, 96]);
    expect(end[0]).toBe(end[1]);
  });

  it('builds smooth paths, with a visible dot for a single point', () => {
    expect(strokePath([[5, 6]])).toBe('M5 6h0.01');
    expect(
      strokePath([
        [0, 0],
        [10, 10],
      ]),
    ).toBe('M0 0L10 10');
    expect(
      strokePath([
        [0, 0],
        [10, 0],
        [20, 5],
      ]),
    ).toBe('M0 0Q10 0 15 2.5L20 5');
  });

  it('derives the virtual height from the canvas aspect', () => {
    expect(sketchViewHeight(400, 200)).toBe(500);
    expect(sketchViewHeight(0, 200)).toBeGreaterThan(0);
  });

  it('hit-tests strokes for the eraser, sampling fast swipes', () => {
    const stroke = decodeStroke('#000|10|0,0 100,0')!;
    expect(strokeHit(stroke, [50, 12], 8)).toBe(true);
    expect(strokeHit(stroke, [50, 30], 8)).toBe(false);
    const strokes = [stroke, decodeStroke('#000|4|500,500')!, null];
    expect(strokesHitAlong(strokes, [400, 500], [600, 500], 6)).toEqual([1]);
    expect(strokesHitAlong(strokes, [50, -100], [50, 100], 4)).toEqual([0]);
  });

  it('re-resolves erased strokes after the list shifted', () => {
    const current = ['a', 'b', 'c', 'b'];
    expect(resolveStrokeIndexes(current, [{ index: 2, value: 'c' }])).toEqual([2]);
    expect(resolveStrokeIndexes(['x', 'c'], [{ index: 2, value: 'c' }])).toEqual([1]);
    expect(resolveStrokeIndexes(current, [{ index: 9, value: 'gone' }])).toEqual([]);
    expect(
      resolveStrokeIndexes(current, [
        { index: 1, value: 'b' },
        { index: 3, value: 'b' },
      ]),
    ).toEqual([1, 3]);
  });

  it('measures ink bounds including stroke width', () => {
    expect(strokeBounds([decodeStroke('#000|10|10,20 110,60')!, null])).toEqual({
      x: 5,
      y: 15,
      width: 110,
      height: 50,
    });
    expect(strokeBounds([])).toBeNull();
  });

  it('renders standalone SVG with background, underlay and highlighter opacity', () => {
    const svg = sketchSvgMarkup(
      [decodeStroke('#facc15|28|highlight|0,0 10,10')!, decodeStroke('#1e293b|4|5,5')!],
      {
        box: { x: -24, y: -24, width: 100, height: 80 },
        width: 200,
        height: 160,
        background: '#ffffff',
        underlay: { href: 'https://example.com/a.png?x=1&y="2"', height: 500 },
      },
    );
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    expect(svg).toContain('viewBox="-24 -24 100 80"');
    expect(svg).toContain('fill="#ffffff"');
    expect(svg).toContain('href="https://example.com/a.png?x=1&amp;y=&quot;2&quot;"');
    expect(svg).toContain('stroke-opacity="0.38"');
    expect(svg).toContain('stroke="#1e293b"');
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('renders standalone SVG with system design elements and no strokes', () => {
    const svg = sketchSvgMarkup([], {
      box: { x: 0, y: 0, width: 600, height: 400 },
      width: 600,
      height: 400,
      background: '#ffffff',
      elements: [
        {
          id: 'elem-1',
          type: 'database',
          x: 100,
          y: 80,
          width: 100,
          height: 110,
          label: 'Primary <DB>&',
        },
        {
          id: 'elem-2',
          type: 'server',
          x: 300,
          y: 80,
          width: 130,
          height: 90,
          label: 'API Server',
        },
      ],
    });
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    expect(svg).toContain('class="sketch-elements"');
    expect(svg).toContain('data-element-type="database"');
    expect(svg).toContain('data-element-type="server"');
    expect(svg).toContain('Primary &lt;DB&gt;&amp;');
    expect(svg).toContain('API Server');
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('renders composite SVG with both system elements and freehand ink strokes', () => {
    const svg = sketchSvgMarkup([decodeStroke('#1e293b|4|5,5 20,20')!], {
      box: { x: 0, y: 0, width: 800, height: 600 },
      width: 800,
      height: 600,
      elements: [
        {
          id: 'elem-1',
          type: 'client',
          x: 50,
          y: 50,
          width: 120,
          height: 80,
          label: 'Web Client',
        },
      ],
    });
    expect(svg).toContain('class="sketch-elements"');
    expect(svg).toContain('class="sketch-strokes"');
    expect(svg).toContain('Web Client');
    expect(svg).toContain('M5 5L20 20');
  });

  it('renders crisp straight-edge SVG paths for rectangles, squares, diamonds, and arrows without Q-curve corner distortion', () => {
    const rectPts = buildRectanglePoints([20, 30], [120, 90], false);
    const rectEncoded = encodeStroke({ color: '#1e293b', size: 4, mode: 'pen', points: rectPts })!;
    const rectDecoded = decodeStroke(rectEncoded)!;
    const rectPath = strokePath(rectDecoded.points);
    expect(rectPath).toBe('M20 30L120 30L120 90L20 90L20 30');
    expect(rectPath).not.toContain('Q');

    const squarePts = buildRectanglePoints([10, 10], [90, 50], true);
    const squareBounds = singleStrokeBounds({
      color: '#1e293b',
      size: 4,
      mode: 'pen',
      points: squarePts,
    });
    expect(squareBounds.width).toBe(squareBounds.height);
    expect(strokePath(squarePts)).not.toContain('Q');

    const diamondPts = buildDiamondPoints([0, 0], [100, 60], false);
    const diamondPath = strokePath(diamondPts);
    expect(diamondPath).toBe('M50 0L100 30L50 60L0 30L50 0');
    expect(diamondPath).not.toContain('Q');

    const arrowPts = buildArrowPoints([10, 20], [110, 20], false);
    const arrowPath = strokePath(arrowPts);
    expect(arrowPath).not.toContain('Q');
    expect(arrowPath.startsWith('M10 20L110 20')).toBe(true);

    const circlePts = buildEllipsePoints([0, 0], [100, 60], true);
    const circleBounds = singleStrokeBounds({
      color: '#1e293b',
      size: 4,
      mode: 'pen',
      points: circlePts,
    });
    expect(circleBounds.width).toBe(circleBounds.height);
  });

  it('supports Excalidraw-style stroke selection, translation, and bounding-box scaling', () => {
    const rectStroke = decodeStroke(
      encodeStroke({
        color: '#2563eb',
        size: 4,
        mode: 'pen',
        points: buildRectanglePoints([50, 50], [150, 110]),
      })!,
    )!;
    const secondStroke = decodeStroke('#dc2626|4|300,300 400,350')!;
    const list = [rectStroke, secondStroke];

    // Hit test stroke edge and closed-shape interior
    expect(strokeSelectHit(rectStroke, [50, 80], 8)).toBe(true);
    expect(strokeSelectHit(rectStroke, [100, 80], 8)).toBe(true);
    expect(strokeSelectHit(secondStroke, [350, 325], 8)).toBe(true);
    expect(strokeSelectHit(rectStroke, [800, 800], 8)).toBe(false);

    // Box selection
    expect(strokesInBox(list, { x: 40, y: 40, width: 130, height: 90 })).toEqual([0]);
    expect(strokesInBox(list, { x: 0, y: 0, width: 500, height: 500 })).toEqual([0, 1]);

    // Translate stroke
    const moved = translateStroke(rectStroke, 25, -15);
    expect(singleStrokeBounds(moved)).toEqual({
      x: 75,
      y: 35,
      width: 100,
      height: 60,
    });

    // Scale stroke to new bounding box
    const oldBounds = singleStrokeBounds(rectStroke);
    const scaled = scaleStrokeToBox(rectStroke, oldBounds, {
      x: 50,
      y: 50,
      width: 200,
      height: 120,
    });
    expect(singleStrokeBounds(scaled)).toEqual({
      x: 50,
      y: 50,
      width: 200,
      height: 120,
    });
    expect(strokePath(scaled.points)).toBe('M50 50L250 50L250 170L50 170L50 50');
  });

  it('renders freehand pen strokes via perfect-freehand outlines and roughShapes via deterministic roughjs paths', () => {
    const freehand = decodeStroke('#2563eb|6|10,10 35,24 70,18 110,42')!;
    const freeSpec = sketchStrokeRenderSpec(freehand);
    expect(freeSpec.filled).toBe(true);
    expect(freeSpec.d.startsWith('M')).toBe(true);
    expect(freeSpec.d.endsWith('Z')).toBe(true);

    const highlighter = decodeStroke('#facc15|28|highlight|10,10 35,24 70,18')!;
    const hiSpec = sketchStrokeRenderSpec(highlighter);
    expect(hiSpec.filled).toBe(false);

    const rectStroke = {
      color: '#1e293b',
      size: 4,
      mode: 'pen' as const,
      points: buildRectanglePoints([20, 30], [140, 110]),
    };
    expect(sketchStrokeRenderSpec(rectStroke)).toEqual({
      d: 'M20 30L140 30L140 110L20 110L20 30',
      filled: false,
    });
    const roughRectA = sketchStrokeRenderSpec(rectStroke, { roughShapes: true });
    const roughRectB = sketchStrokeRenderSpec(rectStroke, { roughShapes: true });
    expect(roughRectA.filled).toBe(false);
    expect(roughRectA.d).toBe(roughRectB.d);
    expect(roughRectA.d).not.toBe('M20 30L140 30L140 110L20 110L20 30');

    const ellipseStroke = {
      color: '#16a34a',
      size: 4,
      mode: 'pen' as const,
      points: buildEllipsePoints([10, 10], [90, 70]),
    };
    const cleanEllipse = sketchStrokeRenderSpec(ellipseStroke);
    expect(cleanEllipse.filled).toBe(false);
    const roughEllipse = sketchStrokeRenderSpec(ellipseStroke, { roughShapes: true });
    expect(roughEllipse.filled).toBe(false);
    expect(roughEllipse.d).not.toBe(cleanEllipse.d);

    const svg = sketchSvgMarkup([freehand, rectStroke], {
      box: { x: 0, y: 0, width: 200, height: 150 },
      width: 200,
      height: 150,
      roughShapes: true,
    });
    expect(svg).toContain('fill="#2563eb" stroke="none"');
    expect(svg).toContain(`d="${roughRectA.d}"`);
  });
});
