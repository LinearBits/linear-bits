/**
 * Lounge kit — the room you sit down in.
 *
 * Sofa against the best wall, a fireplace with a proper mantel and fender on
 * the next one, an armchair turned in toward the middle of the room, a low
 * bookcase, a lamp in the corner and pictures on the remaining wall. A pair of
 * wall lights over the sofa and a hanging shelf beside the doorway, because a
 * room that is walked round rather than looked into has no wall behind you.
 *
 * Everything here is modelled as the parts a real object has — a book is a
 * cloth spine, two cover boards and a cream page block; a sofa is a frame with
 * loose cushions and piped seams — because a single tinted box never reads as
 * the thing it is meant to be.
 */

import type { ReactElement } from 'react';
import { PALETTE, seededPick, seededRange, seededUnit, shade } from '../materials';
import { Box, Cylinder, Picture, Rug, SoftBox, Sphere } from '../primitives';
import type { RoomDetail, RoomKit, RoomKitModule, RoomSurfaces } from '../types';
import { overhead, splitOn } from '../layout';
import {
  OPPOSITE,
  WALL_INSET,
  blockedHalf,
  clampX,
  fitOn,
  audienceSide,
  farEnd,
  nearEnd,
  orderedWalls,
  type Wall,
} from '../layout';

/* ------------------------------------------------------------------ *
 * Wall solver — placements peculiar to this room. Everything general
 * about walls lives in ./wallPlan.
 * ------------------------------------------------------------------ */

/** Two things flanking the middle of one wall — the pictures on the gallery wall. */
function pairOn(wall: Wall, height: number, apart: number): [number, number] {
  const blocked = blockedHalf(wall, height);
  const offset =
    blocked < 0.02 ? apart / 2 : blocked + Math.min(apart / 2, (wall.half - blocked) / 2);
  return [-offset, offset];
}

/* ------------------------------------------------------------------ *
 * Books
 *
 * The single most important cue in this whole kit: a cream page block set
 * inside two cover boards, with a cloth spine standing proud of them. Four
 * meshes, and the eye stops seeing a coloured brick.
 * ------------------------------------------------------------------ */

/** Bone-coloured paper — the page block, and the page caps at low detail. */
const PAGE = shade(PALETTE.linen, -0.06);

/** Binding cloths that sit inside the house palette. */
const CLOTHS = [
  PALETTE.leather,
  PALETTE.walnut,
  PALETTE.walnutDark,
  PALETTE.brick,
  PALETTE.wool,
  PALETTE.foliageDeep,
  PALETTE.stone,
] as const;

/**
 * The bindings as a FIXED ladder rather than a base colour plus jitter.
 *
 * `shade(seededPick(CLOTHS), seededRange(-0.14, 0.16))` reads as pleasant
 * variety and costs a fortune: the room minted 76 distinct fabric tones for 352
 * meshes, and `StaticBatch` buckets on `material.uuid`, so most of that tail was
 * one draw call serving one book board. Two steps per cloth is still an
 * assorted shelf — every book here also darkens its own boards and lightens its
 * own bands off this tone, so the eye sees three shades of each anyway — and it
 * hands the batcher fourteen buckets to start from instead of forty-nine.
 */
const CLOTH_TONES: readonly string[] = CLOTHS.flatMap((cloth) =>
  [-0.09, 0.07].map((amount) => shade(cloth, amount)),
);

const BOARD = 0.0035;

/**
 * One hardback, drawn about its own centre so it can stand, lean or lie flat.
 * Local +z is the spine, local +y the head of the book.
 */
function Book({
  thickness,
  height,
  depth,
  cloth,
  bands = false,
}: {
  thickness: number;
  height: number;
  depth: number;
  cloth: string;
  bands?: boolean;
}) {
  const board = shade(cloth, -0.12);
  const pageThickness = Math.max(0.006, thickness - BOARD * 2 - 0.001);
  return (
    <group>
      {/* Cloth spine, standing a little proud of the boards. */}
      <Box
        size={[thickness, height, 0.015]}
        position={[0, 0, depth / 2 - 0.0075]}
        color={cloth}
        finish="fabric"
        castShadow={false}
      />
      {/* Cover boards, a shade darker and square over the page block. */}
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[BOARD, height, depth - 0.015]}
          position={[side * (thickness / 2 - BOARD / 2), 0, -0.0075]}
          color={board}
          finish="fabric"
          castShadow={false}
        />
      ))}
      {/* Page block, inset from every board edge. */}
      <Box
        size={[pageThickness, height - 0.008, depth - 0.02]}
        position={[0, 0, -0.005]}
        color={PAGE}
        finish="fabric"
        castShadow={false}
      />
      {bands
        ? [-0.24, 0.24].map((offset) => (
            <Box
              key={offset}
              size={[thickness + 0.0015, 0.011, 0.006]}
              position={[0, height * offset, depth / 2 - 0.002]}
              color={shade(cloth, 0.26)}
              finish="fabric"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/** A book lying flat, spine outward — for tables and short stacks. */
function FlatBook({
  thickness,
  height,
  depth,
  cloth,
  position,
  yaw,
}: {
  thickness: number;
  height: number;
  depth: number;
  cloth: string;
  position: [number, number, number];
  yaw: number;
}) {
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <group rotation={[0, 0, Math.PI / 2]}>
        <Book thickness={thickness} height={height} depth={depth} cloth={cloth} />
      </group>
    </group>
  );
}

/**
 * A book put down open and face down, tented over its own pages. Nothing else
 * in a sitting room says as plainly that somebody was here a minute ago and
 * means to come back to it.
 */
function OpenBook({ span, depth, cloth }: { span: number; depth: number; cloth: string }) {
  const leaf = span / 2;
  /* Half the covers splay this far off the seat. Any flatter and the thing
     reads as a closed book lying on its face; any steeper and it would fall. */
  const tilt = 0.5;
  const ridge = Math.sin(tilt) * leaf + 0.006;
  return (
    <group>
      {[-1, 1].map((side) => (
        <group
          key={side}
          position={[(side * Math.cos(tilt) * leaf) / 2, ridge - (Math.sin(tilt) * leaf) / 2, 0]}
          rotation={[0, 0, -side * tilt]}
        >
          <Box
            size={[leaf, 0.006, depth]}
            position={[0, 0.005, 0]}
            color={cloth}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[leaf - 0.016, 0.008, depth - 0.012]}
            position={[0, -0.002, 0]}
            color={PAGE}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ))}
      {/* The spine still stands proud, as it does on the shelf. */}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, ridge + 0.003, 0]}
        radiusTop={0.011}
        height={depth}
        segments={8}
        color={cloth}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/**
 * A run of books along a shelf: uneven thicknesses and heights, real gaps, a
 * couple tipped over into the space beside them, one pulled proud of the shelf
 * edge and now and then a few volumes laid flat.
 */
function ShelfBooks({
  seed,
  salt,
  width,
  depth,
  y,
  z,
  tall,
  budget,
  immersive,
}: {
  seed: string;
  salt: number;
  width: number;
  depth: number;
  y: number;
  z: number;
  tall: number;
  budget: number;
  immersive: boolean;
}) {
  const nodes: ReactElement[] = [];
  const right = width / 2 - 0.01;
  let cursor = -width / 2 + 0.012;
  let index = 0;

  while (index < budget && cursor < right - 0.024) {
    // A block of thirty-two per volume. At a stride of nineteen the flat
    // stack's cloth salts (`key + 21…23`) ran past the end of their own block
    // and into the NEXT book's height and spacing, and inside the stack the
    // layers' x and z jitter shared salt 16 — one book's cloth chose the next
    // book's proportions, and a layer's two offsets moved together.
    const key = salt + index * 32;
    const roll = seededUnit(seed, key);
    const cloth = seededPick(seed, key + 5, CLOTH_TONES);

    if (roll > 0.87 && cursor + 0.25 < right) {
      // A few volumes left lying flat, the way they actually end up.
      const long = seededRange(seed, key + 7, 0.2, 0.235);
      const layers = 2 + Math.floor(seededUnit(seed, key + 8) * 2);
      let lift = 0;
      for (let layer = 0; layer < layers; layer += 1) {
        const thick = seededRange(seed, key + 11 + layer, 0.03, 0.046);
        nodes.push(
          <group
            key={`flat-${index}-${layer}`}
            position={[
              cursor + long / 2 + seededRange(seed, key + 15 + layer, -0.007, 0.007),
              y + lift + thick / 2,
              z + seededRange(seed, key + 19 + layer, -0.012, 0.008),
            ]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <Book
              thickness={thick}
              height={long}
              depth={depth}
              cloth={seededPick(seed, key + 23 + layer, CLOTH_TONES)}
            />
          </group>,
        );
        lift += thick;
      }
      cursor += long + seededRange(seed, key + 9, 0.02, 0.06);
      index += 1;
      continue;
    }

    const thick = seededRange(seed, key + 1, 0.028, 0.054);
    if (cursor + thick > right) break;
    const volume = tall * seededRange(seed, key + 2, 0.7, 1);
    const tips = roll > 0.76;
    const proud = roll < 0.09 ? 0.024 : 0;
    nodes.push(
      <group
        key={`up-${index}`}
        position={[cursor + thick / 2, y + (tips ? 0.005 : 0), z + proud]}
        rotation={[0, 0, tips ? -0.17 : 0]}
      >
        <group position={[0, volume / 2, 0]}>
          <Book
            thickness={thick}
            height={volume}
            depth={depth}
            cloth={cloth}
            bands={immersive && roll > 0.55}
          />
        </group>
      </group>,
    );
    cursor += thick + (tips ? volume * 0.18 + 0.018 : seededRange(seed, key + 4, 0.0015, 0.009));
    index += 1;
  }

  return <>{nodes}</>;
}

/**
 * The same shelf at low detail: grouped runs rather than single volumes, but
 * still stepped in height and tone with a cream cap of page tops — never one
 * flat slab.
 */
function ShelfBlocks({
  seed,
  salt,
  width,
  y,
  z,
  tall,
}: {
  seed: string;
  salt: number;
  width: number;
  y: number;
  z: number;
  tall: number;
}) {
  const count = 5;
  const step = width / count;
  return (
    <>
      {Array.from({ length: count }, (_, index) => {
        const runWidth = step * seededRange(seed, salt + index, 0.58, 0.9);
        const runHeight = tall * seededRange(seed, salt + index + 30, 0.64, 1);
        const tone = seededPick(seed, salt + index + 60, CLOTH_TONES);
        const x =
          -width / 2 + step * (index + 0.5) + seededRange(seed, salt + index + 120, -0.012, 0.012);
        return (
          <group key={index} position={[x, y, z]}>
            <Box
              size={[runWidth, runHeight, 0.17]}
              position={[0, runHeight / 2, 0]}
              color={tone}
              finish="fabric"
              castShadow={false}
            />
            <Box
              size={[runWidth - 0.006, 0.012, 0.13]}
              position={[0, runHeight - 0.005, -0.019]}
              color={PAGE}
              finish="fabric"
              castShadow={false}
            />
          </group>
        );
      })}
    </>
  );
}

/* ------------------------------------------------------------------ *
 * Upholstery
 * ------------------------------------------------------------------ */

const SEAT = 0.44;

/** Turned timber feet, tapered, of the kind a sofa or a chair stands on. */
function Feet({
  width,
  depth,
  count = 4,
  height = 0.14,
  color = PALETTE.walnut,
}: {
  width: number;
  depth: number;
  count?: number;
  height?: number;
  color?: string;
}) {
  const rows = [-depth / 2 + 0.1, depth / 2 - 0.1];
  const columns =
    count > 4 ? [-width / 2 + 0.1, 0, width / 2 - 0.1] : [-width / 2 + 0.1, width / 2 - 0.1];
  return (
    <>
      {rows.flatMap((z) =>
        columns.map((x) => (
          <Cylinder
            key={`${x}:${z}`}
            position={[x, height / 2, z]}
            radiusTop={0.036}
            radiusBottom={0.024}
            height={height}
            segments={8}
            color={color}
            finish="polishedTimber"
          />
        )),
      )}
    </>
  );
}

/**
 * Sofa: a frame on turned feet, loose seat cushions with a real gap between
 * them, back cushions that read as separate from the back, rolled arms with a
 * scroll on the front face, and a welt round the base.
 */
function Sofa({
  width,
  accent,
  seed,
  detail,
  immersive,
}: {
  width: number;
  accent: string;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const body = PALETTE.wool;
  const welt = shade(body, -0.3);
  const depth = 0.88;
  const armWidth = 0.19;
  const inner = Math.max(0.44, width - armWidth * 2);
  /* One cushion per ~0.62m of clear seat: a longer sofa gains a third seat
     rather than stretching two of them across the whole frame. */
  const seats = Math.max(1, Math.min(4, Math.round(inner / 0.66)));
  const gap = 0.024;
  const cushionWidth = (inner - gap * (seats + 1)) / seats;
  const seatX = (index: number) =>
    -inner / 2 + gap + cushionWidth / 2 + index * (cushionWidth + gap);
  const deck = 0.3;
  const cushionThickness = SEAT - deck;

  return (
    <group>
      <Feet width={width - 0.06} depth={depth - 0.08} count={width > 1.6 ? 6 : 4} />
      {/* Upholstered base frame, with a welt along the bottom front edge. */}
      <SoftBox
        size={[width, deck - 0.14, depth - 0.03]}
        radius={0.035}
        position={[0, 0.14 + (deck - 0.14) / 2, 0]}
        color={body}
        finish="fabric"
      />
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[0, 0.152, depth / 2 - 0.02]}
        radiusTop={0.009}
        height={width - 0.04}
        segments={6}
        color={welt}
        finish="fabric"
        castShadow={false}
      />
      {/* Back frame, standing behind the loose back cushions. */}
      <SoftBox
        size={[width, 0.6, 0.16]}
        radius={0.05}
        position={[0, 0.56, -depth / 2 + 0.08]}
        color={shade(body, -0.06)}
        finish="fabric"
      />
      {/* Seat cushions — separate, with the gap between them left visible. */}
      {Array.from({ length: seats }, (_, index) => (
        <group key={`seat${index}`}>
          <SoftBox
            size={[cushionWidth, cushionThickness, 0.62]}
            radius={0.05}
            position={[seatX(index), deck + cushionThickness / 2, 0.11]}
            rotation={[0, seededRange(seed, 40 + index, -0.012, 0.012), 0]}
            color={shade(body, 0.09)}
            finish="fabric"
          />
          {detail === 'high' ? (
            <Cylinder
              rotation={[0, 0, Math.PI / 2]}
              position={[seatX(index), deck + cushionThickness / 2, 0.415]}
              radiusTop={0.009}
              height={cushionWidth - 0.02}
              segments={6}
              color={welt}
              finish="fabric"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
      {/* Back cushions, tipped forward off the frame. */}
      {Array.from({ length: seats }, (_, index) => (
        <SoftBox
          key={`back${index}`}
          size={[cushionWidth - 0.01, 0.42, 0.17]}
          radius={0.07}
          position={[seatX(index), 0.66, -depth / 2 + 0.24]}
          rotation={[-0.13, 0, seededRange(seed, 50 + index, -0.03, 0.03)]}
          color={shade(body, 0.03)}
          finish="fabric"
        />
      ))}
      {/* Rolled arms: a panel with a bolster over it and a scroll at the front. */}
      {[-1, 1].map((side) => (
        <group key={`arm${side}`}>
          <SoftBox
            size={[armWidth, 0.36, depth - 0.02]}
            radius={0.045}
            position={[side * (width / 2 - armWidth / 2), 0.32, 0]}
            color={body}
            finish="fabric"
          />
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[side * (width / 2 - armWidth / 2), 0.5, 0]}
            radiusTop={armWidth / 2}
            height={depth - 0.02}
            segments={12}
            color={shade(body, 0.05)}
            finish="fabric"
          />
          {immersive ? (
            <Cylinder
              rotation={[Math.PI / 2, 0, 0]}
              position={[side * (width / 2 - armWidth / 2), 0.5, depth / 2 - 0.014]}
              radiusTop={armWidth / 2 - 0.032}
              height={0.012}
              segments={10}
              color={shade(body, -0.14)}
              finish="fabric"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
      {/* Cushions and a throw over one arm. */}
      <SoftBox
        size={[0.34, 0.34, 0.13]}
        radius={0.07}
        position={[-inner / 2 + 0.22, 0.63, -0.1]}
        rotation={[-0.3, 0.25, 0.18]}
        color={accent}
        finish="fabric"
      />
      {detail === 'high' ? (
        <>
          <SoftBox
            size={[0.31, 0.31, 0.12]}
            radius={0.06}
            position={[inner / 2 - 0.2, 0.61, -0.08]}
            rotation={[-0.26, -0.3, -0.22]}
            color={seededPick(seed, 3, [PALETTE.linen, PALETTE.oakPale])}
            finish="fabric"
          />
          <SoftBox
            size={[0.3, 0.045, 0.6]}
            radius={0.02}
            position={[width / 2 - armWidth / 2 + 0.01, 0.585, -0.02]}
            rotation={[0, 0.05, -0.04]}
            color={shade(accent, -0.24)}
            finish="fabric"
            castShadow={false}
          />
          <SoftBox
            size={[0.055, 0.34, 0.5]}
            radius={0.022}
            position={[width / 2 + 0.02, 0.4, -0.02]}
            rotation={[0, 0.05, 0.03]}
            color={shade(accent, -0.24)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/** Armchair: the sofa's language at one seat — frame, cushion, rolled arms. */
function Armchair({
  seed,
  accent,
  immersive,
}: {
  seed: string;
  accent: string;
  immersive: boolean;
}) {
  const body = PALETTE.leather;
  const welt = shade(body, -0.3);
  const width = 0.78;
  const depth = 0.8;
  const armWidth = 0.17;
  const deck = 0.3;
  const cushionWidth = width - armWidth * 2 - 0.03;
  return (
    <group rotation={[0, seededRange(seed, 21, -0.12, 0.12), 0]}>
      <Feet width={width - 0.06} depth={depth - 0.08} />
      <SoftBox
        size={[width, deck - 0.14, depth - 0.03]}
        radius={0.035}
        position={[0, 0.14 + (deck - 0.14) / 2, 0]}
        color={body}
        finish="fabric"
      />
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[0, 0.152, depth / 2 - 0.02]}
        radiusTop={0.008}
        height={width - 0.04}
        segments={6}
        color={welt}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[width, 0.58, 0.15]}
        radius={0.05}
        position={[0, 0.55, -depth / 2 + 0.075]}
        color={shade(body, -0.08)}
        finish="fabric"
      />
      <SoftBox
        size={[cushionWidth, SEAT - deck, 0.58]}
        radius={0.05}
        position={[0, deck + (SEAT - deck) / 2, 0.08]}
        color={shade(body, 0.11)}
        finish="fabric"
      />
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[0, deck + (SEAT - deck) / 2, 0.365]}
        radiusTop={0.008}
        height={cushionWidth - 0.02}
        segments={6}
        color={welt}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[cushionWidth, 0.4, 0.16]}
        radius={0.07}
        position={[0, 0.65, -depth / 2 + 0.22]}
        rotation={[-0.14, 0, 0]}
        color={shade(body, 0.04)}
        finish="fabric"
      />
      {[-1, 1].map((side) => (
        <group key={side}>
          <SoftBox
            size={[armWidth, 0.34, depth - 0.02]}
            radius={0.045}
            position={[side * (width / 2 - armWidth / 2), 0.31, 0]}
            color={body}
            finish="fabric"
          />
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[side * (width / 2 - armWidth / 2), 0.48, 0]}
            radiusTop={armWidth / 2}
            height={depth - 0.02}
            segments={12}
            color={shade(body, 0.06)}
            finish="fabric"
          />
          {immersive ? (
            <Cylinder
              rotation={[Math.PI / 2, 0, 0]}
              position={[side * (width / 2 - armWidth / 2), 0.48, depth / 2 - 0.014]}
              radiusTop={armWidth / 2 - 0.03}
              height={0.012}
              segments={10}
              color={shade(body, -0.16)}
              finish="fabric"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
      <SoftBox
        size={[0.3, 0.3, 0.11]}
        radius={0.06}
        position={[0.02, 0.6, -0.12]}
        rotation={[-0.34, 0, 0.1]}
        color={accent}
        finish="fabric"
      />
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Table things
 * ------------------------------------------------------------------ */

/** Cup on a saucer: a footed body with a lip, a dark surface and a handle. */
function CupAndSaucer({ accent, immersive }: { accent: string; immersive: boolean }) {
  return (
    <group>
      <Cylinder
        position={[0, 0.003, 0]}
        radiusTop={0.068}
        radiusBottom={0.058}
        height={0.006}
        segments={16}
        color={PALETTE.linen}
        finish="ceramic"
        castShadow={false}
      />
      {/* The well, sunk a touch into the saucer. */}
      <Cylinder
        position={[0, 0.0075, 0]}
        radiusTop={0.05}
        height={0.003}
        segments={16}
        color={shade(PALETTE.linen, -0.12)}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.011, 0]}
        radiusTop={0.027}
        radiusBottom={0.024}
        height={0.005}
        segments={12}
        color={PALETTE.trim}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.045, 0]}
        radiusTop={0.037}
        radiusBottom={0.027}
        height={0.063}
        segments={16}
        color={PALETTE.trim}
        finish="ceramic"
      />
      {/* Rim lip, standing just proud of the body. */}
      <Cylinder
        position={[0, 0.079, 0]}
        radiusTop={0.039}
        radiusBottom={0.037}
        height={0.006}
        segments={16}
        color={PALETTE.linen}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.0785, 0]}
        radiusTop={0.034}
        height={0.004}
        segments={14}
        color={PALETTE.walnutDark}
        finish="ceramic"
        castShadow={false}
      />
      {/* Handle, three short sections making the loop. */}
      <Cylinder
        position={[0.043, 0.036, 0]}
        radiusTop={0.006}
        height={0.03}
        segments={6}
        color={PALETTE.trim}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        rotation={[0, 0, 0.9]}
        position={[0.05, 0.055, 0]}
        radiusTop={0.006}
        height={0.028}
        segments={6}
        color={PALETTE.trim}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        rotation={[0, 0, -0.9]}
        position={[0.05, 0.02, 0]}
        radiusTop={0.006}
        height={0.028}
        segments={6}
        color={PALETTE.trim}
        finish="ceramic"
        castShadow={false}
      />
      {immersive ? (
        <Cylinder
          position={[0, 0.072, 0]}
          radiusTop={0.0375}
          radiusBottom={0.0365}
          height={0.005}
          segments={16}
          color={accent}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** Low table: tapered legs, an apron, a moulded top edge and a lower shelf. */
function CoffeeTable({
  seed,
  accent,
  detail,
  immersive,
}: {
  seed: string;
  accent: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const width = 0.9;
  const depth = 0.5;
  const top = 0.42;
  const legs: [number, number][] = [
    [-width / 2 + 0.07, -depth / 2 + 0.07],
    [width / 2 - 0.07, -depth / 2 + 0.07],
    [-width / 2 + 0.07, depth / 2 - 0.07],
    [width / 2 - 0.07, depth / 2 - 0.07],
  ];
  return (
    <group>
      {legs.map(([x, z]) => (
        <Cylinder
          key={`${x}:${z}`}
          position={[x, 0.175, z]}
          radiusTop={0.032}
          radiusBottom={0.021}
          height={0.35}
          segments={8}
          color={PALETTE.oak}
          finish="polishedTimber"
        />
      ))}
      {/* Lower shelf on stretchers, the way a real one is carried. */}
      <Box
        size={[width - 0.2, 0.022, depth - 0.16]}
        position={[0, 0.15, 0]}
        color={shade(PALETTE.oak, -0.12)}
        finish="timber"
        castShadow={false}
      />
      {/* Apron below the top. */}
      <Box
        size={[width - 0.1, 0.055, depth - 0.1]}
        position={[0, top - 0.062, 0]}
        color={shade(PALETTE.oak, -0.08)}
        finish="timber"
      />
      {/* Top board with a moulded lip standing proud beneath it. */}
      <Box
        size={[width + 0.02, 0.016, depth + 0.02]}
        position={[0, top - 0.032, 0]}
        color={shade(PALETTE.oak, -0.18)}
        finish="polishedTimber"
        castShadow={false}
      />
      <SoftBox
        size={[width, 0.028, depth]}
        radius={0.006}
        position={[0, top - 0.014, 0]}
        color={PALETTE.oakLight}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <>
          <FlatBook
            thickness={0.042}
            height={0.24}
            depth={0.17}
            cloth={PALETTE.leather}
            position={[-0.19, top + 0.021, -0.02]}
            yaw={seededRange(seed, 101, -0.2, 0.2)}
          />
          <FlatBook
            thickness={0.034}
            height={0.22}
            depth={0.155}
            cloth={PALETTE.foliageDeep}
            position={[-0.185, top + 0.059, -0.008]}
            yaw={seededRange(seed, 102, -0.3, 0.3)}
          />
          <FlatBook
            thickness={0.028}
            height={0.2}
            depth={0.145}
            cloth={PALETTE.brick}
            position={[-0.2, top + 0.09, 0.006]}
            yaw={seededRange(seed, 103, -0.35, 0.35)}
          />
          <group position={[0.21, top, 0.03]} rotation={[0, seededRange(seed, 104, -0.5, 0.5), 0]}>
            <CupAndSaucer accent={accent} immersive={immersive} />
          </group>
        </>
      ) : (
        <>
          <FlatBook
            thickness={0.042}
            height={0.24}
            depth={0.17}
            cloth={PALETTE.leather}
            position={[-0.18, top + 0.021, -0.02]}
            yaw={0.14}
          />
          <FlatBook
            thickness={0.034}
            height={0.21}
            depth={0.15}
            cloth={PALETTE.wool}
            position={[-0.185, top + 0.059, -0.006]}
            yaw={-0.2}
          />
        </>
      )}
    </group>
  );
}

function FloorLamp({ immersive }: { immersive: boolean }) {
  return (
    <group>
      <Cylinder
        position={[0, 0.015, 0]}
        radiusTop={0.17}
        radiusBottom={0.18}
        height={0.03}
        segments={16}
        color={PALETTE.brassDark}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.055, 0]}
        radiusTop={0.1}
        radiusBottom={0.15}
        height={0.05}
        segments={16}
        color={PALETTE.brass}
        finish="brass"
      />
      <Cylinder
        position={[0, 0.72, 0]}
        radiusTop={0.019}
        radiusBottom={0.023}
        height={1.28}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
      />
      {/* Knop halfway up the column — the cue that says turned metal. */}
      <Cylinder
        position={[0, 0.66, 0]}
        radiusTop={0.034}
        radiusBottom={0.034}
        height={0.05}
        segments={10}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, 1.38, 0]}
        radiusTop={0.03}
        radiusBottom={0.036}
        height={0.05}
        segments={10}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {/* Shade: cloth drum with a visible frame ring top and bottom. */}
      <Cylinder
        position={[0, 1.55, 0]}
        radiusTop={0.15}
        radiusBottom={0.21}
        height={0.28}
        segments={18}
        color={PALETTE.linen}
        finish="fabric"
        emissive={PALETTE.lampWarm}
        emissiveIntensity={0.75}
      />
      <Cylinder
        position={[0, 1.687, 0]}
        radiusTop={0.152}
        height={0.008}
        segments={18}
        color={shade(PALETTE.linen, -0.3)}
        finish="fabric"
        castShadow={false}
      />
      <Cylinder
        position={[0, 1.414, 0]}
        radiusTop={0.212}
        height={0.008}
        segments={18}
        color={shade(PALETTE.linen, -0.3)}
        finish="fabric"
        castShadow={false}
      />
      {immersive ? (
        <Cylinder
          position={[0, 1.72, 0]}
          radiusTop={0.014}
          radiusBottom={0.02}
          height={0.05}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Sphere
        position={[0, 1.5, 0]}
        radius={0.07}
        segments={10}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={2.2}
        finish="ceramic"
        castShadow={false}
      />
      <pointLight
        position={[0, 1.48, 0]}
        color={PALETTE.lampWarm}
        intensity={1.15}
        distance={3.4}
        decay={2}
      />
    </group>
  );
}

/**
 * Wall light: a shaped brass back plate with a rosette over its fixing, an arm
 * swept out level, a drip pan and a small cloth shade sitting on it.
 *
 * The shade is emissive and nothing else. The fire and the standard lamp
 * already light this room, and a real source on a sconce would be paid for by
 * every fragment in the frame — a wall light only has to LOOK lit.
 */
function WallLight({ detail, immersive }: { detail: 'low' | 'high'; immersive: boolean }) {
  /* Far enough out that the shade clears the sofa back below it, near enough
     that nobody walking the wall catches a shoulder on it. */
  const reach = 0.16;
  const out = 0.026 + reach;
  return (
    <group>
      <SoftBox
        size={[0.11, 0.27, 0.026]}
        radius={0.032}
        position={[0, 0, 0.013]}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Sphere
          position={[0, -0.085, 0.03]}
          radius={0.026}
          segments={8}
          scale={[1, 1, 0.55]}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0.015, 0.026 + reach / 2]}
        radiusTop={0.011}
        radiusBottom={0.015}
        height={reach}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Cylinder
          position={[0, 0.042, out]}
          radiusTop={0.056}
          radiusBottom={0.028}
          height={0.018}
          segments={12}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Cylinder
        position={[0, 0.15, out]}
        radiusTop={0.076}
        radiusBottom={0.098}
        height={0.13}
        segments={14}
        color={PALETTE.linen}
        finish="fabric"
        emissive={PALETTE.lampWarm}
        emissiveIntensity={0.8}
        castShadow={false}
      />
      {immersive ? (
        <Cylinder
          position={[0, 0.087, out]}
          radiusTop={0.1}
          height={0.007}
          segments={14}
          color={shade(PALETTE.linen, -0.3)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Casework
 * ------------------------------------------------------------------ */

const CASE_TOP = 0.95;

/** Low bookcase: plinth, carcass, two shelves of real books, moulded cornice. */
function LowBookshelf({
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
  const deck = 0.11;
  const mid = 0.49;
  const under = 0.88;
  const carcass = shade(PALETTE.oak, -0.06);
  /* The run stops when the budget runs out, so it has to follow the shelf: a
     fixed 16 volumes left the back half of a wider case standing empty. */
  const budget = Math.max(4, Math.round(width * (detail === 'high' ? 15 : 6)));
  return (
    <group>
      {/* Plinth, set back from the carcass face. */}
      <Box
        size={[width - 0.02, 0.1, 0.29]}
        position={[0, 0.05, -0.005]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      {/* Side panels. */}
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[0.026, under - 0.1, 0.31]}
          position={[side * (width / 2 - 0.013), 0.1 + (under - 0.1) / 2, 0]}
          color={carcass}
          finish="timber"
        />
      ))}
      {/* Back panel, recessed so the shelves read as boxes not slabs. */}
      <Box
        size={[width - 0.05, under - 0.1, 0.014]}
        position={[0, 0.1 + (under - 0.1) / 2, -0.146]}
        color={shade(PALETTE.oak, -0.3)}
        finish="timber"
        castShadow={false}
      />
      {/* Shelf boards. */}
      {[deck, mid].map((y) => (
        <Box
          key={y}
          size={[width - 0.05, 0.024, 0.29]}
          position={[0, y - 0.012, 0.005]}
          color={PALETTE.oak}
          finish="timber"
          castShadow={false}
        />
      ))}
      {/* Top board and cornice lip. */}
      <Box
        size={[width, 0.03, 0.31]}
        position={[0, under + 0.015, 0]}
        color={PALETTE.oak}
        finish="polishedTimber"
      />
      <Box
        size={[width + 0.04, 0.02, 0.34]}
        position={[0, under + 0.04, 0.008]}
        color={shade(PALETTE.oak, -0.16)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[width + 0.06, 0.03, 0.36]}
        position={[0, CASE_TOP - 0.015, 0.01]}
        color={PALETTE.oakLight}
        finish="polishedTimber"
      />
      {[deck, mid].map((y, index) =>
        detail === 'high' ? (
          <ShelfBooks
            key={`books${index}`}
            seed={seed}
            salt={400 + index * 600}
            width={width - 0.08}
            depth={0.185}
            y={y}
            z={0.03}
            tall={index === 0 ? 0.28 : 0.26}
            budget={budget}
            immersive={immersive}
          />
        ) : (
          <ShelfBlocks
            key={`books${index}`}
            seed={seed}
            salt={400 + index * 600}
            width={width - 0.1}
            y={y}
            z={0.03}
            tall={index === 0 ? 0.28 : 0.26}
          />
        ),
      )}
    </group>
  );
}

/**
 * Height of the hanging shelf's lower board. It has to clear the back of an
 * armchair swung round against the wall, and it wants to land at the chest of
 * somebody standing in front of it rather than at their knee.
 */
const LEDGE = 0.96;

/** Rise between the shelf's two boards. */
const LEDGE_RISE = 0.3;

/**
 * Hanging shelf: two boards housed into end standards, carried on a cleat
 * screwed to the plaster, with a bead run along the front of the lower board.
 * Everything a sitting room has nowhere else to put ends up here — the
 * stoneware jug that only comes out at Christmas, and a photograph that never
 * earned a place on the mantel.
 */
function HangingShelf({
  width,
  accent,
  detail,
  immersive,
}: {
  width: number;
  accent: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const depth = 0.2;
  const timber = shade(PALETTE.oak, -0.05);
  /* Board ends, measured from the shelf's own centre. The photograph takes the
     end by the corner: it stands taller than anything else here, and the middle
     of this wall is where the framed picture already hangs. */
  const photograph = -width * 0.24;
  const jug = width * 0.22;
  return (
    <group>
      {/* Standards, stopping flush with the top board so nothing of this shelf
          rises into the height a picture is hung at. */}
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[0.024, LEDGE_RISE + 0.05, depth]}
          position={[side * (width / 2 - 0.012), LEDGE_RISE / 2 - 0.007, depth / 2]}
          color={timber}
          finish="timber"
        />
      ))}
      <Box
        size={[width, 0.026, depth]}
        position={[0, -0.013, depth / 2]}
        color={PALETTE.oak}
        finish="polishedTimber"
      />
      <Box
        size={[width, 0.024, depth - 0.03]}
        position={[0, LEDGE_RISE, depth / 2 - 0.015]}
        color={PALETTE.oak}
        finish="polishedTimber"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          {/* Wall cleat, and the bead that keeps a jug from walking off. */}
          <Box
            size={[width - 0.06, 0.07, 0.016]}
            position={[0, LEDGE_RISE * 0.6, 0.008]}
            color={shade(PALETTE.oak, -0.24)}
            finish="timber"
            castShadow={false}
          />
          <Box
            size={[width, 0.016, 0.014]}
            position={[0, -0.021, depth - 0.007]}
            color={shade(PALETTE.oak, -0.14)}
            finish="polishedTimber"
            castShadow={false}
          />
        </>
      ) : null}

      {/* Salt-glazed jug: a bellied body, a drawn-in shoulder and a lipped neck. */}
      <group position={[jug, 0, depth * 0.52]}>
        <Cylinder
          position={[0, 0.058, 0]}
          radiusTop={0.05}
          radiusBottom={0.043}
          height={0.116}
          segments={12}
          color={PALETTE.stoneLight}
          finish="ceramic"
        />
        <Cylinder
          position={[0, 0.14, 0]}
          radiusTop={0.03}
          radiusBottom={0.05}
          height={0.048}
          segments={12}
          color={shade(PALETTE.stoneLight, 0.07)}
          finish="ceramic"
          castShadow={false}
        />
        {detail === 'high' ? (
          <Cylinder
            position={[0, 0.171, 0]}
            radiusTop={0.034}
            radiusBottom={0.029}
            height={0.014}
            segments={12}
            color={shade(PALETTE.stoneLight, -0.16)}
            finish="ceramic"
            castShadow={false}
          />
        ) : null}
        {immersive ? (
          <>
            {/* Handle: two sections springing off the shoulder and returning to
                the belly, the way the cup's does on the coffee table. */}
            <Cylinder
              rotation={[0, 0, 0.93]}
              position={[0.058, 0.135, 0]}
              radiusTop={0.008}
              height={0.066}
              segments={6}
              color={shade(PALETTE.stoneLight, 0.04)}
              finish="ceramic"
              castShadow={false}
            />
            <Cylinder
              rotation={[0, 0, 2.42]}
              position={[0.068, 0.095, 0]}
              radiusTop={0.008}
              height={0.053}
              segments={6}
              color={shade(PALETTE.stoneLight, 0.04)}
              finish="ceramic"
              castShadow={false}
            />
          </>
        ) : null}
      </group>

      {detail === 'high' ? (
        /* Photograph leaning back on the wall rather than hung on it — nobody
           puts a picture hook in for a snapshot. */
        <group position={[photograph, LEDGE_RISE + 0.124, 0.05]} rotation={[-0.19, 0, 0]}>
          <Picture width={0.19} height={0.23} frame={PALETTE.walnutDark} mat={PALETTE.linen}>
            <Box
              size={[0.11, 0.14, 0.01]}
              color={shade(accent, -0.32)}
              finish="paintedTrim"
              castShadow={false}
            />
          </Picture>
        </group>
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Fireplace
 * ------------------------------------------------------------------ */

const HEARTH = 0.05;
const JAMB = 0.15;

/** Firebox opening for a wall slot, and from it the breast's overall width. */
function fireplaceOpening(width: number): number {
  return Math.max(0.4, Math.min(0.78, width - JAMB * 2));
}

function fireplaceBreadth(width: number): number {
  return fireplaceOpening(width) + JAMB * 2 + 0.2;
}

/**
 * Fireplace: a plaster chimney breast, a stone surround made of two jambs and
 * a frieze under a mantel shelf, a real recessed firebox with a brick back, an
 * iron grate and logs burning in it.
 */
function Fireplace({
  width,
  seed,
  detail,
  immersive,
  height,
}: {
  width: number;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
  height: number;
}) {
  const jamb = JAMB;
  const opening = fireplaceOpening(width);
  const surround = opening + jamb * 2;
  const openingTop = HEARTH + 0.68;
  const friezeBase = 1.06;
  const friezeTop = 1.22;
  const mantel = 1.27;
  const stone = PALETTE.stoneLight;
  return (
    <group>
      {/* Chimney breast. */}
      <Box
        size={[surround + 0.2, height, 0.26]}
        position={[0, height / 2, 0.13]}
        color={PALETTE.plaster}
        finish="plaster"
      />
      {/* Firebox: brick back, splayed cheeks, dark throat. */}
      <Box
        size={[opening - 0.02, openingTop - HEARTH, 0.02]}
        position={[0, (openingTop + HEARTH) / 2, 0.09]}
        color={shade(PALETTE.brick, -0.34)}
        finish="stone"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[0.02, openingTop - HEARTH, 0.17]}
          position={[side * (opening / 2 - 0.01), (openingTop + HEARTH) / 2, 0.185]}
          color={PALETTE.ebony}
          finish="stone"
          castShadow={false}
        />
      ))}
      <Box
        size={[opening, 0.02, 0.17]}
        position={[0, openingTop - 0.01, 0.185]}
        color={PALETTE.ebony}
        finish="stone"
        castShadow={false}
      />
      {/* Surround, built as a frame so the opening is a real hole. */}
      {[-1, 1].map((side) => (
        <Box
          key={`face${side}`}
          size={[jamb, friezeBase, 0.06]}
          position={[side * (opening / 2 + jamb / 2), friezeBase / 2, 0.29]}
          color={stone}
          finish="stone"
        />
      ))}
      <Box
        size={[opening, friezeBase - openingTop, 0.06]}
        position={[0, (friezeBase + openingTop) / 2, 0.29]}
        color={stone}
        finish="stone"
      />
      {/* Jamb pilasters, proud of the surround face, on plinth blocks. */}
      {[-1, 1].map((side) => (
        <group key={`jamb${side}`}>
          <Box
            size={[jamb - 0.02, friezeBase - 0.19, 0.08]}
            position={[
              side * (opening / 2 + jamb / 2),
              HEARTH + 0.13 + (friezeBase - 0.19) / 2,
              0.36,
            ]}
            color={shade(stone, 0.08)}
            finish="stone"
          />
          <Box
            size={[jamb + 0.02, 0.13, 0.1]}
            position={[side * (opening / 2 + jamb / 2), HEARTH + 0.065, 0.37]}
            color={shade(stone, -0.08)}
            finish="stone"
          />
          <Box
            size={[jamb + 0.02, 0.03, 0.1]}
            position={[side * (opening / 2 + jamb / 2), friezeBase - 0.015, 0.37]}
            color={shade(stone, -0.08)}
            finish="stone"
            castShadow={false}
          />
        </group>
      ))}
      {/* Frieze and its centre tablet. */}
      <Box
        size={[surround, friezeTop - friezeBase, 0.08]}
        position={[0, (friezeTop + friezeBase) / 2, 0.36]}
        color={shade(stone, 0.05)}
        finish="stone"
      />
      <Box
        size={[0.2, friezeTop - friezeBase - 0.04, 0.02]}
        position={[0, (friezeTop + friezeBase) / 2, 0.41]}
        color={shade(stone, -0.12)}
        finish="stone"
        castShadow={false}
      />
      {/* Mantel shelf on a bed moulding tucked under its overhang. */}
      <Box
        size={[surround + 0.12, 0.028, 0.4]}
        position={[0, friezeTop - 0.01, 0.2]}
        color={shade(PALETTE.oak, -0.2)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[surround + 0.2, 0.048, 0.44]}
        position={[0, mantel - 0.024, 0.22]}
        color={PALETTE.oak}
        finish="polishedTimber"
      />
      {/* Hearth slab, running back under the firebox. */}
      <Box
        size={[surround + 0.24, HEARTH, 0.68]}
        position={[0, HEARTH / 2, 0.34]}
        color={PALETTE.stone}
        finish="stone"
        receiveShadow
      />
      <Box
        size={[surround + 0.24, 0.012, 0.03]}
        position={[0, HEARTH - 0.006, 0.665]}
        color={shade(PALETTE.stone, -0.22)}
        finish="stone"
        castShadow={false}
      />
      {/* Fender: three brass rails round the hearth. */}
      <Box
        size={[surround + 0.16, 0.1, 0.026]}
        position={[0, HEARTH + 0.05, 0.64]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <Box
          key={`rail${side}`}
          size={[0.026, 0.1, 0.24]}
          position={[side * ((surround + 0.16) / 2), HEARTH + 0.05, 0.53]}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ))}
      {immersive
        ? [-1, 1].map((side) => (
            <Sphere
              key={`finial${side}`}
              position={[side * ((surround + 0.16) / 2), HEARTH + 0.115, 0.64]}
              radius={0.024}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          ))
        : null}
      {detail === 'high' ? (
        <group position={[0, HEARTH, 0.19]}>
          {/* Grate: an iron basket with front bars. */}
          <Box
            size={[opening - 0.16, 0.018, 0.16]}
            position={[0, 0.055, 0]}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
          {[-1, 1].map((side) => (
            <Box
              key={`cheek${side}`}
              size={[0.016, 0.17, 0.16]}
              position={[side * (opening / 2 - 0.09), 0.085, 0]}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          ))}
          {[-1, 0, 1].map((bar) => (
            <Box
              key={`bar${bar}`}
              size={[0.014, 0.115, 0.014]}
              position={[bar * (opening - 0.2) * 0.28, 0.1175, 0.08]}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          ))}
          {/* Logs stacked two over one, each with its pale sawn end. */}
          {[-1, 0, 1].map((slot) => {
            const length = Math.max(0.2, opening - 0.2);
            return (
              <group
                key={`log${slot}`}
                position={[0, slot === 0 ? 0.156 : 0.106, slot * 0.05]}
                rotation={[0, seededRange(seed, 30 + slot, -0.24, 0.24), 0]}
              >
                <Cylinder
                  rotation={[0, 0, Math.PI / 2]}
                  radiusTop={0.045}
                  radiusBottom={0.037}
                  height={length}
                  segments={8}
                  color={shade(PALETTE.walnutDark, slot * 0.07)}
                  finish="timber"
                  castShadow={false}
                />
                {immersive
                  ? [-1, 1].map((end) => (
                      <Cylinder
                        key={end}
                        rotation={[0, 0, Math.PI / 2]}
                        position={[end * (length / 2 - 0.003), 0, 0]}
                        radiusTop={end < 0 ? 0.041 : 0.033}
                        height={0.006}
                        segments={8}
                        color={PALETTE.oakPale}
                        finish="timber"
                        castShadow={false}
                      />
                    ))
                  : null}
              </group>
            );
          })}
          <Box
            size={[opening - 0.22, 0.04, 0.13]}
            position={[0, 0.084, 0]}
            color={PALETTE.ember}
            emissive={PALETTE.ember}
            emissiveIntensity={1.6}
            finish="stone"
            castShadow={false}
          />
        </group>
      ) : (
        <Box
          size={[opening - 0.14, 0.14, 0.12]}
          position={[0, HEARTH + 0.09, 0.18]}
          color={PALETTE.ember}
          emissive={PALETTE.ember}
          emissiveIntensity={1.1}
          finish="stone"
          castShadow={false}
        />
      )}
      {detail === 'high'
        ? [-1, 1].map((side) => (
            <group key={`stick${side}`} position={[side * (surround / 2 - 0.09), mantel, 0.24]}>
              <Cylinder
                radiusTop={0.045}
                radiusBottom={0.055}
                height={0.018}
                position={[0, 0.009, 0]}
                segments={10}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
              <Cylinder
                position={[0, 0.07, 0]}
                radiusTop={0.016}
                radiusBottom={0.026}
                height={0.1}
                segments={8}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
              <Cylinder
                position={[0, 0.128, 0]}
                radiusTop={0.026}
                radiusBottom={0.022}
                height={0.018}
                segments={8}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
              <Cylinder
                position={[0, 0.2, 0]}
                radiusTop={0.017}
                radiusBottom={0.019}
                height={0.13}
                segments={8}
                color={PALETTE.linen}
                finish="ceramic"
                castShadow={false}
              />
              {immersive ? (
                <Sphere
                  position={[0, 0.28, 0]}
                  radius={0.016}
                  segments={8}
                  scale={[1, 1.5, 1]}
                  color={PALETTE.lampWarm}
                  emissive={PALETTE.ember}
                  emissiveIntensity={1.2}
                  finish="ceramic"
                  castShadow={false}
                />
              ) : null}
            </group>
          ))
        : null}
    </group>
  );
}

/* ------------------------------------------------------------------ */

const surfaces: RoomSurfaces = {
  floor: 'carpet',
  wall: PALETTE.render,
  wainscot: PALETTE.oak,
  ceiling: PALETTE.trim,
  grain: 'x',
};

/**
 * The drawing-room centre light: an alabaster bowl slung on three chains.
 *
 * The lounge is the most densely furnished kit in the house below waist height
 * — 287 of its 352 meshes under a metre — and had 14 above 1.7 m and none at
 * all above 2.3. Standing in it, the room was a thick carpet of upholstery with
 * two and a half metres of nothing over it, which is why it read as a set
 * rather than a room.
 *
 * A bowl uplighter is the fitting a room with a fireplace and a standard lamp
 * would have, and it is the right SHAPE for the problem: seen from a seat it is
 * a wide disc against the ceiling, and seen from the doorway it is a silhouette
 * hanging in the middle distance. The chains are what sell it — three thin
 * lines converging is read instantly as suspension.
 */
function BowlLight({
  mount,
  detail,
}: {
  mount: { ceiling: number; drop: number; y: number };
  detail: RoomDetail;
}) {
  const head = mount.y;
  const bowl = shade(PALETTE.linen, 0.1);
  const reach = 0.155;
  return (
    <group>
      <Cylinder
        position={[0, mount.ceiling - 0.02, 0]}
        radiusTop={0.07}
        radiusBottom={0.052}
        height={0.04}
        segments={12}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {[0, 1, 2].map((index) => {
        const angle = (index * Math.PI * 2) / 3;
        // Each chain leans out from the rose to the rim, so the three of them
        // make a cone rather than three parallel wires.
        const lean = Math.atan2(reach, mount.drop);
        return (
          <group key={index} rotation={[0, angle, 0]}>
            <Cylinder
              position={[reach / 2, head + mount.drop / 2 + 0.02, 0]}
              rotation={[0, 0, lean]}
              radiusTop={0.006}
              height={Math.hypot(reach, mount.drop)}
              segments={5}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          </group>
        );
      })}
      {/* Bowl: a shallow cone under a wide rim, so the underside catches the
          room and the rim catches the ceiling wash. */}
      <Cylinder
        position={[0, head - 0.052, 0]}
        radiusTop={0.24}
        radiusBottom={0.09}
        height={0.11}
        segments={16}
        color={bowl}
        finish="ceramic"
      />
      <Cylinder
        position={[0, head + 0.008, 0]}
        radiusTop={0.246}
        radiusBottom={0.238}
        height={0.018}
        segments={16}
        color={shade(bowl, -0.14)}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, head - 0.002, 0]}
        radiusTop={0.222}
        height={0.012}
        segments={16}
        color={PALETTE.lampWarm}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={1.6}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high' ? (
        <Sphere
          position={[0, head - 0.104, 0]}
          radius={0.028}
          segments={8}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

const Kit: RoomKit = ({ room, locus, detail, immersive }) => {
  const seed = room.locusId;
  const accent = locus.color;
  const high = detail === 'high';
  const ordered = orderedWalls(room);
  const main = ordered[0];
  if (!main) return null;
  // The chimney breast goes on the wall the sofa looks at, with the bookcase in
  // the alcove beside it, so the side walls stay clear for the armchair.
  const chimney = ordered.find((wall) => wall.side === OPPOSITE[main.side]) ?? ordered[1];
  if (!chimney) return null;
  // No `galleryB` in a room with a cut-away side — see `orderedWalls`.
  const [galleryA, galleryB = null] = ordered.filter((wall) => wall !== main && wall !== chimney);
  if (!galleryA) return null;

  const sofa = fitOn(main, 0.82, -1, Math.min(2.3, main.half * 1.16));
  const [hearth, shelf] = splitOn(chimney, 2.2, 1.06, 1.0);
  // A chimney breast belongs in the MIDDLE of its wall with an alcove either
  // side of it. Pushed into one corner by splitOn, a 3.7m wall was left with
  // two and a half metres of bare plaster between the breast and the bookcase.
  const chimneyClear = blockedHalf(chimney, 2.2) < 0.02;
  const hearthWidth = chimneyClear ? 1.06 : hearth.width;
  const hearthX = chimneyClear ? 0 : clampX(chimney, hearth.x, fireplaceBreadth(hearth.width) / 2);
  const alcove = chimney.half - fireplaceBreadth(hearthWidth) / 2 - 0.1;
  const alcoves =
    chimneyClear && alcove > 0.62
      ? [-1, 1].map((side) => ({
          x: side * (chimney.half - alcove / 2 - 0.06),
          width: Math.min(1.24, alcove),
        }))
      : [{ x: clampX(chimney, shelf.x, shelf.width / 2 + 0.04), width: shelf.width }];
  const [pictureLeft, pictureRight] = pairOn(galleryA, 1.7, Math.min(1.6, galleryA.half * 0.88));

  // Free floor. The seats stand off the side walls by their own depth so the
  // doorways in the middle of those walls stay walkable, and the pair of them
  // flanks the hearth instead of one armchair floating on its own.
  const armX = Math.min(main.half - 0.62, 1.3);
  const armZ = main.back - 1.24;
  const tableX = farEnd(room, main) * Math.min(main.half - 0.66, 1.24);
  const tableZ = -main.back + 1.52;

  // Wall lights over the ends of the sofa back. The wall above a sofa is the
  // largest blank surface in the room and the one a walker ends up nose to, so
  // it gets the pair. They clear the standard lamp's shade, which stands in the
  // -x corner of this wall, and a window over the sofa pushes them apart.
  //
  // Both these and the shelf below hang off `-back + WALL_INSET` rather than
  // `-back`: `-back` is the wall's MID-THICKNESS plane, so a fitting only three
  // centimetres deep pinned there finishes up buried in the plaster.
  const lightY = Math.min(1.72, room.size.height - 0.66);
  const lightBlocked = blockedHalf(main, lightY);
  const lightX = clampX(main, Math.max(sofa.width / 2 - 0.14, lightBlocked + 0.28), 0.52);
  const lightsFit = lightX > lightBlocked + 0.22;

  // A hanging shelf on the barest wall — the doored one the sofa turns its back
  // on, which walking the room put in shot and which carried one small picture
  // and nothing else. It steps across to the other gallery wall when that wall
  // is the one the viewer faces, because the scene hangs the method board there
  // and the board comes down to about a metre.
  const facing = OPPOSITE[audienceSide(room)];
  const ledgeWall = galleryB === null ? null : galleryB.side === facing ? galleryA : galleryB;
  // Hard against the clearance round the opening, and a corner's width in from
  // either end so it misses the alcove bookcase and the standard lamp's shade.
  const ledgeBlocked = ledgeWall ? blockedHalf(ledgeWall, LEDGE + LEDGE_RISE) : 0;
  const ledgeWidth = ledgeWall ? Math.min(0.92, ledgeWall.half - ledgeBlocked - 0.62) : 0;
  const ledgeX = ledgeWall
    ? clampX(ledgeWall, -(ledgeBlocked + ledgeWidth / 2 + 0.02), ledgeWidth / 2 + 0.5)
    : 0;
  const ledgeFits = ledgeWidth > 0.42;

  /* The bowl hangs over open carpet, clear of the sofa back, the hearth
     breast and the standard lamp's shade. */
  const bowl = overhead(room, seed, 121, { standoff: 0.66, headroom: 2.05, maxDrop: 0.4 });

  return (
    <group>
      <group position={[bowl.x, 0, bowl.z]}>
        <BowlLight mount={bowl} detail={detail} />
      </group>

      <Rug
        width={room.size.width - 1.1}
        depth={room.size.depth - 1.2}
        color={accent}
        field={shade(PALETTE.wool, -0.42)}
        position={[0, 0.016, 0]}
      />

      <group rotation={[0, main.yaw, 0]}>
        <group position={[sofa.x, 0, -main.back + 0.47]}>
          <Sofa
            width={sofa.width}
            accent={accent}
            seed={seed}
            detail={detail}
            immersive={immersive}
          />
        </group>
        <group position={[-(main.half - 0.32), 0, -main.back + 0.36]}>
          <FloorLamp immersive={immersive} />
        </group>
        <group position={[tableX, 0, tableZ]}>
          <CoffeeTable seed={seed} accent={accent} detail={detail} immersive={immersive} />
        </group>
        {lightsFit
          ? [-1, 1].map((side) => (
              <group
                key={`light${side}`}
                position={[side * lightX, lightY, -main.back + WALL_INSET]}
              >
                <WallLight detail={detail} immersive={immersive} />
              </group>
            ))
          : null}
        {/* Somebody's book, left open and face down on the seat cushion. */}
        {high ? (
          <group
            position={[sofa.x - sofa.width * 0.14, SEAT + 0.004, -main.back + 0.6]}
            rotation={[0, seededRange(seed, 141, 0.45, 1.15), 0]}
          >
            <OpenBook span={0.23} depth={0.155} cloth={seededPick(seed, 142, CLOTH_TONES)} />
          </group>
        ) : null}
        {/* Armchairs either side of the hearth, each turned in on the room —
            bar the one at the end of a side wall nearest the cameras, which
            stood in the foreground of the doorway view with its back to it. */}
        {[-1, 1]
          .filter((side) => side !== nearEnd(room, main))
          .map((side) => (
            <group
              key={`arm${side}`}
              position={[side * armX, 0, armZ]}
              rotation={[0, Math.atan2(-side * armX, -armZ), 0]}
            >
              <Armchair
                seed={side < 0 ? seed : `${seed}-b`}
                accent={side < 0 ? PALETTE.linen : shade(accent, -0.18)}
                immersive={immersive}
              />
            </group>
          ))}
      </group>

      <group rotation={[0, chimney.yaw, 0]}>
        <group position={[hearthX, 0, -chimney.back]}>
          <Fireplace
            width={hearthWidth}
            seed={seed}
            detail={detail}
            immersive={immersive}
            height={room.size.height}
          />
          <Picture
            width={0.52}
            height={0.4}
            position={[0, 1.74, 0.3]}
            frame={PALETTE.brassDark}
            mat={PALETTE.linen}
          >
            <Box
              size={[0.3, 0.2, 0.01]}
              color={shade(PALETTE.wool, -0.1)}
              finish="paintedTrim"
              castShadow={false}
            />
            <Box
              size={[0.3, 0.07, 0.012]}
              position={[0, -0.09, 0.002]}
              color={PALETTE.foliageDeep}
              finish="paintedTrim"
              castShadow={false}
            />
          </Picture>
        </group>
        {alcoves.map((slot, index) => (
          <group key={`alcove${index}`} position={[slot.x, 0, -chimney.back + 0.19]}>
            <LowBookshelf
              width={slot.width}
              seed={`${seed}-${index}`}
              detail={detail}
              immersive={immersive}
            />
            {high && index === 0 ? (
              <group position={[slot.width * 0.24, CASE_TOP, 0]}>
                <Cylinder
                  position={[0, 0.08, 0]}
                  radiusTop={0.09}
                  radiusBottom={0.07}
                  height={0.16}
                  segments={12}
                  color={PALETTE.glassCool}
                  finish="glass"
                  castShadow={false}
                  opacity={0.6}
                  depthWrite={false}
                />
                <Cylinder
                  position={[0, 0.163, 0]}
                  radiusTop={0.092}
                  radiusBottom={0.09}
                  height={0.012}
                  segments={12}
                  color={shade(PALETTE.glassCool, -0.2)}
                  finish="glass"
                  opacity={0.7}
                  depthWrite={false}
                  castShadow={false}
                />
                <Sphere
                  position={[0, 0.24, 0]}
                  radius={0.08}
                  segments={10}
                  color={PALETTE.foliage}
                  finish="fabric"
                />
                <Sphere
                  position={[0.06, 0.2, 0.04]}
                  radius={0.055}
                  segments={10}
                  color={PALETTE.foliageDeep}
                  finish="fabric"
                />
              </group>
            ) : null}
            {high && index === 1 ? (
              <group position={[-slot.width * 0.22, CASE_TOP, 0.01]}>
                {/* A clock and a couple of volumes laid flat on the other case. */}
                <SoftBox
                  size={[0.19, 0.24, 0.13]}
                  radius={0.02}
                  position={[0, 0.12, 0]}
                  color={PALETTE.walnutDark}
                  finish="polishedTimber"
                />
                <Cylinder
                  rotation={[Math.PI / 2, 0, 0]}
                  position={[0, 0.15, 0.066]}
                  radiusTop={0.068}
                  height={0.012}
                  segments={14}
                  color={PALETTE.linen}
                  finish="ceramic"
                  castShadow={false}
                />
                <Cylinder
                  rotation={[Math.PI / 2, 0, 0]}
                  position={[0, 0.15, 0.07]}
                  radiusTop={0.076}
                  height={0.008}
                  segments={14}
                  color={PALETTE.brass}
                  finish="brass"
                  castShadow={false}
                />
                <FlatBook
                  thickness={0.038}
                  height={0.22}
                  depth={0.16}
                  cloth={PALETTE.leather}
                  position={[0.28, 0.019, 0]}
                  yaw={seededRange(seed, 131, -0.3, 0.3)}
                />
                <FlatBook
                  thickness={0.03}
                  height={0.2}
                  depth={0.15}
                  cloth={PALETTE.foliageDeep}
                  position={[0.285, 0.053, 0.01]}
                  yaw={seededRange(seed, 132, -0.4, 0.4)}
                />
              </group>
            ) : null}
          </group>
        ))}
      </group>

      <group rotation={[0, galleryA.yaw, 0]}>
        <Picture
          width={0.56}
          height={0.68}
          position={[pictureLeft, 1.58, -galleryA.back + 0.04]}
          frame={PALETTE.walnut}
          mat={PALETTE.linen}
        >
          <Box
            size={[0.34, 0.42, 0.01]}
            color={shade(accent, -0.2)}
            finish="paintedTrim"
            castShadow={false}
          />
          <Box
            size={[0.34, 0.16, 0.012]}
            position={[0, -0.12, 0.003]}
            color={PALETTE.oakPale}
            finish="paintedTrim"
            castShadow={false}
          />
        </Picture>
        {high ? (
          <Picture
            width={0.44}
            height={0.34}
            position={[pictureRight, 1.66, -galleryA.back + 0.04]}
            frame={PALETTE.oak}
            mat={PALETTE.trim}
          >
            <Box
              size={[0.26, 0.16, 0.01]}
              color={PALETTE.foliageDeep}
              finish="paintedTrim"
              castShadow={false}
            />
          </Picture>
        ) : null}
      </group>

      {high && galleryB ? (
        <group rotation={[0, galleryB.yaw, 0]}>
          <Picture
            width={0.4}
            height={0.5}
            position={[fitOn(galleryB, 1.8, 1, 0.4).x, 1.6, -galleryB.back + 0.04]}
            frame={PALETTE.walnutDark}
            mat={PALETTE.trim}
          >
            <Box
              size={[0.24, 0.3, 0.01]}
              color={shade(PALETTE.leather, 0.1)}
              finish="paintedTrim"
              castShadow={false}
            />
          </Picture>
        </group>
      ) : null}

      {ledgeFits && ledgeWall ? (
        <group rotation={[0, ledgeWall.yaw, 0]}>
          <group position={[ledgeX, LEDGE, -ledgeWall.back + WALL_INSET]}>
            <HangingShelf
              width={ledgeWidth}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      ) : null}
    </group>
  );
};

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
