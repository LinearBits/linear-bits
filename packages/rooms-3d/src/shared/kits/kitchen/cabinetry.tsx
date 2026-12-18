import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';

/* ------------------------------------------------------------------ *
 * Joinery dimensions — real millimetres, so proportions carry the realism.
 * ------------------------------------------------------------------ */

const WORKTOP = 0.9;

// finished worktop height
export const CARCASS_DEPTH = 0.6;

export const PLINTH = 0.13;

// recessed kickboard
const TOP_THICK = 0.042;

// worktop slab
const CARCASS_TOP = WORKTOP - TOP_THICK;

const FACE = 0.021;

// thickness of a door or drawer front

export const CABINET = PALETTE.plasterCool;

export const CARCASS_TONE = shade(CABINET, -0.26);

// darker box behind, so the shadow gap reads

/* What the joinery on the two END walls throws into the room — which is what
   eats the ends of the two side walls. The counter wall gives up its worktop's
   front edge, the range wall the depth of the range and its handle rail. */
export const COUNTER_RETURN = CARCASS_DEPTH + 0.06;

export const RANGE_RETURN = 0.74;

/** Half-diagonal of a square post of side `s` — lets a 4-sided cylinder taper. */
export const POST = 0.7071;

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

export function CabinetDoor({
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

export function DrawerFront({ width, height }: { width: number; height: number }) {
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

export function BaseRun({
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
