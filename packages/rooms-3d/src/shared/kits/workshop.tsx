/**
 * Workshop kit.
 *
 * A laminated-top workbench on chunky legs with an apron, stretchers and a
 * drawer bank; a cast-iron vice with timber jaw liners and a tommy bar; a
 * pegboard hung with tools that read in silhouette — a saw with a D-handle, a
 * hammer with a split claw, chisels with brass ferrules, an open-jawed spanner;
 * a painted tool chest with proud drawer fronts and cup pulls; sawhorses under
 * a part-built frame; and sawdust, shavings and offcuts on the floor.
 *
 * Standing in the room rather than looking across it adds three more: a pillar
 * drill on the wall nothing else claimed, a shelf of screw-top jars over the
 * bench at hand height, and an apron on a peg by the door.
 *
 * Placement is derived from the room's own doorways so nothing lands across an
 * opening, and every value is seeded from the room id.
 */

import { PALETTE, seededPick, seededRange, seededUnit, shade } from '../materials';
import { Box, Cylinder, SoftBox, Sphere, Surface, type Vec3 } from '../primitives';
import { unitTorus } from '../primitives';
import type { RoomDetail, RoomKitModule, RoomKitProps, RoomSurfaces } from '../types';
import { overhead, runAllocator } from '../floorPlan';
import { wallDistance, wallFrame, wallRuns, type Run, type Side } from '../wallPlan';

const CORNERS: readonly { x: number; z: number }[] = [
  { x: -1, z: -1 },
  { x: 1, z: -1 },
  { x: 1, z: 1 },
  { x: -1, z: 1 },
];

const IRON = PALETTE.iron;

/** Half-width of the square kept clear in the middle of the room for the plinth. */
const ANCHOR_HALF = 0.7;

/** Distance from the room centre to the finished face of a wall. */

const BENCH_TOP = shade(PALETTE.oak, -0.06);
/** Real bench height, and a top thick enough to look like laminated beech. */
const BENCH_H = 0.9;
const BENCH_T = 0.075;
const BENCH_D = 0.62;

/**
 * Cast-iron bench vice, jaws part-open.
 *
 * The reads-as-a-vice cues: pale timber liners bolted to both dark iron jaws,
 * and the screw running between them out to a tommy bar with ball ends.
 */
function Vice({ position, detail }: { position: Vec3; detail: RoomDetail }) {
  const jaw = shade(PALETTE.oakPale, -0.08);
  return (
    <group position={position}>
      {/* Fixed jaw, bolted behind the bench edge. */}
      <Box size={[0.2, 0.16, 0.05]} position={[0, -0.07, -0.025]} color={IRON} finish="iron" />
      <Box
        size={[0.18, 0.13, 0.016]}
        position={[0, -0.055, 0.008]}
        color={jaw}
        finish="timber"
        castShadow={false}
      />
      {/* Sliding jaw, wound out to leave a gap. */}
      <Box
        size={[0.2, 0.16, 0.05]}
        position={[0, -0.07, 0.115]}
        color={shade(IRON, 0.09)}
        finish="iron"
      />
      <Box
        size={[0.18, 0.13, 0.016]}
        position={[0, -0.055, 0.082]}
        color={shade(jaw, -0.06)}
        finish="timber"
        castShadow={false}
      />
      {/* Slide casting under both jaws. */}
      <Box
        size={[0.15, 0.055, 0.24]}
        position={[0, -0.175, 0.055]}
        color={shade(IRON, -0.08)}
        finish="iron"
      />
      {/* Main screw and its collar. */}
      <Cylinder
        position={[0, -0.075, 0.09]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.017}
        height={0.25}
        segments={10}
        color={PALETTE.steel}
        finish="iron"
      />
      <Cylinder
        position={[0, -0.075, 0.19]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.032}
        height={0.022}
        segments={10}
        color={shade(PALETTE.steel, -0.14)}
        finish="iron"
        castShadow={false}
      />
      {/* Tommy bar through the screw head. */}
      <Cylinder
        position={[0, -0.075, 0.213]}
        rotation={[0, 0, Math.PI / 2]}
        radiusTop={0.011}
        height={0.26}
        segments={8}
        color={PALETTE.steel}
        finish="iron"
      />
      {detail === 'high' ? (
        <>
          <Sphere
            position={[0.13, -0.075, 0.213]}
            radius={0.024}
            segments={10}
            color={PALETTE.steel}
            finish="iron"
          />
          <Sphere
            position={[-0.13, -0.075, 0.213]}
            radius={0.024}
            segments={10}
            color={PALETTE.steel}
            finish="iron"
          />
          {[-0.062, 0.062].map((x) => (
            <Cylinder
              key={`guide-${x}`}
              position={[x, -0.135, 0.075]}
              rotation={[Math.PI / 2, 0, 0]}
              radiusTop={0.011}
              height={0.2}
              segments={8}
              color={shade(PALETTE.steel, -0.16)}
              finish="iron"
              castShadow={false}
            />
          ))}
        </>
      ) : null}
    </group>
  );
}

/** Bench plane: iron body, front knob and rear tote, lever cap and blade. */
function HandPlane({ position, rotationY }: { position: Vec3; rotationY: number }) {
  const tote = PALETTE.walnut;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Box
        size={[0.26, 0.022, 0.064]}
        position={[0, 0.011, 0]}
        color={shade(IRON, -0.08)}
        finish="iron"
      />
      <Box size={[0.235, 0.05, 0.056]} position={[0, 0.046, 0]} color={IRON} finish="iron" />
      {/* Front knob. */}
      <Cylinder
        position={[-0.083, 0.078, 0]}
        radiusTop={0.021}
        radiusBottom={0.03}
        height={0.032}
        segments={10}
        color={tote}
        finish="polishedTimber"
      />
      <Sphere
        position={[-0.083, 0.1, 0]}
        radius={0.024}
        segments={10}
        scale={[1, 0.9, 1]}
        color={tote}
        finish="polishedTimber"
      />
      {/* Rear tote, raked back the way a real handle is. */}
      <Box
        size={[0.03, 0.095, 0.05]}
        position={[0.079, 0.105, 0]}
        rotation={[0, 0, -0.34]}
        color={tote}
        finish="polishedTimber"
      />
      <Box
        size={[0.055, 0.026, 0.05]}
        position={[0.055, 0.145, 0]}
        rotation={[0, 0, -0.5]}
        color={shade(tote, 0.06)}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Lever cap over the blade. */}
      <Box
        size={[0.045, 0.07, 0.044]}
        position={[0.016, 0.088, 0]}
        rotation={[0, 0, -0.28]}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
    </group>
  );
}

/** Brass cup pull on a backplate — the hardware cue on every drawer here. */
function Pull({ position, width }: { position: Vec3; width: number }) {
  return (
    <group position={position}>
      <Box
        size={[width, width * 0.34, 0.006]}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Box
        size={[width * 0.82, 0.016, 0.02]}
        position={[0, -width * 0.05, 0.012]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
    </group>
  );
}

/**
 * Heavy workbench: a laminated top on chunky legs, front apron, stretchers, an
 * under-shelf of offcuts, a two-drawer bank and the vice.
 */
function Workbench({
  length,
  seed,
  accent,
  detail,
  immersive,
}: {
  length: number;
  seed: string;
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const depth = BENCH_D;
  const top = BENCH_H;
  const legX = length / 2 - 0.14;
  const legZ = depth / 2 - 0.11;
  const legTop = top - BENCH_T;
  const strips = detail === 'low' ? 3 : 6;
  const stripDepth = depth / strips;
  const hasBank = length > 1.4;
  const bankX = length / 2 - 0.42;
  // The front apron stops short of the vice at one end and the drawer bank at
  // the other, the way a real bench is notched for both.
  const apronFrom = -length / 2 + 0.42;
  const apronTo = hasBank ? length / 2 - 0.64 : length / 2 - 0.02;
  const apronLength = Math.max(0.14, apronTo - apronFrom);

  return (
    <group>
      {/* Laminated top: strips of beech glued edge to edge, so the front edge
          shows the laminations instead of reading as one slab. */}
      {Array.from({ length: strips }, (_, index) => (
        <Box
          key={`strip-${index}`}
          size={[length, BENCH_T, stripDepth - 0.003]}
          position={[0, top - BENCH_T / 2, -depth / 2 + stripDepth * (index + 0.5)]}
          color={shade(BENCH_TOP, seededRange(seed, index * 3 + 1, -0.11, 0.08))}
          finish="timber"
        />
      ))}
      {/* Front edge board, planed and worn brighter than the rest. */}
      <Box
        size={[length + 0.012, BENCH_T * 0.9, 0.026]}
        position={[0, top - BENCH_T / 2, depth / 2 + 0.004]}
        color={shade(BENCH_TOP, 0.12)}
        finish="polishedTimber"
        castShadow={false}
      />

      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <group key={`leg-${sx}-${sz}`}>
            <Box
              size={[0.105, legTop - 0.03, 0.105]}
              position={[sx * legX, (legTop - 0.03) / 2 + 0.03, sz * legZ]}
              color={PALETTE.walnut}
              finish="timber"
            />
            <Box
              size={[0.125, 0.032, 0.125]}
              position={[sx * legX, 0.016, sz * legZ]}
              color={shade(PALETTE.walnut, -0.2)}
              finish="timber"
            />
          </group>
        )),
      )}

      {/* Front apron, notched around vice and drawers; full-length back apron. */}
      <Box
        size={[apronLength, 0.14, 0.055]}
        position={[(apronFrom + apronTo) / 2, legTop - 0.075, depth / 2 - 0.045]}
        color={shade(PALETTE.walnut, 0.04)}
        finish="timber"
      />
      <Box
        size={[length - 0.04, 0.14, 0.055]}
        position={[0, legTop - 0.075, -depth / 2 + 0.045]}
        color={shade(PALETTE.walnut, 0.04)}
        finish="timber"
      />
      {/* Stretchers: two ends and one long rail. */}
      {[-1, 1].map((sx) => (
        <Box
          key={`end-rail-${sx}`}
          size={[0.08, 0.08, depth - 0.26]}
          position={[sx * legX, 0.24, 0]}
          color={shade(PALETTE.walnut, -0.08)}
          finish="timber"
          castShadow={false}
        />
      ))}
      <Box
        size={[length - 0.3, 0.075, 0.075]}
        position={[0, 0.24, -depth / 2 + 0.13]}
        color={shade(PALETTE.walnut, -0.12)}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[length - 0.32, 0.026, depth - 0.3]}
        position={[0, 0.295, 0]}
        color={shade(PALETTE.oakPale, -0.16)}
        finish="timber"
      />

      {/* Offcuts stacked on the under-shelf, leaning on each other. */}
      {Array.from({ length: detail === 'low' ? 2 : 5 }, (_, index) => (
        <Box
          key={`offcut-${index}`}
          size={[seededRange(seed, index * 16, 0.4, Math.max(0.45, length - 0.5)), 0.042, 0.1]}
          position={[
            seededRange(seed, index * 16 + 1, -0.12, 0.12),
            0.33 + index * 0.046,
            -0.06 + seededRange(seed, index * 16 + 2, -0.07, 0.07),
          ]}
          rotation={[0, seededRange(seed, index * 16 + 3, -0.06, 0.06), 0]}
          color={shade(PALETTE.oakPale, seededRange(seed, index * 16 + 4, -0.18, 0.1))}
          finish="timber"
        />
      ))}

      {/* Drawer bank between the legs: carcass, proud fronts with a shadow gap,
          brass cup pulls. */}
      {hasBank ? (
        <group position={[bankX, 0, 0]}>
          <Box
            size={[0.44, 0.4, 0.54]}
            position={[0, legTop - 0.2, 0]}
            color={shade(PALETTE.walnut, 0.06)}
            finish="timber"
          />
          {[0, 1].map((index) => (
            <group key={`drawer-${index}`}>
              <SoftBox
                size={[0.42, 0.175, 0.026]}
                radius={0.008}
                position={[0, legTop - 0.105 - index * 0.195, 0.283]}
                color={shade(PALETTE.oakLight, -0.04)}
                finish="polishedTimber"
                castShadow={false}
              />
              <Pull position={[0, legTop - 0.105 - index * 0.195, 0.3]} width={0.14} />
            </group>
          ))}
        </group>
      ) : null}

      <Vice position={[-length / 2 + 0.28, top, depth / 2 - 0.03]} detail={detail} />

      {detail === 'high' ? (
        <>
          <HandPlane position={[0.06, top, -0.06]} rotationY={seededRange(seed, 21, -0.4, 0.4)} />
          {/* Mallet, head down on the bench. */}
          <group
            position={[length / 2 - 0.78, top + 0.045, 0.12]}
            rotation={[0, seededRange(seed, 23, -0.6, 0.6), Math.PI / 2]}
          >
            <Cylinder
              radiusTop={0.015}
              radiusBottom={0.019}
              height={0.26}
              segments={8}
              color={PALETTE.oakPale}
              finish="timber"
            />
            <Box
              size={[0.09, 0.13, 0.09]}
              position={[0, 0.16, 0]}
              color={PALETTE.walnut}
              finish="timber"
            />
            <Cylinder
              position={[0, 0.09, 0]}
              radiusTop={0.023}
              height={0.02}
              segments={8}
              color={PALETTE.steel}
              finish="iron"
              castShadow={false}
            />
          </group>
          {/* Try square: steel blade, brass-faced rosewood stock. */}
          <group
            position={[-length / 2 + 0.66, top + 0.008, -0.14]}
            rotation={[0, seededRange(seed, 27, -0.5, 0.5), 0]}
          >
            <Box size={[0.2, 0.01, 0.035]} color={PALETTE.steel} finish="iron" castShadow={false} />
            <Box
              size={[0.042, 0.02, 0.14]}
              position={[-0.08, 0.006, 0.055]}
              color={PALETTE.walnutDark}
              finish="polishedTimber"
              castShadow={false}
            />
            <Box
              size={[0.008, 0.02, 0.14]}
              position={[-0.059, 0.006, 0.055]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          </group>
          {/* Paint tin: rolled rim, lid levered half off, accent inside. */}
          <group position={[length / 2 - 0.16, top, -0.18]}>
            <Cylinder
              position={[0, 0.07, 0]}
              radiusTop={0.063}
              height={0.14}
              segments={12}
              color={PALETTE.steel}
              finish="iron"
            />
            <Cylinder
              position={[0, 0.055, 0]}
              radiusTop={0.065}
              height={0.07}
              segments={12}
              color={accent}
              finish="fabric"
              castShadow={false}
            />
            <Cylinder
              position={[0, 0.137, 0]}
              radiusTop={0.068}
              radiusBottom={0.066}
              height={0.014}
              segments={12}
              color={shade(PALETTE.steel, -0.24)}
              finish="iron"
              castShadow={false}
            />
            <Cylinder
              position={[0.085, 0.012, 0.03]}
              rotation={[0, 0, 0.16]}
              radiusTop={0.062}
              height={0.008}
              segments={12}
              color={shade(accent, -0.18)}
              finish="paintedTrim"
              castShadow={false}
            />
          </group>
          {/* Bench dogs standing proud of their holes. */}
          {[-0.22, 0.2].map((x) => (
            <Cylinder
              key={`dog-${x}`}
              position={[x, top + 0.018, depth / 2 - 0.14]}
              radiusTop={0.012}
              height={0.048}
              segments={8}
              color={PALETTE.walnutDark}
              finish="timber"
              castShadow={false}
            />
          ))}
          {immersive
            ? [-0.44, -0.02, 0.4].map((x) => (
                <Box
                  key={`hole-${x}`}
                  size={[0.026, 0.004, 0.026]}
                  position={[x, top + 0.001, depth / 2 - 0.14]}
                  color={PALETTE.ebony}
                  finish="timber"
                  castShadow={false}
                />
              ))
            : null}
        </>
      ) : null}
    </group>
  );
}

/**
 * Shelf over the bench, with screw-top jars hung by their lids underneath.
 *
 * Screwing the lids to the shelf and twisting the jars off them is what every
 * workshop does with its fixings, and it is the one thing in this room that
 * only pays off from close to: the jars are glass, so what is in them shows.
 * It hangs low — 0.4 m over the benchtop — because that is where the hand goes,
 * and because everything else this kit puts on a wall is already higher.
 */
function BenchShelf({ width, seed, detail }: { width: number; seed: string; detail: RoomDetail }) {
  const depth = 0.21;
  const jars = detail === 'low' ? 2 : 3;
  // Jars inset from both ends so a brace never lands on top of one.
  const span = width - 0.34;
  const step = jars > 1 ? span / (jars - 1) : 0;
  const board = shade(PALETTE.oakPale, -0.22);

  return (
    <group>
      <Box
        size={[width, 0.034, depth]}
        position={[0, 0, depth / 2 + 0.014]}
        color={board}
        finish="timber"
      />
      {/* Braces, not brackets: one diagonal from the wall to the shelf's front
          edge is what a shop shelf is actually held up by. */}
      {[-1, 1].map((sx) => (
        <Box
          key={`brace-${sx}`}
          size={[0.028, 0.27, 0.032]}
          position={[sx * (width / 2 - 0.16), -0.115, 0.1]}
          rotation={[0.7, 0, 0]}
          color={shade(PALETTE.walnut, 0.02)}
          finish="timber"
          castShadow={false}
        />
      ))}

      {Array.from({ length: jars }, (_, index) => {
        const x = -width / 2 + 0.17 + step * index;
        // Contents fall to the lid, because the jar hangs upside down from it.
        const fill = seededRange(seed, index * 3 + 1, 0.028, 0.055);
        return (
          <group key={`jar-${index}`} position={[x, 0, 0.115]}>
            <Cylinder
              position={[0, -0.0245, 0]}
              radiusTop={0.032}
              height={0.015}
              segments={10}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Cylinder
              position={[0, -0.087, 0]}
              radiusTop={0.03}
              radiusBottom={0.028}
              height={0.11}
              segments={10}
              color={PALETTE.glassCool}
              finish="glass"
              opacity={0.45}
              depthWrite={false}
              castShadow={false}
            />
            {detail === 'high' && index < 2 ? (
              <Cylinder
                position={[0, -0.032 - fill / 2, 0]}
                radiusTop={0.025}
                height={fill}
                segments={8}
                color={index === 0 ? shade(PALETTE.steel, -0.12) : PALETTE.brassDark}
                finish="iron"
                castShadow={false}
              />
            ) : null}
          </group>
        );
      })}

      {detail === 'high' ? (
        /* Coffee tin of drill bits stood on the shelf, where it was put down. */
        <group position={[seededRange(seed, 23, -width * 0.16, width * 0.16), 0.017, 0.115]}>
          <Cylinder
            position={[0, 0.05, 0]}
            radiusTop={0.045}
            height={0.1}
            segments={12}
            color={shade(PALETTE.steel, -0.06)}
            finish="iron"
          />
          <Cylinder
            position={[0.006, 0.115, 0.004]}
            rotation={[0.12, 0, 0.18]}
            radiusTop={0.02}
            height={0.13}
            segments={8}
            color={shade(PALETTE.steel, -0.24)}
            finish="iron"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}

/** Pegboard hung with hand tools, each modelled to its own silhouette. */
function Pegboard({
  width,
  seed,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const height = 0.92;
  const board = shade(PALETTE.oakPale, -0.18);
  const steel = PALETTE.steel;
  const slots = Math.max(3, Math.floor(width / 0.24));
  const step = width / slots;
  const kinds =
    detail === 'low'
      ? (['saw', 'hammer', 'spanner'] as const)
      : (['saw', 'hammer', 'chisels', 'spanner', 'driver', 'clamp'] as const);

  return (
    <group>
      <Box size={[width, height, 0.022]} position={[0, 0, 0]} color={board} finish="timber" />
      <Box
        size={[width + 0.05, 0.04, 0.04]}
        position={[0, height / 2 + 0.02, 0.008]}
        color={PALETTE.walnut}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[width + 0.05, 0.04, 0.04]}
        position={[0, -height / 2 - 0.02, 0.008]}
        color={PALETTE.walnut}
        finish="timber"
        castShadow={false}
      />

      {immersive
        ? Array.from({ length: slots * 4 }, (_, index) => {
            const column = index % slots;
            const row = Math.floor(index / slots);
            return (
              <Box
                key={`hole-${index}`}
                size={[0.015, 0.015, 0.005]}
                position={[
                  -width / 2 + step * (column + 0.5) + 0.06,
                  height / 2 - 0.1 - row * 0.22,
                  0.013,
                ]}
                color={shade(board, -0.45)}
                finish="timber"
                castShadow={false}
              />
            );
          })
        : null}

      {Array.from({ length: slots }, (_, index) => {
        const x = -width / 2 + step * (index + 0.5);
        const kind = seededPick(seed, index * 5 + 1, kinds);
        const tilt = seededRange(seed, index * 5 + 2, -0.07, 0.07);

        if (kind === 'saw') {
          return (
            <group key={index} position={[x, 0.04, 0.045]} rotation={[0, 0, tilt]}>
              {/* Blade tapering to the toe, with a dark toothed edge. */}
              <Box
                size={[0.1, 0.24, 0.006]}
                position={[0, -0.02, 0]}
                color={steel}
                finish="iron"
                castShadow={false}
              />
              <Box
                size={[0.068, 0.2, 0.006]}
                position={[-0.016, -0.235, 0]}
                color={shade(steel, 0.06)}
                finish="iron"
                castShadow={false}
              />
              <Box
                size={[0.014, 0.42, 0.008]}
                position={[-0.046, -0.11, 0]}
                color={shade(steel, -0.34)}
                finish="iron"
                castShadow={false}
              />
              {/* Closed D-handle: four bars, so the grip hole is really a hole. */}
              <group position={[0, 0.19, 0]}>
                <Box
                  size={[0.018, 0.1, 0.026]}
                  position={[-0.037, 0, 0]}
                  color={PALETTE.walnut}
                  finish="polishedTimber"
                  castShadow={false}
                />
                <Box
                  size={[0.018, 0.1, 0.026]}
                  position={[0.037, 0, 0]}
                  color={shade(PALETTE.walnut, -0.06)}
                  finish="polishedTimber"
                  castShadow={false}
                />
                <Box
                  size={[0.092, 0.024, 0.026]}
                  position={[0, 0.062, 0]}
                  color={PALETTE.walnut}
                  finish="polishedTimber"
                  castShadow={false}
                />
                <Box
                  size={[0.092, 0.024, 0.026]}
                  position={[0, -0.062, 0]}
                  color={shade(PALETTE.walnut, -0.1)}
                  finish="polishedTimber"
                  castShadow={false}
                />
              </group>
            </group>
          );
        }
        if (kind === 'hammer') {
          return (
            <group key={index} position={[x, 0.08, 0.045]} rotation={[0, 0, tilt]}>
              <Cylinder
                position={[0, -0.13, 0]}
                radiusTop={0.014}
                radiusBottom={0.019}
                height={0.31}
                segments={8}
                color={PALETTE.oakPale}
                finish="timber"
                castShadow={false}
              />
              {/* Head: striking face, eye, and a claw split into two prongs. */}
              <Cylinder
                position={[0.046, 0.035, 0]}
                rotation={[0, 0, Math.PI / 2]}
                radiusTop={0.021}
                radiusBottom={0.024}
                height={0.07}
                segments={10}
                color={shade(IRON, 0.14)}
                finish="iron"
                castShadow={false}
              />
              <Box
                size={[0.05, 0.046, 0.044]}
                position={[0.004, 0.035, 0]}
                color={IRON}
                finish="iron"
                castShadow={false}
              />
              {[-0.012, 0.012].map((z) => (
                <Box
                  key={`claw-${z}`}
                  size={[0.055, 0.017, 0.014]}
                  position={[-0.042, 0.05, z]}
                  rotation={[0, 0, 0.5]}
                  color={shade(IRON, -0.06)}
                  finish="iron"
                  castShadow={false}
                />
              ))}
            </group>
          );
        }
        if (kind === 'chisels') {
          return (
            <group key={index} position={[x, 0.09, 0.045]}>
              {[-0.055, 0, 0.055].map((offset, chisel) => (
                <group key={chisel} position={[offset, chisel === 1 ? 0.012 : 0, 0]}>
                  <Cylinder
                    position={[0, 0.07, 0]}
                    radiusTop={0.015}
                    radiusBottom={0.019}
                    height={0.1}
                    segments={8}
                    color={PALETTE.walnut}
                    finish="polishedTimber"
                    castShadow={false}
                  />
                  {/* Brass ferrule: the bright ring where handle meets tang. */}
                  <Cylinder
                    position={[0, 0.016, 0]}
                    radiusTop={0.017}
                    height={0.014}
                    segments={8}
                    color={PALETTE.brass}
                    finish="brass"
                    castShadow={false}
                  />
                  <Box
                    size={[0.019 + chisel * 0.006, 0.16, 0.006]}
                    position={[0, -0.07, 0]}
                    color={steel}
                    finish="iron"
                    castShadow={false}
                  />
                </group>
              ))}
            </group>
          );
        }
        if (kind === 'spanner') {
          return (
            <group key={index} position={[x, 0.03, 0.045]} rotation={[0, 0, tilt + 0.1]}>
              <Box size={[0.028, 0.2, 0.011]} color={steel} finish="iron" castShadow={false} />
              {/* Open jaw: a throat with two prongs and a real gap between them. */}
              <group position={[0, 0.115, 0]} rotation={[0, 0, -0.3]}>
                <Box size={[0.072, 0.026, 0.012]} color={steel} finish="iron" castShadow={false} />
                <Box
                  size={[0.019, 0.05, 0.012]}
                  position={[-0.026, 0.036, 0]}
                  color={steel}
                  finish="iron"
                  castShadow={false}
                />
                <Box
                  size={[0.019, 0.05, 0.012]}
                  position={[0.026, 0.036, 0]}
                  color={shade(steel, -0.06)}
                  finish="iron"
                  castShadow={false}
                />
              </group>
              {/* Ring end. */}
              <mesh
                scale={0.028}
                geometry={unitTorus(0.01 / 0.028, 5, 14)}
                position={[0, -0.125, 0]}
                rotation={[0, 0, 0.2]}
                castShadow={false}
                receiveShadow
              >
                <Surface color={shade(steel, -0.04)} finish="iron" />
              </mesh>
            </group>
          );
        }
        if (kind === 'driver') {
          return (
            <group key={index} position={[x, 0.07, 0.045]}>
              {[-0.045, 0.045].map((offset, driver) => (
                <group key={driver} position={[offset, driver * 0.028, 0]}>
                  <Cylinder
                    position={[0, 0.075, 0]}
                    radiusTop={0.013}
                    radiusBottom={0.021}
                    height={0.1}
                    segments={8}
                    color={driver === 0 ? PALETTE.leather : PALETTE.walnut}
                    finish="polishedTimber"
                    castShadow={false}
                  />
                  <Cylinder
                    position={[0, 0.02, 0]}
                    radiusTop={0.019}
                    height={0.013}
                    segments={8}
                    color={PALETTE.steel}
                    finish="iron"
                    castShadow={false}
                  />
                  <Cylinder
                    position={[0, -0.05, 0]}
                    radiusTop={0.006}
                    height={0.13}
                    segments={6}
                    color={steel}
                    finish="iron"
                    castShadow={false}
                  />
                  {/* Flattened tip. */}
                  <Box
                    size={[0.017, 0.022, 0.004]}
                    position={[0, -0.124, 0]}
                    color={shade(steel, -0.18)}
                    finish="iron"
                    castShadow={false}
                  />
                </group>
              ))}
            </group>
          );
        }
        // G-clamp: C-frame, screw rising to the anvil, swivel shoe, tommy bar.
        return (
          <group key={index} position={[x, 0.02, 0.05]} rotation={[0, 0, tilt]}>
            <Box
              size={[0.026, 0.2, 0.03]}
              position={[-0.05, 0, 0]}
              color={IRON}
              finish="iron"
              castShadow={false}
            />
            <Box
              size={[0.11, 0.026, 0.03]}
              position={[0, 0.087, 0]}
              color={IRON}
              finish="iron"
              castShadow={false}
            />
            <Box
              size={[0.11, 0.026, 0.03]}
              position={[0, -0.087, 0]}
              color={shade(IRON, 0.06)}
              finish="iron"
              castShadow={false}
            />
            <Cylinder
              position={[0.042, -0.048, 0]}
              radiusTop={0.009}
              height={0.09}
              segments={6}
              color={PALETTE.steel}
              finish="iron"
              castShadow={false}
            />
            <Cylinder
              position={[0.042, 0.002, 0]}
              radiusTop={0.017}
              height={0.014}
              segments={8}
              color={shade(PALETTE.steel, -0.14)}
              finish="iron"
              castShadow={false}
            />
            <Cylinder
              position={[0.042, -0.098, 0]}
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.006}
              height={0.09}
              segments={6}
              color={PALETTE.walnut}
              finish="timber"
              castShadow={false}
            />
          </group>
        );
      })}
    </group>
  );
}

/** Painted tool chest: proud drawer fronts, cup pulls, a mat on the lid. */
function ToolChest({ accent, detail }: { accent: string; detail: RoomDetail }) {
  const width = 0.66;
  const height = 0.78;
  const depth = 0.44;
  const base = 0.09;
  const body = shade(accent, -0.3);
  const drawers = detail === 'low' ? 3 : 5;
  const step = (height - 0.06) / drawers;

  return (
    <group>
      {/* Plinth on castors, then the carcass, then a lipped top with a mat. */}
      <Box
        size={[width - 0.07, 0.055, depth - 0.07]}
        position={[0, base - 0.028, 0]}
        color={shade(accent, -0.46)}
        finish="paintedTrim"
      />
      <Box
        size={[width, height, depth]}
        position={[0, base + height / 2, 0]}
        color={body}
        finish="paintedTrim"
      />
      <Box
        size={[width + 0.034, 0.03, depth + 0.034]}
        position={[0, base + height + 0.015, 0]}
        color={shade(accent, -0.46)}
        finish="paintedTrim"
        castShadow={false}
      />
      <Box
        size={[width - 0.02, 0.01, depth - 0.02]}
        position={[0, base + height + 0.035, 0]}
        color={shade(PALETTE.iron, 0.06)}
        finish="fabric"
        castShadow={false}
      />

      {Array.from({ length: drawers }, (_, index) => {
        const y = base + 0.03 + step * (index + 0.5);
        return (
          <group key={index}>
            {/* Front stands proud of the carcass, with a shadow gap above it. */}
            <SoftBox
              size={[width - 0.03, step - 0.016, 0.024]}
              radius={0.007}
              position={[0, y, depth / 2 + 0.012]}
              color={shade(accent, -0.13)}
              finish="paintedTrim"
              castShadow={false}
            />
            <Box
              size={[width * 0.34, 0.05, 0.007]}
              position={[0, y, depth / 2 + 0.026]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Box
              size={[width * 0.28, 0.016, 0.02]}
              position={[0, y - 0.007, depth / 2 + 0.034]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          </group>
        );
      })}

      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Cylinder
            key={`castor-${sx}-${sz}`}
            position={[sx * (width / 2 - 0.08), 0.03, sz * (depth / 2 - 0.08)]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.03}
            height={0.022}
            segments={8}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
        )),
      )}

      {detail === 'high' ? (
        <>
          {/* Carry handles let into both ends. */}
          {[-1, 1].map((sx) => (
            <Box
              key={`grab-${sx}`}
              size={[0.016, 0.03, 0.16]}
              position={[sx * (width / 2 + 0.008), base + height - 0.12, 0]}
              color={PALETTE.steel}
              finish="iron"
              castShadow={false}
            />
          ))}
          {/* Oil can and a coffee tin left on the lid. */}
          <Cylinder
            position={[0.17, base + height + 0.095, -0.05]}
            radiusTop={0.05}
            height={0.1}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
          />
          <Cylinder
            position={[0.17, base + height + 0.155, -0.05]}
            radiusTop={0.008}
            radiusBottom={0.016}
            height={0.06}
            segments={8}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Box
            size={[0.2, 0.055, 0.13]}
            position={[-0.15, base + height + 0.068, 0.02]}
            color={PALETTE.steel}
            finish="iron"
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * Pillar drill: painted base and head, steel column, table wound up to it.
 *
 * What makes it read as a machine rather than a post is that you can see past
 * the column on both sides, the head is cantilevered forward so the chuck hangs
 * over the middle of the table, and there is still a piece under the bit.
 *
 * Nothing on it rises past 1.5 m on purpose. A real floor drill stands taller
 * than that, and at the range you pass it here the head would be in your face.
 */
function PillarDrill({
  accent,
  seed,
  detail,
  immersive,
}: {
  accent: string;
  seed: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  /** How far forward of the column the chuck hangs; the table follows it. */
  const spindle = 0.19;
  /** Table wound to bench height, because that is where the work happens. */
  const tableY = 0.79;
  const enamel = shade(accent, -0.34);
  const cast = shade(IRON, 0.04);
  // Three spokes on the feed handle at high, one at low — a drill with no
  // handle at all stops reading as something you operate.
  const spokes = detail === 'low' ? [0.7] : [0.7, 0.7 + (Math.PI * 2) / 3, 0.7 + (Math.PI * 4) / 3];

  return (
    <group>
      <Box
        size={[0.36, 0.06, 0.4]}
        position={[0, 0.03, 0.04]}
        color={shade(accent, -0.44)}
        finish="paintedTrim"
      />
      {detail === 'high' ? (
        /* Rib cast across the base — what stops it reading as a floor tile. */
        <Box
          size={[0.1, 0.05, 0.3]}
          position={[0, 0.08, 0.04]}
          color={shade(accent, -0.4)}
          finish="paintedTrim"
          castShadow={false}
        />
      ) : null}

      <Cylinder
        position={[0, 0.69, 0]}
        radiusTop={0.037}
        height={1.26}
        segments={10}
        color={PALETTE.steel}
        finish="iron"
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.745, 0]}
          radiusTop={0.057}
          height={0.085}
          segments={10}
          color={cast}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      <Box size={[0.32, 0.032, 0.3]} position={[0, tableY, spindle]} color={cast} finish="iron" />

      <Box
        size={[0.19, 0.16, 0.44]}
        position={[0, 1.3, 0.12]}
        color={enamel}
        finish="paintedTrim"
      />
      {detail === 'high' ? (
        <>
          {/* Belt cover, rounded because it is a pressing rather than a casting. */}
          <SoftBox
            size={[0.19, 0.11, 0.34]}
            radius={0.03}
            position={[0, 1.435, 0.1]}
            color={shade(accent, -0.28)}
            finish="paintedTrim"
            castShadow={false}
          />
          {/* Motor slung off the back of the head, where the belt reaches it. */}
          <Cylinder
            position={[0, 1.32, -0.13]}
            radiusTop={0.072}
            height={0.2}
            segments={12}
            color={IRON}
            finish="iron"
          />
        </>
      ) : null}

      <Cylinder
        position={[0, 1.155, spindle]}
        radiusTop={0.023}
        height={0.13}
        segments={8}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, 1.048, spindle]}
        radiusTop={0.03}
        radiusBottom={0.024}
        height={0.085}
        segments={10}
        color={shade(PALETTE.steel, -0.16)}
        finish="iron"
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.955, spindle]}
          radiusTop={0.005}
          height={0.1}
          segments={6}
          color={shade(PALETTE.steel, -0.3)}
          finish="iron"
          castShadow={false}
        />
      ) : null}

      {detail === 'high' ? (
        <Cylinder
          position={[0.105, 1.155, spindle]}
          rotation={[0, 0, Math.PI / 2]}
          radiusTop={0.024}
          height={0.06}
          segments={8}
          color={cast}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      {spokes.map((angle) => (
        <Cylinder
          key={`spoke-${angle}`}
          position={[0.115, 1.155 + Math.cos(angle) * 0.078, spindle + Math.sin(angle) * 0.078]}
          rotation={[angle, 0, 0]}
          radiusTop={0.0075}
          height={0.155}
          segments={6}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
      ))}

      {detail === 'high' ? (
        /* The piece that was being drilled when whoever works here walked out. */
        <group
          position={[
            seededRange(seed, 3, -0.05, 0.05),
            tableY + 0.029,
            spindle + seededRange(seed, 5, -0.03, 0.03),
          ]}
          rotation={[0, seededRange(seed, 7, -0.7, 0.7), 0]}
        >
          <Box
            size={[0.2, 0.026, 0.13]}
            color={shade(PALETTE.oakPale, seededRange(seed, 11, -0.16, 0.08))}
            finish="timber"
          />
          {immersive
            ? [-0.06, 0, 0.06].map((x) => (
                <Box
                  key={`bored-${x}`}
                  size={[0.014, 0.004, 0.014]}
                  position={[x, 0.014, 0]}
                  color={PALETTE.ebony}
                  finish="timber"
                  castShadow={false}
                />
              ))
            : null}
        </group>
      ) : null}
    </group>
  );
}

/**
 * Wall rack of cantilevered arms carrying sawn boards.
 *
 * Sized entirely from the run it is given: the arms are spaced to the run's
 * length and the boards span it, so a longer wall reads as more timber rather
 * than the same rack with a gap either side of it.
 */
function LumberRack({ width, seed, detail }: { width: number; seed: string; detail: RoomDetail }) {
  const armDepth = 0.24;
  const tiers = detail === 'low' ? [0.62, 1.16] : [0.5, 0.96, 1.42];
  const uprights = Math.max(2, Math.round(width / 0.95) + 1);
  const timber = shade(PALETTE.oakPale, -0.1);

  return (
    <group>
      {Array.from({ length: uprights }, (_, index) => {
        const x = -width / 2 + 0.07 + ((width - 0.14) * index) / (uprights - 1);
        return (
          <group key={`post-${index}`} position={[x, 0, 0]}>
            {/* Standard screwed flat to the wall, plus the arms hung off it. */}
            <Box size={[0.06, 1.62, 0.05]} position={[0, 0.81, 0.025]} color={IRON} finish="iron" />
            {tiers.map((y) => (
              <group key={y}>
                <Box
                  size={[0.045, 0.05, armDepth]}
                  position={[0, y, armDepth / 2 + 0.05]}
                  color={IRON}
                  finish="iron"
                />
                {/* Diagonal brace back to the standard — what stops an arm reading as a peg. */}
                <Box
                  size={[0.03, 0.02, 0.17]}
                  position={[0, y - 0.06, armDepth / 2 + 0.02]}
                  rotation={[0.62, 0, 0]}
                  color={shade(IRON, -0.1)}
                  finish="iron"
                  castShadow={false}
                />
                {detail === 'high' ? (
                  <Box
                    size={[0.03, 0.024, 0.03]}
                    position={[0, y + 0.036, armDepth + 0.038]}
                    color={shade(PALETTE.steel, -0.1)}
                    finish="iron"
                    castShadow={false}
                  />
                ) : null}
              </group>
            ))}
          </group>
        );
      })}
      {tiers.map((y, tier) => {
        const boards = detail === 'low' ? 1 : 2 + (tier % 2);
        return (
          <group key={`load-${y}`}>
            {Array.from({ length: boards }, (_, index) => (
              <Box
                key={index}
                size={[
                  width * seededRange(seed, tier * 7 + index, 0.66, 0.98),
                  0.036,
                  seededRange(seed, tier * 7 + index + 3, 0.075, 0.13),
                ]}
                position={[
                  seededRange(seed, tier * 7 + index + 5, -width * 0.1, width * 0.1),
                  y + 0.045 + index * 0.04,
                  armDepth * 0.42 + index * 0.075 + 0.06,
                ]}
                rotation={[0, seededRange(seed, tier * 7 + index + 11, -0.02, 0.02), 0]}
                color={shade(PALETTE.oakPale, seededRange(seed, tier * 7 + index + 13, -0.2, 0.1))}
                finish="timber"
              />
            ))}
          </group>
        );
      })}
      {detail === 'high'
        ? /* Offcuts stood on end under the bottom arm, where the rack meets floor. */
          Array.from({ length: 3 }, (_, index) => (
            <Box
              key={`stood-${index}`}
              size={[0.07, seededRange(seed, index * 16 + 620, 0.7, 1.14), 0.055]}
              position={[
                -width / 2 + 0.22 + index * 0.13,
                seededRange(seed, index * 16 + 621, 0.35, 0.57),
                armDepth * 0.4 + 0.05,
              ]}
              rotation={[0, 0, seededRange(seed, index * 16 + 622, -0.08, 0.08)]}
              color={shade(timber, seededRange(seed, index * 16 + 623, -0.18, 0.08))}
              finish="timber"
            />
          ))
        : null}
    </group>
  );
}

/** Three-legged shop stool: dished seat, splayed legs, one stretcher ring. */
function ShopStool({
  position,
  rotationY,
  detail,
}: {
  position: Vec3;
  rotationY: number;
  detail: RoomDetail;
}) {
  const tone = shade(PALETTE.oakLight, -0.1);
  const seat = 0.63;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Cylinder
        position={[0, seat, 0]}
        radiusTop={0.16}
        radiusBottom={0.165}
        height={0.036}
        segments={12}
        color={tone}
        finish="polishedTimber"
      />
      <Cylinder
        position={[0, seat + 0.02, 0]}
        radiusTop={0.13}
        height={0.012}
        segments={12}
        color={shade(tone, -0.14)}
        finish="polishedTimber"
        castShadow={false}
      />
      {[0, 1, 2].map((index) => {
        const angle = (index * Math.PI * 2) / 3;
        return (
          <group key={index} rotation={[0, angle, 0]}>
            <Cylinder
              position={[0.115, seat / 2, 0]}
              rotation={[0, 0, -0.17]}
              radiusTop={0.017}
              radiusBottom={0.026}
              height={seat}
              segments={7}
              color={shade(tone, -0.16)}
              finish="timber"
            />
            {detail === 'high' ? (
              <Cylinder
                position={[0.1, 0.2, 0.075]}
                rotation={[0, 0.9, Math.PI / 2]}
                radiusTop={0.012}
                height={0.19}
                segments={6}
                color={shade(tone, -0.24)}
                finish="timber"
                castShadow={false}
              />
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/** Splay-legged sawhorse with a kerfed beam. */
function Sawhorse({
  position,
  rotationY,
  immersive,
}: {
  position: Vec3;
  rotationY: number;
  immersive: boolean;
}) {
  const beamY = 0.655;
  const legHeight = 0.7;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Box
        size={[0.72, 0.09, 0.11]}
        position={[0, beamY, 0]}
        color={PALETTE.oakLight}
        finish="timber"
      />
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Box
            key={`${sx}-${sz}`}
            size={[0.052, legHeight, 0.052]}
            position={[sx * 0.26, 0.335, sz * 0.1]}
            rotation={[sz * -0.18, 0, sx * 0.16]}
            color={shade(PALETTE.oakLight, -0.16)}
            finish="timber"
          />
        )),
      )}
      <Box
        size={[0.5, 0.045, 0.028]}
        position={[0, 0.3, 0]}
        color={shade(PALETTE.oakLight, -0.24)}
        finish="timber"
        castShadow={false}
      />
      {immersive
        ? [-0.18, 0.04, 0.22].map((x) => (
            <Box
              key={`kerf-${x}`}
              size={[0.01, 0.016, 0.112]}
              position={[x, beamY + 0.04, 0]}
              color={PALETTE.walnutDark}
              finish="timber"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/**
 * A canvas apron on a peg rail.
 *
 * The only thing in this room that is about the person rather than the work:
 * it is off, so they are not here, and it hangs crooked because nobody squares
 * an apron up. It hangs from one peg by its neck strap rather than sitting flat
 * on the rail, which is why the strap is modelled and the waist ties are not.
 */
function ApronPeg({ seed }: { seed: string }) {
  const canvas = shade(PALETTE.leather, -0.22);
  // How far off square it hangs. Small: an apron on a peg still finds plumb.
  const skew = seededRange(seed, 3, -0.06, 0.06);

  return (
    <group>
      <Box
        size={[0.34, 0.055, 0.03]}
        position={[0, 0, 0.016]}
        color={PALETTE.walnut}
        finish="timber"
      />
      <Cylinder
        position={[-0.075, 0.004, 0.062]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.014}
        height={0.08}
        segments={8}
        color={PALETTE.oakPale}
        finish="polishedTimber"
      />
      {/* Neck strap, taking the whole weight off the one peg. */}
      <Box
        size={[0.026, 0.19, 0.012]}
        position={[-0.055, -0.095, 0.045]}
        rotation={[0, 0, -0.2]}
        color={shade(PALETTE.leather, 0.04)}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[0.21, 0.22, 0.014]}
        position={[0.008, -0.29, 0.048]}
        rotation={[0, 0, skew]}
        color={canvas}
        finish="fabric"
      />
      <Box
        size={[0.34, 0.33, 0.016]}
        position={[0.012, -0.55, 0.05]}
        rotation={[0, 0, skew * 0.6]}
        color={shade(canvas, -0.04)}
        finish="fabric"
      />
      {/* Nail pocket across the front, sagging where it always sags. */}
      <Box
        size={[0.17, 0.1, 0.009]}
        position={[0.02, -0.6, 0.061]}
        rotation={[0, 0, skew * 0.6]}
        color={shade(PALETTE.leather, -0.34)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/** Swing-arm task lamp clamped to the back edge of the bench. */
function TaskLamp({
  position,
  rotationY,
  cast,
}: {
  position: Vec3;
  rotationY: number;
  cast: boolean;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Clamp: two jaws gripping the benchtop, with a thumbscrew under them. */}
      <Box size={[0.085, 0.022, 0.12]} position={[0, 0.012, 0]} color={IRON} finish="iron" />
      <Box
        size={[0.085, 0.022, 0.12]}
        position={[0, -0.088, 0]}
        color={IRON}
        finish="iron"
        castShadow={false}
      />
      <Box
        size={[0.024, 0.09, 0.02]}
        position={[0, -0.038, -0.05]}
        color={IRON}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, -0.1, 0.03]}
        radiusTop={0.009}
        height={0.05}
        segments={6}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, -0.128, 0.03]}
        rotation={[0, 0, Math.PI / 2]}
        radiusTop={0.006}
        height={0.07}
        segments={6}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />

      <Cylinder
        position={[0, 0.24, 0]}
        radiusTop={0.013}
        height={0.42}
        segments={8}
        color={PALETTE.steel}
        finish="iron"
      />
      <Sphere
        position={[0, 0.45, 0]}
        radius={0.026}
        segments={8}
        color={IRON}
        finish="iron"
        castShadow={false}
      />
      <group position={[0, 0.45, 0]} rotation={[0, 0, -0.62]}>
        <Cylinder
          position={[0, 0.16, 0]}
          radiusTop={0.012}
          height={0.34}
          segments={8}
          color={PALETTE.steel}
          finish="iron"
        />
        {/* Tension spring alongside the arm. */}
        <Cylinder
          position={[0.026, 0.16, 0]}
          radiusTop={0.008}
          height={0.24}
          segments={6}
          color={shade(PALETTE.steel, -0.22)}
          finish="iron"
          castShadow={false}
        />
        <Sphere
          position={[0, 0.34, 0]}
          radius={0.024}
          segments={8}
          color={IRON}
          finish="iron"
          castShadow={false}
        />
        <group position={[0, 0.34, 0]} rotation={[0, 0, 1.3]}>
          <Cylinder
            position={[0, 0.09, 0]}
            radiusTop={0.13}
            radiusBottom={0.05}
            height={0.16}
            segments={14}
            color={shade(PALETTE.iron, 0.14)}
            finish="paintedTrim"
          />
          {/* White enamel lining, so the shade reads as a reflector. */}
          <Cylinder
            position={[0, 0.092, 0]}
            radiusTop={0.12}
            radiusBottom={0.048}
            height={0.15}
            segments={14}
            color={PALETTE.trim}
            finish="ceramic"
            emissive={PALETTE.lampWarm}
            emissiveIntensity={0.34}
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.017, 0]}
            radiusTop={0.133}
            radiusBottom={0.128}
            height={0.014}
            segments={14}
            color={shade(PALETTE.iron, 0.24)}
            finish="iron"
            castShadow={false}
          />
          <Sphere
            position={[0, 0.05, 0]}
            radius={0.045}
            segments={10}
            color={PALETTE.lampCore}
            emissive={PALETTE.lampWarm}
            emissiveIntensity={2.1}
            finish="ceramic"
            castShadow={false}
          />
          {cast ? (
            <pointLight
              position={[0, 0.0, 0]}
              color={PALETTE.lampWarm}
              intensity={1.3}
              distance={3.4}
              decay={2}
            />
          ) : null}
        </group>
      </group>
    </group>
  );
}

/** Swept sawdust and plane shavings on the floor. */
function Sawdust({
  position,
  seed,
  radius,
  detail,
}: {
  position: Vec3;
  seed: string;
  radius: number;
  detail: RoomDetail;
}) {
  const dust = shade(PALETTE.oakPale, 0.2);
  // Opaque, though it was authored at 0.9 and 0.92. `Surface` turns any opacity
  // under 1 into a transparent material and `StaticBatch` refuses transparency
  // outright, so a tenth of a percent of see-through nobody can perceive cost
  // six permanently-unmergeable, per-frame-depth-sorted draw calls — for dust.
  return (
    <group position={position}>
      <Cylinder
        position={[0, 0.005, 0]}
        radiusTop={radius}
        radiusBottom={radius * 1.12}
        height={0.011}
        segments={14}
        color={dust}
        finish="fabric"
        castShadow={false}
      />
      <Cylinder
        position={[radius * 0.42, 0.009, -radius * 0.3]}
        radiusTop={radius * 0.52}
        radiusBottom={radius * 0.66}
        height={0.014}
        segments={12}
        color={shade(dust, 0.06)}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high'
        ? Array.from({ length: 3 }, (_, index) => (
            <mesh
              scale={0.036}
              geometry={unitTorus(0.0045 / 0.036, 4, 10, 4.1)}
              key={index}
              position={[
                seededRange(seed, index + 3, -radius, radius),
                0.016,
                seededRange(seed, index + 7, -radius, radius),
              ]}
              rotation={[Math.PI / 2, 0, seededRange(seed, index + 11, 0, Math.PI)]}
              castShadow={false}
              receiveShadow
            >
              <Surface color={shade(PALETTE.oakPale, 0.24)} finish="timber" />
            </mesh>
          ))
        : null}
    </group>
  );
}

/**
 * Timber stored overhead, on two joists slung from the ceiling.
 *
 * The workshop had the emptiest upper volume in the house by a wide margin:
 * seven of its 278 meshes above 1.7 m and none above 2.3. Everything it owns —
 * bench, rack, chest, pegboard — tops out at 1.7, so from the doorway the room
 * was a band of tools with two metres of bare plaster over it.
 *
 * A shop stores its long stock in the roof, which is the one place nobody
 * bumps into it. That is the honest fixture here, and it happens to be the best
 * possible occluder: boards laid across the room at head height cross the whole
 * space, are seen end-on from one door and broadside from another, and the gaps
 * between them let the ceiling through so it never reads as a lid.
 */
function OverheadStock({
  mount,
  span,
  seed,
  detail,
}: {
  mount: { ceiling: number; drop: number; y: number };
  span: number;
  seed: string;
  detail: RoomDetail;
}) {
  const bearers = 2;
  const gauge = 0.44;
  const boards = detail === 'high' ? 5 : 3;
  return (
    <group>
      {Array.from({ length: bearers }, (_, index) => {
        const z = (index - (bearers - 1) / 2) * gauge;
        return (
          <group key={index} position={[0, 0, z]}>
            {[-1, 1].map((side) => (
              <Box
                key={side}
                size={[0.05, mount.drop, 0.05]}
                position={[side * (span / 2 - 0.1), mount.y + mount.drop / 2, 0]}
                color={PALETTE.iron}
                finish="iron"
                castShadow={false}
              />
            ))}
            <Box
              size={[span, 0.075, 0.055]}
              position={[0, mount.y - 0.038, 0]}
              color={shade(PALETTE.oakPale, -0.22)}
              finish="timber"
            />
          </group>
        );
      })}

      {Array.from({ length: boards }, (_, index) => {
        const salt = index * 16 + 820;
        const width = seededRange(seed, salt, 0.075, 0.14);
        const thickness = seededRange(seed, salt + 1, 0.022, 0.042);
        // Laid across the bearers with the ends ragged, the way a stack that
        // has been drawn from actually sits — a flush stack reads as a slab.
        const z = -gauge * 0.72 + (gauge * 1.44 * index) / Math.max(1, boards - 1);
        return (
          <Box
            key={index}
            size={[span * seededRange(seed, salt + 2, 0.74, 0.98), thickness, width]}
            position={[
              seededRange(seed, salt + 3, -0.09, 0.09),
              mount.y + thickness / 2 + 0.001,
              z + seededRange(seed, salt + 4, -0.018, 0.018),
            ]}
            rotation={[0, seededRange(seed, salt + 5, -0.03, 0.03), 0]}
            color={shade(PALETTE.oakPale, seededRange(seed, salt + 6, -0.16, 0.1))}
            finish="timber"
          />
        );
      })}

      {detail === 'high' ? (
        /* A coil of flex and a hook hanging off the near bearer — the detail
           that says this is working storage rather than a shelf. */
        <group position={[span * 0.26, mount.y - 0.076, -gauge / 2]}>
          <Cylinder
            position={[0, -0.055, 0]}
            radiusTop={0.007}
            height={0.11}
            segments={6}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
          <mesh
            scale={0.062}
            geometry={unitTorus(0.014 / 0.062, 5, 12)}
            position={[0, -0.16, 0]}
            rotation={[0.4, 0, 0]}
            castShadow={false}
            receiveShadow
          >
            <Surface color={shade(PALETTE.ebony, 0.14)} finish="iron" />
          </mesh>
        </group>
      ) : null}
    </group>
  );
}

const surfaces: RoomSurfaces = {
  floor: 'stone',
  wall: shade(PALETTE.renderShade, 0.1),
  wainscot: shade(PALETTE.stone, 0.22),
  ceiling: PALETTE.plasterCool,
  grain: 'x',
};

function Kit({ room, locus, detail, immersive }: RoomKitProps) {
  const seed = room.locusId;
  const accent = locus.color;
  const halfWidth = wallDistance(room, 'west');
  const halfDepth = wallDistance(room, 'north');

  const lowRuns = wallRuns(room, 0.95, 0.85);
  // Only `claim` is used here: the bench picks its own run by span rather than
  // by the allocator's best-first order, and everything after it is fitted
  // around whichever corners the bench ended up owning.
  const { claim } = runAllocator(room, lowRuns);

  const bench = [...lowRuns].sort(
    (left, right) => right.length - (right.open ? 0.7 : 0) - (left.length - (left.open ? 0.7 : 0)),
  )[0];
  // The bench runs the wall it is on; the cap is only there so it stops looking
  // like a bench and starts looking like a counter.
  const benchLength = bench ? Math.min(2.5, bench.length - 0.06) : 0;
  if (bench) claim(bench, benchLength / 2);

  const toolWall = wallRuns(room, 1.9, 0.6)
    .filter((run) => !run.open && (!bench || run.side !== bench.side))
    .find((run) => claim(run, Math.min(0.5, run.length / 2)));
  // Pegboard spans its run instead of stopping at a fixed 1.5 m and leaving
  // bare wall either side of it.
  const pegWidth = toolWall ? Math.min(detail === 'low' ? 1.3 : 1.95, toolWall.length - 0.1) : 0;
  // Chest slid to one end of the same run rather than sitting dead centre under
  // the pegboard, so the two of them cover the wall between them.
  const chestOffset = toolWall
    ? Math.sign(toolWall.center || 1) * Math.max(0, toolWall.length / 2 - 0.42)
    : 0;

  // A third wall, once the room is wide enough to spare one: sawn stock has to
  // live somewhere, and the extra floor a bigger bay opens up is where it goes.
  const rackWall = wallRuns(room, 1.75, 1.0).find(
    (run) =>
      !run.open &&
      run.side !== bench?.side &&
      run.side !== toolWall?.side &&
      claim(run, Math.min(0.8, run.length / 2)),
  );
  const rackWidth = rackWall ? Math.min(1.75, rackWall.length - 0.12) : 0;

  // Shelf over the bench, cut back inside the bench's own run so it can never
  // reach past the clear stretch the bench was given.
  const shelfWidth = bench ? Math.min(1.5, benchLength - 0.24) : 0;

  /** Identifies a run across calls: every `wallRuns` height here cuts the same
   *  partition, so side plus centre is enough to say "that one is taken". */
  const runKey = (run: Run) => `${run.side}:${run.center.toFixed(3)}`;
  const taken = new Set<string>();
  for (const run of [bench, toolWall, rackWall]) if (run) taken.add(runKey(run));

  // The fourth wall. Nobody ever claimed it because nobody ever stood with
  // their back to it, and a workshop's spare wall is where the machine goes.
  const drillRuns = wallRuns(room, 1.6, 0.9);
  const drillWall =
    drillRuns.find(
      (run) =>
        !run.open &&
        run.side !== bench?.side &&
        run.side !== toolWall?.side &&
        run.side !== rackWall?.side &&
        claim(run, 0.24),
    ) ??
    // Four pieces and, in a tighter bay, three usable walls: a second clear run
    // on a wall already working beats another blank bay of plaster.
    drillRuns.find((run) => !run.open && !taken.has(runKey(run)) && claim(run, 0.24));
  if (drillWall) taken.add(runKey(drillWall));

  // Something hangs by every workshop door. It takes the free run beside the
  // opening — free meaning no other piece was given it, since at 1.7 m the
  // apron is above everything this kit stands against a wall.
  const doorSides = new Set(room.doorways.map((entry) => entry.side));
  const freeRuns = wallRuns(room, 1.9, 0.62).filter((run) => !run.open && !taken.has(runKey(run)));
  const pegRun = freeRuns.find((run) => doorSides.has(run.side)) ?? freeRuns[0];
  const pegDoor = pegRun
    ? room.doorways
        .filter((entry) => entry.side === pegRun.side)
        .sort(
          (left, right) =>
            Math.abs(left.offset - pegRun.center) - Math.abs(right.offset - pegRun.center),
        )[0]
    : undefined;
  // Pulled to the end of the run the doorway is at, and held far enough back
  // from it that the walking line through the opening stays clear.
  const railX = pegRun
    ? pegRun.center +
      (pegDoor
        ? Math.sign(pegDoor.offset - pegRun.center || 1) * Math.max(0, pegRun.length / 2 - 0.32)
        : 0)
    : 0;
  // Below the picture rail however low the storey is.
  const railY = Math.min(1.74, room.size.height - 0.7);

  const sideX = (side: Side | undefined) => (side === 'west' ? -1 : side === 'east' ? 1 : 0);
  const sideZ = (side: Side | undefined) => (side === 'north' ? -1 : side === 'south' ? 1 : 0);
  const blockedX = sideX(bench?.side);
  const blockedZ = sideZ(bench?.side);
  const pegX = sideX(toolWall?.side);
  const pegZ = sideZ(toolWall?.side);
  const rackX = sideX(rackWall?.side);
  const rackZ = sideZ(rackWall?.side);
  const drillX = sideX(drillWall?.side);
  const drillZ = sideZ(drillWall?.side);
  const spin = Math.floor(seededUnit(seed, 11) * CORNERS.length);
  const ordered = CORNERS.map((_, index) => CORNERS[(index + spin) % CORNERS.length]!);
  const horseCorner =
    ordered.find(
      (slot) =>
        slot.x !== blockedX &&
        slot.z !== blockedZ &&
        slot.x !== pegX &&
        slot.z !== pegZ &&
        slot.x !== rackX &&
        slot.z !== rackZ &&
        slot.x !== drillX &&
        slot.z !== drillZ,
    ) ??
    ordered.find(
      (slot) => slot.x !== blockedX && slot.z !== blockedZ && slot.x !== pegX && slot.z !== pegZ,
    ) ??
    ordered.find((slot) => slot.x !== blockedX && slot.z !== blockedZ) ??
    ordered[0]!;
  const horseFacing = Math.atan2(-horseCorner.x, -horseCorner.z);

  // How far the stool stands off the bench wall: clear of the bench front, and
  // never inside the anchor square however deep the room becomes.
  const stoolStandoff = bench
    ? Math.min(
        0.36 + BENCH_D / 2 + 0.3,
        Math.max(0.36 + BENCH_D / 2 + 0.12, wallDistance(room, bench.side) - ANCHOR_HALF - 0.2),
      )
    : 0;

  /* Slung high and clear: the bench, the rack and the pegboard all stand off
     their own walls, and stock at head height must not meet any of them. */
  const stock = overhead(room, seed, 111, { standoff: 0.72, headroom: 2.08, maxDrop: 0.3 });
  const stockSpan = Math.min(2.0, room.size.width - 1.2, room.size.depth - 1.2);

  return (
    <group>
      {stockSpan > 0.9 ? (
        <group
          position={[stock.x, 0, stock.z]}
          rotation={[0, room.size.width >= room.size.depth ? 0 : Math.PI / 2, 0]}
        >
          <OverheadStock mount={stock} span={stockSpan} seed={`${seed}-stock`} detail={detail} />
        </group>
      ) : null}

      {bench ? (
        <group
          position={wallFrame(room, bench.side).position}
          rotation={[0, wallFrame(room, bench.side).rotationY, 0]}
        >
          <group position={[bench.center, 0, 0.36]}>
            <Workbench
              length={benchLength}
              seed={`${seed}-bench`}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
          {/* The strip of wall over the bench: what a walker at the bench is
              looking straight at, and the only surface here at hand height. */}
          {shelfWidth > 0.7 ? (
            <group position={[bench.center, 1.3, 0]}>
              <BenchShelf width={shelfWidth} seed={`${seed}-shelf`} detail={detail} />
            </group>
          ) : null}
          {/* Pulled up to the bench in the strip the deeper bay opened up. */}
          <ShopStool
            position={[bench.center + benchLength * 0.28, 0, stoolStandoff]}
            rotationY={seededRange(seed, 7, -0.6, 0.6)}
            detail={detail}
          />
          {/* Clamped across the end of the benchtop, arm swung out over it. */}
          <TaskLamp
            position={[bench.center - benchLength / 2 + 0.03, BENCH_H, 0.36 - 0.16]}
            rotationY={-Math.PI / 2 + seededRange(seed, 5, -0.12, 0.12)}
            cast={immersive}
          />
          {detail === 'high' ? (
            <>
              {/* Swept sawdust and offcuts under the working end of the bench. */}
              <Sawdust
                position={[bench.center - benchLength / 2 + 0.4, 0, 0.36 + 0.12]}
                seed={`${seed}-dust`}
                radius={0.28}
                detail={detail}
              />
              {/* Each chip owns a private block of sixteen salts.
                  The salts here used to be `index + 61/63/67/71/73`, which
                  overlap: chip 2 asked for width at salt 63 and chip 0 asked for
                  its x position at salt 63, so the same hash drove both and the
                  "variation" was correlated in a way that reads as a pattern.
                  Striding by more than the item count is the whole fix. */}
              {Array.from({ length: 3 }, (_, index) => (
                <Box
                  key={`chip-${index}`}
                  size={[seededRange(seed, index * 16 + 660, 0.14, 0.3), 0.032, 0.07]}
                  position={[
                    bench.center -
                      benchLength / 2 +
                      seededRange(seed, index * 16 + 661, 0.14, Math.max(0.2, benchLength - 0.2)),
                    0.016,
                    0.36 + seededRange(seed, index * 16 + 662, -0.08, 0.12),
                  ]}
                  rotation={[0, seededRange(seed, index * 16 + 663, -1.2, 1.2), 0]}
                  color={shade(PALETTE.oakPale, seededRange(seed, index * 16 + 664, -0.16, 0.12))}
                  finish="timber"
                />
              ))}
            </>
          ) : null}
        </group>
      ) : null}

      {toolWall ? (
        <group
          position={wallFrame(room, toolWall.side).position}
          rotation={[0, wallFrame(room, toolWall.side).rotationY, 0]}
        >
          <group position={[toolWall.center, 1.52, 0.03]}>
            <Pegboard width={pegWidth} seed={`${seed}-peg`} detail={detail} immersive={immersive} />
          </group>
          <group position={[toolWall.center + chestOffset, 0, 0.26]}>
            <ToolChest accent={accent} detail={detail} />
          </group>
          {/* Stock of clamped-up work leaning against the wall at the other end
              of the run, where the chest used to sit on top of it. */}
          {detail === 'high' && Math.abs(chestOffset) > 0.5
            ? Array.from({ length: 3 }, (_, index) => (
                <Box
                  key={`lean-${index}`}
                  /* Kept under the pegboard's bottom edge at 1.06 m. */
                  size={[0.4 + index * 0.06, 0.8 + index * 0.09, 0.05]}
                  position={[
                    toolWall.center - chestOffset + seededRange(seed, index * 16 + 700, -0.1, 0.1),
                    (0.8 + index * 0.09) / 2,
                    0.1 + index * 0.055,
                  ]}
                  rotation={[
                    -0.06 - index * 0.014,
                    seededRange(seed, index * 16 + 701, -0.05, 0.05),
                    0,
                  ]}
                  color={shade(PALETTE.oakPale, seededRange(seed, index * 16 + 702, -0.22, 0.06))}
                  finish="timber"
                />
              ))
            : null}
        </group>
      ) : null}

      {rackWall && detail !== 'low' ? (
        <group
          position={wallFrame(room, rackWall.side).position}
          rotation={[0, wallFrame(room, rackWall.side).rotationY, 0]}
        >
          <group position={[rackWall.center, 0, 0.02]}>
            <LumberRack width={rackWidth} seed={`${seed}-rack`} detail={detail} />
          </group>
          {detail === 'high' ? (
            <Sawdust
              position={[rackWall.center + rackWidth * 0.3, 0, 0.44]}
              seed={`${seed}-rack-dust`}
              radius={0.22}
              detail={detail}
            />
          ) : null}
        </group>
      ) : null}

      {drillWall ? (
        <group
          position={wallFrame(room, drillWall.side).position}
          rotation={[0, wallFrame(room, drillWall.side).rotationY, 0]}
        >
          {/* Stood off the wall by its own base depth, the way a drill has to be
              so the head can swing and the belt cover can come off. */}
          <group position={[drillWall.center, 0, 0.3]}>
            <PillarDrill
              accent={accent}
              seed={`${seed}-drill`}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      ) : null}

      {pegRun && detail === 'high' ? (
        <group
          position={wallFrame(room, pegRun.side).position}
          rotation={[0, wallFrame(room, pegRun.side).rotationY, 0]}
        >
          <group position={[railX, railY, 0]}>
            <ApronPeg seed={`${seed}-apron`} />
          </group>
        </group>
      ) : null}

      <group
        position={[horseCorner.x * (halfWidth - 0.42), 0, horseCorner.z * (halfDepth - 0.48)]}
        rotation={[0, horseFacing, 0]}
      >
        <Sawhorse
          position={[-0.42, 0, 0]}
          rotationY={Math.PI / 2 + seededRange(seed, 31, -0.06, 0.06)}
          immersive={immersive}
        />
        <Sawhorse
          position={[0.42, 0, 0]}
          rotationY={Math.PI / 2 + seededRange(seed, 32, -0.06, 0.06)}
          immersive={immersive}
        />
        {/* Part-built frame resting across the horses. */}
        <group position={[0, 0.725, 0]} rotation={[0, seededRange(seed, 33, -0.05, 0.05), 0]}>
          <Box
            size={[1.1, 0.05, 0.08]}
            position={[0, 0, -0.22]}
            color={PALETTE.oakLight}
            finish="timber"
          />
          <Box
            size={[1.1, 0.05, 0.08]}
            position={[0, 0, 0.22]}
            color={PALETTE.oakLight}
            finish="timber"
          />
          <Box
            size={[0.08, 0.05, 0.44]}
            position={[-0.51, 0, 0]}
            color={shade(PALETTE.oakLight, -0.08)}
            finish="timber"
          />
          <Box
            size={[0.08, 0.05, 0.44]}
            position={[0.51, 0, 0]}
            color={shade(PALETTE.oakLight, -0.08)}
            finish="timber"
          />
          {detail === 'high' ? (
            <>
              <Box
                size={[0.62, 0.04, 0.07]}
                position={[0, 0.045, 0]}
                rotation={[0, 0.72, 0]}
                color={shade(PALETTE.oakPale, -0.04)}
                finish="timber"
              />
              {[-0.51, 0.51].flatMap((x) =>
                [-0.22, 0.22].map((z) => (
                  <Cylinder
                    key={`nail-${x}-${z}`}
                    position={[x, 0.03, z]}
                    radiusTop={0.008}
                    height={0.02}
                    segments={6}
                    color={PALETTE.steel}
                    finish="iron"
                    castShadow={false}
                  />
                )),
              )}
            </>
          ) : null}
        </group>
        {detail === 'high' ? (
          <>
            {Array.from({ length: 3 }, (_, index) => (
              <Box
                key={`pile-${index}`}
                size={[seededRange(seed, index * 16 + 740, 0.34, 0.6), 0.048, 0.11]}
                position={[
                  seededRange(seed, index * 16 + 741, -0.2, 0.2),
                  0.025 + index * 0.048,
                  0.46 + seededRange(seed, index * 16 + 742, -0.06, 0.06),
                ]}
                rotation={[0, seededRange(seed, index * 16 + 743, -0.5, 0.5), 0]}
                color={shade(PALETTE.oakPale, seededRange(seed, index * 16 + 744, -0.18, 0.06))}
                finish="timber"
              />
            ))}
            <Sawdust
              position={[0, 0, 0.2]}
              seed={`${seed}-horse-dust`}
              radius={0.34}
              detail={detail}
            />
            {/* Offcut bin: a boarded box of upright cut-offs. */}
            <group position={[0.06, 0, -0.4]}>
              <Box
                size={[0.36, 0.016, 0.3]}
                position={[0, 0.03, 0]}
                color={shade(PALETTE.oakPale, -0.3)}
                finish="timber"
              />
              {[-1, 1].map((sz) => (
                <Box
                  key={`bin-long-${sz}`}
                  size={[0.36, 0.36, 0.016]}
                  position={[0, 0.2, sz * 0.15]}
                  color={shade(PALETTE.oakPale, -0.22)}
                  finish="timber"
                />
              ))}
              {[-1, 1].map((sx) => (
                <Box
                  key={`bin-end-${sx}`}
                  size={[0.016, 0.36, 0.284]}
                  position={[sx * 0.18, 0.2, 0]}
                  color={shade(PALETTE.oakPale, -0.3)}
                  finish="timber"
                />
              ))}
              {Array.from({ length: 4 }, (_, index) => (
                <Box
                  key={index}
                  size={[0.05, 0.66, 0.05]}
                  position={[
                    seededRange(seed, index * 16 + 780, -0.1, 0.1),
                    0.36,
                    seededRange(seed, index * 16 + 781, -0.08, 0.08),
                  ]}
                  rotation={[
                    seededRange(seed, index * 16 + 782, -0.12, 0.12),
                    0,
                    seededRange(seed, index * 16 + 783, -0.12, 0.12),
                  ]}
                  color={shade(PALETTE.oakPale, seededRange(seed, index * 16 + 784, -0.2, 0.05))}
                  finish="timber"
                />
              ))}
            </group>
          </>
        ) : null}
      </group>
    </group>
  );
}

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
