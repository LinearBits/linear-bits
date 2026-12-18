import type { ReactElement } from 'react';
import { PALETTE, seededPick, seededRange, shade } from '../../materials';
import { Box, Cylinder, Sphere } from '../../primitives';
import { PAGE, CLOTH_TONES, ShelfBook } from './bookcases';

/* ------------------------------------------------------------------ *
 * The walls between the cases
 * ------------------------------------------------------------------ */

/** Shallow enough that nobody walking the wall catches a shoulder on it. */
export const HANG_DEPTH = 0.24;

/* Both of these hang clear above the tallest thing standing in front of them:
   the wing of a chair, which tops out at 1.21. Below that height a side wall
   belongs to the furniture, and anything fixed to it gets walked into. */
export const SHELF_HEIGHT = 1.46;

export const DIAL_HEIGHT = 1.62;

export const CHART_HEIGHT = 1.52;

/**
 * The shelf that goes up when the cases are full: a moulded board carried on
 * two diagonal struts, screwed straight to the plaster with no carcass and no
 * back, so the wall shows through behind the books. It is never filled — a
 * short run at one end, the last volume fallen into the gap because it has
 * nothing to lean on, and bare board after that.
 */
export function HangingShelf({
  width,
  seed,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}): ReactElement {
  const board = 0.032;
  /* The strut runs from under the back of the board down to the wall, so the
     shelf is carried on the diagonal rather than glued to the plaster. */
  const topZ = HANG_DEPTH / 2 - 0.05;
  const footZ = -HANG_DEPTH / 2 + 0.01;
  const drop = 0.2;
  const strut = Math.hypot(drop, topZ - footZ);
  const tilt = Math.atan2(topZ - footZ, drop);
  const spine = HANG_DEPTH / 2 - 0.022;

  const count = detail === 'high' ? 4 : 2;
  const nodes: ReactElement[] = [];
  let cursor = -width / 2 + seededRange(seed, 2, 0.05, 0.16);
  for (let index = 0; index < count; index += 1) {
    const salt = 40 + index * 7;
    const bw = seededRange(seed, salt, 0.034, 0.072);
    if (cursor + bw > width / 2 - 0.16) break;
    const bd = seededRange(seed, salt + 2, 0.15, 0.2);
    const lean = index === count - 1 ? -seededRange(seed, salt + 3, 0.09, 0.2) : 0;
    nodes.push(
      // Leaning or not, the volume turns on the bottom corner it rests on.
      <group key={index} position={[cursor + bw, 0, spine - bd / 2]} rotation={[0, 0, lean]}>
        <group position={[-bw / 2, 0, 0]}>
          <ShelfBook
            width={bw}
            height={seededRange(seed, salt + 1, 0.19, 0.29)}
            depth={bd}
            tone={seededPick(seed, salt + 4, CLOTH_TONES)}
            page={seededPick(seed, salt + 6, PAGE)}
            immersive={immersive}
            seed={seed}
            salt={salt + 7}
          />
        </group>
      </group>,
    );
    cursor += bw + seededRange(seed, salt + 8, 0.001, 0.006);
  }

  return (
    <group>
      <Box
        size={[width, board, HANG_DEPTH]}
        position={[0, -board / 2, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <Box
          size={[width, 0.018, 0.024]}
          position={[0, -board - 0.006, HANG_DEPTH / 2 - 0.012]}
          color={shade(PALETTE.walnut, -0.16)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[0.026, strut, 0.03]}
          position={[
            side * Math.max(0.09, width / 2 - 0.14),
            -board - drop / 2,
            (topZ + footZ) / 2,
          ]}
          rotation={[tilt, 0, 0]}
          color={PALETTE.walnutDark}
          finish="timber"
        />
      ))}
      {nodes}
      {immersive ? (
        /* Taken off and put down on the nearest flat thing, folded, still where
           whoever was reading left them. */
        <group
          position={[Math.min(width / 2 - 0.08, cursor + 0.13), 0.002, spine - 0.08]}
          rotation={[0, seededRange(seed, 91, -0.7, 0.7), 0]}
        >
          <Cylinder
            position={[-0.021, 0, 0]}
            radiusTop={0.019}
            height={0.004}
            segments={10}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            position={[0.021, 0, 0]}
            radiusTop={0.019}
            height={0.004}
            segments={10}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Box
            size={[0.026, 0.004, 0.005]}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}

/**
 * Wheel barometer, origin at the centre of its dial. A mahogany trunk, a brass
 * bezel showing as a ring around a silvered plate, and a hand parked where the
 * pressure stood the last time anyone in this room thought to look at it.
 */
export function Barometer({ seed, immersive }: { seed: string; immersive: boolean }): ReactElement {
  const bezel = 0.132;
  return (
    <group>
      <Box
        size={[0.1, 0.28, 0.04]}
        position={[0, -0.21, -0.004]}
        color={PALETTE.walnutDark}
        finish="polishedTimber"
      />
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={bezel}
        height={0.04}
        segments={20}
        color={PALETTE.brassDark}
        finish="brass"
      />
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.018]}
        radiusTop={bezel - 0.022}
        height={0.012}
        segments={20}
        color={shade(PALETTE.trim, -0.06)}
        finish="ceramic"
        castShadow={false}
      />
      <group rotation={[0, 0, seededRange(seed, 44, -1.15, 1.15)]}>
        <Box
          size={[0.007, bezel - 0.034, 0.005]}
          position={[0, (bezel - 0.034) / 2, 0.028]}
          color={PALETTE.ebony}
          finish="iron"
          castShadow={false}
        />
      </group>
      {immersive ? (
        <>
          <Sphere
            position={[0, bezel + 0.028, 0]}
            radius={0.019}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            position={[0, -0.36, 0.012]}
            radiusTop={0.016}
            radiusBottom={0.021}
            height={0.026}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}
