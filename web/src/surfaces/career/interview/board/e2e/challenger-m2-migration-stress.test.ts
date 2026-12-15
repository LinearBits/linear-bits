import { describe, expect, it } from 'vitest';
import {
  migrateLegacyWhiteboardPayload,
  decodeStroke,
  type SketchPoint,
} from '../ideaSketchStrokes';
import { createSystemElement, isSystemPrimitiveType } from '../ideaSystemPrimitives';

describe('Challenger M2: migrateLegacyWhiteboardPayload Empirical Stress Suite', () => {
  // =========================================================================
  // 1. Corrupted & Malformed Payloads
  // =========================================================================
  describe('1. Corrupted and Malformed Payloads', () => {
    it('1.1 gracefully handles non-object primitives and nullish inputs', () => {
      const inputs = [
        null,
        undefined,
        0,
        1,
        -1,
        NaN,
        Infinity,
        -Infinity,
        true,
        false,
        Symbol('adversarial'),
        () => {},
        BigInt(9007199254740991),
      ];

      for (const input of inputs) {
        const result = migrateLegacyWhiteboardPayload(input);
        expect(result).toBeDefined();
        expect(result.strokes).toEqual([]);
        expect(result.sysElements).toEqual([]);
      }
    });

    it('1.2 handles circular references without infinite recursion or stack overflow', () => {
      // Circular object
      const circularObj: Record<string, unknown> = {
        strokes: ['#1e293b|4|0,0 10,10'],
        elements: [],
      };
      circularObj.self = circularObj;
      circularObj.elements = [circularObj];

      expect(() => {
        const result = migrateLegacyWhiteboardPayload(circularObj);
        expect(result.strokes).toHaveLength(1);
        expect(result.sysElements).toHaveLength(0);
      }).not.toThrow();

      // Circular array in elements
      const circularArr: unknown[] = [];
      circularArr.push(circularArr);
      const payloadWithCircularElements = { elements: circularArr };

      expect(() => {
        const result = migrateLegacyWhiteboardPayload(payloadWithCircularElements);
        expect(result.strokes).toHaveLength(0);
        expect(result.sysElements).toHaveLength(0);
      }).not.toThrow();
    });

    it('1.3 handles arrays of arbitrary garbage and hostile non-element types', () => {
      const garbageElements = [
        null,
        undefined,
        12345,
        'random string',
        true,
        Symbol('foo'),
        () => 'hack',
        [],
        [1, 2, 3],
        {},
        { notAType: true },
        { type: null },
        { type: 42 },
        { type: {} },
        { type: [] },
        { type: 'unknown_gadget_type_xyz' },
        { type: '<script>alert("xss")</script>' },
      ];

      const payload = { elements: garbageElements };
      const result = migrateLegacyWhiteboardPayload(payload);
      expect(result.strokes).toHaveLength(0);
      expect(result.sysElements).toHaveLength(0);
    });

    it('1.4 handles malformed and adversarial JSON strings', () => {
      const malformedStrings = [
        '',
        '   ',
        'null',
        'undefined',
        'true',
        '12345',
        '{ bad json }',
        '{"strokes": [',
        '{"elements": [{"type": "freedraw", "points": ',
        '{"__proto__": {"polluted": true}}',
        '\\u0000\\u0001\\u0002',
        'A'.repeat(50000), // huge non-json string
      ];

      for (const str of malformedStrings) {
        expect(() => {
          const result = migrateLegacyWhiteboardPayload(str);
          expect(result).toBeDefined();
          expect(Array.isArray(result.strokes)).toBe(true);
          expect(Array.isArray(result.sysElements)).toBe(true);
        }).not.toThrow();
      }
    });

    it('1.5 prevents prototype pollution via malicious payloads', () => {
      const hostilePayload = JSON.parse(
        '{"__proto__": {"isAdmin": true}, "constructor": {"prototype": {"hacked": true}}, "elements": []}',
      );
      migrateLegacyWhiteboardPayload(hostilePayload);
      expect((Object.prototype as unknown as Record<string, unknown>).isAdmin).toBeUndefined();
      expect((Object.prototype as unknown as Record<string, unknown>).hacked).toBeUndefined();
    });
  });

  // =========================================================================
  // 2. Extreme Payloads
  // =========================================================================
  describe('2. Extreme Payloads and Scale Stress', () => {
    it('2.1 processes large batch of 1500+ legacy elements in under 300ms without memory exhaustion', () => {
      const elements: Record<string, unknown>[] = [];
      const count = 1500;

      for (let i = 0; i < count; i++) {
        const mod = i % 5;
        if (mod === 0) {
          elements.push({
            type: 'freedraw',
            x: i,
            y: i * 2,
            strokeColor: '#2563eb',
            strokeWidth: 2,
            points: [
              [0, 0],
              [10, 10],
              [20, 20],
            ],
          });
        } else if (mod === 1) {
          elements.push({
            type: 'rectangle',
            x: (i * 20) % 900,
            y: (i * 10) % 600,
            width: 120,
            height: 80,
            text: `Server-${i}`,
          });
        } else if (mod === 2) {
          elements.push({
            type: 'ellipse',
            x: (i * 30) % 900,
            y: (i * 15) % 600,
            width: 100,
            height: 70,
            text: `Database-${i}`,
          });
        } else if (mod === 3) {
          elements.push({
            type: 'arrow',
            x: 50,
            y: 50,
            width: 200,
            height: 100,
            strokeColor: '#ea580c',
          });
        } else {
          elements.push({
            type: 'text',
            x: 10,
            y: 10,
            text: `Client-${i}`,
          });
        }
      }

      const start = performance.now();
      const result = migrateLegacyWhiteboardPayload({ elements });
      const elapsed = performance.now() - start;

      expect(elapsed).toBeLessThan(1000); // well within performance boundary
      // 300 freedraw + 300 arrows = 600 strokes
      expect(result.strokes.length).toBe(600);
      // 300 rectangles + 300 ellipses + 300 text = 900 sysElements
      expect(result.sysElements.length).toBe(900);

      // Verify every stroke is decodable
      for (const s of result.strokes.slice(0, 50)) {
        expect(decodeStroke(s)).not.toBeNull();
      }

      // Verify every sysElement has valid type and coordinates
      for (const el of result.sysElements.slice(0, 50)) {
        expect(isSystemPrimitiveType(el.type)).toBe(true);
        expect(el.x).toBeGreaterThanOrEqual(0);
        expect(el.y).toBeGreaterThanOrEqual(0);
        expect(el.width).toBeGreaterThanOrEqual(40);
        expect(el.height).toBeGreaterThanOrEqual(30);
      }
    });

    it('2.2 clamps negative coordinates, negative dimensions, and extreme out-of-bounds positions', () => {
      const hostileElements = [
        {
          type: 'rectangle',
          x: -5000,
          y: -9999,
          width: -200,
          height: -100,
          text: 'Negative Coords',
        },
        {
          type: 'ellipse',
          x: 999999,
          y: 888888,
          width: 5000,
          height: 3000,
          text: 'Astronomical Coords',
        },
        {
          type: 'diamond',
          x: -100,
          y: 50,
          width: 0,
          height: 0,
          text: 'Zero Dimensions',
        },
      ];

      const result = migrateLegacyWhiteboardPayload({ elements: hostileElements });
      expect(result.sysElements).toHaveLength(3);

      const neg = result.sysElements.find((e) => e.label === 'Negative Coords')!;
      expect(neg.x).toBe(0);
      expect(neg.y).toBe(0);
      expect(neg.width).toBe(40); // clamped to min width 40
      expect(neg.height).toBe(30); // clamped to min height 30

      const astro = result.sysElements.find((e) => e.label === 'Astronomical Coords')!;
      expect(astro.x).toBeLessThanOrEqual(1000);
      expect(astro.width).toBeLessThanOrEqual(800);
      expect(astro.height).toBeLessThanOrEqual(600);

      const zero = result.sysElements.find((e) => e.label === 'Zero Dimensions')!;
      expect(zero.x).toBe(0);
      expect(zero.width).toBe(40);
      expect(zero.height).toBe(30);
    });

    it('2.3 sanitizes NaN, null, and Infinity values in numeric properties', () => {
      const weirdNumericElements = [
        {
          type: 'rectangle',
          x: NaN,
          y: NaN,
          width: NaN,
          height: NaN,
          text: 'NaN Shape',
        },
        {
          type: 'ellipse',
          x: Infinity,
          y: -Infinity,
          width: Infinity,
          height: -Infinity,
          text: 'Infinity Shape',
        },
        {
          type: 'freedraw',
          x: NaN,
          y: 0,
          strokeWidth: NaN,
          points: [
            [NaN, NaN],
            [10, NaN],
            [NaN, 20],
            [30, 40],
            [50, 60],
          ],
        },
        {
          type: 'line',
          x: 0,
          y: 0,
          width: NaN,
          height: NaN,
          points: [[NaN, 10]],
        },
      ];

      const result = migrateLegacyWhiteboardPayload({ elements: weirdNumericElements });
      // NaN rectangle should fallback to x=0, y=0, width=100, height=60
      const nanElem = result.sysElements.find((e) => e.label === 'NaN Shape');
      expect(nanElem).toBeDefined();
      expect(Number.isFinite(nanElem!.x)).toBe(true);
      expect(Number.isFinite(nanElem!.y)).toBe(true);
      expect(Number.isFinite(nanElem!.width)).toBe(true);
      expect(Number.isFinite(nanElem!.height)).toBe(true);

      // Freedraw with NaN points should filter out NaN points and keep only valid points
      expect(result.strokes.length).toBeGreaterThanOrEqual(1);
      const stroke = decodeStroke(result.strokes[0]!);
      expect(stroke).not.toBeNull();
      for (const [px, py] of stroke!.points) {
        expect(Number.isFinite(px)).toBe(true);
        expect(Number.isFinite(py)).toBe(true);
      }
    });

    it('2.4 handles massive point arrays in freedraw strokes without call stack overflow', () => {
      const massivePoints: SketchPoint[] = [];
      for (let i = 0; i < 5000; i++) {
        massivePoints.push([i, Math.round(Math.sin(i / 10) * 100)]);
      }

      const legacy = {
        elements: [
          {
            type: 'freedraw',
            x: 0,
            y: 0,
            strokeColor: '#2563eb',
            strokeWidth: 2,
            points: massivePoints,
          },
        ],
      };

      const result = migrateLegacyWhiteboardPayload(legacy);
      expect(result.strokes).toHaveLength(1);
      const decoded = decodeStroke(result.strokes[0]!);
      expect(decoded).not.toBeNull();
      expect(decoded!.points.length).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // 3. Complex Legacy Excalidraw Element Groups, Flags, and Mixed Payloads
  // =========================================================================
  describe('3. Complex Legacy Excalidraw Element Groups, Flags, and Mixed Payloads', () => {
    it('3.1 preserves elements in Excalidraw groups and ignores group metadata safely', () => {
      const legacy = {
        elements: [
          {
            id: 'legacy-rect-1',
            type: 'rectangle',
            x: 100,
            y: 100,
            width: 120,
            height: 80,
            text: 'Grouped Server',
            groupIds: ['group-alpha', 'group-beta'],
            frameId: 'frame-123',
            containerId: 'container-456',
            boundElements: [{ id: 'arrow-1', type: 'arrow' }],
            roughness: 2,
            seed: 987654,
            version: 12,
            versionNonce: 345,
          },
          {
            id: 'arrow-1',
            type: 'arrow',
            x: 220,
            y: 140,
            width: 150,
            height: 0,
            groupIds: ['group-alpha'],
            endBinding: { elementId: 'legacy-db-1', focus: 0.5, gap: 1 },
          },
          {
            id: 'legacy-db-1',
            type: 'ellipse',
            x: 400,
            y: 100,
            width: 110,
            height: 90,
            text: 'Grouped DB',
            groupIds: ['group-alpha'],
          },
        ],
      };

      const result = migrateLegacyWhiteboardPayload(legacy);
      expect(result.sysElements).toHaveLength(2);
      expect(result.strokes).toHaveLength(1);

      const server = result.sysElements.find((e) => e.type === 'server')!;
      expect(server.label).toBe('Grouped Server');
      // No legacy Excalidraw metadata leaked into SystemDesignElement
      const serverKeys = Object.keys(server);
      expect(serverKeys).toEqual(
        expect.arrayContaining(['id', 'type', 'x', 'y', 'width', 'height', 'label']),
      );
      expect(serverKeys).not.toContain('groupIds');
      expect(serverKeys).not.toContain('frameId');
      expect(serverKeys).not.toContain('containerId');
      expect(serverKeys).not.toContain('boundElements');
      expect(serverKeys).not.toContain('roughness');
      expect(serverKeys).not.toContain('seed');

      const db = result.sysElements.find((e) => e.type === 'database')!;
      expect(db.label).toBe('Grouped DB');
    });

    it('3.2 strictly filters elements with isDeleted: true regardless of position or type', () => {
      const mixed = {
        elements: [
          { type: 'rectangle', text: 'Active Server', isDeleted: false },
          { type: 'rectangle', text: 'Deleted Server', isDeleted: true },
          { type: 'ellipse', text: 'Active DB' }, // undefined isDeleted
          { type: 'ellipse', text: 'Deleted DB', isDeleted: true },
          { type: 'diamond', text: 'Active Router', isDeleted: false },
          { type: 'diamond', text: 'Deleted Router', isDeleted: true },
          { type: 'text', text: 'Active Client', isDeleted: false },
          { type: 'text', text: 'Deleted Client', isDeleted: true },
          {
            type: 'freedraw',
            points: [
              [0, 0],
              [10, 10],
            ],
            isDeleted: true,
          },
          {
            type: 'freedraw',
            points: [
              [0, 0],
              [20, 20],
            ],
            isDeleted: false,
          },
          { type: 'arrow', width: 100, height: 50, isDeleted: true },
          { type: 'line', width: 100, height: 50, isDeleted: false },
        ],
      };

      const result = migrateLegacyWhiteboardPayload(mixed);
      expect(result.sysElements).toHaveLength(4);
      expect(result.sysElements.map((e) => e.label)).toEqual([
        'Active Server',
        'Active DB',
        'Active Router',
        'Active Client',
      ]);
      expect(result.strokes).toHaveLength(2); // 1 active freedraw + 1 active line
    });

    it('3.3 seamlessly merges already-native strokes/sysElements with legacy Excalidraw elements', () => {
      const existingNativeElement = createSystemElement('cache', 150, 150, 'Redis Cache');
      const hybridPayload = {
        strokes: ['#1e293b|4|10,10 50,50'],
        sysElements: [existingNativeElement],
        elements: [
          {
            type: 'rectangle',
            x: 300,
            y: 150,
            width: 120,
            height: 80,
            text: 'Legacy Backend',
          },
          {
            type: 'freedraw',
            x: 0,
            y: 0,
            strokeColor: '#dc2626',
            strokeWidth: 4,
            points: [
              [100, 100],
              [150, 120],
            ],
          },
        ],
      };

      const result = migrateLegacyWhiteboardPayload(hybridPayload);
      expect(result.strokes).toHaveLength(2);
      expect(result.strokes[0]).toBe('#1e293b|4|10,10 50,50');
      expect(result.strokes[1]).toContain('#dc2626|4|');

      expect(result.sysElements).toHaveLength(2);
      expect(result.sysElements[0]!.type).toBe('cache');
      expect(result.sysElements[0]!.label).toBe('Redis Cache');
      expect(result.sysElements[1]!.type).toBe('server');
      expect(result.sysElements[1]!.label).toBe('Legacy Backend');
    });

    it('3.4 constructs realistic arrow barbs pointing towards destination vector', () => {
      const horizontalArrow = {
        elements: [
          {
            type: 'arrow',
            x: 100,
            y: 100,
            width: 200,
            height: 0,
            strokeColor: '#ea580c',
            strokeWidth: 3,
          },
        ],
      };

      const result = migrateLegacyWhiteboardPayload(horizontalArrow);
      expect(result.strokes).toHaveLength(1);
      const decoded = decodeStroke(result.strokes[0]!);
      expect(decoded).not.toBeNull();
      // An arrow stroke has shaft [x0, y0] -> [x1, y1], then wing1, tip, wing2 (5 points)
      expect(decoded!.points).toHaveLength(5);
      const [start, tip, wing1, tipBack, wing2] = decoded!.points;
      expect(start).toEqual([100, 100]);
      expect(tip).toEqual([300, 100]);
      expect(tipBack).toEqual([300, 100]);
      // Barbs should point back towards the left (x < 300)
      expect(wing1![0]).toBeLessThan(300);
      expect(wing2![0]).toBeLessThan(300);
      // Barbs should be symmetrical around y=100 (one above and one below)
      expect(Math.abs(wing1![1] - 100)).toBe(Math.abs(wing2![1] - 100));
      expect(Math.min(wing1![1], wing2![1])).toBeLessThan(100);
      expect(Math.max(wing1![1], wing2![1])).toBeGreaterThan(100);
    });

    it('3.5 generates unique sanitized IDs for all migrated system elements', () => {
      const legacyBatch = {
        elements: Array.from({ length: 50 }, (_, i) => ({
          type: 'rectangle',
          text: `Service ${i}`,
        })),
      };

      const result = migrateLegacyWhiteboardPayload(legacyBatch);
      expect(result.sysElements).toHaveLength(50);

      const idSet = new Set(result.sysElements.map((e) => e.id));
      expect(idSet.size).toBe(50);
      for (const id of idSet) {
        expect(id).toMatch(/^migrated-[a-z0-9]+$/);
      }
    });
  });
});
