import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox } from '../../primitives';

/* ------------------------------------------------------------------ *
 * Furniture — real dimensions in metres.
 * ------------------------------------------------------------------ */

export const TABLE_TOP = 0.745;

// finished top surface
const TOP_THICK = 0.04;

const APRON_TOP = TABLE_TOP - TOP_THICK - 0.011;

const APRON_DROP = 0.09;

const SEAT_TOP = 0.44;

// top of the seat frame; the cushion sits above it
const BACK_HEIGHT = 0.95;

/** Half-diagonal of a square post of side `s` — lets a 4-sided cylinder taper. */
export const POST = 0.7071;

function TaperedLeg({
  x,
  z,
  height,
  top,
  foot,
  color,
}: {
  x: number;
  z: number;
  height: number;
  top: number;
  foot: number;
  color: string;
}) {
  return (
    <Cylinder
      position={[x, height / 2, z]}
      rotation={[0, Math.PI / 4, 0]}
      radiusTop={top * POST}
      radiusBottom={foot * POST}
      height={height}
      segments={4}
      color={color}
      finish="polishedTimber"
    />
  );
}

export function DiningTable({
  width,
  depth,
  seed,
  detail,
}: {
  width: number;
  depth: number;
  seed: string;
  detail: 'low' | 'high';
}) {
  /* Boards are ~0.2m wide whatever the table: a deeper top is more planks. */
  const planks = Math.max(4, Math.round((depth - 0.02) / 0.2));
  const boardEnd = 0.08; // breadboard end across the plank ends
  const plankSpan = width - boardEnd * 2;
  const plankDepth = (depth - 0.02) / planks;
  const inset = 0.13;
  const legs: [number, number][] = [
    [-width / 2 + inset, -depth / 2 + inset],
    [width / 2 - inset, -depth / 2 + inset],
    [-width / 2 + inset, depth / 2 - inset],
    [width / 2 - inset, depth / 2 - inset],
  ];
  return (
    <group>
      {legs.map(([x, z]) => (
        <TaperedLeg
          key={`${x}:${z}`}
          x={x}
          z={z}
          height={APRON_TOP + 0.011}
          top={0.078}
          foot={0.05}
          color={PALETTE.oak}
        />
      ))}

      {/* Apron: four rails set in from the edge, not a slab under the top. */}
      {[-1, 1].map((side) => (
        <Box
          key={`apron${side}`}
          size={[width - inset * 2, APRON_DROP, 0.024]}
          position={[0, APRON_TOP - APRON_DROP / 2, side * (depth / 2 - inset)]}
          color={PALETTE.oak}
          finish="timber"
          castShadow={false}
        />
      ))}
      {[-1, 1].map((side) => (
        <Box
          key={`end${side}`}
          size={[0.024, APRON_DROP, depth - inset * 2]}
          position={[side * (width / 2 - inset), APRON_TOP - APRON_DROP / 2, 0]}
          color={shade(PALETTE.oak, -0.06)}
          finish="timber"
          castShadow={false}
        />
      ))}

      {detail === 'high' ? (
        <>
          {[-1, 1].map((side) => (
            <Box
              key={`stretch${side}`}
              size={[0.042, 0.042, depth - inset * 2 - 0.06]}
              position={[side * (width / 2 - inset), 0.2, 0]}
              color={PALETTE.oak}
              finish="timber"
              castShadow={false}
            />
          ))}
          <Box
            size={[width - inset * 2 - 0.06, 0.05, 0.042]}
            position={[0, 0.2, 0]}
            color={shade(PALETTE.oak, -0.08)}
            finish="timber"
            castShadow={false}
          />
        </>
      ) : null}

      {/* Moulded edge lip, then the core, then the plank face. */}
      <Box
        size={[width + 0.02, 0.012, depth + 0.02]}
        position={[0, TABLE_TOP - TOP_THICK + 0.006, 0]}
        color={shade(PALETTE.oak, -0.24)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[width, 0.026, depth]}
        position={[0, TABLE_TOP - 0.027, 0]}
        color={shade(PALETTE.oak, -0.14)}
        finish="timber"
      />
      {Array.from({ length: planks }, (_, index) => (
        <Box
          key={index}
          size={[plankSpan, 0.016, plankDepth * 0.96]}
          position={[0, TABLE_TOP - 0.008, -depth / 2 + 0.01 + plankDepth * (index + 0.5)]}
          color={shade(PALETTE.oakLight, seededRange(seed, index, -0.12, 0.1))}
          finish="polishedTimber"
          castShadow={false}
        />
      ))}
      {[-1, 1].map((side) => (
        <Box
          key={`board${side}`}
          size={[boardEnd, 0.016, depth]}
          position={[side * (width / 2 - boardEnd / 2), TABLE_TOP - 0.008, 0]}
          color={shade(PALETTE.oakLight, -0.06)}
          finish="polishedTimber"
          castShadow={false}
        />
      ))}
    </group>
  );
}

export function Chair({
  accent,
  detail,
  immersive,
}: {
  accent: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const seatW = 0.44;
  const seatD = 0.42;
  const stileZ = -seatD / 2 + 0.028;
  return (
    <group>
      {/* Tapered front legs. */}
      {[-1, 1].map((side) => (
        <TaperedLeg
          key={`front${side}`}
          x={side * (seatW / 2 - 0.03)}
          z={seatD / 2 - 0.03}
          height={SEAT_TOP}
          top={0.042}
          foot={0.028}
          color={PALETTE.walnut}
        />
      ))}

      {/* Back assembly: raked stiles carrying a top rail, a splat and a shoe. */}
      <group position={[0, 0, stileZ]} rotation={[-0.045, 0, 0]}>
        {[-1, 1].map((side) => (
          <Box
            key={`stile${side}`}
            size={[0.042, BACK_HEIGHT, 0.045]}
            position={[side * (seatW / 2 - 0.028), BACK_HEIGHT / 2, 0]}
            color={PALETTE.walnut}
            finish="polishedTimber"
          />
        ))}
        <SoftBox
          size={[seatW - 0.05, 0.085, 0.032]}
          radius={0.012}
          position={[0, BACK_HEIGHT - 0.05, 0.002]}
          color={PALETTE.walnut}
          finish="polishedTimber"
        />
        {/* Crest bead, proud on the outside face of the top rail. */}
        <Box
          size={[seatW - 0.12, 0.022, 0.024]}
          position={[0, BACK_HEIGHT - 0.02, -0.026]}
          color={shade(PALETTE.walnut, 0.12)}
          finish="polishedTimber"
          castShadow={false}
        />
        {/* Shoe sitting on the back seat rail. */}
        <Box
          size={[seatW - 0.06, 0.05, 0.028]}
          position={[0, SEAT_TOP + 0.06, 0.002]}
          color={PALETTE.walnut}
          finish="polishedTimber"
          castShadow={false}
        />
        {/* Waisted splat, wide at the shoe and narrow under the rail. */}
        <Box
          size={[0.16, 0.17, 0.021]}
          position={[0, SEAT_TOP + 0.165, 0.002]}
          color={shade(PALETTE.walnut, 0.07)}
          finish="polishedTimber"
          castShadow={false}
        />
        <Box
          size={[0.105, 0.19, 0.021]}
          position={[0, SEAT_TOP + 0.34, 0.002]}
          color={shade(PALETTE.walnut, 0.07)}
          finish="polishedTimber"
          castShadow={false}
        />
        {immersive
          ? [-1, 1].map((side) => (
              <Cylinder
                key={`spindle${side}`}
                position={[side * 0.12, SEAT_TOP + 0.26, 0.002]}
                radiusTop={0.013}
                radiusBottom={0.011}
                height={0.36}
                segments={8}
                color={PALETTE.walnut}
                finish="polishedTimber"
                castShadow={false}
              />
            ))
          : null}
      </group>

      {/* Seat frame with a rounded front edge, then a drop-in cushion. */}
      <SoftBox
        size={[seatW, 0.045, seatD]}
        radius={0.012}
        position={[0, SEAT_TOP - 0.0225, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <SoftBox
        size={[seatW - 0.055, 0.055, seatD - 0.055]}
        radius={0.022}
        position={[0, SEAT_TOP + 0.024, 0]}
        color={accent}
        finish="fabric"
      />
      {immersive ? (
        <Box
          size={[seatW - 0.09, 0.006, seatD - 0.09]}
          position={[0, SEAT_TOP + 0.05, 0]}
          color={shade(accent, -0.16)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}

      {detail === 'high' ? (
        <>
          {[-1, 1].map((side) => (
            <Box
              key={`side${side}`}
              size={[0.026, 0.026, seatD - 0.1]}
              position={[side * (seatW / 2 - 0.03), 0.19, 0]}
              color={PALETTE.walnut}
              finish="timber"
              castShadow={false}
            />
          ))}
          <Box
            size={[seatW - 0.09, 0.026, 0.026]}
            position={[0, 0.19, 0]}
            color={PALETTE.walnut}
            finish="timber"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}
