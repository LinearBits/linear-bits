import type { ReactElement } from 'react';
import { PALETTE, seededPick, seededRange, seededUnit, shade } from '../../materials';
import { Box, Cylinder, Picture } from '../../primitives';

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
export const CLOTH_TONES: readonly string[] = CLOTHS.flatMap((cloth) =>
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
export function FlatBook({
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
export function OpenBook({ span, depth, cloth }: { span: number; depth: number; cloth: string }) {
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
 * Casework
 * ------------------------------------------------------------------ */

export const CASE_TOP = 0.95;

/** Low bookcase: plinth, carcass, two shelves of real books, moulded cornice. */
export function LowBookshelf({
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
export const LEDGE = 0.96;

/** Rise between the shelf's two boards. */
export const LEDGE_RISE = 0.3;

/**
 * Hanging shelf: two boards housed into end standards, carried on a cleat
 * screwed to the plaster, with a bead run along the front of the lower board.
 * Everything a sitting room has nowhere else to put ends up here — the
 * stoneware jug that only comes out at Christmas, and a photograph that never
 * earned a place on the mantel.
 */
export function HangingShelf({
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
