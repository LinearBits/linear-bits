import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';
import { PAPER, FlatVolume, Sheets } from './volumes';

/* ------------------------------------------------------------------ *
 * Desk and chair
 * ------------------------------------------------------------------ */

export const DESK_TOP = 0.755;

export const DESK_DEPTH = 0.72;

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

export function PedestalDesk({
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
export function CaptainsChair({ immersive }: { immersive: boolean }) {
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
export function DeskLamp({ immersive }: { immersive: boolean }) {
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
