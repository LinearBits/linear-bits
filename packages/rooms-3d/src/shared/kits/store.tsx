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

import { PALETTE, seededRange, seededUnit, shade } from '../materials';
import type { Vec3 } from '../primitives';
import type { RoomKitModule, RoomKitProps, RoomSurfaces } from '../types';
import { wallDistance, wallFrame, wallRuns, type Run } from '../wallPlan';
import {
  SHELF_DEPTH,
  SHELF_HEAD,
  Crate,
  Tin,
  Carton,
  Sack,
  Shelving,
} from './store/goodsAndShelving';
import {
  StepStool,
  ROPE_REACH,
  RopeCoil,
  DustSheet,
  Barrel,
  Broom,
  Pallet,
} from './store/floorProps';
import { StockBoard, PegRail, RackScale, HangingBulb } from './store/wallFixtures';

/**
 * Half-width of the square kept clear in the middle of the room for the anchor
 * plinth. Floor stock is slid along its wall until it is outside this, which is
 * what lets a deeper room carry more of it instead of piling it in the centre.
 */
const ANCHOR_HALF = 0.7;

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
