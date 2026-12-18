import { PALETTE, seededRange, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere } from '../../primitives';

/* ------------------------------------------------------------------ *
 * Fittings
 * ------------------------------------------------------------------ */

export const TOP = 0.78;

/**
 * Console table: turned legs on a lower stretcher, an apron carrying one
 * drawer whose front stands proud of the carcass inside a cockbead, brass
 * knobs, and a top with a moulded lip under its overhang.
 */
export function ConsoleTable({ width, immersive }: { width: number; immersive: boolean }) {
  const depth = 0.42;
  const apronFace = depth / 2 - 0.03;
  /* Drawer and its reveal are proportions of the carcass, not fixed boards. */
  const drawer = Math.min(0.68, width * 0.44);
  const legs: [number, number][] = [
    [-width / 2 + 0.09, -depth / 2 + 0.07],
    [width / 2 - 0.09, -depth / 2 + 0.07],
    [-width / 2 + 0.09, depth / 2 - 0.07],
    [width / 2 - 0.09, depth / 2 - 0.07],
  ];
  return (
    <group>
      {legs.map(([x, z]) => (
        <Cylinder
          key={`${x}:${z}`}
          position={[x, 0.3, z]}
          radiusTop={0.034}
          radiusBottom={0.019}
          height={0.6}
          segments={10}
          color={PALETTE.walnut}
          finish="polishedTimber"
        />
      ))}
      {/* Turned collars where the legs meet the apron, and again at the foot. */}
      {legs.map(([x, z]) => (
        <group key={`turn${x}:${z}`}>
          <Cylinder
            position={[x, 0.575, z]}
            radiusTop={0.045}
            height={0.035}
            segments={10}
            color={shade(PALETTE.walnut, 0.1)}
            finish="polishedTimber"
            castShadow={false}
          />
          <Cylinder
            position={[x, 0.02, z]}
            radiusTop={0.03}
            radiusBottom={0.033}
            height={0.04}
            segments={10}
            color={shade(PALETTE.walnut, -0.16)}
            finish="polishedTimber"
            castShadow={false}
          />
        </group>
      ))}
      {/* Lower stretcher shelf. */}
      <Box
        size={[width - 0.28, 0.022, depth - 0.2]}
        position={[0, 0.2, 0]}
        color={PALETTE.walnutDark}
        finish="timber"
        castShadow={false}
      />
      {[-1, 1].map((side) => (
        <Box
          key={side}
          size={[width - 0.18, 0.026, 0.026]}
          position={[0, 0.19, side * (depth / 2 - 0.07)]}
          color={PALETTE.walnutDark}
          finish="timber"
          castShadow={false}
        />
      ))}
      {/* Apron carcass. */}
      <Box
        size={[width - 0.1, 0.15, depth - 0.06]}
        position={[0, 0.665, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      {/* The reveal round the drawer, then the drawer front standing proud. */}
      <Box
        size={[drawer + 0.03, 0.155, 0.012]}
        position={[0, 0.665, apronFace + 0.004]}
        color={shade(PALETTE.walnut, -0.3)}
        finish="timber"
        castShadow={false}
      />
      <Box
        size={[drawer, 0.125, 0.024]}
        position={[0, 0.665, apronFace + 0.018]}
        color={shade(PALETTE.walnut, 0.14)}
        finish="polishedTimber"
      />
      {[-drawer * 0.32, drawer * 0.32].map((x) => (
        <group key={x}>
          <Cylinder
            rotation={[Math.PI / 2, 0, 0]}
            position={[x, 0.665, apronFace + 0.033]}
            radiusTop={0.026}
            height={0.006}
            segments={10}
            color={PALETTE.brassDark}
            finish="brass"
            castShadow={false}
          />
          <Sphere
            position={[x, 0.665, apronFace + 0.046]}
            radius={0.021}
            segments={10}
            color={PALETTE.brass}
            finish="brass"
          />
        </group>
      ))}
      {immersive ? (
        <Box
          size={[0.014, 0.026, 0.01]}
          position={[0, 0.658, apronFace + 0.034]}
          color={PALETTE.ebony}
          finish="iron"
          castShadow={false}
        />
      ) : null}
      {/* Top: moulded lip below an overhanging board. */}
      <Box
        size={[width + 0.02, 0.016, depth + 0.02]}
        position={[0, TOP - 0.046, 0]}
        color={shade(PALETTE.walnut, -0.18)}
        finish="polishedTimber"
        castShadow={false}
      />
      <SoftBox
        size={[width, 0.038, depth]}
        radius={0.008}
        position={[0, TOP - 0.019, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
    </group>
  );
}

/**
 * The day's post: envelopes with a folded flap and the sheet inside showing at
 * the edges, and the top one opened with its letter half drawn out.
 */
export function Letters({
  seed,
  x,
  accent,
  immersive,
}: {
  seed: string;
  x: number;
  accent: string;
  immersive: boolean;
}) {
  const sheet = shade(PALETTE.linen, 0.09);
  return (
    <group position={[x, TOP, 0.02]}>
      {[0, 1, 2].map((index) => {
        const paper = index === 1 ? PALETTE.linen : shade(PALETTE.linen, -0.09);
        const lift = 0.0125 * index;
        return (
          <group
            key={index}
            position={[index * 0.013, lift, index * 0.012]}
            rotation={[0, seededRange(seed, 40 + index, -0.24, 0.24), 0]}
          >
            {/* Sheet edges, a hair wider than the envelope and paler. */}
            <Box
              size={[0.204, 0.004, 0.129]}
              position={[0, 0.002, 0]}
              color={sheet}
              finish="paintedTrim"
              castShadow={false}
            />
            <Box
              size={[0.198, 0.007, 0.124]}
              position={[0, 0.0075, 0]}
              color={paper}
              finish="paintedTrim"
              castShadow={false}
            />
            {/* Flap folded back across the top of the envelope. */}
            <Box
              size={[0.198, 0.003, 0.05]}
              position={[0, 0.0125, -0.036]}
              color={shade(paper, -0.09)}
              finish="paintedTrim"
              castShadow={false}
            />
            {index === 2 ? (
              <Box
                size={[0.038, 0.002, 0.028]}
                position={[0.07, 0.0125, 0.038]}
                color={shade(accent, 0.1)}
                finish="paintedTrim"
                castShadow={false}
              />
            ) : null}
          </group>
        );
      })}
      {immersive ? (
        <group position={[0.12, 0.045, 0.03]} rotation={[0, -0.42, 0]}>
          <Box size={[0.16, 0.003, 0.11]} color={sheet} finish="paintedTrim" castShadow={false} />
          <Box
            size={[0.11, 0.0012, 0.006]}
            position={[-0.01, 0.002, -0.024]}
            color={shade(PALETTE.ebony, 0.42)}
            finish="paintedTrim"
            castShadow={false}
          />
          <Box
            size={[0.13, 0.0012, 0.006]}
            position={[0, 0.002, 0.004]}
            color={shade(PALETTE.ebony, 0.42)}
            finish="paintedTrim"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}

/**
 * Mirror: a moulded frame with a gilt slip inside it, then the chamfered
 * border of the plate, then the silvered field standing proud of the bevel.
 */
export function Mirror({ immersive }: { immersive: boolean }) {
  const width = 0.66;
  const height = 0.92;
  return (
    <group>
      <SoftBox
        size={[width, height, 0.05]}
        radius={0.024}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      {/* Inner moulding step of the frame. */}
      <SoftBox
        size={[width - 0.055, height - 0.055, 0.062]}
        radius={0.016}
        position={[0, 0, 0.008]}
        color={shade(PALETTE.walnut, 0.16)}
        finish="polishedTimber"
        castShadow={false}
      />
      {/* Gilt slip round the glass. */}
      <Box
        size={[width - 0.1, height - 0.1, 0.012]}
        position={[0, 0, 0.036]}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      {/* The bevel — a chamfered border a shade brighter than the field. */}
      <Box
        size={[width - 0.13, height - 0.13, 0.01]}
        position={[0, 0, 0.038]}
        color={shade(PALETTE.plasterCool, 0.14)}
        roughness={0.04}
        metalness={0.94}
        castShadow={false}
      />
      {/* Silvered field, sitting just proud of the bevel. */}
      <Box
        size={[width - 0.19, height - 0.19, 0.008]}
        position={[0, 0, 0.044]}
        color={PALETTE.plasterCool}
        roughness={0.03}
        metalness={0.98}
        castShadow={false}
      />
      {/* Crest over the frame. */}
      <SoftBox
        size={[0.26, 0.09, 0.05]}
        radius={0.028}
        position={[0, height / 2 + 0.03, 0]}
        color={PALETTE.walnut}
        finish="polishedTimber"
      />
      <Sphere
        position={[0, height / 2 + 0.1, 0]}
        radius={0.033}
        segments={10}
        color={PALETTE.brass}
        finish="brass"
      />
      {immersive
        ? [-1, 1].map((side) => (
            <Cylinder
              key={side}
              rotation={[0, 0, side * 0.42]}
              position={[side * 0.075, height / 2 + 0.16, -0.01]}
              radiusTop={0.004}
              height={0.19}
              segments={6}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ))
        : null}
    </group>
  );
}
