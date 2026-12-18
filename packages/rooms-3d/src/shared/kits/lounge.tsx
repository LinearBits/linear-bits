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

import { PALETTE, seededPick, seededRange, shade } from '../materials';
import { Box, Cylinder, Picture, Rug, SoftBox, Sphere } from '../primitives';
import type { RoomKit, RoomKitModule, RoomSurfaces } from '../types';
import {
  overhead,
  splitOn,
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
import {
  CLOTH_TONES,
  FlatBook,
  OpenBook,
  CASE_TOP,
  LowBookshelf,
  LEDGE,
  LEDGE_RISE,
  HangingShelf,
} from './lounge/booksAndShelves';
import { SEAT, Sofa, Armchair, CoffeeTable } from './lounge/seatingAndTables';
import {
  FloorLamp,
  WallLight,
  fireplaceBreadth,
  Fireplace,
  BowlLight,
} from './lounge/hearthAndLighting';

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

/* ------------------------------------------------------------------ */

const surfaces: RoomSurfaces = {
  floor: 'carpet',
  wall: PALETTE.render,
  wainscot: PALETTE.oak,
  ceiling: PALETTE.trim,
  grain: 'x',
};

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
