/**
 * Dining kit — the room that gets laid for supper.
 *
 * The anchor plinth stands in the middle of every room, so the table takes the
 * head of the room against its best wall with chairs tucked in around three
 * sides: the plinth reads as the seat at the head of the table. A pendant hangs
 * over it (geometry only — the scene owns the lighting), and the sideboard
 * carries the decanter.
 *
 * The two walls that are neither of those get the fittings a dining room hangs
 * rather than stands: an overmantel mirror in the bare band over the sideboard,
 * a longcase clock on the last wall, and the bell pull you tug for the next
 * course beside it.
 *
 * Furniture here is joined, not blocked out: the table has an apron and tapered
 * legs, chairs have stiles, a top rail and a shaped splat, the candelabra has
 * drip pans, and every place setting is a rimmed plate, a stemmed glass and
 * real cutlery.
 */

import type { RoomPlacement } from '../types';
import { PALETTE, seededPick, seededRange, shade } from '../materials';
import { Box, Cylinder, Picture, Rug, SoftBox, Sphere } from '../primitives';
import type { KitLight, RoomKit, RoomKitModule, RoomSurfaces } from '../types';
import {
  OPPOSITE,
  CORNER_MARGIN,
  blockedHalf,
  clampX,
  fitOn,
  orderedWalls,
  runsOn,
  type Wall,
} from '../wallPlan';

/* ------------------------------------------------------------------ *
 * Wall solver — see ./wallPlan. Only the wall ranking is kit-specific.
 * ------------------------------------------------------------------ */

/**
 * Where something hung high goes on a wall whose lower half is already
 * furnished: over the piece when the wall is clear at that height, shifted to
 * the near edge of the opening when a window is in the way, and nowhere at all
 * when neither leaves room. A mirror hung across the glazing is worse than no
 * mirror, and the runs the sideboard is fitted to are measured at waist height,
 * where a window above its sill does not block anything.
 */
function hangAbove(wall: Wall, height: number, x: number, half: number): number | null {
  const blocked = blockedHalf(wall, height);
  if (blocked < 0.02) return clampX(wall, x, half);
  const clear = Math.max(Math.abs(x), blocked + half + 0.03);
  return clear > wall.half - CORNER_MARGIN - half ? null : (x < 0 ? -1 : 1) * clear;
}

/* ------------------------------------------------------------------ *
 * Furniture — real dimensions in metres.
 * ------------------------------------------------------------------ */

const TABLE_TOP = 0.745; // finished top surface
const TOP_THICK = 0.04;
const APRON_TOP = TABLE_TOP - TOP_THICK - 0.011;
const APRON_DROP = 0.09;
const SEAT_TOP = 0.44; // top of the seat frame; the cushion sits above it
const BACK_HEIGHT = 0.95;

/** Half-diagonal of a square post of side `s` — lets a 4-sided cylinder taper. */
const POST = 0.7071;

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

function DiningTable({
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

function Chair({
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

function Candelabra({ seed, immersive }: { seed: string; immersive: boolean }) {
  const arms = [-0.15, 0, 0.15];
  return (
    <group>
      {/* Stepped foot. */}
      <Cylinder
        position={[0, 0.008, 0]}
        radiusTop={0.086}
        radiusBottom={0.096}
        height={0.016}
        segments={16}
        color={PALETTE.brassDark}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.025, 0]}
        radiusTop={0.056}
        radiusBottom={0.07}
        height={0.018}
        segments={14}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Knop and stem. */}
      <Cylinder
        position={[0, 0.062, 0]}
        radiusTop={0.03}
        radiusBottom={0.05}
        height={0.056}
        segments={12}
        color={PALETTE.brass}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.19, 0]}
        radiusTop={0.016}
        height={0.204}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.15, 0]}
        radiusTop={0.034}
        radiusBottom={0.03}
        height={0.022}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Arm bar. */}
      <Box
        size={[0.32, 0.016, 0.016]}
        position={[0, 0.284, 0]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {arms.map((x, index) => {
        const candle = seededRange(seed, 120 + index, 0.15, 0.24);
        return (
          <group key={x} position={[x, 0.292, 0]}>
            <Cylinder
              radiusTop={0.012}
              height={0.03}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            {/* Drip pan — the wide dish is what makes it a candlestick. */}
            <Cylinder
              position={[0, 0.021, 0]}
              radiusTop={0.05}
              radiusBottom={0.026}
              height={0.014}
              segments={14}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            <Cylinder
              position={[0, 0.044, 0]}
              radiusTop={0.021}
              radiusBottom={0.024}
              height={0.034}
              segments={10}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Cylinder
              position={[0, 0.061 + candle / 2, 0]}
              radiusTop={0.0145}
              radiusBottom={0.017}
              height={candle}
              segments={10}
              color={PALETTE.trim}
              finish="ceramic"
            />
            {immersive ? (
              <>
                {/* Wax run down one side, then wick and flame. */}
                <Cylinder
                  position={[0.014, 0.075 + candle * 0.3, 0]}
                  radiusTop={0.004}
                  radiusBottom={0.006}
                  height={candle * 0.35}
                  segments={6}
                  color={shade(PALETTE.trim, -0.06)}
                  finish="ceramic"
                  castShadow={false}
                />
                <Cylinder
                  position={[0, 0.069 + candle, 0]}
                  radiusTop={0.0022}
                  radiusBottom={0.004}
                  height={0.016}
                  segments={6}
                  color={PALETTE.ebony}
                  finish="fabric"
                  castShadow={false}
                />
                <Sphere
                  position={[0, 0.089 + candle, 0]}
                  radius={0.016}
                  segments={8}
                  scale={[0.7, 1.6, 0.7]}
                  color={PALETTE.lampCore}
                  emissive={PALETTE.ember}
                  emissiveIntensity={2.2}
                  finish="ceramic"
                  castShadow={false}
                />
              </>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/** A plate with a flared rim and a dropped well — never a bare disc. */
function TablePlate({
  radius,
  color,
  y,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}: {
  radius: number;
  color: string;
  y: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <group position={[position[0], position[1] + y, position[2]]} rotation={rotation}>
      <Cylinder
        radiusTop={radius}
        radiusBottom={radius * 0.82}
        height={0.012}
        position={[0, 0.006, 0]}
        segments={18}
        color={color}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.0105, 0]}
        radiusTop={radius * 0.7}
        height={0.007}
        segments={16}
        color={shade(color, -0.07)}
        finish="ceramic"
        castShadow={false}
      />
    </group>
  );
}

function PlaceSetting({
  seed,
  salt,
  immersive,
}: {
  seed: string;
  salt: number;
  immersive: boolean;
}) {
  return (
    <group rotation={[0, seededRange(seed, salt, -0.1, 0.1), 0]}>
      {/* Charger, then the dinner plate sitting inside its rim. */}
      <TablePlate radius={0.124} color={PALETTE.trim} y={0} />
      <TablePlate radius={0.096} color={PALETTE.linen} y={0.011} />
      {immersive ? (
        <SoftBox
          size={[0.085, 0.016, 0.115]}
          radius={0.006}
          position={[0, 0.028, 0.008]}
          rotation={[0, seededRange(seed, salt + 3, -0.4, 0.4), 0]}
          color={shade(PALETTE.linen, 0.05)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}

      {/* Wine glass: foot, stem, knop and bowl. */}
      <group position={[0.125, 0, -0.105]}>
        <Cylinder
          position={[0, 0.005, 0]}
          radiusTop={0.038}
          radiusBottom={0.04}
          height={0.01}
          segments={14}
          color={PALETTE.glassCool}
          finish="glass"
          opacity={0.44}
          depthWrite={false}
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.045, 0]}
          radiusTop={0.008}
          radiusBottom={0.011}
          height={0.072}
          segments={10}
          color={PALETTE.glassCool}
          finish="glass"
          opacity={0.44}
          depthWrite={false}
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.084, 0]}
          radiusTop={0.017}
          radiusBottom={0.012}
          height={0.014}
          segments={10}
          color={PALETTE.glassCool}
          finish="glass"
          opacity={0.44}
          depthWrite={false}
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.14, 0]}
          radiusTop={0.038}
          radiusBottom={0.022}
          height={0.1}
          segments={14}
          color={PALETTE.glassCool}
          finish="glass"
          castShadow={false}
          opacity={0.4}
          depthWrite={false}
        />
        {immersive ? (
          <Cylinder
            position={[0, 0.115, 0]}
            radiusTop={0.031}
            radiusBottom={0.023}
            height={0.046}
            segments={12}
            color={shade(PALETTE.leather, -0.1)}
            finish="glass"
            opacity={0.7}
            depthWrite={false}
            castShadow={false}
          />
        ) : null}
      </group>

      {/* Knife: blade, bolster, dark handle. Fork: handle, neck, head. */}
      <group position={[0.16, 0, 0]}>
        <Box
          size={[0.016, 0.004, 0.105]}
          position={[0, 0.002, 0.045]}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
        <Box
          size={[0.019, 0.009, 0.016]}
          position={[0, 0.0045, -0.012]}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
        <SoftBox
          size={[0.017, 0.011, 0.076]}
          radius={0.005}
          position={[0, 0.0055, -0.058]}
          color={PALETTE.ebony}
          finish="polishedTimber"
          castShadow={false}
        />
      </group>
      <group position={[-0.16, 0, 0.006]}>
        <SoftBox
          size={[0.017, 0.011, 0.078]}
          radius={0.005}
          position={[0, 0.0055, -0.056]}
          color={PALETTE.ebony}
          finish="polishedTimber"
          castShadow={false}
        />
        <Box
          size={[0.012, 0.004, 0.04]}
          position={[0, 0.002, 0.002]}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
        {immersive ? (
          [-1, 0, 1].map((tine) => (
            <Box
              key={tine}
              size={[0.005, 0.004, 0.045]}
              position={[tine * 0.008, 0.002, 0.043]}
              color={PALETTE.steel}
              finish="iron"
              castShadow={false}
            />
          ))
        ) : (
          <Box
            size={[0.024, 0.004, 0.045]}
            position={[0, 0.002, 0.043]}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
        )}
      </group>
    </group>
  );
}

function Sideboard({
  width,
  seed,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const height = 0.9;
  const depth = 0.46;
  const footH = 0.13;
  const carcassTop = height - 0.063;
  /* Bays stay ~0.7m wide, so a sideboard sized to a longer wall gains a third
     drawer and door rather than growing two enormous ones. */
  const bays = Math.max(2, Math.min(4, Math.round(width / 0.72)));
  const bay = (width - 0.06 * (bays + 1)) / bays;
  const bayX = (index: number) => -width / 2 + 0.06 + bay / 2 + index * (bay + 0.06);
  const drawerH = 0.15;
  const drawerY = carcassTop - 0.015 - drawerH / 2;
  const doorTop = carcassTop - 0.015 - drawerH - 0.016;
  const doorBottom = footH + 0.02;
  const doorH = doorTop - doorBottom;
  const doorY = doorBottom + doorH / 2;
  const face = shade(PALETTE.walnut, 0.1);

  return (
    <group>
      {/* Bracket feet rather than a plinth block. */}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <Cylinder
            key={`foot${sx}${sz}`}
            position={[sx * (width / 2 - 0.05), footH / 2, sz * (depth / 2 - 0.05)]}
            rotation={[0, Math.PI / 4, 0]}
            radiusTop={0.07 * POST}
            radiusBottom={0.046 * POST}
            height={footH}
            segments={4}
            color={PALETTE.walnutDark}
            finish="polishedTimber"
          />
        )),
      )}
      <Box
        size={[width, carcassTop - footH, depth]}
        position={[0, footH + (carcassTop - footH) / 2, 0]}
        color={shade(PALETTE.walnut, -0.14)}
        finish="timber"
      />
      <Box
        size={[width - 0.02, 0.03, depth]}
        position={[0, footH + 0.015, 0]}
        color={PALETTE.walnutDark}
        finish="timber"
        castShadow={false}
      />

      {/* Moulded top, with a low gallery against the wall. */}
      <Box
        size={[width + 0.02, 0.018, depth + 0.02]}
        position={[0, carcassTop + 0.009, 0]}
        color={shade(PALETTE.oak, -0.26)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[width + 0.05, 0.045, depth + 0.05]}
        position={[0, carcassTop + 0.04, 0]}
        color={PALETTE.oak}
        finish="polishedTimber"
      />
      <Box
        size={[width, 0.07, 0.022]}
        position={[0, carcassTop + 0.097, -depth / 2 - 0.014]}
        color={PALETTE.oak}
        finish="polishedTimber"
        castShadow={false}
      />

      {/* Drawers: front proud of the carcass, cock bead, two brass knobs. */}
      {Array.from({ length: bays }, (_, index) => (
        <group key={`drawer${index}`} position={[bayX(index), drawerY, depth / 2]}>
          <SoftBox
            size={[bay, drawerH, 0.022]}
            radius={0.005}
            position={[0, 0, 0.011]}
            color={face}
            finish="polishedTimber"
            castShadow={false}
          />
          <Box
            size={[bay - 0.04, drawerH - 0.032, 0.006]}
            position={[0, 0, 0.024]}
            color={shade(face, 0.06)}
            finish="polishedTimber"
            castShadow={false}
          />
          {[-1, 1].map((knob) => (
            <group key={knob} position={[knob * bay * 0.26, 0, 0.022]}>
              <Cylinder
                rotation={[Math.PI / 2, 0, 0]}
                position={[0, 0, 0.008]}
                radiusTop={0.007}
                height={0.016}
                segments={8}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
              <Sphere
                position={[0, 0, 0.024]}
                radius={0.017}
                segments={10}
                scale={[1, 1, 0.7]}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
            </group>
          ))}
        </group>
      ))}

      {/* Doors: stiles and rails with the panel set back. */}
      {Array.from({ length: bays }, (_, index) => {
        // Doors hang in pairs meeting at the middle, so the knobs face inward.
        const side = index < bays / 2 ? -1 : 1;
        return (
          <group key={`door${index}`} position={[bayX(index), doorY, depth / 2]}>
            <Box
              size={[bay - 0.13, doorH - 0.13, 0.011]}
              position={[0, 0, 0.0055]}
              color={shade(PALETTE.walnut, -0.1)}
              finish="polishedTimber"
              castShadow={false}
            />
            {[-1, 1].map((s) => (
              <Box
                key={`stile${s}`}
                size={[0.065, doorH, 0.021]}
                position={[(s * (bay - 0.065)) / 2, 0, 0.0105]}
                color={face}
                finish="polishedTimber"
                castShadow={false}
              />
            ))}
            {[-1, 1].map((s) => (
              <Box
                key={`rail${s}`}
                size={[bay - 0.13, 0.065, 0.021]}
                position={[0, (s * (doorH - 0.065)) / 2, 0.0105]}
                color={shade(face, 0.04)}
                finish="polishedTimber"
                castShadow={false}
              />
            ))}
            <Sphere
              position={[side * -(bay / 2 - 0.045), 0.03, 0.031]}
              radius={0.019}
              segments={10}
              scale={[1, 1, 0.7]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            {immersive ? (
              <>
                <Cylinder
                  rotation={[Math.PI / 2, 0, 0]}
                  position={[side * -(bay / 2 - 0.045), 0.03, 0.026]}
                  radiusTop={0.014}
                  height={0.018}
                  segments={8}
                  color={PALETTE.brassDark}
                  finish="brass"
                  castShadow={false}
                />
                <Box
                  size={[0.016, 0.026, 0.006]}
                  position={[side * -(bay / 2 - 0.045), -0.03, 0.024]}
                  color={PALETTE.brassDark}
                  finish="brass"
                  castShadow={false}
                />
              </>
            ) : null}
          </group>
        );
      })}

      {/* Decanter: foot, shouldered body, neck and a cut stopper. */}
      <group position={[-width * 0.24, carcassTop + 0.062, 0]}>
        <Cylinder
          position={[0, 0.006, 0]}
          radiusTop={0.09}
          height={0.012}
          segments={14}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.09, 0]}
          radiusTop={0.062}
          radiusBottom={0.074}
          height={0.146}
          segments={14}
          color={PALETTE.glass}
          finish="glass"
          castShadow={false}
          opacity={0.45}
          depthWrite={false}
        />
        <Cylinder
          position={[0, 0.062, 0]}
          radiusTop={0.055}
          radiusBottom={0.068}
          height={0.086}
          segments={14}
          color={PALETTE.leather}
          finish="glass"
          opacity={0.74}
          depthWrite={false}
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.175, 0]}
          radiusTop={0.026}
          radiusBottom={0.055}
          height={0.036}
          segments={12}
          color={PALETTE.glass}
          finish="glass"
          opacity={0.48}
          depthWrite={false}
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.205, 0]}
          radiusTop={0.024}
          height={0.028}
          segments={12}
          color={PALETTE.glass}
          finish="glass"
          opacity={0.48}
          depthWrite={false}
          castShadow={false}
        />
        <Sphere
          position={[0, 0.238, 0]}
          radius={0.034}
          segments={10}
          scale={[1, 0.9, 1]}
          color={PALETTE.glassCool}
          finish="glass"
          opacity={0.6}
          depthWrite={false}
          castShadow={false}
        />
      </group>

      {detail === 'high'
        ? [0, 1].map((index) => (
            <group
              key={index}
              position={[
                width * 0.04 + index * 0.095,
                carcassTop + 0.062,
                index === 0 ? -0.06 : 0.05,
              ]}
            >
              <Cylinder
                position={[0, 0.012, 0]}
                radiusTop={0.03}
                height={0.024}
                segments={12}
                color={shade(PALETTE.glassCool, -0.1)}
                finish="glass"
                opacity={0.55}
                depthWrite={false}
                castShadow={false}
              />
              <Cylinder
                position={[0, 0.058, 0]}
                radiusTop={0.034}
                radiusBottom={0.029}
                height={0.07}
                segments={12}
                color={PALETTE.glassCool}
                finish="glass"
                opacity={0.4}
                depthWrite={false}
                castShadow={false}
              />
              <Cylinder
                position={[0, 0.09, 0]}
                radiusTop={0.0345}
                radiusBottom={0.0335}
                height={0.007}
                segments={12}
                color={shade(PALETTE.glassCool, 0.16)}
                finish="glass"
                opacity={0.5}
                depthWrite={false}
                castShadow={false}
              />
            </group>
          ))
        : null}

      {detail === 'high' ? (
        <group position={[width * 0.3, carcassTop + 0.062, 0]}>
          <Cylinder
            position={[0, 0.008, 0]}
            radiusTop={0.075}
            height={0.016}
            segments={14}
            color={shade(PALETTE.stoneLight, -0.15)}
            finish="ceramic"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.062, 0]}
            radiusTop={0.1}
            radiusBottom={0.075}
            height={0.1}
            segments={14}
            color={seededPick(seed, 5, [PALETTE.stoneLight, PALETTE.plasterCool])}
            finish="ceramic"
          />
          <Cylinder
            position={[0, 0.108, 0]}
            radiusTop={0.103}
            radiusBottom={0.1}
            height={0.012}
            segments={14}
            color={shade(PALETTE.stoneLight, 0.1)}
            finish="ceramic"
            castShadow={false}
          />
          <Sphere
            position={[0, 0.185, 0]}
            radius={0.09}
            segments={10}
            scale={[1, 0.85, 1]}
            color={PALETTE.foliage}
            finish="fabric"
            castShadow={false}
          />
          <Sphere
            position={[0.07, 0.14, 0.05]}
            radius={0.058}
            segments={10}
            color={PALETTE.foliageDeep}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}

function Pendant({
  ceiling,
  drop,
  immersive,
}: {
  ceiling: number;
  drop: number;
  immersive: boolean;
}) {
  const shadeY = ceiling - drop;
  return (
    <group>
      <Cylinder
        position={[0, ceiling - 0.03, 0]}
        radiusTop={0.07}
        radiusBottom={0.05}
        height={0.06}
        segments={12}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, (ceiling + shadeY) / 2, 0]}
        radiusTop={0.008}
        height={ceiling - shadeY}
        segments={6}
        color={PALETTE.iron}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, shadeY + 0.02, 0]}
        radiusTop={0.05}
        radiusBottom={0.045}
        height={0.05}
        segments={12}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, shadeY - 0.12, 0]}
        radiusTop={0.07}
        radiusBottom={0.27}
        height={0.24}
        segments={16}
        color={PALETTE.brass}
        finish="brass"
      />
      {/* Rolled edge on the shade, so the rim has thickness. */}
      <Cylinder
        position={[0, shadeY - 0.246, 0]}
        radiusTop={0.278}
        radiusBottom={0.272}
        height={0.016}
        segments={16}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, shadeY - 0.235, 0]}
        radiusTop={0.262}
        height={0.02}
        segments={16}
        color={PALETTE.lampWarm}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={0.8}
        finish="ceramic"
        castShadow={false}
      />
      {immersive ? (
        <Sphere
          position={[0, shadeY - 0.17, 0]}
          radius={0.05}
          segments={10}
          color={PALETTE.lampCore}
          emissive={PALETTE.lampWarm}
          emissiveIntensity={1.8}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * Overmantel mirror, for the metre of bare plaster every sideboard leaves
 * between its top and the cornice.
 *
 * A mirror seen from half a metre away is four planes, not one bright
 * rectangle: the moulded frame, a gilt slip round the opening, the chamfered
 * bevel of the plate, and the silvered field standing proud inside it. The
 * frame is oak to match the sideboard's top rather than its walnut carcass —
 * the same hand made both.
 */
function Overmantel({
  width,
  height,
  detail,
  immersive,
}: {
  width: number;
  height: number;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const silver = PALETTE.plasterCool;
  return (
    <group>
      <SoftBox
        size={[width, height, 0.055]}
        radius={0.02}
        color={PALETTE.oak}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <SoftBox
          size={[width - 0.05, height - 0.05, 0.068]}
          radius={0.014}
          position={[0, 0, 0.007]}
          color={shade(PALETTE.oak, 0.14)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}
      {/* Gilt slip, the thin bright line that separates frame from glass. */}
      <Box
        size={[width - 0.09, height - 0.09, 0.014]}
        position={[0, 0, 0.032]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Box
          size={[width - 0.115, height - 0.115, 0.01]}
          position={[0, 0, 0.036]}
          color={shade(silver, 0.14)}
          roughness={0.04}
          metalness={0.94}
          castShadow={false}
        />
      ) : null}
      <Box
        size={[width - 0.155, height - 0.155, 0.008]}
        position={[0, 0, 0.041]}
        color={silver}
        roughness={0.03}
        metalness={0.98}
        castShadow={false}
      />
      {/* Cornice board across the top: what makes it an overmantel and not a
          picture frame with glass in it. */}
      {detail === 'high' ? (
        <Box
          size={[width + 0.08, 0.036, 0.12]}
          position={[0, height / 2 + 0.018, 0.032]}
          color={shade(PALETTE.oak, -0.2)}
          finish="polishedTimber"
        />
      ) : null}
      {/* The silvering has gone in one corner, the way old plates always go. */}
      {immersive ? (
        <Box
          size={[width * 0.16, height * 0.13, 0.004]}
          position={[-(width / 2 - width * 0.15), -(height / 2 - height * 0.12), 0.046]}
          color={shade(silver, -0.18)}
          roughness={0.34}
          metalness={0.62}
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * Longcase clock, drawn about its own back so it sits flat on any wall.
 *
 * The proportions are what read from across the room: a wide hood, a narrow
 * waisted trunk and a plinth broader than the trunk — anything else is a
 * cupboard. The dial lands above eye height, so what rewards standing under it
 * is the silvered chapter ring, the hands and the bob behind the bullseye.
 */
function LongcaseClock({
  width,
  height,
  detail,
  immersive,
}: {
  width: number;
  height: number;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const baseH = height * 0.2;
  const hoodH = height * 0.25;
  const trunkH = height - baseH - hoodH;
  const trunkW = width * 0.7;
  /* The hood is the deepest part, the trunk the shallowest; all three are flush
     at the back so the whole case stands against the plaster. */
  const hoodFace = 0.225;
  const trunkFace = 0.175;
  const doorFace = trunkFace + 0.022;
  const hoodBase = baseH + trunkH;
  const dialY = hoodBase + hoodH * 0.55;
  const dialFace = hoodFace + 0.018;
  const timber = PALETTE.walnut;
  const hourLen = width * 0.2;
  const minuteLen = width * 0.3;
  // Ten past ten: the two hands make a V instead of hiding one behind the other.
  const hourYaw = 0.96;
  const minuteYaw = -1.047;
  const bullseyeY = baseH + trunkH * 0.3;

  return (
    <group>
      {/* Plinth, broader than the trunk it carries. */}
      <Box
        size={[width * 0.94, baseH, 0.215]}
        position={[0, baseH / 2, 0.1075]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      {detail === 'high' ? (
        <Box
          size={[width * 0.99, 0.032, 0.238]}
          position={[0, baseH + 0.016, 0.119]}
          color={shade(timber, -0.2)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}

      <Box
        size={[trunkW, trunkH, trunkFace]}
        position={[0, baseH + trunkH / 2, trunkFace / 2]}
        color={timber}
        finish="timber"
      />
      {/* Trunk door, proud of the carcass and a shade lighter, as veneer is. */}
      <SoftBox
        size={[trunkW - 0.06, trunkH - 0.1, 0.028]}
        radius={0.008}
        position={[0, baseH + trunkH / 2 - 0.01, trunkFace + 0.008]}
        color={shade(timber, 0.1)}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <Box
          size={[trunkW + 0.05, 0.03, trunkFace + 0.05]}
          position={[0, hoodBase - 0.015, (trunkFace + 0.05) / 2]}
          color={shade(timber, -0.16)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}

      <Box
        size={[width, hoodH, hoodFace]}
        position={[0, hoodBase + hoodH / 2, hoodFace / 2]}
        color={timber}
        finish="timber"
      />
      <Box
        size={[width + 0.04, 0.045, hoodFace + 0.04]}
        position={[0, hoodBase + hoodH - 0.022, (hoodFace + 0.04) / 2]}
        color={shade(timber, -0.2)}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <>
          {/* Gilt columns flanking the dial, standing proud of the hood face. */}
          {[-1, 1].map((side) => (
            <Cylinder
              key={side}
              position={[side * (width / 2 - 0.026), hoodBase + hoodH * 0.45, hoodFace + 0.012]}
              radiusTop={0.017}
              height={hoodH * 0.84}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          ))}
          <Box
            size={[width * 0.3, 0.055, hoodFace * 0.8]}
            position={[0, hoodBase + hoodH + 0.027, hoodFace * 0.4]}
            color={timber}
            finish="polishedTimber"
          />
          <Sphere
            position={[0, hoodBase + hoodH + 0.094, hoodFace * 0.4]}
            radius={0.038}
            segments={10}
            scale={[1, 1.25, 1]}
            color={PALETTE.brass}
            finish="brass"
          />
        </>
      ) : null}

      {/* Brass dial plate, silvered chapter ring, matted centre. */}
      <Box
        size={[width * 0.66, width * 0.66, 0.018]}
        position={[0, dialY, hoodFace + 0.009]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, dialY, dialFace + 0.004]}
        radiusTop={width * 0.29}
        height={0.01}
        segments={16}
        color={shade(PALETTE.linen, -0.02)}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Cylinder
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, dialY, dialFace + 0.011]}
          radiusTop={width * 0.21}
          height={0.008}
          segments={14}
          color={shade(PALETTE.linen, -0.1)}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
      {/* Hands are offset half their own length, so they run from the arbor. */}
      <Box
        size={[0.013, hourLen, 0.006]}
        position={[
          -Math.sin(hourYaw) * (hourLen / 2),
          dialY + Math.cos(hourYaw) * (hourLen / 2),
          dialFace + 0.019,
        ]}
        rotation={[0, 0, hourYaw]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      <Box
        size={[0.01, minuteLen, 0.005]}
        position={[
          -Math.sin(minuteYaw) * (minuteLen / 2),
          dialY + Math.cos(minuteYaw) * (minuteLen / 2),
          dialFace + 0.024,
        ]}
        rotation={[0, 0, minuteYaw]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />

      {immersive ? (
        <>
          {/* Bob and rod behind the bullseye — the reason the door is glazed. */}
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, bullseyeY - 0.03, doorFace + 0.005]}
            radiusTop={0.055}
            height={0.008}
            segments={14}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          <Box
            size={[0.008, 0.09, 0.005]}
            position={[0, bullseyeY + 0.05, doorFace + 0.005]}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, bullseyeY, doorFace + 0.013]}
            radiusTop={Math.min(0.1, trunkW * 0.34)}
            height={0.008}
            segments={14}
            color={PALETTE.glassCool}
            finish="glass"
            opacity={0.38}
            depthWrite={false}
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * Bell pull: the woven tape you tug for the next course, hung within reach of
 * the head of the table and finishing just above the dado rail.
 *
 * The brass acorn is the whole tell — a strip of cloth on a wall reads as
 * nothing without the weight on the end of it.
 */
function BellPull({
  tape,
  seed,
  detail,
  immersive,
}: {
  tape: string;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const top = 2.02;
  const handle = 1.36;
  const length = top - handle;
  return (
    <group>
      {detail === 'high' ? (
        <Cylinder
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, top, 0.008]}
          radiusTop={0.05}
          height={0.014}
          segments={12}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      {/* The tape swings from the rosette, not from the floor, so the tilt is
          taken at the top of it and the rosette stays flat on the plaster. */}
      <group position={[0, top, 0]} rotation={[0, 0, seededRange(seed, 150, -0.045, 0.045)]}>
        <Box
          size={[0.075, length, 0.012]}
          position={[0, -length / 2, 0.006]}
          color={tape}
          finish="fabric"
          castShadow={false}
        />
        {detail === 'high' ? (
          /* The tape doubles back over the rosette bar and is stitched down. */
          <Box
            size={[0.086, 0.09, 0.014]}
            position={[0, -0.03, 0.016]}
            color={shade(tape, -0.14)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
        {immersive ? (
          <Box
            size={[0.022, length - 0.06, 0.004]}
            position={[0, -length / 2, 0.014]}
            color={shade(tape, 0.22)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
        {detail === 'high' ? (
          <Cylinder
            position={[0, -length - 0.014, 0.008]}
            radiusTop={0.02}
            radiusBottom={0.026}
            height={0.05}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        ) : null}
        <Sphere
          position={[0, -length - 0.07, 0.008]}
          radius={0.036}
          segments={10}
          scale={[1, 1.35, 1]}
          color={PALETTE.brass}
          finish="brass"
        />
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */

const surfaces: RoomSurfaces = {
  floor: 'plank',
  wall: PALETTE.render,
  wainscot: PALETTE.walnut,
  ceiling: PALETTE.trim,
  grain: 'z',
};

/**
 * Where the table stands on its wall, and how deep it is.
 *
 * Factored out because two callers need it and they need it in different
 * spaces: the Kit draws the table inside a group rotated onto `main`, so these
 * numbers are wall-local there, while `lights` has to declare the pendant's
 * emitter in room-local space. One function computing it once is what stops the
 * light from drifting off the table the next time the table is resized.
 */
function tablePlan(room: RoomPlacement): {
  wall: Wall;
  x: number;
  width: number;
  depth: number;
  z: number;
} {
  const wall = orderedWalls(room)[0];
  const fitted = fitOn(wall, 0.8, -1, Math.min(2.24, wall.half * 1.12));
  const depth = Math.max(0.72, Math.min(1.08, wall.back - 0.72));
  return { wall, x: fitted.x, width: fitted.width, depth, z: -wall.back + 0.09 + depth / 2 };
}

/** The same point, turned out of its wall's frame into the room's. */
function tableCentre(room: RoomPlacement): { x: number; z: number } {
  const plan = tablePlan(room);
  const cos = Math.cos(plan.wall.yaw);
  const sin = Math.sin(plan.wall.yaw);
  return { x: plan.x * cos + plan.z * sin, z: -plan.x * sin + plan.z * cos };
}

/** Height the pendant's bulb hangs at — the shade line, less the lamp's drop. */
const PENDANT_BULB = 1.72 - 0.17;

const Kit: RoomKit = ({ room, locus, detail, immersive }) => {
  const seed = room.locusId;
  const accent = locus.color;
  const high = detail === 'high';
  const ordered = orderedWalls(room);
  const main = ordered[0];
  // The sideboard takes the far wall so it never fouls the chairs at the ends.
  const boardWall = ordered.find((wall) => wall.side === OPPOSITE[main.side]) ?? ordered[1];
  // No `other` in a room with a cut-away side — see `orderedWalls`.
  const [spare, other = null] = ordered.filter((wall) => wall !== main && wall !== boardWall);
  if (!spare) return null;

  // The table is sized to the wall it heads, not to a fixed 1.74m: on a 3.7m
  // wall that left more than a metre of bare floor at each end of it.
  const { depth: tableDepth, z: tableZ, ...table } = tablePlan(room);
  const front = tableZ + tableDepth / 2;
  const boardRuns = runsOn(boardWall, 0.95, Math.min(1.86, boardWall.half * 1.0));
  const board = boardRuns[0] ?? fitOn(boardWall, 0.95, -1, 1.2);
  const art = fitOn(spare, 1.8, 1, Math.min(0.86, spare.half * 0.44));
  // On an unpierced wall both fits land on centre, so hand-separate them along
  // the wall's own length rather than at a fixed 0.62m.
  const artX = Math.abs(art.x) < 0.02 ? -spare.half * 0.4 : art.x;
  const rackX = Math.abs(art.x) < 0.02 ? spare.half * 0.42 : -art.x;
  // A top this deep seats two a side; the anchor plinth keeps the head.
  const endOffsets = tableDepth > 0.94 ? [-0.28, 0.28] : [0];
  const seats: { x: number; z: number; yaw: number }[] = [
    { x: table.x - table.width * 0.26, z: front - 0.05, yaw: Math.PI },
    { x: table.x + table.width * 0.26, z: front - 0.05, yaw: Math.PI },
    ...endOffsets.flatMap((dz) => [
      { x: table.x - table.width / 2 - 0.03, z: tableZ + dz, yaw: Math.PI / 2 },
      { x: table.x + table.width / 2 + 0.03, z: tableZ + dz, yaw: -Math.PI / 2 },
    ]),
  ];
  const settings: [number, number][] = [
    [-table.width * 0.26, tableDepth / 2 - 0.18],
    [table.width * 0.26, tableDepth / 2 - 0.18],
    ...endOffsets.flatMap((dz): [number, number][] => [
      [-table.width / 2 + 0.18, dz],
      [table.width / 2 - 0.18, dz],
    ]),
  ];
  // The spare chairs that always stand against a dining room's other wall, and
  // the reason its ends no longer read as bare skirting: either side of the
  // sideboard on a clear wall, or filling the run beyond the doorway.
  const spareChairs: number[] =
    boardRuns.length > 1
      ? (boardRuns[1]!.width > 1.0 ? [-0.27, 0.27] : [0]).map((offset) => boardRuns[1]!.x + offset)
      : board.width / 2 + 0.46 < boardWall.half - 0.26
        ? [-1, 1].map((side) => side * (board.width / 2 + 0.46))
        : [];
  // The last wall used to be the one at the walker's back and carried nothing.
  // The case stops well clear of the ceiling because a dining room gets sloped
  // and vaulted ones too, and both come down to meet the wall head.
  const caseHeight = Math.min(1.98, room.size.height - 0.44);
  const clockRuns = other ? runsOn(other, caseHeight, 0.52) : [];
  const clockRun = clockRuns[0] ?? null;
  // A doored wall hands back two runs and the clock and the bell pull take one
  // each; a clear wall hands back one, so they are separated along it by hand.
  const clockX =
    clockRuns.length > 1 ? clockRuns[0]!.x : other ? clampX(other, -other.half * 0.44, 0.3) : 0;
  const pullX =
    clockRuns.length > 1 ? clockRuns[1]!.x : other ? clampX(other, other.half * 0.46, 0.12) : 0;
  // The mirror clears the decanter on the sideboard below it, which puts its
  // plate at eye height for anyone standing at the sideboard.
  const mirrorWidth = Math.min(1.14, Math.max(0.66, board.width * 0.72));
  const mirrorX = hangAbove(boardWall, 1.92, board.x, mirrorWidth / 2);
  // A rug from the wall the table heads to just short of the plinth.
  const rugBack = -main.back + 0.04;
  const rugFront = Math.min(front + 0.46, -0.58);
  const rugWidth = Math.min(table.width + 1.0, main.half * 2 - 0.34);

  return (
    <group>
      <group rotation={[0, main.yaw, 0]}>
        <Rug
          width={rugWidth}
          depth={rugFront - rugBack}
          color={shade(accent, -0.34)}
          field={shade(PALETTE.walnutDark, 0.14)}
          position={[table.x, 0.016, (rugFront + rugBack) / 2]}
        />
        <group position={[table.x, 0, tableZ]}>
          <DiningTable width={table.width} depth={tableDepth} seed={seed} detail={detail} />
          {/* Runner: two cloth layers, kept clear of the place settings. */}
          <Box
            size={[table.width * 0.56, 0.008, tableDepth * 0.32]}
            position={[0, TABLE_TOP + 0.004, 0]}
            color={shade(accent, -0.4)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[table.width * 0.48, 0.012, tableDepth * 0.24]}
            position={[0, TABLE_TOP + 0.011, 0]}
            color={accent}
            finish="fabric"
            castShadow={false}
          />
          <group position={[0, TABLE_TOP + 0.017, 0]}>
            <Candelabra seed={seed} immersive={immersive} />
          </group>
          {high
            ? settings.map(([x, z], index) => (
                <group key={`setting${index}`} position={[x, TABLE_TOP + 0.002, z]}>
                  <PlaceSetting seed={seed} salt={index * 7} immersive={immersive} />
                </group>
              ))
            : null}
        </group>
        {seats.map((seat, index) => (
          <group key={`chair${index}`} position={[seat.x, 0, seat.z]} rotation={[0, seat.yaw, 0]}>
            <Chair accent={PALETTE.leather} detail={detail} immersive={immersive} />
          </group>
        ))}
        <group position={[table.x, 0, tableZ]}>
          <Pendant
            ceiling={room.size.height}
            drop={room.size.height - 1.72}
            immersive={immersive}
          />
        </group>
      </group>

      <group rotation={[0, boardWall.yaw, 0]}>
        <group position={[board.x, 0, -boardWall.back + 0.25]}>
          <Sideboard width={board.width} seed={seed} detail={detail} immersive={immersive} />
        </group>
        {mirrorX === null ? null : (
          <group position={[mirrorX, 1.52, -boardWall.back + 0.04]}>
            <Overmantel width={mirrorWidth} height={0.74} detail={detail} immersive={immersive} />
          </group>
        )}
        {spareChairs.map((x, index) => (
          <group
            key={`spare${index}`}
            position={[clampX(boardWall, x, 0.26), 0, -boardWall.back + 0.28]}
            rotation={[0, seededRange(seed, 140 + index, -0.06, 0.06), 0]}
          >
            <Chair accent={PALETTE.leather} detail={detail} immersive={immersive} />
          </group>
        ))}
      </group>

      <group rotation={[0, spare.yaw, 0]}>
        <Picture
          width={0.62}
          height={0.48}
          position={[artX, 1.62, -spare.back + 0.04]}
          frame={PALETTE.oak}
          mat={PALETTE.linen}
        >
          <Box
            size={[0.4, 0.26, 0.01]}
            color={shade(PALETTE.foliageDeep, 0.12)}
            finish="paintedTrim"
            castShadow={false}
          />
          <Sphere
            position={[0.08, 0.05, 0.012]}
            radius={0.05}
            segments={8}
            color={shade(accent, 0.1)}
            finish="paintedTrim"
            castShadow={false}
          />
        </Picture>
        {high ? (
          <group position={[rackX, 1.34, -spare.back + 0.12]}>
            {/* Plate rack: a grooved rail with plates standing on edge. */}
            <Box
              size={[0.82, 0.028, 0.11]}
              position={[0, -0.132, 0.01]}
              color={PALETTE.oak}
              finish="timber"
              castShadow={false}
            />
            <Box
              size={[0.82, 0.016, 0.018]}
              position={[0, -0.11, 0.046]}
              color={shade(PALETTE.oak, -0.2)}
              finish="timber"
              castShadow={false}
            />
            {[0, 1, 2].map((index) => {
              const radius = seededRange(seed, 90 + index, 0.1, 0.115);
              return (
                <TablePlate
                  key={index}
                  radius={radius}
                  color={shade(PALETTE.trim, seededRange(seed, 96 + index, -0.08, 0.04))}
                  y={0}
                  position={[
                    (index - 1) * 0.25 + seededRange(seed, 102 + index, -0.012, 0.012),
                    -0.118 + radius,
                    0,
                  ]}
                  rotation={[Math.PI / 2 - 0.14, 0, seededRange(seed, 108 + index, -0.06, 0.06)]}
                />
              );
            })}
          </group>
        ) : null}
      </group>

      {clockRun === null || other === null ? null : (
        <group rotation={[0, other.yaw, 0]}>
          {/* The dado rail stands a hand's breadth proud of the plaster, so a
              case tall enough to cross it stands in front of it, not against
              the wall — which is where a real one ends up too. */}
          <group position={[clockX, 0, -other.back + 0.115]}>
            <LongcaseClock
              width={Math.min(0.52, clockRun.width)}
              height={caseHeight}
              detail={detail}
              immersive={immersive}
            />
          </group>
          <group position={[pullX, 0, -other.back + 0.03]}>
            <BellPull
              tape={shade(accent, -0.3)}
              seed={seed}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      )}
    </group>
  );
};

/**
 * The pendant over the table.
 *
 * This room stands three lit candles on the table and hangs a shaded pendant
 * over them, and until now not one of them emitted a photon: the dining kit had
 * no `<pointLight>` at all, so the brightest-looking room in the house was lit
 * entirely by the shell. The pendant is the emitter that matters — it is
 * directly over the one surface the room exists to show. See `KitLight`.
 */
const lights = (room: RoomPlacement): KitLight[] => {
  const centre = tableCentre(room);
  return [
    {
      position: [centre.x, PENDANT_BULB, centre.z],
      color: PALETTE.lampWarm,
      intensity: 1.35,
      distance: 3.6,
    },
  ];
};

const kit: RoomKitModule = { surfaces, Kit, lights };

export default kit;
