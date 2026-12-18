import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '../../primitives';
import type { RoomDetail } from '../../types';

export const IRON = PALETTE.iron;

/** Distance from the room centre to the finished face of a wall. */

const BENCH_TOP = shade(PALETTE.oak, -0.06);

/** Real bench height, and a top thick enough to look like laminated beech. */
export const BENCH_H = 0.9;

const BENCH_T = 0.075;

export const BENCH_D = 0.62;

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
export function Workbench({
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
export function BenchShelf({
  width,
  seed,
  detail,
}: {
  width: number;
  seed: string;
  detail: RoomDetail;
}) {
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
