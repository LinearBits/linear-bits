import type { ReactElement } from 'react';
import { PALETTE, seededPick, seededRange, seededUnit, shade } from '../../materials';
import { Box, Cylinder } from '../../primitives';

/* ------------------------------------------------------------------ *
 * Books
 * ------------------------------------------------------------------ */

export const CASE_DEPTH = 0.32;

/** Where the spines line up: just inside the front edge of the shelf. */
const SPINE_PLANE = CASE_DEPTH / 2 - 0.018;

/** Binding cloths and leathers — everything derived from the house palette. */
const CLOTH: readonly string[] = [
  PALETTE.leather,
  shade(PALETTE.brick, -0.1),
  shade(PALETTE.brick, 0.12),
  shade(PALETTE.wool, -0.2),
  shade(PALETTE.wool, 0.08),
  PALETTE.walnutDark,
  shade(PALETTE.walnut, -0.05),
  shade(PALETTE.stone, -0.14),
  PALETTE.oak,
  shade(PALETTE.ebony, 0.14),
];

/** Paper: laid cream through to foxed bone. */
export const PAGE: readonly string[] = [
  PALETTE.linen,
  shade(PALETTE.linen, -0.11),
  shade(PALETTE.trim, -0.07),
  shade(PALETTE.oakPale, 0.34),
];

/**
 * The bindings as a FIXED palette, three shades deep.
 *
 * Every spine used to be `shade(seededPick(CLOTH), seededRange(-0.13, 0.13))`,
 * and continuous jitter over ten cloths minted 154 distinct tones in this one
 * room. `StaticBatch` buckets on `material.uuid`, so each of those was a
 * draw-call floor: 1,103 meshes collapsed to 195 draws, and most of the tail
 * served a single book. Quantising the jitter up front — the same three steps
 * for every cloth, chosen from rather than applied — keeps a shelf reading as
 * assorted while giving the batcher thirty buckets instead of a hundred and
 * fifty. No eye reads the difference between a 4% step and a 5% one; a
 * profiler reads the difference between 195 draws and 70.
 */
export const CLOTH_TONES: readonly string[] = CLOTH.flatMap((cloth) =>
  [-0.08, 0.08].map((amount) => shade(cloth, amount)),
);

/** Same treatment for the text block, which varies far less to begin with. */
const PAGE_TONES: readonly string[] = PAGE.flatMap((page) =>
  [-0.05, 0.03].map((amount) => shade(page, amount)),
);

/**
 * One hardback stood on a shelf, origin at the base of the spine.
 *
 * Parts, in the order the eye picks them up:
 *   1. the cloth-covered boards, wrapped as one case
 *   2. the text block, cream, its head set in from the board edges
 *   3. the spine, proud of the boards with a hinge groove either side
 *   4. a gilt label on roughly a quarter of them
 */
export function ShelfBook({
  width,
  height,
  depth,
  tone,
  page,
  immersive,
  seed,
  salt,
}: {
  width: number;
  height: number;
  depth: number;
  tone: string;
  page: string;
  immersive: boolean;
  seed: string;
  salt: number;
}): ReactElement {
  const dressing = seededUnit(seed, salt);
  return (
    <group>
      <Box
        size={[width, height, depth]}
        position={[0, height / 2, 0]}
        color={tone}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[width - 0.008, 0.018, depth - 0.018]}
        position={[0, height - 0.008, -0.006]}
        color={page}
        finish="fabric"
        castShadow={false}
      />
      {immersive ? (
        <Box
          size={[width - 0.007, height - 0.007, 0.015]}
          position={[0, height / 2, depth / 2 + 0.005]}
          color={shade(tone, 0.1)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
      {immersive && dressing > 0.74 ? (
        <Box
          size={[Math.max(0.008, width - 0.016), 0.046, 0.006]}
          position={[0, height * 0.7, depth / 2 + 0.014]}
          color={dressing > 0.9 ? PALETTE.brass : PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/**
 * Books laid flat, spines to one side, so the fore-edge faces the room: a
 * cream page block sandwiched between two overhanging boards.
 */
function FlatStack({
  seed,
  span,
  x,
  base,
  immersive,
}: {
  seed: string;
  span: number;
  x: number;
  base: number;
  immersive: boolean;
}): ReactElement {
  const count = immersive ? 3 : 2;
  const nodes: ReactElement[] = [];
  let y = 0;
  for (let index = 0; index < count; index += 1) {
    const salt = index * 9 + 1;
    const thickness = seededRange(seed, salt, 0.034, 0.054);
    const sw = span * seededRange(seed, salt + 1, 0.8, 1);
    const sd = seededRange(seed, salt + 2, 0.15, 0.2);
    const tone = seededPick(seed, salt + 3, CLOTH_TONES);
    const page = seededPick(seed, salt + 5, PAGE);
    const block = thickness - 0.006;
    nodes.push(
      <group
        key={index}
        position={[
          seededRange(seed, salt + 6, -0.008, 0.008),
          y,
          seededRange(seed, salt + 7, -0.012, 0.012),
        ]}
        rotation={[0, seededRange(seed, salt + 8, -0.14, 0.14), 0]}
      >
        <Box
          size={[sw - 0.013, block, sd - 0.013]}
          position={[0, block / 2, 0]}
          color={page}
          finish="fabric"
          castShadow={false}
        />
        <Box
          size={[sw, 0.007, sd]}
          position={[0, thickness - 0.0035, 0]}
          color={tone}
          finish="fabric"
          castShadow={false}
        />
        {immersive ? (
          <Box
            size={[0.011, thickness, sd]}
            position={[-sw / 2 + 0.0055, thickness / 2, 0]}
            color={shade(tone, 0.08)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
      </group>,
    );
    y += thickness;
  }
  return <group position={[x, base, SPINE_PLANE - 0.1]}>{nodes}</group>;
}

type Placed = {
  x: number;
  w: number;
  h: number;
  d: number;
  tone: string;
  page: string;
  lean: number;
  proud: number;
};

/**
 * One shelf of one bay. Never a full, even row: the run stops short, the last
 * volume or two lean into the gap, one book sits proud of the shelf edge and
 * a short stack sometimes lies flat in the leftover.
 */
function ShelfRun({
  seed,
  width,
  base,
  clear,
  detail,
  immersive,
}: {
  seed: string;
  width: number;
  base: number;
  clear: number;
  detail: 'low' | 'high';
  immersive: boolean;
}): ReactElement {
  const left = -width / 2;
  const right = width / 2;
  const nodes: ReactElement[] = [];

  if (detail === 'low') {
    // Grouped blocks, never one slab: parcels of differing height, depth and
    // tone with gaps between them still read as books in silhouette. The count
    // follows the shelf: a fixed three left a wide bay two thirds empty.
    const parcels = Math.max(3, Math.min(9, Math.round(width / 0.24)));
    let cursor = left + 0.012;
    for (let index = 0; index < parcels; index += 1) {
      const remaining = right - 0.012 - cursor;
      if (remaining < 0.05) break;
      const block = Math.min(
        remaining,
        Math.max(0.05, (remaining / (parcels - index)) * seededRange(seed, index + 1, 0.68, 1)),
      );
      const tall = clear * seededRange(seed, index + 21, 0.56, 0.94);
      const deep = seededRange(seed, index + 41, 0.15, 0.21);
      nodes.push(
        <Box
          key={`blk${index}`}
          size={[block, tall, deep]}
          position={[cursor + block / 2, base + tall / 2, SPINE_PLANE - deep / 2]}
          color={seededPick(seed, index + 61, CLOTH_TONES)}
          finish="fabric"
          castShadow={false}
        />,
      );
      cursor += block + seededRange(seed, index + 101, 0.008, 0.034);
    }
    return <group>{nodes}</group>;
  }

  // How many volumes it takes to fill THIS shelf, not a fixed eight: a book is
  // ~55mm on the spine, so a wide bay needs proportionally more of them or the
  // run stops half way along and the rest of the shelf reads as bare timber.
  const maxBooks = Math.max(4, Math.min(30, Math.round(width / (immersive ? 0.062 : 0.078))));
  const roll = seededUnit(seed, 7);
  const stackSpan = Math.min(0.21, width * 0.36);
  const roomForStack = width > 0.36;
  const stackLeft = roomForStack && roll > 0.8;
  const stackRight = roomForStack && !stackLeft && roll > 0.54;

  let cursor = left + seededRange(seed, 8, 0.004, 0.026);
  if (stackLeft) {
    nodes.push(
      <FlatStack
        key="stackL"
        seed={`${seed}-sl`}
        span={stackSpan}
        x={cursor + stackSpan / 2}
        base={base}
        immersive={immersive}
      />,
    );
    cursor += stackSpan + seededRange(seed, 9, 0.016, 0.055);
  }

  const wall = stackRight ? right - stackSpan - 0.035 : right - 0.012;
  const limit = wall - seededRange(seed, 10, 0.004, width * 0.19);

  const books: Placed[] = [];
  while (books.length < maxBooks) {
    const salt = 300 + books.length * 11;
    const w = seededRange(seed, salt, 0.031, 0.078);
    if (cursor + w > limit) break;
    books.push({
      x: cursor + w / 2,
      w,
      h: clear * seededRange(seed, salt + 1, 0.56, 0.94),
      d: seededRange(seed, salt + 2, 0.148, 0.212),
      tone: seededPick(seed, salt + 3, CLOTH_TONES),
      page: seededPick(seed, salt + 5, PAGE_TONES),
      lean: 0,
      proud: 0,
    });
    cursor += w + seededRange(seed, salt + 7, 0.0008, 0.005);
  }

  if (books.length > 0) {
    const gap = wall - cursor;
    if (gap > 0.045) {
      const tip = Math.min(0.24, (gap / Math.max(clear, 0.1)) * 0.8);
      books[books.length - 1]!.lean = -tip;
      if (books.length > 2 && gap > 0.11) books[books.length - 2]!.lean = -tip * 0.45;
    }
    if (seededUnit(seed, 15) > 0.52) {
      const index = Math.min(books.length - 1, Math.floor(seededUnit(seed, 14) * books.length));
      books[index]!.proud = seededRange(seed, 16, 0.015, 0.032);
    }
  }

  for (const [index, book] of books.entries()) {
    // A leaning book turns on the bottom corner it rests on, not its centre.
    const pivot = book.lean > 0 ? -book.w / 2 : book.w / 2;
    nodes.push(
      <group
        key={`bk${index}`}
        position={[book.x + pivot, base, SPINE_PLANE + book.proud - book.d / 2]}
        rotation={[0, 0, book.lean]}
      >
        <group position={[-pivot, 0, 0]}>
          <ShelfBook
            width={book.w}
            height={book.h}
            depth={book.d}
            tone={book.tone}
            page={book.page}
            immersive={immersive}
            seed={seed}
            salt={400 + index * 5}
          />
        </group>
      </group>,
    );
  }

  if (stackRight) {
    nodes.push(
      <FlatStack
        key="stackR"
        seed={`${seed}-sr`}
        span={stackSpan}
        x={right - 0.02 - stackSpan / 2}
        base={base}
        immersive={immersive}
      />,
    );
  }

  return <group>{nodes}</group>;
}

/* ------------------------------------------------------------------ *
 * Shelving
 * ------------------------------------------------------------------ */

export function BookCase({
  width,
  height,
  seed,
  detail,
  immersive,
}: {
  width: number;
  height: number;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const plinth = 0.14;
  const cornice = 0.16;
  const inner = height - plinth - cornice;
  const shelfCount = Math.max(4, Math.round(inner / 0.4));
  const pitch = inner / shelfCount;
  /* One upright roughly every 0.9m, so a case that now runs a whole wall is
     divided into real bays instead of two enormous unsupported spans. */
  const bays = Math.max(1, Math.round(width / 0.92));
  const bayWidth = (width - 0.05 * (bays + 1)) / bays;
  return (
    <group>
      <Box
        size={[width, plinth, CASE_DEPTH]}
        position={[0, plinth / 2, 0]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      <Box
        size={[width + 0.04, 0.03, CASE_DEPTH + 0.03]}
        position={[0, plinth, 0.015]}
        color={PALETTE.walnut}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[width, inner, 0.035]}
        position={[0, plinth + inner / 2, -CASE_DEPTH / 2 + 0.018]}
        color={shade(PALETTE.walnutDark, 0.08)}
        finish="timber"
        castShadow={false}
      />
      {Array.from({ length: bays + 1 }, (_, index) => (
        <Box
          key={`upright${index}`}
          size={[0.05, inner, CASE_DEPTH]}
          position={[-width / 2 + 0.025 + index * (bayWidth + 0.05), plinth + inner / 2, 0]}
          color={PALETTE.walnut}
          finish="timber"
        />
      ))}
      {Array.from({ length: shelfCount }, (_, index) => {
        const y = plinth + pitch * (index + 1);
        return (
          <group key={`shelf${index}`}>
            <Box
              size={[width - 0.06, 0.035, CASE_DEPTH - 0.02]}
              position={[0, y, 0.01]}
              color={PALETTE.walnut}
              finish="timber"
              castShadow={false}
            />
            <Box
              size={[width - 0.06, 0.014, 0.02]}
              position={[0, y - 0.024, CASE_DEPTH / 2 - 0.01]}
              color={shade(PALETTE.walnut, -0.2)}
              finish="timber"
              castShadow={false}
            />
          </group>
        );
      })}
      {Array.from({ length: shelfCount }, (_, index) =>
        Array.from({ length: bays }, (_, bay) => {
          const y = plinth + pitch * index + 0.018;
          const x = -width / 2 + 0.05 + bayWidth / 2 + bay * (bayWidth + 0.05);
          return (
            <group key={`books${index}-${bay}`} position={[x, 0, 0]}>
              <ShelfRun
                seed={`${seed}-${index}-${bay}`}
                width={bayWidth - 0.03}
                base={y}
                clear={pitch - 0.05}
                detail={detail}
                immersive={immersive}
              />
            </group>
          );
        }),
      )}
      <Box
        size={[width + 0.1, cornice - 0.05, CASE_DEPTH + 0.06]}
        position={[0, height - cornice / 2 - 0.02, 0.02]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Box
        size={[width + 0.14, 0.04, CASE_DEPTH + 0.1]}
        position={[0, height - 0.02, 0.03]}
        color={shade(PALETTE.walnut, 0.12)}
        finish="polishedTimber"
        castShadow={false}
      />
      {immersive
        ? Array.from({ length: Math.max(3, Math.round(width / 0.16)) }, (_, index) => {
            const count = Math.max(3, Math.round(width / 0.16));
            return (
              <Box
                key={`dentil${index}`}
                size={[0.06, 0.05, 0.05]}
                position={[
                  -width / 2 + (width * (index + 0.5)) / count,
                  height - 0.15,
                  CASE_DEPTH / 2 + 0.04,
                ]}
                color={shade(PALETTE.walnut, 0.06)}
                finish="polishedTimber"
                castShadow={false}
              />
            );
          })
        : null}
    </group>
  );
}

/**
 * Library ladder: a brass rail bolted to the cornice, two tapered stiles hung
 * from it on hooked hangers, seven rungs and a pair of rubber-shod castors.
 */
export function RollingLadder({
  height,
  rail,
  immersive,
}: {
  height: number;
  rail: number;
  immersive: boolean;
}) {
  const lean = 0.15;
  const rungs = immersive ? 7 : 5;
  const stile = height - 0.2;
  /* Set the foot out far enough that the hangers land on the rail, not in it. */
  const foot = CASE_DEPTH + 0.025 + (height - 0.24) * Math.sin(lean);
  const rise = (stile - 0.5) / (rungs - 1);
  return (
    <group>
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[0, height - 0.28, CASE_DEPTH + 0.05]}
        radiusTop={0.022}
        height={rail}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
      />
      {[-1, 1].map((side) => (
        <group
          key={`bracket${side}`}
          position={[(side * rail) / 2 - side * 0.05, height - 0.28, CASE_DEPTH + 0.02]}
        >
          <Box
            size={[0.03, 0.06, 0.09]}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            rotation={[0, 0, Math.PI / 2]}
            radiusTop={0.032}
            height={0.022}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        </group>
      ))}
      <group rotation={[-lean, 0, 0]} position={[0, 0, foot]}>
        {[-1, 1].map((side) => (
          <group key={side}>
            {/* Stile: a stout lower length and a lighter run above the last rung. */}
            <Box
              size={[0.052, stile * 0.62, 0.05]}
              position={[side * 0.19, (stile * 0.62) / 2 + 0.04, 0]}
              color={PALETTE.oak}
              finish="polishedTimber"
            />
            <Box
              size={[0.044, stile * 0.4, 0.044]}
              position={[side * 0.19, stile * 0.62 + (stile * 0.4) / 2 + 0.02, 0]}
              color={shade(PALETTE.oak, 0.06)}
              finish="polishedTimber"
            />
            <Cylinder
              position={[side * 0.19, 0.026, 0]}
              radiusTop={0.03}
              radiusBottom={0.032}
              height={0.05}
              segments={8}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          </group>
        ))}
        {Array.from({ length: rungs }, (_, index) => (
          <group key={index} position={[0, 0.28 + index * rise, 0]}>
            <Cylinder
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.021}
              radiusBottom={0.019}
              height={0.38}
              segments={8}
              color={PALETTE.oakLight}
              finish="polishedTimber"
              castShadow={false}
            />
            {immersive
              ? [-1, 1].map((side) => (
                  <Cylinder
                    key={side}
                    rotation={[0, 0, Math.PI / 2]}
                    position={[side * 0.17, 0, 0]}
                    radiusTop={0.026}
                    height={0.014}
                    segments={8}
                    color={shade(PALETTE.oak, -0.12)}
                    finish="polishedTimber"
                    castShadow={false}
                  />
                ))
              : null}
          </group>
        ))}
        {[-1, 1].map((side) => (
          <Cylinder
            key={`wheel${side}`}
            rotation={[0, 0, Math.PI / 2]}
            position={[side * 0.19, 0.06, 0]}
            radiusTop={0.06}
            radiusBottom={0.06}
            height={0.035}
            segments={12}
            color={PALETTE.iron}
            finish="iron"
          />
        ))}
        {[-1, 1].map((side) => (
          <group key={`hook${side}`} position={[side * 0.19, height - 0.26, 0]}>
            <Box
              size={[0.05, 0.12, 0.14]}
              position={[0, 0, 0.02]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Box
              size={[0.036, 0.05, 0.05]}
              position={[0, 0.055, 0.06]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            {immersive ? (
              <Cylinder
                rotation={[0, 0, Math.PI / 2]}
                position={[side * -0.028, 0.02, 0.05]}
                radiusTop={0.032}
                height={0.022}
                segments={10}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
            ) : null}
          </group>
        ))}
      </group>
    </group>
  );
}

/**
 * The overflow: volumes stacked straight onto the floor beside the shelves,
 * each with its boards, its page block and its spine, the top two slewed off
 * square. A library that has run out of shelf is the most honest thing in it.
 */
export function FloorPile({ seed, immersive }: { seed: string; immersive: boolean }): ReactElement {
  const count = immersive ? 7 : 5;
  const nodes: ReactElement[] = [];
  let y = 0;
  for (let index = 0; index < count; index += 1) {
    const salt = index * 9 + 3;
    const thickness = seededRange(seed, salt, 0.038, 0.062);
    const span = seededRange(seed, salt + 1, 0.2, 0.27);
    const deep = seededRange(seed, salt + 2, 0.15, 0.21);
    const tone = seededPick(seed, salt + 3, CLOTH_TONES);
    const page = seededPick(seed, salt + 5, PAGE);
    const block = thickness - 0.008;
    nodes.push(
      <group
        key={index}
        position={[
          seededRange(seed, salt + 6, -0.02, 0.02),
          y,
          seededRange(seed, salt + 7, -0.02, 0.02),
        ]}
        rotation={[0, seededRange(seed, salt + 8, -0.34, 0.34), 0]}
      >
        <Box
          size={[span - 0.016, block, deep - 0.016]}
          position={[0, block / 2, 0]}
          color={page}
          finish="fabric"
          castShadow={false}
        />
        <Box
          size={[span, 0.008, deep]}
          position={[0, thickness - 0.004, 0]}
          color={tone}
          finish="fabric"
          castShadow={false}
        />
        <Box
          size={[span, 0.008, deep]}
          position={[0, 0.004, 0]}
          color={tone}
          finish="fabric"
          castShadow={false}
        />
        <Box
          size={[0.013, thickness, deep]}
          position={[-span / 2 + 0.0065, thickness / 2, 0]}
          color={shade(tone, 0.1)}
          finish="fabric"
          castShadow={false}
        />
      </group>,
    );
    y += thickness;
  }
  return <group>{nodes}</group>;
}
