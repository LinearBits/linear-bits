import { PALETTE, shade } from '../../materials';
import { Box, Cylinder, SoftBox, Sphere, type Vec3 } from '../../primitives';
import type { RoomDetail } from '../../types';

export const BED_TIMBER = PALETTE.walnut;

/** Distance from the room centre to the finished face of a wall. */

/** Square tapered leg — a four-sided cylinder, so the taper is real. */
export function TaperedLeg({
  position,
  height,
  top,
  bottom,
  color,
}: {
  position: Vec3;
  height: number;
  top: number;
  bottom: number;
  color: string;
}) {
  return (
    <Cylinder
      position={position}
      rotation={[0, Math.PI / 4, 0]}
      radiusTop={top}
      radiusBottom={bottom}
      height={height}
      segments={4}
      color={color}
      finish="timber"
    />
  );
}

/** Brass knob on a round backplate. */
export function Knob({ position, radius = 0.026 }: { position: Vec3; radius?: number }) {
  return (
    <group position={position}>
      <Cylinder
        position={[0, 0, 0.004]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={radius * 1.2}
        height={0.008}
        segments={10}
        color={PALETTE.brassDark}
        finish="brass"
        castShadow={false}
      />
      <Sphere
        position={[0, 0, 0.026]}
        radius={radius}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
    </group>
  );
}

/** Bed: posted headboard, frame-and-panel back, piped mattress, turned duvet. */
export function Bed({
  width,
  length,
  accent,
  detail,
}: {
  width: number;
  length: number;
  accent: string;
  detail: RoomDetail;
}) {
  const mattressTop = 0.58;
  const linen = PALETTE.linen;
  const lining = shade(linen, 0.09);
  const postX = width / 2 + 0.02;
  const panelWidth = Math.max(0.14, (width - 0.02 - 0.18 - 0.07) / 2);
  const panelX = 0.035 + panelWidth / 2;

  return (
    <group>
      {/* Headboard: posts with finials, a crest rail and a panelled infill. */}
      <group position={[0, 0, 0.055]}>
        {[-1, 1].map((sx) => (
          <group key={`post-${sx}`} position={[sx * postX, 0, 0]}>
            <Box
              size={[0.09, 1.1, 0.09]}
              position={[0, 0.55, 0]}
              color={BED_TIMBER}
              finish="polishedTimber"
            />
            <Box
              size={[0.11, 0.022, 0.11]}
              position={[0, 1.111, 0]}
              color={shade(BED_TIMBER, 0.16)}
              finish="polishedTimber"
              castShadow={false}
            />
            <Sphere
              position={[0, 1.157, 0]}
              radius={0.042}
              segments={10}
              scale={[1, 1.15, 1]}
              color={shade(BED_TIMBER, 0.08)}
              finish="polishedTimber"
              castShadow={false}
            />
          </group>
        ))}
        <Box
          size={[width + 0.02, 0.1, 0.075]}
          position={[0, 1.03, 0]}
          color={shade(BED_TIMBER, 0.1)}
          finish="polishedTimber"
        />
        <Box
          size={[width + 0.02, 0.026, 0.09]}
          position={[0, 0.968, 0]}
          color={shade(BED_TIMBER, 0.2)}
          finish="polishedTimber"
          castShadow={false}
        />
        <Box
          size={[width - 0.02, 0.63, 0.035]}
          position={[0, 0.665, 0]}
          color={shade(BED_TIMBER, -0.12)}
          finish="timber"
        />
        <Box
          size={[width - 0.02, 0.1, 0.02]}
          position={[0, 0.4, 0.027]}
          color={shade(BED_TIMBER, 0.02)}
          finish="polishedTimber"
          castShadow={false}
        />
        <Box
          size={[width - 0.02, 0.09, 0.02]}
          position={[0, 0.935, 0.027]}
          color={shade(BED_TIMBER, 0.02)}
          finish="polishedTimber"
          castShadow={false}
        />
        {[-1, 1].map((sx) => (
          <Box
            key={`stile-${sx}`}
            size={[0.09, 0.63, 0.02]}
            position={[sx * (width / 2 - 0.055), 0.665, 0.027]}
            color={shade(BED_TIMBER, 0.02)}
            finish="polishedTimber"
            castShadow={false}
          />
        ))}
        <Box
          size={[0.07, 0.63, 0.02]}
          position={[0, 0.665, 0.027]}
          color={shade(BED_TIMBER, 0.02)}
          finish="polishedTimber"
          castShadow={false}
        />
        {detail === 'high'
          ? [-1, 1].map((sx) => (
              <Box
                key={`field-${sx}`}
                size={[panelWidth * 0.82, 0.4, 0.012]}
                position={[sx * panelX, 0.665, 0.022]}
                color={shade(BED_TIMBER, 0.14)}
                finish="polishedTimber"
                castShadow={false}
              />
            ))
          : null}
      </group>

      {/* Frame: side rails, deck, footboard, and the foot posts. */}
      <Box
        size={[width - 0.04, 0.05, length - 0.14]}
        position={[0, 0.315, length / 2 + 0.02]}
        color={shade(BED_TIMBER, -0.24)}
        finish="timber"
        castShadow={false}
      />
      {[-1, 1].map((sx) => (
        <Box
          key={`rail-${sx}`}
          size={[0.055, 0.19, length - 0.06]}
          position={[sx * postX, 0.335, length / 2]}
          color={BED_TIMBER}
          finish="polishedTimber"
        />
      ))}
      {[-1, 1].map((sx) => (
        <group key={`footpost-${sx}`} position={[sx * postX, 0, length]}>
          <Box
            size={[0.09, 0.62, 0.09]}
            position={[0, 0.31, 0]}
            color={BED_TIMBER}
            finish="polishedTimber"
          />
          <Box
            size={[0.11, 0.022, 0.11]}
            position={[0, 0.631, 0]}
            color={shade(BED_TIMBER, 0.16)}
            finish="polishedTimber"
            castShadow={false}
          />
          {detail === 'high' ? (
            <Sphere
              position={[0, 0.672, 0]}
              radius={0.036}
              segments={8}
              scale={[1, 1.1, 1]}
              color={shade(BED_TIMBER, 0.08)}
              finish="polishedTimber"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}
      <Box
        size={[width + 0.02, 0.09, 0.07]}
        position={[0, 0.55, length]}
        color={shade(BED_TIMBER, 0.1)}
        finish="polishedTimber"
      />
      <Box
        size={[width - 0.02, 0.24, 0.035]}
        position={[0, 0.395, length]}
        color={shade(BED_TIMBER, -0.12)}
        finish="timber"
      />
      {detail === 'high' ? (
        <Box
          size={[width - 0.16, 0.16, 0.014]}
          position={[0, 0.395, length + 0.026]}
          color={shade(BED_TIMBER, 0.14)}
          finish="polishedTimber"
          castShadow={false}
        />
      ) : null}

      {/* Mattress with its piped side seam. */}
      <SoftBox
        size={[width - 0.02, 0.24, length - 0.12]}
        radius={0.05}
        smoothness={2}
        position={[0, mattressTop - 0.12, length / 2 + 0.02]}
        color={linen}
        finish="fabric"
      />
      <SoftBox
        size={[width - 0.012, 0.034, length - 0.096]}
        radius={0.016}
        smoothness={2}
        position={[0, mattressTop - 0.088, length / 2 + 0.02]}
        color={shade(linen, -0.16)}
        finish="fabric"
        castShadow={false}
      />

      {/* Duvet, with its top edge turned back to show the lining, and soft folds. */}
      <SoftBox
        size={[width + 0.05, 0.15, length * 0.655]}
        radius={0.062}
        smoothness={2}
        position={[0, mattressTop + 0.05, length * 0.655]}
        color={PALETTE.wool}
        finish="fabric"
      />
      <SoftBox
        size={[width + 0.052, 0.098, 0.18]}
        radius={0.042}
        smoothness={2}
        position={[0, mattressTop + 0.098, length * 0.35]}
        rotation={[-0.14, 0, 0]}
        color={lining}
        finish="fabric"
      />
      <Box
        size={[width + 0.03, 0.016, 0.03]}
        position={[0, mattressTop + 0.056, length * 0.35 - 0.082]}
        color={shade(lining, -0.2)}
        finish="fabric"
        castShadow={false}
      />
      {detail === 'high' ? (
        <>
          {[0.5, 0.66, 0.82].map((at, index) => (
            <SoftBox
              key={at}
              size={[width + 0.036, 0.05, 0.11]}
              radius={0.024}
              smoothness={2}
              position={[index % 2 === 0 ? 0.01 : -0.012, mattressTop + 0.118, length * at]}
              rotation={[0, index % 2 === 0 ? 0.018 : -0.022, 0]}
              color={shade(PALETTE.wool, index % 2 === 0 ? 0.07 : -0.06)}
              finish="fabric"
              castShadow={false}
            />
          ))}
          {[-1, 1].map((sx) => (
            <SoftBox
              key={`drape-${sx}`}
              size={[0.05, 0.13, length * 0.6]}
              radius={0.022}
              smoothness={2}
              position={[sx * (width / 2 + 0.028), mattressTop - 0.06, length * 0.66]}
              rotation={[0, 0, sx * 0.05]}
              color={shade(PALETTE.wool, -0.08)}
              finish="fabric"
              castShadow={false}
            />
          ))}
        </>
      ) : null}

      {/* Plump piped pillows, propped against the headboard. */}
      {[-1, 1].map((sx) => (
        <group key={`pillow-${sx}`}>
          <SoftBox
            size={[width * 0.44, 0.15, 0.34]}
            radius={0.072}
            smoothness={3}
            position={[sx * width * 0.24, mattressTop + 0.068, 0.3]}
            rotation={[-0.26, sx * 0.05, 0]}
            color={shade(linen, 0.05)}
            finish="fabric"
          />
          <SoftBox
            size={[width * 0.45, 0.028, 0.35]}
            radius={0.013}
            smoothness={2}
            position={[sx * width * 0.24, mattressTop + 0.068, 0.3]}
            rotation={[-0.26, sx * 0.05, 0]}
            color={shade(linen, -0.13)}
            finish="fabric"
            castShadow={false}
          />
          {detail === 'high' ? (
            <SoftBox
              size={[width * 0.41, 0.13, 0.3]}
              radius={0.062}
              smoothness={3}
              position={[sx * width * 0.23, mattressTop + 0.06, 0.44]}
              rotation={[-0.1, sx * -0.09, 0]}
              color={shade(linen, -0.04)}
              finish="fabric"
            />
          ) : null}
        </group>
      ))}
      {detail === 'high' ? (
        <>
          <SoftBox
            size={[width + 0.09, 0.075, 0.36]}
            radius={0.03}
            smoothness={2}
            position={[0, mattressTop + 0.164, length - 0.34]}
            rotation={[0, 0.02, 0]}
            color={accent}
            finish="fabric"
          />
          <SoftBox
            size={[width + 0.088, 0.02, 0.36]}
            radius={0.009}
            smoothness={2}
            position={[0, mattressTop + 0.126, length - 0.352]}
            rotation={[0, 0.02, 0]}
            color={shade(accent, -0.24)}
            finish="fabric"
            castShadow={false}
          />
        </>
      ) : null}
    </group>
  );
}

/** Bedside table: two proud drawers, brass knobs, tapered legs and a lamp. */
export function Nightstand({
  position,
  rotationY,
  cast,
  detail,
  immersive,
}: {
  position: Vec3;
  rotationY: number;
  cast: boolean;
  detail: RoomDetail;
  immersive: boolean;
}) {
  const width = 0.44;
  const depth = 0.38;
  const top = 0.55;
  const face = depth / 2 + 0.014;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <TaperedLeg
            key={`leg-${sx}-${sz}`}
            position={[sx * (width / 2 - 0.038), 0.08, sz * (depth / 2 - 0.038)]}
            height={0.16}
            top={0.033}
            bottom={0.023}
            color={shade(BED_TIMBER, -0.2)}
          />
        )),
      )}
      <Box
        size={[width, 0.355, depth]}
        position={[0, 0.3375, 0]}
        color={shade(BED_TIMBER, -0.02)}
        finish="timber"
      />
      <SoftBox
        size={[width + 0.05, 0.035, depth + 0.05]}
        radius={0.01}
        smoothness={2}
        position={[0, 0.5325, 0]}
        color={shade(BED_TIMBER, 0.16)}
        finish="polishedTimber"
      />
      <Box
        size={[width + 0.055, 0.014, depth + 0.055]}
        position={[0, 0.505, 0]}
        color={shade(BED_TIMBER, 0.06)}
        finish="polishedTimber"
        castShadow={false}
      />

      {[
        { y: 0.44, height: 0.12 },
        { y: 0.29, height: 0.14 },
      ].map((drawer) => (
        <group key={drawer.y}>
          <SoftBox
            size={[width - 0.036, drawer.height, 0.03]}
            radius={0.008}
            smoothness={2}
            position={[0, drawer.y, face]}
            color={shade(BED_TIMBER, 0.1)}
            finish="polishedTimber"
            castShadow={false}
          />
          <Knob position={[0, drawer.y, face + 0.015]} radius={0.023} />
          {immersive ? (
            <Box
              size={[0.014, 0.026, 0.008]}
              position={[0.1, drawer.y, face + 0.018]}
              color={PALETTE.brassDark}
              finish="brass"
              castShadow={false}
            />
          ) : null}
        </group>
      ))}

      {/* Table lamp: base, stem, shade and the glow inside it. */}
      <group position={[0, top, -0.04]}>
        <Cylinder
          position={[0, 0.014, 0]}
          radiusTop={0.075}
          radiusBottom={0.088}
          height={0.028}
          segments={12}
          color={PALETTE.brass}
          finish="brass"
          castShadow={false}
        />
        <Cylinder
          position={[0, 0.145, 0]}
          radiusTop={0.016}
          radiusBottom={0.02}
          height={0.24}
          segments={8}
          color={PALETTE.brass}
          finish="brass"
        />
        <Cylinder
          position={[0, 0.335, 0]}
          radiusTop={0.09}
          radiusBottom={0.13}
          height={0.17}
          segments={14}
          color={PALETTE.linen}
          finish="fabric"
          emissive={PALETTE.lampWarm}
          emissiveIntensity={0.85}
        />
        <Sphere
          position={[0, 0.315, 0]}
          radius={0.05}
          segments={10}
          color={PALETTE.lampCore}
          emissive={PALETTE.lampWarm}
          emissiveIntensity={2}
          finish="ceramic"
          castShadow={false}
        />
        {detail === 'high' ? (
          <Sphere
            position={[0, 0.432, 0]}
            radius={0.02}
            segments={8}
            color={PALETTE.brass}
            finish="brass"
            castShadow={false}
          />
        ) : null}
        {cast ? (
          <pointLight
            position={[0, 0.32, 0]}
            color={PALETTE.lampWarm}
            intensity={1.2}
            distance={3.2}
            decay={2}
          />
        ) : null}
      </group>

      {detail === 'high' ? (
        <group position={[0.12, top, 0.1]} rotation={[0, 0.3, 0]}>
          <SoftBox
            size={[0.15, 0.028, 0.11]}
            radius={0.006}
            smoothness={2}
            position={[0, 0.014, 0]}
            color={PALETTE.leather}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.138, 0.018, 0.1]}
            position={[0.004, 0.018, 0]}
            color={shade(PALETTE.linen, 0.06)}
            finish="fabric"
            castShadow={false}
          />
          <Box
            size={[0.016, 0.03, 0.108]}
            position={[-0.072, 0.017, 0]}
            color={shade(PALETTE.leather, -0.2)}
            finish="fabric"
            castShadow={false}
          />
        </group>
      ) : null}
    </group>
  );
}

/** Brass reading lamp on a swing arm, for when a nightstand will not fit. */
export function ReadingLamp({ position, cast }: { position: Vec3; cast: boolean }) {
  return (
    <group position={position}>
      <Cylinder
        position={[0, 0, 0.02]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.05}
        height={0.04}
        segments={12}
        color={PALETTE.brass}
        finish="brass"
        castShadow={false}
      />
      <Cylinder
        position={[0, 0.02, 0.16]}
        rotation={[Math.PI / 2, 0, 0]}
        radiusTop={0.014}
        height={0.28}
        segments={8}
        color={PALETTE.brass}
        finish="brass"
      />
      <Sphere
        position={[0, 0.01, 0.29]}
        radius={0.026}
        segments={8}
        color={shade(PALETTE.brass, -0.16)}
        finish="brass"
        castShadow={false}
      />
      <group position={[0, -0.04, 0.3]} rotation={[0.5, 0, 0]}>
        <Cylinder
          position={[0, -0.05, 0]}
          radiusTop={0.07}
          radiusBottom={0.1}
          height={0.13}
          segments={14}
          color={PALETTE.brass}
          finish="brass"
          emissive={PALETTE.lampWarm}
          emissiveIntensity={0.5}
        />
        <Sphere
          position={[0, -0.06, 0]}
          radius={0.045}
          segments={10}
          color={PALETTE.lampCore}
          emissive={PALETTE.lampWarm}
          emissiveIntensity={2.1}
          finish="ceramic"
          castShadow={false}
        />
        {cast ? (
          <pointLight
            position={[0, -0.12, 0]}
            color={PALETTE.lampWarm}
            intensity={1.2}
            distance={3.2}
            decay={2}
          />
        ) : null}
      </group>
    </group>
  );
}
