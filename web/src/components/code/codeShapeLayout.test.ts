import { describe, expect, it } from 'vitest';
import type { CodeShapeNode } from './codeShapeModel';
import {
  CODE_SHAPE_FALLBACK_RING,
  buildCodeShapeRings,
  buildCodeShapeStage,
  codeShapeDepthZ,
  codeShapeFrontArcPath,
  codeShapeRingBandPath,
  codeShapeSpiralPath,
  codeShapeSpiralSegments,
  projectCodeShapePoint,
} from './codeShapeLayout';

function loopNode(id: string, parentLoopId: string | null, scopeId = 'scope-root'): CodeShapeNode {
  return {
    id,
    kind: 'loop',
    line: 1,
    depth: parentLoopId ? 2 : 1,
    label: `orbit · ${id}`,
    source: `for ${id}`,
    parentLoopId,
    parentConditionId: null,
    scopeId,
  };
}

describe('code shape loop layout', () => {
  it('keeps sibling loops as peers while shrinking only nested descendants', () => {
    const root = loopNode('root', null);
    const firstSibling = loopNode('first-sibling', root.id);
    const secondSibling = loopNode('second-sibling', root.id);
    const nested = loopNode('nested', firstSibling.id);
    const rings = buildCodeShapeRings([root, firstSibling, secondSibling, nested]);

    const rootRing = rings.get(root.id)!;
    const firstRing = rings.get(firstSibling.id)!;
    const secondRing = rings.get(secondSibling.id)!;
    const nestedRing = rings.get(nested.id)!;

    expect(firstRing.root).toBe(false);
    expect(secondRing.root).toBe(false);
    expect(firstRing.rx).toBe(secondRing.rx);
    expect(firstRing.ry).toBe(secondRing.ry);
    expect({ x: firstRing.x, y: firstRing.y }).not.toEqual({
      x: secondRing.x,
      y: secondRing.y,
    });
    expect(firstRing.rx).toBeLessThan(rootRing.rx);
    expect(nestedRing.rx).toBeLessThan(firstRing.rx);
    expect(nestedRing.ry).toBeLessThan(firstRing.ry);
  });

  it('places sequential root loops on separate peer rings', () => {
    const first = loopNode('first', null);
    const second = loopNode('second', null);
    const rings = buildCodeShapeRings([first, second]);
    const firstRing = rings.get(first.id)!;
    const secondRing = rings.get(second.id)!;

    expect(firstRing.root).toBe(true);
    expect(secondRing.root).toBe(true);
    expect(firstRing.rx).toBe(secondRing.rx);
    expect(firstRing.ry).toBe(secondRing.ry);
    expect({ x: firstRing.x, y: firstRing.y }).not.toEqual({
      x: secondRing.x,
      y: secondRing.y,
    });
  });

  it('generates a finite spiral path contained by its ring bounds', () => {
    const ring = {
      nodeId: 'loop',
      x: 318,
      y: 248,
      rx: 184,
      ry: 125,
      root: true,
    };
    const path = codeShapeSpiralPath(ring);
    const coordinates = path.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];

    expect(path.startsWith('M ')).toBe(true);
    expect(path).not.toMatch(/NaN|Infinity/);
    expect(coordinates).toHaveLength(96 * 2);
    expect(coordinates.every(Number.isFinite)).toBe(true);
    for (let index = 0; index < coordinates.length; index += 2) {
      expect(coordinates[index]).toBeGreaterThanOrEqual(ring.x - ring.rx);
      expect(coordinates[index]).toBeLessThanOrEqual(ring.x + ring.rx);
      expect(coordinates[index + 1]).toBeGreaterThanOrEqual(ring.y - ring.ry);
      expect(coordinates[index + 1]).toBeLessThanOrEqual(ring.y + ring.ry);
    }
  });
});

describe('code shape 3D geometry', () => {
  it('projects deeper levels monotonically into the scene', () => {
    const depths = Array.from({ length: 6 }, (_, index) => codeShapeDepthZ(index + 1));
    expect(depths[0]).toBe(0);
    expect(Object.is(depths[0], -0)).toBe(false);
    expect(depths.slice(1)).toEqual([-14, -28, -42, -56, -56]);
    expect(depths.every(Number.isFinite)).toBe(true);
    for (let index = 1; index < depths.length; index += 1) {
      expect(depths[index]).toBeLessThanOrEqual(depths[index - 1]!);
    }

    const origin = { x: 318, y: 286 };
    const projected = depths.map((z) => projectCodeShapePoint(origin, z));
    expect(projected[0]).toEqual(origin);
    expect(projected.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
    for (let index = 1; index < projected.length; index += 1) {
      expect(projected[index]!.x).toBeLessThanOrEqual(projected[index - 1]!.x);
      expect(projected[index]!.y).toBeGreaterThanOrEqual(projected[index - 1]!.y);
    }
  });

  it('builds finite closed well bands and a distinct front arc', () => {
    const center = { x: 318, y: 286 };
    const band = codeShapeRingBandPath(center, 188, 92, 10);
    const front = codeShapeFrontArcPath(center, 188, 92);

    expect(band).toMatch(/^M /);
    expect(band).toMatch(/ Z$/);
    expect(band.match(/\bA\b/g)).toHaveLength(2);
    expect(front).toMatch(/^M /);
    expect(front.match(/\bA\b/g)).toHaveLength(1);
    expect(front).not.toMatch(/ Z$/);
    expect(`${band} ${front}`).not.toMatch(/NaN|Infinity/);
  });

  it('segments a finite continuous spiral whose radius decreases into depth', () => {
    const ring = {
      nodeId: 'loop',
      x: 318,
      y: 286,
      rx: 188,
      ry: 92,
      root: true,
    };
    const depth = 2;
    const segments = codeShapeSpiralSegments(ring, depth);
    const parsePoints = (path: string) => {
      const coordinates = path.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      return Array.from({ length: coordinates.length / 2 }, (_, index) => ({
        x: coordinates[index * 2]!,
        y: coordinates[index * 2 + 1]!,
      }));
    };

    expect(segments.map((segment) => segment.index)).toEqual([0, 1, 2, 3]);
    expect(segments.every((segment) => segment.d.startsWith('M '))).toBe(true);
    expect(segments.every((segment) => !/NaN|Infinity/.test(segment.d))).toBe(true);

    const segmentPoints = segments.map((segment) => parsePoints(segment.d));
    for (let index = 0; index < segmentPoints.length - 1; index += 1) {
      expect(segmentPoints[index]!.at(-1)).toEqual(segmentPoints[index + 1]![0]);
    }

    const normalizedEndRadii = segmentPoints.map((points, index) => {
      const endIndex = Math.floor(((index + 1) * 95) / segments.length);
      const progress = endIndex / 95;
      const projectedCenter = projectCodeShapePoint(
        { x: ring.x, y: ring.y },
        codeShapeDepthZ(depth) - progress * 12,
      );
      const endpoint = points.at(-1)!;
      return Math.hypot(
        (endpoint.x - projectedCenter.x) / ring.rx,
        (endpoint.y - projectedCenter.y) / ring.ry,
      );
    });

    expect(normalizedEndRadii.every(Number.isFinite)).toBe(true);
    for (let index = 1; index < normalizedEndRadii.length; index += 1) {
      expect(normalizedEndRadii[index]).toBeLessThan(normalizedEndRadii[index - 1]!);
    }
  });

  it('clamps invalid spiral segment counts without emitting empty paths', () => {
    const ring = {
      nodeId: 'loop',
      x: 318,
      y: 286,
      rx: 188,
      ry: 92,
      root: true,
    };

    expect(codeShapeSpiralSegments(ring, 1, 0)).toHaveLength(1);
    expect(codeShapeSpiralSegments(ring, 1, Number.NaN)).toHaveLength(4);
    for (const count of [50, 94, 200]) {
      const segments = codeShapeSpiralSegments(ring, 1, count);
      expect(segments).toHaveLength(Math.min(count, 95));
      expect(segments.every((segment) => /^M .+ L /.test(segment.d))).toBe(true);
      expect(segments.every((segment) => !/NaN|Infinity/.test(segment.d))).toBe(true);
    }
  });
});

function shapeNode(
  kind: CodeShapeNode['kind'],
  id: string,
  patch: Partial<CodeShapeNode> = {},
): CodeShapeNode {
  return {
    id,
    kind,
    line: 1,
    depth: 1,
    label: id,
    source: id,
    parentLoopId: null,
    parentConditionId: null,
    scopeId: 'scope-a',
    ...patch,
  };
}

describe('code shape stage', () => {
  const firstLoop = shapeNode('loop', 'first');
  const secondLoop = shapeNode('loop', 'second');
  const innerLoop = shapeNode('loop', 'inner', { depth: 2, parentLoopId: 'first' });
  const otherScopeLoop = shapeNode('loop', 'other', { scopeId: 'scope-b' });
  const loopGate = shapeNode('condition', 'loop-gate', { parentLoopId: 'first' });
  const nestedGate = shapeNode('condition', 'nested-gate', {
    parentLoopId: 'first',
    parentConditionId: 'loop-gate',
  });
  const rootGate = shapeNode('condition', 'root-gate');
  const secondRootGate = shapeNode('condition', 'second-root-gate');
  const exit = shapeNode('return', 'exit', { parentConditionId: 'nested-gate' });
  const nodes = [
    firstLoop,
    secondLoop,
    innerLoop,
    otherScopeLoop,
    loopGate,
    nestedGate,
    rootGate,
    secondRootGate,
    exit,
  ];

  it('partitions and indexes the nodes and links root loops within their scope', () => {
    const stage = buildCodeShapeStage(nodes);

    expect(stage.loops).toEqual([firstLoop, secondLoop, innerLoop, otherScopeLoop]);
    expect(stage.conditions).toEqual([loopGate, nestedGate, rootGate, secondRootGate]);
    expect(stage.returns).toEqual([exit]);
    expect(stage.loopById.get('inner')).toBe(innerLoop);
    expect(stage.conditionById.get('nested-gate')).toBe(nestedGate);
    expect(stage.rings).toEqual(buildCodeShapeRings(nodes));
    expect([...stage.rootLoopsByScope]).toEqual([
      ['scope-a', [firstLoop, secondLoop]],
      ['scope-b', [otherScopeLoop]],
    ]);
    expect(stage.linkedRootPairs).toEqual([[firstLoop, secondLoop]]);
  });

  it('stands gates in their loop, offsets nested gates, and spreads root gates', () => {
    const stage = buildCodeShapeStage(nodes);
    const ring = stage.rings.get('first')!;

    const inLoop = stage.gatePositions.get('loop-gate')!;
    expect(inLoop).toEqual({
      ...projectCodeShapePoint({
        x: ring.x + Math.cos(-0.92) * ring.rx * 0.44,
        y: ring.y + Math.sin(-0.92) * ring.ry * 0.46,
      }),
      z: 0,
    });
    expect(stage.gatePositions.get('nested-gate')).toEqual({
      x: inLoop.x - 46,
      y: inLoop.y + 36,
      z: -8,
    });
    expect(stage.gatePositions.get('root-gate')).toEqual({ x: 270, y: 268, z: 0 });
    expect(stage.gatePositions.get('second-root-gate')).toEqual({ x: 370, y: 310, z: 0 });
  });

  it('places the entry beside the first root ring, or low on the left without loops', () => {
    const stage = buildCodeShapeStage(nodes);
    const ring = stage.rings.get('first')!;
    expect(stage.firstRootRing).toBe(ring);
    expect(stage.entry).toEqual({ x: Math.min(548, ring.x + ring.rx + 22), y: ring.y });

    const flat = buildCodeShapeStage([rootGate, shapeNode('return', 'done')]);
    expect(flat.firstRootRing).toBeNull();
    expect(flat.entry).toEqual({ x: 88, y: 330 });
    expect(flat.linkedRootPairs).toEqual([]);
    expect(flat.gatePositions.get('root-gate')).toEqual({ x: 320, y: 268, z: 0 });
  });

  it('falls back to the default ring for a gate whose loop has no ring', () => {
    const orphan = shapeNode('condition', 'orphan', { parentLoopId: 'missing', depth: 3 });
    const stage = buildCodeShapeStage([orphan]);
    const ring = CODE_SHAPE_FALLBACK_RING;
    const z = codeShapeDepthZ(3);
    expect(stage.gatePositions.get('orphan')).toEqual({
      ...projectCodeShapePoint(
        {
          x: ring.x + Math.cos(-0.92) * ring.rx * 0.44,
          y: ring.y + Math.sin(-0.92) * ring.ry * 0.46,
        },
        z,
      ),
      z,
    });
  });
});
