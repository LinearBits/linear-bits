/**
 * Library kit — walls of books.
 *
 * Two walls carry floor-to-ceiling cases: plinth, uprights, shelves, cornice
 * and a seeded run of real books. A book here is a case-bound object, not a
 * tinted box: cloth-covered boards, a proud spine set between the hinge
 * grooves, and a cream text block whose head sits in from the board edges.
 * Runs leave gaps, lean into them and carry the odd stack laid flat.
 *
 * A rolling ladder rides the main case; a wing chair, footstool, terrestrial
 * globe and lamp-lit tripod table fill the floor.
 *
 * The two walls the cases do not take carry the overflow of a working library:
 * a shelf put up on brackets when the cases filled, the barometer on the pier
 * beside it and a coast survey hung on the wall opposite.
 */

import type { ReactElement } from 'react';
import { PALETTE, seededPick, seededRange, seededUnit, shade } from '../materials';
import { Box, Cylinder, Picture, Rug, SoftBox, Sphere, type Vec3 } from '../primitives';
import type { RoomKit, RoomKitModule, RoomSurfaces } from '../types';
import {
  OPPOSITE,
  audienceSide,
  clampX,
  farEnd,
  orderedWalls,
  runsOn,
  type Wall,
} from '../wallPlan';

/* ------------------------------------------------------------------ *
 * Books
 * ------------------------------------------------------------------ */

const CASE_DEPTH = 0.32;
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
const PAGE: readonly string[] = [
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
const CLOTH_TONES: readonly string[] = CLOTH.flatMap((cloth) =>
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
function ShelfBook({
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

function BookCase({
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
function RollingLadder({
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
function FloorPile({ seed, immersive }: { seed: string; immersive: boolean }): ReactElement {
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

/* ------------------------------------------------------------------ *
 * The reading corner
 * ------------------------------------------------------------------ */

/** Turned cabriole-ish leg: a square block at the seat rail, a tapered shaft, a brass toe. */
function TurnedLeg({
  position,
  height,
  top = 0.042,
}: {
  position: Vec3;
  height: number;
  top?: number;
}) {
  const shaft = height - 0.062;
  return (
    <group position={position}>
      <Box
        size={[top * 1.7, 0.055, top * 1.7]}
        position={[0, height - 0.028, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
        castShadow={false}
      />
      <Cylinder
        position={[0, shaft / 2 + 0.028, 0]}
        radiusTop={top}
        radiusBottom={top * 0.6}
        height={shaft}
        segments={8}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Cylinder
        position={[0, 0.014, 0]}
        radiusTop={top * 0.72}
        radiusBottom={top * 0.66}
        height={0.028}
        segments={8}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
    </group>
  );
}

/**
 * Wing chair: turned front legs, a rail'd frame, a welted seat cushion, a
 * buttoned back and scrolled arm fronts.
 */
function WingChair({ accent, immersive }: { accent: string; immersive: boolean }) {
  const body = PALETTE.wool;
  /* Seat 0.45 off the floor, arms 0.24 above that, back top at 1.18. */
  const rail = 0.19;
  const seat = 0.45;
  return (
    <group>
      <TurnedLeg position={[-0.3, 0, 0.28]} height={rail} />
      <TurnedLeg position={[0.3, 0, 0.28]} height={rail} />
      {[-1, 1].map((side) => (
        <Cylinder
          key={`rear${side}`}
          position={[side * 0.3, rail / 2, -0.29]}
          rotation={[-0.09, 0, side * 0.05]}
          radiusTop={0.036}
          radiusBottom={0.026}
          height={rail + 0.02}
          segments={8}
          color={PALETTE.walnut}
          finish="polishedTimber"
        />
      ))}
      {/* Frame rail, showing as a band of timber beneath the upholstery. */}
      <Box
        size={[0.72, 0.06, 0.66]}
        position={[0, rail + 0.02, 0]}
        color={shade(PALETTE.walnut, -0.1)}
        finish="timber"
        castShadow={false}
      />
      <SoftBox
        size={[0.78, 0.12, 0.74]}
        radius={0.04}
        position={[0, 0.29, 0]}
        color={shade(body, -0.08)}
        finish="fabric"
      />
      {/* Loose seat cushion, and the welt piped round its edge. */}
      <SoftBox
        size={[0.62, 0.13, 0.62]}
        radius={0.05}
        position={[0, seat - 0.065, 0.03]}
        color={accent}
        finish="fabric"
      />
      <SoftBox
        size={[0.64, 0.026, 0.64]}
        radius={0.013}
        position={[0, seat - 0.065, 0.03]}
        color={shade(accent, -0.28)}
        finish="fabric"
        castShadow={false}
      />
      {/* Back: the upholstered panel, then a buttoned squab in front of it. */}
      <SoftBox
        size={[0.78, 0.84, 0.18]}
        radius={0.09}
        position={[0, 0.76, -0.29]}
        rotation={[-0.11, 0, 0]}
        color={body}
        finish="fabric"
      />
      <group position={[0, 0.72, -0.21]} rotation={[-0.13, 0, 0]}>
        <SoftBox size={[0.6, 0.62, 0.13]} radius={0.06} color={shade(body, 0.07)} finish="fabric" />
        {immersive
          ? Array.from({ length: 6 }, (_, index) => (
              <Sphere
                key={index}
                position={[-0.15 + (index % 3) * 0.15, -0.13 + Math.floor(index / 3) * 0.2, 0.063]}
                radius={0.019}
                segments={8}
                scale={[1, 1, 0.55]}
                color={shade(body, -0.32)}
                finish="fabric"
                castShadow={false}
              />
            ))
          : null}
      </group>
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Arm, and the scroll rolled over its front. */}
          <SoftBox
            size={[0.18, 0.32, 0.64]}
            radius={0.07}
            position={[side * 0.31, 0.5, -0.01]}
            color={shade(body, 0.05)}
            finish="fabric"
          />
          <Cylinder
            rotation={[0, 0, Math.PI / 2]}
            position={[side * 0.31, 0.6, 0.3]}
            radiusTop={0.085}
            height={0.18}
            segments={12}
            color={shade(body, 0.11)}
            finish="fabric"
          />
          {/* Wing, canted in toward the sitter's head. */}
          <SoftBox
            size={[0.15, 0.48, 0.2]}
            radius={0.07}
            position={[side * 0.32, 0.95, -0.2]}
            rotation={[-0.13, 0, side * 0.17]}
            color={body}
            finish="fabric"
          />
        </group>
      ))}
    </group>
  );
}

function Footstool({ accent }: { accent: string }) {
  return (
    <group>
      {(
        [
          [-0.16, -0.12],
          [0.16, -0.12],
          [-0.16, 0.12],
          [0.16, 0.12],
        ] as [number, number][]
      ).map(([x, z]) => (
        <TurnedLeg key={`${x}:${z}`} position={[x, 0, z]} height={0.19} top={0.03} />
      ))}
      <Box
        size={[0.44, 0.05, 0.34]}
        position={[0, 0.215, 0]}
        color={PALETTE.walnut}
        finish="timber"
        castShadow={false}
      />
      <SoftBox
        size={[0.42, 0.13, 0.32]}
        radius={0.05}
        position={[0, 0.295, 0]}
        color={accent}
        finish="fabric"
      />
      <SoftBox
        size={[0.44, 0.024, 0.34]}
        radius={0.012}
        position={[0, 0.295, 0]}
        color={shade(accent, -0.3)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/**
 * Terrestrial globe: a tilted sphere turning on its axis inside a brass
 * meridian arc, cradled by a timber horizon ring on a splayed tripod.
 */
function Globe({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const radius = 0.19;
  const centre = 0.78;
  const meridian = radius + 0.028;
  const horizon = radius + 0.05;
  const arcCount = detail === 'high' ? (immersive ? 9 : 6) : 0;
  const hoopCount = detail === 'high' ? (immersive ? 14 : 10) : 6;
  const legMid = horizon + 0.03;
  const legLean = 0.1;
  const legTop = centre - 0.02;
  const legHalf = (legTop - 0.03) / 2;
  const splay = legHalf * Math.sin(legLean);
  return (
    <group>
      {/* Three splayed uprights carrying the horizon ring, brass-shod. */}
      {[0, 1, 2].map((index) => {
        const angle = (index / 3) * Math.PI * 2 + 0.5;
        return (
          <group key={index}>
            <Cylinder
              position={[Math.sin(angle) * legMid, (legTop + 0.03) / 2, Math.cos(angle) * legMid]}
              rotation={[-Math.cos(angle) * legLean, 0, Math.sin(angle) * legLean]}
              radiusTop={0.019}
              radiusBottom={0.028}
              height={legTop - 0.03}
              segments={8}
              color={PALETTE.walnut}
              finish="polishedTimber"
            />
            <Cylinder
              position={[
                Math.sin(angle) * (legMid + splay),
                0.019,
                Math.cos(angle) * (legMid + splay),
              ]}
              radiusTop={0.034}
              radiusBottom={0.028}
              height={0.038}
              segments={8}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          </group>
        );
      })}
      {/* Stretchers tying the legs together, and the turned centre finial. */}
      {[0, 1, 2].map((index) => {
        const angle = (index / 3) * Math.PI * 2 + 0.5 + Math.PI / 3;
        const reach = legMid + splay * 0.45;
        return (
          <group key={`tie${index}`} rotation={[0, angle, 0]}>
            <Cylinder
              rotation={[0, 0, Math.PI / 2]}
              position={[0, 0.2, reach * 0.5]}
              radiusTop={0.014}
              height={reach * 1.72}
              segments={6}
              color={shade(PALETTE.walnut, -0.08)}
              finish="polishedTimber"
              castShadow={false}
            />
          </group>
        );
      })}
      {/* Horizon ring — a real annulus of short segments, not a solid disc. */}
      {Array.from({ length: hoopCount }, (_, index) => {
        const angle = (index / hoopCount) * Math.PI * 2;
        const chord = (2 * Math.PI * horizon) / hoopCount + 0.008;
        return (
          <group
            key={`hoop${index}`}
            position={[Math.sin(angle) * horizon, centre, Math.cos(angle) * horizon]}
            rotation={[0, angle, 0]}
          >
            <Box
              size={[chord, 0.02, 0.052]}
              color={PALETTE.oakPale}
              finish="polishedTimber"
              castShadow={false}
            />
            {detail === 'high' ? (
              <Box
                size={[chord, 0.008, 0.06]}
                position={[0, -0.013, 0]}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
            ) : null}
          </group>
        );
      })}
      {/* Everything below turns about the globe's own centre, tilted 23.5°. */}
      <group position={[0, centre, 0]} rotation={[0, 0, 0.41]}>
        <Sphere radius={radius} segments={18} color={PALETTE.glassCool} finish="ceramic" />
        {detail === 'high'
          ? Array.from({ length: immersive ? 5 : 3 }, (_, index) => {
              const lon = seededRange(seed, index * 3, 0, Math.PI * 2);
              const lat = seededRange(seed, index * 3 + 1, -0.9, 0.9);
              const ring = Math.cos(lat) * radius;
              return (
                <Sphere
                  key={index}
                  position={[Math.sin(lon) * ring, Math.sin(lat) * radius, Math.cos(lon) * ring]}
                  radius={seededRange(seed, index * 3 + 2, 0.05, 0.082)}
                  segments={8}
                  scale={[1, 0.62, 1]}
                  color={index % 2 === 0 ? PALETTE.foliage : PALETTE.foliageDeep}
                  finish="ceramic"
                  castShadow={false}
                />
              );
            })
          : null}
        {/* Meridian: a brass half-ring, each segment laid tangent to the arc. */}
        {Array.from({ length: arcCount }, (_, index) => {
          const angle = -Math.PI / 2 + (Math.PI * (index + 0.5)) / arcCount;
          return (
            <Box
              key={`mer${index}`}
              size={[0.012, (Math.PI * meridian) / arcCount + 0.006, 0.018]}
              position={[Math.cos(angle) * meridian, Math.sin(angle) * meridian, 0]}
              rotation={[0, 0, angle]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          );
        })}
        {/* Axis pins through the poles, into the meridian. */}
        {[-1, 1].map((pole) => (
          <Cylinder
            key={pole}
            position={[0, pole * (radius + 0.016), 0]}
            radiusTop={0.009}
            height={0.034}
            segments={6}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
        ))}
      </group>
    </group>
  );
}

/**
 * Tripod table carrying the room's single practical light. The book left on it
 * is the same object the shelves are full of, boards, page block and all.
 */
function SideTable({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const top = 0.62;
  return (
    <group>
      {[0, 1, 2].map((index) => {
        const angle = (index / 3) * Math.PI * 2 + 0.4;
        return (
          <group key={index}>
            <Box
              size={[0.055, 0.09, 0.32]}
              position={[Math.sin(angle) * 0.16, 0.045, Math.cos(angle) * 0.16]}
              rotation={[0, -angle, 0]}
              color={PALETTE.walnut}
              finish="polishedTimber"
            />
            <Cylinder
              position={[Math.sin(angle) * 0.305, 0.045, Math.cos(angle) * 0.305]}
              radiusTop={0.034}
              radiusBottom={0.029}
              height={0.09}
              segments={8}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          </group>
        );
      })}
      {/* Turned column: foot, shaft, knop, cap. */}
      <Cylinder
        position={[0, 0.12, 0]}
        radiusTop={0.055}
        radiusBottom={0.075}
        height={0.14}
        segments={12}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Cylinder
        position={[0, 0.38, 0]}
        radiusTop={0.04}
        radiusBottom={0.052}
        height={0.42}
        segments={12}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Cylinder
        position={[0, 0.28, 0]}
        radiusTop={0.075}
        radiusBottom={0.07}
        height={0.06}
        segments={12}
        color={shade(PALETTE.walnut, 0.1)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Cylinder
        position={[0, top - 0.047, 0]}
        radiusTop={0.1}
        radiusBottom={0.055}
        height={0.07}
        segments={12}
        color={shade(PALETTE.walnut, 0.06)}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Top with a moulded, slightly dished edge. */}
      <Cylinder
        position={[0, top - 0.012, 0]}
        radiusTop={0.285}
        radiusBottom={0.27}
        height={0.02}
        segments={22}
        color={shade(PALETTE.oak, -0.22)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Cylinder
        position={[0, top + 0.008, 0]}
        radiusTop={0.29}
        radiusBottom={0.29}
        height={0.022}
        segments={22}
        color={PALETTE.oakLight}
        finish="polishedTimber"
      />
      {/* Lamp — the room's single practical light. */}
      <group position={[0.05, top + 0.019, -0.02]}>
        <Cylinder
          radiusTop={0.085}
          radiusBottom={0.1}
          height={0.028}
          segments={14}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.035, 0]}
          radiusTop={0.045}
          radiusBottom={0.055}
          height={0.04}
          segments={12}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.16, 0]}
          radiusTop={0.022}
          radiusBottom={0.03}
          height={0.21}
          segments={10}
          color={PALETTE.brass}
          finish="brass"
        />
        <Cylinder
          position={[0, 0.35, 0]}
          radiusTop={0.11}
          radiusBottom={0.16}
          height={0.2}
          segments={16}
          color={PALETTE.linen}
          finish="fabric"
          emissive={PALETTE.lampWarm}
          emissiveIntensity={0.8}
        />
        <Cylinder
          position={[0, 0.451, 0]}
          radiusTop={0.112}
          radiusBottom={0.112}
          height={0.008}
          segments={16}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
        <Sphere
          position={[0, 0.475, 0]}
          radius={0.018}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
        <Sphere
          position={[0, 0.33, 0]}
          radius={0.05}
          segments={10}
          color={PALETTE.lampCore}
          emissive={PALETTE.lampWarm}
          emissiveIntensity={2.2}
          finish="ceramic"
          castShadow={false}
        />
        <pointLight
          position={[0, 0.32, 0]}
          color={PALETTE.lampWarm}
          intensity={1.05}
          distance={3}
          decay={2}
        />
      </group>
      {detail === 'high' ? (
        <group
          position={[-0.13, top + 0.019, 0.1]}
          rotation={[0, seededRange(seed, 9, -0.5, 0.5), 0]}
        >
          {/* Boards, page block, spine — the shelf book, off duty. */}
          <Box
            size={[0.15, 0.026, 0.21]}
            position={[0, 0.017, 0]}
            color={shade(PALETTE.linen, -0.05)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.163, 0.007, 0.222]}
            position={[0, 0.0335, 0]}
            color={PALETTE.leather}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.163, 0.007, 0.222]}
            position={[0, 0.0035, 0]}
            color={PALETTE.leather}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.014, 0.04, 0.222]}
            position={[-0.082, 0.019, 0]}
            color={shade(PALETTE.leather, 0.1)}
            finish="fabric"
            castShadow={false}
          />
          {immersive ? (
            <Box
              size={[0.05, 0.004, 0.012]}
              position={[0.02, 0.038, 0.02]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ) : null}
        </group>
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * The walls between the cases
 * ------------------------------------------------------------------ */

/** Shallow enough that nobody walking the wall catches a shoulder on it. */
const HANG_DEPTH = 0.24;

/* Both of these hang clear above the tallest thing standing in front of them:
   the wing of a chair, which tops out at 1.21. Below that height a side wall
   belongs to the furniture, and anything fixed to it gets walked into. */
const SHELF_HEIGHT = 1.46;
const DIAL_HEIGHT = 1.62;
const CHART_HEIGHT = 1.52;

/**
 * The shelf that goes up when the cases are full: a moulded board carried on
 * two diagonal struts, screwed straight to the plaster with no carcass and no
 * back, so the wall shows through behind the books. It is never filled — a
 * short run at one end, the last volume fallen into the gap because it has
 * nothing to lean on, and bare board after that.
 */
function HangingShelf({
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
function Barometer({ seed, immersive }: { seed: string; immersive: boolean }): ReactElement {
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

/* ------------------------------------------------------------------ */

type Fit = { x: number; width: number };

/** The longest clear stretch of a wall, or null when nothing on it is clear. */
function longestRun(runs: Fit[]): Fit | null {
  return runs.reduce<Fit | null>(
    (best, run) => (best === null || run.width > best.width ? run : best),
    null,
  );
}

const surfaces: RoomSurfaces = {
  floor: 'plank',
  wall: PALETTE.render,
  wainscot: PALETTE.walnutDark,
  ceiling: PALETTE.plaster,
  grain: 'z',
};

const Kit: RoomKit = ({ room, locus, detail, immersive }) => {
  const seed = room.locusId;
  const accent = locus.color;
  const height = Math.min(room.size.height - 0.06, 2.36);
  const ordered = orderedWalls(room);
  const main = ordered[0];
  const facing = ordered.find((wall) => wall.side === OPPOSITE[main.side]) ?? ordered[1];

  // Cases take the WHOLE clear length of their wall. The old fixed ideal of
  // 1.34m stranded one case in the middle of a wall that is now 3.7m long, with
  // bare plaster either side of it; a library is meant to be walls of books.
  const casesOn = (wall: Wall) =>
    runsOn(wall, height, wall.half * 2).map((run) => ({
      ...run,
      x: clampX(wall, run.x, run.width / 2 + 0.07),
    }));
  const mainCases = casesOn(main);
  const facingCases = casesOn(facing);

  const widest = mainCases.reduce<{ x: number; width: number }>(
    (best, run) => (run.width > best.width ? run : best),
    { x: 0, width: 0.9 },
  );
  /* The rail runs the length of the case it serves, stopping short of the
     returns at either end of the wall. */
  const ladderRail = Math.min(widest.width + 0.16, main.half * 2 - 0.24);
  const ladderX = clampX(main, widest.x, ladderRail / 2);

  // The floor divides into two bands running the width of the room, between the
  // cases on the end walls and the walk that crosses the middle past the anchor
  // plinth. Everything free-standing lives in one band or the other.
  const band = Math.max(1.02, main.back - 0.8);
  // The reading end takes the end of the wall away from the cameras, and when
  // its band is the one they look in across, the pair of chairs is one chair:
  // the second stood in the doorway, the first thing in the lens.
  const readingEnd = farEnd(room, main);
  const chairX = readingEnd * (main.half - 0.46);
  const pairOfChairs = facing.side !== audienceSide(room);

  // The two walls the cases do not take. They held nothing at all while the
  // camera only ever looked across the room from one doorway; on foot they are
  // what you turn round into. Both ends of each run into the return of a case,
  // so the stretch of plaster between them is a case-depth shorter than the
  // wall and everything below has to place itself on that, not on the wall.
  // No `chartWall` in a room with a cut-away side — see `orderedWalls`.
  const [shelfWall, chartWall = null] = ordered.filter((wall) => wall !== main && wall !== facing);
  if (!shelfWall) return null;
  const pier = (wall: Wall): Wall => ({
    ...wall,
    half: Math.max(0.3, wall.half - CASE_DEPTH - 0.06),
  });

  const shelfPier = pier(shelfWall);
  /* Ask for the whole pier and then take a shelf's worth of it, rather than
     asking for a shelf's worth: what is left over is what the shelf is free to
     slide along, and on a clear wall that is most of it. */
  const shelfRun = longestRun(runsOn(shelfPier, SHELF_HEIGHT, shelfPier.half * 2));
  const shelfWidth = shelfRun ? Math.min(1.15, shelfRun.width - 0.14) : 0;
  /* Not dead centre: a shelf that went up as an afterthought went up wherever
     there was room, which is to one side of whatever the run is. */
  const shelfX = shelfRun
    ? clampX(
        shelfPier,
        shelfRun.x + ((shelfRun.width - shelfWidth) / 2) * seededRange(seed, 23, -0.9, 0.9),
        shelfWidth / 2 + 0.05,
      )
    : 0;
  /* A pier between a window and a case return is only half a metre wide, and a
     half-metre shelf is still a shelf; below that it reads as a bracket. */
  const shelfFits = shelfRun !== null && shelfWidth >= 0.44;

  /* The barometer takes the pier the shelf left: the clear run furthest from
     it, and the end of that run rather than its middle. */
  const dialRun = runsOn(shelfPier, DIAL_HEIGHT, shelfPier.half * 2).reduce<Fit | null>(
    (far, run) => (far === null || Math.abs(run.x - shelfX) > Math.abs(far.x - shelfX) ? run : far),
    null,
  );
  const dialX = dialRun
    ? clampX(shelfPier, dialRun.x + (dialRun.x < shelfX ? -1 : 1) * (dialRun.width / 2 - 0.2), 0.16)
    : 0;
  const dialFits =
    detail === 'high' &&
    shelfFits &&
    dialRun !== null &&
    Math.abs(dialX - shelfX) > shelfWidth / 2 + 0.28;

  const chartPier = chartWall ? pier(chartWall) : null;
  const chartRun = chartPier
    ? longestRun(runsOn(chartPier, CHART_HEIGHT, chartPier.half * 2))
    : null;
  const chartWidth = chartRun ? Math.min(1.06, chartRun.width - 0.2) : 0;
  const chartHeight = chartWidth * 0.72;
  const chartX = chartRun && chartPier ? clampX(chartPier, chartRun.x, chartWidth / 2 + 0.05) : 0;
  const chartFits = chartRun !== null && chartWidth >= 0.38;
  /* Hung by eye, then dropped if the room is too low to take it at that height. */
  const chartY = Math.min(CHART_HEIGHT, height - chartHeight / 2 - 0.24);

  return (
    <group>
      <Rug
        width={room.size.width - 1.4}
        depth={room.size.depth - 1.4}
        color={shade(accent, -0.24)}
        field={shade(PALETTE.walnutDark, 0.12)}
        position={[0, 0.016, 0]}
      />

      <group rotation={[0, main.yaw, 0]}>
        {mainCases.map((run) => (
          <group key={run.x} position={[run.x, 0, -main.back + CASE_DEPTH / 2]}>
            <BookCase
              width={run.width}
              height={height}
              seed={`${seed}-m${run.x.toFixed(2)}`}
              detail={detail}
              immersive={immersive}
            />
          </group>
        ))}
        <group position={[ladderX, 0, -main.back]}>
          <RollingLadder height={height} rail={ladderRail} immersive={immersive} />
        </group>

        {/* Reading end. Two chairs and the lamp table share the band of floor in
            front of the far cases — one chair alone left the far half of a room
            this size as empty carpet. */}
        <group
          position={[chairX, 0, band]}
          rotation={[0, Math.PI + seededRange(seed, 5, -0.12, 0.12), 0]}
        >
          <WingChair accent={accent} immersive={immersive} />
        </group>
        {pairOfChairs ? (
          <group
            position={[chairX - readingEnd * 1.42, 0, band + 0.02]}
            rotation={[0, Math.PI + seededRange(seed, 15, -0.22, 0.22), 0]}
          >
            <WingChair accent={shade(accent, -0.16)} immersive={immersive} />
          </group>
        ) : null}
        <group position={[chairX - readingEnd * 0.71, 0, band - 0.02]}>
          <SideTable seed={seed} detail={detail} immersive={immersive} />
        </group>
        <group
          position={[chairX - readingEnd * 0.3, 0, band - 0.62]}
          rotation={[0, seededRange(seed, 6, -0.3, 0.3), 0]}
        >
          <Footstool accent={shade(accent, -0.18)} />
        </group>

        {/* The other band, in front of the main cases: globe at one end, the
            books that never made it back onto a shelf at the other. */}
        <group position={[-(main.half - 0.54), 0, -band]}>
          <Globe seed={seed} detail={detail} immersive={immersive} />
        </group>
        <group position={[main.half - 0.72, 0, -band + 0.08]}>
          <FloorPile seed={`${seed}-pileA`} immersive={immersive} />
        </group>
        {detail === 'high' ? (
          <group position={[main.half - 1.26, 0, -band - 0.14]}>
            <FloorPile seed={`${seed}-pileB`} immersive={immersive} />
          </group>
        ) : null}
      </group>

      <group rotation={[0, facing.yaw, 0]}>
        {facingCases.map((run) => (
          <group key={run.x} position={[run.x, 0, -facing.back + CASE_DEPTH / 2]}>
            <BookCase
              width={run.width}
              height={height}
              seed={`${seed}-f${run.x.toFixed(2)}`}
              detail={detail}
              immersive={immersive}
            />
          </group>
        ))}
      </group>

      {shelfFits ? (
        <group rotation={[0, shelfWall.yaw, 0]}>
          <group position={[shelfX, SHELF_HEIGHT, -shelfWall.back + HANG_DEPTH / 2]}>
            <HangingShelf
              width={shelfWidth}
              seed={`${seed}-hang`}
              detail={detail}
              immersive={immersive}
            />
          </group>
          {dialFits ? (
            <group position={[dialX, DIAL_HEIGHT, -shelfWall.back + 0.03]}>
              <Barometer seed={seed} immersive={immersive} />
            </group>
          ) : null}
        </group>
      ) : null}

      {chartFits && chartWall ? (
        <group rotation={[0, chartWall.yaw, 0]}>
          <Picture
            width={chartWidth}
            height={chartHeight}
            position={[chartX, chartY, -chartWall.back + 0.04]}
            frame={PALETTE.walnutDark}
            mat={shade(PALETTE.linen, -0.05)}
          >
            {detail === 'high' ? (
              <>
                {/* A coast survey: the sea laid in flat, the land standing off
                    it, and the cartouche in the corner the engraver signed. */}
                <Box
                  size={[chartWidth * 0.78, chartHeight * 0.72, 0.008]}
                  color={shade(PALETTE.glassCool, -0.36)}
                  finish="paintedTrim"
                  castShadow={false}
                />
                <Box
                  size={[chartWidth * 0.46, chartHeight * 0.38, 0.01]}
                  position={[-chartWidth * 0.11, chartHeight * 0.12, 0.005]}
                  color={shade(PALETTE.oakPale, 0.14)}
                  finish="paintedTrim"
                  castShadow={false}
                />
                <Box
                  size={[chartWidth * 0.2, chartHeight * 0.11, 0.012]}
                  position={[chartWidth * 0.25, -chartHeight * 0.22, 0.007]}
                  color={PALETTE.linen}
                  finish="paintedTrim"
                  castShadow={false}
                />
              </>
            ) : null}
          </Picture>
        </group>
      ) : null}
    </group>
  );
};

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
