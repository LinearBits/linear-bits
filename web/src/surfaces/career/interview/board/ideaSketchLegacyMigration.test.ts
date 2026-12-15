import { describe, expect, it } from 'vitest';
import { migrateLegacyWhiteboardPayload, decodeStroke } from './ideaSketchStrokes';
import { createSystemElement } from './ideaSystemPrimitives';

describe('migrateLegacyWhiteboardPayload', () => {
  it('handles null, undefined, numbers, and corrupt strings gracefully', () => {
    expect(migrateLegacyWhiteboardPayload(null)).toEqual({ strokes: [], sysElements: [] });
    expect(migrateLegacyWhiteboardPayload(undefined)).toEqual({ strokes: [], sysElements: [] });
    expect(migrateLegacyWhiteboardPayload(42)).toEqual({ strokes: [], sysElements: [] });
    expect(migrateLegacyWhiteboardPayload('corrupted-non-json-string{')).toEqual({
      strokes: [],
      sysElements: [],
    });
    expect(migrateLegacyWhiteboardPayload('')).toEqual({ strokes: [], sysElements: [] });
  });

  it('parses valid JSON strings recursively', () => {
    const jsonStr = JSON.stringify({
      strokes: ['#1e293b|4|0,0 50,50'],
      sysElements: [createSystemElement('client', 10, 10, 'Web App')],
    });
    const result = migrateLegacyWhiteboardPayload(jsonStr);
    expect(result.strokes).toHaveLength(1);
    expect(result.sysElements).toHaveLength(1);
    expect(result.sysElements[0]!.type).toBe('client');
    expect(result.sysElements[0]!.label).toBe('Web App');
  });

  it('preserves already-native strokes and sysElements', () => {
    const native = {
      strokes: ['#2563eb|8|10,10 100,100'],
      sysElements: [createSystemElement('server', 200, 100, 'API Server')],
    };
    const result = migrateLegacyWhiteboardPayload(native);
    expect(result.strokes).toEqual(['#2563eb|8|10,10 100,100']);
    expect(result.sysElements).toHaveLength(1);
    expect(result.sysElements[0]!.type).toBe('server');
    expect(result.sysElements[0]!.label).toBe('API Server');
  });

  it('converts legacy freedraw elements into native ink strokes', () => {
    const legacy = {
      elements: [
        {
          type: 'freedraw',
          x: 100,
          y: 50,
          strokeColor: '#dc2626',
          strokeWidth: 4,
          points: [
            [0, 0],
            [10, 15],
            [30, 40],
          ],
        },
      ],
    };
    const result = migrateLegacyWhiteboardPayload(legacy);
    expect(result.strokes).toHaveLength(1);
    const stroke = decodeStroke(result.strokes[0]!);
    expect(stroke).not.toBeNull();
    expect(stroke!.color).toBe('#dc2626');
    expect(stroke!.size).toBe(4);
    expect(stroke!.points).toEqual([
      [100, 50],
      [110, 65],
      [130, 90],
    ]);
  });

  it('converts legacy line and arrow elements into native strokes with barbs', () => {
    const legacy = {
      elements: [
        {
          type: 'line',
          x: 50,
          y: 50,
          width: 100,
          height: 0,
          strokeColor: '#16a34a',
          strokeWidth: 2,
        },
        {
          type: 'arrow',
          x: 200,
          y: 200,
          width: 200,
          height: 0,
          strokeColor: '#ea580c',
          strokeWidth: 3,
        },
      ],
    };
    const result = migrateLegacyWhiteboardPayload(legacy);
    expect(result.strokes).toHaveLength(2);

    const lineStroke = decodeStroke(result.strokes[0]!);
    expect(lineStroke).not.toBeNull();
    expect(lineStroke!.color).toBe('#16a34a');

    const arrowStroke = decodeStroke(result.strokes[1]!);
    expect(arrowStroke).not.toBeNull();
    expect(arrowStroke!.color).toBe('#ea580c');
    // Arrow has shaft + 2 barb wings (5 points total)
    expect(arrowStroke!.points.length).toBeGreaterThanOrEqual(5);
  });

  it('converts legacy rectangle, ellipse, diamond, and text into system primitives', () => {
    const legacy = {
      elements: [
        {
          type: 'rectangle',
          x: 100,
          y: 100,
          width: 140,
          height: 80,
          text: 'Auth Service',
          roughness: 1,
          seed: 12345,
          versionNonce: 999,
        },
        {
          type: 'ellipse',
          x: 300,
          y: 100,
          width: 120,
          height: 90,
          text: 'User DB',
          roughness: 2,
        },
        {
          type: 'diamond',
          x: 500,
          y: 100,
          width: 130,
          height: 70,
          text: 'API Gateway',
        },
        {
          type: 'text',
          x: 50,
          y: 20,
          text: 'Client App',
        },
      ],
    };
    const result = migrateLegacyWhiteboardPayload(legacy);
    expect(result.sysElements).toHaveLength(4);

    const server = result.sysElements.find((e) => e.type === 'server');
    expect(server).toBeDefined();
    expect(server!.label).toBe('Auth Service');
    expect((server as unknown as Record<string, unknown>).roughness).toBeUndefined();
    expect((server as unknown as Record<string, unknown>).seed).toBeUndefined();
    expect((server as unknown as Record<string, unknown>).versionNonce).toBeUndefined();

    const db = result.sysElements.find((e) => e.type === 'database');
    expect(db).toBeDefined();
    expect(db!.label).toBe('User DB');

    const lb = result.sysElements.find((e) => e.type === 'load-balancer');
    expect(lb).toBeDefined();
    expect(lb!.label).toBe('API Gateway');

    const client = result.sysElements.find((e) => e.type === 'client');
    expect(client).toBeDefined();
    expect(client!.label).toBe('Client App');
  });

  it('filters out elements with isDeleted: true', () => {
    const legacy = {
      elements: [
        { type: 'rectangle', text: 'Live Element', isDeleted: false },
        { type: 'rectangle', text: 'Deleted Element', isDeleted: true },
        {
          type: 'freedraw',
          points: [
            [0, 0],
            [10, 10],
          ],
          isDeleted: true,
        },
      ],
    };
    const result = migrateLegacyWhiteboardPayload(legacy);
    expect(result.sysElements).toHaveLength(1);
    expect(result.sysElements[0]!.label).toBe('Live Element');
    expect(result.strokes).toHaveLength(0);
  });
});
