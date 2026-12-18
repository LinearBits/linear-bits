import { PALETTE, seededPick, seededRange, seededUnit, shade } from '../../materials';
import { Box, Cylinder, Sphere, type Vec3 } from '../../primitives';
import type { RoomDetail } from '../../types';
import type { Run } from '../../wallPlan';

/** Depth of the wall shelving; floor props stand clear of it. */
export const SHELF_DEPTH = 0.38;

/**
 * Head height of a shelving bay. Anything hung on a wall has to find a pocket
 * the bays did not take, and anything standing above them starts here.
 */
export const SHELF_HEAD = 1.86;

const TIMBER_TONES = [
  PALETTE.oakPale,
  PALETTE.oakLight,
  PALETTE.oak,
  shade(PALETTE.oak, -0.12),
] as const;

const CARTON_TONES = [PALETTE.render, shade(PALETTE.render, -0.1), PALETTE.oakPale] as const;

/** Cream of a cut page block — the cue that turns a coloured box into a book. */
export const PAGE = shade(PALETTE.linen, 0.08);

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
export function Crate({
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
export function Tin({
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
export function Carton({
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
export function Sack({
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
export function Shelving({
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
