/**
 * Kitchen kit — the working room.
 *
 * A run of base cabinets with a butler sink under the best wall, the range and
 * its hood opposite, open shelves of crockery above, pans on a rail and a
 * scrubbed prep table standing free of the anchor plinth.
 *
 * Everything is modelled as an assembly rather than a tinted block: cabinet
 * doors are frame-and-panel standing proud of a darker carcass, the worktop has
 * a bullnose front edge and an upstand, the sink has a thick fireclay rim,
 * plates have rims and bowls have walls, pans have a rolled rim and a riveted
 * handle. At low detail the part count drops but every silhouette survives.
 */

import type { RoomPlacement } from '../types';
import { PALETTE, seededPick, seededRange, shade } from '../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../primitives';
import type { KitLight, RoomKit, RoomKitModule, RoomSurfaces } from '../types';
import { overhead, splitOn } from '../layout';
import {
  OPPOSITE,
  blockedHalf,
  clampX,
  farEnd,
  fitOn,
  orderedWalls,
  runsOn,
  type Wall,
} from '../layout';

/* ------------------------------------------------------------------ *
 * Wall solver — see ./wallPlan for the frame convention.
 * ------------------------------------------------------------------ */

/** A stretch of one wall, measured along it from the wall's midpoint. */
type Span = { from: number; to: number };

const between = (a: number, b: number): Span => ({ from: Math.min(a, b), to: Math.max(a, b) });

/**
 * A point built in one wall's frame, read off in another's.
 *
 * The counter is laid out against its own wall and the side walls need to know
 * where it ends up in theirs; both frames are the room's, turned by their yaw,
 * so the difference of the two yaws is the whole transform.
 */
function acrossWalls(from: Wall, to: Wall, x: number, z: number): { x: number; z: number } {
  const turn = from.yaw - to.yaw;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return { x: x * cos + z * sin, z: -x * sin + z * cos };
}

/** The widest stretch of `within` that none of `blockers` covers. */
function widestGap(within: Span, blockers: Span[]): Span {
  let best: Span = { from: 0, to: 0 };
  let cursor = within.from;
  for (const blocker of [...blockers].sort((left, right) => left.from - right.from)) {
    const stop = Math.min(blocker.from, within.to);
    if (stop - cursor > best.to - best.from) best = { from: cursor, to: stop };
    cursor = Math.max(cursor, blocker.to);
  }
  if (within.to - cursor > best.to - best.from) best = { from: cursor, to: within.to };
  return best;
}

/* ------------------------------------------------------------------ *
 * Joinery dimensions — real millimetres, so proportions carry the realism.
 * ------------------------------------------------------------------ */

const WORKTOP = 0.9; // finished worktop height
const CARCASS_DEPTH = 0.6;
const PLINTH = 0.13; // recessed kickboard
const TOP_THICK = 0.042; // worktop slab
const CARCASS_TOP = WORKTOP - TOP_THICK;
const FACE = 0.021; // thickness of a door or drawer front

const CABINET = PALETTE.plasterCool;
const CARCASS_TONE = shade(CABINET, -0.26); // darker box behind, so the shadow gap reads

/* What the joinery on the two END walls throws into the room — which is what
   eats the ends of the two side walls. The counter wall gives up its worktop's
   front edge, the range wall the depth of the range and its handle rail. */
const COUNTER_RETURN = CARCASS_DEPTH + 0.06;
const RANGE_RETURN = 0.74;

/** Half-diagonal of a square post of side `s` — lets a 4-sided cylinder taper. */
const POST = 0.7071;

/* ------------------------------------------------------------------ *
 * Hardware
 * ------------------------------------------------------------------ */

function Knob({ x, y, immersive }: { x: number; y: number; immersive: boolean }) {
  return (
    <group position={[x, y, FACE]}>
      {immersive ? (
        <Cylinder
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, 0, 0.003]}
          radiusTop={0.018}
          height={0.006}
          segments={10}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
      ) : null}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.014]}
        radiusTop={0.0075}
        height={0.022}
        segments={8}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Sphere
        position={[0, 0, 0.034]}
        radius={0.019}
        segments={10}
        scale={[1, 1, 0.72]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
    </group>
  );
}

function CupPull({ x, y, width }: { x: number; y: number; width: number }) {
  return (
    <group position={[x, y, FACE]}>
      <SoftBox
        size={[width, 0.038, 0.008]}
        radius={0.004}
        position={[0, 0, 0.004]}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[0, 0.011, 0.017]}
        radiusTop={0.008}
        height={width - 0.012}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Cabinet faces — a frame of stiles and rails with the panel set back.
 * ------------------------------------------------------------------ */

function CabinetDoor({
  width,
  height,
  hinge,
  immersive,
}: {
  width: number;
  height: number;
  hinge: -1 | 1;
  immersive: boolean;
}) {
  const rail = Math.min(0.072, height * 0.24, width * 0.24);
  return (
    <group>
      {/* Panel, set back behind the frame — the shadow line is the whole point. */}
      <Box
        size={[width - rail * 1.7, height - rail * 1.7, 0.011]}
        position={[0, 0, 0.0055]}
        color={shade(CABINET, -0.12)}
        finish="paintedTrim"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <Box
          key={`stile${side}`}
          size={[rail, height, FACE]}
          position={[(side * (width - rail)) / 2, 0, FACE / 2]}
          color={CABINET}
          finish="paintedTrim"
          castShadow={false}
        />
      ))}
      {[-1, 1].map((side) => (
        <Box
          key={`rail${side}`}
          size={[width - rail * 2, rail, FACE]}
          position={[0, (side * (height - rail)) / 2, FACE / 2]}
          color={shade(CABINET, 0.03)}
          finish="paintedTrim"
          castShadow={false}
        />
      ))}
      <Knob x={-hinge * (width / 2 - rail * 0.55)} y={height / 2 - 0.085} immersive={immersive} />
      {immersive ? (
        <Box
          size={[0.018, 0.05, 0.014]}
          position={[hinge * (width / 2 + 0.006), height / 2 - 0.12, 0.008]}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

function DrawerFront({ width, height }: { width: number; height: number }) {
  return (
    <group>
      <SoftBox
        size={[width, height, FACE]}
        radius={0.006}
        position={[0, 0, FACE / 2]}
        color={CABINET}
        finish="paintedTrim"
        castShadow={false}
      />
      {/* Cock bead around the face: a proud lip, not a painted-on rectangle. */}
      <Box
        size={[width - 0.038, height - 0.034, 0.006]}
        position={[0, 0, FACE + 0.002]}
        color={shade(CABINET, 0.05)}
        finish="paintedTrim"
        castShadow={false}
      />
      <CupPull x={0} y={0} width={Math.min(0.11, width * 0.42)} />
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Butler sink
 * ------------------------------------------------------------------ */

function ButlerSink({ width, immersive }: { width: number; immersive: boolean }) {
  const ceramic = PALETTE.trim;
  const wallT = 0.055;
  const bodyH = 0.4;
  const depth = CARCASS_DEPTH - 0.02;
  const frontZ = CARCASS_DEPTH / 2 + 0.045; // apron stands proud of the door faces
  const backZ = frontZ - depth;
  const midZ = (frontZ + backZ) / 2;
  const deckFront = backZ + wallT;
  const deckBack = -CARCASS_DEPTH / 2;
  const topY = WORKTOP - 0.012; // top of the fireclay walls
  const baseY = topY - bodyH;
  const rimY = topY + 0.015;

  return (
    <group>
      {/* Worktop deck behind the basin — the tap needs something to stand on. */}
      <Box
        size={[width + 0.04, TOP_THICK, deckFront - deckBack]}
        position={[0, WORKTOP - TOP_THICK / 2, (deckFront + deckBack) / 2]}
        color={PALETTE.stoneLight}
        finish="stone"
        castShadow={false}
      />

      {/* Fireclay body: apron front, back, two sides and a thick basin floor. */}
      <SoftBox
        size={[width, bodyH, wallT]}
        radius={0.01}
        position={[0, topY - bodyH / 2, frontZ - wallT / 2]}
        color={ceramic}
        finish="ceramic"
      />
      <Box
        size={[width, bodyH, wallT]}
        position={[0, topY - bodyH / 2, backZ + wallT / 2]}
        color={shade(ceramic, -0.06)}
        finish="ceramic"
      />
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[wallT, bodyH, depth - wallT * 2]}
          position={[side * (width / 2 - wallT / 2), topY - bodyH / 2, midZ]}
          color={shade(ceramic, -0.03)}
          finish="ceramic"
        />
      ))}
      <Box
        size={[width - wallT * 2, 0.05, depth - wallT * 2]}
        position={[0, baseY + 0.1, midZ]}
        color={shade(ceramic, -0.13)}
        finish="ceramic"
        castShadow={false}
      />

      {/* The rim: a thick lip proud of the body on the three shown sides. */}
      <Box
        size={[width + 0.018, 0.03, wallT + 0.014]}
        position={[0, rimY, frontZ - wallT / 2 + 0.005]}
        color={shade(ceramic, 0.04)}
        finish="ceramic"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <Box
          key={`rimside${side}`}
          size={[wallT + 0.014, 0.03, frontZ - deckFront]}
          position={[side * (width / 2 - wallT / 2), rimY, (frontZ + deckFront) / 2]}
          color={shade(ceramic, 0.04)}
          finish="ceramic"
          castShadow={false}
        />
      ))}

      {immersive ? (
        <>
          <Cylinder
            position={[0, baseY + 0.128, midZ]}
            radiusTop={0.034}
            height={0.014}
            segments={12}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          {[-1.5, -0.5, 0.5, 1.5].map((slot) => (
            <Cylinder
              key={`flute${slot}`}
              position={[slot * (width / 5), topY - bodyH / 2, frontZ - 0.004]}
              radiusTop={0.011}
              height={bodyH - 0.09}
              segments={8}
              color={shade(ceramic, 0.05)}
              finish="ceramic"
              castShadow={false}
            />
          ))}
        </>
      ) : null}

      {/* Bridge tap: flange, column, swan neck, aerator and two cross levers. */}
      <group position={[0, WORKTOP, deckFront - 0.045]}>
        <Cylinder
          position={[0, 0.011, 0]}
          radiusTop={0.046}
          radiusBottom={0.05}
          height={0.022}
          segments={14}
          color={PALETTE.brassDark}
          finish="brass"
        />
        <Cylinder
          position={[0, 0.18, 0]}
          radiusTop={0.021}
          height={0.32}
          segments={10}
          color={PALETTE.brass}
          finish="brass"
        />
        <Sphere
          position={[0, 0.336, 0]}
          radius={0.025}
          segments={10}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
        <Cylinder
          rotation={[Math.PI / 2, 0, 0]}
          position={[0, 0.336, 0.14]}
          radiusTop={0.019}
          height={0.28}
          segments={10}
          color={PALETTE.brass}
          finish="brass"
        />
        <Cylinder
          position={[0, 0.3, 0.275]}
          radiusTop={0.019}
          height={0.075}
          segments={10}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.256, 0.275]}
          radiusTop={0.026}
          radiusBottom={0.023}
          height={0.018}
          segments={12}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.125, 0, 0.01]}>
            <Cylinder
              position={[0, 0.045, 0]}
              radiusTop={0.016}
              radiusBottom={0.024}
              height={0.09}
              segments={8}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            <Box
              size={[0.088, 0.013, 0.014]}
              position={[0, 0.094, 0]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            <Box
              size={[0.014, 0.013, 0.088]}
              position={[0, 0.094, 0]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            {immersive ? (
              <Cylinder
                position={[0, 0.104, 0]}
                radiusTop={0.014}
                height={0.008}
                segments={10}
                color={PALETTE.trim}
                finish="ceramic"
                castShadow={false}
              />
            ) : null}
          </group>
        ))}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Base run
 * ------------------------------------------------------------------ */

function WorktopSlab({ from, to }: { from: number; to: number }) {
  const span = to - from;
  const centre = (from + to) / 2;
  const depth = CARCASS_DEPTH + 0.05;
  const frontZ = CARCASS_DEPTH / 2 + 0.05;
  const y = WORKTOP - TOP_THICK / 2;
  return (
    <group>
      <Box
        size={[span, TOP_THICK, depth]}
        position={[centre, y, 0.025]}
        color={PALETTE.stoneLight}
        finish="stone"
      />
      {/* Bullnose front edge — a stone worktop never ends in a sharp arris. */}
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[centre, y, frontZ]}
        radiusTop={TOP_THICK / 2}
        height={span}
        segments={12}
        color={shade(PALETTE.stoneLight, 0.04)}
        finish="stone"
        castShadow={false}
      />
      {/* Shadow line under the overhang. */}
      <Box
        size={[span, 0.012, 0.03]}
        position={[centre, WORKTOP - TOP_THICK - 0.006, frontZ - 0.02]}
        color={shade(PALETTE.stone, -0.2)}
        finish="stone"
        castShadow={false}
      />
    </group>
  );
}

function BaseRun({
  width,
  seed,
  accent,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  accent: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  /* Cabinet bays stay ~0.6m wide whatever the run: a longer wall means MORE
     doors, not five doors stretched to a metre each. */
  const bays = Math.max(2, Math.min(8, Math.round(width / 0.6)));
  const bayWidth = width / bays;
  const sinkBay = Math.floor((bays - 1) / 2);

  const faceTop = CARCASS_TOP - 0.012;
  const drawerH = 0.15;
  const drawerY = faceTop - drawerH / 2;
  const doorTop = faceTop - drawerH - 0.014;
  const doorBottom = PLINTH + 0.012;
  const doorH = doorTop - doorBottom;
  const doorY = doorBottom + doorH / 2;

  const sinkLeft = -width / 2 + bayWidth * sinkBay;
  const sinkRight = sinkLeft + bayWidth;

  return (
    <group>
      {/* Recessed kickboard, then the carcass in a darker tone than the faces. */}
      <Box
        size={[width, PLINTH, CARCASS_DEPTH - 0.09]}
        position={[0, PLINTH / 2, -0.045]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      <Box
        size={[width, CARCASS_TOP - PLINTH, CARCASS_DEPTH]}
        position={[0, PLINTH + (CARCASS_TOP - PLINTH) / 2, 0]}
        color={CARCASS_TONE}
        finish="paintedTrim"
      />

      {Array.from({ length: bays }, (_, index) => {
        const x = -width / 2 + bayWidth * (index + 0.5);
        if (index === sinkBay) {
          return (
            <group key={index} position={[x, 0, 0]}>
              <ButlerSink width={bayWidth - 0.05} immersive={immersive} />
            </group>
          );
        }
        const hinge: -1 | 1 = index < sinkBay ? -1 : 1;
        return (
          <group key={index} position={[x, 0, CARCASS_DEPTH / 2]}>
            <group position={[0, drawerY, 0]}>
              <DrawerFront width={bayWidth - 0.05} height={drawerH} />
            </group>
            <group position={[0, doorY, 0]}>
              <CabinetDoor
                width={bayWidth - 0.05}
                height={doorH}
                hinge={hinge}
                immersive={immersive}
              />
            </group>
          </group>
        );
      })}

      {/* Worktop, split around the sink. */}
      {sinkLeft + width / 2 > 0.05 ? <WorktopSlab from={-width / 2} to={sinkLeft} /> : null}
      {width / 2 - sinkRight > 0.05 ? <WorktopSlab from={sinkRight} to={width / 2} /> : null}

      {/* Upstand against the wall, with its own small bullnose. */}
      <Box
        size={[width, 0.085, 0.025]}
        position={[0, WORKTOP + 0.0425, -CARCASS_DEPTH / 2 + 0.0125]}
        color={PALETTE.stoneLight}
        finish="stone"
        castShadow={false}
      />
      <Box
        size={[width, 0.012, 0.032]}
        position={[0, WORKTOP + 0.079, -CARCASS_DEPTH / 2 + 0.016]}
        color={shade(PALETTE.stoneLight, 0.06)}
        finish="stone"
        castShadow={false}
      />

      {detail === 'high' ? (
        <group
          position={[
            -width / 2 + bayWidth * ((sinkBay === 0 ? bays - 1 : 0) + 0.45),
            WORKTOP + 0.001,
            0.09,
          ]}
          rotation={[0, seededRange(seed, 12, -0.3, 0.3), 0]}
        >
          {/* Board: end cleats, a face, and a hanging hole. */}
          <SoftBox
            size={[0.36, 0.024, 0.25]}
            radius={0.01}
            position={[0, 0.012, 0]}
            color={PALETTE.oakLight}
            finish="timber"
            castShadow={false}
          />
          <Box
            size={[0.34, 0.007, 0.23]}
            position={[0, 0.026, 0]}
            color={shade(PALETTE.oakLight, -0.14)}
            finish="timber"
            castShadow={false}
          />
          {/* Half a loaf on the board — crust and crumb, not a blob. */}
          <Sphere
            position={[0.06, 0.06, 0.02]}
            radius={0.05}
            segments={10}
            scale={[1.5, 0.86, 1]}
            color={shade(PALETTE.oakPale, -0.18)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.015, 0.075, 0.09]}
            position={[-0.005, 0.062, 0.02]}
            color={PALETTE.linen}
            finish="fabric"
            castShadow={false}
          />
          {immersive ? (
            <>
              <Box
                size={[0.022, 0.005, 0.2]}
                position={[-0.11, 0.032, 0.01]}
                color={PALETTE.steel}
                finish="iron"
                castShadow={false}
              />
              <SoftBox
                size={[0.03, 0.019, 0.1]}
                radius={0.008}
                position={[-0.11, 0.038, -0.15]}
                color={PALETTE.walnutDark}
                finish="polishedTimber"
                castShadow={false}
              />
              <Cylinder
                position={[-0.11, 0.038, -0.1]}
                radiusTop={0.007}
                height={0.02}
                rotation={[Math.PI / 2, 0, 0]}
                segments={6}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
            </>
          ) : null}
        </group>
      ) : null}

      {/* Tea towel over a rail on the cabinet front — two folds, not one flat sheet. */}
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[width / 2 - 0.26, 0.73, CARCASS_DEPTH / 2 + 0.055]}
        radiusTop={0.011}
        height={0.34}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <SoftBox
        size={[0.2, 0.29, 0.012]}
        radius={0.006}
        position={[width / 2 - 0.28, 0.585, CARCASS_DEPTH / 2 + 0.062]}
        rotation={[0, 0, 0.03]}
        color={accent}
        finish="fabric"
        castShadow={false}
      />
      <SoftBox
        size={[0.16, 0.24, 0.011]}
        radius={0.006}
        position={[width / 2 - 0.235, 0.605, CARCASS_DEPTH / 2 + 0.072]}
        rotation={[0, 0, -0.05]}
        color={shade(accent, 0.14)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Crockery — rims, walls and feet. A plate is never a bare disc.
 * ------------------------------------------------------------------ */

function Plate({
  radius,
  color,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}: {
  radius: number;
  color: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <group position={position} rotation={rotation}>
      {/* Flared rim. */}
      <Cylinder
        radiusTop={radius}
        radiusBottom={radius * 0.82}
        height={0.013}
        segments={18}
        color={color}
        finish="ceramic"
        castShadow={false}
      />
      {/* Well, dropped into the rim so the eye reads a lip. */}
      <Cylinder
        position={[0, 0.0035, 0]}
        radiusTop={radius * 0.72}
        height={0.006}
        segments={16}
        color={shade(color, -0.07)}
        finish="ceramic"
        castShadow={false}
      />
      {/* Foot ring — the plate stands on this, not on its face. */}
      <Cylinder
        position={[0, -0.0125, 0]}
        radiusTop={radius * 0.44}
        height={0.012}
        segments={12}
        color={shade(color, -0.1)}
        finish="ceramic"
        castShadow={false}
      />
    </group>
  );
}

function Bowl({
  radius,
  color,
  position,
}: {
  radius: number;
  color: string;
  position: [number, number, number];
}) {
  const h = radius * 0.82;
  return (
    <group position={position}>
      <Cylinder
        position={[0, 0.006, 0]}
        radiusTop={radius * 0.48}
        height={0.012}
        segments={12}
        color={shade(color, -0.1)}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.012 + h / 2, 0]}
        radiusTop={radius}
        radiusBottom={radius * 0.5}
        height={h}
        segments={16}
        color={color}
        finish="ceramic"
      />
      {/* Darker interior sunk below the rim: that gap is the wall thickness. */}
      <Cylinder
        position={[0, 0.012 + h * 0.6, 0]}
        radiusTop={radius - 0.009}
        radiusBottom={radius * 0.42}
        height={h * 0.66}
        segments={16}
        color={shade(color, -0.2)}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.012 + h - 0.004, 0]}
        radiusTop={radius + 0.003}
        radiusBottom={radius}
        height={0.009}
        segments={16}
        color={shade(color, 0.08)}
        finish="ceramic"
        castShadow={false}
      />
    </group>
  );
}

function Cup({
  color,
  position,
  rotationY,
  immersive,
}: {
  color: string;
  position: [number, number, number];
  rotationY: number;
  immersive: boolean;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Cylinder
        position={[0, 0.006, 0]}
        radiusTop={0.031}
        height={0.012}
        segments={10}
        color={shade(color, -0.08)}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.055, 0]}
        radiusTop={0.044}
        radiusBottom={0.033}
        height={0.086}
        segments={14}
        color={color}
        finish="ceramic"
      />
      <Cylinder
        position={[0, 0.094, 0]}
        radiusTop={0.0455}
        radiusBottom={0.0435}
        height={0.009}
        segments={14}
        color={shade(color, 0.09)}
        finish="ceramic"
        castShadow={false}
      />
      {immersive ? (
        <Cylinder
          position={[0, 0.09, 0]}
          radiusTop={0.036}
          height={0.006}
          segments={12}
          color={shade(color, -0.22)}
          finish="ceramic"
          castShadow={false}
        />
      ) : null}
      {/* Handle: two short bars making a C, in the same glaze as the body. */}
      <Cylinder
        rotation={[0, 0, -0.95]}
        position={[0.06, 0.078, 0]}
        radiusTop={0.007}
        height={0.046}
        segments={6}
        color={color}
        finish="ceramic"
        castShadow={false}
      />
      <Cylinder
        rotation={[0, 0, 0.95]}
        position={[0.06, 0.036, 0]}
        radiusTop={0.007}
        height={0.046}
        segments={6}
        color={color}
        finish="ceramic"
        castShadow={false}
      />
    </group>
  );
}

function Crockery({
  seed,
  width,
  y,
  detail,
  immersive,
}: {
  seed: string;
  width: number;
  y: number;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  if (detail === 'low') {
    // Grouped masses of different height and tone — never one flat slab.
    return (
      <group position={[0, y, 0]}>
        <Cylinder
          position={[-width * 0.3, 0.05, -0.01]}
          radiusTop={0.115}
          radiusBottom={0.098}
          height={0.1}
          segments={12}
          color={PALETTE.trim}
          finish="ceramic"
          castShadow={false}
        />
        <Cylinder
          position={[-width * 0.05, 0.042, 0.01]}
          radiusTop={0.088}
          radiusBottom={0.046}
          height={0.084}
          segments={12}
          color={PALETTE.plasterCool}
          finish="ceramic"
          castShadow={false}
        />
        <Cylinder
          position={[width * 0.16, 0.043, -0.02]}
          radiusTop={0.044}
          radiusBottom={0.033}
          height={0.086}
          segments={10}
          color={PALETTE.linen}
          finish="ceramic"
          castShadow={false}
        />
        <Cylinder
          position={[width * 0.31, 0.038, 0.02]}
          radiusTop={0.042}
          radiusBottom={0.032}
          height={0.076}
          segments={10}
          color={shade(PALETTE.linen, -0.1)}
          finish="ceramic"
          castShadow={false}
        />
      </group>
    );
  }

  const slots = Math.max(2, Math.floor(width / 0.34));
  return (
    <group>
      {Array.from({ length: slots }, (_, index) => {
        const x = -width / 2 + 0.14 + (index * (width - 0.28)) / Math.max(1, slots - 1);
        // One block of sixteen salts per slot. The offsets used to be `index +
        // 5/9/12/21/…` with an inner `index * 4 + plate` on top, and a shelf is
        // five or six slots wide — so slot 4's stack height and slot 0's plate
        // radius were the same hash, and the plate tones tracked the very roll
        // that had chosen what stood in the slot.
        const salt = index * 16;
        const kind = Math.floor(seededRange(seed, salt, 0, 3));
        const jitter = seededRange(seed, salt + 1, -0.03, 0.03);
        if (kind === 0) {
          // A short stack: only the top plate is fully modelled.
          const count = 2 + Math.floor(seededRange(seed, salt + 2, 0, 2.99));
          const radius = seededRange(seed, salt + 3, 0.105, 0.12);
          return (
            <group key={index} position={[x + jitter, y, -0.02]}>
              {Array.from({ length: count - 1 }, (_, plate) => (
                <Cylinder
                  key={plate}
                  position={[0, 0.008 + plate * 0.016, 0]}
                  radiusTop={radius}
                  radiusBottom={radius * 0.86}
                  height={0.014}
                  segments={16}
                  color={shade(PALETTE.trim, seededRange(seed, salt + 8 + plate, -0.07, 0.02))}
                  finish="ceramic"
                  castShadow={false}
                />
              ))}
              <Plate
                radius={radius}
                color={PALETTE.trim}
                position={[0, 0.023 + (count - 2) * 0.016, 0]}
                rotation={[0, seededRange(seed, salt + 4, -0.4, 0.4), 0]}
              />
            </group>
          );
        }
        if (kind === 1) {
          return (
            <Bowl
              key={index}
              radius={seededRange(seed, salt + 5, 0.082, 0.098)}
              color={PALETTE.plasterCool}
              position={[x + jitter, y, 0.005]}
            />
          );
        }
        return (
          <group key={index} position={[x + jitter, y, 0]}>
            <Cup
              color={PALETTE.linen}
              position={[-0.05, 0, -0.02]}
              rotationY={seededRange(seed, salt + 6, -0.6, 0.6)}
              immersive={immersive}
            />
            <Cup
              color={shade(PALETTE.linen, -0.09)}
              position={[0.06, 0, 0.03]}
              rotationY={seededRange(seed, salt + 7, 1.6, 2.8)}
              immersive={immersive}
            />
          </group>
        );
      })}
    </group>
  );
}

function OpenShelves({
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
  const levels = [1.36, 1.72];
  /* A bracket every 0.9m or so — two of them under a shelf that now runs the
     length of the wall would be a board bending in the middle. */
  const brackets = Math.max(2, Math.round(width / 0.9) + 1);
  return (
    <group>
      {levels.map((y, index) => (
        <group key={y}>
          <Box
            size={[width, 0.036, 0.3]}
            position={[0, y - 0.018, 0]}
            color={PALETTE.oak}
            finish="timber"
          />
          {/* Front bead under the board and a plate groove on top. */}
          <Box
            size={[width, 0.018, 0.024]}
            position={[0, y - 0.045, 0.148]}
            color={shade(PALETTE.oak, -0.22)}
            finish="timber"
            castShadow={false}
          />
          {Array.from({ length: brackets }, (_, bracket) => (
            <Box
              key={bracket}
              size={[0.035, 0.17, 0.2]}
              position={[
                -width / 2 + 0.09 + ((width - 0.18) * bracket) / (brackets - 1),
                y - 0.12,
                -0.04,
              ]}
              rotation={[0.5, 0, 0]}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          ))}
          <Crockery
            seed={`${seed}-${index}`}
            width={width - 0.16}
            y={y}
            detail={detail}
            immersive={immersive}
          />
          {detail === 'high' ? (
            // One plate leaning on the wall behind the row, breaking the line.
            <Plate
              radius={0.125}
              color={shade(PALETTE.trim, -0.05)}
              position={[width * (index === 0 ? -0.36 : 0.34), y + 0.125, -0.11]}
              rotation={[1.42, 0, seededRange(seed, index + 60, -0.12, 0.12)]}
            />
          ) : null}
          {detail === 'high' && index === 1 ? (
            <>
              <Cylinder
                position={[width * 0.16, y - 0.062, 0.06]}
                radiusTop={0.006}
                height={0.055}
                segments={6}
                color={PALETTE.iron}
                finish="iron"
                castShadow={false}
              />
              <Cup
                color={PALETTE.linen}
                position={[width * 0.16 - 0.06, y - 0.186, 0.06]}
                rotationY={0}
                immersive={immersive}
              />
            </>
          ) : null}
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Range
 * ------------------------------------------------------------------ */

function Range({
  width,
  ceiling,
  detail,
  immersive,
}: {
  width: number;
  ceiling: number;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const body = 0.9;
  const depth = 0.66;
  const doorW = width / 2 - 0.07;
  return (
    <group>
      <Box
        size={[width - 0.08, 0.1, depth - 0.07]}
        position={[0, 0.05, -0.02]}
        color={PALETTE.ebony}
        finish="iron"
      />
      <Box
        size={[width, body - 0.16, depth]}
        position={[0, 0.1 + (body - 0.16) / 2, 0]}
        color={PALETTE.iron}
        finish="iron"
      />

      {/* Two oven doors: cast frame, glass pane, chrome trim and a handle rail. */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (width / 4 + 0.008), 0.46, depth / 2 + 0.012]}>
          <SoftBox
            size={[doorW, 0.52, 0.028]}
            radius={0.01}
            color={shade(PALETTE.iron, 0.12)}
            finish="iron"
            castShadow={false}
          />
          <Box
            size={[doorW - 0.09, 0.23, 0.012]}
            position={[0, 0.07, 0.02]}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          <Box
            size={[doorW - 0.12, 0.2, 0.012]}
            position={[0, 0.07, 0.026]}
            color={PALETTE.ebony}
            finish="glass"
            castShadow={false}
          />
          {[-1, 1].map((post) => (
            <Box
              key={post}
              size={[0.022, 0.03, 0.05]}
              position={[post * (doorW / 2 - 0.055), -0.16, 0.038]}
              color={PALETTE.steel}
              finish="iron"
              castShadow={false}
            />
          ))}
          <Cylinder
            rotation={[0, 0, Math.PI / 2]}
            position={[0, -0.16, 0.06]}
            radiusTop={0.017}
            height={doorW - 0.08}
            segments={8}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          {immersive ? (
            <Cylinder
              rotation={[Math.PI / 2, 0, 0]}
              position={[side * -(doorW / 2 - 0.03), 0.2, 0.026]}
              radiusTop={0.012}
              height={0.03}
              segments={8}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}

      {/* Control panel with dials. */}
      <Box
        size={[width - 0.06, 0.09, 0.02]}
        position={[0, body - 0.08, depth / 2 + 0.014]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <group key={`dial${side}`} position={[side * 0.11, body - 0.08, depth / 2 + 0.03]}>
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            radiusTop={0.03}
            height={0.02}
            segments={10}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          <Box
            size={[0.008, 0.024, 0.012]}
            position={[0, 0.012, 0.012]}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
        </group>
      ))}

      {/* Hob: a steel plate, two lidded hotplates and two open burner rings. */}
      <Box
        size={[width + 0.05, 0.055, depth + 0.05]}
        position={[0, body - 0.0325, 0]}
        color={PALETTE.ebony}
        finish="iron"
      />
      <Box
        size={[width - 0.02, 0.014, depth - 0.06]}
        position={[0, body + 0.007, 0]}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <group key={`lid${side}`} position={[side * (width * 0.23), body + 0.014, -0.15]}>
          <Cylinder
            radiusTop={0.105}
            radiusBottom={0.11}
            height={0.022}
            segments={16}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.02, 0]}
            radiusTop={0.032}
            radiusBottom={0.05}
            height={0.03}
            segments={12}
            color={shade(PALETTE.steel, 0.14)}
            finish="iron"
            castShadow={false}
          />
          <Cylinder
            rotation={[0, 0, Math.PI / 2]}
            position={[0, 0.05, 0]}
            radiusTop={0.011}
            height={0.1}
            segments={8}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
        </group>
      ))}
      {[-1, 1].map((side) => (
        <group key={`burner${side}`} position={[side * (width * 0.23), body + 0.014, 0.15]}>
          <Cylinder
            radiusTop={0.088}
            radiusBottom={0.082}
            height={0.016}
            segments={14}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
          <Cylinder
            position={[0, 0.014, 0]}
            radiusTop={0.058}
            height={0.008}
            segments={12}
            color={shade(PALETTE.ebony, 0.16)}
            finish="iron"
            castShadow={false}
          />
        </group>
      ))}

      {/* Kettle: body, rolled rim, spout, strap handle and a lid knob. */}
      <group position={[-width * 0.23, body + 0.025, -0.15]}>
        <Cylinder
          position={[0, 0.062, 0]}
          radiusTop={0.076}
          radiusBottom={0.086}
          height={0.124}
          segments={14}
          color={PALETTE.steel}
          finish="iron"
        />
        <Cylinder
          position={[0, 0.128, 0]}
          radiusTop={0.079}
          radiusBottom={0.076}
          height={0.014}
          segments={14}
          color={shade(PALETTE.steel, 0.16)}
          finish="iron"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.146, 0]}
          radiusTop={0.042}
          height={0.022}
          segments={10}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
        <Sphere
          position={[0, 0.166, 0]}
          radius={0.017}
          segments={8}
          color={PALETTE.ebony}
          finish="iron"
          castShadow={false}
        />
        <Cylinder
          rotation={[0, 0, -1.05]}
          position={[0.093, 0.088, 0]}
          radiusTop={0.011}
          radiusBottom={0.023}
          height={0.11}
          segments={8}
          color={PALETTE.steel}
          finish="iron"
          castShadow={false}
        />
        {[-1, 1].map((side) => (
          <Cylinder
            key={side}
            rotation={[0, 0, side * 0.75]}
            position={[side * 0.05, 0.16, 0]}
            radiusTop={0.008}
            height={0.075}
            segments={6}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
        ))}
        <Cylinder
          rotation={[0, 0, Math.PI / 2]}
          position={[0, 0.185, 0]}
          radiusTop={0.008}
          height={0.07}
          segments={6}
          color={PALETTE.ebony}
          finish="iron"
          castShadow={false}
        />
      </group>

      {/* Splashback, tiled, then the mantel and hood over it. */}
      <Box
        size={[width + 0.16, 1.5, 0.03]}
        position={[0, body + 0.75, -depth / 2 - 0.01]}
        color={PALETTE.plasterCool}
        finish="ceramic"
        castShadow={false}
      />
      {detail === 'high'
        ? Array.from({ length: immersive ? 16 : 8 }, (_, index) => {
            const columns = 4;
            const column = index % columns;
            const row = Math.floor(index / columns);
            return (
              <Box
                key={`tile${index}`}
                size={[(width + 0.1) / columns - 0.014, 0.24, 0.012]}
                position={[
                  -(width + 0.1) / 2 + ((width + 0.1) / columns) * (column + 0.5),
                  body + 0.22 + row * 0.26,
                  -depth / 2 + 0.012,
                ]}
                color={shade(PALETTE.plasterCool, row % 2 === column % 2 ? 0.05 : -0.05)}
                finish="ceramic"
                castShadow={false}
              />
            );
          })
        : null}

      <group position={[0, 1.62, -0.06]}>
        <Box
          size={[width + 0.12, 0.14, depth]}
          position={[0, 0.07, 0]}
          color={PALETTE.plaster}
          finish="plaster"
        />
        <Box
          size={[width + 0.12, 0.34, 0.1]}
          position={[0, -0.1, depth / 2 - 0.16]}
          rotation={[0.62, 0, 0]}
          color={PALETTE.plaster}
          finish="plaster"
        />
        {/* Mantel shelf on corbels. */}
        <Box
          size={[width + 0.2, 0.05, depth + 0.07]}
          position={[0, 0.16, 0]}
          color={PALETTE.oak}
          finish="polishedTimber"
        />
        <Box
          size={[width + 0.2, 0.022, depth + 0.09]}
          position={[0, 0.126, 0]}
          color={shade(PALETTE.oak, -0.22)}
          finish="polishedTimber"
          castShadow={false}
        />
        {[-1, 1].map((side) => (
          <Box
            key={`corbel${side}`}
            size={[0.06, 0.13, 0.16]}
            position={[side * (width / 2 + 0.02), 0.06, depth / 2 - 0.1]}
            rotation={[0.42, 0, 0]}
            color={PALETTE.oak}
            finish="timber"
            castShadow={false}
          />
        ))}
        <Box
          size={[0.44, Math.max(0.2, ceiling - 1.86), 0.36]}
          position={[0, 0.19 + Math.max(0.2, ceiling - 1.86) / 2, -0.1]}
          color={PALETTE.plaster}
          finish="plaster"
        />
        {detail === 'high' ? (
          /* The mantel was a scrubbed shelf at eye height with nothing on it.
             Tea and salt within reach of the hob, and the matches for the
             burners left out where they were last used. The whole group stands
             on the front third of the shelf, clear of the chimney breast. */
          <group position={[-width * 0.3, 0.185, 0.2]}>
            <Cylinder
              position={[0, 0.058, 0]}
              radiusTop={0.045}
              radiusBottom={0.047}
              height={0.116}
              segments={10}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Cylinder
              position={[0, 0.124, 0]}
              radiusTop={0.044}
              radiusBottom={0.048}
              height={0.016}
              segments={10}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            <Cylinder
              position={[0.112, 0.045, -0.025]}
              radiusTop={0.037}
              radiusBottom={0.039}
              height={0.09}
              segments={10}
              color={shade(PALETTE.brassDark, -0.14)}
              finish="brass"
              castShadow={false}
            />
            <SoftBox
              size={[0.076, 0.026, 0.05]}
              radius={0.005}
              position={[0.216, 0.013, 0.012]}
              rotation={[0, 0.42, 0]}
              color={PALETTE.leather}
              finish="fabric"
              castShadow={false}
            />
            {immersive ? (
              // One spent match, dropped beside the box rather than in it.
              <Cylinder
                rotation={[0, 0.9, Math.PI / 2]}
                position={[0.272, 0.0025, -0.028]}
                radiusTop={0.0025}
                height={0.042}
                segments={5}
                color={PALETTE.ebony}
                finish="timber"
                castShadow={false}
              />
            ) : null}
          </group>
        ) : null}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Larder press
 * ------------------------------------------------------------------ */

/**
 * The tall cupboard the range wall was always missing: a plinth, a carcass with
 * two panelled doors under a pair of drawers, a cornice, and — where the room
 * has the height for it — a crock and a couple of stacked pans on top.
 */
function LarderPress({
  width,
  ceiling,
  seed,
  detail,
  immersive,
}: {
  width: number;
  ceiling: number;
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const depth = 0.56;
  const height = Math.min(2.06, ceiling - 0.34);
  const cornice = 0.075;
  const carcassTop = height - cornice;
  const drawerH = 0.16;
  const drawerY = carcassTop - 0.05 - drawerH / 2;
  const doorTop = drawerY - drawerH / 2 - 0.016;
  const doorBottom = PLINTH + 0.014;
  const doorH = doorTop - doorBottom;
  const leaves = Math.max(2, Math.round(width / 0.56));
  const leaf = (width - 0.05) / leaves;
  const drawers = Math.max(2, Math.round(width / 0.6));
  const drawerW = (width - 0.06) / drawers;
  return (
    <group>
      <Box
        size={[width, PLINTH, depth - 0.08]}
        position={[0, PLINTH / 2, -0.04]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      <Box
        size={[width, carcassTop - PLINTH, depth]}
        position={[0, PLINTH + (carcassTop - PLINTH) / 2, 0]}
        color={CARCASS_TONE}
        finish="paintedTrim"
      />
      {Array.from({ length: leaves }, (_, index) => (
        <group
          key={`leaf${index}`}
          position={[
            -width / 2 + 0.025 + leaf / 2 + index * leaf,
            doorBottom + doorH / 2,
            depth / 2,
          ]}
        >
          <CabinetDoor
            width={leaf - 0.03}
            height={doorH}
            hinge={index < leaves / 2 ? -1 : 1}
            immersive={immersive}
          />
        </group>
      ))}
      {Array.from({ length: drawers }, (_, index) => (
        <group
          key={`drawer${index}`}
          position={[-width / 2 + 0.03 + drawerW / 2 + index * drawerW, drawerY, depth / 2]}
        >
          <DrawerFront width={drawerW - 0.035} height={drawerH} />
        </group>
      ))}
      {/* Bench between the drawers and the doors, and the cornice over the lot. */}
      <Box
        size={[width + 0.03, 0.03, depth + 0.03]}
        position={[0, doorTop + 0.015, 0.015]}
        color={PALETTE.stoneLight}
        finish="stone"
        castShadow={false}
      />
      <Box
        size={[width + 0.06, cornice - 0.02, depth + 0.05]}
        position={[0, carcassTop + (cornice - 0.02) / 2, 0.025]}
        color={CABINET}
        finish="paintedTrim"
      />
      <Box
        size={[width + 0.1, 0.022, depth + 0.09]}
        position={[0, height - 0.011, 0.035]}
        color={shade(CABINET, 0.06)}
        finish="paintedTrim"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          <Cylinder
            position={[-width * 0.26, height + 0.09, 0]}
            radiusTop={0.1}
            radiusBottom={0.115}
            height={0.18}
            segments={14}
            color={shade(PALETTE.oakPale, -0.24)}
            finish="ceramic"
            castShadow={false}
          />
          <Cylinder
            position={[-width * 0.26, height + 0.185, 0]}
            radiusTop={0.088}
            radiusBottom={0.098}
            height={0.022}
            segments={14}
            color={shade(PALETTE.oakPale, -0.1)}
            finish="ceramic"
            castShadow={false}
          />
          {/* A pan is drawn hanging, its mouth at the origin — stand it on the
              cornice by lifting it by its own depth. */}
          <group position={[width * 0.24, height + 0.132, -0.02]}>
            <Pan radius={0.11} depth={0.11} copper seed={seed} salt={301} immersive={immersive} />
          </group>
          {immersive ? (
            <group position={[width * 0.24, height + 0.232, -0.02]}>
              <Pan
                radius={0.086}
                depth={0.088}
                copper={false}
                seed={seed}
                salt={307}
                immersive={immersive}
              />
            </group>
          ) : null}
        </>
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Pan rail
 * ------------------------------------------------------------------ */

function Pan({
  radius,
  depth,
  copper,
  seed,
  salt,
  immersive,
}: {
  radius: number;
  depth: number;
  copper: boolean;
  seed: string;
  salt: number;
  immersive: boolean;
}) {
  const shell = copper ? PALETTE.brass : PALETTE.iron;
  const rim = copper ? PALETTE.brassDark : PALETTE.steel;
  return (
    <group>
      <Cylinder
        position={[0, -depth / 2, 0]}
        radiusTop={radius}
        radiusBottom={radius * 0.88}
        height={depth}
        segments={14}
        color={shell}
        finish={copper ? 'brass' : 'iron'}
      />
      {/* Rolled rim, standing proud of the body. */}
      <Cylinder
        position={[0, 0.006, 0]}
        radiusTop={radius + 0.007}
        radiusBottom={radius + 0.004}
        height={0.014}
        segments={14}
        color={rim}
        finish={copper ? 'brass' : 'iron'}
        castShadow={false}
      />
      {/* Pale tinned interior — the contrast inside the mouth reads as a vessel. */}
      <Cylinder
        position={[0, -0.012, 0]}
        radiusTop={radius - 0.008}
        height={0.01}
        segments={14}
        color={PALETTE.steel}
        finish="iron"
        castShadow={false}
      />
      {/* Handle: iron bar with a riveted collar where it meets the shell. */}
      <Box
        size={[0.04, 0.03, 0.03]}
        position={[radius + 0.012, -depth * 0.3, 0]}
        rotation={[0, 0, 0.5]}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      <Cylinder
        rotation={[0, 0, Math.PI / 2 - 0.55]}
        position={[radius + 0.085, -depth * 0.3 + 0.055, 0]}
        radiusTop={0.013}
        radiusBottom={0.016}
        height={0.19}
        segments={6}
        color={PALETTE.ebony}
        finish="iron"
        castShadow={false}
      />
      {immersive
        ? [-1, 1].map((side) => (
            <Sphere
              key={side}
              position={[radius + 0.014, -depth * 0.3 + side * 0.012, side * 0.011]}
              radius={0.005}
              segments={6}
              color={PALETTE.steel}
              finish="iron"
              castShadow={false}
            />
          ))
        : null}
      {seededRange(seed, salt, 0, 1) > 0.6 ? (
        <Cylinder
          position={[0, 0.016, 0]}
          radiusTop={radius * 0.9}
          height={0.016}
          segments={14}
          color={rim}
          finish={copper ? 'brass' : 'iron'}
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

function PanRail({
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
  const count =
    detail === 'high'
      ? Math.max(2, Math.min(8, Math.floor(width / 0.3)))
      : Math.max(2, Math.floor(width / 0.5));
  const railY = 1.52;
  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (width / 2 - 0.02), 0, 0.05]}>
          <Box
            size={[0.04, 0.15, 0.04]}
            position={[0, railY + 0.06, 0]}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
          <Box
            size={[0.06, 0.02, 0.06]}
            position={[0, railY + 0.14, -0.01]}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
        </group>
      ))}
      <Cylinder
        rotation={[0, 0, Math.PI / 2]}
        position={[0, railY, 0.05]}
        radiusTop={0.016}
        height={width}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
      />
      {Array.from({ length: count }, (_, index) => {
        const x =
          -width / 2 + (width * (index + 0.5)) / count + seededRange(seed, index + 70, -0.02, 0.02);
        const radius = seededRange(seed, index, 0.075, 0.115);
        const drop = seededRange(seed, index + 10, 0.17, 0.26);
        const copper = seededRange(seed, index + 90, 0, 1) > 0.42;
        return (
          <group key={index} position={[x, railY - drop, 0.05]}>
            {/* S-hook, reaching from the pan's rim up to the rail. */}
            <Cylinder
              position={[0, drop / 2, 0]}
              radiusTop={0.008}
              height={drop}
              segments={6}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
            <Cylinder
              rotation={[0, 0, 0.7]}
              position={[-0.012, drop - 0.004, 0]}
              radiusTop={0.008}
              height={0.04}
              segments={6}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
            <Pan
              radius={radius}
              depth={seededRange(seed, index + 50, 0.1, 0.15)}
              copper={copper}
              seed={seed}
              salt={index + 111}
              immersive={immersive}
            />
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Jar shelf
 * ------------------------------------------------------------------ */

function JarShelf({
  width,
  seed,
  accent,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  accent: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const jars =
    detail === 'high'
      ? Math.max(3, Math.min(12, Math.floor(width / 0.2)))
      : Math.max(3, Math.floor(width / 0.38));
  const contents = [
    PALETTE.oakPale,
    PALETTE.leather,
    PALETTE.walnutDark,
    PALETTE.foliageDeep,
    PALETTE.brick,
  ];
  const shelfY = 1.38;
  /* Brackets follow the board's length rather than always being a pair. */
  const brackets = Math.max(2, Math.round(width / 0.9) + 1);
  return (
    <group>
      <Box
        size={[width, 0.035, 0.24]}
        position={[0, shelfY - 0.017, 0]}
        color={PALETTE.oak}
        finish="timber"
      />
      <Box
        size={[width, 0.016, 0.02]}
        position={[0, shelfY - 0.042, 0.118]}
        color={shade(PALETTE.oak, -0.22)}
        finish="timber"
        castShadow={false}
      />
      {Array.from({ length: brackets }, (_, index) => (
        <Box
          key={index}
          size={[0.03, 0.14, 0.16]}
          position={[
            -width / 2 + 0.07 + ((width - 0.14) * index) / (brackets - 1),
            shelfY - 0.09,
            -0.03,
          ]}
          rotation={[0.55, 0, 0]}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ))}
      {Array.from({ length: jars }, (_, index) => {
        const x =
          -width / 2 +
          (width * (index + 0.5)) / jars +
          seededRange(seed, index + 80, -0.012, 0.012);
        const radius = seededRange(seed, index, 0.045, 0.062);
        const body = seededRange(seed, index + 30, 0.11, 0.17);
        const fill = index === 1 ? accent : seededPick(seed, index + 60, contents);
        return (
          <group key={index} position={[x, shelfY, 0]}>
            {/* Glass body, shouldered neck, then a screw lid. */}
            <Cylinder
              position={[0, body / 2, 0]}
              radiusTop={radius}
              height={body}
              segments={12}
              color={PALETTE.glassCool}
              finish="glass"
              castShadow={false}
              opacity={0.34}
              depthWrite={false}
            />
            <Cylinder
              position={[0, body + 0.017, 0]}
              radiusTop={radius * 0.62}
              radiusBottom={radius}
              height={0.034}
              segments={12}
              color={PALETTE.glassCool}
              finish="glass"
              opacity={0.34}
              depthWrite={false}
              castShadow={false}
            />
            {/* Contents stop short of the neck, which is what says "jar". */}
            <Cylinder
              position={[0, body * 0.36, 0]}
              radiusTop={radius - 0.007}
              height={body * 0.66}
              segments={12}
              color={fill}
              finish="fabric"
              castShadow={false}
            />
            <Cylinder
              position={[0, body + 0.046, 0]}
              radiusTop={radius * 0.68}
              height={0.026}
              segments={12}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            {immersive ? (
              <Box
                size={[radius * 1.1, 0.03, 0.004]}
                position={[0, body * 0.42, radius - 0.002]}
                color={PALETTE.linen}
                finish="fabric"
                castShadow={false}
              />
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Prep table
 * ------------------------------------------------------------------ */

function PrepTable({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const top = 0.86;
  const width = 0.92;
  const depth = 0.58;
  const topThick = 0.05;
  const apronTop = top - topThick;
  const legTop = apronTop + 0.01;
  const inset = 0.08;
  const legs: [number, number][] = [
    [-width / 2 + inset, -depth / 2 + inset],
    [width / 2 - inset, -depth / 2 + inset],
    [-width / 2 + inset, depth / 2 - inset],
    [width / 2 - inset, depth / 2 - inset],
  ];
  return (
    <group>
      {/* Tapered square legs — a 4-sided cylinder gives a real taper. */}
      {legs.map(([x, z]) => (
        <group key={`${x}:${z}`}>
          <Cylinder
            position={[x, legTop / 2, z]}
            rotation={[0, Math.PI / 4, 0]}
            radiusTop={0.072 * POST}
            radiusBottom={0.046 * POST}
            height={legTop}
            segments={4}
            color={PALETTE.oak}
            finish="timber"
          />
          <Box
            size={[0.05, 0.014, 0.05]}
            position={[x, 0.007, z]}
            color={PALETTE.walnutDark}
            finish="timber"
            castShadow={false}
          />
        </group>
      ))}
      {/* Apron rails set in from the edge, on all four sides. */}
      {[-1, 1].map((side) => (
        <Box
          key={`rail${side}`}
          size={[width - inset * 2, 0.08, 0.022]}
          position={[0, apronTop - 0.045, side * (depth / 2 - inset)]}
          color={PALETTE.oak}
          finish="timber"
          castShadow={false}
        />
      ))}
      {[-1, 1].map((side) => (
        <Box
          key={`end${side}`}
          size={[0.022, 0.08, depth - inset * 2]}
          position={[side * (width / 2 - inset), apronTop - 0.045, 0]}
          color={shade(PALETTE.oak, -0.06)}
          finish="timber"
          castShadow={false}
        />
      ))}
      {/* Slatted pot shelf. */}
      {[0, 1, 2].map((slat) => (
        <Box
          key={slat}
          size={[width - 0.16, 0.018, (depth - 0.2) / 3 - 0.02]}
          position={[0, 0.24, -depth / 2 + 0.1 + ((depth - 0.2) / 3) * (slat + 0.5)]}
          color={shade(PALETTE.oak, -0.1)}
          finish="timber"
          castShadow={false}
        />
      ))}
      {/* Scrubbed top: a core with plank lines proud of it. */}
      <Box
        size={[width, topThick - 0.014, depth]}
        position={[0, top - topThick + (topThick - 0.014) / 2, 0]}
        color={shade(PALETTE.oakLight, -0.2)}
        finish="timber"
      />
      {Array.from({ length: 4 }, (_, index) => (
        <Box
          key={index}
          size={[width - 0.008, 0.016, depth / 4 - 0.008]}
          position={[0, top - 0.008, -depth / 2 + (depth / 4) * (index + 0.5)]}
          color={shade(PALETTE.oakLight, seededRange(seed, index + 40, -0.11, 0.09))}
          finish="timber"
          castShadow={false}
        />
      ))}
      {detail === 'high' ? (
        <>
          <Bowl radius={0.12} color={PALETTE.plasterCool} position={[-0.24, top, 0.02]} />
          <Sphere
            position={[-0.24, top + 0.09, 0.02]}
            radius={0.085}
            segments={10}
            scale={[1, 0.5, 1]}
            color={PALETTE.oakPale}
            finish="fabric"
            castShadow={false}
          />
          <group position={[0.22, 0.25, 0]}>
            <SoftBox
              size={[0.3, 0.16, 0.28]}
              radius={0.05}
              position={[0, 0.08, 0]}
              color={PALETTE.oakPale}
              finish="fabric"
              castShadow={false}
            />
            <Box
              size={[0.3, 0.02, 0.28]}
              position={[0, 0.166, 0]}
              color={shade(PALETTE.oakPale, -0.16)}
              finish="fabric"
              castShadow={false}
            />
            {immersive ? (
              <Sphere
                position={[0.02, 0.19, 0]}
                radius={0.05}
                segments={10}
                color={PALETTE.ember}
                finish="fabric"
                castShadow={false}
              />
            ) : null}
          </group>
          {/* Rolling pin, off-axis. */}
          <group
            position={[0.2, top + 0.026, 0.16]}
            rotation={[0, seededRange(seed, 77, -0.5, 0.5), 0]}
          >
            <Cylinder
              rotation={[0, 0, Math.PI / 2]}
              radiusTop={0.026}
              height={0.26}
              segments={10}
              color={PALETTE.oakPale}
              finish="polishedTimber"
              castShadow={false}
            />
            {[-1, 1].map((side) => (
              <Cylinder
                key={side}
                rotation={[0, 0, Math.PI / 2]}
                position={[side * 0.17, 0, 0]}
                radiusTop={0.011}
                height={0.08}
                segments={8}
                color={shade(PALETTE.oakPale, -0.14)}
                finish="polishedTimber"
                castShadow={false}
              />
            ))}
          </group>
        </>
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Hanging cupboard
 * ------------------------------------------------------------------ */

/**
 * Salt cupboard, drawer and peg rail.
 *
 * Every wall in this room was busy at one height and bare at every other: jars
 * at head height with a metre of plaster under them, pans hung with nothing
 * beside them. This is the piece for the stretch the fitted runs cannot reach —
 * the last half-metre before a corner, or the wall on the far side of a
 * doorway. A carcass with one panelled door, a long drawer under it, and a peg
 * rail carrying the apron and a bunch of herbs put up to dry.
 *
 * It hangs rather than stands because the floor of a working kitchen is already
 * spoken for by the counter, the range and the table.
 */
function HangingCupboard({
  width,
  seed,
  accent,
  detail,
  immersive,
}: {
  width: number;
  seed: string;
  accent: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const depth = 0.21;
  const box = 0.56; // door opening: tall enough for two shelves of jars
  const drawerH = detail === 'high' ? 0.13 : 0;
  /* Underside at 1.12 puts the drawer front at chest height and the door dead
     level with a walker's eye, and still leaves the cornice under a raised hand
     in a room whose ceiling may only be 2.42m. */
  const bottom = 1.12;
  const carcass = box + drawerH;
  const doorY = bottom + drawerH + box / 2;
  const pegY = bottom - 0.052; // rail tucked up under the base moulding, not floating below it

  return (
    <group>
      <Box
        size={[width, carcass, depth]}
        position={[0, bottom + carcass / 2, depth / 2]}
        color={CARCASS_TONE}
        finish="paintedTrim"
      />
      {/* Cornice over, base moulding under: what stops a hung box reading as a box. */}
      <Box
        size={[width + 0.05, 0.034, depth + 0.05]}
        position={[0, bottom + carcass + 0.017, depth / 2 + 0.025]}
        color={CABINET}
        finish="paintedTrim"
      />
      <Box
        size={[width + 0.034, 0.024, depth + 0.034]}
        position={[0, bottom - 0.012, depth / 2 + 0.017]}
        color={CABINET}
        finish="paintedTrim"
        castShadow={false}
      />
      <group position={[0, doorY, depth]}>
        <CabinetDoor width={width - 0.028} height={box - 0.028} hinge={1} immersive={immersive} />
      </group>
      {detail === 'high' ? (
        <group position={[0, bottom + drawerH / 2, depth]}>
          <DrawerFront width={width - 0.032} height={drawerH - 0.016} />
        </group>
      ) : null}

      {/* Peg rail screwed to the underside — the pegs are what the room is
          actually used through: the apron comes off here and goes back here. */}
      <Box
        size={[width + 0.012, 0.055, 0.028]}
        position={[0, pegY, 0.014]}
        color={PALETTE.oak}
        finish="polishedTimber"
        castShadow={false}
      />
      {Array.from({ length: detail === 'high' ? 2 : 1 }, (_, index) => (
        <Cylinder
          key={index}
          rotation={[Math.PI / 2, 0, 0]}
          position={[width * (index === 0 ? -0.26 : 0.28), pegY, 0.05]}
          radiusTop={0.011}
          radiusBottom={0.016}
          height={0.072}
          segments={6}
          color={PALETTE.oak}
          finish="polishedTimber"
          castShadow={false}
        />
      ))}

      {/* Apron over the left peg: bib folded down over the waist, skirt hanging
          below it, one tie left dangling. Its cloth is cut to the carcass, so
          a narrow cupboard does not end up wearing a wide apron that swallows
          the herbs on the next peg. */}
      <group
        position={[width * -0.26, pegY, 0.06]}
        rotation={[0, 0, seededRange(seed, 214, -0.05, 0.05)]}
      >
        <SoftBox
          size={[Math.min(0.29, width * 0.62), 0.36, 0.014]}
          radius={0.008}
          position={[0, -0.29, 0]}
          color={accent}
          finish="fabric"
          castShadow={false}
        />
        {detail === 'high' ? (
          <>
            <Box
              size={[Math.min(0.2, width * 0.44), 0.17, 0.012]}
              position={[0.006, -0.075, 0.006]}
              color={shade(accent, 0.12)}
              finish="fabric"
              castShadow={false}
            />
            <Box
              size={[0.018, 0.21, 0.008]}
              position={[Math.min(0.15, width * 0.32), -0.19, 0.004]}
              rotation={[0, 0, 0.22]}
              color={shade(accent, 0.12)}
              finish="fabric"
              castShadow={false}
            />
          </>
        ) : null}
      </group>

      {detail === 'high' ? (
        /* Herbs hung stems-up to dry: the bunch is widest at the leafy end. */
        <group position={[width * 0.28, pegY - 0.02, 0.055]}>
          <Cylinder
            position={[0, -0.13, 0]}
            radiusTop={0.021}
            radiusBottom={0.058}
            height={0.24}
            segments={8}
            color={PALETTE.foliageDeep}
            finish="fabric"
            castShadow={false}
          />
          <Cylinder
            position={[0, -0.014, 0]}
            radiusTop={0.014}
            radiusBottom={0.019}
            height={0.026}
            segments={6}
            color={PALETTE.linen}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Besom and pail
 * ------------------------------------------------------------------ */

/**
 * The broom stood in the last clear slice of wall, and the pail in front of it.
 *
 * Both lean and stand on the floor rather than hanging, so the bare band from
 * the skirting to waist height has something in it; the pail is set forward
 * rather than beside so the pair only ever needs the width of one of them.
 */
function BroomAndPail({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  /* Short in the handle and stood well back: the pan rail's lowest pan hangs at
     about 1.1m, and a besom that reaches past it would be threaded through it. */
  const lean = 0.15;
  return (
    <group>
      <group position={[0, 0, 0.16]} rotation={[lean, 0, seededRange(seed, 221, -0.06, 0.06)]}>
        <Cylinder
          position={[0, 0.62, 0]}
          radiusTop={0.014}
          radiusBottom={0.018}
          height={0.84}
          segments={7}
          color={PALETTE.oakPale}
          finish="polishedTimber"
        />
        <Cylinder
          position={[0, 0.14, 0]}
          radiusTop={0.052}
          radiusBottom={0.082}
          height={0.28}
          segments={9}
          color={shade(PALETTE.oakPale, -0.3)}
          finish="fabric"
        />
        {detail === 'high' ? (
          // Wire binding where the twigs are choked onto the handle.
          <Cylinder
            position={[0, 0.255, 0]}
            radiusTop={0.04}
            radiusBottom={0.044}
            height={0.022}
            segments={8}
            color={PALETTE.steel}
            finish="iron"
            castShadow={false}
          />
        ) : null}
      </group>

      {detail === 'high' ? (
        <group position={[0.07, 0, 0.42]} rotation={[0, seededRange(seed, 227, -0.4, 0.4), 0]}>
          <Cylinder
            position={[0, 0.12, 0]}
            radiusTop={0.128}
            radiusBottom={0.101}
            height={0.24}
            segments={12}
            color={PALETTE.steel}
            finish="iron"
          />
          <Cylinder
            position={[0, 0.234, 0]}
            radiusTop={0.132}
            radiusBottom={0.128}
            height={0.016}
            segments={12}
            color={shade(PALETTE.steel, 0.12)}
            finish="iron"
            castShadow={false}
          />
          {immersive ? (
            // Bail hooked over one lug and fallen against the side.
            <Cylinder
              rotation={[0, 0, 0.9]}
              position={[0.09, 0.19, 0]}
              radiusTop={0.006}
              height={0.2}
              segments={5}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          ) : null}
        </group>
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Overhead
 * ------------------------------------------------------------------ */

/**
 * Batterie de cuisine on a suspended iron rack, with the room's only lamp
 * hanging inside it.
 *
 * The kitchen was a ring of joinery around an empty middle: 421 meshes, every
 * one of them within touching distance of a wall, nothing at all between the
 * doorway and the far side of the room. That is why it read flat however much
 * detail went into the cabinets — perceived depth comes from something crossing
 * the space, and there was nothing to cross it.
 *
 * A rack does the job better than a pendant would. It is wide, so it occludes
 * different parts of the far wall as the camera moves; it is at head height,
 * where the height census found seventy-three meshes out of four hundred; and
 * every pan on it hangs at a slightly different drop, so the silhouette is
 * ragged rather than a bar. It also finally puts a light source in the one room
 * in the house with a range, a chimney hood and no emissive surface anywhere.
 */
function PotRack({
  mount,
  seed,
  detail,
  immersive,
}: {
  mount: { ceiling: number; drop: number; y: number };
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const length = 0.94;
  const width = 0.34;
  const hooks = detail === 'high' ? 5 : 3;
  const railY = mount.y;

  return (
    <group>
      {/* Two drop rods rather than four: a rack this narrow hangs off its long
          axis, and four rods read as a cage. */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (length / 2 - 0.08), 0, 0]}>
          <Cylinder
            position={[0, mount.ceiling - 0.02, 0]}
            radiusTop={0.05}
            radiusBottom={0.04}
            height={0.04}
            segments={10}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
          <Cylinder
            position={[0, railY + mount.drop / 2, 0]}
            radiusTop={0.009}
            height={mount.drop}
            segments={6}
            color={PALETTE.iron}
            finish="iron"
            castShadow={false}
          />
        </group>
      ))}

      {/* The frame: two long bars, two ends, and cross members you see through
          from below — which is the angle a walker actually gets. */}
      {[-1, 1].map((side) => (
        <Cylinder
          key={`long${side}`}
          rotation={[0, 0, Math.PI / 2]}
          position={[0, railY, side * (width / 2)]}
          radiusTop={0.014}
          height={length}
          segments={8}
          color={PALETTE.iron}
          finish="iron"
        />
      ))}
      {[-1, 1].map((side) => (
        <Cylinder
          key={`end${side}`}
          rotation={[Math.PI / 2, 0, 0]}
          position={[side * (length / 2), railY, 0]}
          radiusTop={0.014}
          height={width}
          segments={8}
          color={PALETTE.iron}
          finish="iron"
          castShadow={false}
        />
      ))}

      {Array.from({ length: hooks }, (_, index) => {
        const x = -length / 2 + (length * (index + 0.5)) / hooks;
        const rodDrop = seededRange(seed, index + 210, 0.11, 0.2);
        const radius = seededRange(seed, index + 220, 0.07, 0.115);
        return (
          <group
            key={index}
            position={[x, railY - rodDrop, seededRange(seed, index + 230, -0.07, 0.07)]}
          >
            <Cylinder
              position={[0, rodDrop / 2, 0]}
              radiusTop={0.007}
              height={rodDrop}
              segments={6}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
            <Pan
              radius={radius}
              depth={seededRange(seed, index + 240, 0.09, 0.14)}
              copper={seededRange(seed, index + 250, 0, 1) > 0.5}
              seed={seed}
              salt={index + 260}
              immersive={immersive}
            />
          </group>
        );
      })}

      {/* Enamel shade slung under the middle of the rack. The glowing rim is
          what tells the eye this is a lamp and not another pan. */}
      <Cylinder
        position={[0, railY - 0.12, 0]}
        radiusTop={0.055}
        radiusBottom={0.17}
        height={0.14}
        segments={14}
        color={PALETTE.trim}
        finish="ceramic"
      />
      <Cylinder
        position={[0, railY - 0.188, 0]}
        radiusTop={0.172}
        radiusBottom={0.167}
        height={0.014}
        segments={14}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Sphere
        position={[0, railY - 0.215, 0]}
        radius={0.05}
        segments={10}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={2.2}
        finish="ceramic"
        castShadow={false}
      />
    </group>
  );
}

/* ------------------------------------------------------------------ */

const surfaces: RoomSurfaces = {
  floor: 'tile',
  wall: PALETTE.plasterCool,
  ceiling: PALETTE.trim,
  grain: 'x',
};

const Kit: RoomKit = ({ room, locus, detail, immersive }) => {
  const seed = room.locusId;
  const accent = locus.color;
  const ordered = orderedWalls(room);
  const main = ordered[0];
  if (!main) return null;
  const stoveWall = ordered.find((wall) => wall.side === OPPOSITE[main.side]) ?? ordered[1];
  if (!stoveWall) return null;
  // No `panWall` in a room with a cut-away side — see `orderedWalls`.
  const [dresserWall, panWall = null] = ordered.filter(
    (wall) => wall !== main && wall !== stoveWall,
  );
  if (!dresserWall) return null;

  // Fitted joinery runs the whole clear length of its wall. The old fixed
  // ideals (2.5m of counter, 1.3m of shelf) stopped short of a 3.7m wall and
  // left a metre of bare plaster at the end of the run.
  const run = fitOn(main, 0.85, -1, main.half * 2);
  const shelves = runsOn(main, 1.9, main.half * 2);
  // A range is a fixed appliance, so the stove wall keeps its 0.86m of cast
  // iron and gives the rest of the wall to the larder press.
  /* The press has a 50mm cornice overhang, so it has to be sized to the clear
     wall MINUS that overhang or the moulding pushes out through the return. */
  const larderRoom = Math.max(0.34, stoveWall.half - blockedHalf(stoveWall, 0.95) - 0.1);
  const [range, larder] = splitOn(
    stoveWall,
    0.95,
    0.86,
    Math.min(1.3, stoveWall.half * 0.68, larderRoom),
  );
  const rangeX = clampX(stoveWall, range.x, range.width / 2 + 0.11);
  const larderX = larder.x;
  const jars = fitOn(dresserWall, 1.5, 1, Math.min(1.9, dresserWall.half * 1.02));
  const pans = panWall ? fitOn(panWall, 1.6, -1, Math.min(1.7, panWall.half * 0.92)) : null;

  /* Where the prep table stands. Named because the side walls have to know
     which of them it has backed itself up against. It takes the end of the
     counter away from the cameras: at the near end it stood between the
     doorway view and the anchor. */
  const prepX = farEnd(room, main) * (main.half - 0.62);
  const prepZ = -main.back + CARCASS_DEPTH + 0.86;

  /**
   * What is left of a side wall at a given height, once its opening, the
   * joinery filling both of its corners, the prep table and anything already
   * hung on it are taken out.
   *
   * The walk view stands the learner against these two walls, and they were
   * plaster from the skirting to head height. What survives is usually half a
   * metre — the width of one hung cupboard, which is why the pieces below are
   * that size and no bigger.
   */
  const sideBand = (wall: Wall, height: number, taken: Span[]): Span => {
    const blockers: Span[] = [...taken];
    const blocked = blockedHalf(wall, height);
    if (blocked > 0.02) blockers.push({ from: -blocked, to: blocked });
    // Which end of this wall the counter comes round, and which the range.
    const counterEnd = acrossWalls(main, wall, 0, -main.back).x >= 0 ? 1 : -1;
    blockers.push(
      between(counterEnd * wall.half, counterEnd * (main.back - COUNTER_RETURN)),
      between(-counterEnd * wall.half, -counterEnd * (main.back - RANGE_RETURN)),
    );
    const table = acrossWalls(main, wall, prepX, prepZ);
    if (table.z + wall.back < 0.9) {
      blockers.push({ from: table.x - 0.62, to: table.x + 0.62 });
    }
    return widestGap({ from: -wall.half, to: wall.half }, blockers);
  };

  const spanOf = (fitted: { x: number; width: number }): Span =>
    between(fitted.x - fitted.width / 2, fitted.x + fitted.width / 2);

  /* The cupboard hangs at head height, so it has to dodge the shelf or the rail
     already on its wall. The besom stands under them and does not. */
  const jarBand = sideBand(dresserWall, 1.7, [spanOf(jars)]);
  const panBand = panWall && pans ? sideBand(panWall, 1.7, [spanOf(pans)]) : null;
  const hangOnJarWall = panBand === null || jarBand.to - jarBand.from >= panBand.to - panBand.from;
  const hangWall = hangOnJarWall || panWall === null ? dresserWall : panWall;
  const hangBand = hangOnJarWall || panBand === null ? jarBand : panBand;
  const cupboard = Math.min(0.46, hangBand.to - hangBand.from - 0.05);
  const cupboardX = (hangBand.from + hangBand.to) / 2;

  const otherWall = hangOnJarWall ? panWall : dresserWall;
  const otherBand = otherWall ? sideBand(otherWall, 1.15, []) : null;
  const sameBand = sideBand(
    hangWall,
    1.15,
    cupboard >= 0.3 ? [{ from: cupboardX - 0.34, to: cupboardX + 0.34 }] : [],
  );
  /* The besom prefers the wall the cupboard did not take, so that both side
     walls get something; failing that it goes to the far end of the cupboard's
     own wall. */
  const broomOnOther = otherBand !== null && otherBand.to - otherBand.from >= 0.34;
  const broomWall = broomOnOther && otherWall ? otherWall : hangWall;
  const broomBand = broomOnOther && otherBand ? otherBand : sameBand;

  /* A wide standoff, because this wall carries 0.6 m of carcass, a 0.56 m
     larder press and a chimney hood: the rack has to hang clear of all three. */
  const rack = overhead(room, seed, 7, { standoff: 0.78, headroom: 2.06, maxDrop: 0.5 });

  return (
    <group>
      <group rotation={[0, main.yaw, 0]}>
        <group position={[run.x, 0, -main.back + CARCASS_DEPTH / 2 + 0.01]}>
          <BaseRun
            width={run.width}
            seed={seed}
            accent={accent}
            detail={detail}
            immersive={immersive}
          />
        </group>
        {shelves.map((shelf) => (
          <group key={shelf.x} position={[shelf.x, 0, -main.back + 0.16]}>
            <OpenShelves
              width={shelf.width}
              seed={`${seed}-${shelf.x.toFixed(2)}`}
              detail={detail}
              immersive={immersive}
            />
          </group>
        ))}
        {/* The prep table stands off the counter by a working gangway, derived
            from where the base run actually ends. */}
        <group position={[prepX, 0, prepZ]} rotation={[0, seededRange(seed, 3, -0.08, 0.08), 0]}>
          <PrepTable seed={seed} detail={detail} immersive={immersive} />
        </group>
      </group>

      <group rotation={[0, stoveWall.yaw, 0]}>
        <group position={[rangeX, 0, -stoveWall.back + 0.35]}>
          <Range
            width={range.width}
            ceiling={room.size.height}
            detail={detail}
            immersive={immersive}
          />
        </group>
        <group position={[larderX, 0, -stoveWall.back + 0.3]}>
          <LarderPress
            width={larder.width}
            ceiling={room.size.height}
            seed={seed}
            detail={detail}
            immersive={immersive}
          />
        </group>
      </group>

      <group rotation={[0, dresserWall.yaw, 0]}>
        <group position={[jars.x, 0, -dresserWall.back + 0.13]}>
          <JarShelf
            width={jars.width}
            seed={seed}
            accent={accent}
            detail={detail}
            immersive={immersive}
          />
        </group>
      </group>

      {panWall && pans ? (
        <group rotation={[0, panWall.yaw, 0]}>
          <group position={[pans.x, 0, -panWall.back + 0.1]}>
            <PanRail width={pans.width} seed={seed} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}

      {cupboard >= 0.3 ? (
        <group rotation={[0, hangWall.yaw, 0]}>
          <group position={[cupboardX, 0, -hangWall.back]}>
            <HangingCupboard
              width={cupboard}
              seed={seed}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      ) : null}

      <group position={[rack.x, 0, rack.z]} rotation={[0, seededRange(seed, 9, -0.14, 0.14), 0]}>
        <PotRack mount={rack} seed={seed} detail={detail} immersive={immersive} />
      </group>

      {broomBand.to - broomBand.from >= 0.34 ? (
        <group rotation={[0, broomWall.yaw, 0]}>
          <group position={[(broomBand.from + broomBand.to) / 2, 0, -broomWall.back]}>
            <BroomAndPail seed={seed} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}
    </group>
  );
};

/**
 * The rack's lamp, as data.
 *
 * The fixture glows on its own, but a glow is not a light: nothing in this room
 * casts. A real `<pointLight>` here would change the scene's live light count as
 * the camera crosses a doorway, and `numPointLights` is part of three's program
 * cache key — so the emitter is declared rather than mounted, and the scene's
 * fixed light pool aims one of its lights at it.
 */
const lights = (room: RoomPlacement): KitLight[] => {
  const rack = overhead(room, room.locusId, 7, { standoff: 0.78, headroom: 2.06, maxDrop: 0.5 });
  return [
    {
      position: [rack.x, rack.y - 0.215, rack.z],
      color: PALETTE.lampWarm,
      intensity: 1.4,
      distance: 4,
    },
  ];
};

const kit: RoomKitModule = { surfaces, Kit, lights };

export default kit;
