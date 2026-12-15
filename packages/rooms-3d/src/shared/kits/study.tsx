/**
 * Study kit — the room where the work gets written down.
 *
 * A pedestal desk under the best wall: graduated drawers whose fronts stand
 * proud of the carcass, brass bail pulls on their rosettes, and a leather
 * skiver let into the top inside a gilt tooled border. A captain's chair is
 * tucked into the kneehole; pigeonholes and a filing cabinet hold the paper
 * opposite; a ribboned noticeboard carries the notes; and the wastepaper
 * basket proves somebody has been thinking here.
 *
 * The other two walls answer to the walk: a plan press at waist height with a
 * drawer left open and the tea going cold on top of it, a regulator clock hung
 * with its dial on the eye line, and the coat and hat on the pegs by the door.
 */

import type { ReactElement } from 'react';
import { PALETTE, seededPick, seededRange, shade } from '../materials';
import { Box, Cylinder, Rug, SoftBox, Sphere } from '../primitives';
import type { RoomDetail, RoomKit, RoomKitModule, RoomSurfaces } from '../types';
import { overhead } from '../floorPlan';
import {
  OPPOSITE,
  blockedHalf,
  clampX,
  fitOn,
  orderedWalls,
  splitOn,
  type Wall,
} from '../wallPlan';

/* ------------------------------------------------------------------ *
 * Wall solver — see wallPlan.ts for the frame convention and primitives.
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * Paper and bindings — the two things a study is actually full of
 * ------------------------------------------------------------------ */

const BINDING: readonly string[] = [
  PALETTE.leather,
  shade(PALETTE.brick, -0.12),
  shade(PALETTE.wool, -0.2),
  PALETTE.walnutDark,
  shade(PALETTE.stone, -0.12),
  shade(PALETTE.ebony, 0.16),
];

const PAPER = [PALETTE.linen, shade(PALETTE.linen, -0.09), shade(PALETTE.trim, -0.05)] as const;

/**
 * A bound ledger stood on end: cloth boards, a spine proud between its hinge
 * grooves, and the cream head of the text block set in from the board edges.
 */
function Ledger({
  width,
  height,
  depth,
  tone,
  page,
  immersive,
}: {
  width: number;
  height: number;
  depth: number;
  tone: string;
  page: string;
  immersive: boolean;
}): ReactElement {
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
        size={[Math.max(0.006, width - 0.007), 0.015, depth - 0.014]}
        position={[0, height - 0.007, -0.005]}
        color={page}
        finish="fabric"
        castShadow={false}
      />
      {immersive ? (
        <Box
          size={[Math.max(0.006, width - 0.006), height - 0.006, 0.012]}
          position={[0, height / 2, depth / 2 + 0.004]}
          color={shade(tone, 0.11)}
          finish="fabric"
          castShadow={false}
        />
      ) : null}
    </group>
  );
}

/** A book laid flat: cream page block sandwiched between two overhanging boards. */
function FlatVolume({
  span,
  depth,
  thickness,
  tone,
  page,
}: {
  span: number;
  depth: number;
  thickness: number;
  tone: string;
  page: string;
}): ReactElement {
  const block = thickness - 0.006;
  return (
    <group>
      <Box
        size={[span - 0.012, block, depth - 0.012]}
        position={[0, block / 2, 0]}
        color={page}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[span, 0.006, depth]}
        position={[0, thickness - 0.003, 0]}
        color={tone}
        finish="fabric"
        castShadow={false}
      />
      <Box
        size={[0.01, thickness, depth]}
        position={[-span / 2 + 0.005, thickness / 2, 0]}
        color={shade(tone, 0.08)}
        finish="fabric"
        castShadow={false}
      />
    </group>
  );
}

/**
 * A short pile of loose sheets. The point is the EDGES: four or five separate
 * leaves, each a millimetre thick and each turned a degree or two off its
 * neighbour, so the stack has a ragged shadowed edge instead of a flat face.
 */
function Sheets({
  seed,
  width,
  depth,
  count,
  immersive,
}: {
  seed: string;
  width: number;
  depth: number;
  count: number;
  immersive: boolean;
}): ReactElement {
  return (
    <group>
      {Array.from({ length: count }, (_, index) => (
        <group
          key={index}
          position={[
            seededRange(seed, index * 4, -0.006, 0.006),
            0.0013 * index,
            seededRange(seed, index * 4 + 1, -0.007, 0.007),
          ]}
          rotation={[0, seededRange(seed, index * 4 + 2, -0.05, 0.05), 0]}
        >
          <Box
            size={[width, 0.0013, depth]}
            position={[0, 0.00065, 0]}
            color={shade(
              seededPick(seed, index * 4 + 3, PAPER),
              seededRange(seed, index + 90, -0.05, 0.03),
            )}
            finish="paintedTrim"
            castShadow={false}
          />
        </group>
      ))}
      {immersive
        ? [0, 1, 2].map((line) => (
            <Box
              key={`rule${line}`}
              size={[width * 0.62, 0.0006, 0.0022]}
              position={[
                -width * 0.08,
                0.0014 * count + 0.0004,
                -depth * 0.22 + line * depth * 0.16,
              ]}
              color={shade(PALETTE.wool, -0.28)}
              finish="paintedTrim"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Desk and chair
 * ------------------------------------------------------------------ */

const DESK_TOP = 0.755;
const DESK_DEPTH = 0.72;
const PEDESTAL_DEPTH = DESK_DEPTH - 0.06;

/**
 * One drawer: a front board standing proud of the carcass, a sunk panel inside
 * its cockbead, and a brass bail swinging from two rosettes.
 */
function DrawerFront({
  width,
  height,
  immersive,
}: {
  width: number;
  height: number;
  immersive: boolean;
}) {
  const reach = width * 0.19;
  return (
    <group>
      <SoftBox
        size={[width, height, 0.026]}
        radius={0.005}
        position={[0, 0, 0.013]}
        color={shade(PALETTE.walnut, 0.1)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[width - 0.07, height - 0.05, 0.01]}
        position={[0, 0, 0.028]}
        color={shade(PALETTE.walnut, -0.08)}
        finish="polishedTimber"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <Cylinder
          key={side}
          rotation={[Math.PI / 2, 0, 0]}
          position={[side * reach, height * 0.06, 0.032]}
          radiusTop={0.013}
          radiusBottom={0.011}
          height={0.012}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
      ))}
      <Box
        size={[reach * 2, 0.009, 0.009]}
        position={[0, height * 0.06 - 0.036, 0.038]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {immersive ? (
        <>
          {[-1, 1].map((side) => (
            <Box
              key={`arm${side}`}
              size={[0.008, 0.038, 0.008]}
              position={[side * reach, height * 0.06 - 0.019, 0.038]}
              rotation={[0, 0, side * 0.1]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
          ))}
          <Box
            size={[0.024, 0.034, 0.006]}
            position={[0, height * 0.24, 0.029]}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Box
            size={[0.007, 0.012, 0.004]}
            position={[0, height * 0.24, 0.033]}
            color={PALETTE.ebony}
            finish="iron"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

function PedestalDesk({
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
  const pedestal = Math.min(0.46, width * 0.31);
  const plinth = 0.085;
  const carcass = DESK_TOP - 0.056 - plinth;
  /* Graduated drawers: deep at the bottom, shallow under the top. */
  const drawers = [0.235, 0.195, 0.135];
  const front = PEDESTAL_DEPTH / 2;
  return (
    <group>
      {[-1, 1].map((side) => {
        let cursor = plinth + 0.016;
        return (
          <group key={side} position={[side * (width / 2 - pedestal / 2 - 0.02), 0, 0]}>
            {/* Bracket plinth, set back so the carcass overhangs it. */}
            <Box
              size={[pedestal - 0.03, plinth, PEDESTAL_DEPTH - 0.03]}
              position={[0, plinth / 2, 0]}
              color={PALETTE.walnutDark}
              finish="timber"
            />
            <Box
              size={[pedestal, 0.02, PEDESTAL_DEPTH]}
              position={[0, plinth + 0.01, 0]}
              color={shade(PALETTE.walnut, -0.16)}
              finish="timber"
              castShadow={false}
            />
            <Box
              size={[pedestal, carcass, PEDESTAL_DEPTH]}
              position={[0, plinth + carcass / 2, 0]}
              color={PALETTE.walnut}
              finish="timber"
            />
            {drawers.map((tall, index) => {
              const y = cursor + tall / 2;
              cursor += tall + 0.014;
              return (
                <group key={index} position={[0, y, front]}>
                  <DrawerFront width={pedestal - 0.04} height={tall} immersive={immersive} />
                </group>
              );
            })}
          </group>
        );
      })}
      {/* Modesty panel across the kneehole. */}
      <Box
        size={[width - pedestal * 2, 0.42, 0.026]}
        position={[0, 0.44, -PEDESTAL_DEPTH / 2 + 0.05]}
        color={shade(PALETTE.walnut, -0.12)}
        finish="timber"
        castShadow={false}
      />
      {/* Top: core slab, a heavier moulded lip below it, then the writing surface. */}
      <Box
        size={[width + 0.09, 0.036, DESK_DEPTH + 0.06]}
        position={[0, DESK_TOP - 0.018, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Box
        size={[width + 0.115, 0.02, DESK_DEPTH + 0.085]}
        position={[0, DESK_TOP - 0.046, 0]}
        color={shade(PALETTE.walnut, -0.22)}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Leather skiver, let in flush with a border of timber all round. */}
      <Box
        size={[width - 0.17, 0.005, DESK_DEPTH - 0.2]}
        position={[0, DESK_TOP + 0.0025, 0]}
        color={PALETTE.leather}
        finish="fabric"
        castShadow={false}
      />
      {immersive ? (
        <>
          {/* Gilt tooling: four fillets run just inside the leather's edge. */}
          {(
            [
              [0, (DESK_DEPTH - 0.2) / 2 - 0.022, width - 0.214, 0.004],
              [0, -((DESK_DEPTH - 0.2) / 2 - 0.022), width - 0.214, 0.004],
            ] as [number, number, number, number][]
          ).map(([x, z, long, thin], index) => (
            <Box
              key={`tool${index}`}
              size={[long, 0.0015, thin]}
              position={[x, DESK_TOP + 0.0055, z]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ))}
          {[-1, 1].map((side) => (
            <Box
              key={`toolSide${side}`}
              size={[0.004, 0.0015, DESK_DEPTH - 0.244]}
              position={[side * ((width - 0.17) / 2 - 0.022), DESK_TOP + 0.0055, 0]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ))}
        </>
      ) : null}

      {/* What is actually on the desk. */}
      <SoftBox
        size={[0.42, 0.014, 0.3]}
        radius={0.006}
        position={[-width * 0.13, DESK_TOP + 0.012, 0.02]}
        color={accent}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          {/* Blotting paper on the pad, then the day's loose sheets. */}
          <Box
            size={[0.38, 0.004, 0.26]}
            position={[-width * 0.13, DESK_TOP + 0.021, 0.02]}
            color={shade(PALETTE.linen, -0.06)}
            finish="paintedTrim"
            castShadow={false}
          />
          <group
            position={[-width * 0.13 + 0.02, DESK_TOP + 0.023, 0.0]}
            rotation={[0, seededRange(seed, 31, -0.14, 0.14), 0]}
          >
            <Sheets
              seed={`${seed}-pad`}
              width={0.21}
              depth={0.29}
              count={immersive ? 5 : 3}
              immersive={immersive}
            />
          </group>
          <group
            position={[-width * 0.13 - 0.19, DESK_TOP + 0.0055, 0.14]}
            rotation={[0, seededRange(seed, 32, -0.5, 0.5), 0]}
          >
            <Sheets seed={`${seed}-loose`} width={0.2} depth={0.28} count={2} immersive={false} />
          </group>
          <group position={[width * 0.26, DESK_TOP + 0.0055, -0.08]}>
            <Standish seed={seed} immersive={immersive} />
          </group>
          {/* A pair of ledgers pushed to the corner. */}
          <group
            position={[width * 0.31, DESK_TOP + 0.0055, 0.18]}
            rotation={[0, seededRange(seed, 33, -0.22, 0.22), 0]}
          >
            <FlatVolume
              span={0.19}
              depth={0.25}
              thickness={0.042}
              tone={PALETTE.leather}
              page={PAPER[1]}
            />
            <group position={[0.008, 0.042, 0.006]} rotation={[0, 0.11, 0]}>
              <FlatVolume
                span={0.17}
                depth={0.23}
                thickness={0.034}
                tone={shade(PALETTE.wool, -0.18)}
                page={PAPER[0]}
              />
            </group>
          </group>
        </>
      ) : null}
    </group>
  );
}

/**
 * Standish: a timber tray with a gallery, a glass inkwell with a brass lid,
 * a pounce pot, and the quill resting in its trough.
 */
function Standish({ seed, immersive }: { seed: string; immersive: boolean }) {
  return (
    <group>
      <SoftBox
        size={[0.25, 0.016, 0.15]}
        radius={0.005}
        position={[0, 0.008, 0]}
        color={PALETTE.walnutDark}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[0.25, 0.012, 0.008]}
        position={[0, 0.021, -0.071]}
        color={shade(PALETTE.walnut, 0.06)}
        finish="polishedTimber"
        castShadow={false}
      />
      <Box
        size={[0.25, 0.012, 0.008]}
        position={[0, 0.021, 0.071]}
        color={shade(PALETTE.walnut, 0.06)}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Cut-glass inkwell, ink standing inside it. */}
      <Cylinder
        position={[-0.06, 0.046, 0]}
        radiusTop={0.032}
        radiusBottom={0.036}
        height={0.06}
        segments={10}
        color={PALETTE.glassCool}
        finish="glass"
        opacity={0.5}
        depthWrite={false}
        transparent
        castShadow={false}
      />
      <Cylinder
        position={[-0.06, 0.036, 0]}
        radiusTop={0.027}
        radiusBottom={0.029}
        height={0.038}
        segments={10}
        color={PALETTE.ebony}
        finish="glass"
        castShadow={false}
      />
      <Cylinder
        position={[-0.06, 0.08, 0]}
        radiusTop={0.03}
        radiusBottom={0.036}
        height={0.01}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <Sphere
        position={[-0.06, 0.091, 0]}
        radius={0.012}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Pounce pot, for blotting the wet ink. */}
      <Cylinder
        position={[0.062, 0.038, -0.02]}
        radiusTop={0.024}
        radiusBottom={0.028}
        height={0.044}
        segments={10}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0.062, 0.064, -0.02]}
        radiusTop={0.02}
        radiusBottom={0.025}
        height={0.012}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Quill: shaft, cut nib, and the vane left on the upper half. */}
      <group
        position={[0.03, 0.03, 0.045]}
        rotation={[0.28, seededRange(seed, 41, -0.3, 0.3), 0.52]}
      >
        <Cylinder
          position={[0, 0.12, 0]}
          radiusTop={0.0035}
          radiusBottom={0.0055}
          height={0.26}
          segments={6}
          color={PALETTE.linen}
          finish="fabric"
          castShadow={false}
        />
        <Cylinder
          position={[0, -0.012, 0]}
          radiusTop={0.0055}
          radiusBottom={0.001}
          height={0.026}
          segments={6}
          color={PALETTE.ebony}
          finish="iron"
          castShadow={false}
        />
        {immersive ? (
          <Box
            size={[0.03, 0.11, 0.003]}
            position={[0.014, 0.19, 0]}
            rotation={[0, 0, -0.16]}
            color={shade(PALETTE.linen, -0.06)}
            finish="fabric"
            castShadow={false}
          />
        ) : null}
      </group>
    </group>
  );
}

/**
 * Captain's chair: a saddle seat on a turned pillar and a four-star castored
 * base, with a horseshoe of spindles carrying a curved crest rail.
 */
function CaptainsChair({ immersive }: { immersive: boolean }) {
  const seat = 0.46;
  const spokes = 4;
  const crestR = 0.205;
  const crestY = seat + 0.35;
  const crestSpan = 1.15;
  const segments = immersive ? 5 : 3;
  const spindles = immersive ? 7 : 5;
  return (
    <group>
      {Array.from({ length: spokes }, (_, index) => {
        const angle = (index / spokes) * Math.PI * 2 + 0.4;
        return (
          <group key={index} rotation={[0, angle, 0]}>
            <Box
              size={[0.055, 0.05, 0.28]}
              position={[0, 0.075, 0.15]}
              color={PALETTE.walnutDark}
              finish="timber"
            />
            <Cylinder
              rotation={[Math.PI / 2, 0, 0]}
              position={[0, 0.035, 0.26]}
              radiusTop={0.034}
              height={0.024}
              segments={10}
              color={PALETTE.iron}
              finish="iron"
              castShadow={false}
            />
          </group>
        );
      })}
      <Cylinder
        position={[0, 0.26, 0]}
        radiusTop={0.045}
        radiusBottom={0.062}
        height={0.33}
        segments={12}
        color={PALETTE.iron}
        finish="iron"
      />
      <Cylinder
        position={[0, 0.425, 0]}
        radiusTop={0.072}
        radiusBottom={0.06}
        height={0.045}
        segments={12}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {/* Saddle seat: a dished timber blank under a welted leather squab. */}
      <SoftBox
        size={[0.46, 0.05, 0.44]}
        radius={0.02}
        position={[0, seat - 0.06, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <SoftBox
        size={[0.44, 0.07, 0.42]}
        radius={0.03}
        position={[0, seat - 0.015, 0.01]}
        color={PALETTE.leather}
        finish="fabric"
      />
      <SoftBox
        size={[0.455, 0.018, 0.435]}
        radius={0.009}
        position={[0, seat - 0.02, 0.01]}
        color={shade(PALETTE.leather, -0.3)}
        finish="fabric"
        castShadow={false}
      />
      {/* Crest rail, bent round the back in short tangent segments. */}
      {Array.from({ length: segments }, (_, index) => {
        const angle = Math.PI - crestSpan + (2 * crestSpan * (index + 0.5)) / segments;
        const chord = (2 * crestSpan * crestR) / segments + 0.014;
        return (
          <group
            key={`crest${index}`}
            position={[Math.sin(angle) * crestR, crestY, Math.cos(angle) * crestR]}
            rotation={[0, angle, 0]}
          >
            <SoftBox
              size={[chord, 0.065, 0.05]}
              radius={0.016}
              color={PALETTE.walnut}
              finish="polishedTimber"
            />
          </group>
        );
      })}
      {/* Spindles, each a turned shaft with a swell at mid height. */}
      {Array.from({ length: spindles }, (_, index) => {
        const angle = Math.PI - crestSpan * 0.94 + (2 * crestSpan * 0.94 * index) / (spindles - 1);
        const x = Math.sin(angle) * crestR;
        const z = Math.cos(angle) * crestR;
        const rise = crestY - (seat + 0.01);
        return (
          <group key={`spindle${index}`} position={[x, seat + 0.01, z]}>
            <Cylinder
              position={[0, rise / 2, 0]}
              radiusTop={0.013}
              radiusBottom={0.016}
              height={rise}
              segments={7}
              color={PALETTE.walnut}
              finish="polishedTimber"
              castShadow={false}
            />
            {immersive ? (
              <Cylinder
                position={[0, rise * 0.36, 0]}
                radiusTop={0.021}
                radiusBottom={0.018}
                height={0.035}
                segments={7}
                color={shade(PALETTE.walnut, 0.08)}
                finish="polishedTimber"
                castShadow={false}
              />
            ) : null}
          </group>
        );
      })}
      {/* Arms sweeping forward off the crest, on turned supports. */}
      {[-1, 1].map((side) => (
        <group key={`arm${side}`}>
          <SoftBox
            size={[0.05, 0.045, 0.3]}
            radius={0.016}
            position={[side * 0.235, crestY - 0.1, 0.06]}
            rotation={[0, side * 0.2, 0]}
            color={PALETTE.walnut}
            finish="polishedTimber"
            castShadow={false}
          />
          <Cylinder
            position={[side * 0.215, seat + 0.11, 0.17]}
            radiusTop={0.016}
            radiusBottom={0.022}
            height={0.23}
            segments={7}
            color={PALETTE.walnut}
            finish="polishedTimber"
            castShadow={false}
          />
        </group>
      ))}
    </group>
  );
}

/** Banker's lamp: cast base, brass stem, green glass shade with a brass rim. */
function DeskLamp({ immersive }: { immersive: boolean }) {
  return (
    <group>
      <SoftBox
        size={[0.2, 0.024, 0.14]}
        radius={0.008}
        position={[0, 0.012, 0]}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Box
        size={[0.17, 0.008, 0.115]}
        position={[0, 0.028, 0]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.16, 0]}
        radiusTop={0.014}
        radiusBottom={0.019}
        height={0.27}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
      />
      <SoftBox
        size={[0.3, 0.1, 0.15]}
        radius={0.045}
        position={[0, 0.325, 0]}
        color={shade(PALETTE.wool, -0.1)}
        finish="ceramic"
      />
      <SoftBox
        size={[0.305, 0.016, 0.155]}
        radius={0.008}
        position={[0, 0.278, 0]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <Box
        size={[0.26, 0.01, 0.115]}
        position={[0, 0.276, 0]}
        color={PALETTE.lampCore}
        emissive={PALETTE.lampWarm}
        emissiveIntensity={1.8}
        finish="ceramic"
        castShadow={false}
      />
      {immersive ? (
        <>
          <Cylinder
            position={[0.1, 0.31, 0.055]}
            radiusTop={0.0022}
            height={0.07}
            segments={5}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Sphere
            position={[0.1, 0.272, 0.055]}
            radius={0.008}
            segments={6}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        </>
      ) : null}
      <pointLight
        position={[0, 0.25, 0.02]}
        color={PALETTE.lampWarm}
        intensity={0.95}
        distance={2.6}
        decay={2}
      />
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Storage and paperwork
 * ------------------------------------------------------------------ */

function Pigeonholes({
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
  const height = 1.16;
  const base = 0.72;
  const depth = 0.28;
  /* One pigeonhole roughly every 0.3m: the cell size stays constant and the
     COUNT follows the carcass, so a wider unit is more holes, not fatter ones. */
  const columns = Math.max(3, Math.min(9, Math.round(width / 0.3)));
  const rows = 3;
  const cell = (width - 0.06) / columns;
  const rowHeight = (height - 0.06) / rows;
  return (
    <group>
      {/* Stand: a moulded top over turned legs. */}
      <Box
        size={[width, 0.05, depth]}
        position={[0, base, 0]}
        color={PALETTE.oak}
        finish="timber"
      />
      <Box
        size={[width + 0.02, 0.018, depth + 0.03]}
        position={[0, base - 0.033, 0.012]}
        color={shade(PALETTE.oak, -0.22)}
        finish="timber"
        castShadow={false}
      />
      {/* A stand this wide needs a middle pair of legs, or the top visibly sags. */}
      {(width > 1.5 ? ([-1, 0, 1] as const) : ([-1, 1] as const)).map((side) =>
        ([-1, 1] as const).map((row) => (
          <Cylinder
            key={`leg${side}${row}`}
            position={[side * (width / 2 - 0.09), (base - 0.028) / 2, row * (depth / 2 - 0.06)]}
            radiusTop={0.031}
            radiusBottom={0.022}
            height={base - 0.028}
            segments={8}
            color={PALETTE.oak}
            finish="polishedTimber"
          />
        )),
      )}
      <Box
        size={[width - 0.16, 0.03, depth - 0.08]}
        position={[0, 0.16, 0]}
        color={shade(PALETTE.oak, -0.1)}
        finish="timber"
        castShadow={false}
      />
      {/* Carcass. */}
      <Box
        size={[width, height, 0.02]}
        position={[0, base + 0.03 + height / 2, -depth / 2 + 0.01]}
        color={shade(PALETTE.oak, -0.24)}
        finish="timber"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <Box
          key={`end${side}`}
          size={[0.03, height, depth]}
          position={[side * (width / 2 - 0.015), base + 0.03 + height / 2, 0]}
          color={PALETTE.oak}
          finish="timber"
        />
      ))}
      {Array.from({ length: rows + 1 }, (_, index) => (
        <Box
          key={`row${index}`}
          size={[width, 0.022, depth]}
          position={[0, base + 0.03 + rowHeight * index, 0]}
          color={PALETTE.oak}
          finish="timber"
          castShadow={false}
        />
      ))}
      {Array.from({ length: rows }, (_, row) =>
        Array.from({ length: columns - 1 }, (_, column) => (
          <Box
            key={`div${row}-${column}`}
            size={[0.016, rowHeight - 0.03, depth - 0.02]}
            position={[
              -width / 2 + 0.03 + cell * (column + 1),
              base + 0.05 + rowHeight * row + rowHeight / 2,
              0.01,
            ]}
            color={shade(PALETTE.oak, 0.06)}
            finish="timber"
            castShadow={false}
          />
        )),
      )}
      {/* Cornice. */}
      <Box
        size={[width + 0.05, 0.05, depth + 0.04]}
        position={[0, base + 0.055 + height, 0.01]}
        color={PALETTE.oak}
        finish="polishedTimber"
        castShadow={false}
      />

      {detail === 'high'
        ? Array.from({ length: rows * columns }, (_, index) => {
            const row = Math.floor(index / columns);
            const column = index % columns;
            const x = -width / 2 + 0.03 + cell * (column + 0.5);
            const y = base + 0.05 + rowHeight * row;
            const kind = Math.floor(seededRange(seed, index * 6, 0, 3));
            if (kind === 0) {
              /* Rolled drawings, tied with tape. */
              return (
                <group key={index} position={[x, y, 0.01]}>
                  {[0, 1].map((roll) => (
                    <Cylinder
                      key={roll}
                      rotation={[Math.PI / 2, 0, 0]}
                      position={[roll * 0.055 - 0.028, 0.034 + roll * 0.03, 0]}
                      radiusTop={0.032}
                      height={depth - 0.07}
                      segments={10}
                      color={shade(PALETTE.linen, seededRange(seed, index + roll, -0.12, 0.02))}
                      finish="paintedTrim"
                      castShadow={false}
                    />
                  ))}
                  {immersive ? (
                    <Box
                      size={[0.008, 0.068, 0.068]}
                      position={[-0.028, 0.034, 0.03]}
                      color={PALETTE.brick}
                      finish="fabric"
                      castShadow={false}
                    />
                  ) : null}
                </group>
              );
            }
            if (kind === 1) {
              /* A few bound ledgers, leaning. */
              const count = 3;
              return (
                <group key={index} position={[x - cell * 0.2, y, 0.012]}>
                  {Array.from({ length: count }, (_, book) => {
                    const w = seededRange(seed, index * 6 + book, 0.03, 0.046);
                    const lean =
                      book === count - 1 ? -seededRange(seed, index + book, 0.05, 0.18) : 0;
                    const pivot = w / 2;
                    return (
                      <group
                        key={book}
                        position={[book * 0.05 + pivot, 0, 0]}
                        rotation={[0, 0, lean]}
                      >
                        <group position={[-pivot, 0, 0]}>
                          <Ledger
                            width={w}
                            height={rowHeight * seededRange(seed, index + book + 40, 0.56, 0.74)}
                            depth={depth - 0.09}
                            tone={shade(
                              seededPick(seed, index * 3 + book, BINDING),
                              seededRange(seed, index + book, -0.1, 0.1),
                            )}
                            page={seededPick(seed, index + book + 7, PAPER)}
                            immersive={immersive}
                          />
                        </group>
                      </group>
                    );
                  })}
                </group>
              );
            }
            /* A tied bundle of documents laid flat. */
            return (
              <group key={index} position={[x, y, 0.012]}>
                <Box
                  size={[cell - 0.07, 0.044, depth - 0.1]}
                  position={[0, 0.024, 0]}
                  color={shade(PALETTE.linen, -0.04)}
                  finish="paintedTrim"
                  castShadow={false}
                />
                <Box
                  size={[cell - 0.062, 0.008, depth - 0.09]}
                  position={[0, 0.05, 0]}
                  color={shade(PALETTE.oakPale, -0.1)}
                  finish="fabric"
                  castShadow={false}
                />
                {immersive ? (
                  <Box
                    size={[0.01, 0.052, depth - 0.086]}
                    position={[0, 0.028, 0]}
                    color={PALETTE.brick}
                    finish="fabric"
                    castShadow={false}
                  />
                ) : null}
              </group>
            );
          })
        : Array.from({ length: rows }, (_, row) => (
            <Box
              key={`bulk${row}`}
              size={[width - 0.12, rowHeight * seededRange(seed, row + 3, 0.42, 0.6), depth - 0.09]}
              position={[
                seededRange(seed, row + 11, -0.02, 0.02),
                base + 0.05 + rowHeight * row + rowHeight * seededRange(seed, row + 3, 0.21, 0.3),
                0.012,
              ]}
              color={shade(PALETTE.linen, seededRange(seed, row + 21, -0.16, 0))}
              finish="paintedTrim"
              castShadow={false}
            />
          ))}
      {immersive
        ? Array.from({ length: columns }, (_, column) => (
            <group
              key={`label${column}`}
              position={[
                -width / 2 + 0.03 + cell * (column + 0.5),
                base + 0.03 + rowHeight * 3 - 0.028,
                depth / 2 + 0.004,
              ]}
            >
              <Box
                size={[0.058, 0.024, 0.005]}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
              <Box
                size={[0.046, 0.015, 0.003]}
                position={[0, 0, 0.003]}
                color={PALETTE.linen}
                finish="paintedTrim"
                castShadow={false}
              />
            </group>
          ))
        : null}
    </group>
  );
}

/**
 * Filing cabinet: a steel carcass on a recessed plinth, three drawer fronts
 * standing proud with cup handles and brass card frames.
 */
function FilingCabinet({ immersive }: { immersive: boolean }) {
  const width = 0.48;
  const depth = 0.62;
  const height = 1.08;
  const front = depth / 2;
  return (
    <group>
      <Box
        size={[width - 0.05, 0.07, depth - 0.05]}
        position={[0, 0.035, 0]}
        color={PALETTE.ebony}
        finish="iron"
      />
      <Box
        size={[width, height - 0.12, depth]}
        position={[0, 0.07 + (height - 0.12) / 2, 0]}
        color={PALETTE.steel}
        finish="iron"
      />
      <SoftBox
        size={[width + 0.026, 0.05, depth + 0.026]}
        radius={0.008}
        position={[0, height - 0.025, 0]}
        color={PALETTE.iron}
        finish="iron"
      />
      {[0, 1, 2].map((index) => {
        const tall = 0.285;
        const y = 0.225 + index * 0.3;
        return (
          <group key={index} position={[0, y, front]}>
            {/* Front proud of the carcass, with a shadow gap round it. */}
            <SoftBox
              size={[width - 0.03, tall, 0.024]}
              radius={0.006}
              position={[0, 0, 0.012]}
              color={shade(PALETTE.steel, 0.08)}
              finish="iron"
              castShadow={false}
            />
            <Box
              size={[width - 0.07, tall - 0.05, 0.008]}
              position={[0, -0.012, 0.026]}
              color={shade(PALETTE.steel, -0.04)}
              finish="iron"
              castShadow={false}
            />
            {/* Cup handle: a recessed pull between two cheeks. */}
            <Box
              size={[0.15, 0.03, 0.018]}
              position={[0, -tall / 2 + 0.055, 0.032]}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            {[-1, 1].map((side) => (
              <Box
                key={side}
                size={[0.014, 0.05, 0.026]}
                position={[side * 0.075, -tall / 2 + 0.052, 0.034]}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
            ))}
            {/* Card frame and its written label. */}
            <Box
              size={[0.15, 0.05, 0.008]}
              position={[0, tall / 2 - 0.06, 0.027]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
            <Box
              size={[0.128, 0.034, 0.005]}
              position={[0, tall / 2 - 0.06, 0.031]}
              color={PALETTE.linen}
              finish="paintedTrim"
              castShadow={false}
            />
            {immersive ? (
              <>
                <Box
                  size={[0.09, 0.004, 0.002]}
                  position={[-0.006, tall / 2 - 0.058, 0.034]}
                  color={shade(PALETTE.wool, -0.24)}
                  finish="fabric"
                  castShadow={false}
                />
                <Cylinder
                  rotation={[Math.PI / 2, 0, 0]}
                  position={[0.16, 0, 0.026]}
                  radiusTop={0.012}
                  height={0.008}
                  segments={8}
                  color={PALETTE.brass}
                  finish="brass"
                  castShadow={false}
                />
              </>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/**
 * Deed boxes: the japanned tin chests a study's overflow actually lives in,
 * stacked on the floor. Each is a body with a proud lid rim, a beaded band, a
 * brass name plate and two drop handles on its ends.
 */
function DeedBoxes({
  seed,
  count,
  immersive,
}: {
  seed: string;
  count: number;
  immersive: boolean;
}) {
  const nodes: ReactElement[] = [];
  let y = 0;
  for (let index = 0; index < count; index += 1) {
    const salt = 210 + index * 7;
    const width = seededRange(seed, salt, 0.44, 0.56);
    const depth = seededRange(seed, salt + 1, 0.3, 0.37);
    const tall = seededRange(seed, salt + 2, 0.16, 0.22);
    const body = seededPick(seed, salt + 3, [
      PALETTE.ebony,
      shade(PALETTE.iron, -0.1),
      shade(PALETTE.walnutDark, -0.1),
    ]);
    nodes.push(
      <group
        key={index}
        position={[
          seededRange(seed, salt + 4, -0.03, 0.03),
          y,
          seededRange(seed, salt + 5, -0.03, 0.03),
        ]}
        rotation={[0, seededRange(seed, salt + 6, -0.24, 0.24), 0]}
      >
        <Box
          size={[width, tall - 0.03, depth]}
          position={[0, (tall - 0.03) / 2, 0]}
          color={body}
          finish="iron"
        />
        {/* Lid, standing proud of the body all round. */}
        <Box
          size={[width + 0.012, 0.03, depth + 0.012]}
          position={[0, tall - 0.015, 0]}
          color={shade(body, 0.12)}
          finish="iron"
          castShadow={false}
        />
        <Box
          size={[width + 0.004, 0.008, depth + 0.004]}
          position={[0, tall - 0.036, 0]}
          color={shade(body, -0.24)}
          finish="iron"
          castShadow={false}
        />
        {/* Name plate. */}
        <Box
          size={[width * 0.42, tall * 0.3, 0.006]}
          position={[0, tall * 0.42, depth / 2 + 0.003]}
          color={PALETTE.brassDark}
          finish="brass"
          castShadow={false}
        />
        {immersive ? (
          <>
            <Box
              size={[width * 0.32, tall * 0.14, 0.004]}
              position={[0, tall * 0.42, depth / 2 + 0.006]}
              color={PALETTE.linen}
              finish="paintedTrim"
              castShadow={false}
            />
            {[-1, 1].map((side) => (
              <Cylinder
                key={side}
                rotation={[0, 0, Math.PI / 2]}
                position={[side * (width / 2 + 0.008), tall * 0.5, 0]}
                radiusTop={0.008}
                height={0.016}
                segments={6}
                color={PALETTE.brass}
                finish="brass"
                castShadow={false}
              />
            ))}
          </>
        ) : null}
      </group>,
    );
    y += tall + 0.004;
  }
  return <group>{nodes}</group>;
}

/**
 * Ribbon noticeboard: a hessian field in a mitred frame, crossed tapes, and
 * notes pinned under them with their bottom corners lifting away.
 */
function Noticeboard({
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
  const height = Math.min(0.62, width * 0.62);
  const notes = detail === 'high' ? 6 : 3;
  const tapes = detail === 'high' ? 3 : 0;
  const diagonal = Math.sqrt(width * width + height * height);
  return (
    <group>
      <Box
        size={[width, height, 0.03]}
        color={shade(PALETTE.oakPale, -0.22)}
        finish="fabric"
        castShadow={false}
      />
      {/* Two patches of lighter weave, so the field is not one flat colour. */}
      {[0, 1].map((patch) => (
        <Box
          key={`weave${patch}`}
          size={[
            width * seededRange(seed, patch + 60, 0.25, 0.45),
            height * seededRange(seed, patch + 62, 0.3, 0.6),
            0.002,
          ]}
          position={[
            seededRange(seed, patch + 64, -width * 0.3, width * 0.3),
            seededRange(seed, patch + 66, -height * 0.25, height * 0.25),
            0.016,
          ]}
          color={shade(PALETTE.oakPale, -0.15)}
          finish="fabric"
          castShadow={false}
        />
      ))}
      {/* Mitred frame. */}
      <Box
        size={[width + 0.06, 0.05, 0.05]}
        position={[0, height / 2 + 0.02, 0.005]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Box
        size={[width + 0.06, 0.05, 0.05]}
        position={[0, -height / 2 - 0.02, 0.005]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[0.05, height + 0.1, 0.05]}
          position={[side * (width / 2 + 0.03), 0, 0.005]}
          color={PALETTE.walnut}
          finish="polishedTimber"
        />
      ))}
      {/* Tapes stretched corner to corner. */}
      {Array.from({ length: tapes }, (_, index) => (
        <Box
          key={`tape${index}`}
          size={[diagonal * 0.86, 0.012, 0.004]}
          position={[0, -height * 0.26 + index * height * 0.26, 0.018]}
          rotation={[0, 0, (index % 2 === 0 ? 1 : -1) * 0.16]}
          color={shade(accent, -0.24)}
          finish="fabric"
          castShadow={false}
        />
      ))}
      {Array.from({ length: notes }, (_, index) => {
        const x = -width / 2 + 0.1 + ((width - 0.2) * (index % 3)) / 2;
        const y = height / 2 - 0.14 - Math.floor(index / 3) * 0.24;
        const size = seededRange(seed, index, 0.11, 0.16);
        const tone =
          index === 1 ? accent : shade(PALETTE.linen, seededRange(seed, index + 40, -0.08, 0.04));
        return (
          <group
            key={index}
            position={[x, y, 0.021]}
            rotation={[0, 0, seededRange(seed, index + 20, -0.14, 0.14)]}
          >
            <Box
              size={[size, size * 0.82, 0.0016]}
              color={tone}
              finish="paintedTrim"
              castShadow={false}
            />
            {/* The bottom edge curls off the board — the cue that says paper. */}
            <Box
              size={[size, size * 0.2, 0.0016]}
              position={[0, -size * 0.48, 0.006]}
              rotation={[0.42, 0, 0]}
              color={shade(tone, 0.06)}
              finish="paintedTrim"
              castShadow={false}
            />
            {immersive ? (
              <>
                <Box
                  size={[size * 0.7, 0.005, 0.002]}
                  position={[0, size * 0.16, 0.003]}
                  color={shade(PALETTE.walnutDark, 0.3)}
                  finish="fabric"
                  castShadow={false}
                />
                <Box
                  size={[size * 0.5, 0.005, 0.002]}
                  position={[-size * 0.09, size * 0.03, 0.003]}
                  color={shade(PALETTE.walnutDark, 0.3)}
                  finish="fabric"
                  castShadow={false}
                />
                <Cylinder
                  rotation={[Math.PI / 2, 0, 0]}
                  position={[0, size * 0.3, 0.006]}
                  radiusTop={0.006}
                  height={0.012}
                  segments={6}
                  color={PALETTE.brick}
                  finish="ceramic"
                  castShadow={false}
                />
                <Sphere
                  position={[0, size * 0.3, 0.013]}
                  radius={0.009}
                  segments={8}
                  color={PALETTE.brick}
                  finish="ceramic"
                  castShadow={false}
                />
              </>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/** Coopered wastepaper basket: staves inside two hoops, with the day's rejects. */
function WasteBasket({ seed, immersive }: { seed: string; immersive: boolean }) {
  const staves = immersive ? 12 : 8;
  return (
    <group>
      <Cylinder
        position={[0, 0.16, 0]}
        radiusTop={0.145}
        radiusBottom={0.112}
        height={0.32}
        segments={14}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      {Array.from({ length: staves }, (_, index) => {
        const angle = (index / staves) * Math.PI * 2;
        return (
          <group key={index} rotation={[0, angle, 0]}>
            <Box
              size={[0.026, 0.31, 0.018]}
              position={[0, 0.163, 0.132]}
              rotation={[0.033, 0, 0]}
              color={shade(PALETTE.oak, seededRange(seed, index + 50, -0.16, 0.04))}
              finish="timber"
              castShadow={false}
            />
          </group>
        );
      })}
      {/* Two hoops and a rim — what actually holds a coopered basket together. */}
      <Cylinder
        position={[0, 0.28, 0]}
        radiusTop={0.15}
        radiusBottom={0.148}
        height={0.018}
        segments={16}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.07, 0]}
        radiusTop={0.14}
        radiusBottom={0.136}
        height={0.016}
        segments={16}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.322, 0]}
        radiusTop={0.152}
        radiusBottom={0.15}
        height={0.026}
        segments={16}
        color={PALETTE.oak}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Crumpled paper: overlapping lobes, not one smooth ball. */}
      {[0, 1, 2].map((index) => (
        <Sphere
          key={index}
          position={[
            seededRange(seed, index * 3 + 1, -0.05, 0.05),
            0.335 + seededRange(seed, index * 3 + 2, -0.01, 0.03),
            seededRange(seed, index * 3 + 3, -0.05, 0.05),
          ]}
          radius={seededRange(seed, index * 3 + 4, 0.036, 0.056)}
          segments={8}
          scale={[1, seededRange(seed, index * 3 + 5, 0.7, 0.95), 1.1]}
          color={shade(PALETTE.linen, seededRange(seed, index * 3 + 6, -0.1, 0.02))}
          finish="fabric"
          castShadow={false}
        />
      ))}
      <Sphere
        position={[0.25, 0.048, 0.15]}
        radius={0.052}
        segments={8}
        scale={[1, 0.8, 1.1]}
        color={shade(PALETTE.linen, seededRange(seed, 3, -0.06, 0.02))}
        finish="fabric"
      />
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * The two walls the desk and the storage never claimed
 * ------------------------------------------------------------------ */

/**
 * How far in front of `-wall.back` anything flat has to stand.
 *
 * This used to be 0.13, to reach out through plaster that `wall.back` was
 * measured from the wrong side of — see the note on `WALL_INSET`. `wall.back`
 * is now the finished face, so all a flat thing needs is enough clearance not
 * to be coplanar with it.
 */
const WALL_FACE = 0.008;

/**
 * A short wall is shorter than it looks.
 *
 * The desk wall and the storage wall are both furnished corner to corner, and
 * the deepest of it — the desk — stands `DESK_DEPTH` out into the room. So the
 * last stretch at either end of the two OTHER walls is already inside somebody
 * else's furniture. Shrink the wall by that much before asking `wallPlan` where
 * anything goes, and every helper routes around the corners for nothing.
 */
function inboard(wall: Wall): Wall {
  return { ...wall, half: Math.max(0.4, wall.half - (DESK_DEPTH + 0.14)) };
}

const PRESS_TOP = 0.9;
const PRESS_DEPTH = 0.46;

/**
 * Plan press: the shallow-drawered chest a drawing lives flat in. Bracket
 * plinth, a carcass of wide short drawers with brass card frames on their
 * fronts, and a moulded slab top at the height everything gets put down on.
 * One drawer stands open, with the sheet that stopped it closing caught over
 * the lip.
 */
function PlanPress({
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
  const plinth = 0.075;
  const slab = 0.036;
  const carcass = PRESS_TOP - plinth - slab;
  /* Four drawers, because a press earns its name by keeping the paper flat:
     any deeper and a drawing would have to be rolled, and a roll goes in a
     pigeonhole instead. */
  const drawers = 4;
  const pitch = carcass / drawers;
  const front = PRESS_DEPTH / 2;
  /* One drawer left open — never the top one, which nobody leans over, and
     never the bottom, which you would have to kneel to leave standing. */
  const ajar = 1 + Math.floor(seededRange(seed, 118, 0, 2));
  const ajarY = plinth + pitch * (ajar + 0.5);
  return (
    <group>
      <Box
        size={[width - 0.05, plinth, PRESS_DEPTH - 0.04]}
        position={[0, plinth / 2, 0]}
        color={PALETTE.walnutDark}
        finish="timber"
      />
      <Box
        size={[width, carcass, PRESS_DEPTH]}
        position={[0, plinth + carcass / 2, 0]}
        color={PALETTE.oak}
        finish="timber"
      />
      <Box
        size={[width + 0.035, slab, PRESS_DEPTH + 0.035]}
        position={[0, PRESS_TOP - slab / 2, 0]}
        color={shade(PALETTE.oak, 0.08)}
        finish="polishedTimber"
      />
      {Array.from({ length: drawers }, (_, index) => (
        <group
          key={index}
          position={[0, plinth + pitch * (index + 0.5), front + (index === ajar ? 0.085 : 0)]}
        >
          <SoftBox
            size={[width - 0.045, pitch - 0.015, 0.024]}
            radius={0.005}
            position={[0, 0, 0.012]}
            color={shade(PALETTE.oak, seededRange(seed, 130 + index, -0.07, 0.05))}
            finish="polishedTimber"
            castShadow={false}
          />
          {detail === 'high' ? (
            <>
              {/* On a plan press the card frame is the pull: you hook a finger
                  under the brass and the whole drawer comes. */}
              <Box
                size={[0.134, 0.038, 0.012]}
                position={[0, -0.004, 0.027]}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
              {immersive ? (
                <Box
                  size={[0.108, 0.02, 0.004]}
                  position={[0, 0.001, 0.034]}
                  color={PALETTE.linen}
                  finish="paintedTrim"
                  castShadow={false}
                />
              ) : null}
            </>
          ) : null}
        </group>
      ))}

      {detail === 'high' ? (
        <>
          <Box
            size={[width * 0.42, 0.0016, 0.23]}
            position={[width * 0.05, ajarY + pitch * 0.36, front + 0.17]}
            rotation={[0.66, seededRange(seed, 119, -0.09, 0.09), 0]}
            color={PAPER[0]}
            finish="paintedTrim"
            castShadow={false}
          />
          {/* Somebody's tea, going cold on the one clear surface in the room. */}
          <Cylinder
            position={[width * 0.33, PRESS_TOP + 0.006, -0.03]}
            radiusTop={0.062}
            radiusBottom={0.05}
            height={0.012}
            segments={12}
            color={shade(PALETTE.linen, 0.05)}
            finish="ceramic"
            castShadow={false}
          />
          <Cylinder
            position={[width * 0.33, PRESS_TOP + 0.043, -0.03]}
            radiusTop={0.043}
            radiusBottom={0.033}
            height={0.062}
            segments={12}
            color={PALETTE.trim}
            finish="ceramic"
          />
          {immersive ? (
            <>
              {/* Reading spectacles, folded, exactly where they were put down. */}
              {[-1, 1].map((side) => (
                <Cylinder
                  key={side}
                  position={[-width * 0.18 + side * 0.026, PRESS_TOP + 0.005, 0.09]}
                  radiusTop={0.023}
                  height={0.006}
                  segments={10}
                  color={PALETTE.glassCool}
                  finish="glass"
                  castShadow={false}
                />
              ))}
              <Box
                size={[0.018, 0.004, 0.007]}
                position={[-width * 0.18, PRESS_TOP + 0.007, 0.09]}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
            </>
          ) : null}
        </>
      ) : null}
    </group>
  );
}

/** Overall case height — the Kit needs it to keep the cornice off the ceiling. */
const CLOCK_CASE = 0.84;

/**
 * Regulator clock: the instrument that actually governs a working room. A
 * glazed case with the dial at standing eye height and the bob hung low enough
 * in it to be read from the desk. The hands stand at whatever working hour
 * this room's seed says — nothing in the palace ticks.
 */
function Regulator({
  seed,
  detail,
  immersive,
}: {
  seed: string;
  detail: 'low' | 'high';
  immersive: boolean;
}) {
  const width = 0.32;
  const dialY = CLOCK_CASE - 0.2;
  const dial = 0.102;
  const minutes = seededRange(seed, 121, 0, 60);
  const hour = 9 + Math.floor(seededRange(seed, 122, 0, 8));
  /* Both hands are drawn pointing at twelve, and clockwise is negative about z. */
  const hourTurn = -(((hour % 12) + minutes / 60) / 12) * Math.PI * 2;
  const minuteTurn = -(minutes / 60) * Math.PI * 2;
  return (
    <group>
      <Box
        size={[width, CLOCK_CASE, 0.024]}
        position={[0, CLOCK_CASE / 2, 0.012]}
        color={PALETTE.walnutDark}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[width + 0.07, 0.05, 0.155]}
        position={[0, CLOCK_CASE + 0.02, 0.07]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      {detail === 'high' ? (
        <>
          {/* Stiles, so the case reads as something glazed rather than as a
              board painted with a clock. */}
          {[-1, 1].map((side) => (
            <Box
              key={side}
              size={[0.03, CLOCK_CASE, 0.11]}
              position={[side * (width / 2 - 0.015), CLOCK_CASE / 2, 0.055]}
              color={PALETTE.walnut}
              finish="polishedTimber"
              castShadow={false}
            />
          ))}
          <Box
            size={[width + 0.05, 0.036, 0.135]}
            position={[0, -0.018, 0.06]}
            color={PALETTE.walnut}
            finish="polishedTimber"
          />
          {/* Pendulum: the rod, and the bob hung where the glass would show it. */}
          <Cylinder
            position={[0, dialY - 0.3, 0.05]}
            radiusTop={0.006}
            height={0.4}
            segments={6}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, dialY - 0.49, 0.052]}
            radiusTop={0.056}
            height={0.016}
            segments={14}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, dialY, 0.088]}
            radiusTop={dial + 0.022}
            height={0.03}
            segments={16}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        </>
      ) : null}
      <Cylinder
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, dialY, 0.106]}
        radiusTop={dial}
        height={0.012}
        segments={16}
        color={shade(PALETTE.linen, 0.05)}
        finish="ceramic"
        castShadow={false}
      />
      <group position={[0, dialY, 0.117]} rotation={[0, 0, hourTurn]}>
        <Box
          size={[0.013, dial * 0.62, 0.006]}
          position={[0, dial * 0.31, 0]}
          color={PALETTE.ebony}
          finish="iron"
          castShadow={false}
        />
      </group>
      <group position={[0, dialY, 0.122]} rotation={[0, 0, minuteTurn]}>
        <Box
          size={[0.009, dial * 0.9, 0.005]}
          position={[0, dial * 0.45, 0]}
          color={PALETTE.ebony}
          finish="iron"
          castShadow={false}
        />
      </group>
      {immersive
        ? [0, 1, 2, 3].map((quarter) => (
            <group
              key={quarter}
              position={[0, dialY, 0.114]}
              rotation={[0, 0, (quarter / 4) * Math.PI * 2]}
            >
              <Box
                size={[0.009, 0.024, 0.004]}
                position={[0, dial - 0.018, 0]}
                color={PALETTE.ebony}
                finish="iron"
                castShadow={false}
              />
            </group>
          ))
        : null}
    </group>
  );
}

/**
 * Peg rail and what hangs on it. A chamfered board, turned pegs, a coat with
 * the weight of its own skirt in it, and a hat with the brim flat to the wall.
 * What hangs by the door is the cheapest true thing a room can say about the
 * person who works in it.
 */
function PegRail({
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
  /* A peg roughly every 0.3m, so a rail that had to squeeze in beside a doorway
     gets two of them rather than three at half the spacing. */
  const count = Math.max(2, Math.min(detail === 'high' ? 3 : 2, Math.round(width / 0.3)));
  const step = width / (count + 1);
  const coatX = -width / 2 + step;
  const hatX = -width / 2 + step * count;
  /* The hat wants a rail long enough to hang clear of the coat; on a short one
     the coat has the board to itself. */
  const hatFits = width > 0.7;
  const cloth = seededPick(seed, 141, [
    PALETTE.wool,
    shade(PALETTE.wool, -0.22),
    shade(PALETTE.walnutDark, 0.16),
    shade(PALETTE.leather, -0.2),
  ]);
  return (
    <group>
      <Box
        size={[width, 0.13, 0.028]}
        position={[0, 0, 0.014]}
        color={PALETTE.oak}
        finish="timber"
      />
      {Array.from({ length: count }, (_, index) => (
        <Cylinder
          key={index}
          rotation={[Math.PI / 2, 0, 0]}
          position={[-width / 2 + step * (index + 1), -0.012, 0.07]}
          radiusTop={0.013}
          radiusBottom={0.019}
          height={0.09}
          segments={8}
          color={PALETTE.walnut}
          finish="polishedTimber"
          castShadow={false}
        />
      ))}
      {detail === 'high' ? (
        <>
          {/* Shoulders over the peg, then the skirt hanging out of them. */}
          <SoftBox
            size={[0.34, 0.23, 0.14]}
            radius={0.06}
            position={[coatX, -0.17, 0.1]}
            color={cloth}
            finish="fabric"
          />
          <SoftBox
            size={[0.31, 0.56, 0.12]}
            radius={0.05}
            position={[coatX + 0.012, -0.55, 0.092]}
            rotation={[0, 0, seededRange(seed, 142, -0.06, 0.06)]}
            color={shade(cloth, -0.08)}
            finish="fabric"
          />
          {hatFits ? (
            <>
              {/* Felt hat, brim against the board, crown swallowing the peg. */}
              <Cylinder
                rotation={[Math.PI / 2, 0, 0]}
                position={[hatX, -0.075, 0.05]}
                radiusTop={0.142}
                height={0.014}
                segments={14}
                color={shade(PALETTE.ebony, 0.12)}
                finish="fabric"
                castShadow={false}
              />
              <Cylinder
                rotation={[Math.PI / 2, 0, 0]}
                position={[hatX, -0.075, 0.1]}
                radiusTop={0.086}
                radiusBottom={0.096}
                height={0.086}
                segments={12}
                color={shade(PALETTE.ebony, 0.16)}
                finish="fabric"
              />
            </>
          ) : null}
          {immersive ? (
            <>
              {/* One sleeve swinging free of the rest, and the collar turned up. */}
              <SoftBox
                size={[0.1, 0.36, 0.1]}
                radius={0.04}
                position={[coatX - 0.15, -0.42, 0.102]}
                rotation={[0, 0, 0.16]}
                color={shade(cloth, 0.06)}
                finish="fabric"
                castShadow={false}
              />
              <Box
                size={[0.2, 0.05, 0.09]}
                position={[coatX, -0.06, 0.1]}
                color={shade(cloth, 0.12)}
                finish="fabric"
                castShadow={false}
              />
            </>
          ) : null}
        </>
      ) : (
        <SoftBox
          size={[0.32, 0.68, 0.13]}
          radius={0.06}
          position={[coatX, -0.4, 0.096]}
          color={cloth}
          finish="fabric"
        />
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ */

/**
 * The gasolier over the desk.
 *
 * The study is the busiest kit in the house below the picture rail — 381 meshes
 * — and one of the emptiest above it: 20 over 1.7 m and nothing at all over
 * 2.3. It also had no rug, so the floor was a bare plane the eye crossed in one
 * jump. Both of those are the same defect seen twice: the room was a band of
 * detail at desk height with nothing to place it in depth against.
 *
 * A three-arm gasolier with green glass shades is what a room of ledgers and a
 * regulator clock hangs, it is read from underneath — which is the only angle a
 * ceiling fitting is ever seen from — and its arms break the silhouette so it
 * does not read as one lump. The shades glow; see `KitLight`.
 */
function Gasolier({
  mount,
  detail,
}: {
  mount: { ceiling: number; drop: number; y: number };
  detail: RoomDetail;
}) {
  const head = mount.y;
  const arms = detail === 'high' ? 3 : 2;
  const glass = shade(PALETTE.foliageDeep, 0.28);
  return (
    <group>
      <Cylinder
        position={[0, mount.ceiling - 0.026, 0]}
        radiusTop={0.088}
        radiusBottom={0.062}
        height={0.052}
        segments={12}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, head + mount.drop / 2, 0]}
        radiusTop={0.014}
        height={mount.drop}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* Central boss the arms spring from, and the finial under it. */}
      <Sphere
        position={[0, head, 0]}
        radius={0.062}
        segments={12}
        scale={[1, 0.82, 1]}
        color={PALETTE.brass}
        finish="brass"
      />
      <Cylinder
        position={[0, head - 0.076, 0]}
        radiusTop={0.03}
        radiusBottom={0.012}
        height={0.06}
        segments={8}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      {Array.from({ length: arms }, (_, index) => {
        const angle = (index * Math.PI * 2) / arms;
        const reach = 0.2;
        return (
          <group key={index} rotation={[0, angle, 0]}>
            {/* One raked arm rather than a scrolled one: a curve here would be a
                lathe per arm, and at this size the rake reads the same. */}
            <Cylinder
              position={[reach / 2, head + 0.026, 0]}
              rotation={[0, 0, Math.PI / 2 - 0.26]}
              radiusTop={0.011}
              height={reach + 0.06}
              segments={6}
              color={PALETTE.brass}
              finish="brass"
              castShadow={false}
            />
            <group position={[reach, head + 0.056, 0]}>
              <Cylinder
                position={[0, -0.034, 0]}
                radiusTop={0.028}
                radiusBottom={0.022}
                height={0.05}
                segments={8}
                color={PALETTE.brassDark}
                finish="brass"
                castShadow={false}
              />
              <Cylinder
                position={[0, -0.096, 0]}
                radiusTop={0.036}
                radiusBottom={0.086}
                height={0.086}
                segments={12}
                color={glass}
                finish="glass"
                opacity={0.72}
                depthWrite={false}
                castShadow={false}
              />
              <Cylinder
                position={[0, -0.136, 0]}
                radiusTop={0.078}
                height={0.012}
                segments={12}
                color={PALETTE.lampWarm}
                emissive={PALETTE.lampWarm}
                emissiveIntensity={1.7}
                finish="ceramic"
                castShadow={false}
              />
            </group>
          </group>
        );
      })}
    </group>
  );
}

const surfaces: RoomSurfaces = {
  floor: 'board',
  wall: PALETTE.plaster,
  wainscot: PALETTE.oak,
  ceiling: PALETTE.trim,
  grain: 'x',
};

const Kit: RoomKit = ({ room, locus, detail, immersive }) => {
  const seed = room.locusId;
  const accent = locus.color;
  const ordered = orderedWalls(room);
  const main = ordered[0];
  const storage = ordered.find((wall) => wall.side === OPPOSITE[main.side]) ?? ordered[1];
  // The two walls the desk and the storage leave over. Seen from the doorway
  // they were both behind or beside the camera; on foot you stand against them.
  const rest = ordered.filter((wall) => wall !== main && wall !== storage);
  const spare = rest[0];
  if (!spare) return null;
  // Missing in a room with a cut-away side — see `orderedWalls`.
  const quiet: Wall | null = rest[1] ?? null;

  // The desk takes one end of its wall and a stack of deed boxes the other,
  // instead of a fixed 1.46m desk sitting alone in the middle of a 3.7m wall.
  const [desk, boxes] = splitOn(main, 0.8, Math.min(1.74, main.half * 0.96), 0.58);
  const deskZ = -main.back + 0.06 + DESK_DEPTH / 2;
  // Pigeonholes grow with the wall; the filing cabinet is a fixed 0.48 carcass.
  const [holes, files] = splitOn(storage, 1.9, Math.min(1.94, storage.half * 1.02), 0.52);
  const basketX = desk.x + (desk.x <= 0 ? 1 : -1) * (desk.width / 2 + 0.26);
  const boardAbove = blockedHalf(main, 1.6) < 0.02;
  const board = boardAbove
    ? { x: desk.x, width: Math.min(1.06, desk.width * 0.64) }
    : fitOn(spare, 1.6, 1, Math.min(1.2, spare.half * 0.72));
  // Whatever the pigeonholes and the cabinet leave between them on the storage
  // wall — on a 3.7m wall that is over a metre of bare skirting.
  const archiveLeft = holes.x + holes.width / 2;
  const archiveRight = files.x - 0.3;
  const archiveX = (archiveLeft + archiveRight) / 2;
  const archiveFits = archiveRight - archiveLeft > 0.72;

  // Dial at standing eye height, and the pegs a hand's reach above that. Both
  // drop if a low storey would otherwise push them into the cornice.
  const clockBase = Math.min(0.98, room.size.height - CLOCK_CASE - 0.3);
  const railY = Math.min(1.74, room.size.height - 0.62);
  // The press is waist high, so it can stand under a window; the clock wants
  // eye level, where that same window is in the way. Each asks the wall for its
  // own run rather than sharing one.
  const press = fitOn(inboard(spare), PRESS_TOP, -1, 1.42);
  // Under 0.72 there is no press worth the name — the wall has been eaten by a
  // doorway, and the clock above can carry that wall on its own.
  const pressFits = press.width > 0.72;
  // The noticeboard falls back onto `spare` whenever the desk wall cannot carry
  // it, and takes eye level there with it — so in that case the clock joins the
  // pegs on the last wall, at the other end of it.
  const shared = quiet ? splitOn(inboard(quiet), railY, 0.94, 0.44) : null;
  const clockWall = boardAbove ? spare : quiet;
  const clock = boardAbove
    ? fitOn(inboard(spare), clockBase + CLOCK_CASE, -1, 0.42)
    : (shared?.[1] ?? null);
  const rail =
    quiet && shared ? (boardAbove ? fitOn(inboard(quiet), railY, -1, 0.94) : shared[0]) : null;

  /* Hung clear of the plan press, the file run and the clock case, all of
     which stand off their own walls. */
  const gasolier = overhead(room, seed, 91, { standoff: 0.66, headroom: 2.04, maxDrop: 0.46 });

  return (
    <group>
      <group
        position={[gasolier.x, 0, gasolier.z]}
        rotation={[0, seededRange(seed, 93, -0.4, 0.4), 0]}
      >
        <Gasolier mount={gasolier} detail={detail} />
      </group>

      {/* A worked room has a carpet under the chair, and this one had bare
          boards from wall to wall — which gave the floor no scale at all. */}
      <group position={[0, 0.014, 0]} rotation={[0, seededRange(seed, 95, -0.02, 0.02), 0]}>
        <Rug
          width={Math.min(2.5, room.size.width - 1.05)}
          depth={Math.min(2.7, room.size.depth - 1.05)}
          color={shade(accent, -0.36)}
          field={shade(PALETTE.walnutDark, 0.1)}
        />
      </group>

      <group rotation={[0, main.yaw, 0]}>
        <group position={[desk.x, 0, deskZ]}>
          <PedestalDesk
            width={desk.width}
            seed={seed}
            accent={accent}
            detail={detail}
            immersive={immersive}
          />
          <group position={[desk.width * 0.33, DESK_TOP + 0.0055, -0.21]}>
            <DeskLamp immersive={immersive} />
          </group>
        </group>
        <group
          position={[desk.x + seededRange(seed, 71, -0.05, 0.05), 0, deskZ + 0.46]}
          rotation={[0, Math.PI + seededRange(seed, 72, -0.16, 0.16), 0]}
        >
          <CaptainsChair immersive={immersive} />
        </group>
        <group position={[basketX, 0, -main.back + 0.34]}>
          <WasteBasket seed={seed} immersive={immersive} />
        </group>
        <group position={[boxes.x, 0, -main.back + 0.26]}>
          <DeedBoxes
            seed={`${seed}-desk`}
            count={detail === 'high' ? 3 : 2}
            immersive={immersive}
          />
        </group>
        {boardAbove ? (
          <group position={[board.x, 1.48, -main.back + 0.035]}>
            <Noticeboard
              width={board.width}
              seed={seed}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
        ) : null}
      </group>

      <group rotation={[0, storage.yaw, 0]}>
        <group position={[holes.x, 0, -storage.back + 0.15]}>
          <Pigeonholes width={holes.width} seed={seed} detail={detail} immersive={immersive} />
        </group>
        <group position={[files.x, 0, -storage.back + 0.33]}>
          <FilingCabinet immersive={immersive} />
        </group>
        {archiveFits ? (
          <group position={[archiveX, 0, -storage.back + 0.25]}>
            <DeedBoxes
              seed={`${seed}-archive`}
              count={detail === 'high' ? 4 : 3}
              immersive={immersive}
            />
          </group>
        ) : null}
      </group>

      {boardAbove ? null : (
        <group rotation={[0, spare.yaw, 0]}>
          <group position={[board.x, 1.5, -spare.back + 0.035]}>
            <Noticeboard
              width={board.width}
              seed={seed}
              accent={accent}
              detail={detail}
              immersive={immersive}
            />
          </group>
        </group>
      )}

      {pressFits ? (
        <group rotation={[0, spare.yaw, 0]}>
          <group
            position={[
              clampX(inboard(spare), press.x, press.width / 2),
              0,
              -spare.back + WALL_FACE + PRESS_DEPTH / 2,
            ]}
          >
            <PlanPress width={press.width} seed={seed} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}

      {clockWall && clock ? (
        <group rotation={[0, clockWall.yaw, 0]}>
          <group
            position={[
              clampX(inboard(clockWall), clock.x, 0.17),
              clockBase,
              -clockWall.back + WALL_FACE,
            ]}
          >
            <Regulator seed={seed} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}

      {quiet && rail ? (
        <group rotation={[0, quiet.yaw, 0]}>
          <group
            position={[
              clampX(inboard(quiet), rail.x, rail.width / 2),
              railY,
              -quiet.back + WALL_FACE,
            ]}
          >
            <PegRail width={rail.width} seed={seed} detail={detail} immersive={immersive} />
          </group>
        </group>
      ) : null}
    </group>
  );
};

const kit: RoomKitModule = { surfaces, Kit };

export default kit;
