/**
 * Machines and the villain — Bitty and Mr. Null.
 *
 * Bitty stands as the official portrait. Head and arm handles are empty groups
 * so the switchyard can still aim them. The screen handle stays unset: the
 * digits are in the portrait, and attaching an empty screen would make the
 * bit walk read children that are not there. Mr. Null has no portrait and
 * stays a cut-out of static. No `useFrame` lives here.
 */

import type * as THREE from 'three';
import { seededUnit } from '../../shared/materials';
import { Box, Cylinder, type Vec3 } from '../../shared/primitives';
import type { CastFigureProps } from './types';
import { PortraitStandee, PoseHandle } from './portraitStandee';

type Handle = (node: THREE.Group | null) => void;

/* ------------------------------------------------------------------ *
 * Bitty — portrait card; the screen handle stays unset
 * ------------------------------------------------------------------ */

export type BittyHandles = {
  head?: Handle;
  arms?: Array<Handle | undefined>;
  screen?: Handle;
};

/** Official portrait. The screen handle is left unset on purpose. */
export function Bitty({ handles, ...props }: CastFigureProps & { handles?: BittyHandles }) {
  return (
    <PortraitStandee id="bitty" {...props}>
      <PoseHandle nodeRef={handles?.head} />
      <PoseHandle nodeRef={handles?.arms?.[0]} />
      <PoseHandle nodeRef={handles?.arms?.[1]} />
      {props.children}
    </PortraitStandee>
  );
}

/* ------------------------------------------------------------------ *
 * Mr. Null — the hole in the static
 * ------------------------------------------------------------------ */

export type MrNullHandles = {
  root?: Handle;
  eyes?: Handle;
};

const STATIC_BLACK = '#050505';
const STATIC_WHITE = '#f6f6f6';
const CUTOUT = '#1a1a1a';
const CUTOUT_LOW = '#4a4a4a';
const DEPTH = 0.03;
/** Tiles are thicker than the slab so one tile shows on both faces — the cut-out is static from behind too. */
const TILE_DEPTH = 0.036;
const HEAD = { radius: 0.096, y: 0.454, cell: 0.038 };
const EYE_Y = HEAD.y + 0.004;
const EYE_X = 0.034;
const EYE_HALF = 0.01;

type Slab = { size: [number, number]; at: [number, number]; cols: number; rows: number };

/** Torso, two legs, two arms — each tiled `cols × rows` so the static fills it edge to edge. */
const SLABS: readonly Slab[] = [
  { size: [0.18, 0.2], at: [0, 0.27], cols: 4, rows: 4 },
  { size: [0.08, 0.17], at: [-0.05, 0.085], cols: 2, rows: 4 },
  { size: [0.08, 0.17], at: [0.05, 0.085], cols: 2, rows: 4 },
  { size: [0.045, 0.17], at: [-0.1125, 0.275], cols: 1, rows: 4 },
  { size: [0.045, 0.17], at: [0.1125, 0.275], cols: 1, rows: 4 },
];

type Tile = { position: Vec3; size: Vec3; tone: string };

/**
 * The static, laid out once at module scope: it depends on nothing but the seed.
 *
 * The head is a disc, so its grid is rasterised into it: each tile is clipped
 * to the chord at its row's far edge and anything under half a cell is dropped,
 * which keeps every hard corner inside the round rim and leaves the slab
 * showing only as a thin dark edge. The bottom row is also clipped to the
 * torso's top — the disc overlaps the torso at the neck, and two coplanar
 * tiles there would z-fight. Any tile an eye overlaps is forced black,
 * because a white eye on a white tile vanishes.
 */
const TILES: readonly Tile[] = (() => {
  const tiles: Tile[] = [];
  const tone = (salt: number) =>
    seededUnit('mr-null-static', salt) < 0.5 ? STATIC_BLACK : STATIC_WHITE;
  for (const slab of SLABS) {
    const [width, height] = slab.size;
    const cell: [number, number] = [width / slab.cols, height / slab.rows];
    for (let row = 0; row < slab.rows; row += 1) {
      for (let column = 0; column < slab.cols; column += 1) {
        tiles.push({
          position: [
            slab.at[0]! - width / 2 + cell[0]! * (column + 0.5),
            slab.at[1]! - height / 2 + cell[1]! * (row + 0.5),
            0,
          ],
          size: [cell[0]!, cell[1]!, TILE_DEPTH],
          tone: tone(tiles.length),
        });
      }
    }
  }
  const torsoTop = SLABS[0]!.at[1]! + SLABS[0]!.size[1]! / 2;
  const underEye = (x0: number, x1: number, y0: number, y1: number) =>
    ([-1, 1] as const).some(
      (side) =>
        x0 < side * EYE_X + EYE_HALF &&
        x1 > side * EYE_X - EYE_HALF &&
        y0 < EYE_Y + EYE_HALF &&
        y1 > EYE_Y - EYE_HALF,
    );
  for (let row = -2; row <= 2; row += 1) {
    const y0 = Math.max(HEAD.y + (row - 0.5) * HEAD.cell, torsoTop);
    const y1 = HEAD.y + (row + 0.5) * HEAD.cell;
    const reach = Math.sqrt(
      HEAD.radius ** 2 - Math.max(Math.abs(y0 - HEAD.y), Math.abs(y1 - HEAD.y)) ** 2,
    );
    for (let column = -2; column <= 2; column += 1) {
      const x0 = Math.max((column - 0.5) * HEAD.cell, -reach);
      const x1 = Math.min((column + 0.5) * HEAD.cell, reach);
      if (x1 - x0 < HEAD.cell / 2) continue;
      tiles.push({
        position: [(x0 + x1) / 2, (y0 + y1) / 2, 0],
        size: [x1 - x0, y1 - y0, TILE_DEPTH],
        tone: underEye(x0, x1, y0, y1) ? STATIC_BLACK : tone(tiles.length),
      });
    }
  }
  return tiles;
})();

export function MrNull({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  detail,
  color,
  active,
  handles,
  children,
}: CastFigureProps & { handles?: MrNullHandles }) {
  const fine = detail === 'high';
  const slab = fine ? CUTOUT : CUTOUT_LOW;
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Nothing here casts a shadow: the bible gives him none of his own. */}
      <group ref={handles?.root ?? null}>
        <Cylinder
          position={[0, HEAD.y, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          radiusTop={HEAD.radius}
          height={DEPTH}
          segments={28}
          color={slab}
          finish="fabric"
          castShadow={false}
        />
        {SLABS.map((part, index) => (
          <Box
            key={index}
            size={[part.size[0]!, part.size[1]!, DEPTH]}
            position={[part.at[0]!, part.at[1]!, 0]}
            color={slab}
            finish="fabric"
            castShadow={false}
          />
        ))}
        {fine
          ? TILES.map((tile, index) => (
              <Box
                key={index}
                size={tile.size}
                position={tile.position}
                color={tile.tone}
                finish="fabric"
                castShadow={false}
              />
            ))
          : null}
        {/* The eyes sit on whichever face is there: the tiles at high, the bare slab at low. */}
        <group
          ref={handles?.eyes ?? null}
          name="eyes"
          position={[0, EYE_Y, (fine ? TILE_DEPTH : DEPTH) / 2 + 0.004]}
        >
          {([-1, 1] as const).map((side) => (
            <Box
              key={side}
              size={[EYE_HALF * 2, EYE_HALF * 2, 0.008]}
              position={[side * EYE_X, 0, 0]}
              color="#ffffff"
              finish="ceramic"
              emissive={active ? color : '#ffffff'}
              emissiveIntensity={active ? 1.3 : 0.2}
              castShadow={false}
            />
          ))}
        </group>
        {children}
      </group>
    </group>
  );
}
