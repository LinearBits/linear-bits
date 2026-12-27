import type { CodeShapeNode } from './codeShapeModel';

export interface CodeShapeRingGeometry {
  nodeId: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
  root: boolean;
}

export interface CodeShapePoint {
  x: number;
  y: number;
}

export interface CodeShapeSpiralSegment {
  d: string;
  index: number;
}

const PHI = 1.61803398875;
const DEPTH_STEP = 14;

function rootRing(index: number, count: number, nodeId: string): CodeShapeRingGeometry {
  if (count <= 1) {
    return { nodeId, x: 318, y: 286, rx: 188, ry: 92, root: true };
  }
  if (count === 2) {
    return {
      nodeId,
      x: 292,
      y: index === 0 ? 204 : 354,
      rx: 146,
      ry: 64,
      root: true,
    };
  }

  const columns = count >= 4 ? 2 : 1;
  const rows = Math.ceil(count / columns);
  const column = index % columns;
  const row = Math.floor(index / columns);
  const x = columns === 1 ? 286 : 164 + column * 242;
  const y = 138 + ((row + 0.5) / rows) * 290;
  return {
    nodeId,
    x,
    y,
    rx: columns === 1 ? 112 : 96,
    ry: columns === 1 ? 54 : 46,
    root: true,
  };
}

export function buildCodeShapeRings(
  nodes: readonly CodeShapeNode[],
): Map<string, CodeShapeRingGeometry> {
  const loops = nodes.filter((node) => node.kind === 'loop');
  const loopIds = new Set(loops.map((loop) => loop.id));
  const children = new Map<string, CodeShapeNode[]>();
  const roots = loops.filter((loop) => !loop.parentLoopId || !loopIds.has(loop.parentLoopId));

  for (const loop of loops) {
    if (!loop.parentLoopId || !loopIds.has(loop.parentLoopId)) continue;
    const siblings = children.get(loop.parentLoopId) ?? [];
    siblings.push(loop);
    children.set(loop.parentLoopId, siblings);
  }

  const rings = new Map<string, CodeShapeRingGeometry>();
  roots.forEach((root, index) => rings.set(root.id, rootRing(index, roots.length, root.id)));

  const placeChildren = (parentId: string) => {
    const parent = rings.get(parentId);
    const nested = children.get(parentId) ?? [];
    if (!parent || nested.length === 0) return;

    nested.forEach((child, index) => {
      const scale = nested.length === 1 ? 1.34 : PHI + Math.max(0, nested.length - 1) * 0.18;
      const rx = Math.max(18, parent.rx / scale);
      const ry = Math.max(14, parent.ry / scale);
      const angle =
        nested.length === 1 ? 0.38 : -Math.PI / 2 + ((index + 1) / (nested.length + 1)) * Math.PI;
      const roomX = Math.max(8, parent.rx - rx);
      const roomY = Math.max(7, parent.ry - ry);
      rings.set(child.id, {
        nodeId: child.id,
        x: parent.x + Math.cos(angle) * roomX * 0.34,
        y: parent.y + Math.sin(angle) * roomY * 0.36,
        rx,
        ry,
        root: false,
      });
      placeChildren(child.id);
    });
  };

  roots.forEach((root) => placeChildren(root.id));
  return rings;
}

/** The ring a node falls back to when its loop has none of its own. */
export const CODE_SHAPE_FALLBACK_RING: CodeShapeRingGeometry = {
  nodeId: 'fallback',
  x: 318,
  y: 286,
  rx: 146,
  ry: 72,
  root: true,
};

interface CodeShapeGatePosition extends CodeShapePoint {
  z: number;
}

/** What the code-shape stage derives from its nodes alone, independent of the walk step. */
interface CodeShapeStage {
  loops: readonly CodeShapeNode[];
  conditions: readonly CodeShapeNode[];
  returns: readonly CodeShapeNode[];
  loopById: ReadonlyMap<string, CodeShapeNode>;
  conditionById: ReadonlyMap<string, CodeShapeNode>;
  rings: ReadonlyMap<string, CodeShapeRingGeometry>;
  /** Each scope's root loops, in source order. */
  rootLoopsByScope: ReadonlyMap<string, readonly CodeShapeNode[]>;
  /** Each root loop paired with the next root loop of its scope. */
  linkedRootPairs: readonly (readonly [CodeShapeNode, CodeShapeNode])[];
  /** Where each condition's gate stands; a nested gate is offset from its parent gate. */
  gatePositions: ReadonlyMap<string, CodeShapeGatePosition>;
  firstRootRing: CodeShapeRingGeometry | null;
  /** The entry beacon: beside the first root ring, or low on the left when there are no loops. */
  entry: CodeShapePoint;
}

function conditionGroupKey(condition: CodeShapeNode): string {
  return `${condition.scopeId}:${condition.parentConditionId ?? condition.parentLoopId ?? 'root'}`;
}

export function buildCodeShapeStage(nodes: readonly CodeShapeNode[]): CodeShapeStage {
  const loops = nodes.filter((node) => node.kind === 'loop');
  const conditions = nodes.filter((node) => node.kind === 'condition');
  const returns = nodes.filter((node) => node.kind === 'return');
  const loopById = new Map(loops.map((loop) => [loop.id, loop] as const));
  const rings = buildCodeShapeRings(nodes);
  const rootLoops = loops.filter((loop) => rings.get(loop.id)?.root);

  const rootLoopsByScope = new Map<string, CodeShapeNode[]>();
  for (const loop of rootLoops) {
    const group = rootLoopsByScope.get(loop.scopeId) ?? [];
    group.push(loop);
    rootLoopsByScope.set(loop.scopeId, group);
  }
  const linkedRootPairs = [...rootLoopsByScope.values()].flatMap((group) =>
    group.slice(0, -1).map((root, index) => [root, group[index + 1]!] as const),
  );

  const conditionGroups = new Map<string, CodeShapeNode[]>();
  for (const condition of conditions) {
    const key = conditionGroupKey(condition);
    const group = conditionGroups.get(key) ?? [];
    group.push(condition);
    conditionGroups.set(key, group);
  }
  const gatePositions = new Map<string, CodeShapeGatePosition>();
  for (const condition of conditions) {
    const siblings = conditionGroups.get(conditionGroupKey(condition)) ?? [condition];
    const siblingIndex = siblings.findIndex((candidate) => candidate.id === condition.id);
    const parentGate = condition.parentConditionId
      ? gatePositions.get(condition.parentConditionId)
      : null;
    if (parentGate) {
      gatePositions.set(condition.id, {
        x: parentGate.x - 46 + siblingIndex * 34,
        y: parentGate.y + 36 + siblingIndex * 10,
        z: parentGate.z - 8,
      });
      continue;
    }
    if (!condition.parentLoopId) {
      const point = projectCodeShapePoint(
        {
          x: 170 + ((siblingIndex + 1) / (siblings.length + 1)) * 300,
          y: 286 + (siblingIndex % 2 === 0 ? -18 : 24),
        },
        0,
      );
      gatePositions.set(condition.id, { ...point, z: 0 });
      continue;
    }
    const ring = rings.get(condition.parentLoopId) ?? CODE_SHAPE_FALLBACK_RING;
    const parentLoop = loopById.get(condition.parentLoopId);
    const z = codeShapeDepthZ(parentLoop?.depth ?? condition.depth);
    const angle = -0.92 + siblingIndex * Math.min(0.68, 2.2 / Math.max(1, siblings.length));
    const point = projectCodeShapePoint(
      {
        x: ring.x + Math.cos(angle) * ring.rx * 0.44,
        y: ring.y + Math.sin(angle) * ring.ry * 0.46,
      },
      z,
    );
    gatePositions.set(condition.id, { ...point, z });
  }

  const firstRoot = rootLoops[0];
  const firstRootRing = (firstRoot && rings.get(firstRoot.id)) ?? null;
  return {
    loops,
    conditions,
    returns,
    loopById,
    conditionById: new Map(conditions.map((condition) => [condition.id, condition] as const)),
    rings,
    rootLoopsByScope,
    linkedRootPairs,
    gatePositions,
    firstRootRing,
    entry: firstRootRing
      ? projectCodeShapePoint(
          { x: Math.min(548, firstRootRing.x + firstRootRing.rx + 22), y: firstRootRing.y },
          0,
        )
      : { x: 88, y: 330 },
  };
}

export function codeShapeDepthZ(depth: number): number {
  const level = Math.min(4, Math.max(0, depth - 1));
  return level === 0 ? 0 : -level * DEPTH_STEP;
}

export function projectCodeShapePoint(point: CodeShapePoint, z = 0): CodeShapePoint {
  return {
    x: point.x + z * 0.38,
    y: point.y - z * 0.72,
  };
}

export function codeShapeRingBandPath(
  center: CodeShapePoint,
  rx: number,
  ry: number,
  thickness: number,
): string {
  const left = center.x - rx;
  const right = center.x + rx;
  return [
    `M ${left.toFixed(1)} ${center.y.toFixed(1)}`,
    `A ${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${right.toFixed(1)} ${center.y.toFixed(1)}`,
    `L ${right.toFixed(1)} ${(center.y + thickness).toFixed(1)}`,
    `A ${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 0 ${left.toFixed(1)} ${(center.y + thickness).toFixed(1)}`,
    'Z',
  ].join(' ');
}

export function codeShapeFrontArcPath(center: CodeShapePoint, rx: number, ry: number): string {
  return `M ${(center.x - rx).toFixed(1)} ${center.y.toFixed(1)} A ${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 0 ${(center.x + rx).toFixed(1)} ${center.y.toFixed(1)}`;
}

export function codeShapeSpiralSegments(
  ring: CodeShapeRingGeometry,
  depth: number,
  segmentCount = 4,
): CodeShapeSpiralSegment[] {
  const pointCount = 96;
  const requestedSegments = Number.isFinite(segmentCount) ? Math.trunc(segmentCount) : 4;
  const safeSegmentCount = Math.min(pointCount - 1, Math.max(1, requestedSegments));
  const baseZ = codeShapeDepthZ(depth);
  const points = Array.from({ length: pointCount }, (_, index) => {
    const progress = index / (pointCount - 1);
    const theta = progress * Math.PI * 5;
    const radius = Math.exp(-0.13 * theta);
    return projectCodeShapePoint(
      {
        x: ring.x + Math.cos(theta) * ring.rx * radius,
        y: ring.y + Math.sin(theta) * ring.ry * radius,
      },
      baseZ - progress * 12,
    );
  });
  const edgeCount = pointCount - 1;

  return Array.from({ length: safeSegmentCount }, (_, index) => {
    const start = Math.floor((index * edgeCount) / safeSegmentCount);
    const end = Math.floor(((index + 1) * edgeCount) / safeSegmentCount);
    const segmentPoints = points.slice(start, end + 1);
    return {
      index,
      d: segmentPoints
        .map(
          (point, pointIndex) =>
            `${pointIndex === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
        )
        .join(' '),
    };
  });
}

export function codeShapeSpiralPath(ring: CodeShapeRingGeometry): string {
  return Array.from({ length: 96 }, (_, index) => {
    const theta = (index / 95) * Math.PI * 5;
    const radius = Math.exp(-0.13 * theta);
    const x = ring.x + Math.cos(theta) * ring.rx * radius;
    const y = ring.y + Math.sin(theta) * ring.ry * radius;
    return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');
}
