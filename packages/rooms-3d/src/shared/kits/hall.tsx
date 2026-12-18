/**
 * Hall kit — the room the walk starts in.
 *
 * A hall has to say "front door" in one glance: a console against the long
 * wall with the day's letters on it, a mirror to check yourself in, coats on
 * hooks, boots kicked off underneath, an umbrella stand in the corner and a
 * clock ticking over the whole thing. The runner points the way in.
 *
 * Above that, at the height a walker actually looks: a bracketed shelf carrying
 * the porch lantern, a hat and a dropped glove, and the board by the door that
 * holds the keys and the cards you must not leave without.
 *
 * Every prop is modelled as its parts: a drawer front proud of the carcass with
 * a pull, a mirror plate with a bevelled border inside a gilt slip, a coat with
 * sloped shoulders and hanging sleeves, a boot with a shaft over a proud sole.
 */

import type { RoomPlacement, KitLight, RoomKit, RoomKitModule, RoomSurfaces } from '../types';
import { PALETTE, seededPick, seededRange, shade } from '../materials';
import { Cylinder, Rug, Sphere } from '../primitives';
import { overhead, blockedHalf, clampX, fitOn, orderedWalls, type Wall } from '../layout';
import { TOP, ConsoleTable, Letters, Mirror } from './hall/consoleAndMirror';
import { CoatRail, UmbrellaStand, Boots, HallBench } from './hall/coatsAndSeating';
import {
  SHELF,
  SHELF_DEPTH,
  RACK,
  WallClock,
  HallShelf,
  Lantern,
  Hat,
  Gloves,
  LetterRack,
  HangingLantern,
} from './hall/wallFixtures';

/* ------------------------------------------------------------------ */

const surfaces: RoomSurfaces = {
  floor: 'stone',
  wall: PALETTE.plaster,
  wainscot: PALETTE.walnut,
  ceiling: PALETTE.trim,
  grain: 'z',
};

const Kit: RoomKit = ({ room, locus, detail, immersive }) => {
  const seed = room.locusId;
  const accent = locus.color;
  const high = detail === 'high';
  const walls = orderedWalls(room);
  const [main, second, third] = walls;
  if (!main || !second || !third) return null;
  /* Only there when the room has no cut-away side. Otherwise the fourth wall is
     the one the doorway camera looks in through, and it stays bare. */
  const fourth: Wall | undefined = walls[3];

  // A mirror needs clear wall at eye height; under a window the console still
  // fits, so the glass moves to the next wall instead of sitting on the sash.
  const mirrorOverConsole = blockedHalf(main, 2.1) < 0.02;
  // The console is sized to its wall — it used to be a fixed 1.18m carcass no
  // matter how much wall it had, so a 3.7m wall read as one small table adrift.
  const table = fitOn(main, mirrorOverConsole ? 2.1 : 0.85, -1, Math.min(1.66, main.half * 0.9));
  const consoleWidth = Math.max(0.9, table.width);
  const spare = fitOn(second, 2.1, -1, 0.7);
  const coatRun = fitOn(
    second,
    1.9,
    mirrorOverConsole ? -1 : 1,
    Math.min(1.72, second.half * 0.86),
  );
  // On a wall with no opening both fits land on centre, so hand-separate them
  // along the wall's own length rather than at a fixed 0.64m.
  const shared = !mirrorOverConsole && Math.abs(spare.x) < 0.02;
  const mirrorX = mirrorOverConsole ? table.x : shared ? -second.half * 0.4 : spare.x;
  const coats = { x: shared ? second.half * 0.4 : coatRun.x, width: coatRun.width };
  const clock = fitOn(third, 2.1, 1, 0.42);
  const clockClear = blockedHalf(third, 0.6) < 0.02;
  const clockX = clockClear ? third.half * 0.46 : clock.x;
  const standX = clockClear ? -third.half * 0.52 : -clock.x;
  // The fourth wall carried nothing at all; at this size that is a whole bare
  // elevation, so the bench that a hall always has goes on it — when the room
  // has a fourth wall to give it.
  const noRun = { x: 0, width: 0 };
  const bench = fourth ? fitOn(fourth, 0.5, -1, Math.min(1.4, fourth.half * 0.76)) : noRun;
  const benchFits = bench.width > 0.82;
  // The bench alone leaves that elevation blank from the seat upwards, and on a
  // wall too short for a bench it stays blank altogether. The shelf takes its
  // own fit: the bench's was measured at seat height, and a window that clears
  // a bench will still cut a shelf. It only borrows the bench's centre when
  // nothing pierces the wall up there.
  const shelfRun = fourth
    ? fitOn(fourth, SHELF + 0.2, -1, Math.min(1.04, fourth.half * 0.62))
    : noRun;
  const shelfWidth = benchFits
    ? Math.min(shelfRun.width, Math.max(0.62, bench.width * 0.78))
    : shelfRun.width;
  const shelfFits = shelfWidth > 0.52;
  const shelfX = fourth
    ? clampX(
        fourth,
        benchFits && blockedHalf(fourth, SHELF + 0.2) < 0.02 ? bench.x : shelfRun.x,
        shelfWidth / 2,
      )
    : 0;
  // The key board hangs over the umbrella stand — one corner for the things you
  // put down on the way in — unless the wall is pierced at eye height, in which
  // case it takes the clear run on the stand's side instead.
  const rackRun = fitOn(third, RACK, -1, 0.4);
  const rackX = clampX(third, blockedHalf(third, RACK) < 0.02 ? standX : rackRun.x, 0.21);
  const runnerAlongZ = room.size.depth >= room.size.width;
  /* Hung well clear of the plaster: every wall in this room carries something
     at head height — mirror, clock, coat rail, key board — and a lantern
     grazing any of them stops reading as hung. */
  const lantern = overhead(room, seed, 11, { standoff: 0.62, headroom: 1.9, maxDrop: 0.52 });

  return (
    <group>
      <group position={[lantern.x, 0, lantern.z]}>
        <HangingLantern mount={lantern} detail={detail} immersive={immersive} />
      </group>

      <Rug
        width={runnerAlongZ ? Math.min(1.22, room.size.width * 0.3) : room.size.width - 1.0}
        depth={runnerAlongZ ? room.size.depth - 1.0 : Math.min(1.22, room.size.depth * 0.3)}
        color={accent}
        field={shade(accent, -0.58)}
        position={[0, 0.016, 0]}
      />

      <group rotation={[0, main.yaw, 0]}>
        <group position={[table.x, 0, -main.back + 0.26]}>
          <ConsoleTable width={consoleWidth} immersive={immersive} />
          {high ? (
            <Letters seed={seed} x={consoleWidth * 0.22} accent={accent} immersive={immersive} />
          ) : null}
          {high ? (
            <>
              <Cylinder
                position={[-consoleWidth * 0.3, TOP + 0.09, 0]}
                radiusTop={0.07}
                radiusBottom={0.05}
                height={0.18}
                segments={12}
                color={PALETTE.glassCool}
                finish="glass"
                opacity={0.55}
                depthWrite={false}
                castShadow={false}
              />
              <Cylinder
                position={[-consoleWidth * 0.3, TOP + 0.175, 0]}
                radiusTop={0.072}
                radiusBottom={0.07}
                height={0.012}
                segments={12}
                color={shade(PALETTE.glassCool, -0.22)}
                finish="glass"
                opacity={0.7}
                depthWrite={false}
                castShadow={false}
              />
              <Sphere
                position={[-consoleWidth * 0.3, TOP + 0.24, 0]}
                radius={0.06}
                segments={10}
                color={PALETTE.foliage}
                finish="fabric"
              />
              <Sphere
                position={[-consoleWidth * 0.3 + 0.06, TOP + 0.19, 0.03]}
                radius={0.045}
                segments={10}
                color={PALETTE.foliageDeep}
                finish="fabric"
              />
            </>
          ) : null}
        </group>
        {mirrorOverConsole ? (
          <group position={[mirrorX, 1.58, -main.back + 0.05]}>
            <Mirror immersive={immersive} />
          </group>
        ) : null}
      </group>

      <group rotation={[0, second.yaw, 0]}>
        {mirrorOverConsole ? null : (
          <group position={[mirrorX, 1.5, -second.back + 0.05]}>
            <Mirror immersive={immersive} />
          </group>
        )}
        <group position={[coats.x, 0, -second.back + 0.05]}>
          <CoatRail
            width={coats.width}
            accent={accent}
            seed={seed}
            detail={detail}
            immersive={immersive}
          />
          {high ? (
            <group position={[coats.width * 0.24, 0, 0.24]}>
              <Boots seed={seed} />
            </group>
          ) : null}
        </group>
      </group>

      <group rotation={[0, third.yaw, 0]}>
        <group position={[clockX, 1.86, -third.back + 0.06]}>
          <WallClock detail={detail} immersive={immersive} />
        </group>
        <group position={[standX, 0, -third.back + 0.22]}>
          <UmbrellaStand seed={seed} detail={detail} immersive={immersive} />
        </group>
        <group position={[rackX, RACK, -third.back + 0.05]}>
          <LetterRack seed={seed} accent={accent} detail={detail} immersive={immersive} />
        </group>
      </group>

      {fourth ? (
        <group rotation={[0, fourth.yaw, 0]}>
          {benchFits ? (
            <group position={[bench.x, 0, -fourth.back + 0.23]}>
              <HallBench
                width={bench.width}
                accent={shade(accent, -0.2)}
                seed={seed}
                detail={detail}
                immersive={immersive}
              />
            </group>
          ) : null}
          {shelfFits ? (
            <group position={[shelfX, SHELF, -fourth.back + 0.04]}>
              <HallShelf width={shelfWidth} detail={detail} />
              <group
                position={[-shelfWidth * 0.29, 0.015, SHELF_DEPTH * 0.46]}
                rotation={[0, seededRange(seed, 176, -0.5, 0.5), 0]}
              >
                <Lantern detail={detail} immersive={immersive} />
              </group>
              {high ? (
                <>
                  <group position={[shelfWidth * 0.27, 0.015, SHELF_DEPTH * 0.46]}>
                    <Hat
                      seed={seed}
                      tone={seededPick(seed, 168, [PALETTE.wool, PALETTE.walnutDark, PALETTE.iron])}
                    />
                  </group>
                  <Gloves seed={seed} />
                </>
              ) : null}
            </group>
          ) : null}
        </group>
      ) : null}
    </group>
  );
};

/** The candle in the hall lantern. See `KitLight`. */
const lights = (room: RoomPlacement): KitLight[] => {
  const lantern = overhead(room, room.locusId, 11, {
    standoff: 0.62,
    headroom: 1.9,
    maxDrop: 0.52,
  });
  return [
    {
      position: [lantern.x, lantern.y - 0.264, lantern.z],
      color: PALETTE.lampWarm,
      intensity: 1.3,
      distance: 3.8,
    },
  ];
};

const kit: RoomKitModule = { surfaces, Kit, lights };

export default kit;
