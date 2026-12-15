/**
 * Graph — the pinned trail map.
 *
 * Brass pins are the huts and cords are the trails. A walker and the cord it is
 * crossing read the same cursor, so the lit thread can never run ahead of the
 * bead or lag behind it.
 */

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PALETTE, seededRange, shade } from '@linearbits/rooms-3d/shared/materials';
import {
  Box,
  Cylinder,
  SoftBox,
  Sphere,
  Surface,
  type Vec3,
} from '@linearbits/rooms-3d/shared/primitives';
import { unitCone, unitSphere } from '@linearbits/rooms-3d/shared/primitives';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { useActiveFrame } from '@linearbits/rooms-3d/shared/useActiveFrame';
import {
  HEMP,
  IRON,
  IRON_PALE,
  Ring,
  Strut,
  type StrutFrame,
  TIMBER,
  TIMBER_DARK,
  TIMBER_LIGHT,
  alive,
  lit,
  strutFrame,
} from '@linearbits/rooms-3d/shared/cabinPrimitives';

/* ------------------------------------------------------------ path walker */

type PathSegment = { from: Vec3; to: Vec3; length: number };

function buildPath(points: Vec3[]): { segments: PathSegment[]; total: number } {
  const segments: PathSegment[] = [];
  let total = 0;
  for (let index = 0; index < points.length - 1; index += 1) {
    const from = points[index]!;
    const to = points[index + 1]!;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    segments.push({ from, to, length });
    total += length;
  }
  return { segments, total: Math.max(total, 0.0001) };
}

type PathCursor = { index: number; k: number };

/**
 * Which segment a walker is on at normalised distance `u`, and how far along it.
 *
 * Returning the segment — rather than just a point — is what lets a traversal
 * light the edge it is crossing: the walker and the edge read the same cursor,
 * so the thread can never grow ahead of the bead or lag behind it.
 */
function cursorAt(segments: PathSegment[], total: number, u: number): PathCursor {
  let distance = (((u % 1) + 1) % 1) * total;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index]!;
    if (distance <= segment.length || index === segments.length - 1) {
      return { index, k: segment.length < 0.0001 ? 0 : Math.min(1, distance / segment.length) };
    }
    distance -= segment.length;
  }
  return { index: 0, k: 0 };
}

/** Writes the point at `cursor` into `target`. */
function placeOnPath(segments: PathSegment[], cursor: PathCursor, target: THREE.Object3D) {
  const segment = segments[cursor.index];
  if (!segment) return;
  target.position.set(
    segment.from[0] + (segment.to[0] - segment.from[0]) * cursor.k,
    segment.from[1] + (segment.to[1] - segment.from[1]) * cursor.k,
    segment.from[2] + (segment.to[2] - segment.from[2]) * cursor.k,
  );
}

/** Like `strutFrame`, but pinned at `from`, so scaling the group's Y grows the run. */
function traceFrame(from: Vec3, to: Vec3): StrutFrame {
  const frame = strutFrame(from, to);
  return { position: from, rotation: frame.rotation, length: frame.length };
}

const TRAIL_NODES: [number, number][] = [
  [-0.32, 0.22],
  [-0.06, 0.29],
  [0.25, 0.2],
  [-0.3, -0.06],
  [0.02, -0.02],
  [0.3, -0.13],
  [-0.1, -0.27],
];

const trailNode = (index: number): [number, number] => TRAIL_NODES[index]!;

const TRAIL_EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [0, 3],
  [1, 4],
  [2, 5],
  [3, 4],
  [4, 5],
  [3, 6],
  [4, 6],
  [6, 5],
];

/**
 * A walk that crosses every cord and backtracks twice, so it reads as a real
 * depth-first traversal rather than a lap of a circuit.
 */
const TRAIL_WALK = [0, 1, 2, 5, 6, 4, 1, 0, 3, 4, 5, 4, 6, 3];

const PIN_Z = 0.085;

const TRAIL_PERIOD = 9;

/** Which edge each step of the walk crosses, and which end it enters it from. */
function planTraversal() {
  const key = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  const lookup = new Map(TRAIL_EDGES.map(([a, b], index) => [key(a, b), index]));
  const firstCrossing = TRAIL_EDGES.map(() => -1);
  const entry = TRAIL_EDGES.map(([a, b]) => [a, b] as [number, number]);
  const steps: number[] = [];
  for (let step = 0; step < TRAIL_WALK.length - 1; step += 1) {
    const from = TRAIL_WALK[step]!;
    const to = TRAIL_WALK[step + 1]!;
    const edge = lookup.get(key(from, to)) ?? 0;
    steps.push(edge);
    if (firstCrossing[edge]! < 0) {
      firstCrossing[edge] = step;
      entry[edge] = [from, to];
    }
  }
  const firstVisit = TRAIL_NODES.map(() => TRAIL_WALK.length);
  TRAIL_WALK.forEach((node, step) => {
    firstVisit[node] = Math.min(firstVisit[node]!, step);
  });
  return { steps, firstCrossing, entry, firstVisit };
}

export function TrailMapAnchor({ color, active, detail }: AnchorProps) {
  const bead = useRef<THREE.Mesh>(null);
  const traces = useRef<(THREE.Group | null)[]>([]);
  const pins = useRef<(THREE.Group | null)[]>([]);
  const high = detail === 'high';
  const seed = 'graph';

  const walk = useMemo(
    () => buildPath(TRAIL_WALK.map((node) => [...trailNode(node), PIN_Z] as Vec3)),
    [],
  );
  const plan = useMemo(planTraversal, []);

  useActiveFrame(active, ({ clock }) => {
    const time = active ? clock.elapsedTime : 0;
    // Walker and cords read the SAME cursor, so a lit cord can never run ahead
    // of the walker or trail behind it.
    const cursor = active
      ? cursorAt(walk.segments, walk.total, (time % TRAIL_PERIOD) / TRAIL_PERIOD)
      : { index: 0, k: 0 };

    if (bead.current) {
      if (active) {
        placeOnPath(walk.segments, cursor, bead.current);
        bead.current.position.z += 0.02;
      } else {
        // Idle: it circles the hut it would start from, and touches nothing.
        bead.current.position.set(
          trailNode(0)[0] + Math.cos(time * 0.5) * 0.035,
          trailNode(0)[1] + Math.sin(time * 0.5) * 0.035,
          PIN_Z + 0.02,
        );
      }
    }

    traces.current.forEach((group, edge) => {
      if (!group) return;
      const at = plan.firstCrossing[edge] ?? -1;
      // Crossed cords stay lit until the walk restarts — that IS the visited set.
      const grown = !active ? 0 : cursor.index > at ? 1 : cursor.index === at ? cursor.k : 0;
      group.scale.y = alive(grown);
    });

    pins.current.forEach((group, node) => {
      if (!group) return;
      const seen = active && cursor.index >= (plan.firstVisit[node] ?? Infinity) ? 1 : 0;
      // Marked on the way IN: the pin swells the moment the walker leaves it.
      const target = seen ? 1.3 : node === 4 && !active ? 1 + Math.sin(time * 1.1) * 0.06 : 0.9;
      group.scale.setScalar(alive(group.scale.x + (target - group.scale.x) * 0.14));
    });
  });

  return (
    <group>
      {/* stand */}
      {[-0.5, 0.5].map((x) => (
        <group key={`stand${x}`}>
          <Box
            position={[x, 0.035, 0]}
            size={[0.1, 0.07, 0.46]}
            color={TIMBER_DARK}
            finish="timber"
          />
          <Box position={[x, 0.51, 0]} size={[0.07, 1.02, 0.07]} color={TIMBER} finish="timber" />
        </group>
      ))}
      <Box position={[0, 0.16, 0]} size={[0.94, 0.05, 0.05]} color={TIMBER} finish="timber" />

      {/* the board, leaning back a touch */}
      <group position={[0, 0.6, 0.06]} rotation={[-0.12, 0, 0]}>
        {Array.from({ length: 5 }, (_, index) => (
          <Box
            key={`plank${index}`}
            position={[-0.4 + index * 0.2, 0, 0]}
            size={[0.19, 0.86, 0.03]}
            color={shade(TIMBER_LIGHT, seededRange(seed, index, -0.13, 0.09))}
            finish="timber"
          />
        ))}
        {[-0.36, 0.36].map((y) => (
          <Box
            key={`batten${y}`}
            position={[0, y, -0.03]}
            size={[1.04, 0.07, 0.025]}
            color={TIMBER_DARK}
            finish="timber"
            castShadow={false}
          />
        ))}
        <Box
          position={[0, 0.46, 0]}
          size={[1.06, 0.06, 0.06]}
          color={TIMBER_DARK}
          finish="timber"
        />
        <Box
          position={[0, -0.46, 0]}
          size={[1.06, 0.06, 0.06]}
          color={TIMBER_DARK}
          finish="timber"
        />
        {[-0.5, 0.5].map((x) => (
          <Box
            key={`stile${x}`}
            size={[0.06, 0.98, 0.06]}
            position={[x, 0, 0]}
            color={TIMBER_DARK}
            finish="timber"
          />
        ))}

        {/* the trail map itself */}
        <SoftBox
          position={[0, 0.01, 0.03]}
          size={[0.9, 0.72, 0.012]}
          radius={0.01}
          color={shade(PALETTE.linen, 0.04)}
          finish="paintedTrim"
          castShadow={false}
        />
        {high
          ? Array.from({ length: 4 }, (_, index) => (
              <Box
                key={`contour${index}`}
                position={[
                  seededRange(seed, 20 + index, -0.24, 0.24),
                  seededRange(seed, 30 + index, -0.24, 0.24),
                  0.038,
                ]}
                rotation={[0, 0, seededRange(seed, 40 + index, -1.2, 1.2)]}
                size={[seededRange(seed, 50 + index, 0.3, 0.56), 0.008, 0.004]}
                color={shade(PALETTE.linen, -0.22)}
                finish="paintedTrim"
                castShadow={false}
              />
            ))
          : null}
        {high ? (
          <group position={[-0.36, -0.27, 0.04]}>
            {[0, Math.PI / 2, Math.PI / 4, -Math.PI / 4].map((angle) => (
              <Box
                key={angle}
                rotation={[0, 0, angle]}
                size={[0.075, 0.007, 0.004]}
                color={shade(PALETTE.linen, -0.34)}
                finish="paintedTrim"
                castShadow={false}
              />
            ))}
          </group>
        ) : null}

        {/* taut string between the pins */}
        {TRAIL_EDGES.map(([from, to]) => (
          <Strut
            key={`edge${from}-${to}`}
            from={[...trailNode(from), PIN_Z]}
            to={[...trailNode(to), PIN_Z]}
            radius={0.0075}
            segments={5}
            color={shade(HEMP, -0.14)}
            finish="fabric"
          />
        ))}

        {/* the lit thread that creeps along each cord as the walker crosses it */}
        {TRAIL_EDGES.map((_, index) => {
          const [from, to] = plan.entry[index]!;
          const frame = traceFrame(
            [...trailNode(from), PIN_Z + 0.012],
            [...trailNode(to), PIN_Z + 0.012],
          );
          return (
            <group
              key={`trace${index}`}
              ref={(node) => {
                traces.current[index] = node;
              }}
              position={frame.position}
              rotation={frame.rotation}
              scale={[1, 0.002, 1]}
            >
              <Cylinder
                position={[0, frame.length / 2, 0]}
                radiusTop={0.0105}
                radiusBottom={0.0105}
                height={frame.length}
                segments={5}
                color={color}
                finish="brass"
                {...lit(color, active, 0.5, 2)}
                castShadow={false}
              />
            </group>
          );
        })}

        {/* one-way arrows: not every cord runs both ways down the mountain */}
        {high
          ? (
              [
                [1, 2],
                [3, 6],
              ] as const
            ).map(([from, to]) => {
              const mid: Vec3 = [
                (trailNode(from)[0] + trailNode(to)[0]) / 2,
                (trailNode(from)[1] + trailNode(to)[1]) / 2,
                PIN_Z + 0.016,
              ];
              const angle = Math.atan2(
                trailNode(to)[1] - trailNode(from)[1],
                trailNode(to)[0] - trailNode(from)[0],
              );
              return (
                <mesh
                  key={`arrow${from}${to}`}
                  position={mid}
                  rotation={[Math.PI / 2, 0, angle - Math.PI / 2]}
                  scale={[0.018, 0.045, 0.018]}
                  geometry={unitCone(6)}
                  castShadow={false}
                >
                  <Surface color={PALETTE.brassDark} finish="brass" />
                </mesh>
              );
            })
          : null}

        {/* pins: a hut apiece, and a head that swells the moment it is marked */}
        {TRAIL_NODES.map(([x, y], index) => (
          <group key={`pin${index}`} position={[x, y, 0]}>
            <Cylinder
              position={[0, 0, 0.05]}
              rotation={[Math.PI / 2, 0, 0]}
              radiusTop={0.011}
              radiusBottom={0.011}
              height={0.09}
              segments={6}
              color={IRON_PALE}
              finish="iron"
              castShadow={false}
            />
            {high ? (
              <Cylinder
                position={[0, 0, 0.032]}
                rotation={[Math.PI / 2, 0, 0]}
                radiusTop={0.026}
                radiusBottom={0.026}
                height={0.008}
                segments={10}
                color={shade(PALETTE.linen, -0.3)}
                finish="paintedTrim"
                castShadow={false}
              />
            ) : null}
            <group
              ref={(node) => {
                pins.current[index] = node;
              }}
              position={[0, 0, 0.1]}
            >
              <Sphere
                radius={index === 4 ? 0.032 : 0.026}
                segments={10}
                color={index === 4 ? color : PALETTE.brassDark}
                finish="brass"
                {...(index === 4 ? lit(color, active, 0.4, 1.6) : {})}
                castShadow={false}
              />
              {high ? (
                <Ring radius={index === 4 ? 0.042 : 0.036} tube={0.005} color={PALETTE.brass} />
              ) : null}
            </group>
          </group>
        ))}

        {/* a legend card, pinned in the corner where the cords do not run */}
        {high ? (
          <group position={[0.3, -0.3, 0.04]} rotation={[0, 0, -0.06]}>
            <Box
              size={[0.2, 0.13, 0.008]}
              color={shade(PALETTE.linen, -0.06)}
              finish="paintedTrim"
              castShadow={false}
            />
            {[0.035, 0, -0.035].map((y, row) => (
              <group key={y}>
                <Box
                  position={[-0.06, y, 0.006]}
                  size={[0.03, 0.008, 0.005]}
                  color={row === 0 ? color : shade(HEMP, -0.2)}
                  finish="paintedTrim"
                  castShadow={false}
                />
                <Box
                  position={[0.015, y, 0.006]}
                  size={[0.08, 0.006, 0.004]}
                  color={shade(PALETTE.linen, -0.4)}
                  finish="paintedTrim"
                  castShadow={false}
                />
              </group>
            ))}
          </group>
        ) : null}

        {/* the walker, closing loop after loop */}
        <mesh
          ref={bead}
          position={[...trailNode(0), PIN_Z + 0.02]}
          scale={0.024}
          geometry={unitSphere(10, 8)}
          castShadow={false}
        >
          <Surface color={color} finish="brass" {...lit(color, active, 0.4, 2.2)} />
        </mesh>
      </group>

      {/* the tin the map pins live in, on the stand's stretcher */}
      {high ? (
        <group position={[0.32, 0.22, 0.02]}>
          <Cylinder
            radiusTop={0.055}
            radiusBottom={0.05}
            height={0.08}
            segments={12}
            color={IRON_PALE}
            finish="iron"
          />
          <Cylinder
            position={[0, 0.03, 0]}
            radiusTop={0.048}
            radiusBottom={0.048}
            height={0.03}
            segments={12}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Ring
            position={[0, -0.03, 0]}
            radius={0.052}
            tube={0.005}
            rotation={[Math.PI / 2, 0, 0]}
            color={IRON}
          />
        </group>
      ) : null}
    </group>
  );
}
