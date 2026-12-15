/**
 * Store room kit.
 *
 * A cold, boarded store: deep open shelving in every free wall pocket, loaded
 * with slatted crates, taped cartons, labelled tins, slumped sacks and ledgers;
 * a pallet of crates and a dust-sheeted chest in the corners; a step stool, a
 * coiled rope, a broom, a hooped barrel and a single bare bulb on a cord. On
 * the short pockets the bays were too long for — beside a doorway, beside a
 * window — a chalked stock board, a peg rail carrying the keeper's apron, and a
 * brass counter scale swinging off an iron bracket.
 *
 * Every prop is composite: a crate is corner posts plus gapped slats you can
 * see through, a tin has a rolled rim and a lid, a ledger has cover boards and
 * a cream page block. Everything is deterministic — the seed is the room id, so
 * a store room looks identical on every render.
 */

import { PALETTE, seededPick, seededRange, seededUnit, shade } from '../materials';
import { Box, Cylinder, SoftBox, Sphere, Surface, type Vec3 } from '../primitives';
import { unitTorus } from '../primitives';
import type { RoomDetail, RoomKitModule, RoomKitProps, RoomSurfaces } from '../types';
import { wallDistance, wallFrame, wallRuns, type Run } from '../wallPlan';

/** Depth of the wall shelving; floor props stand clear of it. */
const SHELF_DEPTH = 0.38;

/**
 * Head height of a shelving bay. Anything hung on a wall has to find a pocket
 * the bays did not take, and anything standing above them starts here.
 */
const SHELF_HEAD = 1.86;

/**
 * Half-width of the square kept clear in the middle of the room for the anchor
 * plinth. Floor stock is slid along its wall until it is outside this, which is
 * what lets a deeper room carry more of it instead of piling it in the centre.
 */
const ANCHOR_HALF = 0.7;

const TIMBER_TONES = [
  PALETTE.oakPale,
  PALETTE.oakLight,
  PALETTE.oak,
  shade(PALETTE.oak, -0.12),
] as const;
const CARTON_TONES = [PALETTE.render, shade(PALETTE.render, -0.1), PALETTE.oakPale] as const;
/** Cream of a cut page block — the cue that turns a coloured box into a book. */
const PAGE = shade(PALETTE.linen, 0.08);
const CLOTH_TONES = [
  PALETTE.leather,
  PALETTE.wool,
  PALETTE.walnut,
  shade(PALETTE.wool, -0.2),
  shade(PALETTE.leather, -0.24),
  PALETTE.walnutDark,
] as const;

/**
 * Slatted timber crate: four corner posts, horizontal slats with real gaps
 * between them, and a boarded floor. Deliberately see-through — that openness
 * is what separates a crate from a box.
 */
function Crate({
  position,
  rotationY = 0,
  size,
  tone,
  stencil,
  lid = false,
  detail,
}: {
  position: Vec3;
  rotationY?: number;
  size: Vec3;
  tone: string;
  stencil?: string;
  lid?: boolean;
  detail: RoomDetail;
}) {
  const [width, height, depth] = size;
  const post = shade(tone, -0.32);
  const slatTone = shade(tone, -0.06);
  const postSize = Math.min(0.042, width * 0.11, depth * 0.11);
  const rows = detail === 'low' ? 2 : height > 0.3 ? 3 : 2;
  const slatHeight = Math.min(0.07, (height * 0.62) / rows);
  const band = height - slatHeight * 1.5;
  const ends = detail === 'high' && width > 0.4;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Boarded floor, sitting inside the posts. */}
      <Box
        size={[width - postSize, 0.016, depth - postSize]}
        position={[0, -height / 2 + 0.02, 0]}
        color={shade(tone, -0.16)}
        finish="timber"
      />
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Box
            key={`post-${sx}-${sz}`}
            size={[postSize, height, postSize]}
            position={[sx * (width / 2 - postSize / 2), 0, sz * (depth / 2 - postSize / 2)]}
            color={post}
            finish="timber"
          />
        )),
      )}
      {Array.from({ length: rows }, (_, row) => {
        const y = -height / 2 + slatHeight * 0.75 + (band * row) / (rows - 1);
        const tint = shade(slatTone, seededRange(`${tone}${width}`, row * 3 + 1, -0.07, 0.05));
        return (
          <group key={`row-${row}`}>
            {/* Boards are nailed to the OUTSIDE of the posts, as they are on a
                real crate, and stop short of the next row — the gaps are the
                point. */}
            <Box
              size={[width, slatHeight, 0.015]}
              position={[0, y, depth / 2 + 0.0075]}
              color={tint}
              finish="timber"
              castShadow={false}
            />
            <Box
              size={[width, slatHeight, 0.015]}
              position={[0, y, -depth / 2 - 0.0075]}
              color={shade(tint, -0.1)}
              finish="timber"
              castShadow={false}
            />
            {ends ? (
              <>
                <Box
                  size={[0.015, slatHeight, depth - 0.02]}
                  position={[-width / 2 - 0.0075, y, 0]}
                  color={shade(tint, -0.06)}
                  finish="timber"
                  castShadow={false}
                />
                <Box
                  size={[0.015, slatHeight, depth - 0.02]}
                  position={[width / 2 + 0.0075, y, 0]}
                  color={shade(tint, -0.14)}
                  finish="timber"
                  castShadow={false}
                />
              </>
            ) : null}
          </group>
        );
      })}
      {lid ? (
        <Box
          size={[width + 0.012, 0.018, depth + 0.012]}
          position={[0, height / 2 - 0.009, 0]}
          color={shade(tone, 0.06)}
          finish="timber"
        />
      ) : null}
      {stencil ? (
        /* Stencilled mark, painted across the top board rather than floating in
           a gap between them. */
        <Box
          size={[width * 0.34, slatHeight * 0.56, 0.006]}
          position={[width * 0.06, height / 2 - slatHeight * 0.75, depth / 2 + 0.017]}
          rotation={[0, 0, 0.02]}
          color={stencil}
          finish="paintedTrim"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * Provisions tin: seamed body, a paper label band, a rolled rim standing proud
 * at the top and a press lid recessed just inside it.
 */
function Tin({
  position,
  radius,
  height,
  label,
  immersive = false,
}: {
  position: Vec3;
  radius: number;
  height: number;
  label: string;
  immersive?: boolean;
}) {
  const tin = PALETTE.steel;
  return (
    <group position={position}>
      <Cylinder
        position={[0, height / 2, 0]}
        radiusTop={radius * 0.97}
        height={height}
        segments={12}
        color={tin}
        finish="iron"
      />
      {/* Paper label, wrapped and slightly proud of the tinplate. */}
      <Cylinder
        position={[0, height * 0.44, 0]}
        radiusTop={radius}
        height={height * 0.46}
        segments={12}
        color={label}
        finish="fabric"
        castShadow={false}
      />
      {/* Rolled rim: the wider ring that reads as pressed sheet metal. */}
      <Cylinder
        position={[0, height - 0.007, 0]}
        radiusTop={radius * 1.06}
        height={0.014}
        segments={12}
        color={shade(tin, -0.22)}
        finish="iron"
        castShadow={false}
      />
      {/* Press lid, sunk inside the rim so the seam shows. */}
      <Cylinder
        position={[0, height - 0.004, 0]}
        radiusTop={radius * 0.94}
        height={0.012}
        segments={12}
        color={shade(tin, 0.12)}
        finish="iron"
        castShadow={false}
      />
      {immersive ? (
        <Cylinder
          position={[0, 0.006, 0]}
          radiusTop={radius * 1.05}
          height={0.012}
          segments={12}
          color={shade(tin, -0.26)}
          finish="iron"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Taped cardboard carton: folded lid flaps, a tape seam and a shipping label. */
function Carton({
  position,
  rotationY = 0,
  size,
  tone,
  detail,
}: {
  position: Vec3;
  rotationY?: number;
  size: Vec3;
  tone: string;
  detail: RoomDetail;
}) {
  const [width, height, depth] = size;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Box
        size={[width, height - 0.026, depth]}
        position={[0, -0.013, 0]}
        color={tone}
        finish="fabric"
      />
      {/* Folded flaps: a shallower cap set in from the walls. */}
      <Box
        size={[width - 0.008, 0.026, depth - 0.008]}
        position={[0, height / 2 - 0.013, 0]}
        color={shade(tone, 0.09)}
        finish="fabric"
        castShadow={false}
      />
      {/* Packing tape running over the seam and down both faces. */}
      <Box
        size={[width * 0.15, 0.006, depth + 0.004]}
        position={[0, height / 2 + 0.002, 0]}
        color={shade(tone, 0.26)}
        finish="paintedTrim"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Box
            size={[width * 0.15, 0.09, 0.005]}
            position={[0, height / 2 - 0.05, depth / 2 + 0.003]}
            color={shade(tone, 0.26)}
            finish="paintedTrim"
            castShadow={false}
          />
          <Box
            size={[width * 0.46, height * 0.24, 0.005]}
            position={[-width * 0.14, height * 0.02, depth / 2 + 0.004]}
            rotation={[0, 0, seededRange(tone, Math.round(width * 100), -0.05, 0.05)]}
            color={shade(PALETTE.linen, 0.04)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * Hessian sack. Slumps: the base spreads wider than the body, the neck is
 * gathered above a twine tie and the tied ear flops to one side.
 */
function Sack({
  position,
  scale = 1,
  seed,
  detail,
}: {
  position: Vec3;
  scale?: number;
  seed: string;
  detail: RoomDetail;
}) {
  const lean = seededRange(seed, 3, -0.2, 0.2);
  const tip = seededRange(seed, 5, -0.09, 0.09);
  const cloth = shade(PALETTE.linen, -0.06);
  return (
    <group position={position} rotation={[0, lean, tip * 0.5]}>
      {/* Spread base — the weight of the contents pushing outwards. */}
      <Sphere
        position={[0, 0.128 * scale, 0]}
        radius={0.21 * scale}
        segments={12}
        scale={[1.06, 0.6, 0.94]}
        color={shade(cloth, -0.1)}
        finish="fabric"
      />
      {/* Shoulder, offset so the sack leans instead of standing to attention. */}
      <Sphere
        position={[0.018 * scale, 0.27 * scale, -0.012 * scale]}
        radius={0.165 * scale}
        segments={12}
        scale={[1, 0.94, 0.96]}
        color={cloth}
        finish="fabric"
      />
      {/* Gathered neck above the tie. */}
      <Cylinder
        position={[0.03 * scale, 0.4 * scale, -0.02 * scale]}
        rotation={[0, 0, tip]}
        radiusTop={0.062 * scale}
        radiusBottom={0.115 * scale}
        height={0.12 * scale}
        segments={10}
        color={shade(cloth, -0.04)}
        finish="fabric"
      />
      {detail === 'high' ? (
        <>
          {/* Twine tie, cinching the neck. */}
          <Cylinder
            position={[0.03 * scale, 0.4 * scale, -0.02 * scale]}
            rotation={[0, 0, tip]}
            radiusTop={0.07 * scale}
            height={0.018 * scale}
            segments={10}
            color={PALETTE.walnut}
            finish="fabric"
            castShadow={false}
          />
          {/* Flopped ear above the tie. */}
          <Box
            size={[0.1 * scale, 0.055 * scale, 0.07 * scale]}
            position={[0.075 * scale, 0.455 * scale, -0.02 * scale]}
            rotation={[0.1, tip, -0.7]}
            color={shade(cloth, 0.05)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * Bound ledger: two cover boards, a cream page block inset between them and a
 * cloth spine standing proud. Four parts, and it stops reading as a box.
 */
function Ledger({
  position,
  rotationY = 0,
  tilt = 0,
  size,
  cloth,
  band,
}: {
  position: Vec3;
  rotationY?: number;
  tilt?: number;
  size: Vec3;
  cloth: string;
  band?: string;
}) {
  const [thickness, height, depth] = size;
  const board = Math.min(0.006, thickness * 0.18);
  const boards = shade(cloth, 0.05);
  return (
    <group position={position} rotation={[0, rotationY, tilt]}>
      <Box
        size={[board, height, depth]}
        position={[-(thickness - board) / 2, height / 2, 0]}
        color={boards}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[board, height, depth]}
        position={[(thickness - board) / 2, height / 2, 0]}
        color={shade(boards, -0.08)}
        finish="fabric"
        castShadow={false}
      />
      {/* Page block: shorter and shallower than the boards, so cream shows at
          the head and the fore-edge. */}
      <Box
        size={[thickness - board * 2.2, height - 0.012, depth - 0.012]}
        position={[0, height / 2 - 0.004, -0.005]}
        color={PAGE}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[thickness, height, 0.014]}
        position={[0, height / 2, depth / 2 - 0.005]}
        color={cloth}
        finish="fabric"
      />
      {band ? (
        <Box
          size={[thickness * 1.02, 0.018, 0.016]}
          position={[0, height * 0.7, depth / 2 - 0.004]}
          color={band}
          finish="brass"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** One shelf's worth of goods, spread along the board with gaps left in it. */
function ShelfGoods({
  length,
  depth,
  y,
  seed,
  accent,
  detail,
  immersive,
}: {
  length: number;
  depth: number;
  y: number;
  seed: string;
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const pitch = detail === 'low' ? 0.7 : 0.54;
  const slots = Math.max(1, Math.floor(length / pitch));
  const step = length / slots;
  // 'gap' is a real option: a store shelf that is full everywhere reads as wallpaper.
  const kinds = ['crate', 'carton', 'tins', 'sack', 'ledgers', 'ledgers', 'gap'] as const;

  return (
    <>
      {Array.from({ length: slots }, (_, index) => {
        const salt = index * 9 + 1;
        const x = -length / 2 + step * (index + 0.5) + seededRange(seed, salt, -0.03, 0.03);
        const z = seededRange(seed, salt + 1, -0.03, 0.03);
        const kind = seededPick(seed, salt + 2, kinds);
        const spin = seededRange(seed, salt + 3, -0.22, 0.22);

        if (kind === 'gap') return null;

        if (kind === 'crate') {
          const width = Math.min(step * 0.8, 0.4);
          return (
            <Crate
              key={index}
              position={[x, y + 0.12, z]}
              rotationY={spin}
              size={[width, 0.24, Math.min(depth * 0.72, 0.3)]}
              tone={seededPick(seed, salt + 4, TIMBER_TONES)}
              detail={detail}
            />
          );
        }
        if (kind === 'carton') {
          const width = Math.min(step * 0.78, 0.36);
          return (
            <Carton
              key={index}
              position={[x, y + 0.13, z]}
              rotationY={spin}
              size={[width, 0.26, Math.min(depth * 0.68, 0.28)]}
              tone={seededPick(seed, salt + 5, CARTON_TONES)}
              detail={detail}
            />
          );
        }
        if (kind === 'tins') {
          const count = detail === 'low' ? 2 : 3;
          const label = seededUnit(seed, salt + 6) > 0.62 ? accent : PALETTE.leather;
          return (
            <group key={index} position={[x, y, z]}>
              {Array.from({ length: count }, (_, tin) => (
                <Tin
                  key={tin}
                  position={[
                    (tin - (count - 1) / 2) * 0.16 +
                      seededRange(seed, salt + tin + 3, -0.012, 0.012),
                    0,
                    seededRange(seed, salt + tin, -0.04, 0.04),
                  ]}
                  radius={0.066}
                  height={seededRange(seed, salt + tin + 7, 0.14, 0.2)}
                  label={label}
                  immersive={immersive}
                />
              ))}
            </group>
          );
        }
        if (kind === 'sack') {
          return (
            <Sack
              key={index}
              position={[x, y, z]}
              scale={0.7}
              seed={`${seed}-${index}`}
              detail={detail}
            />
          );
        }

        // Stock ledgers: uneven thicknesses, one leaning into the gap it made,
        // and a short stack laid flat on its side beside them.
        const count = 3;
        const bookDepth = Math.min(depth * 0.62, 0.22);
        const thicknesses = Array.from({ length: count }, (_, book) =>
          seededRange(seed, salt + book + 11, 0.032, 0.062),
        );
        const total = thicknesses.reduce((sum, value) => sum + value, 0) + 0.006 * (count - 1);
        let cursor = -total / 2;

        return (
          <group key={index} position={[x, y, z]} rotation={[0, spin, 0]}>
            {thicknesses.map((thickness, book) => {
              const bookX = cursor + thickness / 2;
              cursor += thickness + 0.006;
              const leans = book === count - 1;
              const tilt = leans ? seededRange(seed, salt + book + 21, 0.16, 0.28) : 0;
              return (
                <Ledger
                  key={book}
                  position={[
                    bookX - (leans ? 0.02 : 0),
                    leans ? 0.004 : 0,
                    seededRange(seed, salt + book + 31, -0.01, 0.01),
                  ]}
                  tilt={-tilt}
                  size={[thickness, seededRange(seed, salt + book + 41, 0.2, 0.29), bookDepth]}
                  cloth={shade(
                    seededPick(seed, salt + book, CLOTH_TONES),
                    seededRange(seed, book + 2, -0.12, 0.12),
                  )}
                  {...(immersive && book % 2 === 0 ? { band: PALETTE.brass } : {})}
                />
              );
            })}
            {detail === 'high' ? (
              <>
                <Box
                  size={[0.19, 0.034, bookDepth * 0.86]}
                  position={[total / 2 + 0.13, 0.017, 0.01]}
                  rotation={[0, 0.12, 0]}
                  color={shade(seededPick(seed, salt + 51, CLOTH_TONES), -0.06)}
                  finish="fabric"
                  castShadow={false}
                />
                <Box
                  size={[0.175, 0.03, bookDepth * 0.78]}
                  position={[total / 2 + 0.125, 0.05, 0.005]}
                  rotation={[0, -0.06, 0]}
                  color={PAGE}
                  finish="fabric"
                  castShadow={false}
                />
              </>
            ) : null}
          </group>
        );
      })}
    </>
  );
}

/** Deep open shelving: plinth, posts, boards with a front nosing, back rails. */
function Shelving({
  run,
  seed,
  accent,
  detail,
  immersive,
  crown,
}: {
  run: Run;
  seed: string;
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
  crown: boolean;
}) {
  const depth = SHELF_DEPTH;
  const height = SHELF_HEAD;
  const width = run.length;
  const levels = detail === 'low' ? [0.52, 1.24] : [0.16, 0.53, 0.9, 1.27, 1.64];
  // The middle boards carry the full dressing; the bottom board gets a coarser
  // pass and the top one is left bare. A bay loaded evenly from floor to
  // ceiling reads as wallpaper.
  const goodsLevels = detail === 'low' ? levels : levels.slice(1, 4);
  // A pair of posts roughly every 1.1 m of run. Two end posts were enough while
  // every bay was ~1.4 m; on a full-length wall of a 3.7 m room they would leave
  // three metres of unsupported board.
  const bayCount = Math.max(1, Math.round((width - 0.1) / 1.1));
  const posts = Array.from(
    { length: bayCount + 1 },
    (_, index) => -width / 2 + 0.05 + ((width - 0.1) * index) / bayCount,
  );
  const carcase = PALETTE.walnut;

  return (
    <group>
      <Box
        size={[width, 0.13, depth - 0.05]}
        position={[0, 0.065, 0]}
        color={shade(carcase, -0.24)}
        finish="timber"
      />
      {posts.map((x, index) => (
        <group key={`post-${index}`}>
          <Box
            size={[0.075, height, 0.075]}
            position={[x, height / 2, -depth / 2 + 0.05]}
            color={carcase}
            finish="timber"
          />
          <Box
            size={[0.075, height, 0.075]}
            position={[x, height / 2, depth / 2 - 0.05]}
            color={carcase}
            finish="timber"
          />
        </group>
      ))}
      {levels.map((y, index) => (
        <group key={`shelf-${index}`}>
          <Box
            size={[width, 0.032, depth]}
            position={[0, y, 0]}
            color={shade(PALETTE.oakLight, seededRange(seed, index, -0.12, 0.06))}
            finish="timber"
          />
          {/* Nosing: the batten on the front edge that stiffens a store board. */}
          <Box
            size={[width, 0.052, 0.022]}
            position={[0, y - 0.008, depth / 2 - 0.011]}
            color={shade(carcase, seededRange(seed, index + 40, -0.06, 0.08))}
            finish="timber"
            castShadow={false}
          />
          {immersive && index % 2 === 1 ? (
            <Box
              size={[0.13, 0.036, 0.004]}
              position={[-width / 2 + 0.24, y - 0.008, depth / 2 + 0.002]}
              color={shade(PALETTE.linen, 0.04)}
              finish="fabric"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
      <Box
        size={[width, 0.05, 0.03]}
        position={[0, height - 0.03, -depth / 2 + 0.03]}
        color={shade(carcase, -0.1)}
        finish="timber"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Box
            size={[width, 0.05, 0.03]}
            position={[0, 0.95, -depth / 2 + 0.03]}
            color={shade(carcase, -0.1)}
            finish="timber"
            castShadow={false}
          />
          {/* Diagonal sway brace, behind the boards and clear of the wall. */}
          <Box
            size={[Math.hypot(width - 0.2, 1.5), 0.04, 0.018]}
            position={[0, 0.98, -depth / 2 - 0.045]}
            rotation={[0, 0, Math.atan2(1.5, width - 0.2)]}
            color={shade(carcase, -0.2)}
            finish="timber"
            castShadow={false}
          />
        </>
      ) : null}
      {goodsLevels.map((y, index) => (
        <ShelfGoods
          key={`goods-${index}`}
          length={width - 0.18}
          depth={depth}
          y={y + 0.016}
          seed={`${seed}-${index}`}
          accent={accent}
          detail={detail}
          immersive={immersive}
        />
      ))}
      {detail === 'high' ? (
        <ShelfGoods
          length={width - 0.18}
          depth={depth}
          y={(levels[0] ?? 0) + 0.016}
          seed={`${seed}-floor`}
          accent={accent}
          detail="low"
          immersive={false}
        />
      ) : null}
      {detail === 'high' && crown ? (
        <Crate
          position={[width / 2 - 0.32, height + 0.14, 0]}
          size={[0.44, 0.28, 0.3]}
          rotationY={0.12}
          tone={PALETTE.oak}
          detail={detail}
        />
      ) : null}
    </group>
  );
}

/** Stringer-and-tread step stool with a rounded tread nosing. */
function StepStool({ position, rotationY }: { position: Vec3; rotationY: number }) {
  const tone = PALETTE.oakLight;
  const stringer = shade(tone, -0.16);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Treads overhang the stringers and are worn round on the nose. */}
      <SoftBox
        size={[0.48, 0.034, 0.3]}
        radius={0.014}
        position={[0, 0.445, -0.02]}
        color={tone}
        finish="polishedTimber"
      />
      <SoftBox
        size={[0.48, 0.034, 0.26]}
        radius={0.014}
        position={[0, 0.225, 0.17]}
        color={shade(tone, -0.05)}
        finish="polishedTimber"
      />
      <Box
        size={[0.042, 0.46, 0.46]}
        position={[-0.215, 0.23, 0.06]}
        color={stringer}
        finish="timber"
      />
      <Box
        size={[0.042, 0.46, 0.46]}
        position={[0.215, 0.23, 0.06]}
        color={stringer}
        finish="timber"
      />
      {/* Cleats under each tread and a brace across the back. */}
      <Box
        size={[0.4, 0.03, 0.05]}
        position={[0, 0.412, -0.09]}
        color={shade(tone, -0.24)}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[0.4, 0.055, 0.026]}
        position={[0, 0.1, -0.14]}
        color={shade(tone, -0.24)}
        finish="timber"
        castShadow={false}
      />
    </group>
  );
}

/** Footprint radius of a coil, the loose tail included. */
const ROPE_REACH = 0.4;

/** Coil of rope: flat concentric turns with a loose top turn and a tail. */
function RopeCoil({
  position,
  rotationY,
  detail,
}: {
  position: Vec3;
  rotationY: number;
  detail: RoomDetail;
}) {
  const hemp = shade(PALETTE.linen, -0.18);
  const turns = detail === 'low' ? 2 : 3;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {Array.from({ length: turns }, (_, turn) => (
        <mesh
          scale={0.2 - turn * 0.046}
          geometry={unitTorus(0.019 / (0.2 - turn * 0.046), 6, 18)}
          key={turn}
          position={[turn * 0.006, 0.02 + (turn % 2) * 0.004, turn * 0.004]}
          rotation={[Math.PI / 2, 0, turn * 0.5]}
          castShadow
          receiveShadow
        >
          <Surface color={shade(hemp, turn * -0.04)} finish="fabric" />
        </mesh>
      ))}
      {detail === 'high' ? (
        <>
          {/* Top turn, riding up off the flat coil. */}
          <mesh
            scale={0.17}
            geometry={unitTorus(0.019 / 0.17, 6, 18)}
            position={[0.01, 0.055, -0.01]}
            rotation={[Math.PI / 2 - 0.14, 0, 0.9]}
            castShadow
            receiveShadow
          >
            <Surface color={shade(hemp, 0.05)} finish="fabric" />
          </mesh>
          {/* Loose tail running away from the coil. */}
          <mesh
            scale={0.15}
            geometry={unitTorus(0.018 / 0.15, 5, 12, 1.7)}
            position={[0.19, 0.019, 0.12]}
            rotation={[Math.PI / 2, 0, -0.6]}
            castShadow={false}
            receiveShadow
          >
            <Surface color={shade(hemp, -0.06)} finish="fabric" />
          </mesh>
        </>
      ) : null}
    </group>
  );
}

/** Dust sheet over a stored chest: pooled hem, draped corners. */
function DustSheet({
  position,
  rotationY,
  detail,
}: {
  position: Vec3;
  rotationY: number;
  detail: RoomDetail;
}) {
  const cloth = shade(PALETTE.linen, 0.06);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* The chest underneath, only its dark feet showing. */}
      <Box
        size={[0.74, 0.6, 0.48]}
        position={[0, 0.3, 0]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      <SoftBox
        size={[0.86, 0.7, 0.6]}
        radius={0.13}
        position={[0, 0.37, 0]}
        color={cloth}
        finish="fabric"
      />
      {/* Skirt flaring out, then a hem pooled on the floor. */}
      <SoftBox
        size={[0.9, 0.24, 0.64]}
        radius={0.07}
        position={[0.01, 0.14, 0.005]}
        rotation={[0, 0, 0.03]}
        color={shade(cloth, -0.07)}
        finish="fabric"
      />
      <SoftBox
        size={[0.96, 0.05, 0.68]}
        radius={0.05}
        position={[0.02, 0.025, 0.01]}
        rotation={[0, 0.06, 0]}
        color={shade(cloth, -0.13)}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Box
            size={[0.19, 0.4, 0.02]}
            position={[0.36, 0.24, 0.29]}
            rotation={[0.1, 0.24, 0.3]}
            color={shade(cloth, -0.15)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.17, 0.34, 0.02]}
            position={[-0.37, 0.26, -0.27]}
            rotation={[-0.1, 0.3, -0.24]}
            color={shade(cloth, -0.15)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/** Coopered barrel: bulged staves, iron hoops, a head recessed inside the chime. */
function Barrel({ position, detail }: { position: Vec3; detail: RoomDetail }) {
  const stave = PALETTE.walnut;
  return (
    <group position={position}>
      <Cylinder
        position={[0, 0.19, 0]}
        radiusTop={0.245}
        radiusBottom={0.2}
        height={0.38}
        segments={14}
        color={stave}
        finish="timber"
      />
      <Cylinder
        position={[0, 0.55, 0]}
        radiusTop={0.205}
        radiusBottom={0.245}
        height={0.34}
        segments={14}
        color={shade(stave, 0.05)}
        finish="timber"
      />
      {(detail === 'high' ? [0.07, 0.37, 0.66] : [0.37]).map((y) => (
        <Cylinder
          key={y}
          position={[0, y, 0]}
          radiusTop={0.246}
          radiusBottom={0.238}
          height={0.042}
          segments={14}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ))}
      {/* Chime: the stave ends standing proud of the head. */}
      <Cylinder
        position={[0, 0.715, 0]}
        radiusTop={0.203}
        radiusBottom={0.207}
        height={0.055}
        segments={14}
        color={shade(stave, -0.16)}
        finish="timber"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.708, 0]}
        radiusTop={0.185}
        height={0.026}
        segments={14}
        color={shade(stave, 0.16)}
        finish="timber"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.46, 0.226]}
          rotation={[Math.PI / 2, 0, 0]}
          radiusTop={0.028}
          height={0.03}
          segments={10}
          color={shade(stave, -0.3)}
          finish="timber"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Broom: ferruled head, bristles splaying and worn off square. */
function Broom({
  position,
  rotationY,
  detail,
}: {
  position: Vec3;
  rotationY: number;
  detail: RoomDetail;
}) {
  const bristle = shade(PALETTE.linen, -0.3);
  return (
    <group position={position} rotation={[0.16, rotationY, 0.1]}>
      <Cylinder
        position={[0, 0.76, 0]}
        radiusTop={0.019}
        radiusBottom={0.022}
        height={1.4}
        segments={8}
        color={PALETTE.oakPale}
        finish="timber"
      />
      {/* Ferrule where the handle enters the stock. */}
      <Cylinder
        position={[0, 0.2, 0]}
        radiusTop={0.03}
        height={0.055}
        segments={8}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      <Box
        size={[0.3, 0.07, 0.085]}
        position={[0, 0.15, 0]}
        color={PALETTE.walnut}
        finish="timber"
      />
      <Box
        size={[0.29, 0.08, 0.07]}
        position={[0, 0.075, 0]}
        color={bristle}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Box
          size={[0.34, 0.055, 0.095]}
          position={[0, 0.026, 0.004]}
          color={shade(bristle, -0.1)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * Stock board: a japanned board nailed to two battens, ruled into columns in
 * chalk, a bay letter stencilled at its head, a ledge along the bottom and the
 * week's chits spiked to one corner.
 *
 * The chalk is what turns a dark rectangle into something somebody writes on,
 * so the rules and the stencil survive down to 'low'. The tally strokes are
 * 6 mm of chalk and wait for the camera to be in the room before they exist.
 */
function StockBoard({
  width,
  height,
  seed,
  accent,
  detail,
  immersive,
}: {
  width: number;
  height: number;
  seed: string;
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const board = shade(PALETTE.iron, -0.08);
  const chalk = shade(PALETTE.linen, 0.1);
  const columns = detail === 'low' ? 1 : 2;
  /** Front face of the boarding; everything chalked or pinned sits just off it. */
  const face = 0.038;
  return (
    <group>
      {/* Battens. The board is nailed OFF the plaster — that shadow gap is what
          stops it reading as a rectangle painted onto the wall. */}
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[0.046, height + 0.07, 0.02]}
          position={[side * (width / 2 - 0.05), 0, 0.01]}
          color={PALETTE.walnutDark}
          finish="timber"
          castShadow={false}
        />
      ))}
      <Box
        size={[width, height, 0.018]}
        position={[0, 0, 0.029]}
        color={board}
        finish="paintedTrim"
      />
      {Array.from({ length: columns }, (_, index) => (
        <Box
          key={`rule-${index}`}
          size={[0.006, height - 0.09, 0.004]}
          position={[width * (-0.5 + (index + 1) / (columns + 1)), -0.014, face]}
          color={chalk}
          finish="fabric"
          castShadow={false}
        />
      ))}
      {/* Bay letter, in the same paint as the stencils on the crates. */}
      <Box
        size={[Math.min(0.12, width * 0.17), 0.05, 0.005]}
        position={[-width / 2 + 0.1, height / 2 - 0.06, face]}
        color={accent}
        finish="paintedTrim"
        castShadow={false}
      />
      {/* A ledge rather than a bottom rail: deep enough to hold a stub. */}
      <Box
        size={[width + 0.06, 0.026, 0.07]}
        position={[0, -height / 2 - 0.012, 0.048]}
        color={PALETTE.oakLight}
        finish="timber"
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[width * 0.24, -height / 2 + 0.011, 0.05]}
            rotation={[0, seededRange(seed, 3, -0.6, 0.6), Math.PI / 2]}
            radiusTop={0.009}
            height={0.052}
            segments={8}
            color={chalk}
            finish="ceramic"
            castShadow={false}
          />
          {/* Two chits on the spike, the top one curled off true. */}
          <Box
            size={[0.086, 0.112, 0.004]}
            position={[width / 2 - 0.115, -height * 0.06, face + 0.004]}
            rotation={[0, 0, seededRange(seed, 5, -0.18, -0.04)]}
            color={shade(PALETTE.render, 0.05)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.078, 0.104, 0.004]}
            position={[width / 2 - 0.132, -height * 0.04, face + 0.01]}
            rotation={[0, 0, seededRange(seed, 7, 0.05, 0.22)]}
            color={PAGE}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
      {immersive ? (
        <>
          <Cylinder
            position={[width / 2 - 0.118, height * 0.02, face + 0.014]}
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.005}
            height={0.028}
            segments={6}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          {[0, 1].map((row) => (
            <Box
              key={`tally-${row}`}
              size={[width * 0.19, 0.006, 0.004]}
              position={[-width * 0.23, height * (0.16 - row * 0.19), face]}
              rotation={[0, 0, seededRange(seed, row * 4 + 9, -0.05, 0.05)]}
              color={chalk}
              finish="fabric"
              castShadow={false}
            />
          ))}
        </>
      ) : null}
    </group>
  );
}

/**
 * Peg rail: a batten of turned pegs by the door, the keeper's apron on one and
 * a hank of twine on the next. At full detail a peg is left empty on purpose —
 * a rail with something on every peg reads as a display, not as a rail in use.
 *
 * The apron is a bib, a skirt and a waist tape hung at three different angles,
 * because one flat panel hanging off a peg reads as a towel.
 */
function PegRail({
  width,
  seed,
  accent,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  accent: string;
  detail: RoomDetail;
  immersive: boolean;
}) {
  // A peg every 16 cm or so. The pocket the rail lands in can be a quarter of a
  // metre wide, and three pegs crammed into that reads as a comb.
  const pegs = Math.max(2, Math.min(detail === 'low' ? 2 : 3, Math.floor(width / 0.16)));
  const at = (index: number) => -width / 2 + (width * (index + 0.5)) / pegs;
  const canvas = shade(PALETTE.linen, -0.14);
  const hemp = shade(PALETTE.linen, -0.2);
  const lean = seededRange(seed, 2, -0.06, 0.06);
  // The apron is cut to the rail, so a short rail carries a narrow apron rather
  // than one that hangs off both ends of the batten it is pegged to.
  const skirt = Math.min(0.28, width * 0.72);
  const bib = skirt * 0.68;
  const twine = Math.min(0.068, width * 0.26);
  return (
    <group>
      <Box
        size={[width, 0.085, 0.026]}
        position={[0, 0, 0.013]}
        color={PALETTE.walnut}
        finish="timber"
      />
      {Array.from({ length: pegs }, (_, index) => (
        <Cylinder
          key={`peg-${index}`}
          position={[at(index), -0.004, 0.076]}
          rotation={[Math.PI / 2, 0, 0]}
          radiusTop={0.014}
          radiusBottom={0.02}
          height={0.1}
          segments={8}
          color={shade(PALETTE.walnut, 0.12)}
          finish="polishedTimber"
        />
      ))}
      <Box
        size={[bib, 0.2, 0.014]}
        position={[at(0) + 0.012, -0.135, 0.058]}
        rotation={[0.05, 0.05, lean]}
        color={canvas}
        finish="fabric"
      />
      <Box
        size={[skirt, 0.34, 0.016]}
        position={[at(0) + 0.024, -0.4, 0.064]}
        rotation={[0.1, -0.04, lean - 0.05]}
        color={shade(canvas, -0.08)}
        finish="fabric"
      />
      {detail === 'high' ? (
        <Box
          size={[skirt * 1.07, 0.028, 0.018]}
          position={[at(0) + 0.018, -0.238, 0.066]}
          rotation={[0, 0, lean * 0.5]}
          color={shade(accent, -0.24)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
      {/* Twine: the roll hangs UNDER the peg on a loop of its own cord. A roll
          balanced on the peg would have nothing holding it there. */}
      <Cylinder
        position={[at(1), -0.02 - twine, 0.082]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={twine}
        height={0.05}
        segments={12}
        color={hemp}
        finish="fabric"
      />
      {detail === 'high' ? (
        <Box
          size={[0.022, 0.1, 0.02]}
          position={[at(1), -0.03, 0.082]}
          rotation={[0, 0, 0.05]}
          color={shade(hemp, -0.12)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
      {immersive ? (
        <>
          {Array.from({ length: pegs }, (_, index) => (
            <Sphere
              key={`knob-${index}`}
              position={[at(index), -0.004, 0.128]}
              radius={0.021}
              segments={10}
              color={shade(PALETTE.walnut, 0.16)}
              finish="polishedTimber"
              castShadow={false}
            />
          ))}
          <Box
            size={[skirt * 0.96, 0.03, 0.02]}
            position={[at(0) + 0.03, -0.556, 0.066]}
            rotation={[0.1, -0.04, lean - 0.05]}
            color={shade(canvas, -0.2)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/**
 * Counter scale hung off the head of a rack: an iron standard bolted to a front
 * post, a braced arm cantilevered over the walkway, and a brass pan swinging on
 * three chains.
 *
 * It lives in the one band a store leaves empty — between the head of the
 * shelving and the cornice — and it is the only hanging disc in a room made of
 * boxes, which is what makes it carry from the far wall as well as from arm's
 * length. Everything is measured off the bay it is bolted to, so it follows the
 * rack out rather than standing at a distance of its own.
 */
function RackScale({ immersive }: { immersive: boolean }) {
  const pan = 0.15;
  /** Strapped to the outer face of the front post, the only timber on a rack
      thick enough to take a coach screw. */
  const post = SHELF_DEPTH / 2 - 0.02;
  const arm = 0.2;
  const armY = SHELF_HEAD + 0.36;
  /** The pan floor rides clear above the rack head, out of a walker's way. */
  const panY = SHELF_HEAD + 0.04;
  const eyeY = armY - 0.05;
  const panZ = post + arm * 0.9;
  const drop = eyeY - (panY + 0.056);
  /** Chains splay from one eye out to the pan rim; the run sets their lean. */
  const splay = pan * 0.86;
  const tilt = Math.atan2(splay, drop);
  const brace = 0.13;
  return (
    <group>
      <Box
        size={[0.036, armY - SHELF_HEAD + 0.04, 0.036]}
        position={[0, (armY + SHELF_HEAD - 0.04) / 2, post]}
        color={PALETTE.iron}
        finish="iron"
      />
      <Box
        size={[0.028, 0.028, arm]}
        position={[0, armY, post + arm / 2]}
        color={PALETTE.iron}
        finish="iron"
      />
      <Box
        size={[0.022, 0.02, Math.hypot(brace, arm * 0.8)]}
        position={[0, armY - brace / 2 - 0.014, post + arm * 0.4]}
        rotation={[-Math.atan2(brace, arm * 0.8), 0, 0]}
        color={shade(PALETTE.iron, -0.1)}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, eyeY + 0.02, panZ]}
        radiusTop={0.01}
        height={0.05}
        segments={8}
        color={shade(PALETTE.iron, 0.1)}
        finish="iron"
        castShadow={false}
      />
      {[0, 1, 2].map((index) => (
        <group key={index} position={[0, eyeY, panZ]} rotation={[0, (index * 2 * Math.PI) / 3, 0]}>
          <Cylinder
            position={[splay / 2, -drop / 2, 0]}
            rotation={[0, 0, tilt]}
            radiusTop={0.0055}
            height={Math.hypot(splay, drop)}
            segments={6}
            color={shade(PALETTE.iron, 0.06)}
            finish="iron"
            castShadow={false}
          />
        </group>
      ))}
      <Cylinder
        position={[0, panY + 0.028, panZ]}
        radiusTop={pan}
        radiusBottom={pan * 0.76}
        height={0.056}
        segments={16}
        color={PALETTE.brass}
        finish="brass"
      />
      {/* Rolled rim standing proud of the pan floor — the same seam that turns
          a cylinder into pressed metal on the tins. */}
      <Cylinder
        position={[0, panY + 0.056, panZ]}
        radiusTop={pan * 1.03}
        radiusBottom={pan * 0.99}
        height={0.014}
        segments={16}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {immersive ? (
        /* A weight left standing in the pan, which is how a scale is found in a
           store and never how one is drawn. */
        <Cylinder
          position={[0.03, panY + 0.042, panZ + 0.02]}
          radiusTop={0.04}
          radiusBottom={0.05}
          height={0.076}
          segments={10}
          color={shade(PALETTE.iron, -0.06)}
          finish="iron"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Deck pallet — the thing a stack of crates actually stands on. */
function Pallet({
  position,
  rotationY = 0,
  width,
  depth,
  seed,
  detail,
}: {
  position: Vec3;
  rotationY?: number;
  width: number;
  depth: number;
  seed: string;
  detail: RoomDetail;
}) {
  const tone = shade(PALETTE.oakPale, -0.22);
  const boards = detail === 'low' ? 3 : 5;
  const step = depth / boards;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[-1, 0, 1].map((sx) => (
        <Box
          key={sx}
          size={[0.085, 0.072, depth]}
          position={[sx * (width / 2 - 0.05), 0.036, 0]}
          color={shade(tone, -0.16)}
          finish="timber"
        />
      ))}
      {Array.from({ length: boards }, (_, index) => (
        <Box
          key={`deck-${index}`}
          size={[width, 0.019, step * 0.72]}
          position={[0, 0.082, -depth / 2 + step * (index + 0.5)]}
          color={shade(tone, seededRange(seed, index, -0.1, 0.08))}
          finish="timber"
          castShadow={false}
        />
      ))}
    </group>
  );
}

/** Bare bulb in an enamel shade, the room's only light. */
function HangingBulb({
  position,
  height,
  cast,
}: {
  position: Vec3;
  height: number;
  cast: boolean;
}) {
  // Length of cord below the ceiling rose. Everything below is placed at
  // `height - drop`, so the shade hangs off the CEILING; the old
  // `height - 0.62` inverted that and left the lamp floating at knee height.
  const drop = Math.min(0.62, Math.max(0.2, height - 1.7));
  return (
    <group position={position}>
      <Cylinder
        position={[0, height - 0.02, 0]}
        radiusTop={0.07}
        height={0.04}
        segments={12}
        color={PALETTE.trim}
        finish="paintedTrim"
        castShadow={false}
      />
      <Cylinder
        position={[0, height - drop / 2, 0]}
        radiusTop={0.008}
        height={drop}
        segments={6}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        position={[0, height - drop - 0.05, 0]}
        radiusTop={0.2}
        radiusBottom={0.05}
        height={0.16}
        segments={14}
        color={PALETTE.iron}
        finish="iron"
      />
      {/* White enamel inside the shade — the cue that it is a lamp, not a cone. */}
      <Cylinder
        position={[0, height - drop - 0.048, 0]}
        radiusTop={0.185}
        radiusBottom={0.048}
        height={0.15}
        segments={14}
        color={PALETTE.trim}
        finish="ceramic"
        emissive={PALETTE.lampWarm}
        emissiveIntensity={0.32}
        castShadow={false}
      />
      {/* Rolled rim around the shade mouth. */}
      <Cylinder
        position={[0, height - drop - 0.126, 0]}
        radiusTop={0.203}
        radiusBottom={0.197}
        height={0.016}
        segments={14}
        color={shade(PALETTE.iron, 0.16)}
        finish="iron"
        castShadow={false}
      />
      <Sphere
        position={[0, height - drop - 0.16, 0]}
        radius={0.06}
        segments={12}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={2.2}
        finish="ceramic"
        castShadow={false}
      />
      {cast ? (
        <pointLight
          position={[0, height - drop - 0.2, 0]}
          color={PALETTE.lampWarm}
          intensity={1.5}
          distance={4.2}
          decay={2}
        />
      ) : null}
    </group>
  );
}

const surfaces: RoomSurfaces = {
  floor: 'board',
  wall: shade(PALETTE.renderShade, 0.06),
  wainscot: shade(PALETTE.stoneLight, 0.1),
  ceiling: PALETTE.plasterCool,
  grain: 'z',
};

function Kit({ room, locus, detail, immersive }: RoomKitProps) {
  const seed = room.locusId;
  const accent = locus.color;
  const halfWidth = wallDistance(room, 'west');
  const halfDepth = wallDistance(room, 'north');

  const runs = wallRuns(room, SHELF_HEAD, 0.52).filter((run) => !run.open);
  // One bay of shelving per free run, and the bay spans the whole run — so a
  // longer wall gets a longer rack rather than the same rack with a gap at each
  // end. A wider room usually breaks into another run, hence the higher cap.
  const shelfRuns = runs.slice(0, detail === 'low' ? 2 : 5);

  // Floor props stand in the strip in front of the shelving, pushed towards the
  // end of their run so the middle of the room stays clear for the plinth.
  // Drawn from the SHELVED runs, because the standoff below measures from the
  // front of a shelving bay; picking any free run left a stack floating half a
  // metre off a bare wall as soon as the room had more runs than bays.
  const spin = Math.floor(seededUnit(seed, 11) * 4);
  const propRuns = Array.from(
    { length: 4 },
    (_, index) => shelfRuns[(index + spin) % Math.max(1, shelfRuns.length)],
  ).filter((run, index, all): run is Run => Boolean(run) && all.indexOf(run) === index);
  /**
   * Where along a run a floor prop stands. It is slid towards `dir` until it
   * clears the anchor square — derived from the prop's own half-span, not a
   * fixed 0.86 m that only happened to clear a 3.2 m room.
   */
  const lateralAt = (run: Run, halfSpan: number, dir: 1 | -1): number => {
    const want = dir * Math.max(Math.abs(run.center), ANCHOR_HALF + halfSpan + 0.06);
    const min = run.center - run.length / 2 + halfSpan;
    const max = run.center + run.length / 2 - halfSpan;
    if (min > max) return run.center;
    return Math.min(Math.max(want, min), max);
  };
  const spot = (index: number, halfSpan: number, propDepth: number) => {
    const run = propRuns[index];
    if (!run) return null;
    const frame = wallFrame(room, run.side);
    const dir: 1 | -1 = run.center >= 0 ? 1 : -1;
    const lateral = lateralAt(run, halfSpan, dir);
    const other = lateralAt(run, halfSpan, dir === 1 ? -1 : 1);
    return {
      frame,
      lateral,
      /** Second station at the far end of the same run, once the wall is long
          enough for two stacks that do not touch. */
      far: Math.abs(other - lateral) > halfSpan * 2 + 0.3 ? other : null,
      // Hard against the front of the shelving, whatever the room depth is.
      standoff: SHELF_DEPTH + 0.06 + propDepth / 2,
      /** Half-extent of the clear floor along this run's own axis. A satellite
          slid off the station has to keep its footprint inside this. */
      clear: run.side === 'north' || run.side === 'south' ? halfWidth : halfDepth,
    };
  };

  const crates = spot(0, 0.4, 0.56);
  const sheet = spot(1, 0.48, 0.68);
  const tools = spot(2, 0.36, 0.52);
  const barrel = spot(3, 0.32, 0.56);

  /**
   * Where the rope lies. The far station when the run has one; otherwise
   * alongside the chest — but only while the coil's own footprint still lands
   * inside the room. On a pocket too short for that it takes the same 0.62 m
   * on the standoff axis instead, which always has the depth to spare: the
   * lateral offset used to send it straight through the wall behind it.
   */
  const ropeBeside = sheet ? sheet.lateral + 0.62 : 0;
  const rope: Vec3 | null = !sheet
    ? null
    : sheet.far !== null
      ? [sheet.far, 0, sheet.standoff - 0.14]
      : Math.abs(ropeBeside) + ROPE_REACH <= sheet.clear
        ? [ropeBeside, 0, sheet.standoff - 0.14]
        : [sheet.lateral, 0, sheet.standoff + 0.62];

  /**
   * The one pocket the shelving passed over. The bays take the longest runs, so
   * what is left is the stretch beside a doorway or a window that was shorter
   * than the rest — the piece of wall a walker turns round to and finds bare
   * render at eye height. Most stores free exactly one of these, which is why
   * the board and the rail share it instead of taking a wall each: two props on
   * two different walls would read as two props, not as one place where the
   * stock gets written up.
   */
  const station = runs[shelfRuns.length] ?? null;
  const usable = station ? station.length - 0.18 : 0;
  const boardWidth = Math.min(0.72, usable * 0.6);
  const boardGap = Math.min(0.16, usable * 0.08);
  const railWidth = Math.min(0.52, usable - boardWidth - boardGap);
  const stationSpan = boardWidth + boardGap + railWidth;
  const stationFrame = station ? wallFrame(room, station.side) : null;
  /**
   * Hung heights. A walker's eye is at 1.52 m, so the board's centre sits just
   * under it and the rail just over. Both are pulled down in a lower room so
   * they stay under the picture rail the shell draws for itself.
   */
  const boardY = Math.min(1.4, room.size.height - 0.72);
  const railY = Math.min(1.74, room.size.height - 0.56);

  /**
   * The scale rides the second bay rather than a wall, because in a store that
   * is filled to the walls the only empty band left is the one above the rack
   * heads. The first bay already carries the crown crate; it is sent to the end
   * of its run nearest the wall's midpoint, which is the end furthest from the
   * corner stacks and from the bay on the returning wall.
   */
  const scaleBay =
    detail === 'high' && room.size.height > SHELF_HEAD + 0.5 ? (shelfRuns[1] ?? null) : null;
  const scaleAt = scaleBay ? -Math.sign(scaleBay.center || 1) * (scaleBay.length / 2 - 0.26) : 0;

  return (
    <group>
      {shelfRuns.map((run, index) => {
        const frame = wallFrame(room, run.side);
        return (
          <group
            key={`${run.side}-${index}`}
            position={frame.position}
            rotation={[0, frame.rotationY, 0]}
          >
            <group position={[run.center, 0, SHELF_DEPTH / 2 + 0.02]}>
              <Shelving
                run={run}
                seed={`${seed}-shelf-${index}`}
                accent={accent}
                detail={detail}
                immersive={immersive}
                crown={index === 0}
              />
              {run === scaleBay && run.length > 0.72 ? (
                <group position={[scaleAt, 0, 0]}>
                  <RackScale immersive={immersive} />
                </group>
              ) : null}
            </group>
          </group>
        );
      })}

      {crates ? (
        <group position={crates.frame.position} rotation={[0, crates.frame.rotationY, 0]}>
          <group
            position={[crates.lateral, 0, crates.standoff]}
            rotation={[0, seededRange(seed, 12, -0.3, 0.3), 0]}
          >
            <Pallet
              position={[0, 0, 0]}
              width={0.8}
              depth={0.56}
              seed={`${seed}-pallet`}
              detail={detail}
            />
            <Crate
              position={[0, 0.262, 0]}
              size={[0.68, 0.34, 0.5]}
              tone={PALETTE.oak}
              detail={detail}
            />
            <Crate
              position={[0.02, 0.582, -0.02]}
              rotationY={0.14}
              size={[0.6, 0.3, 0.46]}
              tone={PALETTE.oakLight}
              stencil={accent}
              detail={detail}
            />
            {detail === 'high' ? (
              <>
                <Crate
                  position={[-0.03, 0.832, 0.03]}
                  rotationY={-0.2}
                  size={[0.5, 0.2, 0.4]}
                  tone={PALETTE.oakPale}
                  lid
                  detail={detail}
                />
                {/* On the room side of the pallet. A fixed +0.62 m put it past
                    the end of the run and out through the wall whenever the
                    stack was already slid into the corner, which is where a
                    run whose midpoint is off-centre puts it. */}
                <Carton
                  position={[-Math.sign(crates.lateral || 1) * 0.62, 0.14, 0.1]}
                  rotationY={-0.3}
                  size={[0.32, 0.28, 0.28]}
                  tone={PALETTE.render}
                  detail={detail}
                />
              </>
            ) : null}
          </group>
          {/* Second pallet at the other end of the same wall — the floor a
              longer run opens up, rather than one taller stack in the middle. */}
          {crates.far !== null && detail === 'high' ? (
            <>
              <group
                position={[crates.far, 0, crates.standoff]}
                rotation={[0, seededRange(seed, 14, -0.24, 0.24), 0]}
              >
                <Pallet
                  position={[0, 0, 0]}
                  width={0.74}
                  depth={0.54}
                  seed={`${seed}-pallet-b`}
                  detail={detail}
                />
                <Carton
                  position={[-0.08, 0.245, 0]}
                  rotationY={-0.1}
                  size={[0.5, 0.32, 0.44]}
                  tone={PALETTE.render}
                  detail={detail}
                />
                <Crate
                  position={[0.02, 0.545, -0.02]}
                  rotationY={0.22}
                  size={[0.46, 0.28, 0.4]}
                  tone={PALETTE.oakPale}
                  stencil={accent}
                  lid
                  detail={detail}
                />
              </group>
              <Sack
                position={[
                  crates.far - Math.sign(crates.far || 1) * 0.52,
                  0,
                  crates.standoff + 0.04,
                ]}
                scale={0.82}
                seed={`${seed}-pallet-sack`}
                detail={detail}
              />
            </>
          ) : null}
        </group>
      ) : null}

      {sheet ? (
        <group position={sheet.frame.position} rotation={[0, sheet.frame.rotationY, 0]}>
          <DustSheet
            position={[sheet.lateral, 0, sheet.standoff]}
            rotationY={seededRange(seed, 21, -0.24, 0.24)}
            detail={detail}
          />
          {detail === 'high' && rope ? (
            <RopeCoil position={rope} rotationY={seededRange(seed, 22, 0, 1.2)} detail={detail} />
          ) : null}
        </group>
      ) : null}

      {tools ? (
        <group position={tools.frame.position} rotation={[0, tools.frame.rotationY, 0]}>
          <StepStool
            position={[tools.lateral, 0, tools.standoff]}
            rotationY={seededRange(seed, 31, -0.4, 0.4)}
          />
          {detail === 'high' ? (
            <>
              <Broom
                position={[tools.lateral - 0.44, 0, tools.standoff - 0.22]}
                rotationY={seededRange(seed, 32, -0.5, 0.5)}
                detail={detail}
              />
              <Sack
                position={[tools.lateral + 0.44, 0, tools.standoff - 0.06]}
                scale={0.95}
                seed={`${seed}-sack`}
                detail={detail}
              />
              {/* Sacks slumped against the shelving at the other end. */}
              {tools.far !== null ? (
                <>
                  <Sack
                    position={[tools.far, 0, tools.standoff]}
                    scale={1.02}
                    seed={`${seed}-sack-b`}
                    detail={detail}
                  />
                  <Sack
                    position={[
                      tools.far - Math.sign(tools.far || 1) * 0.36,
                      0,
                      tools.standoff - 0.12,
                    ]}
                    scale={0.88}
                    seed={`${seed}-sack-c`}
                    detail={detail}
                  />
                </>
              ) : null}
            </>
          ) : null}
        </group>
      ) : null}

      {barrel && detail !== 'low' ? (
        <group position={barrel.frame.position} rotation={[0, barrel.frame.rotationY, 0]}>
          <Barrel position={[barrel.lateral, 0, barrel.standoff]} detail={detail} />
          <Crate
            position={[barrel.lateral + 0.02, 0.862, barrel.standoff]}
            rotationY={0.3}
            size={[0.36, 0.24, 0.3]}
            tone={PALETTE.oakPale}
            detail={detail}
          />
          <Tin
            /* Stood on the room side of the barrel, so it never lands past the
               end of the run when the barrel is already in the corner. */
            position={[
              barrel.lateral - Math.sign(barrel.lateral || 1) * 0.42,
              0,
              barrel.standoff - 0.08,
            ]}
            radius={0.1}
            height={0.26}
            label={accent}
            immersive={immersive}
          />
          {barrel.far !== null && detail === 'high' ? (
            <>
              <Barrel position={[barrel.far, 0, barrel.standoff]} detail={detail} />
              <Crate
                position={[
                  barrel.far - Math.sign(barrel.far || 1) * 0.44,
                  0.14,
                  barrel.standoff - 0.04,
                ]}
                rotationY={seededRange(seed, 37, -0.3, 0.3)}
                size={[0.5, 0.28, 0.42]}
                tone={PALETTE.oak}
                detail={detail}
              />
            </>
          ) : null}
        </group>
      ) : null}

      {station && stationFrame && boardWidth > 0.34 ? (
        <group position={stationFrame.position} rotation={[0, stationFrame.rotationY, 0]}>
          <group position={[station.center - stationSpan / 2 + boardWidth / 2, boardY, 0]}>
            <StockBoard
              width={boardWidth}
              height={boardWidth * 0.68}
              seed={`${seed}-board`}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
          {/* The rail hangs higher than the board so the apron drops past it
              rather than over it, and takes the far side of the pocket. */}
          {railWidth > 0.2 ? (
            <group position={[station.center + stationSpan / 2 - railWidth / 2, railY, 0]}>
              <PegRail
                width={railWidth}
                seed={`${seed}-pegs`}
                accent={accent}
                detail={detail}
                immersive={immersive}
              />
            </group>
          ) : null}
        </group>
      ) : null}

      {/* Bulbs spaced across the floor rather than one over the middle: the
          hang is derived from the room's own half-extents, so a bigger store
          gets a second light instead of a darker one. */}
      <HangingBulb
        position={[(halfWidth - SHELF_DEPTH - 0.24) * 0.9, 0, seededRange(seed, 41, -0.3, 0.3)]}
        height={room.size.height}
        cast={immersive}
      />
      {detail === 'high' && halfDepth - SHELF_DEPTH > 1.0 ? (
        <HangingBulb
          position={[
            -(halfWidth - SHELF_DEPTH - 0.24) * 0.9,
            0,
            -seededRange(seed, 43, 0.4, halfDepth - SHELF_DEPTH - 0.4),
          ]}
          height={room.size.height}
          cast={false}
        />
      ) : null}
    </group>
  );
}

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
